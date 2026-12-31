import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type ChatInputCommandInteraction,
  MessageFlags,
  PermissionsBitField,
  SlashCommandBuilder,
} from "discord.js";
import {
  type Command,
  handleCommand,
  toRegisterJSON,
} from "../src/command-handler.js";
import type Database from "../src/database/sqlite.js";

const { BanMembers, KickMembers } = PermissionsBitField.Flags;
const db = null as unknown as Database;

function fakeCommand(options: Partial<Command> = {}): Command {
  return {
    name: "test",
    permissions: [],
    registerObject: () =>
      new SlashCommandBuilder().setName("test").setDescription("Test"),
    runInteraction: () => Promise.resolve(),
    ...options,
  };
}

/** Runs a command and returns the calls that answered the interaction. */
async function run(
  command: Command,
  state: { deferred?: boolean; replied?: boolean; permissions?: bigint } = {},
  replyError?: Error,
) {
  const calls: { method: string; ephemeral: boolean; content: string }[] = [];
  const answer =
    (method: string) => (options: { content: string; flags?: number }) => {
      if (replyError) return Promise.reject(replyError);
      calls.push({
        method,
        ephemeral: options.flags == MessageFlags.Ephemeral,
        content: options.content,
      });
      return Promise.resolve();
    };
  const interaction = {
    commandName: "test",
    deferred: state.deferred ?? false,
    replied: state.replied ?? false,
    memberPermissions: new PermissionsBitField(state.permissions ?? 0n),
    reply: answer("reply"),
    editReply: answer("editReply"),
    followUp: answer("followUp"),
  } as unknown as ChatInputCommandInteraction;
  const { error, warn } = console;
  console.error = console.warn = () => {};
  try {
    await handleCommand([command], interaction, db);
  } finally {
    Object.assign(console, { error, warn });
  }
  return calls;
}

test("handleCommand: runs commands without answering itself", async () => {
  let runs = 0;
  const runInteraction = () => {
    runs++;
    return Promise.resolve();
  };
  assert.deepEqual(await run(fakeCommand({ runInteraction })), []);
  assert.equal(runs, 1);
});

test("handleCommand: requires all permissions", async () => {
  let runs = 0;
  const command = fakeCommand({
    permissions: [BanMembers, KickMembers],
    runInteraction: () => {
      runs++;
      return Promise.resolve();
    },
  });
  for (const permissions of [0n, BanMembers]) {
    const [call, ...others] = await run(command, { permissions });
    assert.equal(others.length, 0);
    assert.equal(call.ephemeral, true);
    assert.match(call.content, /keine Berechtigung/);
  }
  assert.equal(runs, 0);
  await run(command, { permissions: BanMembers | KickMembers });
  await run(command, { permissions: PermissionsBitField.Flags.Administrator });
  assert.equal(runs, 2);
});

test("handleCommand: answers unknown and disabled commands", async () => {
  for (const command of [
    fakeCommand({ name: "other" }),
    fakeCommand({ missingConfig: () => ["X"] }),
  ]) {
    const [call] = await run(command);
    assert.equal(call.ephemeral, true);
    assert.match(call.content, /nicht verfügbar/);
  }
});

test("handleCommand: reports errors", async () => {
  const command = fakeCommand({
    runInteraction: () => Promise.reject(new Error("secret details")),
  });
  const methods = [];
  for (const state of [
    {},
    { deferred: true },
    { deferred: true, replied: true },
  ]) {
    const [call] = await run(command, state);
    assert.match(call.content, /Fehler aufgetreten/);
    assert.doesNotMatch(call.content, /secret/);
    methods.push(call.method);
  }
  assert.deepEqual(methods, ["reply", "editReply", "followUp"]);
});

test("handleCommand: doesn't throw if answering fails", async () => {
  await run(fakeCommand({ name: "other" }), {}, new Error("expired"));
});

test("toRegisterJSON: server only, hidden without permissions", () => {
  const open = toRegisterJSON(fakeCommand());
  assert.deepEqual(open.contexts, [0]);
  assert.equal(open.default_member_permissions, null);
  const restricted = toRegisterJSON(
    fakeCommand({ permissions: [BanMembers, KickMembers] }),
  );
  assert.equal(
    restricted.default_member_permissions,
    (BanMembers | KickMembers).toString(),
  );
});
