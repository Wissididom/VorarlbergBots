import { Client } from "discord.js";
import Database from "../database/sqlite.ts";
import { missingFiles } from "../features.ts";
import {
  fetchYoutubeFeed,
  formatYoutubeNotification,
  isChannelId,
  loadYoutubeNotifiers,
  newVideos,
  type YoutubeNotifier,
} from "../youtube.ts";

/** Sends a notification and returns whether that worked. */
async function send(
  client: Client,
  channelId: string,
  content: string,
): Promise<boolean> {
  try {
    const channel = await client.channels.fetch(channelId);
    if (!channel?.isSendable()) {
      console.error(
        `YouTube notification channel ${channelId} is not a text channel`,
      );
      return false;
    }
    await channel.send({
      content,
      // The messages are written by the bot's operator and are meant to ping
      // the roles they mention.
      allowedMentions: { parse: ["roles", "everyone"] },
    });
    return true;
  } catch (err) {
    console.error(`Failed to send YouTube notification to ${channelId}:`, err);
    return false;
  }
}

/** Announces the new videos of one YouTube channel. */
export async function checkYoutubeChannel(
  client: Client,
  db: Database,
  youtubeChannelId: string,
  notifiers: YoutubeNotifier[],
  fetchFeed = fetchYoutubeFeed,
) {
  const feed = await fetchFeed(youtubeChannelId);
  const seenIds = db.getSeenYoutubeVideos(youtubeChannelId);
  if (!seenIds) {
    // First check of this channel: don't announce its existing videos.
    db.addSeenYoutubeVideos(
      youtubeChannelId,
      feed.videos.map((v) => v.id),
    );
    return;
  }
  for (const video of newVideos(feed.videos, seenIds)) {
    let sent = false;
    for (const { discordChannelId, message } of notifiers) {
      const content = formatYoutubeNotification(
        message,
        feed.channelName,
        video,
      );
      if (await send(client, discordChannelId, content)) sent = true;
    }
    // If it couldn't be sent at all, try again next time.
    if (sent) db.addSeenYoutubeVideos(youtubeChannelId, [video.id]);
  }
}

const exportObj = {
  name: "youtube",
  description: "background worker that announces new YouTube videos",
  cron: "0 */5 * * * *", // Every 5 minutes
  missingConfig: () => missingFiles("youtube-notifications.json"),
  run: async (client: Client, db: Database) => {
    const byChannel = Map.groupBy(
      await loadYoutubeNotifiers(),
      (notifier) => notifier.youtubeChannelId,
    );
    for (const [channelId, notifiers] of byChannel) {
      if (!isChannelId(channelId)) {
        console.error(
          `"${channelId}" in youtube-notifications.json is not a YouTube channel ID (UC…)`,
        );
        continue;
      }
      // One failing channel shouldn't stop the others.
      try {
        await checkYoutubeChannel(client, db, channelId, notifiers);
      } catch (err) {
        console.error(`Failed to check YouTube channel ${channelId}:`, err);
      }
    }
  },
};

export default exportObj;
