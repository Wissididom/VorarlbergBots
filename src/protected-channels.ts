import type { Message } from "discord.js";
import { fetchMember } from "./utils.js";

// In protected channels, every message is reposted through a webhook and the
// original is deleted, so that its author can't edit or delete it anymore.

function idsFromEnv(name: string): string[] {
  return (process.env[name] ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id);
}

export function protectedChannelIds(): string[] {
  return idsFromEnv("DEP_ALLOWED_CHANNEL_IDS");
}

// Originals that are being deleted by the bot, see `wasReposted`.
const reposted = new Set<string>();

/**
 * Whether the bot deleted this message because it was reposted. Such a
 * deletion isn't logged. Only returns true once per message.
 */
export function wasReposted(messageId: string): boolean {
  return reposted.delete(messageId);
}

/**
 * Discord doesn't allow every display name for webhooks, e.g. none that
 * contain "discord" or look like it.
 */
function isUsernameError(err: unknown): boolean {
  return err instanceof Error && err.message.includes("username[");
}

/** Reposts the message if it is in a protected channel. */
export async function handleProtectedChannel(message: Message) {
  if (!protectedChannelIds().includes(message.channelId)) return;
  if (message.webhookId || message.author.bot || !message.inGuild()) return;
  const { channel } = message;
  if (!("fetchWebhooks" in channel)) return;
  const member =
    message.member ??
    (await fetchMember(message.guild.members, message.author));
  if (!member) return; // Already left the server, so the roles are unknown
  const exemptRoleIds = idsFromEnv("DEP_ALLOWED_ROLE_IDS");
  if (exemptRoleIds.some((id) => member.roles.cache.has(id))) return;
  // If anything up to the repost fails it throws, so the original message is
  // only deleted after it was reposted.
  const botUser = message.client.user;
  const webhook =
    (await channel.fetchWebhooks()).find(
      (webhook) => webhook.owner?.id == botUser.id && webhook.token,
    ) ??
    (await channel.createWebhook({
      name: "Repost-Webhook",
      avatar: botUser.displayAvatarURL(),
      reason: "Webhook to delete and repost things",
    }));
  const repost = {
    username: member.displayName,
    avatarURL: member.displayAvatarURL(),
    content: message.content,
    files: [...message.attachments.values()],
    allowedMentions: { parse: [] },
  };
  try {
    await webhook.send(repost);
  } catch (err) {
    if (!isUsernameError(err)) throw err;
    await webhook.send({ ...repost, username: `Nutzer ${message.author.id}` });
  }
  reposted.add(message.id);
  try {
    await message.delete();
  } catch (err) {
    reposted.delete(message.id);
    throw err;
  }
}
