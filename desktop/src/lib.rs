//! Shelf for Windows (ADR 005): the hosted Shelf in a window of its own, and
//! the few commands its pages may ask of this computer.

mod autostart;
mod commands;
mod device;
mod downloads;
mod extract;
mod ids;
mod language;
mod launch;
mod launchers;
mod navigation;
mod pads;
mod processes;
mod real_debrid;
mod running;
mod saves;
mod shortcut;
mod source_window;
mod sources;
mod steam;
mod tracker;
mod tray;
mod updates;
mod vault;
mod watch;

use std::net::{TcpStream, ToSocketAddrs};
use std::path::PathBuf;
use std::time::Duration;

use serde::Serialize;
use tauri::ipc::{CapabilityBuilder, Channel};
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{
    AppHandle, Manager, RunEvent, State, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_window_state::{StateFlags, WindowExt};

use launchers::Launchers;
use navigation::Decision;
use tracker::Tracker;

/// The Shelf a release build opens: the domain's address that serves the site (setup, session G).
const PRODUCTION: &str = "https://savestate.gg";

/// Production's other addresses. `www` redirects to the bare domain, and served the site itself
/// before the owner made the bare domain the main address. `vercel.app` is where production
/// answered before it had a domain, and still does: an app from before the domain opens it. A
/// link or a redirect may lead from one to another. Their pages are Shelf's own, so a release
/// build's window keeps them and gives them the commands.
const OTHER_PRODUCTION: &[&str] = &[
    "https://www.savestate.gg",
    "https://shelf-ldallacqua.vercel.app",
];

/// Run in every page before its own scripts: the window has no Windows bar,
/// so Shelf's header is the bar and draws the window's controls (ADR 005,
/// section 8). An app with Windows' bar never says it, and the site draws none.
const FRAMELESS: &str = "window.__SHELF_WINDOW__ = 'frameless'";

/// How long Shelf has to answer before the app says it cannot be reached.
const REACH_TIMEOUT: Duration = Duration::from_secs(10);

/// How long the splash waits to learn whether there is an update, before it
/// opens Shelf without one (ADR 005, section 9).
const UPDATE_CHECK: Duration = Duration::from_secs(5);

/// How long an update may take to download, at most.
const UPDATE_DOWNLOAD: Duration = Duration::from_secs(120);

/// How long the main window waits for Shelf's page before it is shown anyway.
const SHOW_AT_MOST: Duration = Duration::from_secs(15);

/// What the main window keeps of itself between starts: where it was and how
/// large. Not whether it had Windows' bar, which an app of 0.1.0 kept as yes
/// and would bring back, nor whether it was shown.
fn kept_state() -> StateFlags {
    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED | StateFlags::FULLSCREEN
}

/// The Shelf a development build opens unless `SHELF_URL` names another: the
/// local server, as `pnpm dev` and `pnpm serve:test` serve it.
#[cfg(debug_assertions)]
const LOCAL: &str = "http://localhost:3300";

/// The Shelf this build opens: production in a release build; in a
/// development build the local server, or the address in `SHELF_URL`.
fn shelf_url() -> Url {
    #[cfg(debug_assertions)]
    {
        let address = std::env::var("SHELF_URL").unwrap_or_else(|_| LOCAL.into());
        if let Ok(url) = Url::parse(&address) {
            return url;
        }
    }
    Url::parse(PRODUCTION).expect("the production address is an address")
}

/// Shelf's own addresses, for the Shelf this build opens: that one, and when it is production,
/// production's other addresses. The window keeps their pages and gives them the commands, each
/// origin exactly; a development build's own address has no others.
fn own_addresses(shelf: &Url) -> Vec<Url> {
    let mut own = vec![shelf.clone()];
    let production = Url::parse(PRODUCTION).expect("the production address is an address");
    if shelf.origin() == production.origin() {
        own.extend(
            OTHER_PRODUCTION
                .iter()
                .map(|address| Url::parse(address).expect("another address is an address")),
        );
    }
    own
}

/// In a development build, `SHELF_DATA_DIR` keeps the web view's profile (and
/// so its sign-ins) and the files chosen apart from the installed app's:
/// `pnpm desktop:check` starts each run with empty ones.
fn data_dir() -> Option<PathBuf> {
    #[cfg(debug_assertions)]
    if let Ok(dir) = std::env::var("SHELF_DATA_DIR") {
        return Some(PathBuf::from(dir));
    }
    None
}

/// Where the Real-Debrid sign-in is kept: Windows' Credential Manager, or in a development build run with
/// a profile of its own, a file there, so `pnpm desktop:check` never touches the real one.
fn vault() -> Box<dyn vault::Vault> {
    vault_named("real-debrid")
}

/// The vault named `name`: an entry of Windows' Credential Manager, or a file in a development build's
/// own profile.
pub(crate) fn vault_named(name: &'static str) -> Box<dyn vault::Vault> {
    #[cfg(debug_assertions)]
    if let Some(dir) = data_dir() {
        return Box::new(vault::FileVault(dir.join(format!("{name}.json"))));
    }
    Box::new(vault::CredentialManager(name))
}

/// The Shelf this app opens, for the commands that need it.
struct Shelf(Url);

/// Whether Shelf's server takes a connection within the time it has.
fn reachable(shelf: &Url) -> bool {
    let (Some(host), Some(port)) = (shelf.host_str(), shelf.port_or_known_default()) else {
        return false;
    };
    let Ok(addresses) = (host, port).to_socket_addrs() else {
        return false;
    };
    addresses
        .into_iter()
        .any(|address| TcpStream::connect_timeout(&address, REACH_TIMEOUT).is_ok())
}

/// Opens an address the window does not keep: the default browser, or Steam.
fn hand_off(app: &AppHandle, url: &Url, decision: Decision) {
    match decision {
        Decision::Browser | Decision::Steam => {
            if let Err(error) = app.opener().open_url(url.as_str(), None::<&str>) {
                eprintln!("could not open {url}: {error}");
            }
        }
        Decision::Stay | Decision::Drop => {}
    }
}

#[derive(Serialize)]
struct DesktopInfo {
    version: String,
    /// This computer's id (`device.rs`): what the page names it by on Shelf.
    device: String,
}

/// The app's version, and this computer's id: how a page knows it is inside the app, and which
/// of my computers it is on.
#[tauri::command]
fn desktop_info(app: AppHandle, device: State<'_, device::Device>) -> DesktopInfo {
    DesktopInfo {
        version: app.package_info().version.to_string(),
        device: device.id.clone(),
    }
}

/// What the splash is told as the app starts.
#[derive(Clone, Serialize)]
#[serde(tag = "step", rename_all = "lowercase")]
enum Step {
    Checking,
    /// Bytes of the update so far, and of all of it when GitHub says.
    Downloading {
        done: u64,
        total: Option<u64>,
    },
    Installing,
    Opening,
}

/// Asked by the splash, first thing at every start (ADR 005, section 9): an
/// update, if there is one, is downloaded and installed, and the installer
/// starts the new version; otherwise Shelf opens in the main window, which
/// closes the splash once Shelf is there. `unreachable` when Shelf does not
/// answer, and the splash says so.
#[tauri::command]
async fn start(
    app: AppHandle,
    shelf: State<'_, Shelf>,
    on_step: Channel<Step>,
) -> Result<(), String> {
    // A development build has no releases to compare itself with.
    if cfg!(not(debug_assertions)) {
        update(&app, &on_step).await;
    }
    let _ = on_step.send(Step::Opening);
    let url = shelf.0.clone();
    let page = opens_at(&url, signed_in(&app, &url));
    let answered = tauri::async_runtime::spawn_blocking({
        let url = url.clone();
        move || reachable(&url)
    })
    .await
    .unwrap_or(false);
    if !answered {
        return Err("unreachable".into());
    }
    open_main(&app, url, page).map_err(|error| error.to_string())
}

/// The cookie the site sets beside a sign-in: that someone is signed in here, never who.
const SIGNED_IN: &str = "shelf_signed_in";

/// Whether someone is signed in, from the web view the windows share; `None` when it can't say.
/// Only from an async command: asked on the thread that serves the web view, it never answers.
fn signed_in(app: &AppHandle, shelf: &Url) -> Option<bool> {
    let splash = app.get_webview_window("splash")?;
    let cookies = splash.cookies_for_url(shelf.clone()).ok()?;
    Some(cookies.iter().any(|cookie| cookie.name() == SIGNED_IN && cookie.value() == "1"))
}

/// The page the main window opens on: the welcome for someone not signed in, and the site's own
/// first page for everyone else, or when there is no telling.
fn opens_at(shelf: &Url, signed_in: Option<bool>) -> Url {
    match signed_in {
        Some(false) => shelf.join("/welcome").unwrap_or_else(|_| shelf.clone()),
        _ => shelf.clone(),
    }
}

/// Looks for a newer version on GitHub, and installs it: on Windows the
/// installer then ends this app and starts the new one, so returning means
/// there was none, or it could not be had, and Shelf opens as it is.
async fn update(app: &AppHandle, steps: &Channel<Step>) {
    use tauri_plugin_updater::UpdaterExt;

    let _ = steps.send(Step::Checking);
    let Ok(updater) = app.updater_builder().timeout(UPDATE_DOWNLOAD).build() else {
        return;
    };
    let update = match tokio::time::timeout(UPDATE_CHECK, updater.check()).await {
        Ok(Ok(Some(update))) => update,
        Ok(Ok(None)) => return,
        Ok(Err(error)) => {
            eprintln!("could not look for an update: {error}");
            return;
        }
        Err(_) => {
            eprintln!("GitHub did not say in time whether there is an update");
            return;
        }
    };
    let mut done = 0u64;
    let installed = update
        .download_and_install(
            |chunk, total| {
                done += chunk as u64;
                let _ = steps.send(Step::Downloading { done, total });
            },
            || {
                let _ = steps.send(Step::Installing);
            },
        )
        .await;
    if let Err(error) = installed {
        eprintln!("could not install the update: {error}");
    }
}

/// The splash, which asks `start`, which opens Shelf when it is time.
fn open_splash(app: &AppHandle, shelf: Url) -> tauri::Result<()> {
    let own = own_addresses(&shelf);
    let mut splash = WebviewWindowBuilder::new(app, "splash", WebviewUrl::App("index.html".into()))
        .title("Save State")
        .inner_size(320.0, 360.0)
        .resizable(false)
        .maximizable(false)
        .decorations(false)
        .center()
        .on_navigation(move |url| navigation::decide(url, &own) == Decision::Stay);
    if let Some(dir) = data_dir() {
        splash = splash.data_directory(dir);
    }
    splash.build()?;
    Ok(())
}

/// Brings Shelf forward, or opens it again after its window was closed to the tray. On a thread of
/// its own: Windows' web view can't be made while the thread that serves it waits for the result.
pub(crate) fn show_shelf(app: &AppHandle) {
    let window = app
        .get_webview_window("main")
        .or_else(|| app.get_webview_window("splash"));
    if let Some(window) = window {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let shelf = app.state::<Shelf>().0.clone();
        if let Err(error) = open_splash(&app, shelf) {
            eprintln!("could not open Save State: {error}");
        }
    });
}

