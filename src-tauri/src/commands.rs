//! The IPC surface. Commands are thin: they resolve state, read the clock and delegate
//! to the domain modules, which hold the logic and the tests.

use std::str::FromStr;

use serde::Serialize;
use specta::Type;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_fs::{FilePath, FsExt, OpenOptions};

use crate::error::{AppError, AppResult};
use crate::flashcards::{self, Flashcard, FlashcardInput, FlashcardPatch, Rating, ReviewItem};
use crate::goals::{self, GoalStatus, GoalTarget};
use crate::highlights::{self, Highlight, HighlightInput, HighlightPatch};
use crate::library;
use crate::menu::{AppMenu, MenuUpdate};
use crate::notebooks::{self, Notebook, NotebookInput, NotebookPatch};
use crate::pages::{self, Page, PagePatch, PageSummary};
use crate::sources::{self, DocumentMetadata, ProgressUpdate, Source};
use crate::state::AppState;
use crate::stats::{self, SessionInput, StudyOverview};
use crate::util::{new_id, now_ms};

/// Largest text document loaded into the reader in one piece.
const MAX_TEXT_BYTES: u64 = 32 * 1024 * 1024;

/// Managed state, as injected into every command.
type Ctx<'a> = State<'a, AppState>;

// ---------------------------------------------------------------- notebooks

#[tauri::command]
pub async fn list_notebooks(state: Ctx<'_>) -> AppResult<Vec<Notebook>> {
    notebooks::list(&*state.db()?, now_ms())
}

#[tauri::command]
pub async fn get_notebook(state: Ctx<'_>, id: String) -> AppResult<Notebook> {
    notebooks::get(&*state.db()?, &id, now_ms())
}

#[tauri::command]
pub async fn create_notebook(state: Ctx<'_>, input: NotebookInput) -> AppResult<Notebook> {
    notebooks::create(&*state.db()?, input, now_ms())
}

#[tauri::command]
pub async fn update_notebook(
    state: Ctx<'_>,
    id: String,
    patch: NotebookPatch,
) -> AppResult<Notebook> {
    notebooks::update(&*state.db()?, &id, patch, now_ms())
}

#[tauri::command]
pub async fn delete_notebook(state: Ctx<'_>, id: String) -> AppResult<()> {
    let files = notebooks::delete(&mut *state.db()?, &id, now_ms())?;
    for file in files {
        if let Err(err) = library::remove(&state.library_dir, &file) {
            log::warn!("could not remove {file}: {err}");
        }
    }
    Ok(())
}

// ---------------------------------------------------------------- sources

#[derive(Debug, Default, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ImportFailure {
    pub name: String,
    pub message: String,
}

#[derive(Debug, Default, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ImportReport {
    pub imported: Vec<Source>,
    pub failed: Vec<ImportFailure>,
}

#[tauri::command]
pub async fn list_sources(state: Ctx<'_>, notebook_id: String) -> AppResult<Vec<Source>> {
    sources::list(&*state.db()?, &state.library_dir, &notebook_id)
}

#[tauri::command]
pub async fn get_source(state: Ctx<'_>, id: String) -> AppResult<Source> {
    sources::get(&*state.db()?, &state.library_dir, &id)
}

/// Marks a source as being read now and returns it.
#[tauri::command]
pub async fn open_source(state: Ctx<'_>, id: String) -> AppResult<Source> {
    let conn = state.db()?;
    sources::mark_opened(&conn, &id, now_ms())?;
    sources::get(&conn, &state.library_dir, &id)
}

/// Copies picked files (desktop paths or Android `content://` URIs) into the library.
/// Each file succeeds or fails on its own; the report lists both.
#[tauri::command]
pub async fn import_sources(
    app: AppHandle,
    notebook_id: String,
    paths: Vec<String>,
) -> AppResult<ImportReport> {
    tauri::async_runtime::spawn_blocking(move || import_blocking(&app, &notebook_id, &paths))
        .await
        .map_err(|err| AppError::internal(format!("import task failed: {err}")))?
}

fn import_blocking(
    app: &AppHandle,
    notebook_id: &str,
    paths: &[String],
) -> AppResult<ImportReport> {
    let state = app.state::<AppState>();
    notebooks::get(&*state.db()?, notebook_id, now_ms())?;

    let mut report = ImportReport::default();
    for path in paths {
        let name = library::display_name(path);
        match import_one(app, &state, notebook_id, path, &name) {
            Ok(source) => report.imported.push(source),
            Err(err) => {
                log::warn!("import of {name} failed: {err}");
                report.failed.push(ImportFailure {
                    name,
                    message: err.message,
                });
            }
        }
    }
    if !report.imported.is_empty() {
        notebooks::touch(&*state.db()?, notebook_id, now_ms())?;
    }
    Ok(report)
}

