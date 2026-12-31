import assert from "node:assert/strict";
import { test } from "node:test";
import type { Client } from "discord.js";
import { sendBirthdayMessage } from "../../src/background-worker/birthday-message-worker.js";

async function send(env: Record<string, string>, age: number | null) {
  const sent: { to: string; content: string; allowedMentions: unknown }[] = [];
  const target = (to: string) =>
    Promise.resolve({
      send: (message: { content: string; allowedMentions: unknown }) => {
        sent.push({ to, ...message });
        return Promise.resolve();
      },
    });
  const client = {
    users: { fetch: (id: string) => target(`user ${id}`) },
    channels: { fetch: (id: string) => target(`channel ${id}`) },
  } as unknown as Client;
  const values: Record<string, string> = {
    BIRTHDAY_WISHING_MESSAGE: "Hi <mention>",
    BIRTHDAY_WISHING_MESSAGE_WITH_AGE: "Hi <mention> (<age>)",
    BIRTHDAY_PING: "",
    ...env,
  };
  const previous = Object.keys(values).map(
    (key) => [key, process.env[key]] as const,
  );
  try {
    for (const [key, value] of Object.entries(values)) process.env[key] = value;
    await sendBirthdayMessage(client, "1", age);
  } finally {
    for (const [key, value] of previous) {
      if (value == undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
  return sent;
}

test("sendBirthdayMessage: to the channel without a ping by default", async () => {
  assert.deepEqual(await send({ BIRTHDAY_WISHING_CHANNEL: "2" }, null), [
    { to: "channel 2", content: "Hi <@1>", allowedMentions: { parse: [] } },
  ]);
});

test("sendBirthdayMessage: as DM and with a ping if configured", async () => {
  assert.deepEqual(
    await send({ BIRTHDAY_WISHING_CHANNEL: "DM", BIRTHDAY_PING: "true" }, 30),
    [
      {
        to: "user 1",
        content: "Hi <@1> (30)",
        allowedMentions: { users: ["1"] },
      },
    ],
  );
});
