# TodoPatch

An unofficial Chrome extension (Manifest V3) that fixes a few gaps in the web version of Microsoft To Do (`to-do.live.com`, `to-do.office.com`), mainly for people who write in Persian or other right-to-left languages. The full guide is in Persian in [README.md](README.md).

Your tasks stay in Microsoft To Do; the extension only changes how the page behaves. It sends none of your data anywhere and needs no account or server. Its only network request is a once-a-day check on GitHub for a newer release, which carries no user data; its only permission is `storage`, to remember that check.

## Features

- **Right-to-left text:** task titles, list names, steps and the detail pane follow the language of their text; text that is at least 30% Persian turns right-to-left. Typing boxes follow what you type.
- **Star without the jump:** starring a task no longer scrolls the page away.
- **Copy all steps** of a task, one per line.
- **Copy list as Markdown:** the open list, with ⭐ for important tasks and a separate section for completed ones.
- **Pick a list while adding:** a drop-down beside «Add a task» adds the task to another list and comes back.
- **Forgiving filter** for the open list (Ctrl+Shift+F): treats Arabic and Persian letter variants, half-spaces and Persian digits as equal, accepts text typed with the wrong keyboard layout and one typo.
- **Wrong keyboard layout hint** in the search box (`sghl` → «سلام»).
- **Stays light:** a To Do tab hidden for three minutes or more reloads quietly once it passes 700 MB or eight hours, never while you are typing.

Each feature can be turned off in the `FEATURES` list at the top of [extension/content.js](extension/content.js).

## Install

1. Download this repository (Code → Download ZIP) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.
4. Reload any open To Do tab. After updating the files, press ⟳ on the extension's card and reload the tab again.

## If something does not work

Press Alt+Shift+D on the To Do page. A `todopatch-diag-….txt` file is saved to Downloads with the page structure and recent clicks and scrolls; every letter of task text and labels is masked, so no task content is in it. Open an issue describing what you saw and attach the file.

## Development

All features are tested against [test/mock.html](test/mock.html), a hand-built copy of the page's structure filled with invented tasks: `python -m http.server 8791 --bind 127.0.0.1`, then open `http://127.0.0.1:8791/test/mock.html`.

## License

[MIT](LICENSE). Not affiliated with Microsoft.
