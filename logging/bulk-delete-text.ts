import { DateTime } from "luxon";
import type { Message, PartialMessage } from "discord.js";
import type { StoredMessage } from "../database/sqlite.ts";

/**
 * Text for the log file of bulk-deleted messages. For messages that aren't
 * cached (partial), the stored copy is used, if there is one.
 */
export function formatDeletedMessage(
  message: Message | PartialMessage,
  stored: StoredMessage | undefined,
  timezone: string | undefined,
): string {
  const time = DateTime.fromMillis(message.createdTimestamp)
    .setZone(timezone)
    .toFormat("dd.MM.yyyy HH:mm:ss");
  const authorId = message.author?.id ?? stored?.authorId;
  const username =
    message.author?.username ??
    (authorId && message.client.users.cache.get(authorId)?.username);
  const author = authorId
    ? `${username ?? "Unbekannter Name"} (${authorId})`
    : "Unbekannter User";
  const lines = [`[${time}] ${author} - Nachrichten-ID: ${message.id}`];
  const content = message.content || stored?.content;
  if (content) lines.push(content);
  for (const attachment of message.attachments?.values() ?? []) {
    lines.push(`<Anhang: ${attachment.name} - ${attachment.url}>`);
  }
  if (lines.length < 2) {
    lines.push(message.partial ? "<Inhalt unbekannt>" : "<Kein Text>");
  }
  return lines.join("\n");
}
