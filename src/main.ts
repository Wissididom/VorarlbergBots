import {
  ActivityType,
  Client,
  Events,
  GatewayIntentBits,
  GuildMember,
  type Interaction,
  Message,
  Partials,
} from "discord.js";

import {
  getDatabase,
  getDisabledCommands,
  getRegisterArray,
  handleApplicationCommands,
} from "./commands.js";
import { registerCommands } from "./setupCommands.js";
import { scheduleWorkers } from "./background-worker/background-worker.js";
import {
  handleChannelCreate,
  handleChannelDelete,
  handleChannelUpdate,
  handleGuildBanAdd,
  handleGuildBanRemove,
  handleGuildEmojiCreate,
  handleGuildEmojiDelete,
  handleGuildEmojiUpdate,
  handleGuildMemberAdd,
  handleGuildMemberRemove,
  handleGuildMemberUpdate,
  handleGuildRoleCreate,
  handleGuildRoleDelete,
  handleGuildRoleUpdate,
  handleMessageBulkDelete,
  handleMessageDelete,
  handleMessageUpdate,
  handleUserUpdate,
  handleVoiceStateUpdate,
  loadLogConfig,
} from "./logging.js";
import { handleLevelling } from "./levelling.js";
import {
  checkGuild,
  EXIT_CONFIG,
  isLevellingEnabled,
  missingEnv,
} from "./features.js";
import { syncCommands } from "./command-sync.js";
import { handleHoneypot } from "./honeypot.js";
import {
  handleProtectedChannel,
  protectedChannelIds,
  wasReposted,
} from "./protected-channels.js";
import { leaveOtherServer } from "./other-servers.js";
import { rememberRemovedMember } from "./member-history.js";
import { forgetStoredMessage, storeMessage } from "./message-store.js";

const exitHandler = async (signal: string) => {
  console.log(`Received ${signal}`);
  await getDatabase().close();
  process.exit(0);
};

process.on("SIGINT", () => exitHandler("SIGINT"));
process.on("SIGTERM", () => exitHandler("SIGTERM"));
process.on("unhandledRejection", (reason) => {
  // Keep the bot running if an async event handler fails (e.g. missing
  // audit-log permission or a deleted log channel).
  console.error("Unhandled Rejection:", reason);
});
process.on("uncaughtException", async (error) => {
  console.error("Uncaught Exception:", error);
  await getDatabase().close();
  process.exit(1);
});

const args = process.argv.slice(2);

const client = new Client({
  intents: [
    GatewayIntentBits.AutoModerationConfiguration,
    GatewayIntentBits.AutoModerationExecution,
    GatewayIntentBits.DirectMessageReactions,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildExpressions,
    GatewayIntentBits.GuildIntegrations,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildScheduledEvents,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildWebhooks,
    GatewayIntentBits.Guilds,
    GatewayIntentBits.MessageContent,
  ],
  partials: [
    Partials.User,
    Partials.Channel,
    Partials.GuildMember,
    Partials.Message,
    Partials.Reaction,
  ],
});

client.on(Events.ClientReady, async (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
  const guildId = process.env.GUILD;
  const error = checkGuild(guildId, [...readyClient.guilds.cache.keys()]);
  if (error) {
    console.error(error);
    await getDatabase().close();
    process.exit(EXIT_CONFIG);
  }
  const guild = readyClient.guilds.cache.get(guildId!)!; // Checked above
  console.log(`Server: ${guild.name}`);
  // Also catches servers the bot was added to while it was offline.
  for (const joined of readyClient.guilds.cache.values()) {
    await leaveOtherServer(joined);
  }
  console.log(
    `Levelling: ${isLevellingEnabled() ? "on" : "off"}, honeypot: ${
      missingEnv("HONEYPOT_CHANNEL").length == 0 ? "on" : "off"
    }, protected channels: ${protectedChannelIds().length}, log events: ${
      (await loadLogConfig()).events.length
    }, commands of unconfigured features: ${
      getDisabledCommands().join(", ") || "none"
    }`,
  );
  const activityName = process.env.ACTIVITY_NAME?.trim();
  if (activityName) {
    readyClient.user.setActivity({
      name: activityName,
      type: ActivityType.Watching,
    });
  }
  scheduleWorkers(readyClient, getDatabase());
  await syncCommands(
    readyClient.rest,
    readyClient.application.id,
    getRegisterArray(),
  );
  // Load every member once, so leave/kick/ban logs always know a member's
  // roles and join date. discord.js keeps the cache up to date afterwards.
  guild.members
    .fetch()
    .then((members) =>
      console.log(`Cached ${members.size} members of ${guild.name}`),
    )
    .catch((err) =>
      console.error(`Failed to fetch members of ${guild.name}:`, err),
    );
});

