# Changelog

## 1.4.1 – 2026-12-30

- Hand control is steadier: the pointer locks just before you pinch, so a quick pinch opens the star you aimed at. Recognition glitches no longer move the scene, and letting go after a zoom does not grab it.

## 1.4.0 – 2026-12-23

- Update button in the sidebar, in the tray menu and in `Ctrl+K`: check, download and install without opening GitHub

## 1.3.3 – 2026-12-23

- Scrolled text no longer runs under the buttons at the top: day panel, notes reader, backlinks, note card and “Ask your notes”

## 1.3.2 – 2026-12-23

- Tasks, agents and notes load at once. Before, the window waited up to 20 seconds for the model list of OpenCode
- The greeting card fits the time of day and stays closed at night
- The first start after an update shows the new version right away, not the old window
- The source code moved to `src/`

## 1.3.0 – 2026-12-23

New window layout and a place to read.

- Notes view: list by date, reader for Markdown, backlinks with the sentence around the link, pins, full keyboard control
- Sidebar with sections and areas, day panel on the right, both can be hidden (`[` and `]`)
- Universe: each area is a spiral galaxy sized by its notes; the links of a selected note light up
- `Ctrl+K` finds notes and commands together and can hand your words to “Ask your notes”
- Connect Todoist inside the app; the token is stored encrypted
- Undo after quick capture
- Notes open in your default editor when the folder is not an Obsidian vault
- The map stops rendering while another view covers it
- Updates keep working if the repository moves

## 1.2.2

- Shortcut hints show ⌘ on a Mac

## 1.2.0

- macOS version for Apple Silicon and Intel
- Automatic updates: a new version downloads by itself and installs when you quit

## 1.1.0 – 2026-12-22

First public release.

- 3D map of any Markdown folder with links, regions and several shapes
- Note cards, search, tasks with due dates and quick capture
- Ask your notes with a review of every fragment before it is sent
- Panel and chat for locally installed AI coding agents
- Demo notes on first run, and a button to open your own folder
