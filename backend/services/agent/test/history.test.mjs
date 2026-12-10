import test from "node:test";
import assert from "node:assert/strict";

import { createHistoryService } from "../memory/history.service.js";
import { createFakeRedis } from "./helpers/fakes.mjs";

const USER = "a".repeat(24);
const CONV = "c".repeat(24);
const OTHER_CONV = "d".repeat(24);

const msg = (role, content) => ({ role, content });

test("history keeps chronological order regardless of Redis head insertion", async () => {
  const redis = createFakeRedis();
  const history = createHistoryService({ redis });

  await history.append(USER, CONV, msg("user", "hello"));
  await history.append(USER, CONV, msg("assistant", "hi there"));

  const recent = await history.getRecent(USER, CONV, 10);
  assert.deepEqual(
    recent.map((entry) => entry.content),
    ["hello", "hi there"]
  );
});

test("history is isolated per conversation and user", async () => {
  const redis = createFakeRedis();
  const history = createHistoryService({ redis });

  await history.append(USER, CONV, msg("user", "conversation one"));
  await history.append(USER, OTHER_CONV, msg("user", "conversation two"));

  assert.deepEqual(
    (await history.getRecent(USER, CONV, 10)).map((entry) => entry.content),
    ["conversation one"]
  );
  assert.deepEqual(
    (await history.getRecent(USER, OTHER_CONV, 10)).map((entry) => entry.content),
    ["conversation two"]
  );
});

test("history trims to the configured store limit", async () => {
  const redis = createFakeRedis();
  const history = createHistoryService({ redis, storeLimit: 3 });

  for (const content of ["m1", "m2", "m3", "m4", "m5"]) {
    await history.append(USER, CONV, msg("user", content));
  }

  assert.equal(await history.size(USER, CONV), 3);
  assert.deepEqual(
    (await history.getRecent(USER, CONV, 10)).map((entry) => entry.content),
    ["m3", "m4", "m5"]
  );
});

test("popLeadingAssistant only removes a trailing assistant turn", async () => {
  const redis = createFakeRedis();
  const history = createHistoryService({ redis });

  await history.append(USER, CONV, msg("user", "question"));
  await history.append(USER, CONV, msg("assistant", "answer"));

  const popped = await history.popLeadingAssistant(USER, CONV);
  assert.equal(popped.role, "assistant");
  assert.equal(popped.content, "answer");

  const remaining = await history.getRecent(USER, CONV, 10);
  assert.deepEqual(remaining.map((entry) => entry.role), ["user"]);

  // Nothing to pop when the newest turn is a user message.
  assert.equal(await history.popLeadingAssistant(USER, CONV), null);
});

test("clear removes only the targeted conversation", async () => {
  const redis = createFakeRedis();
  const history = createHistoryService({ redis });

  await history.append(USER, CONV, msg("user", "keep me"));
  await history.append(USER, OTHER_CONV, msg("user", "delete me"));

  await history.clear(USER, OTHER_CONV);

  assert.equal(await history.size(USER, OTHER_CONV), 0);
  assert.equal(await history.size(USER, CONV), 1);
});

test("ignores empty messages", async () => {
  const redis = createFakeRedis();
  const history = createHistoryService({ redis });

  assert.equal(await history.append(USER, CONV, msg("user", "   ")), false);
  assert.equal(await history.size(USER, CONV), 0);
});
