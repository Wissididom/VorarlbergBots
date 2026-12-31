import assert from "node:assert/strict";
import { test } from "node:test";
import { searchMembers } from "../src/member-search.js";

const members = [
  { id: "1", username: "lamalian", globalName: "LamaLian", nickname: null },
  { id: "2", username: "lama_fan", globalName: null, nickname: "Lamafan 🦙" },
  { id: "3", username: "bob", globalName: "Bobby", nickname: "der lama" },
  { id: "4", username: "alice", globalName: "Alice", nickname: null },
];
const ids = (query: string, limit?: number) =>
  searchMembers(members, query, limit).map((m) => m.id);

test("searchMembers: exact, then prefix, then substring", () => {
  assert.deepEqual(ids("lamalian"), ["1"]);
  assert.deepEqual(ids("lama"), ["2", "1", "3"]);
});

test("searchMembers: case-insensitive, matches all name kinds", () => {
  assert.deepEqual(ids("BOBBY"), ["3"]);
  assert.deepEqual(ids("Der Lama"), ["3"]);
  assert.deepEqual(ids("🦙"), ["2"]);
});

test("searchMembers: by ID and with leading @", () => {
  assert.deepEqual(ids("4"), ["4"]);
  assert.deepEqual(ids("@alice"), ["4"]);
});

test("searchMembers: no or empty match, limit", () => {
  assert.deepEqual(ids("zzz"), []);
  assert.deepEqual(ids("   "), []);
  assert.deepEqual(ids("a", 2).length, 2);
});
