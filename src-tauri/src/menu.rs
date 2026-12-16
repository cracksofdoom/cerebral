//! The macOS menu bar. It lists every app command with its standard shortcut (HIG, The
//! menu bar). Choosing one emits [`MENU_EVENT`] with the command's id, and the webview
//! runs it (src/lib/app-commands.ts). The webview reports back which commands apply to
//! the current screen through [`update`]: items that don't apply are disabled, never
//! hidden, and toggles are retitled to say what they will do ("Hide Sidebar").
//!
//! Windows and Linux get no menu bar; the same commands have Ctrl shortcuts in the webview.

use serde::Deserialize;
use specta::Type;

#[cfg(target_os = "macos")]
use crate::error::{AppError, AppResult};

/// The event a chosen menu command is emitted as. Its payload is the command id.
#[cfg(target_os = "macos")]
pub const MENU_EVENT: &str = "menu-command";

#[cfg(target_os = "macos")]
const WEBSITE: &str = "https://cracksofdoom.github.io/cerebral/";

/// What the webview tells the menu bar after each change of screen or state.
#[derive(Debug, Clone, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct MenuUpdate {
    /// Ids of the commands the current screen can perform.
    pub enabled: Vec<String>,
    pub sidebar_visible: bool,
    pub notes_visible: bool,
    pub focus_mode: bool,
}

/// One app command in the menu bar. The id matches the webview's command id.
#[cfg(target_os = "macos")]
struct Command {
    id: &'static str,
    title: &'static str,
    accelerator: &'static str,
}

#[cfg(target_os = "macos")]
const fn command(id: &'static str, title: &'static str, accelerator: &'static str) -> Command {
    Command {
        id,
        title,
        accelerator,
    }
}

#[cfg(target_os = "macos")]
const FILE: &[Command] = &[
    command("new-notebook", "New Notebook", "Cmd+N"),
    command("new-note", "New Note", "Shift+Cmd+N"),
    command("import-files", "Import Files…", "Cmd+O"),
    command("add-link", "Add Link…", "Shift+Cmd+L"),
];

#[cfg(target_os = "macos")]
const VIEW: &[Command] = &[
    command("toggle-sidebar", "Hide Sidebar", "Ctrl+Cmd+S"),
    command("toggle-notes", "Show Highlights and Notes", "Alt+Cmd+I"),
    command("toggle-focus", "Enter Focus Mode", "Shift+Cmd+F"),
];

#[cfg(target_os = "macos")]
const TEXT_SIZE: &[Command] = &[
    command("text-bigger", "Make Text Bigger", "Cmd+="),
    command("text-smaller", "Make Text Smaller", "Cmd+-"),
    command("text-reset", "Actual Size", "Cmd+0"),
];

#[cfg(target_os = "macos")]
const GO: &[Command] = &[
    command("go-today", "Today", "Cmd+1"),
    command("go-review", "Review", "Cmd+2"),
];

/// Every command id the menu bar can send.
#[cfg(target_os = "macos")]
fn is_command(id: &str) -> bool {
    [FILE, VIEW, TEXT_SIZE, GO]
        .iter()
        .flat_map(|group| group.iter())
        .any(|command| command.id == id)
}

/// Handles to the app's own menu items, so their titles and state can change.
#[derive(Default)]
pub struct AppMenu {
    #[cfg(target_os = "macos")]
    items: std::collections::HashMap<&'static str, tauri::menu::MenuItem<tauri::Wry>>,
}