/// The main window, on `page` of Shelf, unseen until it is there.
fn open_main(app: &AppHandle, shelf: Url, page: Url) -> tauri::Result<()> {
    if let Some(main) = app.get_webview_window("main") {
        reveal(&main);
        return Ok(());
    }
    let navigating = app.clone();
    let opening = app.clone();
    let rules = own_addresses(&shelf);
    let mut window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(page))
        .title("Save State")
        .inner_size(1280.0, 800.0)
        .min_inner_size(960.0, 600.0)
        .center()
        .decorations(false)
        .visible(false)
        .initialization_script(FRAMELESS)
        .on_navigation(move |url| {
            let decision = navigation::decide(url, &rules);
            let stays = decision == Decision::Stay;
            hand_off(&navigating, url, decision);
            stays
        })
        .on_new_window(move |url, _| {
            hand_off(&opening, &url, navigation::decide_new_window(&url));
            NewWindowResponse::Deny
        })
        .on_page_load(|window, payload| {
            if payload.event() == PageLoadEvent::Finished {
                reveal(&window);
            }
        });
    if let Some(dir) = data_dir() {
        window = window.data_directory(dir);
    }
    let main = window.build()?;
    // A Shelf slow to finish its page is shown anyway, rather than leave the splash up.
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(SHOW_AT_MOST).await;
        reveal(&main);
    });
    Ok(())
}

