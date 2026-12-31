import assert from "node:assert/strict";
import { test } from "node:test";
import type { Client } from "discord.js";
import { checkYoutubeChannel } from "../src/background-worker/youtube-worker.js";
import type Database from "../src/database/sqlite.js";
import {
  formatYoutubeNotification,
  isChannelId,
  newVideos,
  parseYoutubeFeed,
  type YoutubeVideo,
} from "../src/youtube.js";

const DAY = 24 * 60 * 60 * 1000;

function video(id: string, ageMs = 0): YoutubeVideo {
  const url = `https://www.youtube.com/watch?v=${id}`;
  return { id, title: `Title ${id}`, url, published: Date.now() - ageMs };
}

test("parseYoutubeFeed: reads channel and videos", () => {
  // Shortened real feed. media:title and the channel's own dates and links
  // must not be mixed up with those of the video.
  const feed = parseYoutubeFeed(`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <title>Kanal &amp; Co</title>
 <published>2007-08-23T00:34:43+00:00</published>
 <entry>
  <id>yt:video:abc</id>
  <yt:videoId>abc</yt:videoId>
  <title>Tom &amp; Jerry &lt;3 &quot;Teil 1&quot;</title>
  <published>2026-12-23T20:00:01+00:00</published>
  <media:group><media:title>Anderer Titel</media:title></media:group>
 </entry>
</feed>`);
  assert.deepEqual(feed, {
    channelName: "Kanal & Co",
    videos: [
      {
        id: "abc",
        title: 'Tom & Jerry <3 "Teil 1"',
        url: "https://www.youtube.com/watch?v=abc",
        published: Date.parse("2026-12-23T20:00:01Z"),
      },
    ],
  });
});

test("parseYoutubeFeed: channel without videos", () => {
  assert.deepEqual(parseYoutubeFeed("<feed><title>Neu</title></feed>"), {
    channelName: "Neu",
    videos: [],
  });
});

test("parseYoutubeFeed: keeps titles as text", () => {
  const { videos } = parseYoutubeFeed(
    "<feed><title>x</title>" +
      ["007", "It&#39;s &#x1F31E;", "&amp;lt;", "<![CDATA[a < b]]>", ""]
        .map(
          (title, i) =>
            `<entry><yt:videoId>0${i}</yt:videoId><title>${title}</title></entry>`,
        )
        .join("") +
      "</feed>",
  );
  assert.deepEqual(
    videos.map(({ id, title }) => [id, title]),
    [
      ["00", "007"],
      ["01", "It's 🌞"],
      ["02", "&lt;"],
      ["03", "a < b"],
      ["04", ""],
    ],
  );
});

test("parseYoutubeFeed: throws for anything but a feed", () => {
  for (const xml of ["", "<html></html>", "<feed><entry>"]) {
    assert.throws(() => parseYoutubeFeed(xml));
  }
});

test("newVideos: unseen, not too old, oldest first", () => {
  const videos = [
    video("c"),
    video("b", DAY),
    video("a"),
    video("old", 8 * DAY),
  ];
  assert.deepEqual(
    newVideos(videos, new Set(["a"])).map((v) => v.id),
    ["b", "c"],
  );
});

test("isChannelId: handles are not accepted", () => {
  assert.equal(isChannelId("UC_x5XG1OV2P6uZZ5FSM9Ttw"), true);
  assert.equal(isChannelId("@GoogleDevelopers"), false);
  assert.equal(isChannelId("UCshort"), false);
});

test("formatYoutubeNotification: inserts titles literally", () => {
  assert.equal(
    formatYoutubeNotification("{name}: {title} {url} {title}", "Kanal", {
      ...video("x"),
      title: "$& {url}",
    }),
    "Kanal: $& {url} https://www.youtube.com/watch?v=x $& {url}",
  );
});

test("checkYoutubeChannel: announces every video exactly once", async () => {
  let seen: Set<string> | undefined;
  const db = {
    getSeenYoutubeVideos: () => seen,
    addSeenYoutubeVideos: (_channel: string, ids: string[]) => {
      seen = new Set([...(seen ?? []), ...ids]);
    },
  } as unknown as Database;
  const sent: string[] = [];
  let broken = false;
  const client = {
    channels: {
      fetch: (id: string) =>
        Promise.resolve({
          isSendable: () => id != "wrong" && !broken,
          send: ({ content }: { content: string }) => {
            sent.push(`${id}: ${content}`);
            return Promise.resolve();
          },
        }),
    },
  } as unknown as Client;
  const notifiers = ["1", "wrong"].map((discordChannelId) => ({
    youtubeChannelId: "yt",
    discordChannelId,
    message: "{title}",
  }));
  const check = async (...videos: YoutubeVideo[]) => {
    const { error } = console;
    console.error = () => {};
    try {
      await checkYoutubeChannel(client, db, "yt", notifiers, () =>
        Promise.resolve({ channelName: "Kanal", videos }),
      );
    } finally {
      console.error = error;
    }
    return sent.splice(0);
  };
  const [a, b, c, d] = ["a", "b", "c", "d"].map((id, i) => video(id, 9 - i));
  assert.deepEqual(await check(a), []); // First check
  assert.deepEqual(await check(a), []);
  assert.deepEqual(await check(c, b, a), ["1: Title b", "1: Title c"]);
  assert.deepEqual(await check(c, b, a), []);
  broken = true;
  assert.deepEqual(await check(d, c, b, a), []);
  broken = false;
  assert.deepEqual(await check(d, c, b, a), ["1: Title d"]); // Retried
  assert.deepEqual(await check(d, c, b, a), []);
});
