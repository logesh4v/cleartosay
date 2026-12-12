// N2: the CLI toolSchemaFile must be a top-level ARRAY of tool definitions, not
// the API-level { "inlinePayload": [...] } wrapper. These assert the shape the
// AgentCore CLI consumes, and that the verify tool keeps its outputSchema (the
// temporal policy's output.verdict predicate needs it).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function load(name: string): unknown {
  const p = fileURLToPath(new URL(`../gateway/${name}`, import.meta.url));
  return JSON.parse(readFileSync(p, "utf8"));
}

test("tool-schema-verify.json is a top-level array with one tool that keeps its outputSchema", () => {
  const schema = load("tool-schema-verify.json") as Array<Record<string, unknown>>;
  assert.ok(Array.isArray(schema), "the file is a top-level array");
  assert.equal(schema.length, 1);
  assert.equal(schema[0].name, "get_verification");
  assert.ok(schema[0].inputSchema, "has an inputSchema");
  assert.ok(schema[0].outputSchema, "keeps the outputSchema for the CLEAR predicate");
});

test("tool-schema-publish.json is a top-level array with one tool", () => {
  const schema = load("tool-schema-publish.json") as Array<Record<string, unknown>>;
  assert.ok(Array.isArray(schema), "the file is a top-level array");
  assert.equal(schema.length, 1);
  assert.equal(schema[0].name, "publish_post");
  assert.ok(schema[0].inputSchema, "has an inputSchema");
});

test("neither CLI schema file uses the inlinePayload API wrapper", () => {
  for (const name of ["tool-schema-verify.json", "tool-schema-publish.json"]) {
    const schema = load(name) as unknown;
    assert.ok(!(schema as Record<string, unknown>).inlinePayload, `${name} has no inlinePayload wrapper`);
  }
});
