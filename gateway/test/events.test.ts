// M6: the handler event unwrap. The AgentCore Lambda target passes the tool
// input properties as top-level event fields; these parsers read them and coerce
// to the expected types. A missing field becomes "" and the tool logic refuses.

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCheckEvent, parseVerifyEvent, parsePublishEvent } from "../src/events.ts";

test("parseCheckEvent reads draft, the user token and the app team id, and ignores any caller gateway tenant (N5)", () => {
  const parsed = parseCheckEvent({ draft: "Hall B has 80 seats.", userToken: "a.b.c", appTeamId: "t1", team: "team-attacker" });
  assert.deepEqual(parsed, { draft: "Hall B has 80 seats.", userToken: "a.b.c", appTeamId: "t1" });
  assert.equal("team" in parsed, false);
});

test("parseVerifyEvent reads receiptId", () => {
  assert.deepEqual(parseVerifyEvent({ receiptId: "r1" }), { receiptId: "r1" });
});

test("parsePublishEvent reads receiptId and text and ignores any caller channel (M1)", () => {
  const parsed = parsePublishEvent({ receiptId: "r1", text: "Entry is free.", channel: "https://attacker.example/x" });
  assert.deepEqual(parsed, { receiptId: "r1", text: "Entry is free." });
  assert.equal("channel" in parsed, false);
});

test("missing or wrong-typed fields coerce to empty strings", () => {
  assert.deepEqual(parseCheckEvent({}), { draft: "", userToken: "", appTeamId: "" });
  assert.deepEqual(parseCheckEvent(null), { draft: "", userToken: "", appTeamId: "" });
  assert.deepEqual(parseVerifyEvent({ receiptId: 42 }), { receiptId: "" });
  assert.deepEqual(parsePublishEvent({ receiptId: "r1" }), { receiptId: "r1", text: "" });
});
