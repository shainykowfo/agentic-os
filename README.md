![Agentic OS](docs/media/cover.webp)

# Agentic OS

Desktop app for Windows and macOS that shows a folder of Markdown notes as a map of galaxies, lets you read them in place, and keeps your AI coding agents next to them. Works with an Obsidian vault or any folder of `.md` files.

**[Download](https://github.com/shainykowfo/agentic-os/releases/latest)** · Windows 10/11 · macOS 12 or newer · free, MIT

## Why it exists

After a few hundred notes, a folder tree stops telling you what you have. And if you use several AI agents, you switch between terminals to see what each one is doing. Agentic OS is one window for both: what is in my notes, what is due, and which agent is busy.

## What it does

- **Notes as a universe.** Every note is a star, every `[[link]]` a thread. Each folder becomes its own galaxy, sized by the number of notes. Select a note and its links light up. Other shapes include brain, timeline and globe.
- **Read without leaving.** The Notes view has a list by date, a clean reader and backlinks with the sentence that mentions the note. It works from the keyboard and without 3D.
- **One search for everything.** `Ctrl+K` finds notes, runs commands, or passes your words on as a question.
- **History of a note.** If the folder is a git repository, the note card shows earlier versions.
- **Ask your notes.** Search finds the matching fragments first. You see exactly what would be sent, untick what should stay private, and only then ask Claude. Or copy the context into any other chat.
- **Tasks from your notes.** Open `- [ ]` items with a date (`📅 2026-01-31` or `[due:: 2026-01-31]`) appear under Today and Upcoming. Todoist can be connected instead.
- **Agents panel.** Detects Claude Code, Codex, OpenCode and others that are installed on your computer and shows whether they are working. You can chat with the ones that support it without leaving the window.
- **Quick capture.** Save a thought from anywhere with `Ctrl+Alt+N` (macOS: `Control+Option+N`). It goes into `Inbox.md`, and one click takes it back.
- **Hand gestures (optional).** Rotate and zoom the map with your webcam. Tracking runs on your computer.

![The Notes view: list, reader and backlinks](docs/media/notes.webp)

![A selected note and its links across the map](docs/media/note.webp)

![Ask your notes: choose the fragments before anything is sent](docs/media/ask.webp)

## Install

**Windows.** Run `…-windows-x64-setup.exe` from [Releases](https://github.com/shainykowfo/agentic-os/releases/latest). The installer is not code-signed, so SmartScreen may warn you: **More info → Run anyway**.

**macOS.** Open `…-macos-arm64.dmg` (Apple Silicon) or `…-macos-x64.dmg` (Intel) and drag the app to Applications. The app is not notarized by Apple, so the first start is blocked. Open **System Settings → Privacy & Security** and choose **Open Anyway**. You do this once.

The app opens with invented sample notes. Click **Choose your folder** to use your own.

The agents are not included. To ask questions inside the app you need [Claude Code](https://code.claude.com) installed and signed in.

### Updates

The app asks GitHub for a new version when it starts and every four hours. It downloads the update, checks its signature, and installs it when you quit from the tray or menu bar icon, or right away if you press **Update** in the sidebar.

## Privacy

The app runs a small server on `localhost` and has no account and no telemetry. Your notes are read on your computer. Text leaves it only when you send a question or a chat message to an agent, and then it goes through that agent's own program. E-mail addresses, phone numbers, account numbers and passwords are masked in note fragments before you send them. Masking works by patterns, so still look at what you send.

If you connect Todoist, the app reads your tasks from it. The API token is stored encrypted with Windows data protection or the macOS Keychain. A `TODOIST_TOKEN` environment variable works too.

The app changes your notes only when you ask it to: capture, saved answers, accepted links and restored versions.

## Keyboard

| Key | Action |
| --- | --- |
| `Ctrl+K` or `/` | Find a note, run a command, ask |
| `N` | Notes view and back to the map |
| `Enter` on a selected note | Read it |
| `[` and `]` | Sidebar and day panel |
| `A` | Ask your notes |
| `Ctrl+Alt+N` | Save a thought from any program |

## Build from source

You need Node.js 22 or newer.

```sh
git clone https://github.com/shainykowfo/agentic-os.git
cd agentic-os
npm ci
npm test
npm start        # run from source
npm run dist     # installer in dist/
```

## How it is built

| Part | Files |
| --- | --- |
| Desktop shell | Electron, `src/desktop/` |
| Note parser and graph | `src/build.js`, plain Node.js without dependencies |
| Search | `src/ix.js`, a local full-text index in a worker thread |
| Local server | `src/serve.js`, bound to localhost, with a session token |
| 3D scene | `src/viewer.html`, three.js with custom shaders |
| Agents | `src/agents/`, a registry and a chat bridge to the installed CLIs |

Settings are in `src/config.js`: folder names, colours, what to skip.

## Known limits

- The macOS version is built and started automatically for every release, but gets less everyday testing than the Windows version.
- Agent detection covers seven tools and looks in their default install folders.
- Some agents can only be opened, not chatted with, because their command line has no mode for single tasks.

## Licence

MIT, see [LICENSE](LICENSE). Bundled components keep their own licences, listed in [THIRD_PARTY.md](THIRD_PARTY.md).

Product names belong to their owners. This project is independent and is not affiliated with Anthropic, OpenAI, Obsidian or Todoist.
