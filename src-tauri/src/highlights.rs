//! Highlights and margin notes on a source.

use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ValueRef};
use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::{AppError, AppResult};
use crate::sources::SourceKind;
use crate::util::new_id;

/// Where a highlight sits inside its source. Text is re-found by its quote plus a
/// little preceding context, which survives re-rendering at any zoom or font size.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Anchor {
    /// A passage on a PDF page.
    Pdf { page: u32, prefix: String },
    /// A range inside an EPUB, as an EPUB CFI.
    Epub { cfi: String },
    /// A passage in a text or Markdown document.
    Text { prefix: String },
    /// A moment in a video or audio file (seconds), when known.
    Media { seconds: Option<f64> },
    /// A note about the source as a whole.
    Note,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum HighlightColor {
    Yellow,
    Green,
    Blue,
    Pink,
    Purple,
}

impl HighlightColor {
    fn as_str(self) -> &'static str {
        match self {
            Self::Yellow => "yellow",
            Self::Green => "green",
            Self::Blue => "blue",
            Self::Pink => "pink",
            Self::Purple => "purple",
        }
    }
}

impl FromSql for HighlightColor {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        Ok(match value.as_str()? {
            "yellow" => Self::Yellow,
            "green" => Self::Green,
            "blue" => Self::Blue,
            "pink" => Self::Pink,
            "purple" => Self::Purple,
            _ => return Err(FromSqlError::InvalidType),
        })
    }
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Highlight {
    pub id: String,
    pub source_id: String,
    pub anchor: Anchor,
    pub quote: String,
    pub note: String,
    pub color: HighlightColor,
    pub created_at: i64,
    pub updated_at: i64,
    pub source_title: String,
    pub source_kind: SourceKind,
}

#[derive(Debug, Clone, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct HighlightInput {
    pub source_id: String,
    pub anchor: Anchor,
    pub quote: String,
    pub note: Option<String>,
    pub color: Option<HighlightColor>,
}

#[derive(Debug, Clone, Default, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct HighlightPatch {
    pub note: Option<String>,
    pub color: Option<HighlightColor>,
}

const SELECT: &str = "
    SELECT h.id, h.source_id, h.anchor, h.quote, h.note, h.color, h.created_at, h.updated_at,
        s.title, s.kind
    FROM highlights h JOIN sources s ON s.id = h.source_id
    WHERE h.deleted_at IS NULL AND s.deleted_at IS NULL";

fn from_row(row: &Row<'_>) -> rusqlite::Result<Highlight> {
    let anchor: String = row.get(2)?;
    Ok(Highlight {
        id: row.get(0)?,
        source_id: row.get(1)?,
        anchor: serde_json::from_str(&anchor).unwrap_or(Anchor::Note),
        quote: row.get(3)?,
        note: row.get(4)?,
        color: row.get(5)?,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
        source_title: row.get(8)?,
        source_kind: row.get(9)?,
    })
}

pub fn list_for_source(conn: &Connection, source_id: &str) -> AppResult<Vec<Highlight>> {
    let mut stmt = conn.prepare(&format!(
        "{SELECT} AND h.source_id = ?1 ORDER BY h.created_at"
    ))?;
    let rows = stmt.query_map([source_id], from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn list_for_notebook(conn: &Connection, notebook_id: &str) -> AppResult<Vec<Highlight>> {
    let mut stmt = conn.prepare(&format!(
        "{SELECT} AND s.notebook_id = ?1 ORDER BY h.created_at DESC"
    ))?;
    let rows = stmt.query_map([notebook_id], from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn get(conn: &Connection, id: &str) -> AppResult<Highlight> {
    conn.query_row(&format!("{SELECT} AND h.id = ?1"), [id], from_row)
        .optional()?
        .ok_or_else(|| AppError::not_found("Highlight"))
}

pub fn create(conn: &Connection, input: HighlightInput, now: i64) -> AppResult<Highlight> {
    let quote = input.quote.trim();
    let note = input.note.unwrap_or_default();
    if quote.is_empty() && note.trim().is_empty() {
        return Err(AppError::invalid(
            "A highlight needs either selected text or a note",
        ));
    }
    let id = new_id();
    conn.execute(
        "INSERT INTO highlights (id, source_id, anchor, quote, note, color, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
        params![
            id,
            input.source_id,
            serde_json::to_string(&input.anchor)?,
            quote,
            note.trim(),
            input.color.unwrap_or(HighlightColor::Yellow).as_str(),
            now
        ],
    )?;
    get(conn, &id)
}

pub fn update(
    conn: &Connection,
    id: &str,
    patch: HighlightPatch,
    now: i64,
) -> AppResult<Highlight> {
    let changed = conn.execute(
        "UPDATE highlights SET
            note = COALESCE(?2, note),
            color = COALESCE(?3, color),
            updated_at = ?4
         WHERE id = ?1 AND deleted_at IS NULL",
        params![
            id,
            patch.note.map(|n| n.trim().to_owned()),
            patch.color.map(|c| c.as_str()),
            now
        ],
    )?;
    if changed == 0 {
        return Err(AppError::not_found("Highlight"));
    }
    get(conn, id)
}

pub fn delete(conn: &Connection, id: &str, now: i64) -> AppResult<()> {
    let changed = conn.execute(
        "UPDATE highlights SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )?;
    if changed == 0 {
        return Err(AppError::not_found("Highlight"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory;
    use crate::library::StoredFile;
    use crate::notebooks::{self, NotebookInput};
    use crate::sources;

    #[test]
    fn anchor_json_shape_is_stable() {
        let json = serde_json::to_string(&Anchor::Pdf {
            page: 3,
            prefix: "the".into(),
        })
        .unwrap();
        assert_eq!(json, r#"{"type":"pdf","page":3,"prefix":"the"}"#);
        assert_eq!(
            serde_json::to_string(&Anchor::Note).unwrap(),
            r#"{"type":"note"}"#
        );
    }

    #[test]
    fn highlight_lifecycle() {
        let conn = open_in_memory().unwrap();
        let nb = notebooks::create(
            &conn,
            NotebookInput {
                title: "Econ".into(),
                description: None,
                icon: None,
                color: None,
            },
            1,
        )
        .unwrap();
        let file = StoredFile {
            file_name: "s.pdf".into(),
            kind: SourceKind::Pdf,
            size_bytes: 1,
        };
        sources::insert_file(&conn, &nb.id, "s", "Wealth", &file, 1).unwrap();

        let h = create(
            &conn,
            HighlightInput {
                source_id: "s".into(),
                anchor: Anchor::Pdf {
                    page: 4,
                    prefix: "division of".into(),
                },
                quote: " labour ".into(),
                note: None,
                color: Some(HighlightColor::Green),
            },
            2,
        )
        .unwrap();
        assert_eq!(
            (h.quote.as_str(), h.color, h.source_title.as_str()),
            ("labour", HighlightColor::Green, "Wealth")
        );

        let h = update(
            &conn,
            &h.id,
            HighlightPatch {
                note: Some("Key idea".into()),
                color: None,
            },
            3,
        )
        .unwrap();
        assert_eq!(h.note, "Key idea");
        assert_eq!(list_for_notebook(&conn, &nb.id).unwrap().len(), 1);

        delete(&conn, &h.id, 4).unwrap();
        assert!(list_for_source(&conn, "s").unwrap().is_empty());
        assert!(
            create(
                &conn,
                HighlightInput {
                    source_id: "s".into(),
                    anchor: Anchor::Note,
                    quote: " ".into(),
                    note: None,
                    color: None
                },
                5
            )
            .is_err()
        );
    }
}
