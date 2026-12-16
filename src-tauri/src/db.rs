use std::path::Path;
use std::sync::LazyLock;

use rusqlite::Connection;
use rusqlite_migration::{M, Migrations};

use crate::error::AppResult;

/// Ordered schema migrations. Append new files; never edit one that has shipped.
static MIGRATIONS: LazyLock<Migrations<'static>> = LazyLock::new(|| {
    Migrations::new(vec![
        M::up(include_str!("../migrations/0001_init.sql")),
        M::up(include_str!("../migrations/0002_images_docx_icons.sql")).foreign_key_check(),
    ])
});

/// Opens (or creates) the database at `path` and brings its schema up to date.
pub fn open(path: &Path) -> AppResult<Connection> {
    let mut conn = Connection::open(path)?;
    configure(&mut conn)?;
    Ok(conn)
}

/// An in-memory database with the full schema, for tests.
#[cfg(test)]
pub fn open_in_memory() -> AppResult<Connection> {
    let mut conn = Connection::open_in_memory()?;
    configure(&mut conn)?;
    Ok(conn)
}

fn configure(conn: &mut Connection) -> AppResult<()> {
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    conn.busy_timeout(std::time::Duration::from_secs(5))?;
    // Table rebuilds (see 0002) must not cascade deletes, and the pragma has no effect inside
    // the transaction a migration runs in, so foreign keys stay off until migrations finish.
    // Migrations that rebuild tables verify integrity with `foreign_key_check`.
    conn.pragma_update(None, "foreign_keys", "OFF")?;
    MIGRATIONS.to_latest(conn)?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_are_valid() {
        assert!(MIGRATIONS.validate().is_ok());
    }

    #[test]
    fn v2_rebuilds_sources_without_losing_linked_rows() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "OFF").unwrap();
        MIGRATIONS.to_version(&mut conn, 1).unwrap();
        conn.execute_batch(
            "INSERT INTO notebooks (id, title, icon, created_at, updated_at)
                 VALUES ('n', 'Biology', char(128216), 0, 0);
             INSERT INTO sources (id, notebook_id, kind, title, created_at, updated_at)
                 VALUES ('s', 'n', 'pdf', 'Cells', 0, 0);
             INSERT INTO highlights (id, source_id, anchor, quote, created_at, updated_at)
                 VALUES ('h', 's', '{}', 'mitochondria', 0, 0);",
        )
        .unwrap();

        MIGRATIONS.to_latest(&mut conn).unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();

        let count = |sql: &str| conn.query_row(sql, [], |r| r.get::<_, i64>(0)).unwrap();
        assert_eq!(
            count("SELECT count(*) FROM highlights WHERE source_id = 's'"),
            1
        );
        let icon: String = conn
            .query_row("SELECT icon FROM notebooks", [], |r| r.get(0))
            .unwrap();
        assert_eq!(icon, "book-open");
        conn.execute(
            "INSERT INTO sources (id, notebook_id, kind, title, created_at, updated_at)
             VALUES ('i', 'n', 'image', 'Diagram', 0, 0)",
            [],
        )
        .unwrap();
        // The rebuilt table still enforces its foreign keys.
        assert!(
            conn.execute(
                "INSERT INTO sources (id, notebook_id, kind, title, created_at, updated_at)
                 VALUES ('x', 'missing', 'pdf', 'Orphan', 0, 0)",
                [],
            )
            .is_err()
        );
    }

    #[test]
    fn opens_with_foreign_keys_enabled() {
        let conn = open_in_memory().unwrap();
        let fk: i64 = conn
            .query_row("PRAGMA foreign_keys", [], |r| r.get(0))
            .unwrap();
        assert_eq!(fk, 1);
    }
}
