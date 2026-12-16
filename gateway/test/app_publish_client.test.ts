// The app-side publish flow (appPublishClient.ts) over fake transports that
// answer the way the live gateway and cts-check do (replies copied from the
// D5 run 3 evidence). The flow never makes a verdict: it reports what each
// layer said, and calls publish only after a CLEAR verify in the same session.

import { test } from "node:test";
import assert from "node:assert/strict";
import { requestReceipt, publishWithReceipt, VERIFY_TOOL, PUBLISH_TOOL, type Transports } from "../src/appPublishClient.ts";

const RID = "0fe8b0eb217c7d73be6b79b9ced073c5c952571daf6f82cfdda9e945532c4576";
const wrap = (o: unknown) => ({ jsonrpc: "2.0", id: 1, result: { isError: false, content: [{ type: "text", text: JSON.stringify(o) }] } });
const DENIED = { jsonrpc: "2.0", id: 1, error: { code: -32002, message: "Tool Execution Denied: Tool call not allowed due to policy enforcement [No policy applies to the request (denied by default).]" } };

function fake(replies: Record<string, unknown>, check: unknown = { verdict: "CLEAR", receiptId: RID }) {
  const calls: Array<{ session: string; name: string; args: Record<string, string> }> = [];
  const checks: unknown[] = [];
  let n = 0;
  const t: Transports = {
    invokeCheck: async (p) => { checks.push(p); return check; },
    callTool: async (session, name, args) => { calls.push({ session, name, args }); return replies[name]; },
    newSessionId: () => `s${++n}`,
  };
  return { t, calls, checks };
}

test("requestReceipt forwards only the draft, the user token and the app team id, and accepts only a CLEAR with a well-formed receipt id", async () => {
  const f = fake({});
  assert.deepEqual(await requestReceipt(f.t, "Hall B has 80 seats.", "a.b.c", "11111111-2222-4333-8444-555555555555"), { verdict: "CLEAR", receiptId: RID });
  assert.deepEqual(f.checks, [{ draft: "Hall B has 80 seats.", userToken: "a.b.c", appTeamId: "11111111-2222-4333-8444-555555555555" }]);
  assert.deepEqual(await requestReceipt(fake({}, { verdict: "HOLD", reason: "slot number" }).t, "x", "a.b.c", "11111111-2222-4333-8444-555555555555"), { verdict: "HOLD", reason: "slot number" });
  assert.equal((await requestReceipt(fake({}, { verdict: "CLEAR", receiptId: "short" }).t, "x", "a.b.c", "11111111-2222-4333-8444-555555555555")).verdict, "HOLD");
  assert.equal((await requestReceipt(fake({}, null).t, "x", "a.b.c", "11111111-2222-4333-8444-555555555555")).verdict, "HOLD");
});

test("CLEAR verify then publish in ONE policy session; delivered", async () => {
  const f = fake({ [VERIFY_TOOL]: wrap({ receiptId: RID, verdict: "CLEAR" }), [PUBLISH_TOOL]: wrap({ receiptId: RID, published: true, delivered: true, deliveryId: "d1" }) });
  const out = await publishWithReceipt(f.t, RID, "Hall B has 80 seats.");
  assert.deepEqual(out, { published: true, delivered: true, deliveryId: "d1", receiptId: RID });
  assert.deepEqual(f.calls.map((c) => [c.session, c.name]), [["s1", VERIFY_TOOL], ["s1", PUBLISH_TOOL]]);
  assert.deepEqual(f.calls[1].args, { receiptId: RID, text: "Hall B has 80 seats." });
});

test("edited text: verify CLEAR, publish refused sha_mismatch by the publish check", async () => {
  const f = fake({ [VERIFY_TOOL]: wrap({ receiptId: RID, verdict: "CLEAR" }), [PUBLISH_TOOL]: wrap({ receiptId: RID, published: false, delivered: false, reason: "sha_mismatch" }) });
  assert.deepEqual(await publishWithReceipt(f.t, RID, "Hall B has 90 seats."), { published: false, receiptId: RID, reason: "sha_mismatch", layer: "publish check" });
});

test("a HOLD verify stops before publish; a Cedar denial is named as the gateway policy", async () => {
  const hold = fake({ [VERIFY_TOOL]: wrap({ receiptId: RID, verdict: "HOLD", reason: "already_used" }) });
  assert.deepEqual(await publishWithReceipt(hold.t, RID, "t"), { published: false, receiptId: RID, reason: "already_used", layer: "verify check" });
  assert.equal(hold.calls.length, 1, "publish is never called after a HOLD");
  const denied = fake({ [VERIFY_TOOL]: wrap({ receiptId: RID, verdict: "CLEAR" }), [PUBLISH_TOOL]: DENIED });
  const out = await publishWithReceipt(denied.t, RID, "t");
  assert.equal(out.layer, "gateway policy (Cedar)");
  assert.equal(out.published, false);
});

test("a malformed receipt id is refused before any gateway call", async () => {
  const f = fake({});
  assert.equal((await publishWithReceipt(f.t, "../x", "t")).reason, "bad_receipt_id");
  assert.equal(f.calls.length, 0);
});
