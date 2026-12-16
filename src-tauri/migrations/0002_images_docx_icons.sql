-- Cerebral schema v2.
--   * Sources can be images and Word documents. SQLite can't widen a CHECK constraint, so the
--     `sources` table is rebuilt. db.rs runs migrations with foreign keys off, which keeps the
--     DROP from cascading into highlights, goals and sessions.
--   * Notebook and page icons are icon names from the app's icon set (for example `book-open`)
--     instead of emoji characters.

CREATE TABLE sources_v2 (
    id             TEXT PRIMARY KEY NOT NULL,
    notebook_id    TEXT NOT NULL REFERENCES notebooks (id) ON DELETE CASCADE,
    kind           TEXT NOT NULL CHECK (kind IN ('pdf', 'epub', 'text', 'markdown', 'docx', 'image', 'video', 'audio', 'youtube', 'link')),
    title          TEXT NOT NULL,
    auto_title     INTEGER NOT NULL DEFAULT 1,
    author         TEXT,
    file_name      TEXT,
    url            TEXT,
    size_bytes     INTEGER,
    total_units    INTEGER,
    location       TEXT,
    progress       REAL NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 1),
    last_opened_at INTEGER,
    completed_at   INTEGER,
    created_at     INTEGER NOT NULL,
    updated_at     INTEGER NOT NULL,
    deleted_at     INTEGER
) STRICT;

INSERT INTO sources_v2 (
    id, notebook_id, kind, title, auto_title, author, file_name, url, size_bytes, total_units,
    location, progress, last_opened_at, completed_at, created_at, updated_at, deleted_at
)
SELECT
    id, notebook_id, kind, title, auto_title, author, file_name, url, size_bytes, total_units,
    location, progress, last_opened_at, completed_at, created_at, updated_at, deleted_at
FROM sources;

DROP TABLE sources;
ALTER TABLE sources_v2 RENAME TO sources;
CREATE INDEX idx_sources_notebook ON sources (notebook_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_sources_last_opened ON sources (last_opened_at) WHERE deleted_at IS NULL;

-- Anything that isn't an icon name (lowercase letters, digits and dashes) was an emoji.
UPDATE notebooks SET icon = 'book-open' WHERE icon = '' OR icon GLOB '*[^a-z0-9-]*';
UPDATE pages SET icon = NULL WHERE icon = '' OR icon GLOB '*[^a-z0-9-]*';
