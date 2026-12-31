import { readFile } from "node:fs/promises";
import { Client } from "discord.js";
import Database from "../database/sqlite.ts";
import { missingEnv, missingFiles } from "../features.ts";
import { getTwitchToken } from "../twitch.ts";

async function sendChatMessage(
  accessToken: string,
  clientId: string,
  broadcasterId: string,
  senderId: string,
  message: string,
) {
  const payload = {
    broadcaster_id: broadcasterId,
    sender_id: senderId,
    message: message,
    for_source_only: "false",
  };
  const res = await fetch("https://api.twitch.tv/helix/chat/messages", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "Client-ID": clientId,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      `failed to send message: ${res.status} ${await res.text()}`,
    );
  }
  const responseText = await res.text();
  console.log(
    `Bonbon-Reminder-Message: ${new Date().toString()}: ${senderId} -> ${broadcasterId}\n${responseText}`,
  );
  return JSON.parse(responseText) as {
    data: {
      message_id: string;
      is_sent: boolean;
    }[];
  };
}

async function sendChatAnnouncement(
  accessToken: string,
  clientId: string,
  broadcasterId: string,
  senderId: string,
  message: string,
) {
  const payload = {
    message: message,
    for_source_only: "false",
  };
  const res = await fetch(
    `https://api.twitch.tv/helix/chat/announcements?broadcaster_id=${broadcasterId}&moderator_id=${senderId}`,
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${accessToken}`,
        "Client-ID": clientId,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(
      `failed to send announcement: ${res.status} ${await res.text()}`,
    );
  }
  console.log(
    `Bonbon-Reminder-Announcement: ${new Date().toString()}: ${senderId} -> ${broadcasterId}`,
  );
  return res.ok;
}

const exportObj = {
  name: "bonbon-reminder",
  description:
    "background worker that reminds to take bonbons at a given cron expression",
  cron: `0 0 ${process.env.BONBON_REMINDER_HOURS} * * *`,
  missingConfig: () => [
    ...missingEnv(
      "TWITCH_CLIENT_ID",
      "TWITCH_CLIENT_SECRET",
      "BONBON_REMINDER_HOURS",
    ),
    ...missingFiles("bonbon-reminder.json"),
  ],
  run: async (_client: Client, _db: Database) => {
    const clientId = process.env.TWITCH_CLIENT_ID;
    const clientSecret = process.env.TWITCH_CLIENT_SECRET;
    if (!clientId || !clientSecret) return;
    const config: {
      channelIds: string[];
      senderId: string;
      textMessage: string;
      useAnnouncements: boolean;
    }[] = JSON.parse(await readFile("bonbon-reminder.json", "utf8"));
    const token = await getTwitchToken(clientId, clientSecret);
    for (const configEntry of config) {
      for (const channelId of configEntry.channelIds) {
        // One failing channel shouldn't stop the reminder for the others.
        try {
          if (configEntry.useAnnouncements) {
            await sendChatAnnouncement(
              token.access_token,
              clientId,
              channelId,
              configEntry.senderId,
              configEntry.textMessage,
            );
          } else {
            await sendChatMessage(
              token.access_token,
              clientId,
              channelId,
              configEntry.senderId,
              configEntry.textMessage,
            );
          }
        } catch (err) {
          console.error(
            `Bonbon reminder for channel ${channelId} failed:`,
            err,
          );
        }
      }
    }
  },
};

export default exportObj;
