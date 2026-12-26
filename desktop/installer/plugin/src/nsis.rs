//! What the installer's script calls, as `savestate::Open` and so on. NSIS gives a plugin its
//! stack of texts: the arguments are taken from its top, in the order they are written, and the
//! answers left there for `Pop`.
//!
//! | Call | Arguments | Answers |
//! |---|---|---|
//! | `Open` | language, version, version installed or "", its program or "", folder, `ask` or `work`, KB needed | `ok` or `no` |
//! | `Ask` | | `install`, `open` or `close`, then the folder |
//! | `Step` | `download`, `webview`, `files` or `opening`, percent of the whole | |
//! | `Download` | address, file, percent from, percent to | `ok`, `failed` or `closed` |
//! | `Quit` | program | `ok` or `open` |
//! | `Failed` | `download`, `webview`, `files`, `open` or `other` | |
//! | `Launched` | program | |
//!
//! Every one works with no window too, for an installer run with `/S`, or a computer where the
//! window couldn't be made: then nothing is asked and nothing is shown.

use std::ffi::c_void;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use windows::Win32::Foundation::{GlobalFree, HGLOBAL, HMODULE, HWND};
use windows::Win32::System::LibraryLoader::{
    GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS, GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
    GetModuleHandleExW,
};
use windows::Win32::System::Memory::{GPTR, GlobalAlloc};
use windows::Win32::UI::WindowsAndMessaging::{ASFW_ANY, AllowSetForegroundWindow};
use windows_core::PCWSTR;

use crate::app;
use crate::download::{Fetched, fetch};
use crate::setup::Setup;
use crate::view::{Reason, Step as Part};
use crate::window::{self, Answer, Window};
use crate::words;

/// One text on NSIS's stack, which goes on for as long as its texts are.
#[repr(C)]
pub struct Text {
    next: *mut Text,
    text: [u16; 1],
}

/// NSIS's `extra_parameters`, as far as it is used.
#[repr(C)]
pub struct Extra {
    flags: *mut c_void,
    run: *const c_void,
    validate: *const c_void,
    register: Option<unsafe extern "system" fn(HMODULE, extern "C" fn(i32) -> usize) -> i32>,
}

struct Call {
    size: usize,
    top: *mut *mut Text,
}

impl Call {
    /// Takes the text at the top; an empty one if there is none.
    fn take(&self) -> String {
        unsafe {
            let first = *self.top;
            if first.is_null() {
                return String::new();
            }
            let start = (&raw const (*first).text).cast::<u16>();
            let length = (0..self.size).find(|&at| *start.add(at) == 0).unwrap_or(self.size);
            let text = String::from_utf16_lossy(std::slice::from_raw_parts(start, length));
            *self.top = (*first).next;
            let _ = GlobalFree(Some(HGLOBAL(first.cast())));
            text
        }
    }

    fn give(&self, text: &str) {
        unsafe {
            let bytes = size_of::<Text>() + self.size * 2;
            let Ok(new) = GlobalAlloc(GPTR, bytes) else { return };
            let new = new.0.cast::<Text>();
            let start = (&raw mut (*new).text).cast::<u16>();
            // What is over its length is lost, and the last place stays the 0 it was made with.
            for (at, letter) in text.encode_utf16().take(self.size.saturating_sub(1)).enumerate() {
                *start.add(at) = letter;
            }
            (*new).next = *self.top;
            *self.top = new;
        }
    }
}

struct Run {
    window: Window,
    folder: PathBuf,
}

static RUN: Mutex<Option<Run>> = Mutex::new(None);

fn current() -> MutexGuard<'static, Option<Run>> {
    RUN.lock().unwrap_or_else(|broken| broken.into_inner())
}

/// NSIS is about to let the plugin go: the window goes first, with its thread.
extern "C" fn leaving(_: i32) -> usize {
    drop(current().take());
    0
}

/// Without this NSIS lets a plugin go after each call.
unsafe fn stay(extra: *const Extra) {
    unsafe {
        let mut own = HMODULE::default();
        let flags =
            GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT;
        let inside = PCWSTR(leaving as *const () as *const u16);
        if GetModuleHandleExW(flags, inside, &mut own).is_ok()
            && let Some(register) = extra.as_ref().and_then(|extra| extra.register)
        {
            register(own, leaving);
        }
    }
}

