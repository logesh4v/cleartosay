// Outbound delivery from the publish Lambda to the destination channel.
// Hardened per DECISION-GENERIC.md section 7.3 item 9: HTTPS only, host
// allow-list, no redirects followed, private/link-local/metadata addresses
// refused, short timeout and a body-size cap. assertAllowedUrl and isBlockedIp
// are pure and unit-tested; the httpsDeliver network path runs only in the
// deployed Lambda.

import { request } from "node:https";
import { lookup } from "node:dns/promises";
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

export interface DeliverConfig {
  allowlist: readonly string[];
  timeoutMs?: number; // default 5000
  maxResponseBytes?: number; // default 64 KiB
}

// The injectable deliver function for the publish Lambda. Resolves DNS and
// refuses if any resolved address is private/link-local/metadata, refuses
// redirects (any 3xx is an error), and caps the response body.
export function makeHttpsDeliver(cfg: DeliverConfig) {
  const timeoutMs = cfg.timeoutMs ?? 5000;
  const maxBytes = cfg.maxResponseBytes ?? 64 * 1024;
  return async function deliver(channel: string, text: string, receiptId: string): Promise<Delivery> {
    // A single destination URL per channel is resolved by the caller's config
    // in a real deploy; here the channel value IS the owner-set webhook URL.
    const u = assertAllowedUrl(channel, cfg.allowlist);
    const addrs = await lookup(u.hostname, { all: true });
    for (const a of addrs) {
      if (isBlockedIp(a.address)) throw new DeliveryError("webhook host resolved to a blocked address");
    }
    const payload = JSON.stringify({ receiptId, channel: u.hostname, text });
    return await new Promise<Delivery>((resolve, reject) => {
      const req = request(
        u,
        {
          method: "POST",
          headers: { "content-type": "application/json", "content-length": Buffer.byteLength(payload) },
          timeout: timeoutMs,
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
            if (status >= 200 && status < 300) resolve({ deliveryId: randomUUID() });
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
