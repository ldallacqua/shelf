//! The tray, where the app goes on counting with its window closed (ADR 005, section 12).

use std::sync::Mutex;

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Result};

use crate::autostart;

/// The menu's words, in the language Windows is in. The site's are the page's, and no page is open.
struct Words {
    open: &'static str,
    /// Before the version that waits.
    update_to: &'static str,
    /// While it waits for a game's saves: pressed, it is called off.
    update_waits: &'static str,
    start_with_windows: &'static str,
    quit: &'static str,
}

const ENGLISH: Words = Words {
    open: "Open Save State",
    update_to: "Update to",
    update_waits: "Updating after the backup. Cancel",
    start_with_windows: "Start with Windows",
    quit: "Quit, and stop counting hours",
};

const PORTUGUESE: Words = Words {
    open: "Abrir o Save State",
    update_to: "Atualizar para a",
    update_waits: "Atualiza depois do backup. Cancelar",
    start_with_windows: "Iniciar com o Windows",
    quit: "Sair e parar de contar horas",
};

fn words() -> &'static Words {
    if crate::language::portuguese() {
        &PORTUGUESE
    } else {
        &ENGLISH
    }
}

const OPEN: &str = "open";
const START_WITH_WINDOWS: &str = "start-with-windows";
const QUIT: &str = "quit";
const UPDATE: &str = "update";

/// Quit: the app ends, and with it the counting of hours.
pub fn quit(app: &AppHandle) {
    app.exit(0);
}

/// The tray's Start with Windows check, kept so Settings can change it too.
struct StartingCheck(CheckMenuItem<tauri::Wry>);

/// Settings changed starting with Windows: the tray's check says what is now so.
pub fn starting_changed(app: &AppHandle) {
    if let Some(check) = app.try_state::<StartingCheck>() {
        let _ = check.0.set_checked(autostart::enabled());
    }
}

/// The tray's menu, and its line for an update once one waits.
struct TrayMenu {
    menu: Menu<tauri::Wry>,
    update: Mutex<Option<MenuItem<tauri::Wry>>>,
}

/// A newer version waits: a line under Open installs it, which needs no page. It is the way out
/// when Shelf's page can't open.
pub fn update_ready(app: &AppHandle, version: &str) {
    update_line(app, format!("{} {version}", words().update_to));
}

/// It was asked for, and waits for a game's saves to be written.
pub fn update_waits(app: &AppHandle) {
    update_line(app, words().update_waits.into());
}

fn update_line(app: &AppHandle, text: String) {
    let Some(tray) = app.try_state::<TrayMenu>() else {
        return;
    };
    let mut line = tray.update.lock().unwrap();
    let shown = match line.as_ref() {
        Some(line) => line.set_text(text),
        None => MenuItem::with_id(app, UPDATE, text, true, None::<&str>).and_then(|added| {
            tray.menu.insert(&added, 1)?;
            *line = Some(added);
            Ok(())
        }),
    };
    if let Err(error) = shown {
        eprintln!("could not offer the update in the tray: {error}");
    }
}

pub fn add(app: &AppHandle) -> Result<()> {
    let words = words();
    // The version too, for when no page can open to say it (Settings, and the account's menu).
    let tooltip = format!("Save State {}", app.package_info().version);
    let open = MenuItem::with_id(app, OPEN, words.open, true, None::<&str>)?;
    let starting = CheckMenuItem::with_id(
        app,
        START_WITH_WINDOWS,
        words.start_with_windows,
        autostart::available(),
        autostart::enabled(),
        None::<&str>,
    )?;
    let line = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, QUIT, words.quit, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &starting, &line, &quit])?;

    app.manage(StartingCheck(starting.clone()));
    app.manage(TrayMenu {
        menu: menu.clone(),
        update: Mutex::new(None),
    });
    let toggled = starting.clone();
    let mut tray = TrayIconBuilder::with_id("shelf")
        .tooltip(tooltip)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            OPEN => crate::show_shelf(app),
            UPDATE => crate::updates::install_from_tray(app),
            START_WITH_WINDOWS => {
                let on = toggled.is_checked().unwrap_or(false);
                if let Err(error) = autostart::set(on) {
                    eprintln!("could not change starting with Windows: {error}");
                    let _ = toggled.set_checked(autostart::enabled());
                }
            }
            QUIT => self::quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                crate::show_shelf(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}
