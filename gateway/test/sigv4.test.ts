// D5 regression: the receiver channel carries a query (`/?team=team-a`), and
// AWS rejected the publish POST with 403 "signature does not match" because the
// signer left the query in `path`, so the signed canonical query was empty.
// This test rebuilds the canonical request independently (AWS SigV4 spec, node
// crypto only) with canonical query `team=team-a`, and requires the signature
// signLambdaUrlPost produced to match it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { signLambdaUrlPost } from "../src/sigv4.ts";

const creds = { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY" };
const region = "ap-southeast-2";
const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const hmac = (k: string | Buffer, s: string) => createHmac("sha256", k).update(s, "utf8").digest();

function expectedSignature(headers: Record<string, string>, canonicalUri: string, canonicalQuery: string, body: string): { sig: string; signedHeaders: string } {
  const lower: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) lower[k.toLowerCase()] = String(v);
  const auth = lower["authorization"];
  const signedHeaders = /SignedHeaders=([^,]+)/.exec(auth)![1];
  const canonicalHeaders = signedHeaders.split(";").map((h) => `${h}:${lower[h].trim()}\n`).join("");
  const canonicalRequest = ["POST", canonicalUri, canonicalQuery, canonicalHeaders, signedHeaders, sha256(body)].join("\n");
  const amzDate = lower["x-amz-date"];
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${region}/lambda/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");
  let key: Buffer = hmac(`AWS4${creds.secretAccessKey}`, day);
  key = hmac(key, region);
  key = hmac(key, "lambda");
  key = hmac(key, "aws4_request");
  return { sig: createHmac("sha256", key).update(stringToSign, "utf8").digest("hex"), signedHeaders };
}

test("signLambdaUrlPost signs the ?team= query as the canonical query (D5 403 regression)", async () => {
  const u = new URL("https://abc123.lambda-url.ap-southeast-2.on.aws/?team=team-a");
  const body = JSON.stringify({ receiptId: "r1", channel: "abc123.lambda-url.ap-southeast-2.on.aws/?team=team-a", text: "Hall B has 80 seats." });
  const headers = await signLambdaUrlPost(u, body, region, { credentials: creds, signingDate: new Date("2026-12-14T12:00:00Z") });
  const auth = Object.entries(headers).find(([k]) => k.toLowerCase() === "authorization")![1];
  const got = /Signature=([0-9a-f]{64})/.exec(auth)![1];
  const want = expectedSignature(headers, "/", "team=team-a", body);
  assert.ok(want.signedHeaders.split(";").includes("host"), "host is signed");
  assert.equal(got, want.sig, "signature must cover canonical query team=team-a");
  // The pre-fix form signed an empty canonical query; it must NOT match.
  assert.notEqual(got, expectedSignature(headers, "/", "", body).sig, "an empty canonical query must not verify");
});

test("signLambdaUrlPost with no query signs an empty canonical query", async () => {
  const u = new URL("https://abc123.lambda-url.ap-southeast-2.on.aws/");
  const body = "{}";
  const headers = await signLambdaUrlPost(u, body, region, { credentials: creds, signingDate: new Date("2026-12-14T12:00:00Z") });
  const auth = Object.entries(headers).find(([k]) => k.toLowerCase() === "authorization")![1];
  const got = /Signature=([0-9a-f]{64})/.exec(auth)![1];
  assert.equal(got, expectedSignature(headers, "/", "", body).sig);
});