client.on(Events.GuildCreate, leaveOtherServer);

client.on(Events.MessageCreate, async (msg: Message) => {
  storeMessage(msg).catch((err) =>
    console.error(`Failed to store message ${msg.id}:`, err),
  );
  if (msg.author.system || msg.author.bot) return;
  const honeypotTriggered = await handleHoneypot(msg, {
    channelId: process.env.HONEYPOT_CHANNEL,
    logChannelId: process.env.HONEYPOT_LOG_CHANNEL,
  });
  if (honeypotTriggered) return; // Don't repost the message or give XP for it
  // One of them failing must not affect the other.
  try {
    await handleProtectedChannel(msg);
  } catch (err) {
    console.error(`Failed to repost message ${msg.id}:`, err);
  }
  if (isLevellingEnabled()) {
    await handleLevelling(getDatabase(), msg);
  }
});

client.on(Events.InteractionCreate, async (interaction: Interaction) => {
  await handleApplicationCommands(interaction);
});

client.on(Events.ChannelCreate, handleChannelCreate);

client.on(Events.ChannelDelete, handleChannelDelete);

client.on(Events.ChannelUpdate, handleChannelUpdate);

client.on(Events.GuildEmojiCreate, handleGuildEmojiCreate);

client.on(Events.GuildEmojiDelete, handleGuildEmojiDelete);

client.on(Events.GuildEmojiUpdate, handleGuildEmojiUpdate);

client.on(Events.GuildBanAdd, handleGuildBanAdd);

client.on(Events.GuildBanRemove, handleGuildBanRemove);

client.on(Events.GuildMemberAdd, async (member: GuildMember) => {
  // TODO: Maybe Welcome messages
  return await handleGuildMemberAdd(member);
});

client.on(Events.GuildMemberRemove, rememberRemovedMember);

client.on(Events.GuildMemberRemove, handleGuildMemberRemove);

client.on(Events.GuildMemberUpdate, handleGuildMemberUpdate);

// The log handlers read the stored copy, so only update or forget it after
// they are done.
client.on(Events.MessageDelete, async (message) => {
  try {
    if (!wasReposted(message.id)) await handleMessageDelete(message);
  } finally {
    forgetStoredMessage(message.id);
  }
});

client.on(Events.MessageBulkDelete, async (messages, channel) => {
  try {
    await handleMessageBulkDelete(messages, channel);
  } finally {
    for (const id of messages.keys()) forgetStoredMessage(id);
  }
});

client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
  try {
    await handleMessageUpdate(oldMessage, newMessage);
  } finally {
    await storeMessage(newMessage);
  }
});

client.on(Events.GuildRoleCreate, handleGuildRoleCreate);

client.on(Events.GuildRoleDelete, handleGuildRoleDelete);

client.on(Events.GuildRoleUpdate, handleGuildRoleUpdate);

client.on(Events.UserUpdate, handleUserUpdate);

client.on(Events.VoiceStateUpdate, handleVoiceStateUpdate);

if (args.length > 0 && args[0] != "register") {
  // Don't start the bot on a typo: it might already be running.
  console.error(
    `Unknown argument "${
      args[0]
    }". Use "register" to register the slash commands or no argument to start the bot.`,
  );
  process.exit(1);
}

if (missingEnv("DISCORD_TOKEN").length > 0) {
  console.error(
    "DISCORD_TOKEN not found! You must specify your Discord bot token as DISCORD_TOKEN environment variable or put it in a `.env` file.",
  );
  process.exit(EXIT_CONFIG);
} else if (args[0] == "register") {
  try {
    await registerCommands(process.env.DISCORD_TOKEN!);
  } catch (err) {
    console.error("Failed to register the commands:", err);
    process.exit(1);
  }
  process.exit(0);
} else {
  await loadLogConfig(); // Exits if it is missing
  try {
    await client.login(process.env.DISCORD_TOKEN);
  } catch (err) {
    console.error("Failed to log in:", err);
    // Anything else, e.g. no network, may work after a restart.
    const isConfigError = ["TokenInvalid", "DisallowedIntents"].includes(
      (err as { code?: string }).code ?? "",
    );
    await getDatabase().close();
    process.exit(isConfigError ? EXIT_CONFIG : 1);
  }
}
