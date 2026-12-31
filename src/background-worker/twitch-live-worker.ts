import { Client, EmbedBuilder } from "discord.js";
import Database from "../database/sqlite.js";
import { missingEnv, missingFiles } from "../features.js";
import {
  getCachedAppToken,
  getLiveStreams,
  type TwitchStream,
} from "../twitch.js";
import {
  formatNotification,
  LiveTracker,
  loadTwitchNotifiers,
  streamUrl,
  type TwitchNotifier,
} from "../twitch-notifications.js";

const tracker = new LiveTracker();

function notifiersFor(notifiers: TwitchNotifier[], stream: TwitchStream) {
  return notifiers.filter(
    (notifier) => notifier.twitchLogin.toLowerCase() == stream.user_login,
  );
}

async function send(
  client: Client,
  channelId: string,
  stream: TwitchStream,
  message: { content: string; embeds?: EmbedBuilder[] },
) {
  try {
    const channel = await client.channels.fetch(channelId);
    if (!channel?.isSendable()) {
      console.error(
        `Twitch notification channel ${channelId} is not a text channel`,
      );
      return;
    }
    await channel.send({
      ...message,
      // The messages are written by the bot's operator and are meant to ping
      // the roles they mention.
      allowedMentions: { parse: ["roles", "everyone"] },
    });
  } catch (err) {
    console.error(
      `Failed to send Twitch notification for ${stream.user_login} to ${channelId}:`,
      err,
    );
  }
}

const exportObj = {
  name: "twitch-live",
  description: "background worker that announces Twitch streams going live",
  cron: "*/30 * * * * *", // Every 30 seconds
  missingConfig: () => [
    ...missingEnv("TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET"),
    ...missingFiles("twitch-notifications.json"),
  ],
  run: async (client: Client, _db: Database) => {
    const clientId = process.env.TWITCH_CLIENT_ID;
    const clientSecret = process.env.TWITCH_CLIENT_SECRET;
    if (!clientId || !clientSecret) return;
    const notifiers = await loadTwitchNotifiers();
    if (notifiers.length == 0) return;
    const logins = [
      ...new Set(notifiers.map((n) => n.twitchLogin.toLowerCase())),
    ];
    const token = await getCachedAppToken(clientId, clientSecret);
    const live = await getLiveStreams(token, clientId, logins);
    const { wentLive, wentOffline } = tracker.update(live);
    for (const stream of wentLive) {
      const embed = new EmbedBuilder()
        .setTitle(stream.title || stream.user_name)
        .setURL(streamUrl(stream))
        .setAuthor({ name: stream.user_name, url: streamUrl(stream) })
        .addFields({ name: "Kategorie", value: stream.game_name || "N/A" })
        .setImage(
          // Cache buster, so Discord doesn't show an old thumbnail.
          `${stream.thumbnail_url.replace(
            "{width}x{height}",
            "1280x720",
          )}?t=${Date.now()}`,
        )
        .setTimestamp(new Date(stream.started_at));
      for (const notifier of notifiersFor(notifiers, stream)) {
        await send(client, notifier.discordChannelId, stream, {
          content: formatNotification(notifier.message, stream),
          embeds: [embed],
        });
      }
    }
    for (const stream of wentOffline) {
      for (const notifier of notifiersFor(notifiers, stream)) {
        if (!notifier.offlineMessage) continue;
        await send(client, notifier.discordChannelId, stream, {
          content: formatNotification(notifier.offlineMessage, stream),
        });
      }
    }
  },
};

export default exportObj;
