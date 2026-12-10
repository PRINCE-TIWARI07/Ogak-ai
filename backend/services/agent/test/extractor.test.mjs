import test from "node:test";
import assert from "node:assert/strict";

process.env.GROQ_API_KEY ||= "test-key";
process.env.GOOGLE_API_KEY ||= "test-key";

const { shouldExtractMemories, parseCandidates } = await import(
  "../memory/extractor.js"
);

test("shouldExtractMemories triggers on durable intent", () => {
  assert.equal(
    shouldExtractMemories({ message: "Remember that I use TypeScript" }),
    true
  );
  assert.equal(
    shouldExtractMemories({ message: "From now on call me Prince" }),
    true
  );
});

test("shouldExtractMemories skips casual or sensitive messages", () => {
  assert.equal(
    shouldExtractMemories({ message: "What is the weather today?" }),
    false
  );
  assert.equal(
    shouldExtractMemories({ message: "Remember my api_key is sk-secret" }),
    false
  );
});

test("shouldExtractMemories can run on a cadence", () => {
  const recentMessages = [
    { role: "user" },
    { role: "user" },
    { role: "user" },
  ];

  assert.equal(
    shouldExtractMemories({
      message: "Just a normal message",
      recentMessages,
      every: 3,
    }),
    true
  );
});

test("parseCandidates keeps valid, unique memories and caps the batch", () => {
  const raw = JSON.stringify({
    memories: [
      { type: "preference", key: "language", value: "TypeScript" },
      { type: "preference", key: "language", value: "TypeScript duplicate" },
      { type: "project", key: "project", value: "OgakAI" },
      { type: "stack", key: "db", value: "PostgreSQL" },
      { type: "stack", key: "cache", value: "Redis" },
      { type: "nonsense", key: "bad", value: "ignored" },
      { type: "fact", key: "secret", value: "my password is hunter2" },
    ],
  });

  const candidates = parseCandidates(raw);

  assert.equal(candidates.length, 3);
  assert.equal(candidates[0].key, "language");
  assert.ok(candidates.every((item) => item.type !== "nonsense"));
  assert.ok(candidates.every((item) => !/password/i.test(item.value)));
});

test("parseCandidates recovers JSON from model chatter", () => {
  const raw =
    'Sure! Here are the memories:\n[{"type":"goal","key":"goal","value":"learn Rust"}]\nDone.';

  const candidates = parseCandidates(raw);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].value, "learn Rust");
});

test("parseCandidates tolerates malformed output", () => {
  assert.deepEqual(parseCandidates("not json"), []);
  assert.deepEqual(parseCandidates(""), []);
});
