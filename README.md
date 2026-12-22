![Agentic OS](docs/media/cover.webp)

# Agentic OS

Desktop app for Windows and macOS that shows a folder of Markdown notes as a living 3D map and puts your AI coding agents next to it. Works with an Obsidian vault or any folder of `.md` files.

**[Download](https://github.com/shainykowfo/agentic-os/releases/latest)** · Windows 10/11 · macOS 12 or newer · free, MIT

## Why it exists

After a few hundred notes, a folder tree stops telling you what you have. And if you use several AI agents, you switch between terminals to see what each one is doing. Agentic OS is one window for both: what is in my notes, what is due, and which agent is busy.

## What it does

- **Notes as a 3D brain.** Every note is a point, every `[[link]]` a line. Folders become regions. Switch between shapes such as brain, galaxy, timeline or globe.
- **Click a point, read the note.** The card shows an excerpt, tags, links and backlinks. If the folder is a git repository, it also shows the note's earlier versions.
- **Ask your notes.** Search finds the matching fragments first. You see exactly what would be sent, untick what should stay private, and only then ask Claude. Or copy the context into any other chat.
- **Tasks from your notes.** Open `- [ ]` items with a date (`📅 2026-01-31` or `[due:: 2026-01-31]`) appear under Today and Upcoming.
- **Agents panel.** Detects Claude Code, Codex, OpenCode and others that are installed on your computer and shows whether they are working. You can chat with the ones that support it without leaving the window.
- **Quick capture.** Save a thought from anywhere with `Ctrl+Alt+N` (macOS: `Control+Option+N`). It goes into `Inbox.md`.
- **Hand gestures (optional).** Rotate and zoom the map with your webcam. Tracking runs on your computer.

![Note card next to the 3D map](docs/media/note.webp)

![Ask your notes: choose the fragments before anything is sent](docs/media/ask.webp)

## Install

**Windows.** Run `…-windows-x64-setup.exe` from [Releases](https://github.com/shainykowfo/agentic-os/releases/latest). The installer is not code-signed, so SmartScreen may warn you: **More info → Run anyway**.

**macOS.** Open `…-macos-arm64.dmg` (Apple Silicon) or `…-macos-x64.dmg` (Intel) and drag the app to Applications. The app is not notarized by Apple, so the first start is blocked. Open **System Settings → Privacy & Security** and choose **Open Anyway**. You do this once.

The app opens with invented demo notes. Click **Demo notes — open your own folder** at the bottom of the window to use your own.

The agents are not included. To ask questions inside the app you need [Claude Code](https://code.claude.com) installed and signed in.

### Updates

The app asks GitHub for a new version when it starts and every four hours. It downloads the update, checks its signature, and installs it when you quit from the tray or menu bar icon, or right away if you press **Restart**.

## Privacy

The app runs a small server on `localhost` and has no account and no telemetry. Your notes are read on your computer. Text leaves it only when you send a question or a chat message to an agent, and then it goes through that agent's own program. E-mail addresses, phone numbers, account numbers and passwords are masked in note fragments before you send them. Masking works by patterns, so still look at what you send.

If you set a `TODOIST_TOKEN` environment variable, the app also reads your tasks from Todoist.

The app changes your notes only when you ask it to: capture, saved answers, accepted links and restored versions.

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
| Desktop shell | Electron, `desktop/` |
| Note parser and graph | `build.js`, plain Node.js without dependencies |
| Search | `ix.js`, a local full-text index in a worker thread |
| Local server | `serve.js`, bound to localhost, with a session token |
| 3D scene | `viewer.html`, three.js with custom shaders |
| Agents | `agents/`, a registry and a chat bridge to the installed CLIs |

Settings are in `config.js`: folder names, colours, what to skip.

## Known limits

- The macOS version is built and started automatically for every release, but gets less everyday testing than the Windows version.
- Agent detection covers seven tools and looks in their default install folders.
- Some agents can only be opened, not chatted with, because their command line has no mode for single tasks.

## Licence

MIT, see [LICENSE](LICENSE). Bundled components keep their own licences, listed in [THIRD_PARTY.md](THIRD_PARTY.md).

Product names belong to their owners. This project is independent and is not affiliated with Anthropic, OpenAI, Obsidian or Todoist.
