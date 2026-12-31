import assert from "node:assert/strict";
import { test } from "node:test";
import { Collection, type Message } from "discord.js";
import {
  handleProtectedChannel,
  wasReposted,
} from "../src/protected-channels.js";

type Sent = { username: string; content: string; allowedMentions: unknown };

/** Handles a message and returns what was reposted and deleted. */
async function handle(
  options: {
    channelId?: string;
    roles?: string[];
    data?: Record<string, unknown>;
    sendError?: Error;
    usernameError?: Error;
    deleteError?: Error;
    hasWebhook?: boolean;
  } = {},
) {
  process.env.DEP_ALLOWED_CHANNEL_IDS = "protected, other";
  process.env.DEP_ALLOWED_ROLE_IDS = "exempt";
  const sent: Sent[] = [];
  let deleted = 0,
    created = 0;
  const displayAvatarURL = () => "https://example.com/avatar.png";
  const webhook = {
    owner: { id: "bot" },
    token: "token",
    send: (message: Sent) => {
      if (options.sendError) return Promise.reject(options.sendError);
      if (options.usernameError && message.username == "User") {
        return Promise.reject(options.usernameError);
      }
      sent.push(message);
      return Promise.resolve();
    },
  };
  const message = {
    id: "1",
    channelId: options.channelId ?? "protected",
    author: { id: "5", bot: false },
    client: { user: { id: "bot", displayAvatarURL } },
    inGuild: () => true,
    content: "text",
    attachments: new Collection(),
    member: {
      displayName: "User",
      displayAvatarURL,
      roles: {
        cache: new Collection((options.roles ?? []).map((id) => [id, { id }])),
      },
    },
    channel: {
      fetchWebhooks: () =>
        Promise.resolve(
          new Collection([
            ["1", { ...webhook, owner: { id: "someone else" } }],
            ...(options.hasWebhook === false
              ? []
              : [["2", webhook] as [string, typeof webhook]]),
          ]),
        ),
      createWebhook: () => {
        created++;
        return Promise.resolve(webhook);
      },
    },
    delete: () => {
      if (options.deleteError) return Promise.reject(options.deleteError);
      deleted++;
      return Promise.resolve();
    },
    ...options.data,
  } as unknown as Message;
  let error: unknown;
  try {
    await handleProtectedChannel(message);
  } catch (err) {
    error = err;
  } finally {
    delete process.env.DEP_ALLOWED_CHANNEL_IDS;
    delete process.env.DEP_ALLOWED_ROLE_IDS;
  }
  return { sent, deleted, created, error, reposted: wasReposted("1") };
}

test("handleProtectedChannel: reposts and deletes without pings", async () => {
  const { sent, deleted, created, reposted } = await handle();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].username, "User");
  assert.equal(sent[0].content, "text");
  assert.deepEqual(sent[0].allowedMentions, { parse: [] });
  assert.deepEqual([deleted, created, reposted], [1, 0, true]);
  assert.equal(wasReposted("1"), false); // Only once
});

test("handleProtectedChannel: creates its own webhook if needed", async () => {
  const { sent, created } = await handle({ hasWebhook: false });
  assert.deepEqual([sent.length, created], [1, 1]);
});

test("handleProtectedChannel: keeps messages that can't be reposted", async () => {
  const sendError = new Error("Missing Permissions");
  const { deleted, error, reposted } = await handle({ sendError });
  assert.equal(error, sendError);
  assert.deepEqual([deleted, reposted], [0, false]);
});

test("handleProtectedChannel: a later deletion is logged if deleting failed", async () => {
  const { reposted } = await handle({ deleteError: new Error("x") });
  assert.equal(reposted, false);
});

test("handleProtectedChannel: skips other channels, bots and exempt roles", async () => {
  for (const options of [
    { channelId: "unlisted" },
    { roles: ["exempt"] },
    { data: { webhookId: "1" } },
    { data: { author: { id: "5", bot: true } } },
    { data: { inGuild: () => false } },
  ]) {
    const { sent, deleted } = await handle(options);
    assert.deepEqual([sent.length, deleted], [0, 0]);
  }
});

test("handleProtectedChannel: uses the ID if Discord rejects the name", async () => {
  const usernameError = new Error(
    'Invalid Form Body\nusername[USERNAME_INVALID_CONTAINS]: Username cannot contain "discord"',
  );
  const { sent, deleted } = await handle({ usernameError });
  assert.deepEqual(
    sent.map((message) => message.username),
    ["Nutzer 5"],
  );
  assert.equal(deleted, 1);
});
