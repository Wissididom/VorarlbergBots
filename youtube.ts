import { parse, type XmlElement } from "@std/xml";

export type YoutubeVideo = {
  id: string;
  title: string;
  url: string;
  /** When it was published (ms). */
  published: number;
};

export type YoutubeFeed = {
  channelName: string;
  /** The latest videos (up to 15), newest first. */
  videos: YoutubeVideo[];
};

export type YoutubeNotifier = {
  /** ID of the YouTube channel, starts with "UC". Not the @handle. */
  youtubeChannelId: string;
  /** Discord channel to post the notification in. */
  discordChannelId: string;
  /**
   * Message text. Placeholders: {name}, {title}, {url}. May contain role or
   * @everyone mentions, which will ping.
   */
  message: string;
};

/** Videos published longer ago than this are never announced. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export async function loadYoutubeNotifiers(
  path = "youtube-notifications.json",
): Promise<YoutubeNotifier[]> {
  return JSON.parse(await Deno.readTextFile(path));
}

export function isChannelId(id: string): boolean {
  return /^UC[\w-]{22}$/.test(id);
}

function children(element: XmlElement, name: string): XmlElement[] {
  return element.children.filter((child): child is XmlElement =>
    child.type == "element" && child.name.raw == name
  );
}

function text(element: XmlElement, name: string): string {
  return (children(element, name)[0]?.children ?? [])
    .map((child) => "text" in child ? child.text : "").join("").trim();
}

export function parseYoutubeFeed(xml: string): YoutubeFeed {
  const { root } = parse(xml);
  return {
    channelName: text(root, "title"),
    videos: children(root, "entry").map((entry) => {
      const id = text(entry, "yt:videoId");
      return {
        id,
        title: text(entry, "title"),
        url: `https://www.youtube.com/watch?v=${id}`,
        published: Date.parse(text(entry, "published")),
      };
    }).filter((video) => video.id),
  };
}

export async function fetchYoutubeFeed(
  channelId: string,
): Promise<YoutubeFeed> {
  const res = await fetch(
    `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`,
    { signal: AbortSignal.timeout(30_000) },
  );
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`failed to get YouTube feed: ${res.status}`);
  }
  return parseYoutubeFeed(await res.text());
}

/**
 * The videos to announce, oldest first. The feed only contains the latest
 * videos, so if one is deleted, an older one appears in it again. That's why
 * old videos aren't announced, even if they haven't been seen yet.
 */
export function newVideos(
  videos: YoutubeVideo[],
  seenIds: Set<string>,
  now = Date.now(),
): YoutubeVideo[] {
  return videos
    .filter((video) =>
      !seenIds.has(video.id) && now - video.published <= MAX_AGE_MS
    )
    .sort((a, b) => a.published - b.published);
}

export function formatYoutubeNotification(
  template: string,
  channelName: string,
  video: YoutubeVideo,
): string {
  // Functions, because "$" has a special meaning in replacement strings.
  return template
    .replaceAll("{url}", () => video.url)
    .replaceAll("{name}", () => channelName)
    .replaceAll("{title}", () => video.title);
}
