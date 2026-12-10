import test from "node:test";
import assert from "node:assert/strict";

import { createSummaryService } from "../memory/summary.service.js";
import { memoryKeys } from "../../../shared/memory/keys.js";
import { createFakeMemoryModel, createFakeRedis } from "./helpers/fakes.mjs";

const USER = "a".repeat(24);
const CONV = "c".repeat(24);

const messages = (count) =>
  Array.from({ length: count }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    content: `message ${index}`,
  }));

const makeService = (overrides = {}) => {
  let calls = 0;
  const service = createSummaryService({
    SummaryModel: createFakeMemoryModel(),
    redis: null,
    summarize: async ({ previous, messages: window }) => {
      calls += 1;
      return `${previous ? `${previous} | ` : ""}summary of ${window.length}`;
    },
    triggerMessages: 4,
    recentMessages: 1,
    ...overrides,
  });

  return { service, calls: () => calls };
};

test("does not summarize below the trigger threshold", async () => {
  const { service, calls } = makeService();

  const result = await service.maybeSummarize(USER, CONV, messages(3));
  assert.equal(result, null);
  assert.equal(calls(), 0);
});

test("summarizes once the conversation crosses the threshold", async () => {
  const { service, calls } = makeService();

  const saved = await service.maybeSummarize(USER, CONV, messages(4));
  assert.equal(calls(), 1);
  assert.equal(saved.messageCount, 3);
  assert.match(saved.summary, /summary of 3/);

  const fetched = await service.getSummary(USER, CONV);
  assert.equal(fetched.summary, saved.summary);
});

test("does not re-summarize when only one new message arrived", async () => {
  const { service, calls } = makeService();

  const first = await service.maybeSummarize(USER, CONV, messages(4));
  assert.equal(calls(), 1);

  const second = await service.maybeSummarize(USER, CONV, messages(4), first);
  assert.equal(calls(), 1);
  assert.deepEqual(second, first);
});

test("respects an in-flight summary lock", async () => {
  const redis = createFakeRedis();
  await redis.set(memoryKeys.summaryLock(USER, CONV), "1", "EX", 60, "NX");

  const { service, calls } = makeService({ redis });

  const result = await service.maybeSummarize(USER, CONV, messages(6));
  assert.equal(result, null);
  assert.equal(calls(), 0);
});

test("clearSummary removes the stored summary", async () => {
  const { service } = makeService();

  await service.maybeSummarize(USER, CONV, messages(4));
  assert.ok(await service.getSummary(USER, CONV));

  await service.clearSummary(USER, CONV);
  assert.equal(await service.getSummary(USER, CONV), null);
});
