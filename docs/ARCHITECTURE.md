# Architecture

How Cerebral is put together and why. For setup and scripts, see the [README](../README.md).

## Goals and constraints

- **One codebase for desktop and Android.** Tauri 2 runs the same React UI in the platform's
  webview (WebKit on macOS and Linux, WebView2 on Windows, Chromium WebView on Android). The UI
  adapts by screen width, not by platform.
- **Local-first.** All data is on the device and the app works offline (YouTube and web links
  excepted). Nothing in the schema assumes a single device, so sync can be added later without
  migrating identities (see [Sync readiness](#sync-readiness)).
- **No AI.** Retention comes from active reading: highlights, your own notes, spaced repetition
  and reading targets.
- **Uninterrupted reading.** The reader is a full-screen route. Focus mode hides all chrome, and
  saving position, progress and reading time happens in the background.

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Shell | Tauri 2.13 | Small native binaries for desktop and Android from one Rust backend |
| Backend | Rust 2024, rusqlite (bundled SQLite), rusqlite_migration | Synchronous SQLite is simple and fast for one user; migrations ship inside the binary |
| IPC types | tauri-specta + specta | TypeScript bindings generated from Rust signatures, so the boundary is type-checked |
| Scheduling | rs-fsrs | FSRS, the spaced-repetition algorithm modern Anki uses |
| UI | React 19, TypeScript 7, Vite 8 | |
| Styling | Tailwind CSS 4, shadcn/ui (Radix primitives) | Accessible primitives, with the component source owned in-repo |
| Server state | TanStack Query 5 | Caching, invalidation and loading/error states for every IPC read |
| Client state | Zustand 5 (persisted) | Only preferences and transient UI state |
| Routing | React Router 8 | Lazy routes keep the reader and editor out of the startup bundle |
| Documents | react-pdf (pdf.js 6), epub.js, react-markdown, mammoth + DOMPurify | mammoth turns Word files into plain HTML in the webview; DOMPurify strips anything executable |
| Icons | lucide | One icon set for the app and the website. The project uses no emoji |
| Notes editor | BlockNote | Block editor in the style of Notion, stored as JSON |
| Tooling | Biome, Vitest, Testing Library, Clippy, rustfmt | |
| Website | Astro 7, plain CSS, @lucide/astro | A static site with no client framework. Screenshots come from the app's demo mode |

## Process model

```
┌──────────────────────── webview (React) ────────────────────────┐
│ routes → feature screens → TanStack Query hooks → bindings.ts   │
│ reader: pdf.js / epub.js / markdown    editor: BlockNote         │
└───────────────┬──────────────────────────────┬───────────────────┘
                │ invoke (typed commands)      │ asset:// (read-only files)
┌───────────────▼──────────────────────────────▼───────────────────┐
│ Rust core: commands.rs → domain modules → SQLite (WAL)           │
│ library/ folder of imported files (scope: $APPDATA/library/**)   │
│ plugins: dialog, fs (Android content URIs), opener, log,         │
│          window-state + single-instance (desktop only)           │
│ menu.rs: macOS menu bar; clicks reach the webview as events      │
└──────────────────────────────────────────────────────────────────┘
```

- **Commands** (`src-tauri/src/commands.rs`) are thin. Each one takes the database lock and calls
  a function in a domain module (`notebooks`, `sources`, `pages`, `highlights`, `flashcards`,
  `goals`, `stats`). The domain functions take a `&Connection` and are unit-tested against an
  in-memory database.
- **State** is one `AppState { db: Mutex<Connection>, library_dir }`. A single connection behind
  a mutex is enough for one user. WAL mode keeps reads cheap, and slow work (imports) runs on
  `spawn_blocking` so it doesn't block the async runtime.
- **Errors** are one `AppError { kind, message }` type. Commands reject with it, and the
  frontend shows `message` directly, so messages are written for the reader.
- **Files** are never read through the webview's file APIs. The backend copies imports into
  `library/` and the webview loads them through the asset protocol, scoped to that folder.

## Data model

All tables are SQLite `STRICT`. The schema is in `src-tauri/migrations/`.

| Table | Holds |
| --- | --- |
| `notebooks` | Name, colour, icon |
| `sources` | One imported file or link: kind, title, file name or URL, size, reading location (JSON), progress 0–1, timestamps for last opened and completed |
| `pages` | Notes: tree via `parent_id`, BlockNote JSON in `content`, ordering |
| `highlights` | Quote, colour, optional note, and an `anchor` (JSON) that locates it in the source |
| `flashcards` | Front and back, optional link to a highlight, FSRS state (stability, difficulty, due, reps, lapses) |
| `review_logs` | One row per review: rating, card state, elapsed and scheduled days |
| `reading_sessions` | Active reading time per source and session |
| `goals` | At most one target per source: `finishBy` a date or `dailyMinutes` |

Conventions:

- **IDs are UUIDv7**: unique across devices, and sortable by creation time.
- **Timestamps** are Unix milliseconds (`created_at`, `updated_at`). Day boundaries are computed
  with the UTC offset the frontend sends, so "today" means the user's local day.
- **Soft deletes**: user-visible rows get `deleted_at` instead of being removed. Imported files
  are deleted from disk when their source is deleted.

## Typed IPC

`specta_builder()` in `src-tauri/src/lib.rs` lists every command. `export_bindings` writes
`src/lib/bindings.ts`: a `commands` object with one typed function per command, plus every
argument and return type. It runs when a debug desktop build starts, and through
`pnpm bindings`. CI regenerates it and fails if the committed file differs.

The frontend never calls `invoke` directly. `src/lib/api.ts` re-exports the bindings with query
keys and helpers, and each feature wraps the commands in TanStack Query hooks
(`features/*/queries.ts`). Mutations invalidate the queries they affect. Failed mutations raise
a toast unless marked `meta: { silent: true }`, which is used for background saves such as
reading position.

## Importing and storing files

1. The dialog plugin returns paths. On Android these are `content://` URIs.
2. `import_sources` opens each one with the fs plugin, which handles content URIs.
3. `library::store` reads the first bytes to detect the type from magic numbers, with the file
   extension as a fallback. It then streams the file to `library/<id>.<ext>.part` and renames
   it into place, so a failed import never leaves half a file behind.
4. One bad file doesn't fail the batch: the result lists what was imported and what failed, and
   why.

YouTube and web links are stored as URLs. YouTube URLs are normalised to
`https://www.youtube.com/watch?v=<id>` and play in a privacy-enhanced (`youtube-nocookie`)
embed. Web links open in the system browser.

## Reader

`ReaderPage` picks a renderer by source kind. All renderers share one interface
(`features/reader/types.ts`): they report position and progress, report text selections, and
expose `jumpTo(anchor)` for deep links from highlights.

- **PDF**: every page is a placeholder sized from the first page's aspect ratio. An
  `IntersectionObserver` renders only pages near the viewport, so a 1,000-page book stays
  responsive. pdf.js loads its wasm decoders, character maps and standard fonts from
  `/pdfjs/*`, which `vite.config.ts` copies out of `pdfjs-dist`. JBIG2 decoding matters here
  because scanned books use it.

  Navigation: `PdfNavigator` shows the PDF's outline and page thumbnails to the left of the
  pages, or in a sheet on phones. `pdf-navigation.ts` resolves outline entries to a page and a
  spot on it, reads page labels, and parses what's typed into the page field (`PageControl`):
  a printed label first, then a page number. Thumbnails render only near the view, like the
  pages. Jumps are instant, not smooth, so a long jump doesn't render every page between. Near
  the end of a document, the page you jumped to stays current even though it can't scroll to
  the top.
- **EPUB**: epub.js, paginated, with the reader theme injected into the book's iframe. Swipe
  and arrow keys turn pages.
- **Text, Markdown and Word**: rendered in-page, with links opening externally. Word files are
  converted to HTML in the webview (mammoth), sanitised (DOMPurify) and then set in the reader's
  own typography, so highlighting works exactly as for text.
- **Images**: fitted to the window, with zoom from the toolbar, the keyboard or a pinch, and
  drag or scroll to pan. Notes attach to the image as a whole.
- **Video and audio**: native `<video>`/`<audio>` for files, the YouTube embed for links. A
  note taken while watching records the current timestamp.

**Highlight anchors** have to survive re-rendering and zoom changes, so they are stored as
data, not DOM positions:

| Kind | Anchor |
| --- | --- |
| PDF | page number, the quote, and the 32 characters before it (whitespace removed) |
| Text / Markdown / Word | the quote and its prefix, as for PDF |
| EPUB | an EPUB CFI |
| Media | seconds into the recording |
| Image, web link | none: a note about the source as a whole |

To restore a text highlight, the reader finds the quote in the rendered text and uses the
prefix to choose between repeated occurrences. Highlights are painted with the CSS Custom
Highlight API, which colours text ranges without wrapping them in elements, so the reader's
DOM is never mutated. EPUB highlights use epub.js annotations.

**Reading time** counts active seconds only. The tab must be visible, and the count pauses
after 3 minutes without scrolling, keys or pointer movement. It is flushed to
`reading_sessions` every 30 seconds, and whenever you leave the reader or the app goes to
the background. The backend clamps each session to the time
that actually passed, so a stuck timer can't inflate stats.

### Image gallery

Images are ordinary sources of kind `image`, so they keep notes and use the same import path.
`features/gallery` only shows them differently: the sidebar lists them under Images, not
Sources, and `/notebooks/:id/images` lays them out as a wall.

- **Layout**: `pack.ts` puts each tile in the shortest column, and `Masonry` positions the tiles
  absolutely, so the document order (and the keyboard and screen reader order) stays newest
  first. An image's shape is learned when it loads and kept in local storage, so the wall
  doesn't shift on later visits.
- **Viewer**: a full-window dialog. The open image is the `?view=` search parameter, so Back,
  including Android's back gesture, closes it. Stepping uses `flushSync`, so when the viewer
  moves on from a deleted image, it shows the next one before the list drops the old one.
- **Actions**: Copy puts the image on the clipboard as a PNG, converting other formats through a
  canvas. Open in
  default app and Show in Finder or File Explorer use the opener plugin, desktop only. Dropping
  files on the gallery uses the webview's drag-and-drop event, which carries file paths.

## Retention features

- **Flashcards** use FSRS with default parameters. The review screen shows the next interval
  for each rating before you choose it. Every review is logged, so the parameters can be
  re-optimised from history later.
- **Reading targets** are evaluated on read, not stored as status:
  - `dailyMinutes` is on track once today's minutes reach the target. The streak counts
    consecutive days that met it.
  - `finishBy` compares progress against a straight line from the progress when the goal was
    set to 100% on the deadline. It reports `onTrack`, `behind` or `overdue`, plus the progress
    needed per remaining day.
- **Today** combines minutes read, reviews done, cards due, the study streak (days with reading
  or reviews) and the last seven days.

## Frontend structure

- `src/app/` holds the shell, the router and the providers. On desktop the shell is a sidebar
  that changes with the route: Today, Review and the notebook list at the top level, and a
  notebook's flashcards, sources and note pages inside one. On phones it's a bottom tab bar.
- `src/features/<feature>/` holds a feature's screens, components and query hooks. Features
  import from each other's public pieces only where needed (the reader uses highlights, for
  example).
- `src/components/ui/` is generated by shadcn and excluded from lint. Edit it deliberately, or
  re-add a component with `pnpm dlx shadcn@latest add <name>`.
- Layout is responsive at 768 px. Below that, notebook navigation becomes lists and the reader's
  notes panel becomes a bottom sheet.

### Commands, menu bar and shortcuts

App-level actions (new notebook, import files, toggle the sidebar, text size, focus mode and
so on) go through one small command bus, `src/lib/app-commands.ts`:

- `APP_COMMANDS` lists the command ids. The screen that can perform a command registers a
  handler with `useCommand(id, handler, enabled)`. A notebook registers "import files", and
  the reader registers the text-size commands, for example. Unmounting removes the handler.
- On **macOS**, `src-tauri/src/menu.rs` builds the native menu bar, with the same ids as its
  menu item ids. A click emits a `menu-command` event, which `useMenuBar` dispatches. Every
  time the set of registered handlers changes, the frontend calls `update_menu`, which
  enables only the items that would do something and retitles the toggles (Show Sidebar or
  Hide Sidebar). A unit test checks that the ids in `menu.rs` and `APP_COMMANDS` match.
- On **Windows and Linux**, Tauri's menu bar would sit inside the window, so there is none:
  `useKeyboardShortcuts` maps the same commands to `Ctrl` shortcuts in the webview.
- On **Android**, neither applies, and every command also has a button.

### Window chrome

On macOS the window uses an overlay title bar (`titleBarStyle: "Overlay"`, `hiddenTitle`). The
traffic lights sit over the sidebar's header, and the sidebar toggle sits beside them.
`src/app/chrome.ts` holds those measurements. The `--chrome-inset` CSS variable tells headers
how far to indent when the sidebar is hidden and the traffic lights sit over the content.
Headers carry `data-tauri-drag-region`, so the window can be moved by its top strip. On
Windows and Linux the system title bar stays, and the inset is zero.

### Appearance and page width

The appearance setting (`theme` in `src/stores/preferences.ts`: system, light or dark) lives in
the sidebar's footer, and on macOS under View > Appearance. `useApplyTheme` sets the `dark`
class on the page and, on desktop, calls `setTheme` on the window, so the native chrome matches
too: the title bar on Windows, and the window buttons and menus on macOS. `main.tsx` applies the
saved choice before React renders, to avoid a flash of the wrong appearance. The reader's Auto
theme follows the app's appearance, not the system's.

Full screens (Today, a notebook, its flashcards) share one container, `SCREEN` in
`src/lib/layout.ts`. It runs to 96rem with a 24 px gutter beside the sidebar. It is a CSS size
container, so its grids add columns as the sidebar closes. The note editor is capped at 64rem.
The reader keeps a measured line length (68 characters for text and Word) because it's for
reading, and the notes panel takes the rest of the width.

### Demo mode

`demo.html` boots the same app with `src/demo/backend.ts` installed through Tauri's
`mockIPC`. That is an in-memory implementation of the commands, filled with sample notebooks.
It lets you try the interface in a browser without the Rust backend, and `scripts/screenshots.mjs`
uses it to capture the website's screenshots. It isn't part of the production bundle.

## Security

- **Capabilities** (`src-tauri/capabilities/default.json`) grant the webview only core window
  APIs, the open-file dialog, opening URLs externally, showing a file in the file manager,
  opening files from the library (`$APPDATA/library/**`) in their default app, and logging. The webview has **no**
  file-system permissions: every file operation goes through a typed command that validates
  its input.
- **Asset protocol** is limited to `$APPDATA/library/**`.
- **CSP** allows scripts only from the app. Images, media and fetches are allowed from the app,
  the asset protocol, `blob:` and `data:`. Frames are allowed only for the YouTube embed hosts.
  `wasm-unsafe-eval` is enabled for pdf.js's decoders.
- **Single instance** on desktop: a second launch focuses the existing window instead of
  opening another connection to the same database.

## Logging

`tauri-plugin-log` writes to stdout and the OS log folder (debug level in development, info in
release). The frontend forwards uncaught errors, failed queries and failed mutations through the
same plugin (`src/lib/logger.ts`), so webview problems end up in the log file too.

## Sync readiness

Not built yet, but the data model is set up for it:

- UUIDv7 primary keys: no conflicts when two devices create rows.
- `updated_at` on every row, for last-write-wins merging per row.
- Tombstones (`deleted_at`), so deletions propagate instead of being resurrected.
- Imported files are content that never changes once stored, and are named by source ID.

Likely approaches, simplest first: export and import of the data folder; a sync folder (any
cloud drive) holding a change log; or a small sync server. File blobs would sync separately
from rows.

## Testing and CI

- **Rust**: unit tests per domain module against an in-memory database: imports and type
  detection, progress and completion, goal evaluation, streaks, FSRS reviews, recursive page
  deletion.
- **Frontend**: Vitest for pure logic: formatting, YouTube URL parsing, text anchoring
  (finding a quote by its prefix), and the command bus, including a check that the macOS menu
  and `APP_COMMANDS` agree.
- **CI** (`.github/workflows/ci.yml`): Biome, `tsc`, Vitest and a production build, plus a build
  of the website. On the Rust side: `cargo fmt`, Clippy with warnings as errors, `cargo test`,
  and a check that the generated bindings are up to date.
- **Releases** (`.github/workflows/release.yml`) and **the website**
  (`.github/workflows/website.yml`) are covered in [RELEASING.md](RELEASING.md).

## Roadmap and known gaps

- **iOS** isn't initialised. It needs a Mac with Xcode, then `pnpm tauri ios init`.
- **Search** across sources and notes (SQLite FTS5 over extracted text and page content).
- **Scanned PDFs** without a text layer can be read but not highlighted. OCR would fix that.
- **Export**: notes to Markdown, flashcards to Anki (`.apkg`) or CSV.
- **Web pages** open externally. A saved reader-mode copy would make them first-class sources.
- **Backups and sync**: see above.
- **Auto-update** via `tauri-plugin-updater`. Releases are already on GitHub, so this needs an
  updater signing key and a `latest.json` asset from the release workflow.
- **Signed installers**: macOS builds are ad-hoc signed and Windows builds are unsigned until
  certificates are added (see [RELEASING.md](RELEASING.md#signing)).
- **Linux packages** build with `make build` but aren't published.
- **Tests**: no component or end-to-end tests yet. WebdriverIO with `tauri-driver` is the
  supported route for desktop end-to-end tests.
