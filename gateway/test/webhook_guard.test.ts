import { test } from "node:test";
import assert from "node:assert/strict";
import { assertAllowedUrl, isBlockedIp, DeliveryError } from "../src/webhookClient.ts";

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
