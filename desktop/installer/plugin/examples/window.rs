//! The installer's window, to try by hand or by a script, with nothing installed:
//!
//!     cargo run --manifest-path desktop/installer/plugin/Cargo.toml --example window -- [en|pt] [new|old|same|newer] [ok|webview|fail]
//!
//! The work is only time passing, and Save State's window is taken to be there after a second.

use std::path::PathBuf;
use std::thread::sleep;
use std::time::Duration;

use savestate::setup::Setup;
use savestate::view::{Reason, Step};
use savestate::window::{Answer, Window};
use savestate::words;

fn main() {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let has = |word: &str| arguments.iter().any(|argument| argument == word);
    let version = |version: &str| Some(version.to_owned());
    let folder = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_default();
    let setup = Setup {
        words: words::for_language(if has("pt") { 1046 } else { 1033 }),
        version: "0.20.0".into(),
        installed: match () {
            () if has("old") => version("0.19.1"),
            () if has("same") => version("0.20.0"),
            () if has("newer") => version("0.21.0"),
            () => None,
        },
        folder: folder.join("Save State"),
        open: false,
        needs: 30 << 20,
    };
    let pause = |ms| sleep(Duration::from_millis(ms));
    let window = Window::open(setup, None, has("update")).expect("the window opens");
    if !has("update") {
        let answer = window.answer();
        println!("{answer:?}");
        match answer {
            Answer::Install(_) => {}
            Answer::Open => {
                window.step(Step::Opening, 0.7);
                pause(1000);
                return window.arrived();
            }
            Answer::Again | Answer::Close => return,
        }
    }
    let mut files = 0.0;
    if has("webview") {
        for part in 0..=35 {
            if window.closed() {
                return println!("closed");
            }
            window.step(Step::DownloadingWebview, part as f32 / 100.0);
            pause(60);
        }
        window.step(Step::InstallingWebview, 0.35);
        pause(5000);
        files = 0.6;
    }
    window.step(Step::Files, files);
    pause(700);
    window.step(Step::Files, files + 0.1);
    if has("fail") {
        let reason = if has("webview") { Reason::Webview } else { Reason::Files };
        window.failed(reason);
        println!("{:?}", window.answer());
        return;
    }
    pause(700);
    window.step(Step::Opening, 0.7);
    pause(1000);
    window.arrived();
    println!("gone");
}
