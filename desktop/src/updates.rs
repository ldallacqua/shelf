//! Updates (ADR 005, section 9). The app looks for one soon after it starts and every hour after,
//! since closed to the tray it may run for days, downloads what it finds, and keeps it until the
//! owner says when, from Shelf's page: nothing is ever installed without that. Installing ends the
//! app, and the installer opens the new version.

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::saves::Saves;
use crate::tracker::Tracker;

/// Said to Shelf's page when what `UpdatesView` says changes, so its button shows at once rather
/// than at its next look (`updates.ts`). The page needs no permission to hear it.
const CHANGED: &str = "window.dispatchEvent(new Event('shelf:updates'))";
/// Said to it when an update asked for from the tray could not go in, which the page explains.
const FAILED: &str = "window.dispatchEvent(new Event('shelf:update-failed'))";
/// How long after the app starts it first looks: Shelf's page comes first.
const FIRST_LOOK: Duration = Duration::from_secs(10);
/// How long after the installer opened it: what was just installed is the newest there is.
const FIRST_LOOK_INSTALLED: Duration = LOOK_EVERY;
/// How often it looks after that.
const LOOK_EVERY: Duration = Duration::from_secs(60 * 60);
/// How soon it looks again when it could not find out: started with Windows, the app may be up
/// before the network is.
const LOOK_AGAIN: Duration = Duration::from_secs(5 * 60);
/// How long GitHub has to say whether there is one.
const CHECK_AT_MOST: Duration = Duration::from_secs(30);
/// How long the update may take to arrive: nobody waits on it.
const DOWNLOAD_AT_MOST: Duration = Duration::from_secs(15 * 60);

/// An update, downloaded and checked against its signature as it arrived.
struct Ready {
    update: Update,
    bytes: Vec<u8>,
}

/// What a look under way is doing.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
enum Work {
    #[default]
    None,
    Looking,
    Downloading {
        version: String,
        percent: Option<u8>,
    },
}

/// What is waiting to be installed, if anything, and where looking for it stands.
#[derive(Default)]
pub struct Updates {
    kept: Mutex<Option<Ready>>,
    work: Mutex<Work>,
    /// When a look last found out, in milliseconds.
    checked_at: Mutex<Option<u64>>,
    /// One look at a time, the hourly one and the owner's.
    looking: tokio::sync::Mutex<()>,
    /// The tray was asked to install, and waits for a game's saves.
    from_tray: AtomicBool,
}

/// What the page is told of it.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct ReadyView {
    pub version: String,
}

/// Updates as Settings says them: this version, when a newer one was last looked for, and the state.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdatesView {
    pub version: String,
    pub checked_at: Option<u64>,
    #[serde(flatten)]
    pub state: StateView,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(tag = "state", rename_all = "lowercase")]
pub enum StateView {
    Rest,
    Looking,
    Downloading { newer: String, percent: Option<u8> },
    Ready { newer: String },
}

impl Updates {
    pub fn view(&self, version: &str) -> UpdatesView {
        let state = match self.work.lock().unwrap().clone() {
            Work::Downloading { version, percent } => StateView::Downloading {
                newer: version,
                percent,
            },
            // What waits can still be installed while the app looks for a newer one.
            work => match (self.ready(), work) {
                (Some(ready), _) => StateView::Ready {
                    newer: ready.version,
                },
                (None, Work::Looking) => StateView::Looking,
                (None, _) => StateView::Rest,
            },
        };
        UpdatesView {
            version: version.into(),
            checked_at: *self.checked_at.lock().unwrap(),
            state,
        }
    }

    pub fn ready(&self) -> Option<ReadyView> {
        #[cfg(debug_assertions)]
        if let Some(version) = stand_in() {
            return Some(ReadyView { version });
        }
        self.kept.lock().unwrap().as_ref().map(|ready| ReadyView {
            version: ready.update.version.clone(),
        })
    }