#[cfg(target_os = "macos")]
impl AppMenu {
    /// Builds the menu bar, sets it as the app's menu and routes its events.
    pub fn install(app: &tauri::AppHandle) -> tauri::Result<Self> {
        use tauri::Emitter;
        use tauri::menu::{
            AboutMetadata, HELP_SUBMENU_ID, Menu, MenuItem, MenuItemBuilder, SubmenuBuilder,
            WINDOW_SUBMENU_ID,
        };
        use tauri_plugin_opener::OpenerExt;

        let mut items = std::collections::HashMap::new();
        let mut build = |group: &[Command]| -> tauri::Result<Vec<MenuItem<tauri::Wry>>> {
            group
                .iter()
                .map(|command| {
                    let item = MenuItemBuilder::with_id(command.id, command.title)
                        .accelerator(command.accelerator)
                        // Until the webview says a command applies.
                        .enabled(false)
                        .build(app)?;
                    items.insert(command.id, item.clone());
                    Ok(item)
                })
                .collect()
        };
        let file = build(FILE)?;
        let view = build(VIEW)?;
        let text_size = build(TEXT_SIZE)?;
        let go = build(GO)?;

        let info = app.package_info();
        let about = AboutMetadata {
            name: Some(info.name.clone()),
            version: Some(info.version.to_string()),
            copyright: app.config().bundle.copyright.clone(),
            ..Default::default()
        };

        let app_menu = SubmenuBuilder::new(app, &info.name)
            .about(Some(about))
            .separator()
            .services()
            .separator()
            .hide()
            .hide_others()
            .show_all()
            .separator()
            .quit()
            .build()?;

        let mut file_menu = SubmenuBuilder::new(app, "File");
        for item in &file {
            file_menu = file_menu.item(item);
        }
        let file_menu = file_menu.separator().close_window().build()?;

        let edit_menu = SubmenuBuilder::new(app, "Edit")
            .undo()
            .redo()
            .separator()
            .cut()
            .copy()
            .paste()
            .select_all()
            .build()?;

        let mut view_menu = SubmenuBuilder::new(app, "View");
        for item in &view {
            view_menu = view_menu.item(item);
        }
        view_menu = view_menu.separator();
        for item in &text_size {
            view_menu = view_menu.item(item);
        }
        let view_menu = view_menu.separator().fullscreen().build()?;

        let mut go_menu = SubmenuBuilder::new(app, "Go");
        for item in &go {
            go_menu = go_menu.item(item);
        }
        let go_menu = go_menu.build()?;

        let window_menu = SubmenuBuilder::with_id(app, WINDOW_SUBMENU_ID, "Window")
            .minimize()
            .maximize()
            .separator()
            .bring_all_to_front()
            .build()?;

        let help_menu = SubmenuBuilder::with_id(app, HELP_SUBMENU_ID, "Help")
            .item(&MenuItemBuilder::with_id("help-website", "Cerebral Website").build(app)?)
            .build()?;

        let menu = Menu::with_items(
            app,
            &[
                &app_menu,
                &file_menu,
                &edit_menu,
                &view_menu,
                &go_menu,
                &window_menu,
                &help_menu,
            ],
        )?;
        app.set_menu(menu)?;

        app.on_menu_event(|app, event| {
            let id = event.id().as_ref();
            if is_command(id) {
                if let Err(err) = app.emit(MENU_EVENT, id) {
                    log::warn!("could not send menu command {id}: {err}");
                }
            } else if id == "help-website"
                && let Err(err) = app.opener().open_url(WEBSITE, None::<&str>)
            {
                log::warn!("could not open the website: {err}");
            }
        });

        Ok(Self { items })
    }

    fn apply(&self, update: &MenuUpdate) -> AppResult<()> {
        let fail = |err: tauri::Error| AppError::internal(format!("menu update failed: {err}"));
        for (id, item) in &self.items {
            item.set_enabled(update.enabled.iter().any(|enabled| enabled == id))
                .map_err(fail)?;
        }
        let titles = [
            (
                "toggle-sidebar",
                if update.sidebar_visible {
                    "Hide Sidebar"
                } else {
                    "Show Sidebar"
                },
            ),
            (
                "toggle-notes",
                if update.notes_visible {
                    "Hide Highlights and Notes"
                } else {
                    "Show Highlights and Notes"
                },
            ),
            (
                "toggle-focus",
                if update.focus_mode {
                    "Exit Focus Mode"
                } else {
                    "Enter Focus Mode"
                },
            ),
        ];
        for (id, title) in titles {
            if let Some(item) = self.items.get(id) {
                item.set_text(title).map_err(fail)?;
            }
        }
        Ok(())
    }
}

/// Applies the webview's view of which commands apply. Does nothing without a menu bar.
pub fn update(menu: &AppMenu, update: &MenuUpdate) -> crate::error::AppResult<()> {
    #[cfg(target_os = "macos")]
    return menu.apply(update);
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (menu, update);
        Ok(())
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    #[test]
    fn command_ids_are_unique_and_known() {
        let ids: Vec<&str> = [FILE, VIEW, TEXT_SIZE, GO]
            .iter()
            .flat_map(|group| group.iter().map(|command| command.id))
            .collect();
        let mut unique = ids.clone();
        unique.sort_unstable();
        unique.dedup();
        assert_eq!(ids.len(), unique.len());
        assert!(is_command("toggle-sidebar"));
        assert!(!is_command("help-website"));
    }
}
