import { ChannelType, Client, TextChannel } from "discord.js";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { EXIT_CONFIG } from "./features.ts";
import {
  type EventIds,
  type LogConfig,
  matchesIgnoreLists,
} from "./log-rules.ts";
import { fileExists } from "./utils.ts";

export { default as handleChannelCreate } from "./logging/channel-create.ts";
export { default as handleChannelDelete } from "./logging/channel-delete.ts";
export { default as handleChannelUpdate } from "./logging/channel-update.ts";
export { default as handleGuildEmojiCreate } from "./logging/guild-emoji-create.ts";
export { default as handleGuildEmojiDelete } from "./logging/guild-emoji-delete.ts";
export { default as handleGuildEmojiUpdate } from "./logging/guild-emoji-update.ts";
export { default as handleGuildBanAdd } from "./logging/guild-ban-add.ts";
export { default as handleGuildBanRemove } from "./logging/guild-ban-remove.ts";
export { default as handleGuildMemberAdd } from "./logging/guild-member-add.ts";
export { default as handleGuildMemberRemove } from "./logging/guild-member-remove.ts";
export { default as handleGuildMemberUpdate } from "./logging/guild-member-update.ts";
export { default as handleMessageBulkDelete } from "./logging/message-bulk-delete.ts";
export { default as handleMessageDelete } from "./logging/message-delete.ts";
export { default as handleMessageUpdate } from "./logging/message-update.ts";
export { default as handleGuildRoleCreate } from "./logging/guild-role-create.ts";
export { default as handleGuildRoleDelete } from "./logging/guild-role-delete.ts";
export { default as handleGuildRoleUpdate } from "./logging/guild-role-update.ts";
export { default as handleUserUpdate } from "./logging/user-update.ts";
export { default as handleVoiceStateUpdate } from "./logging/voice-state-update.ts";

let logConfig: Promise<LogConfig> | undefined;

// Loaded from the working directory rather than relative to this module,
// because every instance has its own.
export function loadLogConfig(): Promise<LogConfig> {
  logConfig ??= (async () => {
    const path = resolve("log-config.ts");
    if (!(await fileExists(path))) {
      console.error(
        "log-config.ts doesn't exist! Please copy log-config.example.ts to log-config.ts and adjust it's values!",
      );
      process.exit(EXIT_CONFIG);
    }
    const { href } = pathToFileURL(path);
    // The directory of an instance has no node_modules, so look up packages
    // imported by log-config.ts (discord.js) from here instead.
    registerHooks({
      resolve: (specifier, context, nextResolve) =>
        context.parentURL == href && !/^(\.|\/|\w+:)/.test(specifier)
          ? nextResolve(specifier, { ...context, parentURL: import.meta.url })
          : nextResolve(specifier, context),
    });
    return (await import(href)).default;
  })();
  return logConfig;
}

const logChannels: { [key: string]: TextChannel } = {};

async function fetchLogChannel(client: Client, channelId: string) {
  if (!(channelId in logChannels)) {
    const channel = await client.channels.fetch(channelId);
    if (channel instanceof TextChannel) {
      logChannels[channelId] = channel;
    }
  }
  return logChannels[channelId];
}

export async function getChannelByEventName(client: Client, eventName: string) {
  const { events, loggingChannel } = await loadLogConfig();
  const event = events.find((e) => e.name == eventName);
  if (!event) {
    return undefined; // Events not listed in log-config.ts aren't logged.
  }
  return await fetchLogChannel(client, event.channel || loggingChannel);
}

/** Whether an event should not be logged, see `ignored…` in log-config.ts. */
export async function isIgnored(
  eventName: string,
  ids: EventIds,
): Promise<boolean> {
  return matchesIgnoreLists(await loadLogConfig(), eventName, ids);
}

/** Whether `eventName` is listed in log-config.ts and not ignored for `ids`. */
export async function isLogged(
  eventName: string,
  ids: EventIds,
): Promise<boolean> {
  const { events } = await loadLogConfig();
  return (
    events.some((e) => e.name == eventName) &&
    !(await isIgnored(eventName, ids))
  );
}

export function getChannelTypeAsString(type: ChannelType) {
  switch (type) {
    case ChannelType.AnnouncementThread:
      return "Ankündigungsthread";
    case ChannelType.DM:
      return "DM";
    case ChannelType.GroupDM:
      return "Gruppen-DM";
    case ChannelType.GuildAnnouncement:
      return "Ankündigungskanal";
    case ChannelType.GuildCategory:
      return "Kategorie";
    case ChannelType.GuildDirectory:
      return "Kanal im Student Hub";
    case ChannelType.GuildForum:
      return "Forum";
    case ChannelType.GuildMedia:
      return "Medienkanal";
    case ChannelType.GuildStageVoice:
      return "Stage-Kanal";
    case ChannelType.GuildText:
      return "Textkanal";
    case ChannelType.GuildVoice:
      return "Sprachkanal";
    case ChannelType.PrivateThread:
      return "privater Thread";
    case ChannelType.PublicThread:
      return "öffentlicher Thread";
    default:
      return "N/A";
  }
}
