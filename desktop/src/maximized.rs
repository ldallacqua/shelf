//! Keeps the main window where a maximized window belongs.
//!
//! The app opens maximized when it was left so (`reveal`, in `lib.rs`). When the window's place
//! from before it was maximized was against its screen's left edge, Windows then leaves it as far
//! down as that place was, maximized all the same. The window has no Windows bar, and the window
//! library lays its page out from the top of the screen whatever the window's place, so what lies
//! above the window is not drawn: the header was cut under a black band. It stayed so each time the
//! window was maximized again. Seen on Windows 11 with tao 0.37.2; maximizing a window that opened
//! at its normal size was always right.
//!
//! So each time the window changes size or place, it is looked at, and put back when it is off.

/// A rectangle on the desktop, in physical pixels.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Area {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

/// Where a maximized `window` belongs over its screen's `work` area: its hidden frame reaches as
/// far past one side as past the other. `None` when it is there already, or when it is smaller
/// than the work area, which is another program's doing, and not this.
fn belongs(window: Area, work: Area) -> Option<(i32, i32)> {
    let past_wide = (window.right - window.left) - (work.right - work.left);
    let past_high = (window.bottom - window.top) - (work.bottom - work.top);
    if past_wide < 0 || past_high < 0 {
        return None;
    }
    let place = (work.left - past_wide / 2, work.top - past_high / 2);
    (place != (window.left, window.top)).then_some(place)
}

/// Follows `main` for as long as it is open.
#[cfg(windows)]
pub fn keep_in_place(main: &tauri::WebviewWindow) {
    use tauri::WindowEvent;

    let window = main.clone();
    main.on_window_event(move |event| {
        if !matches!(event, WindowEvent::Resized(_) | WindowEvent::Moved(_)) {
            return;
        }
        let window = window.clone();
        // Not here: this runs while Windows is still placing the window, on the thread that owns
        // it. From another thread, the move waits for its turn (`SWP_ASYNCWINDOWPOS`).
        tauri::async_runtime::spawn(async move { put_back(&window) });
    });
}

#[cfg(not(windows))]
pub fn keep_in_place(_main: &tauri::WebviewWindow) {}

#[cfg(windows)]
fn put_back(main: &tauri::WebviewWindow) {
    use windows_sys::Win32::Foundation::{POINT, RECT};
    use windows_sys::Win32::Graphics::Gdi::{
        ClientToScreen, GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromRect,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetClientRect, GetWindowRect, IsZoomed, SWP_ASYNCWINDOWPOS, SWP_FRAMECHANGED,
        SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER, SetWindowPos,
    };

    let Ok(hwnd) = main.hwnd() else { return };
    let hwnd = hwnd.0;
    let area = |rect: &RECT| Area {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
    };
    // SAFETY: every struct is of this frame and plain values, for which zeroes are valid, and
    // `monitor` says its own size. A window closed meanwhile makes the calls answer 0.
    unsafe {
        if IsZoomed(hwnd) == 0 {
            return;
        }
        let mut window: RECT = std::mem::zeroed();
        let mut drawn: RECT = std::mem::zeroed();
        let mut corner = POINT { x: 0, y: 0 };
        if GetWindowRect(hwnd, &mut window) == 0
            || GetClientRect(hwnd, &mut drawn) == 0
            || ClientToScreen(hwnd, &mut corner) == 0
        {
            return;
        }
        // The screen the page is on, which is right even when the window's place is not.
        let page = RECT {
            left: corner.x,
            top: corner.y,
            right: corner.x + drawn.right,
            bottom: corner.y + drawn.bottom,
        };
        let mut monitor: MONITORINFO = std::mem::zeroed();
        monitor.cbSize = size_of::<MONITORINFO>() as u32;
        if GetMonitorInfoW(
            MonitorFromRect(&page, MONITOR_DEFAULTTONEAREST),
            &mut monitor,
        ) == 0
        {
            return;
        }
        if let Some((x, y)) = belongs(area(&window), area(&monitor.rcWork)) {
            SetWindowPos(
                hwnd,
                std::ptr::null_mut(),
                x,
                y,
                0,
                0,
                SWP_ASYNCWINDOWPOS | SWP_FRAMECHANGED | SWP_NOACTIVATE | SWP_NOSIZE | SWP_NOZORDER,
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn area(left: i32, top: i32, wide: i32, high: i32) -> Area {
        Area {
            left,
            top,
            right: left + wide,
            bottom: top + high,
        }
    }

    #[test]
    fn a_window_maximized_too_low_goes_to_the_top() {
        // As measured: a 3840 by 2160 screen at 150%, the window's `y` before it was maximized 37.
        let work = area(0, 0, 3840, 2160);
        assert_eq!(
            belongs(area(-11, 37, 3862, 2182), work),
            Some((-11, -11)),
            "the top 37 pixels of the page would not be drawn"
        );
    }

    #[test]
    fn a_window_in_its_place_is_left_alone() {
        assert_eq!(
            belongs(area(-11, -11, 3862, 2182), area(0, 0, 3840, 2160)),
            None
        );
        // On a second screen, to the left and higher, with a taskbar of 72 pixels.
        assert_eq!(
            belongs(area(-2171, -872, 2182, 3790), area(-2160, -861, 2160, 3768)),
            None
        );
    }

    #[test]
    fn a_window_smaller_than_the_screen_is_not_this() {
        assert_eq!(
            belongs(area(0, 300, 1920, 1200), area(0, 0, 3840, 2160)),
            None
        );
    }
}
