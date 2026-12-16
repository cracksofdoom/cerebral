//! Sources: the material a notebook studies (books, papers, notes, videos, links).

use std::path::Path;

use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ValueRef};
use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::{AppError, AppResult};
use crate::library::StoredFile;
use crate::util::new_id;

/// Progress at or above this counts as finished (PDF page rounding rarely hits 1.0).
pub const COMPLETE_AT: f64 = 0.995;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum SourceKind {
    Pdf,
    Epub,
    Text,
    Markdown,
    Docx,
    Image,
    Video,
    Audio,
    Youtube,
    Link,
}

impl SourceKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pdf => "pdf",
            Self::Epub => "epub",
            Self::Text => "text",
            Self::Markdown => "markdown",
            Self::Docx => "docx",
            Self::Image => "image",
            Self::Video => "video",
            Self::Audio => "audio",
            Self::Youtube => "youtube",
            Self::Link => "link",
        }
    }
}

impl FromSql for SourceKind {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        Ok(match value.as_str()? {
            "pdf" => Self::Pdf,
            "epub" => Self::Epub,
            "text" => Self::Text,
            "markdown" => Self::Markdown,
            "docx" => Self::Docx,
            "image" => Self::Image,
            "video" => Self::Video,
            "audio" => Self::Audio,
            "youtube" => Self::Youtube,
            "link" => Self::Link,
            _ => return Err(FromSqlError::InvalidType),
        })
    }
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    pub id: String,
    pub notebook_id: String,
    pub kind: SourceKind,
    pub title: String,
    pub author: Option<String>,
    /// Absolute path of the stored file, for file-backed kinds.
    pub file_path: Option<String>,
    pub url: Option<String>,
    pub size_bytes: Option<i64>,
    /// Page count for PDFs, once known.
    pub total_units: Option<u32>,
    /// Reader position as JSON; its shape depends on the kind.
    pub location: Option<String>,
    pub progress: f64,
    pub last_opened_at: Option<i64>,
    pub completed_at: Option<i64>,
    pub created_at: i64,
    pub updated_at: i64,
    pub highlight_count: u32,
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ContinueItem {
    pub source: Source,
    pub notebook_title: String,
    pub notebook_icon: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ProgressUpdate {
    pub location: Option<String>,
    pub progress: f64,
}

/// What a reader learns about a document when it first opens it.
#[derive(Debug, Clone, Default, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DocumentMetadata {
    pub title: Option<String>,
    pub author: Option<String>,
    pub total_units: Option<u32>,
}

const COLUMNS: &str = "
    s.id, s.notebook_id, s.kind, s.title, s.author, s.file_name, s.url, s.size_bytes,
    s.total_units, s.location, s.progress, s.last_opened_at, s.completed_at,
    s.created_at, s.updated_at,
    (SELECT COUNT(*) FROM highlights h WHERE h.source_id = s.id AND h.deleted_at IS NULL)";

fn from_row(row: &Row<'_>, library_dir: &Path) -> rusqlite::Result<Source> {
    let file_name: Option<String> = row.get(5)?;
    Ok(Source {
        id: row.get(0)?,
        notebook_id: row.get(1)?,
        kind: row.get(2)?,
        title: row.get(3)?,
        author: row.get(4)?,
        file_path: file_name.map(|f| library_dir.join(f).to_string_lossy().into_owned()),
        url: row.get(6)?,
        size_bytes: row.get(7)?,
        total_units: row.get(8)?,
        location: row.get(9)?,
        progress: row.get(10)?,
        last_opened_at: row.get(11)?,
        completed_at: row.get(12)?,
        created_at: row.get(13)?,
        updated_at: row.get(14)?,
        highlight_count: row.get(15)?,
    })
}

