use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use rusqlite::Connection;

use crate::error::{AppError, AppResult};

/// Shared backend state, managed by Tauri and injected into commands.
pub struct AppState {
    db: Mutex<Connection>,
    /// Where imported documents and media are stored.
    pub library_dir: PathBuf,
}

impl AppState {
    pub fn new(conn: Connection, library_dir: PathBuf) -> Self {
        Self {
            db: Mutex::new(conn),
            library_dir,
        }
    }

    /// Exclusive access to the database. SQLite calls here are short, so a single
    /// connection behind a mutex is simpler than a pool and fast enough.
    pub fn db(&self) -> AppResult<MutexGuard<'_, Connection>> {
        self.db
            .lock()
            .map_err(|_| AppError::internal("database lock poisoned"))
    }
}
