import test from "node:test";
import assert from "node:assert/strict";

process.env.GROQ_API_KEY ||= "test-key";
process.env.GOOGLE_API_KEY ||= "test-key";

const { parseAgentName } = await import("../graph/router.js");

test("parses clean JSON routing output", () => {
  assert.equal(parseAgentName('{"agent":"coding","reason":"code"}'), "coding");
  assert.equal(parseAgentName('{"agent":"search"}'), "search");
});

test("parses JSON wrapped in prose or fences", () => {
  assert.equal(
    parseAgentName('Here you go:\n```json\n{"agent":"search"}\n```'),
    "search"
  );
  assert.equal(
    parseAgentName('I will route this. {"agent":"coding","reason":"x"} done'),
    "coding"
  );
});

test("accepts a bare agent name", () => {
  assert.equal(parseAgentName("coding"), "coding");
});

test("defaults unknown or missing agents to chat", () => {
  assert.equal(parseAgentName('{"agent":"hacking"}'), "chat");
  assert.equal(parseAgentName(""), "chat");
  assert.equal(parseAgentName("not json at all"), "chat");
});
