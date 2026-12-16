-- Cerebral schema v1.
--
-- Sync-ready conventions, so cross-device sync can be added without reshaping data:
--   * ids are UUIDv7 text (globally unique, time-ordered), never autoincrement;
--   * every row carries created_at / updated_at in Unix milliseconds;
--   * user-facing rows are soft-deleted via deleted_at (tombstones a sync engine can ship).

CREATE TABLE notebooks (
    id          TEXT PRIMARY KEY NOT NULL,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    icon        TEXT NOT NULL DEFAULT 'book-open',
    color       TEXT NOT NULL DEFAULT 'blue',
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL,
    deleted_at  INTEGER
) STRICT;

CREATE TABLE sources (
    id             TEXT PRIMARY KEY NOT NULL,
    notebook_id    TEXT NOT NULL REFERENCES notebooks (id) ON DELETE CASCADE,
    kind           TEXT NOT NULL CHECK (kind IN ('pdf', 'epub', 'text', 'markdown', 'video', 'audio', 'youtube', 'link')),
    title          TEXT NOT NULL,
    -- 1 while the title is still the file name, so embedded metadata may replace it.
    auto_title     INTEGER NOT NULL DEFAULT 1,
    author         TEXT,
    -- File-backed kinds: file name inside the app's library directory.
    file_name      TEXT,
    -- URL-backed kinds (youtube, link).
    url            TEXT,
    size_bytes     INTEGER,
    -- Pages for PDFs; unknown until the reader first opens the document.
    total_units    INTEGER,
    -- Opaque reader position (page, EPUB CFI, scroll fraction, media seconds) as JSON.
    location       TEXT,
    progress       REAL NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 1),
    last_opened_at INTEGER,
    completed_at   INTEGER,
    created_at     INTEGER NOT NULL,
    updated_at     INTEGER NOT NULL,
    deleted_at     INTEGER
) STRICT;
CREATE INDEX idx_sources_notebook ON sources (notebook_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_sources_last_opened ON sources (last_opened_at) WHERE deleted_at IS NULL;

-- Notion-style note pages. `content` is the editor's block JSON.
CREATE TABLE pages (
    id          TEXT PRIMARY KEY NOT NULL,
    notebook_id TEXT NOT NULL REFERENCES notebooks (id) ON DELETE CASCADE,
    parent_id   TEXT REFERENCES pages (id) ON DELETE CASCADE,
    title       TEXT NOT NULL DEFAULT '',
    icon        TEXT,
    content     TEXT NOT NULL DEFAULT '[]',
    sort_order  REAL NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL,
    deleted_at  INTEGER
) STRICT;
CREATE INDEX idx_pages_notebook ON pages (notebook_id, parent_id) WHERE deleted_at IS NULL;

CREATE TABLE highlights (
    id         TEXT PRIMARY KEY NOT NULL,
    source_id  TEXT NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
    -- Where the highlight lives in the source (see `Anchor`), as JSON.
    anchor     TEXT NOT NULL,
    quote      TEXT NOT NULL DEFAULT '',
    note       TEXT NOT NULL DEFAULT '',
    color      TEXT NOT NULL DEFAULT 'yellow' CHECK (color IN ('yellow', 'green', 'blue', 'pink', 'purple')),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
) STRICT;
CREATE INDEX idx_highlights_source ON highlights (source_id) WHERE deleted_at IS NULL;

-- Flashcards scheduled with FSRS (https://github.com/open-spaced-repetition).
CREATE TABLE flashcards (
    id             TEXT PRIMARY KEY NOT NULL,
    notebook_id    TEXT NOT NULL REFERENCES notebooks (id) ON DELETE CASCADE,
    source_id      TEXT REFERENCES sources (id) ON DELETE SET NULL,
    highlight_id   TEXT REFERENCES highlights (id) ON DELETE SET NULL,
    front          TEXT NOT NULL,
    back           TEXT NOT NULL,
    due            INTEGER NOT NULL,
    stability      REAL NOT NULL DEFAULT 0,
    difficulty     REAL NOT NULL DEFAULT 0,
    elapsed_days   INTEGER NOT NULL DEFAULT 0,
    scheduled_days INTEGER NOT NULL DEFAULT 0,
    reps           INTEGER NOT NULL DEFAULT 0,
    lapses         INTEGER NOT NULL DEFAULT 0,
    state          INTEGER NOT NULL DEFAULT 0,
    last_review    INTEGER,
    created_at     INTEGER NOT NULL,
    updated_at     INTEGER NOT NULL,
    deleted_at     INTEGER
) STRICT;
CREATE INDEX idx_flashcards_due ON flashcards (notebook_id, due) WHERE deleted_at IS NULL;

CREATE TABLE review_logs (
    id             TEXT PRIMARY KEY NOT NULL,
    flashcard_id   TEXT NOT NULL REFERENCES flashcards (id) ON DELETE CASCADE,
    rating         INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4),
    state          INTEGER NOT NULL,
    elapsed_days   INTEGER NOT NULL,
    scheduled_days INTEGER NOT NULL,
    reviewed_at    INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_review_logs_time ON review_logs (reviewed_at);

-- Time actually spent reading, written incrementally by the reader.
CREATE TABLE reading_sessions (
    id             TEXT PRIMARY KEY NOT NULL,
    source_id      TEXT NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
    started_at     INTEGER NOT NULL,
    ended_at       INTEGER NOT NULL,
    duration_secs  INTEGER NOT NULL CHECK (duration_secs >= 0),
    progress_start REAL,
    progress_end   REAL,
    created_at     INTEGER NOT NULL,
    updated_at     INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_sessions_time ON reading_sessions (started_at);
CREATE INDEX idx_sessions_source ON reading_sessions (source_id, started_at);

-- One reading target per source.
CREATE TABLE goals (
    id                TEXT PRIMARY KEY NOT NULL,
    source_id         TEXT NOT NULL UNIQUE REFERENCES sources (id) ON DELETE CASCADE,
    kind              TEXT NOT NULL CHECK (kind IN ('finishBy', 'dailyMinutes')),
    daily_minutes     INTEGER,
    deadline          INTEGER,
    -- Progress when the goal was set, to measure pace against.
    start_progress    REAL NOT NULL DEFAULT 0,
    created_at        INTEGER NOT NULL,
    updated_at        INTEGER NOT NULL,
    CHECK ((kind = 'finishBy' AND deadline IS NOT NULL) OR (kind = 'dailyMinutes' AND daily_minutes > 0))
) STRICT;
