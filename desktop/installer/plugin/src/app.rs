//! The app itself, from outside: whether it is open, asking it to close, and seeing it arrive.

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{CloseHandle, HANDLE, HWND, LPARAM, RECT, WAIT_OBJECT_0};
use windows::Win32::Graphics::Dwm::{DWMWA_CLOAKED, DwmGetWindowAttribute};
use windows::Win32::System::Diagnostics::ToolHelp::*;
use windows::Win32::System::Threading::*;
use windows::Win32::UI::WindowsAndMessaging::*;
use windows_core::{BOOL, HSTRING, PWSTR};

/// The event the app quits on, once a save backup it may be making has ended (`desktop/src/quit.rs`
/// makes it). An app older than that has none.
pub const QUIT: &str = "Local\\com.ldallacqua.shelf.quit";
/// How long it has to close: a backup of a big save takes a while.
const CLOSES_IN: Duration = Duration::from_secs(30);
/// After this long, the wait is said.
const PATIENCE: Duration = Duration::from_secs(2);
const LOOK_EVERY: Duration = Duration::from_millis(100);

struct Owned(HANDLE);
impl Drop for Owned {
    fn drop(&mut self) {
        let _ = unsafe { CloseHandle(self.0) };
    }
}

/// The processes running `program`, by its whole path: another app may have its name.
pub fn running(program: &Path) -> Vec<u32> {
    let mut found = Vec::new();
    let Some(name) = program.file_name() else { return found };
    unsafe {
        let Ok(all) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return found };
        let all = Owned(all);
        let mut entry =
            PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(all.0, &mut entry).is_ok();
        while more {
            let length = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(0);
            let own = String::from_utf16_lossy(&entry.szExeFile[..length]);
            if name.eq_ignore_ascii_case(&own)
                && path_of(entry.th32ProcessID)
                    .is_some_and(|path| path.as_os_str().eq_ignore_ascii_case(program))
            {
                found.push(entry.th32ProcessID);
            }
            more = Process32NextW(all.0, &mut entry).is_ok();
        }
    }
    found
}

fn path_of(process: u32) -> Option<PathBuf> {
    unsafe {
        let handle = Owned(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process).ok()?);
        let mut path = [0u16; 1024];
        let mut length = path.len() as u32;
        QueryFullProcessImageNameW(handle.0, PROCESS_NAME_WIN32, PWSTR(path.as_mut_ptr()), &mut length)
            .ok()?;
        Some(PathBuf::from(String::from_utf16_lossy(&path[..length as usize])))
    }
}

/// Closes `program`, if it is open: false when it wouldn't. An app that knows how is asked, and
/// ends its backup first; an older one is ended, as every installer until now has done.
/// `slow` is called once, when it takes long enough to be wondered at.
pub fn quit(program: &Path, slow: impl FnOnce()) -> bool {
    if running(program).is_empty() {
        return true;
    }
    let asked = unsafe {
        OpenEventW(EVENT_MODIFY_STATE, false, &HSTRING::from(QUIT))
            .map(Owned)
            .and_then(|event| SetEvent(event.0))
            .is_ok()
    };
    if !asked {
        for process in running(program) {
            unsafe {
                if let Ok(handle) = OpenProcess(PROCESS_TERMINATE, false, process) {
                    let _ = TerminateProcess(Owned(handle).0, 1);
                }
            }
        }
    }
    let began = Instant::now();
    let mut slow = Some(slow);
    while !running(program).is_empty() {
        if began.elapsed() > CLOSES_IN {
            return false;
        }
        if began.elapsed() > PATIENCE
            && let Some(slow) = slow.take()
        {
            slow();
        }
        std::thread::sleep(LOOK_EVERY);
    }
    true
}

/// Waits until `there`, for as long as `most`.
pub fn wait(most: Duration, mut there: impl FnMut() -> bool) -> bool {
    let began = Instant::now();
    loop {
        if there() {
            return true;
        }
        if began.elapsed() > most {
            return false;
        }
        std::thread::sleep(LOOK_EVERY);
    }
}

/// Whether one of these processes has a window on the screen: visible, with a size, and not one
/// Windows keeps hidden behind the scenes.
pub fn has_window(processes: &[u32]) -> bool {
    struct Search<'a> {
        processes: &'a [u32],
        found: bool,
    }
    unsafe extern "system" fn each(window: HWND, search: LPARAM) -> BOOL {
        unsafe {
            let search = &mut *(search.0 as *mut Search);
            let mut process = 0;
            GetWindowThreadProcessId(window, Some(&mut process));
            if !search.processes.contains(&process) || !IsWindowVisible(window).as_bool() {
                return true.into();
            }
            let (mut rect, mut cloaked) = (RECT::default(), 0u32);
            let _ = GetWindowRect(window, &mut rect);
            let _ = DwmGetWindowAttribute(
                window,
                DWMWA_CLOAKED,
                (&raw mut cloaked).cast(),
                size_of::<u32>() as u32,
            );
            // The tray's own and others like it are a pixel or two.
            search.found = cloaked == 0 && rect.right - rect.left > 100 && rect.bottom - rect.top > 100;
            (!search.found).into()
        }
    }
    let mut search = Search { processes, found: false };
    // It answers with an error when `each` stops it, which is finding one.
    let _ = unsafe { EnumWindows(Some(each), LPARAM((&raw mut search) as isize)) };
    search.found
}

/// Runs `line`, a program and its arguments, and answers with its process.
pub fn start(line: &str) -> Option<u32> {
    let mut line: Vec<u16> = line.encode_utf16().chain([0]).collect();
    let startup = STARTUPINFOW { cb: size_of::<STARTUPINFOW>() as u32, ..Default::default() };
    let mut process = PROCESS_INFORMATION::default();
    unsafe {
        CreateProcessW(
            None,
            Some(PWSTR(line.as_mut_ptr())),
            None,
            None,
            false,
            PROCESS_CREATION_FLAGS(0),
            None,
            None,
            &startup,
            &mut process,
        )
        .ok()?;
        let _ = CloseHandle(process.hThread);
        let _ = CloseHandle(process.hProcess);
    }
    Some(process.dwProcessId)
}

/// Whether a process is still there.
pub fn alive(process: u32) -> bool {
    unsafe {
        OpenProcess(PROCESS_SYNCHRONIZE, false, process)
            .map(Owned)
            .is_ok_and(|handle| WaitForSingleObject(handle.0, 0) != WAIT_OBJECT_0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_program_is_found_by_its_whole_path() {
        let own = std::env::current_exe().unwrap();
        assert!(running(&own).contains(&std::process::id()));
        // Another with its name, somewhere else, is not it.
        let other = Path::new("C:\\Elsewhere").join(own.file_name().unwrap());
        assert!(running(&other).is_empty());
        assert!(quit(&other, || panic!("nothing to wait for")), "nothing to close");
    }

    #[test]
    fn a_process_that_ended_is_not_there() {
        let process = start("cmd.exe /c exit 0").unwrap();
        assert!(wait(Duration::from_secs(10), || !alive(process)));
        assert!(alive(std::process::id()));
        assert!(!has_window(&[process]));
    }
}