fn import_one(
    app: &AppHandle,
    state: &AppState,
    notebook_id: &str,
    path: &str,
    name: &str,
) -> AppResult<Source> {
    let Ok(file_path) = FilePath::from_str(path);
    let mut options = OpenOptions::new();
    options.read(true);
    let mut file = app.fs().open(file_path, options)?;

    let id = new_id();
    let stored = library::store(&mut file, name, &state.library_dir, &id)?;
    let conn = state.db()?;
    let title = library::title_from_name(name);
    if let Err(err) = sources::insert_file(&conn, notebook_id, &id, &title, &stored, now_ms()) {
        let _ = library::remove(&state.library_dir, &stored.file_name);
        return Err(err);
    }
    sources::get(&conn, &state.library_dir, &id)
}

/// Adds a YouTube video or web page.
#[tauri::command]
pub async fn add_link_source(
    state: Ctx<'_>,
    notebook_id: String,
    url: String,
    title: Option<String>,
) -> AppResult<Source> {
    let conn = state.db()?;
    let now = now_ms();
    notebooks::get(&conn, &notebook_id, now)?;
    let source = sources::add_link(
        &conn,
        &state.library_dir,
        &notebook_id,
        &url,
        title.as_deref(),
        now,
    )?;
    notebooks::touch(&conn, &notebook_id, now)?;
    Ok(source)
}

#[tauri::command]
pub async fn rename_source(state: Ctx<'_>, id: String, title: String) -> AppResult<Source> {
    let conn = state.db()?;
    sources::rename(&conn, &id, &title, now_ms())?;
    sources::get(&conn, &state.library_dir, &id)
}

#[tauri::command]
pub async fn apply_source_metadata(
    state: Ctx<'_>,
    id: String,
    metadata: DocumentMetadata,
) -> AppResult<Source> {
    let conn = state.db()?;
    sources::apply_metadata(&conn, &id, metadata, now_ms())?;
    sources::get(&conn, &state.library_dir, &id)
}

#[tauri::command]
pub async fn update_source_progress(
    state: Ctx<'_>,
    id: String,
    update: ProgressUpdate,
) -> AppResult<()> {
    sources::update_progress(&*state.db()?, &id, update, now_ms())
}

#[tauri::command]
pub async fn delete_source(state: Ctx<'_>, id: String) -> AppResult<()> {
    let file = sources::delete(&mut *state.db()?, &id, now_ms())?;
    if let Some(file) = file {
        library::remove(&state.library_dir, &file)?;
    }
    Ok(())
}

