import {
  ActivityType,
  Client,
  Events,
  GatewayIntentBits,
  GuildMember,
  Interaction,
  Message,
  Partials,
} from "discord.js";

import {
  getDatabase,
  getDisabledCommands,
  handleApplicationCommands,
} from "./commands.ts";
import { registerCommands } from "./setupCommands.ts";
import { scheduleWorkers } from "./background-worker/background-worker.ts";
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
} from "./logging.ts";
import { handleLevelling } from "./levelling.ts";
import {
  checkGuild,
  EXIT_CONFIG,
  isLevellingEnabled,
  missingEnv,
} from "./features.ts";
import { handleHoneypot } from "./honeypot.ts";
import {
  handleProtectedChannel,
  protectedChannelIds,
  wasReposted,
} from "./protected-channels.ts";
import { rememberRemovedMember } from "./member-history.ts";
import { forgetStoredMessage, storeMessage } from "./message-store.ts";

const exitHandler = async (signal: string) => {
  console.log(`Received ${signal}`);
  await getDatabase().close();
  Deno.exit(0);
};

Deno.addSignalListener("SIGINT", () => exitHandler("SIGINT"));
Deno.addSignalListener("SIGTERM", () => exitHandler("SIGTERM"));
addEventListener("unhandledrejection", (event) => {
  // Keep the bot running if an async event handler fails (e.g. missing
  // audit-log permission or a deleted log channel).
  event.preventDefault();
  console.error("Unhandled Rejection:", event.reason);
});
addEventListener("error", async (event) => {
  console.error("Uncaught Exception:", event.error);
  await getDatabase().close();
  Deno.exit(1);
});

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

client.on(Events.ClientReady, async () => {
  console.log(`Logged in as ${client.user?.tag}`);
  const guildId = Deno.env.get("GUILD");
  const error = checkGuild(guildId, [...client.guilds.cache.keys()]);
  if (error) {
    console.error(error);
    await getDatabase().close();
    Deno.exit(EXIT_CONFIG);
  }
  console.log(`Server: ${client.guilds.cache.get(guildId!)?.name}`);
  const others = client.guilds.cache.filter((guild) => guild.id != guildId);
  if (others.size > 0) {
    console.warn(
      `The bot is also on other servers, but an instance is meant for one. Their logs and levels get mixed up: ${
        others.map((guild) => `${guild.name} (${guild.id})`).join(", ")
      }`,
    );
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
  const activityName = Deno.env.get("ACTIVITY_NAME")?.trim();
  if (activityName) {
    client.user?.setActivity({
      name: activityName,
      type: ActivityType.Watching,
    });
  }
  scheduleWorkers(client, getDatabase());
  // Load every member once, so leave/kick/ban logs always know a member's
  // roles and join date. discord.js keeps the cache up to date afterwards.
  for (const guild of client.guilds.cache.values()) {
    guild.members.fetch()
      .then((members) =>
        console.log(`Cached ${members.size} members of ${guild.name}`)
      )
      .catch((err) =>
        console.error(`Failed to fetch members of ${guild.name}:`, err)
      );
  }
});

client.on(Events.MessageCreate, async (msg: Message) => {
  storeMessage(msg).catch((err) =>
    console.error(`Failed to store message ${msg.id}:`, err)
  );
  if (msg.author.system || msg.author.bot) return;
  const honeypotTriggered = await handleHoneypot(msg, {
    channelId: Deno.env.get("HONEYPOT_CHANNEL"),
    logChannelId: Deno.env.get("HONEYPOT_LOG_CHANNEL"),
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

if (Deno.args.length > 0 && Deno.args[0] != "register") {
  // Don't start the bot on a typo: it might already be running.
  console.error(
    `Unknown argument "${
      Deno.args[0]
    }". Use "register" to register the slash commands or no argument to start the bot.`,
  );
  Deno.exit(1);
}

if (missingEnv("DISCORD_TOKEN").length > 0) {
  console.error(
    "DISCORD_TOKEN not found! You must specify your Discord bot token as DISCORD_TOKEN environment variable or put it in a `.env` file.",
  );
  Deno.exit(EXIT_CONFIG);
} else if (Deno.args[0] == "register") {
  try {
    await registerCommands(Deno.env.get("DISCORD_TOKEN")!);
  } catch (err) {
    console.error("Failed to register the commands:", err);
    Deno.exit(1);
  }
  Deno.exit(0);
} else {
  await loadLogConfig(); // Exits if it is missing
  try {
    await client.login(Deno.env.get("DISCORD_TOKEN"));
  } catch (err) {
    console.error("Failed to log in:", err);
    // Anything else, e.g. no network, may work after a restart.
    const isConfigError = ["TokenInvalid", "DisallowedIntents"].includes(
      (err as { code?: string }).code ?? "",
    );
    await getDatabase().close();
    Deno.exit(isConfigError ? EXIT_CONFIG : 1);
  }
}
