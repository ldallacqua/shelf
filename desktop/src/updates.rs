//! Updates (ADR 005, section 9). The app looks for one soon after it starts and every hour after,
//! since closed to the tray it may run for days, downloads what it finds, and keeps it until the
//! owner says when, from Shelf's page: nothing is ever installed without that. Installing ends the
//! app, and the installer opens the new version.

use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::tracker::Tracker;

/// How long after the app starts it first looks: Shelf's page comes first.
const FIRST_LOOK: Duration = Duration::from_secs(10);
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

/// What is waiting to be installed, if anything.
#[derive(Default)]
pub struct Updates(Mutex<Option<Ready>>);

/// What the page is told of it.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct ReadyView {
    pub version: String,
}

impl Updates {
    pub fn ready(&self) -> Option<ReadyView> {
        #[cfg(debug_assertions)]
        if let Some(version) = stand_in() {
            return Some(ReadyView { version });
        }
        self.0.lock().unwrap().as_ref().map(|ready| ReadyView {
            version: ready.update.version.clone(),
        })
    }

    /// Installs what is waiting. On Windows the app ends here; returning means it could not.
    pub fn install(&self) -> Result<(), String> {
        #[cfg(debug_assertions)]
        if stand_in().is_some() {
            return Err("the stand-in installs nothing".into());
        }
        let ready = self.0.lock().unwrap();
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
    if cfg!(debug_assertions) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST_LOOK).await;
        loop {
            let wait = if look(&app).await { LOOK_EVERY } else { LOOK_AGAIN };
            tokio::time::sleep(wait).await;
        }
    });
}

/// One look: a newer version is downloaded and kept, in place of an older one kept before, so the
/// owner's one restart always leads to the newest. Whether it could find out.
async fn look(app: &AppHandle) -> bool {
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
    match update.download(|_, _| {}, || {}).await {
        Ok(bytes) => {
            *updates.0.lock().unwrap() = Some(Ready { update, bytes });
            true
        }
        Err(error) => {
            eprintln!("could not download the update: {error}");
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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