/// The contents of a text or Markdown source. Invalid UTF-8 is replaced, not rejected.
#[tauri::command]
pub async fn read_text_source(state: Ctx<'_>, id: String) -> AppResult<String> {
    let source = sources::get(&*state.db()?, &state.library_dir, &id)?;
    let path = source
        .file_path
        .ok_or_else(|| AppError::invalid("This source has no file"))?;
    let path = std::path::PathBuf::from(path);
    if std::fs::metadata(&path)?.len() > MAX_TEXT_BYTES {
        return Err(AppError::unsupported("This text file is too large to open"));
    }
    let bytes = tauri::async_runtime::spawn_blocking(move || std::fs::read(path))
        .await
        .map_err(|err| AppError::internal(err.to_string()))??;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

// ---------------------------------------------------------------- pages

#[tauri::command]
pub async fn list_pages(state: Ctx<'_>, notebook_id: String) -> AppResult<Vec<PageSummary>> {
    pages::list(&*state.db()?, &notebook_id)
}

#[tauri::command]
pub async fn get_page(state: Ctx<'_>, id: String) -> AppResult<Page> {
    pages::get(&*state.db()?, &id)
}

#[tauri::command]
pub async fn create_page(
    state: Ctx<'_>,
    notebook_id: String,
    parent_id: Option<String>,
    title: Option<String>,
) -> AppResult<Page> {
    let conn = state.db()?;
    let now = now_ms();
    let page = pages::create(
        &conn,
        &notebook_id,
        parent_id.as_deref(),
        title.as_deref(),
        now,
    )?;
    notebooks::touch(&conn, &notebook_id, now)?;
    Ok(page)
}

#[tauri::command]
pub async fn update_page(state: Ctx<'_>, id: String, patch: PagePatch) -> AppResult<PageSummary> {
    let conn = state.db()?;
    let now = now_ms();
    let page = pages::update(&conn, &id, patch, now)?;
    notebooks::touch(&conn, &page.notebook_id, now)?;
    Ok(page)
}

#[tauri::command]
pub async fn delete_page(state: Ctx<'_>, id: String) -> AppResult<()> {
    pages::delete(&*state.db()?, &id, now_ms())
}

// ---------------------------------------------------------------- highlights

#[tauri::command]
pub async fn list_highlights(state: Ctx<'_>, source_id: String) -> AppResult<Vec<Highlight>> {
    highlights::list_for_source(&*state.db()?, &source_id)
}

#[tauri::command]
pub async fn list_notebook_highlights(
    state: Ctx<'_>,
    notebook_id: String,
) -> AppResult<Vec<Highlight>> {
    highlights::list_for_notebook(&*state.db()?, &notebook_id)
}

#[tauri::command]
pub async fn create_highlight(state: Ctx<'_>, input: HighlightInput) -> AppResult<Highlight> {
    highlights::create(&*state.db()?, input, now_ms())
}

#[tauri::command]
pub async fn update_highlight(
    state: Ctx<'_>,
    id: String,
    patch: HighlightPatch,
) -> AppResult<Highlight> {
    highlights::update(&*state.db()?, &id, patch, now_ms())
}

#[tauri::command]
pub async fn delete_highlight(state: Ctx<'_>, id: String) -> AppResult<()> {
    highlights::delete(&*state.db()?, &id, now_ms())
}

// ---------------------------------------------------------------- flashcards

#[tauri::command]
pub async fn list_flashcards(state: Ctx<'_>, notebook_id: String) -> AppResult<Vec<Flashcard>> {
    flashcards::list(&*state.db()?, &notebook_id)
}

#[tauri::command]
pub async fn create_flashcard(state: Ctx<'_>, input: FlashcardInput) -> AppResult<Flashcard> {
    flashcards::create(&*state.db()?, input, now_ms())
}

#[tauri::command]
pub async fn update_flashcard(
    state: Ctx<'_>,
    id: String,
    patch: FlashcardPatch,
) -> AppResult<Flashcard> {
    flashcards::update(&*state.db()?, &id, patch, now_ms())
}

#[tauri::command]
pub async fn delete_flashcard(state: Ctx<'_>, id: String) -> AppResult<()> {
    flashcards::delete(&*state.db()?, &id, now_ms())
}

/// Cards due for review now, across all notebooks unless one is given.
#[tauri::command]
pub async fn get_review_queue(
    state: Ctx<'_>,
    notebook_id: Option<String>,
    limit: Option<u32>,
) -> AppResult<Vec<ReviewItem>> {
    let limit = limit.unwrap_or(100).clamp(1, 500);
    flashcards::review_queue(&*state.db()?, notebook_id.as_deref(), now_ms(), limit)
}

#[tauri::command]
pub async fn review_flashcard(state: Ctx<'_>, id: String, rating: Rating) -> AppResult<Flashcard> {
    flashcards::review(&mut *state.db()?, &id, rating, now_ms())
}

// ---------------------------------------------------------------- goals & stats

#[tauri::command]
pub async fn set_goal(state: Ctx<'_>, source_id: String, target: GoalTarget) -> AppResult<()> {
    goals::set(&*state.db()?, &source_id, target, now_ms())
}

#[tauri::command]
pub async fn clear_goal(state: Ctx<'_>, source_id: String) -> AppResult<()> {
    goals::clear(&*state.db()?, &source_id)
}

/// `utc_offset_minutes` is the device's offset from UTC, which defines "today".
#[tauri::command]
pub async fn list_goal_statuses(
    state: Ctx<'_>,
    notebook_id: Option<String>,
    utc_offset_minutes: i32,
) -> AppResult<Vec<GoalStatus>> {
    goals::statuses(
        &*state.db()?,
        notebook_id.as_deref(),
        now_ms(),
        utc_offset_minutes,
    )
}

#[tauri::command]
pub async fn log_reading_session(state: Ctx<'_>, session: SessionInput) -> AppResult<()> {
    stats::log_session(&*state.db()?, session, now_ms())
}

#[tauri::command]
pub async fn get_study_overview(
    state: Ctx<'_>,
    utc_offset_minutes: i32,
) -> AppResult<StudyOverview> {
    stats::overview(
        &*state.db()?,
        &state.library_dir,
        now_ms(),
        utc_offset_minutes,
    )
}

// ---------------------------------------------------------------- menu bar

/// Enables the menu commands that apply to the current screen and retitles the toggles.
/// Synchronous so it runs on the main thread, where the menu lives.
#[tauri::command]
pub fn update_menu(menu: State<'_, AppMenu>, update: MenuUpdate) -> AppResult<()> {
    crate::menu::update(&menu, &update)
}
