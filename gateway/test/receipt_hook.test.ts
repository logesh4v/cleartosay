import { test } from "node:test";
import assert from "node:assert/strict";
import { issueReceipt } from "../../verifier/src/receipt.ts";
import { resultFor, sha256 } from "./helpers.ts";

test("issueReceipt returns null for a HOLD verdict", () => {
  const r = issueReceipt(resultFor("Hall B has 80 seats.", "HOLD"), {
    team: "t",
    channel: "c",
    ttlSeconds: 60,
  });
  assert.equal(r, null);
});

test("issueReceipt on CLEAR issues a random id bound to the text sha", () => {
  const text = "Hall B has 80 seats.";
  const now = () => 1_000_000;
  const r = issueReceipt(resultFor(text, "CLEAR"), {
    team: "team-madurai",
    channel: "https://hooks.example.org/clear",
    ttlSeconds: 3600,
    now,
  });
  assert.ok(r);
  // 256-bit random id, 64 lower-case hex, and NOT the text hash.
  assert.match(r.receiptId, /^[0-9a-f]{64}$/);
  assert.notEqual(r.receiptId, r.textSha256);
  assert.equal(r.textSha256, sha256(text));
  assert.equal(r.team, "team-madurai");
  assert.equal(r.channel, "https://hooks.example.org/clear");
  assert.equal(r.used, false);
  assert.equal(r.createdAt, 1_000_000);
  assert.equal(r.expiresAt, 1_003_600);
});

test("two CLEARs of identical text get different receipt ids (random, not a hash)", () => {
  const text = "Entry is free.";
  const a = issueReceipt(resultFor(text, "CLEAR"), { team: "t", channel: "c", ttlSeconds: 60 });
  const b = issueReceipt(resultFor(text, "CLEAR"), { team: "t", channel: "c", ttlSeconds: 60 });
  assert.ok(a && b);
  assert.notEqual(a.receiptId, b.receiptId);
  assert.equal(a.textSha256, b.textSha256); // same text, same hash
});

test("issueReceipt rejects a non-positive ttl and a missing team/channel", () => {
  assert.throws(() => issueReceipt(resultFor("x", "CLEAR"), { team: "t", channel: "c", ttlSeconds: 0 }));
  assert.throws(() => issueReceipt(resultFor("x", "CLEAR"), { team: "", channel: "c", ttlSeconds: 60 }));
  assert.throws(() => issueReceipt(resultFor("x", "CLEAR"), { team: "t", channel: "", ttlSeconds: 60 }));
});