    /// Installs what is waiting. On Windows the app ends here; returning means it could not.
    pub fn install(&self) -> Result<(), String> {
        #[cfg(debug_assertions)]
        if stand_in().is_some() {
            return Err("the stand-in installs nothing".into());
        }
        let ready = self.kept.lock().unwrap();
        let Some(ready) = ready.as_ref() else {
            return Err("no update is waiting".into());
        };
        ready
            .update
            .install(&ready.bytes)
            .map_err(|error| error.to_string())
    }
}

/// A development build has no releases to compare itself with: `SHELF_UPDATE_STAND_IN` names a
/// version that waits, for a person to see the page offer it. Installing it fails, as one can.
#[cfg(debug_assertions)]
fn stand_in() -> Option<String> {
    std::env::var("SHELF_UPDATE_STAND_IN")
        .ok()
        .filter(|version| !version.is_empty())
}

/// Starts looking, in a release build: a development build has no releases to compare itself with.
pub fn watch(app: &AppHandle) {
    #[cfg(debug_assertions)]
    if let Some(version) = stand_in() {
        crate::tray::update_ready(app, &version);
    }
    if cfg!(debug_assertions) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let installed = std::env::args().any(|arg| arg == crate::autostart::INSTALLED);
        tokio::time::sleep(if installed { FIRST_LOOK_INSTALLED } else { FIRST_LOOK }).await;
        loop {
            let wait = if look(&app).await { LOOK_EVERY } else { LOOK_AGAIN };
            tokio::time::sleep(wait).await;
        }
    });
}

/// Looks now, for the owner who asked in Settings, after a look already under way. Whether it could
/// find out.
pub async fn look_now(app: &AppHandle) -> bool {
    look(app).await
}

/// Waits until no game's saves are being written.
pub fn once_saves_are_kept(app: &AppHandle) {
    while app.state::<Saves>().any_busy() {
        std::thread::sleep(Duration::from_millis(500));
    }
}

/// Installs what waits, asked from the tray: once no game's saves are being written, which the
/// installer would cut short. Meanwhile its line there says so, and pressed again calls it off.
/// Shelf opens when it could not, and its page says why.
pub fn install_from_tray(app: &AppHandle) {
    let asked = &app.state::<Updates>().from_tray;
    if asked.swap(true, Ordering::SeqCst) {
        asked.store(false, Ordering::SeqCst);
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let updates = app.state::<Updates>();
        if app.state::<Saves>().any_busy() {
            crate::tray::update_waits(&app);
        }
        while app.state::<Saves>().any_busy() && updates.from_tray.load(Ordering::SeqCst) {
            std::thread::sleep(Duration::from_millis(500));
        }
        // Called off meanwhile, there is nothing left to do but to offer it again.
        if updates.from_tray.swap(false, Ordering::SeqCst)
            && let Err(error) = updates.install()
        {
            eprintln!("could not install the update: {error}");
            crate::show_shelf(&app);
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.eval(FAILED);
            }
        }
        offer_in_tray(&app);
    });
}

/// The tray's line, unless it is saying that the update waits for a game's saves.
fn offer_in_tray(app: &AppHandle) {
    let updates = app.state::<Updates>();
    if let Some(ready) = updates
        .ready()
        .filter(|_| !updates.from_tray.load(Ordering::SeqCst))
    {
        crate::tray::update_ready(app, &ready.version);
    }
}

fn working(app: &AppHandle, work: Work) {
    let updates = app.state::<Updates>();
    let mut now = updates.work.lock().unwrap();
    if *now == work {
        return;
    }
    *now = work;
    drop(now);
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.eval(CHANGED);
    }
}

/// One look, one at a time, with what it is doing told as it goes.
async fn look(app: &AppHandle) -> bool {
    let updates = app.state::<Updates>();
    let _one = updates.looking.lock().await;
    working(app, Work::Looking);
    // A development build has nothing to look for, and no test talks to GitHub.
    let found = if cfg!(debug_assertions) {
        tokio::time::sleep(Duration::from_secs(1)).await;
        true
    } else {
        find(app).await
    };
    if found {
        *updates.checked_at.lock().unwrap() = Some(crate::commands::now());
    }
    offer_in_tray(app);
    working(app, Work::None);
    found
}

