//! Quitting when asked from outside, which is how an installer takes the app's place (ADR 005,
//! section 10): it sets an event of Windows', and waits for the app to end. The app ends once no
//! game's saves are being written. An installer that ended it at once could cut a backup short.

use tauri::AppHandle;

/// The event's name, as the installer's window knows it (`installer/plugin/src/app.rs`). Kept to
/// this person's session.
pub const EVENT: &str = "Local\\com.ldallacqua.shelf.quit";

/// Waits for it from the app's start. Not in a development build, which no installer replaces.
pub fn listen(app: &AppHandle) {
    if cfg!(debug_assertions) {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        if asked(EVENT) {
            crate::updates::once_saves_are_kept(&app);
            crate::tray::quit(&app);
        }
    });
}

/// Waits until the event `name` is set. False when Windows couldn't make it.
#[cfg(windows)]
fn asked(name: &str) -> bool {
    use std::ptr::null;
    use windows_sys::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
    use windows_sys::Win32::System::Threading::{CreateEventW, INFINITE, WaitForSingleObject};

    let name: Vec<u16> = name.encode_utf16().chain([0]).collect();
    // SAFETY: the name ends in a zero and outlives the call; the handle is closed once, here.
    unsafe {
        // Set once, it stays set: every copy of the app that waits hears it.
        let event = CreateEventW(null(), 1, 0, name.as_ptr());
        if event.is_null() {
            return false;
        }
        let set = WaitForSingleObject(event, INFINITE) == WAIT_OBJECT_0;
        CloseHandle(event);
        set
    }
}

#[cfg(not(windows))]
fn asked(_name: &str) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_installer_asks_by_the_same_name() {
        let installer = include_str!("../installer/plugin/src/app.rs");
        assert!(installer.contains(&format!("\"{}\"", EVENT.replace('\\', "\\\\"))));
    }

    #[cfg(windows)]
    #[test]
    fn it_waits_until_it_is_asked() {
        use std::time::Duration;
        use windows_sys::Win32::System::Threading::{EVENT_MODIFY_STATE, OpenEventW, SetEvent};

        let name = format!("Local\\save-state-test-{}", std::process::id());
        let waiting = std::thread::spawn({
            let name = name.clone();
            move || asked(&name)
        });
        std::thread::sleep(Duration::from_millis(50));
        assert!(!waiting.is_finished());
        let name: Vec<u16> = name.encode_utf16().chain([0]).collect();
        let mut event: windows_sys::Win32::Foundation::HANDLE = std::ptr::null_mut();
        while event.is_null() {
            event = unsafe { OpenEventW(EVENT_MODIFY_STATE, 0, name.as_ptr()) };
        }
        unsafe { SetEvent(event) };
        assert!(waiting.join().unwrap());
        unsafe { windows_sys::Win32::Foundation::CloseHandle(event) };
    }
}
