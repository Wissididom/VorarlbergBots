import { Buffer } from "node:buffer";
import {
  AttachmentBuilder,
  EmbedBuilder,
  Events,
  type GuildTextBasedChannel,
  type Message,
  type PartialMessage,
  type ReadonlyCollection,
} from "discord.js";
import { getDatabase } from "../commands.ts";
import { getChannelByEventName, isIgnored } from "../logging.ts";
import { channelIdsOf, roleIdsOf } from "../log-rules.ts";
import { getTimezone } from "../utils.ts";
import { formatDeletedMessage } from "./bulk-delete-text.ts";

export default async function handleMessageBulkDelete(
  messages: ReadonlyCollection<string, Message | PartialMessage>,
  channel: GuildTextBasedChannel,
) {
  const logChannel = await getChannelByEventName(
    channel.client,
    Events.MessageBulkDelete,
  );
  if (!logChannel) return; // Don't handle event, if logChannel is not set
  if (
    await isIgnored(Events.MessageBulkDelete, {
      channelIds: channelIdsOf(channel),
    })
  )
    return;
  const sorted = [];
  for (const message of messages.values()) {
    const ignored = await isIgnored(Events.MessageBulkDelete, {
      memberRoleIds: roleIdsOf(message.member),
    });
    if (!ignored) sorted.push(message);
  }
  if (sorted.length < 1) return;
  sorted.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  const entries = sorted.map((message) => ({
    message,
    stored: message.partial
      ? getDatabase().getStoredMessage(message.id)
      : undefined,
  }));
  const unknown = entries.filter(
    ({ message, stored }) => message.partial && !stored,
  );
  const text = entries
    .map(({ message, stored }) =>
      formatDeletedMessage(message, stored, getTimezone()),
    )
    .join("\n\n");
  await logChannel.send({
    embeds: [
      new EmbedBuilder()
        .setTitle("Mehrere Nachrichten gelöscht")
        .setFields(
          {
            name: "Kanal",
            value: `<#${channel.id}> (${channel.name})`,
            inline: true,
          },
          { name: "Anzahl", value: `${sorted.length}`, inline: true },
          {
            name: "Davon mit unbekanntem Inhalt",
            value: `${unknown.length}`,
            inline: true,
          },
        )
        .setFooter({ text: `Kanal-ID: ${channel.id}` })
        .setTimestamp(),
    ],
    // The messages wouldn't fit into an embed.
    files: [
      new AttachmentBuilder(Buffer.from(text), {
        name: `nachrichten-${channel.id}.txt`,
      }),
    ],
  });
}