/// A newer version is downloaded and kept, in place of an older one kept before, so the owner's one
/// restart always leads to the newest. Whether it could find out.
async fn find(app: &AppHandle) -> bool {
    let updates = app.state::<Updates>();
    let ending = app.clone();
    let Ok(updater) = app
        .updater_builder()
        .timeout(DOWNLOAD_AT_MOST)
        // The installer ends the app without its usual way out: the hours counted are kept first.
        .on_before_exit(move || {
            if let Err(error) = ending.state::<Tracker>().flush() {
                eprintln!("could not keep the hours counted: {error}");
            }
        })
        .build()
    else {
        return false;
    };
    let update = match tokio::time::timeout(CHECK_AT_MOST, updater.check()).await {
        Ok(Ok(Some(update))) => update,
        Ok(Ok(None)) => return true,
        Err(_) => return false,
        Ok(Err(error)) => {
            eprintln!("could not look for an update: {error}");
            return false;
        }
    };
    if updates.ready().is_some_and(|kept| kept.version == update.version) {
        return true;
    }
    let version = update.version.clone();
    let telling = |percent| {
        working(
            app,
            Work::Downloading {
                version: version.clone(),
                percent,
            },
        );
    };
    telling(None);
    let mut arrived = 0;
    let arriving = |chunk: usize, total: Option<u64>| {
        arrived += chunk as u64;
        telling(share(arrived, total));
    };
    match update.download(arriving, || {}).await {
        Ok(bytes) => {
            *updates.kept.lock().unwrap() = Some(Ready { update, bytes });
            true
        }
        Err(error) => {
            eprintln!("could not download the update: {error}");
            false
        }
    }
}

/// How much has arrived, in whole percent, where GitHub said how much there is.
fn share(arrived: u64, total: Option<u64>) -> Option<u8> {
    let total = total.filter(|total| *total > 0)?;
    Some((arrived.min(total) * 100 / total) as u8)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_has_arrived_is_whole_percents() {
        assert_eq!(share(0, Some(300)), Some(0));
        assert_eq!(share(299, Some(300)), Some(99));
        assert_eq!(share(400, Some(300)), Some(100));
        assert_eq!(share(10, None), None);
        assert_eq!(share(10, Some(0)), None);
    }

    #[test]
    fn settings_is_told_where_looking_stands() {
        let updates = Updates::default();
        let json = |updates: &Updates| serde_json::to_value(updates.view("0.19.1")).unwrap();
        assert_eq!(
            json(&updates),
            serde_json::json!({ "version": "0.19.1", "checkedAt": null, "state": "rest" })
        );
        *updates.checked_at.lock().unwrap() = Some(5);
        *updates.work.lock().unwrap() = Work::Downloading {
            version: "0.20.0".into(),
            percent: Some(40),
        };
        assert_eq!(
            json(&updates),
            serde_json::json!({
                "version": "0.19.1", "checkedAt": 5,
                "state": "downloading", "newer": "0.20.0", "percent": 40
            })
        );
    }

    #[test]
    fn looking_is_said_while_nothing_waits() {
        let updates = Updates::default();
        *updates.work.lock().unwrap() = Work::Looking;
        assert_eq!(updates.view("0.19.1").state, StateView::Looking);
    }

    #[test]
    fn nothing_waits_until_one_is_downloaded() {
        let updates = Updates::default();
        assert_eq!(updates.ready(), None);
        assert!(updates.install().is_err());
    }

    #[test]
    fn the_page_is_told_the_version() {
        let view = ReadyView {
            version: "0.16.0".into(),
        };
        assert_eq!(
            serde_json::to_value(view).unwrap(),
            serde_json::json!({ "version": "0.16.0" })
        );
    }
}
