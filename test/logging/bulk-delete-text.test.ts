import assert from "node:assert/strict";
import { test } from "node:test";
import type { Message } from "discord.js";
import type { StoredMessage } from "../../src/database/sqlite.js";
import { formatDeletedMessage } from "../../src/logging/bulk-delete-text.js";

const createdTimestamp = Date.parse("2026-12-27T11:00:00Z");

function format(
  message: Record<string, unknown>,
  stored?: { content: string },
) {
  return formatDeletedMessage(
    {
      id: "1",
      createdTimestamp,
      client: { users: { cache: new Map([["7", { username: "cached" }]]) } },
      attachments: new Map(),
      ...message,
    } as unknown as Message,
    stored && ({ ...stored, authorId: "7" } as StoredMessage),
    "Europe/Berlin",
  ).split("\n");
}

test("formatDeletedMessage: cached message with attachment", () => {
  assert.deepEqual(
    format({
      partial: false,
      author: { id: "5", username: "user" },
      content: "Hallo",
      attachments: new Map([["1", { name: "a.png", url: "https://x/a.png" }]]),
    }),
    [
      "[27.12.2026 12:00:00] user (5) - Nachrichten-ID: 1",
      "Hallo",
      "<Anhang: a.png - https://x/a.png>",
    ],
  );
});

test("formatDeletedMessage: uncached message uses the stored copy", () => {
  assert.deepEqual(
    format({ partial: true, author: null, content: null }, { content: "alt" }),
    ["[27.12.2026 12:00:00] cached (7) - Nachrichten-ID: 1", "alt"],
  );
});

test("formatDeletedMessage: marks unknown and empty content", () => {
  assert.deepEqual(format({ partial: true, author: null, content: null }), [
    "[27.12.2026 12:00:00] Unbekannter User - Nachrichten-ID: 1",
    "<Inhalt unbekannt>",
  ]);
  assert.equal(
    format({
      partial: false,
      author: { id: "5", username: "user" },
      content: "",
    })[1],
    "<Kein Text>",
  );
});