macro_rules! calls {
    ($($name:ident => |$call:ident, $extra:ident| $body:block)*) => {$(
        /// # Safety
        /// Called by NSIS, with its own stack.
        #[unsafe(no_mangle)]
        pub unsafe extern "C" fn $name(
            _: HWND,
            size: i32,
            _: *mut u16,
            top: *mut *mut Text,
            $extra: *const Extra,
        ) {
            let $call = Call { size: size.max(1) as usize, top };
            $body
        }
    )*};
}

fn percent(text: &str) -> f32 {
    text.parse::<f32>().unwrap_or(0.0) / 100.0
}

fn some(text: String) -> Option<String> {
    (!text.is_empty()).then_some(text)
}

calls! {
    Open => |call, extra| {
        unsafe { stay(extra) };
        let words = words::for_language(call.take().parse().unwrap_or(0));
        let version = call.take();
        let installed = some(call.take());
        let program = some(call.take()).map(PathBuf::from);
        let folder = PathBuf::from(call.take());
        let alone = call.take() == "work";
        let needs = call.take().parse::<u64>().unwrap_or(0) * 1024;
        let open = program.as_deref().is_some_and(|program| !app::running(program).is_empty());
        let setup = Setup { words, version, installed, folder: folder.clone(), open, needs };
        let window = Window::open(setup, program, alone);
        call.give(if window.is_some() { "ok" } else { "no" });
        *current() = window.map(|window| Run { window, folder });
    }

    Ask => |call, _extra| {
        let mut run = current();
        let (answer, folder) = match run.as_mut() {
            Some(run) => match run.window.answer() {
                Answer::Install(folder) => {
                    run.folder = folder;
                    ("install", run.folder.display().to_string())
                }
                Answer::Open => ("open", run.folder.display().to_string()),
                Answer::Again | Answer::Close => ("close", String::new()),
            },
            None => ("install", String::new()),
        };
        call.give(&folder);
        call.give(answer);
    }

    Step => |call, _extra| {
        let (name, far) = (call.take(), percent(&call.take()));
        if let (Some(run), Some(part)) = (current().as_ref(), Part::named(&name)) {
            run.window.step(part, far);
        }
    }

    Download => |call, _extra| {
        let (address, file) = (call.take(), PathBuf::from(call.take()));
        let (from, to) = (percent(&call.take()), percent(&call.take()));
        let run = current();
        let window = run.as_ref().map(|run| &run.window);
        if let Some(window) = window {
            window.step(Part::DownloadingWebview, from);
        }
        let mut told = 0.0;
        let fetched = fetch(&address, &file, |far| {
            let Some(window) = window else { return true };
            // Every one of thousands of pieces would be more than there is to show.
            if far - told >= 0.005 || far == 1.0 {
                told = far;
                window.step(Part::DownloadingWebview, from + (to - from) * far);
            }
            !window.closed()
        });
        call.give(match fetched {
            Fetched::Whole => "ok",
            Fetched::Failed => "failed",
            Fetched::Stopped => "closed",
        });
    }

    Quit => |call, _extra| {
        let program = PathBuf::from(call.take());
        let run = current();
        let window = run.as_ref().map(|run| &run.window);
        let mut waited = false;
        let closed = app::quit(&program, || {
            waited = true;
            if let Some(window) = window {
                window.step(Part::Closing, 0.0);
            }
        });
        if let Some(window) = window.filter(|_| waited && closed) {
            window.step(Part::Files, 0.0);
        }
        call.give(if closed { "ok" } else { "open" });
    }

    Failed => |call, _extra| {
        let reason = Reason::named(&call.take());
        let run = current().take();
        if let Some(run) = run {
            run.window.failed(reason);
            while run.window.answer() == Answer::Again {
                run.window.again();
                if again(&run) {
                    break;
                }
                run.window.failed(Reason::Other);
            }
        }
    }

    Launched => |call, _extra| {
        let program = PathBuf::from(call.take());
        if let Some(run) = current().take() {
            app::wait(Duration::from_secs(15), || app::has_window(&app::running(&program)));
            run.window.arrived();
        }
    }
}

