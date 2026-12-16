//! Notebooks: one per subject, book or topic of study. Everything else hangs off one.

use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::{AppError, AppResult};
use crate::util::{check_icon, new_id};

/// The icon a notebook gets when none is chosen; see `src/features/notebooks/icons.ts`.
pub const DEFAULT_ICON: &str = "book-open";

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Notebook {
    pub id: String,
    pub title: String,
    pub description: String,
    pub icon: String,
    pub color: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub source_count: u32,
    pub page_count: u32,
    pub due_cards: u32,
}

#[derive(Debug, Clone, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct NotebookInput {
    pub title: String,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct NotebookPatch {
    pub title: Option<String>,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
}

const SELECT: &str = "
    SELECT n.id, n.title, n.description, n.icon, n.color, n.created_at, n.updated_at,
        (SELECT COUNT(*) FROM sources s WHERE s.notebook_id = n.id AND s.deleted_at IS NULL),
        (SELECT COUNT(*) FROM pages p WHERE p.notebook_id = n.id AND p.deleted_at IS NULL),
        (SELECT COUNT(*) FROM flashcards f
            WHERE f.notebook_id = n.id AND f.deleted_at IS NULL AND f.due <= ?1)
    FROM notebooks n
    WHERE n.deleted_at IS NULL";

fn from_row(row: &Row<'_>) -> rusqlite::Result<Notebook> {
    Ok(Notebook {
        id: row.get(0)?,
        title: row.get(1)?,
        description: row.get(2)?,
        icon: row.get(3)?,
        color: row.get(4)?,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
        source_count: row.get(7)?,
        page_count: row.get(8)?,
        due_cards: row.get(9)?,
    })
}

fn clean_title(title: &str) -> AppResult<String> {
    let title = title.trim();
    if title.is_empty() {
        return Err(AppError::invalid("A notebook needs a title"));
    }
    Ok(title.chars().take(200).collect())
}

pub fn list(conn: &Connection, now: i64) -> AppResult<Vec<Notebook>> {
    let mut stmt = conn.prepare(&format!("{SELECT} ORDER BY n.updated_at DESC"))?;
    let rows = stmt.query_map([now], from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn get(conn: &Connection, id: &str, now: i64) -> AppResult<Notebook> {
    conn.query_row(
        &format!("{SELECT} AND n.id = ?2"),
        params![now, id],
        from_row,
    )
    .optional()?
    .ok_or_else(|| AppError::not_found("Notebook"))
}

pub fn create(conn: &Connection, input: NotebookInput, now: i64) -> AppResult<Notebook> {
    let icon = input
        .icon
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_ICON.into());
    check_icon(&icon)?;
    let id = new_id();
    conn.execute(
        "INSERT INTO notebooks (id, title, description, icon, color, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)",
        params![
            id,
            clean_title(&input.title)?,
            input.description.unwrap_or_default().trim(),
            icon,
            input.color.unwrap_or_else(|| "blue".into()),
            now
        ],
    )?;
    get(conn, &id, now)
}

pub fn update(conn: &Connection, id: &str, patch: NotebookPatch, now: i64) -> AppResult<Notebook> {
    let title = patch.title.as_deref().map(clean_title).transpose()?;
    if let Some(icon) = &patch.icon {
        check_icon(icon)?;
    }
    let changed = conn.execute(
        "UPDATE notebooks SET
            title = COALESCE(?2, title),
            description = COALESCE(?3, description),
            icon = COALESCE(?4, icon),
            color = COALESCE(?5, color),
            updated_at = ?6
         WHERE id = ?1 AND deleted_at IS NULL",
        params![id, title, patch.description, patch.icon, patch.color, now],
    )?;
    if changed == 0 {
        return Err(AppError::not_found("Notebook"));
    }
    get(conn, id, now)
}

/// Bumps `updated_at` so recently studied notebooks sort first.
pub fn touch(conn: &Connection, id: &str, now: i64) -> AppResult<()> {
    conn.execute(
        "UPDATE notebooks SET updated_at = ?2 WHERE id = ?1",
        params![id, now],
    )?;
    Ok(())
}

/// Soft-deletes the notebook and everything in it. Returns the library file names of
/// its sources so the caller can remove the files from disk.
pub fn delete(conn: &mut Connection, id: &str, now: i64) -> AppResult<Vec<String>> {
    let tx = conn.transaction()?;
    let files: Vec<String> = {
        let mut stmt = tx.prepare(
            "SELECT file_name FROM sources
             WHERE notebook_id = ?1 AND deleted_at IS NULL AND file_name IS NOT NULL",
        )?;
        stmt.query_map([id], |r| r.get(0))?
            .collect::<Result<_, _>>()?
    };
    let changed = tx.execute(
        "UPDATE notebooks SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )?;
    if changed == 0 {
        return Err(AppError::not_found("Notebook"));
    }
    tx.execute(
        "UPDATE highlights SET deleted_at = ?2, updated_at = ?2
         WHERE deleted_at IS NULL AND source_id IN (SELECT id FROM sources WHERE notebook_id = ?1)",
        params![id, now],
    )?;
    for table in ["sources", "pages", "flashcards"] {
        tx.execute(
            &format!(
                "UPDATE {table} SET deleted_at = ?2, updated_at = ?2
                 WHERE notebook_id = ?1 AND deleted_at IS NULL"
            ),
            params![id, now],
        )?;
    }
    tx.commit()?;
    Ok(files)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory;

    fn input(title: &str) -> NotebookInput {
        NotebookInput {
            title: title.into(),
            description: None,
            icon: None,
            color: None,
        }
    }

    #[test]
    fn create_list_update_delete() {
        let mut conn = open_in_memory().unwrap();
        let a = create(&conn, input("  Biology  "), 1).unwrap();
        assert_eq!(a.title, "Biology");
        assert_eq!(a.icon, DEFAULT_ICON);
        assert!(
            create(
                &conn,
                NotebookInput {
                    icon: Some("\u{1F9E0}".into()),
                    ..input("Bad")
                },
                3
            )
            .is_err()
        );
        let b = create(&conn, input("History"), 2).unwrap();

        let all = list(&conn, 10).unwrap();
        assert_eq!(
            all.iter().map(|n| n.id.as_str()).collect::<Vec<_>>(),
            [b.id.as_str(), a.id.as_str()]
        );

        let patched = update(
            &conn,
            &a.id,
            NotebookPatch {
                title: Some("Cell biology".into()),
                ..Default::default()
            },
            3,
        )
        .unwrap();
        assert_eq!(patched.title, "Cell biology");
        assert_eq!(patched.updated_at, 3);

        delete(&mut conn, &a.id, 4).unwrap();
        assert_eq!(list(&conn, 10).unwrap().len(), 1);
        assert_eq!(
            get(&conn, &a.id, 10).unwrap_err().kind,
            crate::error::ErrorKind::NotFound
        );
    }

    #[test]
    fn rejects_blank_titles() {
        let conn = open_in_memory().unwrap();
        assert!(create(&conn, input("   "), 1).is_err());
    }
}
