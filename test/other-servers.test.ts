import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { Guild } from "discord.js";
import { leaveOtherServer } from "../src/other-servers.js";

const { warn, error } = console;
let left: string[];
let errors: number;

beforeEach(() => {
  left = [];
  errors = 0;
  process.env.GUILD = "1";
  console.warn = () => {};
  console.error = () => errors++;
});

afterEach(() => {
  delete process.env.GUILD;
  Object.assign(console, { warn, error });
});

function fakeGuild(id: string, fails = false) {
  return {
    id,
    name: `Server ${id}`,
    leave: () => {
      if (fails) return Promise.reject(new Error("failed"));
      left.push(id);
      return Promise.resolve();
    },
  } as unknown as Guild;
}

test("leaveOtherServer: only stays on the configured server", async () => {
  for (const id of ["1", "2", "3"]) await leaveOtherServer(fakeGuild(id));
  assert.deepEqual(left, ["2", "3"]);
});

test("leaveOtherServer: never leaves if GUILD isn't set", async () => {
  for (const value of [undefined, "", " "]) {
    if (value == undefined) delete process.env.GUILD;
    else process.env.GUILD = value;
    await leaveOtherServer(fakeGuild("2"));
  }
  assert.deepEqual(left, []);
});

test("leaveOtherServer: doesn't throw if leaving fails", async () => {
  await leaveOtherServer(fakeGuild("2", true));
  assert.equal(errors, 1);
});
