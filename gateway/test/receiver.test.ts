// B4: the receiver rejects a malformed body with 400 and logs it as a rejection,
// never as a delivery, so a garbage POST cannot be counted as a gated publish. A
// well-formed body (a JSON object with a non-empty string receiptId) logs one
// delivery record and returns 200.

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDeliveryBody, handler } from "../src/receiver.ts";

const ISO = "2027-03-13T00:00:00.000Z";

test("a valid body yields a delivery record with the receipt id and char count", () => {
  const p = parseDeliveryBody(JSON.stringify({ receiptId: "r1", channel: "hooks.example.org", text: "Entry is free." }), ISO);
  assert.equal(p.ok, true);
  assert.equal(p.record?.event, "delivery");
  assert.equal(p.record?.receiptId, "r1");
  assert.equal(p.record?.chars, "Entry is free.".length);
});

test("malformed bodies are rejected, never logged as deliveries", () => {
  for (const bad of ["not json", "", null, undefined, "[]", "123", JSON.stringify({ channel: "x" }), JSON.stringify({ receiptId: "" }), JSON.stringify({ receiptId: 5 })]) {
    const p = parseDeliveryBody(bad as string | null, ISO);
    assert.equal(p.ok, false, `body ${JSON.stringify(bad)} should be rejected`);
    assert.equal(p.record, undefined);
  }
});

test("handler returns 400 for a malformed body and 200 for a valid one", async () => {
  const bad = await handler({ body: "not json" });
  assert.equal(bad.statusCode, 400);
  const ok = await handler({ body: JSON.stringify({ receiptId: "r1" }) });
  assert.equal(ok.statusCode, 200);
});
