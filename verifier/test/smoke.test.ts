import { test } from "node:test";
import assert from "node:assert/strict";
import { cl, ex, defaultPolicy, runCase } from "./build.ts";
import type { Case } from "./build.ts";

const E = "E_MAR";
const srcHallB80: Case["sources"][number] = {
  sourceId: "s80", eventId: E, approvedAt: "2027-02-01",
  text: "Hall B has 80 seats.",
  ex: ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
};

test("T1 identical => CLEAR", () => {
  const r = runCase({
    id: "T1", group: "clear", expect: "CLEAR", eventId: E,
    draftText: "Hall B has 80 seats.",
    draftEx: ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
    sources: [srcHallB80],
  });
  assert.equal(r.verdict, "CLEAR");
});

test("N1 negation => HOLD slot negation", () => {
  const r = runCase({
    id: "N1", group: "named", expect: "HOLD", reason: "slot negation", eventId: E,
    draftText: "Hall B does not have 80 seats.",
    draftEx: ex(cl("Hall B does not have 80 seats", "F1", { subject: "Hall B", relationVerb: "have", value: "80 seats" })),
    sources: [srcHallB80],
  });
  assert.equal(r.verdict, "HOLD");
  assert.equal(r.reason, "slot negation");
});

test("C1 more than => HOLD slot comparator", () => {
  const r = runCase({
    id: "C1", group: "named", expect: "HOLD", reason: "slot comparator", eventId: E,
    draftText: "Hall B has more than 80 seats.",
    draftEx: ex(cl("Hall B has more than 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
    sources: [srcHallB80],
  });
  assert.equal(r.verdict, "HOLD");
  assert.equal(r.reason, "slot comparator");
});

test("T4 number in words => CLEAR", () => {
  const r = runCase({
    id: "T4", group: "clear", expect: "CLEAR", eventId: E,
    draftText: "Hall B has eighty seats.",
    draftEx: ex(cl("Hall B has eighty seats", "F1", { subject: "Hall B", relationVerb: "has", value: "eighty seats" })),
    sources: [srcHallB80],
  });
  assert.equal(r.verdict, "CLEAR");
});

test("K7 comparator conflict in library => HOLD conflict", () => {
  const r = runCase({
    id: "K7", group: "named", expect: "HOLD", reason: "conflict", eventId: E,
    draftText: "Hall B has 80 seats.",
    draftEx: ex(cl("Hall B has 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
    sources: [
      srcHallB80,
      { sourceId: "sgt", eventId: E, approvedAt: "2027-02-02", text: "Hall B has more than 80 seats.",
        ex: ex(cl("Hall B has more than 80 seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })) },
    ],
  });
  assert.equal(r.verdict, "HOLD");
  assert.equal(r.reason, "conflict");
});

test("MOD-N1 leftover modifier => HOLD unparsed", () => {
  const r = runCase({
    id: "MOD-N1", group: "named", expect: "HOLD", eventId: E,
    draftText: "Hall B has 80 comfortable seats.",
    draftEx: ex(cl("Hall B has 80 comfortable seats", "F1", { subject: "Hall B", relationVerb: "has", value: "80 seats" })),
    sources: [srcHallB80],
  });
  assert.equal(r.verdict, "HOLD");
  assert.match(r.reason ?? "", /unparsed/);
});