/// Runs the installer once more, in this one's place, and waits for its window. The script can't
/// go back to its start, and a new one finds the computer as it is now.
fn again(run: &Run) -> bool {
    let Ok(own) = std::env::current_exe() else { return false };
    let line = line_again(
        &own.display().to_string(),
        &std::env::args().skip(1).collect::<Vec<_>>(),
        &run.folder.display().to_string(),
    );
    // The new window takes this one's place on the screen. The app started by that installer gets
    // this too, and has no use for it.
    unsafe {
        std::env::set_var(window::PLACE, window::position(&run.window));
        let _ = AllowSetForegroundWindow(ASFW_ANY);
    }
    let Some(process) = app::start(&line) else { return false };
    app::wait(window::TAKES_OVER_IN, || app::has_window(&[process]) || !app::alive(process));
    app::alive(process)
}

/// The same command, with `/AGAIN`, which the script starts at once for, and the folder chosen.
/// NSIS wants `/D=` last, and never in quotes.
fn line_again(program: &str, arguments: &[String], folder: &str) -> String {
    let mut line = format!("\"{program}\" /AGAIN");
    for argument in arguments {
        // From here on it is the last one's folder, which may have spaces.
        if argument.starts_with("/D=") {
            break;
        }
        if argument == "/AGAIN" {
            continue;
        }
        if argument.contains(' ') {
            line += &format!(" \"{argument}\"");
        } else {
            line += &format!(" {argument}");
        }
    }
    line + " /D=" + folder
}

#[cfg(test)]
mod tests {
    use super::*;

    /// NSIS's stack, as it is when a plugin is called.
    #[derive(Default)]
    struct Stack(std::sync::atomic::AtomicPtr<Text>);
    impl Stack {
        const SIZE: i32 = 1024;
        fn call(&mut self) -> Call {
            Call { size: Self::SIZE as usize, top: self.0.as_ptr() }
        }
        /// Calls with arguments, as they are written in the script.
        fn run(
            &mut self,
            function: unsafe extern "C" fn(HWND, i32, *mut u16, *mut *mut Text, *const Extra),
            arguments: &[&str],
        ) {
            for argument in arguments.iter().rev() {
                self.call().give(argument);
            }
            let none = std::ptr::null_mut();
            unsafe { function(HWND::default(), Self::SIZE, none, self.0.as_ptr(), std::ptr::null()) };
        }
    }

    #[test]
    fn texts_go_through_the_stack_whole() {
        let mut stack = Stack::default();
        let call = stack.call();
        assert_eq!(call.take(), "", "an empty stack is an empty text");
        call.give("C:\\Jogos do João\\Save State");
        call.give("");
        call.give(&"a".repeat(3000));
        assert_eq!(call.take().len(), 1023);
        assert_eq!(call.take(), "");
        assert_eq!(call.take(), "C:\\Jogos do João\\Save State");
    }

    #[test]
    fn with_no_window_nothing_is_asked_and_nothing_waits() {
        let mut stack = Stack::default();
        stack.run(Ask, &[]);
        assert_eq!(stack.call().take(), "install");
        assert_eq!(stack.call().take(), "");
        stack.run(Step, &["files", "40"]);
        stack.run(Failed, &["files"]);
        stack.run(Launched, &["C:\\nowhere\\Save State.exe"]);
        stack.run(Quit, &["C:\\nowhere\\Save State.exe"]);
        assert_eq!(stack.call().take(), "ok");
        assert!(stack.0.get_mut().is_null(), "every argument was taken");
    }

    #[test]
    fn another_try_is_the_same_command_in_the_folder_chosen() {
        let arguments = |all: &[&str]| all.iter().map(|one| one.to_string()).collect::<Vec<_>>();
        assert_eq!(
            line_again("C:\\Temp\\setup.exe", &arguments(&[]), "D:\\My Games\\Save State"),
            "\"C:\\Temp\\setup.exe\" /AGAIN /D=D:\\My Games\\Save State"
        );
        assert_eq!(
            line_again(
                "C:\\setup.exe",
                &arguments(&["/AGAIN", "/P", "/R", "/ARGS", "--a b", "/D=C:\\Old", "Place"]),
                "C:\\New"
            ),
            "\"C:\\setup.exe\" /AGAIN /P /R /ARGS \"--a b\" /D=C:\\New"
        );
    }
}
