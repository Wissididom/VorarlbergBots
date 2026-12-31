# VorarlbergBots

Gemeinsamer Code mehrerer Discord-Bots. Jeder Bot ist eine eigene Instanz mit
eigenem Arbeitsverzeichnis: eigene Discord-App, `.env`, Konfigurationsdateien
und Datenbank. Eine Instanz ist für genau einen Server gedacht:
Andere Server als den aus `GUILD` verlässt der Bot automatisch, beim Start und
sobald er hinzugefügt wird.

## Funktionen

Moderation, Geburtstags- und Info-Commands sowie persönliche Erinnerungen sind
immer verfügbar. Alles andere ist nur aktiv, wenn es konfiguriert ist. Commands
nicht konfigurierter Funktionen werden nicht registriert, und beim Start steht
im Log, welche Hintergrundaufgaben übersprungen wurden und was dafür fehlt.

| Funktion                                                   | Benötigt                                                                                              |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Server-Logs                                                | Events in `log-config.ts`                                                                             |
| Geburtstagsnachrichten                                     | `GUILD`, `TIMEZONE`, `BIRTHDAY_WISHING_CHANNEL`, `BIRTHDAY_WISHING_HOUR`, `BIRTHDAY_WISHING_MESSAGE…` |
| Geburtstagsrolle                                           | `GUILD`, `TIMEZONE`, `BIRTHDAY_ROLE_ID`                                                               |
| Level-System (`/rank`, `/levels`, `/setup`)                | `USE_LEVELLING=true`                                                                                  |
| Honeypot                                                   | `HONEYPOT_CHANNEL`                                                                                    |
| Geschützte Kanäle                                          | `DEP_ALLOWED_CHANNEL_IDS`                                                                             |
| Twitch-Live-Benachrichtigungen                             | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `twitch-notifications.json`                               |
| YouTube-Benachrichtigungen                                 | `youtube-notifications.json`                                                                          |
| Bonbon-Erinnerung im Twitch-Chat (`/bonbon-reminder-auth`) | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `BONBON_REMINDER_HOURS`, `bonbon-reminder.json`           |

Nach Änderungen an der Konfiguration den Bot neu starten und, falls dadurch
Commands dazukommen oder wegfallen, die Commands neu registrieren.

## Voraussetzungen