/// The main window comes forward where it was last left, and the splash goes.
fn reveal(main: &WebviewWindow) {
    if main.is_visible().unwrap_or(false) {
        return;
    }
    // Restored only now: restoring a maximized window would show it before its page. Not in a
    // development build with a profile of its own, which keeps no window state (`run`).
    if data_dir().is_none() {
        let _ = main.restore_state(kept_state());
    }
    let _ = main.show();
    let _ = main.set_focus();
    if let Some(splash) = main.app_handle().get_webview_window("splash") {
        let _ = splash.close();
    }
}

pub fn run() {
    let builder = tauri::Builder::default();
    // A second start brings the first window forward. Not in a development
    // build, which would otherwise close itself and bring forward the
    // installed app, when it is open.
    #[cfg(not(debug_assertions))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _| {
        if !args.iter().any(|arg| arg == autostart::BACKGROUND) {
            show_shelf(app);
        }
    }));
    // Where the window was is the installed app's to keep: a development build with a profile
    // of its own (`pnpm desktop:check`) neither reads it nor writes over it.
    let builder = if data_dir().is_none() {
        builder.plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(kept_state())
                .with_denylist(&["splash", source_window::LABEL])
                .skip_initial_state("main")
                .build(),
        )
    } else {
        builder
    };
    builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        // Not its script for links, which would take every link to a new tab before the window's
        // own rules heard of it (`on_new_window`), and ask for a permission no page here has.
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            desktop_info,
            start,
            commands::launcher,
            commands::choose_launcher,
            commands::forget_launcher,
            commands::show_launcher,
            commands::play,
            commands::steam_installed,
            commands::playable,
            commands::game_state,
            commands::stop_game,
            commands::force_stop_game,
            commands::play_sessions,
            commands::play_sessions_kept,
            commands::start_with_windows,
            commands::set_start_with_windows,
            commands::download_sources,
            commands::add_source,
            commands::add_source_file,
            commands::read_source_again,
            commands::read_all_sources,
            commands::reading_all_sources,
            commands::deliver_source,
            commands::remove_source,
            commands::search_sources,
            commands::start_download,
            commands::downloads_now,
            commands::pause_download,
            commands::resume_download,
            commands::remove_download,
            commands::show_download,
            commands::extract_download,
            commands::cancel_extraction,
            commands::real_debrid_account,
            commands::real_debrid_sign_in,
            commands::real_debrid_cancel_sign_in,
            commands::real_debrid_sign_out,
            commands::saves,
            commands::turn_saves,
            commands::back_up_saves,
            commands::save_progress,
            commands::restore_saves,
            commands::add_save_folder,
            commands::remove_save_location,
            commands::choose_save_game,
            commands::choose_game_folder,
            commands::show_save_snapshot,
            commands::save_caps,
            commands::set_save_caps,
            commands::save_place,
            commands::choose_save_place,
            commands::forget_save_place,
            commands::keep_saves,
            commands::sign_in_save_cloud,
            commands::cancel_save_sign_in,
            commands::use_save_cloud,
            commands::sign_out_save_cloud,
            commands::update_ready,
            commands::install_update,
        ])
        .setup(|app| {
            let shelf = shelf_url();
            // Shelf's own pages, and no other remote page, may ask for commands: each of its
            // origins exactly (`own_addresses`), its paths the only part left open.
            let pages = own_addresses(&shelf).iter().fold(
                CapabilityBuilder::new("shelf").window("main").local(false),
                |pages, own| pages.remote(format!("{}/*", own.origin().ascii_serialization())),
            );
            app.add_capability(
                pages
                    .permission("allow-desktop-info")
                    .permission("allow-launcher")
                    .permission("allow-choose-launcher")
                    .permission("allow-forget-launcher")
                    .permission("allow-show-launcher")
                    .permission("allow-play")
                    .permission("allow-steam-installed")
                    .permission("allow-playable")
                    .permission("allow-game-state")
                    .permission("allow-stop-game")
                    .permission("allow-force-stop-game")
                    .permission("allow-play-sessions")
                    .permission("allow-play-sessions-kept")
                    .permission("allow-start-with-windows")
                    .permission("allow-set-start-with-windows")
                    .permission("allow-download-sources")
                    .permission("allow-add-source")
                    .permission("allow-add-source-file")
                    .permission("allow-read-source-again")
                    .permission("allow-read-all-sources")
                    .permission("allow-reading-all-sources")
                    .permission("allow-remove-source")
                    .permission("allow-search-sources")
                    .permission("allow-start-download")
                    .permission("allow-downloads-now")
                    .permission("allow-pause-download")
                    .permission("allow-resume-download")
                    .permission("allow-remove-download")
                    .permission("allow-show-download")
                    .permission("allow-extract-download")
                    .permission("allow-cancel-extraction")
                    .permission("allow-real-debrid-account")
                    .permission("allow-real-debrid-sign-in")
                    .permission("allow-real-debrid-cancel-sign-in")
                    .permission("allow-real-debrid-sign-out")
                    .permission("allow-saves")
                    .permission("allow-turn-saves")
                    .permission("allow-back-up-saves")
                    .permission("allow-save-progress")
                    .permission("allow-restore-saves")
                    .permission("allow-add-save-folder")
                    .permission("allow-remove-save-location")
                    .permission("allow-choose-save-game")
                    .permission("allow-choose-game-folder")
                    .permission("allow-show-save-snapshot")
                    .permission("allow-save-caps")
                    .permission("allow-set-save-caps")
                    .permission("allow-save-place")
                    .permission("allow-choose-save-place")
                    .permission("allow-forget-save-place")
                    .permission("allow-keep-saves")
                    .permission("allow-sign-in-save-cloud")
                    .permission("allow-cancel-save-sign-in")
                    .permission("allow-use-save-cloud")
                    .permission("allow-sign-out-save-cloud")
                    .permission("allow-update-ready")
                    .permission("allow-install-update")
                    // The window's own controls, in Shelf's header: this window only.
                    .permission("core:window:allow-minimize")
                    .permission("core:window:allow-toggle-maximize")
                    .permission("core:window:allow-close")
                    .permission("core:window:allow-is-maximized")
                    .permission("core:window:allow-start-dragging")
                    .permission("core:window:allow-internal-toggle-maximize"),
            )?;
            // A page in the window that reads a source may hand it over, and ask for nothing else.
            let reader = CapabilityBuilder::new("source-window")
                .window(source_window::LABEL)
                .local(false)
                .remote("https://*/*".to_string())
                .permission("allow-deliver-source");
            app.add_capability(if cfg!(debug_assertions) {
                // As `sources::allowed`, for `pnpm desktop:check`.
                reader.remote("http://127.0.0.1:*/*".to_string())
            } else {
                reader
            })?;
            app.manage(source_window::SourceWindow::default());
            app.manage(Shelf(shelf.clone()));
            let folder = match data_dir() {
                Some(dir) => dir,
                None => app.path().app_data_dir()?,
            };
            app.manage(Launchers::open(&folder));
            app.manage(sources::Sources::open(&folder));
            let downloading = std::sync::Arc::new(downloads::Downloads::open(&folder));
            app.manage(downloading.clone());
            let version = app.package_info().version.to_string();
            let debrid = std::sync::Arc::new(real_debrid::RealDebrid::open(vault(), &version)?);
            app.manage(debrid.clone());
            let reading = app.handle().clone();
            let read_as = version.clone();
            tauri::async_runtime::spawn(async move {
                sources::keep_reading(&reading.state::<sources::Sources>(), &read_as).await;
            });
            let opening = downloading.clone();
            std::thread::Builder::new()
                .name("extracting".into())
                .spawn(move || downloads::run_extractions(opening))?;
            tauri::async_runtime::spawn(downloads::run(downloading, debrid, version.clone()));
            app.manage(running::Games::default());
            app.manage(commands::Following::default());
            let device = device::Device::open(&folder, || uuid::Uuid::new_v4().to_string());
            app.manage(Tracker::open(
                &folder,
                commands::now(),
                Some(device.id.clone()),
            ));
            let mut saves = saves::Saves::open(
                &folder,
                saves::paths::this_computer(Some(folder.clone()), steam::folder()),
                Some(device.id.clone()),
            );
            for service in saves::cloud::Service::ALL {
                saves.add_cloud(std::sync::Arc::new(saves::cloud::Cloud::open(
                    service,
                    vault_named(service.vault_name()),
                    &version,
                )));
            }
            // A restore the app ended in the middle of is undone before anything can ask for the game.
            saves.recover();
            app.manage(saves);
            // What waited for a service or a folder goes once the app is up, off its way.
            let sending = app.handle().clone();
            std::thread::spawn(move || sending.state::<saves::Saves>().send_all_waiting());
            commands::watch_place(app.handle());
            app.manage(device);
            // Closed to the tray it may run for days: an update found meanwhile waits for the owner's word.
            app.manage(updates::Updates::default());
            updates::watch(app.handle());

            autostart::first_start(&folder);
            tray::add(app.handle())?;
            // No script can press the tray's Quit either: `pnpm desktop:check` has the app quit the
            // same way once the file it names appears, to see what the page kept survive it.
            #[cfg(debug_assertions)]
            if let Ok(file) = std::env::var("SHELF_QUIT_ON") {
                let app = app.handle().clone();
                std::thread::spawn(move || {
                    while !std::path::Path::new(&file).exists() {
                        std::thread::sleep(Duration::from_millis(100));
                    }
                    tray::quit(&app);
                });
            }
            watch::start(app.handle().clone());

            // Started by Windows it stays in the tray, counting. Otherwise, the splash first.
            let background = std::env::args().any(|arg| arg == autostart::BACKGROUND);
            if !background {
                open_splash(app.handle(), shelf)?;
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Save State for Windows could not start")
        .run(|app, event| match event {
            // The last window closed: it goes on in the tray. Only Quit gives a code.
            RunEvent::ExitRequested {
                code: None, api, ..
            } => {
                api.prevent_exit();
                // No script can press the tray: `pnpm desktop:check` has it reopen by itself.
                #[cfg(debug_assertions)]
                if let Ok(seconds) = std::env::var("SHELF_REOPEN_AFTER") {
                    let app = app.clone();
                    std::thread::spawn(move || {
                        let seconds = seconds.parse().unwrap_or(1);
                        std::thread::sleep(Duration::from_secs(seconds));
                        show_shelf(&app);
                    });
                }
            }
            RunEvent::Exit => {
                if let Err(error) = app.state::<Tracker>().flush() {
                    eprintln!("could not keep the hours counted: {error}");
                }
            }
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn someone_not_signed_in_starts_at_the_welcome() {
        let shelf = Url::parse(PRODUCTION).unwrap();
        assert_eq!(opens_at(&shelf, Some(false)).as_str(), "https://savestate.gg/welcome");
        assert_eq!(opens_at(&shelf, Some(true)), shelf);
        // No telling: the site itself, which sends whoever is not signed in on to the welcome.
        assert_eq!(opens_at(&shelf, None), shelf);
    }

    #[test]
    fn production_owns_both_domain_addresses_and_its_former_one() {
        let own = own_addresses(&Url::parse(PRODUCTION).unwrap());
        let own: Vec<&str> = own.iter().map(Url::as_str).collect();
        assert_eq!(
            own,
            [
                "https://savestate.gg/",
                "https://www.savestate.gg/",
                "https://shelf-ldallacqua.vercel.app/",
            ]
        );
    }

    #[test]
    fn any_other_shelf_owns_only_itself() {
        for address in [
            "http://localhost:3300",
            "https://shelf-ldallacqua.vercel.app",
            "https://www.savestate.gg",
            "http://savestate.gg",
            "https://savestate.gg.evil.example",
        ] {
            let shelf = Url::parse(address).unwrap();
            let own = own_addresses(&shelf);
            assert_eq!(own, vec![shelf.clone()]);
        }
    }
}
