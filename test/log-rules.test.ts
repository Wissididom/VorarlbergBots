import assert from "node:assert/strict";
import { test } from "node:test";
import {
  channelIdsOf,
  type LogConfig,
  matchesIgnoreLists,
  roleIdsOf,
  timeoutChange,
  truncate,
} from "../src/log-rules.js";

const config: LogConfig = {
  loggingChannel: "log",
  ignoredChannels: ["channel"],
  ignoredRoles: ["role"],
  ignoredMemberRoles: ["bots"],
  events: [
    { name: "a", ignoredChannels: ["own"], ignoredMemberRoles: ["mods"] },
    { name: "b" },
  ],
};

test("matchesIgnoreLists: global and event lists both apply", () => {
  const ignored = (event: string, id: string) =>
    matchesIgnoreLists(config, event, { channelIds: [id] });
  assert.deepEqual(
    [ignored("a", "channel"), ignored("a", "own")],
    [true, true],
  );
  assert.deepEqual(
    [ignored("b", "channel"), ignored("b", "own")],
    [true, false],
  );
  assert.equal(ignored("a", "other"), false);
});

test("matchesIgnoreLists: member roles are separate from roles", () => {
  const match = (ids: Parameters<typeof matchesIgnoreLists>[2]) =>
    matchesIgnoreLists(config, "a", ids);
  assert.equal(match({ roleIds: ["role"] }), true);
  assert.equal(match({ memberRoleIds: ["role"] }), false);
  assert.equal(match({ memberRoleIds: ["bots"] }), true);
  assert.equal(match({ memberRoleIds: ["mods"] }), true);
  assert.equal(match({ roleIds: ["bots"] }), false);
  assert.equal(match({ channelIds: [null, undefined] }), false);
  assert.equal(match({}), false);
});

test("matchesIgnoreLists: works without any lists", () => {
  const empty = { loggingChannel: "log", events: [] };
  assert.equal(matchesIgnoreLists(empty, "a", { channelIds: ["1"] }), false);
});

test("channelIdsOf: includes the category, also for threads", () => {
  assert.deepEqual(channelIdsOf({ id: "1", parentId: "category" }), [
    "1",
    "category",
    undefined,
  ]);
  const thread = {
    id: "thread",
    parentId: "1",
    parent: { parentId: "category" },
  };
  assert.deepEqual(channelIdsOf(thread), ["thread", "1", "category"]);
  assert.deepEqual(channelIdsOf(null), [undefined, undefined, undefined]);
});

test("roleIdsOf: empty for unknown members", () => {
  assert.deepEqual(roleIdsOf({ roles: { cache: new Map([["1", {}]]) } }), [
    "1",
  ]);
  assert.deepEqual(roleIdsOf(null), []);
});

test("timeoutChange: added, extended, removed and expired", () => {
  const now = 1000;
  assert.equal(timeoutChange(null, 2000, now), "added");
  assert.equal(timeoutChange(2000, 3000, now), "added");
  assert.equal(timeoutChange(500, 2000, now), "added"); // Previous one expired
  assert.equal(timeoutChange(2000, null, now), "removed");
  assert.equal(timeoutChange(2000, 2000, now), null); // Something else changed
  assert.equal(timeoutChange(500, null, now), null);
  assert.equal(timeoutChange(500, 500, now), null);
  assert.equal(timeoutChange(null, null, now), null);
});

test("truncate: only shortens long text", () => {
  assert.equal(truncate("abc", 3), "abc");
  assert.equal(truncate("abcd", 3), "ab…");
});
