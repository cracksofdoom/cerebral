# Cerebral

A personal study app for macOS, Windows and Android (Linux builds from source). Gather books,
PDFs, documents, images, notes and videos on a topic into a notebook. Read them without distractions, and keep what you read
with highlights, linked notes, spaced-repetition flashcards and reading targets.

Everything stays on your device. There is no account, no server and no AI. The data model is
built so that sync can be added later (see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#sync-readiness)).

**Download:** [cracksofdoom.github.io/cerebral](https://cracksofdoom.github.io/cerebral/), or
the files on the [latest release](https://github.com/cracksofdoom/cerebral/releases/latest).

## What it does

- **Notebooks** hold everything for one subject, book or course: its sources and its note pages.
- **Sources**: PDF, EPUB, Word (`.docx`), plain text and Markdown, images, local video and audio
  files, YouTube links and web links. Imported files are copied into the app's own library, so moving or deleting the
  original doesn't break anything.
- **Reader**: continuous PDF with zoom, paginated EPUB, Word, text and Markdown with adjustable
  font size and line height, and images you can zoom and pan. Paper, sepia and night themes, or
  Auto, which matches the app's light or dark appearance. Focus mode (`F`) hides everything
  except the page. The reader remembers where you stopped.
- **PDF navigation**: the PDF's table of contents and a thumbnail of every page, beside the
  pages (`C`), with the current section and page marked and dots on pages you've highlighted.
  A page field at the bottom takes a page number or the printed page label (xii, 45).
- **Images** gather in each notebook's gallery, a packed wall of its diagrams, slides and
  photos. Add several at once, or drop image files onto the gallery on a computer. Open one to
  see it full window and step through the rest with the arrow keys, a swipe or the filmstrip.
  Each image keeps its own notes, and you can copy it, open it in another app, show it in
  Finder or File Explorer, rename it or delete it.
- **Appearance**: light, dark, or matching the system. Choose it at the bottom of the sidebar,
  or under View > Appearance on macOS.
- **Highlights** in five colours, each with an optional note. From a highlight you can jump back
  to its place, send it to a note page as a quote, or turn it into a flashcard.
- **Pages**: a block editor for notes, in the style of Notion, with nesting.
- **Flashcards** scheduled with FSRS, the algorithm modern Anki uses. One review queue covers
  all notebooks.
- **Reading targets** per source: "finish by a date" or "N minutes a day". Each target shows
  whether you're on track, how much you need per day, and your streak.
- **Today** page: minutes read, cards reviewed, cards due, study streak, the last seven days,
  and a "continue reading" list.

## Requirements

| Tool | Version | Notes |
| --- | --- | --- |
| Rust | 1.94+ | `rustup` recommended |
| Node.js | 22+ | |
| pnpm | 12 | `corepack enable` picks the version pinned in `package.json` |
| Tauri prerequisites | | [Per-OS system packages](https://v2.tauri.app/start/prerequisites/) |
| Android (optional) | SDK, NDK, JDK 17 | `ANDROID_HOME` and `NDK_HOME` set, and the Android Rust targets installed |

## Getting started

```sh
make install              # or: pnpm install
make dev                  # the desktop app with hot reload (pnpm tauri dev)
```

For Android, with a phone connected over USB debugging or an emulator running:

```sh
make setup-android        # once: the Rust targets for Android
make dev-android
make build-android-debug  # an APK you can install on your own phone
```

The Makefile finds the newest NDK under `$ANDROID_HOME/ndk` when `NDK_HOME` isn't set. A release
APK (`make build-android`) must be signed before it installs: see
[docs/RELEASING.md](docs/RELEASING.md#android).

## Make targets

`make` (or `make help`) lists them all. The ones you'll use most:

| Command | What it does |
| --- | --- |
| `make dev` | The full app in development |
| `make demo` | The interface with sample data in a browser, no backend needed |
| `make check` | Everything CI checks: Biome, `tsc`, Vitest, Rust tests, rustfmt, Clippy, bindings drift |
| `make fmt` | Format the TypeScript and Rust code |
| `make bindings` | Regenerate `src/lib/bindings.ts` from the Rust commands |
| `make build` | Installers for this computer: a DMG on macOS, `.exe` and `.msi` on Windows |
| `make build-mac` | A universal DMG for Apple silicon and Intel (run `make setup-mac` once first) |
| `make build-android` | A release APK for 64-bit phones |
| `make screenshots` | Capture the app's screens for the website (needs Google Chrome) |
| `make website-dev` | Run the website locally |
| `make release VERSION=x.y.z` | Bump the version, tag and push: CI builds and publishes the release |

The pnpm scripts underneath still work: `pnpm dev` starts only the Vite server, and in a plain
browser the app shows a notice, because it needs the native backend. `pnpm check` runs lint,
type-check and unit tests, and `pnpm lint:fix` applies Biome's fixes.

### Typed IPC

`src/lib/bindings.ts` is generated from the Rust command signatures by
[tauri-specta](https://github.com/specta-rs/tauri-specta). Don't edit it by hand. It
regenerates whenever a debug desktop build starts, or on demand with `pnpm bindings`. Commit it
along with the Rust change that caused it: CI fails if the two drift apart.

## Project layout

```
src/                     React + TypeScript frontend
  app/                   app shell, sidebar, router, providers, menu and shortcut wiring
  components/            shared components; ui/ is generated by shadcn
  features/<feature>/    one folder per feature: its screens, components and queries
  lib/                   bindings, API helpers, app commands, formatting, highlight anchoring
  stores/                small client-only state (preferences, focus mode)
  demo/                  mock backend and sample data for demo mode
src-tauri/               Rust backend
  migrations/            SQLite schema, applied in order at startup
  src/commands.rs        every command the webview can call
  src/menu.rs            the macOS menu bar
  src/<domain>.rs        notebooks, sources, pages, highlights, flashcards, goals, stats
  capabilities/          what the webview is allowed to do
website/                 the download site (Astro), deployed to GitHub Pages
demo/                    sample files used by demo mode
scripts/screenshots.mjs  captures demo mode for the website
app-icon.svg             source of every platform's app icon
docs/                    ARCHITECTURE.md (how it fits together), RELEASING.md (how it ships)
```

## Demo mode and screenshots

`make demo` opens `demo.html`, which runs the real interface against an in-memory mock of the
Rust commands, filled with sample notebooks, sources, highlights and cards. Nothing is saved.
It's for trying the UI in a browser and for screenshots: `make screenshots` drives it with
Google Chrome and writes light and dark captures to `website/src/assets/screenshots/`.

## App icon

Edit `app-icon.svg`, then regenerate every platform's icons:

```sh
pnpm tauri icon app-icon.svg
rm -rf src-tauri/icons/ios       # until iOS is set up
cp app-icon.svg website/public/favicon.svg
```

Android's adaptive icon uses the book on its own over the background colour in
`src-tauri/gen/android/app/src/main/res/values/ic_launcher_background.xml`. Check the
`mipmap-*/ic_launcher_foreground.png` files after regenerating.

## Website and releases

`website/` holds the download site: Home, Features, Students, Teachers, Readers, Download, FAQ
and Privacy pages. It's built with Astro and plain CSS, and every push to `main` that touches it
deploys it to GitHub Pages. `make website-dev` runs it locally.

Pushing a `v*` tag builds the macOS DMG, the Windows installers and, when signing secrets are
set, the Android APK, then publishes them as a GitHub release. The download buttons link to the
latest release's files. [docs/RELEASING.md](docs/RELEASING.md) covers the steps, code signing
and first-time setup.

## Your data

Data lives in the app's data folder: a SQLite database (`cerebral.db`) and a `library/`
folder holding the imported files.

| OS | Location |
| --- | --- |
| macOS | `~/Library/Application Support/ug.dcpower.cerebral/` |
| Windows | `%APPDATA%\ug.dcpower.cerebral\` |
| Linux | `~/.local/share/ug.dcpower.cerebral/` |
| Android | app-private storage (removed when the app is uninstalled) |

To back up, copy that folder while the app is closed. The log file sits in the OS's log folder
(macOS: `~/Library/Logs/ug.dcpower.cerebral/`). Frontend errors are written there as well.

## Keyboard shortcuts

On macOS, every command is also in the menu bar. On Windows and Linux, the same commands use
`Ctrl`.

| Action | macOS | Windows and Linux |
| --- | --- | --- |
| New notebook | `⌘N` | `Ctrl+N` |
| New note page (in a notebook) | `⇧⌘N` | `Ctrl+Shift+N` |
| Import files (in a notebook) | `⌘O` | `Ctrl+O` |
| Add a link (in a notebook) | `⇧⌘L` | `Ctrl+Shift+L` |
| Show or hide the sidebar | `⌃⌘S` | `Ctrl+\` |
| Today / Review | `⌘1` / `⌘2` | `Ctrl+1` / `Ctrl+2` |
| Larger / smaller / actual text size (reader) | `⌘=` / `⌘-` / `⌘0` | `Ctrl+=` / `Ctrl+-` / `Ctrl+0` |
| Focus mode (reader) | `⇧⌘F` or `F` | `F11` or `F` |
| Highlights and notes panel (reader) | `⌥⌘I` or `N` | `N` |
| PDF contents and page thumbnails | `C` | `C` |
| Go to a page (PDF) | `⌥⌘G` | `Ctrl+G` |
| Previous or next image (image viewer) | `←` / `→` | `←` / `→` |
| Leave focus mode | `Esc` | `Esc` |
| Show the answer (review) | `Space` / `Enter` | `Space` / `Enter` |
| Grade a card (review) | `1`–`4`: Again, Hard, Good, Easy | `1`–`4` |

## Recommended editor setup

VS Code with the extensions listed in `.vscode/extensions.json`: Tauri, rust-analyzer, Biome and
Tailwind CSS IntelliSense.
