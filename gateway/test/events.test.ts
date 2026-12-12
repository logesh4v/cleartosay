// M6: the handler event unwrap. The AgentCore Lambda target passes the tool
// input properties as top-level event fields; these parsers read them and coerce
// to the expected types. A missing field becomes "" and the tool logic refuses.

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCheckEvent, parseVerifyEvent, parsePublishEvent } from "../src/events.ts";

test("parseCheckEvent reads draft and team from top-level fields", () => {
  assert.deepEqual(parseCheckEvent({ draft: "Hall B has 80 seats.", team: "team-madurai" }), {
    draft: "Hall B has 80 seats.",
    team: "team-madurai",
  });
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
  assert.deepEqual(parseCheckEvent({}), { draft: "", team: "" });
  assert.deepEqual(parseCheckEvent(null), { draft: "", team: "" });
  assert.deepEqual(parseVerifyEvent({ receiptId: 42 }), { receiptId: "" });
  assert.deepEqual(parsePublishEvent({ receiptId: "r1" }), { receiptId: "r1", text: "" });
});
