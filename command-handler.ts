import {
  type ChatInputCommandInteraction,
  type Interaction,
  InteractionContextType,
  MessageFlags,
  PermissionsBitField,
  type RESTPostAPIApplicationCommandsJSONBody,
} from "discord.js";
import type Database from "./database/sqlite.ts";
import { type Configurable, isEnabled } from "./features.ts";

export type Command = Configurable & {
  name: string;
  /** The member needs all of them in the channel of the interaction. */
  permissions: bigint[];
  registerObject: () => { toJSON(): RESTPostAPIApplicationCommandsJSONBody };
  runInteraction: (interaction: Interaction, db: Database) => Promise<void>;
};

/** Runs the command of an interaction. Never throws. */
export async function handleCommand(
  commands: Command[],
  interaction: ChatInputCommandInteraction,
  db: Database,
) {
  const command = commands.find((c) => c.name == interaction.commandName);
  try {
    // An unknown or disabled command may still be registered at Discord.
    if (!command || !isEnabled(command)) {
      console.warn(`Unknown or disabled command: ${interaction.commandName}`);
      await replyEphemeral(
        interaction,
        `Der Befehl ${interaction.commandName} ist nicht verfügbar!`,
      );
      return;
    }
    if (
      command.permissions.length > 0 &&
      !interaction.memberPermissions?.has(command.permissions)
    ) {
      await replyEphemeral(
        interaction,
        `Du hast in diesem Kanal keine Berechtigung für den Befehl ${command.name}!`,
      );
      return;
    }
    await command.runInteraction(interaction, db);
  } catch (err) {
    console.error(`Error running command ${interaction.commandName}:`, err);
    try {
      await replyEphemeral(
        interaction,
        "Beim Ausführen des Befehls ist ein Fehler aufgetreten!",
      );
    } catch (replyErr) {
      // e.g. because the interaction has expired
      console.error("Failed to report the error to the user:", replyErr);
    }
  }
}

async function replyEphemeral(
  interaction: ChatInputCommandInteraction,
  content: string,
) {
  if (interaction.replied) {
    await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
  } else if (interaction.deferred) {
    // Whether this is ephemeral was already decided when deferring.
    await interaction.editReply({ content });
  } else {
    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
  }
}

/**
 * The command as it is registered at Discord: only usable on servers and, by
 * default, hidden from members without the required permissions.
 */
export function toRegisterJSON(
  command: Command,
): RESTPostAPIApplicationCommandsJSONBody {
  return {
    ...command.registerObject().toJSON(),
    contexts: [InteractionContextType.Guild],
    default_member_permissions:
      command.permissions.length > 0
        ? new PermissionsBitField(command.permissions).bitfield.toString()
        : null,
  };
}