pub fn list(conn: &Connection, library_dir: &Path, notebook_id: &str) -> AppResult<Vec<Source>> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {COLUMNS} FROM sources s WHERE s.notebook_id = ?1 AND s.deleted_at IS NULL ORDER BY s.created_at DESC"
    ))?;
    let rows = stmt.query_map([notebook_id], |r| from_row(r, library_dir))?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn get(conn: &Connection, library_dir: &Path, id: &str) -> AppResult<Source> {
    conn.query_row(
        &format!("SELECT {COLUMNS} FROM sources s WHERE s.id = ?1 AND s.deleted_at IS NULL"),
        [id],
        |r| from_row(r, library_dir),
    )
    .optional()?
    .ok_or_else(|| AppError::not_found("Source"))
}

/// Sources opened recently and not yet finished, newest first.
pub fn continue_reading(
    conn: &Connection,
    library_dir: &Path,
    limit: u32,
) -> AppResult<Vec<ContinueItem>> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {COLUMNS}, n.title, n.icon
         FROM sources s
         JOIN notebooks n ON n.id = s.notebook_id AND n.deleted_at IS NULL
         WHERE s.deleted_at IS NULL AND s.last_opened_at IS NOT NULL AND s.completed_at IS NULL
           AND s.kind <> 'link'
         ORDER BY s.last_opened_at DESC LIMIT ?1"
    ))?;
    let rows = stmt.query_map([limit], |r| {
        Ok(ContinueItem {
            source: from_row(r, library_dir)?,
            notebook_title: r.get(16)?,
            notebook_icon: r.get(17)?,
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn insert_file(
    conn: &Connection,
    notebook_id: &str,
    id: &str,
    title: &str,
    stored: &StoredFile,
    now: i64,
) -> AppResult<()> {
    conn.execute(
        "INSERT INTO sources (id, notebook_id, kind, title, file_name, size_bytes, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
        params![
            id,
            notebook_id,
            stored.kind.as_str(),
            title,
            stored.file_name,
            i64::try_from(stored.size_bytes).unwrap_or(i64::MAX),
            now
        ],
    )?;
    Ok(())
}

/// Adds a YouTube video or web page by URL.
pub fn add_link(
    conn: &Connection,
    library_dir: &Path,
    notebook_id: &str,
    raw_url: &str,
    title: Option<&str>,
    now: i64,
) -> AppResult<Source> {
    let (kind, url) = classify_url(raw_url)?;
    let title = match title.map(str::trim).filter(|t| !t.is_empty()) {
        Some(t) => t.to_owned(),
        None if kind == SourceKind::Youtube => "YouTube video".to_owned(),
        None => tauri::Url::parse(&url)
            .ok()
            .and_then(|u| {
                u.host_str()
                    .map(|h| h.trim_start_matches("www.").to_owned())
            })
            .unwrap_or_else(|| url.clone()),
    };
    let id = new_id();
    conn.execute(
        "INSERT INTO sources (id, notebook_id, kind, title, auto_title, url, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6, ?6)",
        params![id, notebook_id, kind.as_str(), title, url, now],
    )?;
    get(conn, library_dir, &id)
}

pub fn rename(conn: &Connection, id: &str, title: &str, now: i64) -> AppResult<()> {
    let title = title.trim();
    if title.is_empty() {
        return Err(AppError::invalid("A source needs a title"));
    }
    let changed = conn.execute(
        "UPDATE sources SET title = ?2, auto_title = 0, updated_at = ?3
         WHERE id = ?1 AND deleted_at IS NULL",
        params![id, title, now],
    )?;
    if changed == 0 {
        return Err(AppError::not_found("Source"));
    }
    Ok(())
}

/// Records metadata found inside the document. The embedded title only replaces a
/// title that was derived from the file name, never one the user chose.
pub fn apply_metadata(
    conn: &Connection,
    id: &str,
    meta: DocumentMetadata,
    now: i64,
) -> AppResult<()> {
    let title = meta
        .title
        .map(|t| t.trim().to_owned())
        .filter(|t| t.len() > 1);
    let author = meta
        .author
        .map(|a| a.trim().to_owned())
        .filter(|a| !a.is_empty());
    conn.execute(
        "UPDATE sources SET
            title = CASE WHEN auto_title = 1 AND ?2 IS NOT NULL THEN ?2 ELSE title END,
            auto_title = CASE WHEN ?2 IS NOT NULL THEN 0 ELSE auto_title END,
            author = COALESCE(author, ?3),
            total_units = COALESCE(?4, total_units),
            updated_at = ?5
         WHERE id = ?1 AND deleted_at IS NULL",
        params![id, title, author, meta.total_units, now],
    )?;
    Ok(())
}

pub fn mark_opened(conn: &Connection, id: &str, now: i64) -> AppResult<()> {
    conn.execute(
        "UPDATE sources SET last_opened_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )?;
    Ok(())
}

pub fn update_progress(
    conn: &Connection,
    id: &str,
    update: ProgressUpdate,
    now: i64,
) -> AppResult<()> {
    if !update.progress.is_finite() {
        return Err(AppError::invalid("progress must be a number"));
    }
    let progress = update.progress.clamp(0.0, 1.0);
    let location = update.location.filter(|l| l.len() <= 4096);
    let changed = conn.execute(
        "UPDATE sources SET
            progress = ?2,
            location = COALESCE(?3, location),
            last_opened_at = ?4,
            completed_at = CASE
                WHEN ?2 >= ?5 THEN COALESCE(completed_at, ?4)
                ELSE NULL END,
            updated_at = ?4
         WHERE id = ?1 AND deleted_at IS NULL",
        params![id, progress, location, now, COMPLETE_AT],
    )?;
    if changed == 0 {
        return Err(AppError::not_found("Source"));
    }
    Ok(())
}

/// Soft-deletes a source and its highlights. Returns its library file, if any.
pub fn delete(conn: &mut Connection, id: &str, now: i64) -> AppResult<Option<String>> {
    let tx = conn.transaction()?;
    let file_name: Option<String> = tx
        .query_row(
            "SELECT file_name FROM sources WHERE id = ?1 AND deleted_at IS NULL",
            [id],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::not_found("Source"))?;
    tx.execute(
        "UPDATE sources SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1",
        params![id, now],
    )?;
    tx.execute(
        "UPDATE highlights SET deleted_at = ?2, updated_at = ?2 WHERE source_id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )?;
    tx.execute("DELETE FROM goals WHERE source_id = ?1", [id])?;
    tx.commit()?;
    Ok(file_name)
}

/// Validates a URL and recognises YouTube links, normalising them to a watch URL.
pub fn classify_url(raw: &str) -> AppResult<(SourceKind, String)> {
    let raw = raw.trim();
    let with_scheme = if raw.contains("://") {
        raw.to_owned()
    } else {
        format!("https://{raw}")
    };
    let url = tauri::Url::parse(&with_scheme)
        .map_err(|_| AppError::invalid("That doesn't look like a web address"))?;
    if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none() {
        return Err(AppError::invalid("Only http and https links can be added"));
    }
    if let Some(id) = youtube_id(&url) {
        return Ok((
            SourceKind::Youtube,
            format!("https://www.youtube.com/watch?v={id}"),
        ));
    }
    Ok((SourceKind::Link, url.to_string()))
}

fn youtube_id(url: &tauri::Url) -> Option<String> {
    let host = url.host_str()?;
    let host = host
        .strip_prefix("www.")
        .or_else(|| host.strip_prefix("m."))
        .unwrap_or(host);
    let mut segments = url.path_segments()?.filter(|s| !s.is_empty());
    let candidate = match host {
        "youtu.be" => segments.next().map(str::to_owned),
        "youtube.com" | "music.youtube.com" | "youtube-nocookie.com" => match segments.next() {
            Some("watch") => url
                .query_pairs()
                .find(|(k, _)| k == "v")
                .map(|(_, v)| v.into_owned()),
            Some("shorts" | "embed" | "live" | "v") => segments.next().map(str::to_owned),
            _ => None,
        },
        _ => None,
    }?;
    let valid = candidate.len() == 11
        && candidate
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    valid.then_some(candidate)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory;
    use crate::notebooks::{self, NotebookInput};

    fn setup() -> (Connection, String) {
        let conn = open_in_memory().unwrap();
        let nb = notebooks::create(
            &conn,
            NotebookInput {
                title: "Physics".into(),
                description: None,
                icon: None,
                color: None,
            },
            1,
        )
        .unwrap();
        (conn, nb.id)
    }

    fn stored(name: &str, kind: SourceKind) -> StoredFile {
        StoredFile {
            file_name: name.into(),
            kind,
            size_bytes: 10,
        }
    }

    #[test]
    fn recognises_youtube_urls() {
        let watch = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
        for raw in [
            "https://youtu.be/dQw4w9WgXcQ?t=42",
            "youtube.com/watch?v=dQw4w9WgXcQ&list=x",
            "https://m.youtube.com/shorts/dQw4w9WgXcQ",
            "https://www.youtube.com/embed/dQw4w9WgXcQ",
        ] {
            assert_eq!(
                classify_url(raw).unwrap(),
                (SourceKind::Youtube, watch.to_owned()),
                "{raw}"
            );
        }
        assert_eq!(
            classify_url("https://example.com/a").unwrap().0,
            SourceKind::Link
        );
        assert_eq!(
            classify_url("https://youtube.com/playlist?list=PL1")
                .unwrap()
                .0,
            SourceKind::Link
        );
        assert!(classify_url("ftp://example.com").is_err());
        assert!(classify_url("not a url at all").is_err());
    }

    #[test]
    fn progress_marks_completion_and_metadata_respects_user_titles() {
        let (mut conn, nb) = setup();
        let dir = Path::new("/lib");
        insert_file(
            &conn,
            &nb,
            "s1",
            "deep_work",
            &stored("s1.pdf", SourceKind::Pdf),
            2,
        )
        .unwrap();

        apply_metadata(
            &conn,
            "s1",
            DocumentMetadata {
                title: Some("Deep Work".into()),
                author: Some("Cal Newport".into()),
                total_units: Some(296),
            },
            3,
        )
        .unwrap();
        let s = get(&conn, dir, "s1").unwrap();
        assert_eq!((s.title.as_str(), s.total_units), ("Deep Work", Some(296)));
        assert_eq!(s.file_path.as_deref(), Some("/lib/s1.pdf"));

        rename(&conn, "s1", "My copy", 4).unwrap();
        apply_metadata(
            &conn,
            "s1",
            DocumentMetadata {
                title: Some("Other".into()),
                ..Default::default()
            },
            5,
        )
        .unwrap();
        assert_eq!(get(&conn, dir, "s1").unwrap().title, "My copy");

        update_progress(
            &conn,
            "s1",
            ProgressUpdate {
                location: Some(r#"{"page":12}"#.into()),
                progress: 0.4,
            },
            6,
        )
        .unwrap();
        let items = continue_reading(&conn, dir, 5).unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].notebook_title, "Physics");

        update_progress(
            &conn,
            "s1",
            ProgressUpdate {
                location: None,
                progress: 1.2,
            },
            7,
        )
        .unwrap();
        let s = get(&conn, dir, "s1").unwrap();
        assert_eq!((s.progress, s.completed_at), (1.0, Some(7)));
        assert_eq!(s.location.as_deref(), Some(r#"{"page":12}"#));
        assert!(continue_reading(&conn, dir, 5).unwrap().is_empty());

        assert_eq!(
            delete(&mut conn, "s1", 8).unwrap().as_deref(),
            Some("s1.pdf")
        );
        assert!(list(&conn, dir, &nb).unwrap().is_empty());
    }
}
