import { test } from "node:test";
import assert from "node:assert/strict";
import { assertAllowedUrl, isBlockedIp, selectAddress, DeliveryError, makePinnedLookup } from "../src/webhookClient.ts";

const ALLOW = ["hooks.example.org"];

test("assertAllowedUrl accepts an https host on the allow-list", () => {
  const u = assertAllowedUrl("https://hooks.example.org/clear", ALLOW);
  assert.equal(u.hostname, "hooks.example.org");
});

test("assertAllowedUrl rejects http (non-TLS)", () => {
  assert.throws(() => assertAllowedUrl("http://hooks.example.org/clear", ALLOW), DeliveryError);
});

test("assertAllowedUrl rejects a host not on the allow-list", () => {
  assert.throws(() => assertAllowedUrl("https://evil.example.com/x", ALLOW), DeliveryError);
});

test("assertAllowedUrl rejects a blocked IP literal even if allow-listed", () => {
  assert.throws(() => assertAllowedUrl("https://169.254.169.254/latest", ["169.254.169.254"]), DeliveryError);
});

test("isBlockedIp flags private, loopback, link-local and metadata addresses", () => {
  for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.5", "192.168.1.1", "::1", "fe80::1", "fd00::1"]) {
    assert.equal(isBlockedIp(ip), true, `${ip} should be blocked`);
  }
});

test("isBlockedIp allows ordinary public addresses", () => {
  for (const ip of ["13.54.1.1", "203.0.113.7", "2606:4700::1"]) {
    assert.equal(isBlockedIp(ip), false, `${ip} should be allowed`);
  }
});

// M3: the delivery path resolves DNS once and pins the connection to one
// validated address. selectAddress is that choice: it rejects the whole set if
// ANY resolved address is private/link-local/metadata (a DNS-rebinding answer
// that mixes a public and a private address), and otherwise returns exactly one
// address to connect to, so https.request cannot re-resolve to a private one.
test("selectAddress rejects a resolution set containing a private address (rebinding)", () => {
  assert.throws(
    () => selectAddress([{ address: "13.54.1.1", family: 4 }, { address: "169.254.169.254", family: 4 }]),
    DeliveryError,
  );
});

test("selectAddress rejects an empty resolution", () => {
  assert.throws(() => selectAddress([]), DeliveryError);
});

test("selectAddress returns the one pinned address when every resolved address is public", () => {
  const picked = selectAddress([{ address: "13.54.1.1", family: 4 }, { address: "203.0.113.7", family: 4 }]);
  assert.equal(picked.address, "13.54.1.1");
  assert.equal(picked.family, 4);
});

// D5 regression: Node 22 connects with autoSelectFamily and calls the custom
// lookup with { all: true }, expecting an array. The old single-address answer
// failed every delivery with "Invalid IP address: undefined".
test("makePinnedLookup answers the { all: true } form with an array of only the pinned address", () => {
  const lookup = makePinnedLookup({ address: "13.54.1.1", family: 4 });
  let got: unknown;
  lookup("hooks.example.org", { all: true }, (_e, a) => { got = a; });
  assert.deepEqual(got, [{ address: "13.54.1.1", family: 4 }]);
});

test("makePinnedLookup answers the single form with the pinned address and family", () => {
  const lookup = makePinnedLookup({ address: "2001:db8::1", family: 6 });
  let addr: unknown; let fam: unknown;
  lookup("hooks.example.org", {}, (_e, a, f) => { addr = a; fam = f; });
  assert.equal(addr, "2001:db8::1");
  assert.equal(fam, 6);
});
