import BirthdayRoleWorker from "./birthday-role-worker.js";
import BirthdayMessageWorker from "./birthday-message-worker.js";
import BonbonReminderWorker from "./bonbon-reminder.js";
import MessageCleanupWorker from "./message-cleanup-worker.js";
import RemindWorker from "./remind-worker.js";
import TwitchLiveWorker from "./twitch-live-worker.js";
import YoutubeWorker from "./youtube-worker.js";
import { schedule } from "node-cron";
import { Client } from "discord.js";
import Database from "../database/sqlite.js";
import { getTimezone } from "../utils.js";
import type { Configurable } from "../features.js";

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
