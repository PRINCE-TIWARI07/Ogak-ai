import { randomBytes } from "node:crypto";

export const newObjectId = () => randomBytes(12).toString("hex");

const toComparable = (value) =>
  value instanceof Date ? value.getTime() : value;

const compare = (a, b) => {
  const av = toComparable(a);
  const bv = toComparable(b);

  if (av === bv) return 0;
  return av < bv ? -1 : 1;
};

const conditionMatches = (docValue, condition) => {
  if (condition && typeof condition === "object" && !Array.isArray(condition)) {
    if ("$gt" in condition) {
      return docValue != null && compare(docValue, condition.$gt) > 0;
    }

    if ("$in" in condition) {
      return condition.$in.some((item) => String(item) === String(docValue));
    }
  }

  if (condition === null) {
    return docValue == null;
  }

  return docValue === condition;
};

const matches = (doc, filter = {}) => {
  for (const [key, condition] of Object.entries(filter)) {
    if (key === "$or") {
      if (!condition.some((clause) => matches(doc, clause))) {
        return false;
      }
      continue;
    }

    if (key === "_id") {
      if (String(doc._id) !== String(condition)) {
        return false;
      }
      continue;
    }

    if (!conditionMatches(doc[key], condition)) {
      return false;
    }
  }

  return true;
};

const equalityFilter = (filter = {}) => {
  const out = {};

  for (const [key, value] of Object.entries(filter)) {
    if (!key.startsWith("$") && key !== "_id") {
      out[key] = value;
    }
  }

  return out;
};

export function createFakeMemoryModel() {
  const docs = new Map();

  const applyUpdate = (doc, update = {}) => {
    if (update.$set) {
      Object.assign(doc, update.$set);
    }

    doc.updatedAt = new Date();
  };

  const buildQuery = (getter) => {
    const state = { sort: null, limit: Infinity };
    const query = {
      sort(spec) {
        state.sort = spec;
        return query;
      },
      limit(value) {
        state.limit = value;
        return query;
      },
      lean() {
        return Promise.resolve(getter(state));
      },
      then(resolve, reject) {
        return Promise.resolve(getter(state)).then(resolve, reject);
      },
    };

    return query;
  };

  return {
    _docs: docs,

    find(filter = {}) {
      return buildQuery((state) => {
        let rows = [...docs.values()].filter((doc) => matches(doc, filter));

        if (state.sort) {
          const [[field, direction]] = Object.entries(state.sort);
          rows = [...rows].sort((a, b) =>
            direction < 0 ? compare(b[field], a[field]) : compare(a[field], b[field])
          );
        }

        return rows.slice(0, state.limit);
      });
    },

    findOne(filter = {}) {
      return buildQuery(() =>
        [...docs.values()].find((doc) => matches(doc, filter)) ?? null
      );
    },

    async findOneAndUpdate(filter = {}, update = {}, options = {}) {
      const existing = [...docs.values()].find((doc) => matches(doc, filter));

      if (existing) {
        applyUpdate(existing, update);
        return existing;
      }

      if (!options.upsert) {
        return null;
      }

      const now = new Date();
      const doc = {
        _id: newObjectId(),
        createdAt: now,
        updatedAt: now,
        ...equalityFilter(filter),
        ...(update.$setOnInsert ?? {}),
        ...(update.$set ?? {}),
      };

      docs.set(doc._id, doc);
      return doc;
    },

    async deleteOne(filter = {}) {
      const doc = [...docs.values()].find((item) => matches(item, filter));

      if (!doc) {
        return { deletedCount: 0 };
      }

      docs.delete(doc._id);
      return { deletedCount: 1 };
    },

    async deleteMany(filter = {}) {
      let deletedCount = 0;

      for (const doc of [...docs.values()]) {
        if (matches(doc, filter)) {
          docs.delete(doc._id);
          deletedCount += 1;
        }
      }

      return { deletedCount };
    },

    async updateMany(filter = {}, update = {}) {
      let modifiedCount = 0;

      for (const doc of docs.values()) {
        if (matches(doc, filter)) {
          applyUpdate(doc, update);
          modifiedCount += 1;
        }
      }

      return { modifiedCount };
    },
  };
}

export function createFakeRedis() {
  const store = new Map();

  return {
    store,

    async lpush(key, value) {
      const list = store.get(key) ?? [];
      list.unshift(value);
      store.set(key, list);
      return list.length;
    },

    async ltrim(key, start, stop) {
      const list = store.get(key) ?? [];
      const end = stop < 0 ? list.length + stop + 1 : stop + 1;
      store.set(key, list.slice(start, end));
      return "OK";
    },

    async expire() {
      return 1;
    },

    async lrange(key, start, stop) {
      const list = store.get(key) ?? [];
      const end = stop < 0 ? list.length + stop + 1 : stop + 1;
      return list.slice(start, end);
    },

    async llen(key) {
      return (store.get(key) ?? []).length;
    },

    async lpop(key) {
      const list = store.get(key) ?? [];
      return list.length ? list.shift() : null;
    },

    async del(key) {
      return store.delete(key) ? 1 : 0;
    },

    async get(key) {
      const value = store.get(key);
      return typeof value === "string" ? value : null;
    },

    async set(key, value, ...args) {
      if (args.includes("NX") && store.has(key)) {
        return null;
      }

      store.set(key, value);
      return "OK";
    },
  };
}
