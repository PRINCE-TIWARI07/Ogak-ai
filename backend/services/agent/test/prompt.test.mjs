import test from "node:test";
import assert from "node:assert/strict";

import {
  buildAgentMessages,
  formatSearchResults,
  trimHistory,
} from "../prompt/buildMessages.js";

test("trimHistory keeps the newest messages and starts with a user turn", () => {
  const history = [
    { role: "assistant", content: "a".repeat(10) },
    { role: "user", content: "u".repeat(10) },
    { role: "assistant", content: "b".repeat(10) },
    { role: "user", content: "c".repeat(10) },
  ];

  const trimmed = trimHistory(history, 25);
  assert.equal(trimmed[0].role, "user");
  assert.deepEqual(
    trimmed.map((entry) => entry.content),
    ["c".repeat(10)]
  );
});

test("trimHistory drops empty messages", () => {
  const trimmed = trimHistory(
    [
      { role: "user", content: "hello" },
      { role: "assistant", content: "   " },
      { role: "system", content: "ignored" },
    ],
    100
  );

  assert.deepEqual(trimmed, [{ role: "user", content: "hello" }]);
});

test("buildAgentMessages includes context and the current question", () => {
  const messages = buildAgentMessages({
    agent: "chat",
    prompt: "What stack do I use?",
    summary: "We discussed the user's stack.",
    memories: [{ type: "stack", value: "TypeScript and React" }],
    history: [{ role: "user", content: "Earlier question" }],
  });

  assert.equal(messages[0].role, "system");
  assert.match(messages[0].content, /OgakAI/);
  assert.match(messages[0].content, /Conversation summary/);
  assert.match(messages[0].content, /TypeScript and React/);

  const last = messages[messages.length - 1];
  assert.equal(last.role, "user");
  assert.equal(last.content, "What stack do I use?");
});

test("buildAgentMessages never duplicates the trailing user message", () => {
  const prompt = "Same question";

  const messages = buildAgentMessages({
    agent: "chat",
    prompt,
    history: [
      { role: "user", content: "earlier" },
      { role: "assistant", content: "earlier answer" },
      { role: "user", content: prompt },
    ],
  });

  const occurrences = messages.filter(
    (entry) => entry.role === "user" && entry.content === prompt
  );

  assert.equal(occurrences.length, 1);
});

test("search results are injected only for the search agent", () => {
  const withResults = buildAgentMessages({
    agent: "search",
    prompt: "latest news",
    searchResults: [
      { title: "Story", url: "https://example.com", content: "Details" },
    ],
  });

  assert.match(withResults[0].content, /Web search results/);
  assert.match(withResults[0].content, /example\.com/);

  const chatWithout = buildAgentMessages({
    agent: "chat",
    prompt: "hello",
    searchResults: [],
  });

  assert.doesNotMatch(chatWithout[0].content, /Web search results/);
});

test("missing search configuration is reported honestly", () => {
  assert.match(formatSearchResults(null), /not configured/i);
  assert.match(formatSearchResults([]), /No web search results/i);
});
