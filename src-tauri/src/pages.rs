//! Notion-style note pages, nested under a notebook. Content is the block editor's
//! JSON document, stored verbatim: the backend never needs to interpret it.

use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::{AppError, AppResult};
use crate::util::{check_icon, new_id};

/// Upper bound for a page document, to keep a runaway paste from bloating the database.
const MAX_CONTENT_BYTES: usize = 8 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PageSummary {
    pub id: String,
    pub notebook_id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub icon: Option<String>,
    pub sort_order: f64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    #[serde(flatten)]
    pub summary: PageSummary,
    /// Block editor document (JSON array of blocks).
    pub content: String,
}

#[derive(Debug, Clone, Default, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PagePatch {
    pub title: Option<String>,
    pub icon: Option<String>,
    pub content: Option<String>,
}

const SUMMARY_COLUMNS: &str =
    "id, notebook_id, parent_id, title, icon, sort_order, created_at, updated_at";

fn summary_from_row(row: &Row<'_>) -> rusqlite::Result<PageSummary> {
    Ok(PageSummary {
        id: row.get(0)?,
        notebook_id: row.get(1)?,
        parent_id: row.get(2)?,
        title: row.get(3)?,
        icon: row.get(4)?,
        sort_order: row.get(5)?,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
    })
}

pub fn list(conn: &Connection, notebook_id: &str) -> AppResult<Vec<PageSummary>> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {SUMMARY_COLUMNS} FROM pages
         WHERE notebook_id = ?1 AND deleted_at IS NULL
         ORDER BY sort_order, created_at"
    ))?;
    let rows = stmt.query_map([notebook_id], summary_from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn get(conn: &Connection, id: &str) -> AppResult<Page> {
    conn.query_row(
        &format!(
            "SELECT {SUMMARY_COLUMNS}, content FROM pages WHERE id = ?1 AND deleted_at IS NULL"
        ),
        [id],
        |r| {
            Ok(Page {
                summary: summary_from_row(r)?,
                content: r.get(8)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::not_found("Page"))
}

pub fn create(
    conn: &Connection,
    notebook_id: &str,
    parent_id: Option<&str>,
    title: Option<&str>,
    now: i64,
) -> AppResult<Page> {
    if let Some(parent) = parent_id {
        let parent_notebook: String = conn
            .query_row(
                "SELECT notebook_id FROM pages WHERE id = ?1 AND deleted_at IS NULL",
                [parent],
                |r| r.get(0),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found("Parent page"))?;
        if parent_notebook != notebook_id {
            return Err(AppError::invalid(
                "A sub-page must be in the same notebook as its parent",
            ));
        }
    }
    let next_order: f64 = conn.query_row(
        "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM pages
         WHERE notebook_id = ?1 AND parent_id IS ?2 AND deleted_at IS NULL",
        params![notebook_id, parent_id],
        |r| r.get(0),
    )?;
    let id = new_id();
    conn.execute(
        "INSERT INTO pages (id, notebook_id, parent_id, title, sort_order, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)",
        params![
            id,
            notebook_id,
            parent_id,
            title.unwrap_or("").trim(),
            next_order,
            now
        ],
    )?;
    get(conn, &id)
}

pub fn update(conn: &Connection, id: &str, patch: PagePatch, now: i64) -> AppResult<PageSummary> {
    if let Some(content) = &patch.content {
        if content.len() > MAX_CONTENT_BYTES {
            return Err(AppError::invalid("This page is too large to save"));
        }
        serde_json::from_str::<serde_json::Value>(content)
            .map_err(|_| AppError::invalid("Page content must be valid JSON"))?;
    }
    if let Some(icon) = patch.icon.as_deref().filter(|icon| !icon.is_empty()) {
        check_icon(icon)?;
    }
    let changed = conn.execute(
        // An empty icon clears it.
        "UPDATE pages SET
            title = COALESCE(?2, title),
            icon = CASE WHEN ?3 IS NULL THEN icon ELSE NULLIF(?3, '') END,
            content = COALESCE(?4, content),
            updated_at = ?5
         WHERE id = ?1 AND deleted_at IS NULL",
        params![
            id,
            patch.title.map(|t| t.trim().to_owned()),
            patch.icon,
            patch.content,
            now
        ],
    )?;
    if changed == 0 {
        return Err(AppError::not_found("Page"));
    }
    Ok(get(conn, id)?.summary)
}

/// Soft-deletes a page and all of its descendants.
pub fn delete(conn: &Connection, id: &str, now: i64) -> AppResult<()> {
    let changed = conn.execute(
        "WITH RECURSIVE tree(id) AS (
            SELECT id FROM pages WHERE id = ?1 AND deleted_at IS NULL
            UNION ALL
            SELECT p.id FROM pages p JOIN tree t ON p.parent_id = t.id WHERE p.deleted_at IS NULL
         )
         UPDATE pages SET deleted_at = ?2, updated_at = ?2 WHERE id IN (SELECT id FROM tree)",
        params![id, now],
    )?;
    if changed == 0 {
        return Err(AppError::not_found("Page"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory;
    use crate::notebooks::{self, NotebookInput};

    #[test]
    fn nested_pages_lifecycle() {
        let conn = open_in_memory().unwrap();
        let nb = notebooks::create(
            &conn,
            NotebookInput {
                title: "Law".into(),
                description: None,
                icon: None,
                color: None,
            },
            1,
        )
        .unwrap();
        let root = create(&conn, &nb.id, None, Some("Contracts"), 2).unwrap();
        let child = create(&conn, &nb.id, Some(&root.summary.id), None, 3).unwrap();
        let second = create(&conn, &nb.id, None, Some("Torts"), 4).unwrap();
        assert!(second.summary.sort_order > root.summary.sort_order);
        assert_eq!(child.content, "[]");

        update(
            &conn,
            &child.summary.id,
            PagePatch {
                content: Some(r#"[{"type":"paragraph"}]"#.into()),
                ..Default::default()
            },
            5,
        )
        .unwrap();
        assert_eq!(
            get(&conn, &child.summary.id).unwrap().content,
            r#"[{"type":"paragraph"}]"#
        );
        assert!(
            update(
                &conn,
                &child.summary.id,
                PagePatch {
                    content: Some("{oops".into()),
                    ..Default::default()
                },
                6
            )
            .is_err()
        );

        delete(&conn, &root.summary.id, 7).unwrap();
        let remaining = list(&conn, &nb.id).unwrap();
        assert_eq!(
            remaining
                .iter()
                .map(|p| p.title.as_str())
                .collect::<Vec<_>>(),
            ["Torts"]
        );
    }
}
