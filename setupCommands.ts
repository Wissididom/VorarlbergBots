import {
  REST,
  type RESTGetAPICurrentUserResult,
  type RESTPutAPIApplicationCommandsResult,
  Routes,
} from "discord.js";
import { getRegisterArray } from "./commands.ts";

/**
 * Registers the slash commands of all configured features at Discord. This
 * replaces the previous list, so commands of disabled features are removed.
 */
export async function registerCommands(token: string) {
  const rest = new REST().setToken(token);
  const registerArray = getRegisterArray();
  console.log(
    `Started refreshing ${registerArray.length} application (/) commands.`,
  );
  const user = (await rest.get(Routes.user())) as RESTGetAPICurrentUserResult;
  const data = (await rest.put(Routes.applicationCommands(user.id), {
    body: registerArray,
  })) as RESTPutAPIApplicationCommandsResult;
  console.log(
    `Successfully reloaded ${data.length} application (/) commands: ${data
      .map((command) => command.name)
      .join(", ")}`,
  );
}
