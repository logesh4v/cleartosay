// Outbound delivery from the publish Lambda to the destination channel.
// Hardened per DECISION-GENERIC.md section 7.3 item 9: HTTPS only, host
// allow-list, no redirects followed, private/link-local/metadata addresses
// refused, short timeout and a body-size cap. The POST is SigV4-signed for the
// AWS_IAM receiver function URL (B4), and the HTTPS connection is pinned to the
// single validated resolved address so a DNS rebind cannot swap in a private
// address between the check and the connect (M3).
//
// assertAllowedUrl, isBlockedIp and selectAddress are pure and unit-tested. The
// httpsDeliver network path, and the SigV4 signer it imports dynamically, run
// only in the deployed Lambda, so the tests load no AWS SDK.

import { request } from "node:https";
import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { randomUUID } from "node:crypto";
import type { Delivery } from "./tools.ts";

export class DeliveryError extends Error {}

// IPv4/IPv6 ranges that an owner-supplied webhook host must never resolve to.
export function isBlockedIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const p = ip.split(".").map((n) => Number(n));
    if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = p;
    if (a === 10) return true; // 10.0.0.0/8 private
    if (a === 127) return true; // loopback
    if (a === 0) return true; // this-host
    if (a === 169 && b === 254) return true; // link-local incl. 169.254.169.254 metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (v === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::1" || lower === "::") return true; // loopback / unspecified
    if (lower.startsWith("fe80")) return true; // link-local
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // unique-local
    if (lower.startsWith("::ffff:")) return isBlockedIp(lower.slice(7)); // v4-mapped
    return false;
  }
  return true; // not a valid IP literal => refuse
}

// Validate the URL shape and host against the admin allow-list, with no DNS.
export function assertAllowedUrl(rawUrl: string, allowlist: readonly string[]): URL {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new DeliveryError("webhook url is not a valid URL");
  }
  if (u.protocol !== "https:") throw new DeliveryError("webhook url must be https");
  const host = u.hostname.toLowerCase();
  if (!allowlist.map((h) => h.toLowerCase()).includes(host)) {
    throw new DeliveryError(`webhook host not in allow-list: ${host}`);
  }
  if (isIP(host) && isBlockedIp(host)) {
    throw new DeliveryError("webhook host is a blocked IP literal");
  }
  return u;
}

export interface ResolvedAddr {
  address: string;
  family: number;
}

// Validate EVERY resolved address, then return the one address to connect to.
// Returning a single pinned address and connecting to exactly it (via a custom
// https lookup) closes the DNS-rebinding TOCTOU: the host cannot answer the
// check with a public address and the connect with a private one (M3).
export function selectAddress(addrs: readonly ResolvedAddr[]): ResolvedAddr {
  if (addrs.length === 0) throw new DeliveryError("webhook host did not resolve");
  for (const a of addrs) {
    if (isBlockedIp(a.address)) throw new DeliveryError("webhook host resolved to a blocked address");
  }
  return addrs[0];
}

// The https `lookup` that pins the connection to the one validated address.
// Node 20+ connects with autoSelectFamily, which calls lookup with
// `{ all: true }` and expects an array; answering the (address, family) form
// then fails with "Invalid IP address: undefined" (found live at the D5 deploy
// test). Both forms return only the pinned address.
export function makePinnedLookup(pinned: ResolvedAddr) {
  const family = pinned.family === 6 ? 6 : 4;
  return (
    _hostname: string,
    opts: { all?: boolean } | number | undefined,
    cb: (err: Error | null, address: string | { address: string; family: number }[], family?: number) => void,
  ) => {
    if (typeof opts === "object" && opts !== null && opts.all) cb(null, [{ address: pinned.address, family }]);
    else cb(null, pinned.address, family);
  };
}

export interface DeliverConfig {
  allowlist: readonly string[];
  region: string; // receiver Region, for SigV4 (ap-southeast-2)
  timeoutMs?: number; // default 5000
  maxResponseBytes?: number; // default 64 KiB
  // Injectable DNS resolver, for the network path; defaults to node dns.
  resolve?: (hostname: string) => Promise<ResolvedAddr[]>;
}

// The injectable deliver function for the publish Lambda. Resolves DNS once,
// refuses if any resolved address is private/link-local/metadata, pins the
// connection to the one validated address, SigV4-signs the POST, refuses
// redirects (any 3xx is an error), and caps the response body.
export function makeHttpsDeliver(cfg: DeliverConfig) {
  const timeoutMs = cfg.timeoutMs ?? 5000;
  const maxBytes = cfg.maxResponseBytes ?? 64 * 1024;
  const resolve = cfg.resolve ?? (async (h: string) => (await dnsLookup(h, { all: true })) as ResolvedAddr[]);
  return async function deliver(channel: string, text: string, receiptId: string): Promise<Delivery> {
    // channel is the receipt's OWN stored destination URL (tools.ts passes it);
    // it is never a model-supplied value.
    const u = assertAllowedUrl(channel, cfg.allowlist);
    const pinned = selectAddress(await resolve(u.hostname));
    // The receiver logs this channel; host + path + query lets D5 case 11 read
    // which team's bound destination (e.g. "...?team=team-a") was used (R3-M3).
    const payload = JSON.stringify({ receiptId, channel: u.hostname + u.pathname + u.search, text });
    const { signLambdaUrlPost } = await import("./sigv4.ts");
    const signed = await signLambdaUrlPost(u, payload, cfg.region);
    // Pin the connection to the validated address; keep the real hostname for
    // SNI and certificate verification.
    const pinnedLookup = makePinnedLookup(pinned);
    return await new Promise<Delivery>((resolveP, reject) => {
      const req = request(
        u,
        {
          method: "POST",
          headers: { ...signed, "content-length": Buffer.byteLength(payload) },
          timeout: timeoutMs,
          servername: u.hostname,
          lookup: pinnedLookup as never,
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (status >= 300 && status < 400) {
            res.destroy();
            reject(new DeliveryError(`webhook returned a redirect (${status}); redirects are refused`));
            return;
          }
          let received = 0;
          res.on("data", (chunk: Buffer) => {
            received += chunk.length;
            if (received > maxBytes) res.destroy();
          });
          res.on("end", () => {
            if (status >= 200 && status < 300) resolveP({ deliveryId: randomUUID() });
            else reject(new DeliveryError(`webhook returned status ${status}`));
          });
        },
      );
      req.on("timeout", () => req.destroy(new DeliveryError("webhook timed out")));
      req.on("error", (e) => reject(e));
      req.end(payload);
    });
  };
}