- [Node.js](https://nodejs.org/) 24 oder neuer
- Ein Discord-Bot mit den privilegierten Intents **Server Members** und
  **Message Content**

## Einrichtung

1. Abhängigkeiten installieren:
   ```sh
   npm ci
   ```
2. Konfiguration anlegen:
   ```sh
   cp example.env .env
   cp log-config.example.ts log-config.ts
   cp bonbon-reminder.example.json bonbon-reminder.json   # nur für die Bonbon-Erinnerung
   cp twitch-notifications.example.json twitch-notifications.json   # nur für Live-Benachrichtigungen
   cp youtube-notifications.example.json youtube-notifications.json   # nur für YouTube-Benachrichtigungen
   ```
   Danach die Werte in den Dateien anpassen (siehe unten).
3. Slash-Commands bei Discord registrieren (einmalig und immer, wenn sich
   Commands ändern):
   ```sh
   npm run register
   ```
4. Bot starten:
   ```sh
   npm start
   ```

Beide Befehle kompilieren den Code vorher nach `build/`.
`--env-file-if-exists=.env` (in den npm-Skripten enthalten) lädt die `.env` aus
dem Arbeitsverzeichnis.

Optional: `./setup-hooks.sh` installiert einen Pre-Commit-Hook von
[dotenvx](https://dotenvx.com/), der verhindert, dass eine unverschlüsselte
`.env` committet wird.

### Mehrere Instanzen auf einem Server

Alle Instanzen teilen sich einen Checkout des Codes. Jede hat ein eigenes
Verzeichnis, das zugleich ihr Arbeitsverzeichnis ist:

```
~/VorarlbergBots/                  # Code (git clone)
~/VorarlbergBots-instances/
  lamalian/
    .env
    log-config.ts
    bonbon-reminder.json                       # nur falls benötigt
    twitch-notifications.json                  # nur falls benötigt
    youtube-notifications.json                 # nur falls benötigt
    database/sqlite.db                         # wird automatisch angelegt
  tayajin/
  risingpokeball/
```

**Einmalig** die systemd-Unit installieren. `sed` ersetzt dabei den Platzhalter
`<user>` durch den aktuellen Benutzer. Liegt Node nicht unter `/usr/bin/node`
(siehe `which node`), den Pfad in der Unit anpassen.

```sh
cd ~/VorarlbergBots
npm ci && npm run build:js
sed "s/<user>/$USER/g" deploy/vorarlbergbots@.service | sudo tee /etc/systemd/system/vorarlbergbots@.service
sudo systemctl daemon-reload
```

**Neue Instanz** (hier `lamalian`):

```sh
mkdir -p ~/VorarlbergBots-instances/lamalian
cd ~/VorarlbergBots-instances/lamalian
cp ../../VorarlbergBots/example.env .env
cp ../../VorarlbergBots/log-config.example.ts log-config.ts
chmod 600 .env
# .env und log-config.ts anpassen, dann:
node --env-file=.env ../../VorarlbergBots/build/main.js register
sudo systemctl enable --now vorarlbergbots@lamalian
journalctl -u vorarlbergbots@lamalian -f
```

Beim Start steht im Log, mit welchem Bot und Server die Instanz verbunden ist
und welche Funktionen aktiv sind. Ist der Bot nicht auf dem Server aus `GUILD`,
beendet er sich, z. B. wenn Token und Server von verschiedenen Instanzen
stammen. Bei Konfigurationsfehlern (Exit-Code 78) startet systemd ihn nicht neu.

**Aktualisieren** (alle Instanzen):

```sh
cd ~/VorarlbergBots && git pull && npm ci && npm run build:js
# Nur falls sich Commands geändert haben, in jedem Instanz-Verzeichnis:
node --env-file=.env ../../VorarlbergBots/build/main.js register
sudo systemctl restart 'vorarlbergbots@*'
```

**Backup** der Datenbank im laufenden Betrieb (benötigt `sqlite3`):

```sh
sqlite3 database/sqlite.db ".backup 'backup-$(date +%F).db'"
```

### Fertiges Paket

Bei jedem Push auf `main` baut die CI `VorarlbergBots.zip` und veröffentlicht es
im Release
[`nightly-build`](https://github.com/Wissididom/VorarlbergBots/releases/tag/nightly-build).
Es enthält den Code samt Abhängigkeiten, benötigt wird nur noch Node.js.
`.env`, `log-config.ts` und die `.json`-Dateien der genutzten Funktionen müssen
im Arbeitsverzeichnis liegen, aus dem der Bot gestartet wird. Die Datenbank wird
dort unter `./database/sqlite.db` angelegt.

```sh
node --env-file=.env <Pfad zum entpackten Paket>/build/main.js register
node --env-file=.env <Pfad zum entpackten Paket>/build/main.js
```

## Konfiguration

### `.env`

| Variable                                    | Beschreibung                                                                                                                        |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `DISCORD_TOKEN`                             | Token des Discord-Bots                                                                                                              |
| `BOT_OWNER_USER_ID`                         | Discord-ID des Bot-Besitzers (für `/set-avatar`, `/set-banner`, `/set-username` u. a.)                                              |
| `GUILD`                                     | ID des Servers, auf dem der Bot läuft (Pflicht). Alle anderen Server verlässt er                                                    |
| `TIMEZONE`                                  | Zeitzone für alle geplanten Aufgaben und Geburtstage, z. B. `Europe/Berlin` (früher `BIRTHDAY_TIMEZONE`, wird weiterhin akzeptiert) |
| `ACTIVITY_NAME`                             | Status des Bots („Schaut … zu“), z. B. `twitch.tv/lamalian`; leer = kein Status                                                     |
| `BIRTHDAY_WISHING_CHANNEL`                  | Kanal-ID für Geburtstagsnachrichten oder `DM` für eine Direktnachricht                                                              |
| `BIRTHDAY_PING`                             | `true` pingt das Geburtstagskind in der Nachricht (Standard: kein Ping)                                                             |
| `BIRTHDAY_WISHING_HOUR`                     | Stunde (0–23), zu der gratuliert wird                                                                                               |
| `BIRTHDAY_WISHING_MESSAGE`                  | Nachricht ohne Alter; `<mention>` wird ersetzt                                                                                      |
| `BIRTHDAY_WISHING_MESSAGE_WITH_AGE`         | Nachricht mit Alter; `<mention>` und `<age>` werden ersetzt                                                                         |
| `BIRTHDAY_ROLE_ID`                          | Rolle, die Geburtstagskinder für den Tag bekommen                                                                                   |
| `EXTENDED_VOICE_LOGS`                       | `true` loggt auch Stumm/Taub/Bildschirmübertragung in Sprachkanälen                                                                 |
| `MESSAGE_RETENTION_DAYS`                    | Wie viele Tage Nachrichten für die Lösch- und Bearbeitungs-Logs gespeichert werden (Standard `30`, `0` = aus)                       |
| `USE_LEVELLING`                             | `true` aktiviert das Level-System                                                                                                   |
| `LEVELUP_MESSAGE`                           | Level-Up-Nachricht; `{player}` und `{level}` werden ersetzt                                                                         |
| `LEVELUP_CHANNEL`                           | Kanal-ID, `DM` oder leer (= Kanal der Nachricht)                                                                                    |
| `HONEYPOT_CHANNEL`                          | Kanal, in dem jede Nachricht eines Nicht-Admins zu einem Softban führt (gegen gehackte Accounts)                                    |
| `HONEYPOT_LOG_CHANNEL`                      | Kanal, in dem ausgelöste Honeypots geloggt werden (leer = kein Log)                                                                 |
| `DEP_ALLOWED_CHANNEL_IDS`                   | Geschützte Kanäle, durch Kommas getrennt, siehe [unten](#geschützte-kanäle)                                                         |
| `DEP_ALLOWED_ROLE_IDS`                      | Rollen, deren Nachrichten in geschützten Kanälen nicht ersetzt werden, durch Kommas getrennt                                        |
| `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` | Twitch-App für die Bonbon-Erinnerung                                                                                                |
| `BONBON_REMINDER_HOURS`                     | Stunden, zu denen erinnert wird, z. B. `9,21`                                                                                       |

Nicht gesetzte Variablen deaktivieren die jeweilige Funktion, siehe
[Funktionen](#funktionen).

### `log-config.ts`

Legt fest, in welche Kanäle die Server-Logs gehen. `loggingChannel` ist der
Standardkanal. Jedes Event in `events` kann mit `channel` einen eigenen Kanal
bekommen; `null` bedeutet Standardkanal.

Drei Listen (global oder pro Event) unterdrücken Logs. Ist eine der betroffenen
IDs gelistet, wird das Event nicht geloggt.

`ignoredChannels`: Kanäle oder Kategorien samt ihren Kanälen und Threads

- Kanal-Events (erstellt, gelöscht, bearbeitet): der Kanal selbst
- Nachrichten-Events: der Kanal der Nachricht (bei Threads auch der
  übergeordnete Kanal)
- Sprachkanal-Events: der alte und der neue Kanal

`ignoredRoles`: Rollen, um die es im Event geht

- Rollen-Events: die Rolle selbst
- Mitglied bearbeitet: die hinzugefügten bzw. entfernten Rollen

`ignoredMemberRoles`: Mitglieder, die eine dieser Rollen haben

- Nachrichten-Events: der Autor der Nachricht
- Sprachkanal-Events, Mitglied bearbeitet, Mitglied verlässt den Server: das
  Mitglied selbst

### Geschützte Kanäle

In Kanälen aus `DEP_ALLOWED_CHANNEL_IDS` ersetzt der Bot jede Nachricht durch
eine Kopie, die er über einen Webhook sendet. So kann der Autor sie nicht mehr
bearbeiten oder löschen. Der Bot braucht dafür die Berechtigungen **Webhooks
verwalten** und **Nachrichten verwalten**.

Die Kopie enthält Text und Anhänge, pingt aber niemanden und ist keine Antwort
mehr. Lässt sich eine Nachricht nicht kopieren (z. B. Sticker, Umfragen oder
mehr als 2000 Zeichen), bleibt das Original stehen. Threads sind nicht
geschützt.

### Gespeicherte Nachrichten

Damit gelöschte und bearbeitete Nachrichten auch nach einem Neustart noch mit
Inhalt geloggt werden können, speichert der Bot Nachrichtentexte in der
Datenbank. Gespeichert wird nur, was auch geloggt würde: Nachrichten in Kanälen,
für die `MessageDelete`, `MessageBulkDelete` oder `MessageUpdate` in
`log-config.ts` aktiv ist und die keine `ignored…`-Liste ausnimmt. Eigene
Nachrichten des Bots und DMs werden nicht gespeichert. Einträge werden nach dem
Loggen einer Löschung entfernt und spätestens `MESSAGE_RETENTION_DAYS` Tage nach
dem Senden bzw. der letzten Bearbeitung gelöscht (täglich um 04:00).

### `twitch-notifications.json`

Liste von Live-Benachrichtigungen: Geht einer der Twitch-Kanäle live, postet der
Bot in den angegebenen Discord-Kanal. Pro Eintrag: der Twitch-Loginname
(`twitchLogin`), die Discord-Kanal-ID (`discordChannelId`) und der Text
(`message`) mit den Platzhaltern `{name}`, `{title}`, `{game}` und `{url}`.
Rollen- und `@everyone`-Erwähnungen im Text pingen.

Optional kündigt `offlineMessage` das Ende des Streams an (zusätzlicher
Platzhalter `{duration}`, z. B. „2 Std. 5 Min.“). Ein Stream gilt als beendet,
wenn er bei zwei Abfragen hintereinander fehlt, also nach etwa einer Minute.
Mehrere Einträge, auch für denselben Twitch-Kanal, sind möglich.

Der Bot fragt alle 30 Sekunden bei Twitch nach und braucht dafür nur
`TWITCH_CLIENT_ID` und `TWITCH_CLIENT_SECRET`. Nach einem Neustart werden
Streams, die schon länger als 10 Minuten laufen, nicht erneut angekündigt.

### `youtube-notifications.json`

Liste von Benachrichtigungen über neue YouTube-Videos. Pro Eintrag: die ID des
YouTube-Kanals (`youtubeChannelId`), die Discord-Kanal-ID (`discordChannelId`)
und der Text (`message`) mit den Platzhaltern `{name}`, `{title}` und `{url}`.
Rollen- und `@everyone`-Erwähnungen im Text pingen.

Die Kanal-ID beginnt mit `UC` und ist nicht das `@Handle`. Sie steht auf der
YouTube-Seite des Kanals unter „Mehr“ → „Kanal teilen“ → „Kanal-ID kopieren“.

Der Bot fragt alle 5 Minuten den Feed des Kanals ab und braucht dafür keinen
API-Schlüssel. Bei der ersten Abfrage merkt er sich die vorhandenen Videos, ohne
sie anzukündigen. War er länger aus, holt er Videos der letzten 7 Tage nach.

### `bonbon-reminder.json`

Liste von Erinnerungen für den Twitch-Chat. Pro Eintrag: die Twitch-IDs der
Kanäle (`channelIds`), der Account, der die Nachricht sendet (`senderId`), der
Text (`textMessage`) und ob sie als Ankündigung gesendet wird
(`useAnnouncements`).

Streamer- und Chatter-Account müssen die App einmal autorisieren. Die Links
dafür gibt `/bonbon-reminder-auth` aus. Mit

```sh
npm run build:js
node --env-file=.env build/get-authorized-user-scopes.js
```

lässt sich prüfen, welche Accounts welche Berechtigungen erteilt haben.

## Entwicklung

```sh
npm run format        # Formatierung
npm run lint          # Linting
npm run build:js      # Kompilieren nach build/ (inkl. Typprüfung)
npm test
```

Die CI prüft Formatierung, Linting, Typen und Tests bei jedem Pull Request.

Der Code liegt in `src/`, die Tests in `test/`. Nur `log-config.ts` wird nicht
kompiliert, sondern von Node direkt geladen. Syntax wie `enum` funktioniert dort
deshalb nicht.

Neue Commands kommen nach `src/commands/` und werden in `src/commands.ts` im
Array `commands` eingetragen. Hintergrundaufgaben kommen nach
`src/background-worker/` und werden in
`src/background-worker/background-worker.ts` eingetragen. Braucht etwas davon
Konfiguration, listet `missingConfig` auf, was fehlt (siehe `src/features.ts`).
