import Database from "./database/sqlite.js";

import Ban from "./commands/ban.js";
import Birthday from "./commands/birthday.js";
import BonbonReminderAuth from "./commands/bonbon-reminder-auth.js";
import Clear from "./commands/clear.js";
import ForgetBirthday from "./commands/forget-birthday.js";
import Kick from "./commands/kick.js";
import Levels from "./commands/levels.js";
import LookupUser from "./commands/lookup-user.js";
import Mute from "./commands/mute.js";
import NextBirthdays from "./commands/next-birthdays.js";
import Ping from "./commands/ping.js";
import Rank from "./commands/rank.js";
import RememberBirthday from "./commands/remember-birthday.js";
import Remind from "./commands/remind.js";
import RoleInfo from "./commands/roleinfo.js";
import ServerInfo from "./commands/serverinfo.js";
import SetAvatar from "./commands/set-avatar.js";
import SetBanner from "./commands/set-banner.js";
import SetUserBirthday from "./commands/set-user-birthday.js";
import SetUsername from "./commands/set-username.js";
import Setup from "./commands/setup.js";
import Unban from "./commands/unban.js";
import Unmute from "./commands/unmute.js";
import UnsetUserBirthday from "./commands/unset-user-birthday.js";
import UserInfo from "./commands/userinfo.js";
import Warn from "./commands/warn.js";
import {
  type Command,
  handleCommand,
  toRegisterJSON,
} from "./command-handler.js";
import { isEnabled } from "./features.js";
import type { Interaction } from "discord.js";

const db = new Database();

export function getDatabase() {
  return db;
}

const commands: Command[] = [
  Ban,
  Birthday,
  BonbonReminderAuth,
  Clear,
  ForgetBirthday,
  Kick,
  Levels,
  LookupUser,
  Mute,
  NextBirthdays,
  Ping,
  Rank,
  RememberBirthday,
  Remind,
  RoleInfo,
  ServerInfo,
  SetAvatar,
  SetBanner,
  SetUserBirthday,
  SetUsername,
  Setup,
  Unban,
  Unmute,
  UnsetUserBirthday,
  UserInfo,
  Warn,
];

export async function handleApplicationCommands(interaction: Interaction) {
  if (interaction.isChatInputCommand()) {
    await handleCommand(commands, interaction, db);
  }
}

/** Names of the commands whose feature isn't configured. */
export function getDisabledCommands(): string[] {
  return commands.filter((c) => !isEnabled(c)).map((c) => c.name);
}

export function getRegisterArray() {
  return commands.filter(isEnabled).map(toRegisterJSON);
}
