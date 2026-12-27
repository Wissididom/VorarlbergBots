import BirthdayRoleWorker from "./birthday-role-worker.ts";
import BirthdayMessageWorker from "./birthday-message-worker.ts";
import BonbonReminderWorker from "./bonbon-reminder.ts";
import MessageCleanupWorker from "./message-cleanup-worker.ts";
import RemindWorker from "./remind-worker.ts";
import TwitchLiveWorker from "./twitch-live-worker.ts";
import YoutubeWorker from "./youtube-worker.ts";
import { schedule } from "node-cron";
import { Client } from "discord.js";
import Database from "../database/sqlite.ts";
import { getTimezone } from "../utils.ts";
import type { Configurable } from "../features.ts";

type Worker = Configurable & {
  name: string;
  description: string;
  cron: string;
  run: (client: Client, db: Database) => Promise<void>;
};

const workers: Worker[] = [
  BirthdayRoleWorker,
  BirthdayMessageWorker,
  BonbonReminderWorker,
  MessageCleanupWorker,
  RemindWorker,
  TwitchLiveWorker,
  YoutubeWorker,
];

export function scheduleWorkers(client: Client, db: Database) {
  for (const worker of workers) {
    const missing = worker.missingConfig?.() ?? [];
    if (missing.length > 0) {
      console.log(
        `Skipped ${worker.name} worker, not configured: ${missing.join(", ")}`,
      );
      continue;
    }
    try {
      schedule(
        worker.cron,
        async () => {
          try {
            await worker.run(client, db);
          } catch (err) {
            console.error(`Error running ${worker.name} worker:`, err);
          }
        },
        {
          timezone: getTimezone(),
        },
      );
      console.log(`Scheduled ${worker.name} worker for cron "${worker.cron}"`);
    } catch (err) {
      // e.g. an invalid BIRTHDAY_WISHING_HOUR or BONBON_REMINDER_HOURS. Skip
      // this worker instead of aborting the loop and skipping all the rest.
      console.error(
        `Not scheduling ${worker.name} worker (cron "${worker.cron}"): ${
          (err as Error).message
        }`,
      );
    }
  }
}
