import {
  EmbedBuilder,
  type Interaction,
  PermissionsBitField,
  SlashCommandBuilder,
} from "discord.js";
import { DateTime } from "luxon";
import {
  formatBirthday,
  isValidBirthday,
  MIN_BIRTH_YEAR,
} from "../birthday.js";
import Database from "../database/sqlite.js";
import { getTimezone } from "../utils.js";

const exportObj = {
  name: "set-user-birthday",
  description: "Speichert den Geburtstag eines Users im Bot",
  permissions: [PermissionsBitField.Flags.ManageGuild],
  registerObject: () =>
    new SlashCommandBuilder()
      .setName(exportObj.name)
      .setDescription(exportObj.description)
      .addUserOption((option) =>
        option
          .setName("user")
          .setDescription("Der User, dessen Geburtstag gesetzt werden soll")
          .setRequired(true),
      )
      .addIntegerOption((option) =>
        option
          .setName("day")
          .setDescription("Der Geburtstag (1-31)")
          .setRequired(true)
          .setMinValue(1)
          .setMaxValue(31),
      )
      .addIntegerOption((option) =>
        option
          .setName("month")
          .setDescription("Der Geburtsmonat (1-12)")
          .setRequired(true)
          .setMinValue(1)
          .setMaxValue(12),
      )
      .addIntegerOption((option) =>
        option
          .setName("year")
          .setDescription("Das Geburtsjahr (vierstellig)")
          .setRequired(false)
          .setMinValue(MIN_BIRTH_YEAR),
      ),
  runInteraction: async (interaction: Interaction, db: Database) => {
    if (interaction.guild?.available && interaction.isChatInputCommand()) {
      await interaction.deferReply();
      const user = interaction.options.getUser("user", true);
      const birthday = {
        day: interaction.options.getInteger("day", true),
        month: interaction.options.getInteger("month", true),
        year: interaction.options.getInteger("year"),
      };
      const date = `\`${formatBirthday(birthday)}\``;
      let reply: string;
      if (isValidBirthday(birthday, DateTime.now().setZone(getTimezone()))) {
        db.setBirthday(user.id, birthday.year, birthday.month, birthday.day);
        reply = `<@${user.id}>'s Geburtstag (${date}) erfolgreich gespeichert!`;
      } else {
        reply = `${date} ist kein gültiges Geburtsdatum!`;
      }
      await interaction.editReply({
        embeds: [new EmbedBuilder().setDescription(reply)],
        allowedMentions: { parse: [] }, // Prevent pings of other people
      });
    }
  },
};

export default exportObj;
