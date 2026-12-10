import test from "node:test";
import assert from "node:assert/strict";

import {
  createMemoryService,
  isNearDuplicate,
} from "../memory/memory.service.js";
import { createFakeMemoryModel } from "./helpers/fakes.mjs";

const USER_A = "a".repeat(24);
const USER_B = "b".repeat(24);

const makeService = () =>
  createMemoryService({
    MemoryModel: createFakeMemoryModel(),
    redis: null,
  });

test("isNearDuplicate merges reworded facts but keeps distinct ones", () => {
  assert.equal(
    isNearDuplicate(
      "OgakAI built with React and Node.js",
      "AI platform named OgakAI built with React and Node.js"
    ),
    true
  );
  assert.equal(isNearDuplicate("TypeScript", "Python"), false);
  assert.equal(isNearDuplicate("prefers dark mode", "builds a Unity game"), false);
});

test("memories are isolated per user", async () => {
  const service = makeService();

  await service.createMemory(USER_A, {
    type: "preference",
    value: "prefers TypeScript",
  });

  assert.equal((await service.listMemories(USER_A)).length, 1);
  assert.equal((await service.listMemories(USER_B)).length, 0);
});

test("create, read, update and delete a memory", async () => {
  const service = makeService();

  const created = await service.createMemory(USER_A, {
    type: "preference",
    key: "preferred_language",
    value: "TypeScript",
    importance: 4,
  });

  const fetched = await service.getMemory(USER_A, created.id);
  assert.equal(fetched.value, "TypeScript");

  const updated = await service.updateMemory(USER_A, created.id, {
    value: "TypeScript with strict mode",
    importance: 5,
  });
  assert.equal(updated.value, "TypeScript with strict mode");
  assert.equal(updated.importance, 5);

  const deleted = await service.deleteMemory(USER_A, created.id);
  assert.equal(deleted.deleted, true);
  await assert.rejects(() => service.getMemory(USER_A, created.id));
});

test("deleteAllMemories only removes the caller's records", async () => {
  const service = makeService();

  await service.createMemory(USER_A, { type: "fact", value: "User A fact" });
  await service.createMemory(USER_B, { type: "fact", value: "User B fact" });

  const result = await service.deleteAllMemories(USER_A);
  assert.equal(result.deletedCount, 1);

  assert.equal((await service.listMemories(USER_A)).length, 0);
  assert.equal((await service.listMemories(USER_B)).length, 1);
});

test("upsertCandidates deduplicates near-identical values", async () => {
  const service = makeService();

  await service.upsertCandidates(USER_A, [
    {
      type: "project",
      key: "ogakai_project",
      value: "OgakAI built with React and Node.js",
      importance: 4,
    },
  ]);

  await service.upsertCandidates(USER_A, [
    {
      type: "project",
      key: "ai_platform",
      value: "AI platform named OgakAI built with React and Node.js",
      importance: 4,
    },
  ]);

  const memories = await service.listMemories(USER_A);
  assert.equal(memories.length, 1);
  assert.match(memories[0].value, /React and Node/);
});

test("sensitive credentials are rejected", async () => {
  const service = makeService();

  await assert.rejects(
    () =>
      service.createMemory(USER_A, {
        type: "fact",
        value: "my api_key is sk-test-secret",
      }),
    /Sensitive/i
  );
});

test("retrieveRelevant ranks by relevance without crossing users", async () => {
  const service = makeService();

  await service.createMemory(USER_A, {
    type: "stack",
    key: "stack",
    value: "TypeScript and React",
    importance: 4,
  });
  await service.createMemory(USER_A, {
    type: "project",
    key: "side_project",
    value: "mobile game with Unity",
    importance: 2,
  });
  await service.createMemory(USER_B, {
    type: "stack",
    key: "stack",
    value: "TypeScript",
    importance: 5,
  });

  const results = await service.retrieveRelevant(
    USER_A,
    "Which TypeScript stack do I use?",
    5
  );

  assert.equal(results.length, 1);
  assert.match(results[0].value, /TypeScript and React/);
});

test("expired memories are not returned", async () => {
  const model = createFakeMemoryModel();
  const service = createMemoryService({ MemoryModel: model, redis: null, ttlDays: 1 });

  const expiring = await service.createMemory(USER_A, {
    type: "fact",
    value: "should expire",
  });

  const doc = [...model._docs.values()].find(
    (item) => item._id === expiring.id
  );
  doc.expiresAt = new Date(Date.now() - 1000);

  const rows = await service.listMemories(USER_A);
  assert.equal(rows.length, 0);
});
