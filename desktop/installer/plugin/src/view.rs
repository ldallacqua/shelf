//! What the window shows in each state: its elements, where each is and what each says. Nothing
//! here draws or knows of Windows, so the drawing, the mouse, the keyboard and Narrator all go by
//! one list. Sizes are in pixels at 96 dots an inch.

use crate::setup::{Doing, Offer, Refused, Setup, shorten};
use crate::words::fill;

pub const WIDTH: f32 = 900.0;
pub const HEIGHT: f32 = 520.0;
/// The words' column.
pub const COLUMN: f32 = 580.0;
pub const COLUMN_WIDTH: f32 = 280.0;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

impl Rect {
    pub const fn new(x: f32, y: f32, w: f32, h: f32) -> Self {
        Self { x, y, w, h }
    }
    pub fn holds(&self, x: f32, y: f32) -> bool {
        x >= self.x && x < self.x + self.w && y >= self.y && y < self.y + self.h
    }
    pub fn bottom(&self) -> f32 {
        self.y + self.h
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Id {
    Wordmark,
    Descriptor,
    Main,
    Line,
    Link,
    Number,
    Step,
    Note,
    Footer,
    Title,
    Reason,
    Again,
    Leave,
    Get,
    Pause,
    Minimize,
    Close,
}

/// How an element is drawn.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Look {
    Wordmark,
    Descriptor,
    Primary,
    /// A smaller primary button, beside another.
    PrimarySmall,
    Secondary,
    Muted,
    Plain,
    Link,
    Number,
    Step,
    Footer,
    Title,
    /// An icon alone, named for Narrator.
    Icon,
}

impl Look {
    /// Whether it is something to press.
    pub fn pressed(self) -> bool {
        matches!(self, Look::Primary | Look::PrimarySmall | Look::Secondary | Look::Link | Look::Icon)
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct Item {
    pub id: Id,
    pub look: Look,
    pub rect: Rect,
    pub text: String,
    /// What Narrator reads, where it isn't the text.
    pub spoken: Option<String>,
    pub enabled: bool,
}

impl Item {
    fn new(id: Id, look: Look, rect: Rect, text: impl Into<String>) -> Self {
        Self { id, look, rect, text: text.into(), spoken: None, enabled: true }
    }
    pub fn name(&self) -> &str {
        self.spoken.as_deref().unwrap_or(&self.text)
    }
}

/// The part of the work being done.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Step {
    DownloadingWebview,
    InstallingWebview,
    /// The app is open, and is taking its time to close: a backup of a big save, most likely.
    Closing,
    Files,
    Opening,
}

impl Step {
    /// Its name in the installer's script.
    pub fn named(name: &str) -> Option<Self> {
        Some(match name {
            "download" => Step::DownloadingWebview,
            "webview" => Step::InstallingWebview,
            "files" => Step::Files,
            "opening" => Step::Opening,
            _ => return None,
        })
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reason {
    Download,
    Webview,
    Files,
    Open,
    Other,
}

impl Reason {
    pub fn named(name: &str) -> Self {
        match name {
            "download" => Reason::Download,
            "webview" => Reason::Webview,
            "files" => Reason::Files,
            "open" => Reason::Open,
            _ => Reason::Other,
        }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub enum Face {
    /// The first one: the button, and what it does. The folder chosen may be one that won't do.
    Ask { refused: Option<Refused> },
    /// `alone`: run by the updater, with nothing asked before.
    Work { doing: Doing, step: Step, alone: bool },
    Failed { doing: Doing, reason: Reason },
}

/// How wide and how tall a text is, in a look, broken into lines within a width.
pub trait Measure {
    fn size(&self, look: Look, text: &str, width: f32) -> (f32, f32);
}

const CLOSE: Rect = Rect::new(854.0, 0.0, 46.0, 40.0);
const MINIMIZE: Rect = Rect::new(808.0, 0.0, 46.0, 40.0);
const PAUSE: Rect = Rect::new(12.0, 476.0, 32.0, 32.0);
/// The number's own bar, in high contrast, where there is no shelf to light.
pub const BAR: Rect = Rect::new(COLUMN, 314.0, COLUMN_WIDTH, 8.0);

/// How the window is being drawn.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Manner {
    /// Windows' animations are off: nothing moves by itself.
    pub still: bool,
    /// Windows' high contrast is on: no scene, and the system's colors.
    pub contrast: bool,
    pub paused: bool,
}

/// The elements of a state, in the order Tab and Narrator go through them.
pub fn items(setup: &Setup, face: &Face, manner: Manner, measure: &dyn Measure) -> Vec<Item> {
    let words = setup.words;
    let tall = matches!(face, Face::Ask { refused: Some(_) } | Face::Failed { .. });
    let top = if tall { 64.0 } else { 112.0 };
    let line = |id, look, y, height, text: String| {
        Item::new(id, look, Rect::new(COLUMN, y, COLUMN_WIDTH, height), text)
    };
    let body = |id, look, y, text: String| {
        let (_, height) = measure.size(look, &text, COLUMN_WIDTH);
        line(id, look, y, height, text)
    };
    let link = |id, y, text: &str| {
        let (width, _) = measure.size(Look::Link, text, COLUMN_WIDTH);
        Item::new(id, Look::Link, Rect::new(COLUMN, y, width.ceil(), 24.0), text)
    };
    let footer = || {
        let mut item = line(Id::Footer, Look::Footer, 484.0, 18.0, words.footer.into());
        item.spoken = Some(words.footer_spoken.into());
        item
    };
    let installed = setup.installed.as_deref().unwrap_or_default();
    let versions = |text| fill(text, &[("installed", installed), ("version", &setup.version)]);
    // A path goes on one line, or as a part of a sentence of a few.
    let short = |path: &str, width: f32, look| {
        shorten(path, |text| measure.size(look, text, f32::MAX).0 <= width)
    };

    let mut out = vec![
        line(Id::Wordmark, Look::Wordmark, top, 44.0, "Save State".into()),
        line(Id::Descriptor, Look::Descriptor, top + 50.0, 22.0, words.descriptor.into()),
    ];
    match face {
        Face::Ask { refused: Some(refused) } => {
            let mut main = line(Id::Main, Look::Primary, 168.0, 48.0, words.install.into());
            main.enabled = false;
            out.push(main);
            let message = |path: &str| match refused {
                Refused::Admin(_) => fill(words.admin, &[("path", path)]),
                Refused::CannotWrite(_) => fill(words.cannot_write, &[("path", path)]),
                Refused::NoSpace(drive) => fill(words.no_space, &[("drive", drive)]),
            };
            let path = match refused {
                Refused::Admin(path) | Refused::CannotWrite(path) => path.display().to_string(),
                Refused::NoSpace(_) => String::new(),
            };
            let shown = short(&path, COLUMN_WIDTH - 40.0, Look::Plain);
            let mut item = body(Id::Line, Look::Plain, 232.0, message(&shown));
            item.spoken = Some(message(&path));
            let y = item.rect.bottom() + 12.0;
            out.push(item);
            out.push(link(Id::Link, y, words.change));
            out.push(footer());
        }
        Face::Ask { refused: None } => {
            let offer = setup.offer();
            let label = match offer {
                Offer::Install => words.install,
                Offer::Update => words.update,
                Offer::Same | Offer::Newer => words.open,
            };
            out.push(line(Id::Main, Look::Primary, 216.0, 48.0, label.into()));
            let mut item = match offer {
                Offer::Install => {
                    let path = setup.folder.display().to_string();
                    let shown = shorten(&path, |text| {
                        let text = fill(words.goes_to, &[("path", text)]);
                        measure.size(Look::Muted, &text, f32::MAX).0 <= COLUMN_WIDTH
                    });
                    let mut item =
                        body(Id::Line, Look::Muted, 280.0, fill(words.goes_to, &[("path", &shown)]));
                    item.spoken = Some(fill(words.goes_to, &[("path", &path)]));
                    item
                }
                Offer::Update => body(Id::Line, Look::Muted, 280.0, versions(words.older)),
                Offer::Same => body(Id::Line, Look::Muted, 280.0, versions(words.same)),
                Offer::Newer => body(Id::Line, Look::Muted, 280.0, versions(words.newer)),
            };
            let closes = match offer {
                Offer::Update if setup.open => Some(words.will_close_to_update),
                Offer::Same if setup.open => Some(words.will_close_to_reinstall),
                _ => None,
            };
            if let Some(closes) = closes {
                item = body(Id::Line, Look::Muted, 280.0, format!("{}\n{closes}", item.text));
            }
            let y = item.rect.bottom() + 4.0;
            out.push(item);
            match offer {
                Offer::Install => out.push(link(Id::Link, y, words.change)),
                Offer::Same => out.push(link(Id::Link, y, words.reinstall)),
                Offer::Update | Offer::Newer => {}
            }
            out.push(footer());
        }
        Face::Work { doing, step, alone } => {
            out.push(Item::new(Id::Number, Look::Number, Rect::new(577.0, 212.0, 280.0, 64.0), ""));
            let text = match (step, doing) {
                (Step::DownloadingWebview, _) => words.downloading_webview,
                (Step::InstallingWebview, _) => words.installing_webview,
                (Step::Opening, _) => words.opening,
                (Step::Files | Step::Closing, Doing::Installing) => words.installing,
                (Step::Files | Step::Closing, Doing::Updating) => words.updating,
                (Step::Files | Step::Closing, Doing::Reinstalling) => words.reinstalling,
            };
            let mut item = line(Id::Step, Look::Step, 290.0, 16.0, text.to_uppercase());
            item.spoken = Some(text.into());
            out.push(item);
            let y = if manner.contrast { 334.0 } else { 314.0 };
            match step {
                Step::DownloadingWebview | Step::InstallingWebview => {
                    out.push(body(Id::Note, Look::Muted, y, words.webview_note.into()));
                }
                Step::Closing => out.push(body(Id::Note, Look::Muted, y, words.closing.into())),
                Step::Files if *doing == Doing::Updating && !installed.is_empty() => {
                    out.push(body(Id::Note, Look::Muted, y, versions(words.versions)));
                }
                _ => {}
            }
            if !alone {
                out.push(footer());
            }
        }
        Face::Failed { doing, reason } => {
            let title = match doing {
                Doing::Installing => words.not_installed,
                Doing::Updating => words.not_updated,
                Doing::Reinstalling => words.not_reinstalled,
            };
            out.push(line(Id::Title, Look::Title, 152.0, 24.0, title.into()));
            let path = setup.folder.display().to_string();
            let because = |path: &str| match reason {
                Reason::Download => words.because_download.into(),
                Reason::Webview => words.because_webview.into(),
                Reason::Files => fill(words.because_files, &[("path", path)]),
                Reason::Open => words.because_open.into(),
                Reason::Other => words.because_other.into(),
            };
            let shown = short(&path, COLUMN_WIDTH - 40.0, Look::Plain);
            let mut item = body(Id::Reason, Look::Plain, 182.0, because(&shown));
            item.spoken = Some(because(&path));
            let y = item.rect.bottom() + 20.0;
            out.push(item);
            let again = Rect::new(COLUMN, y, 160.0, 44.0);
            out.push(Item::new(Id::Again, Look::PrimarySmall, again, words.again));
            let leave = Rect::new(COLUMN + 168.0, y, 112.0, 44.0);
            out.push(Item::new(Id::Leave, Look::Secondary, leave, words.close));
            if *reason == Reason::Webview {
                out.push(link(Id::Get, y + 54.0, words.get_webview));
            }
        }
    }
    // The round of light stops with this; nothing moves by itself without the scene, nor once the
    // installation has failed.
    if !manner.still && !manner.contrast && !matches!(face, Face::Failed { .. }) {
        let name = if manner.paused { words.resume } else { words.pause };
        out.push(Item::new(Id::Pause, Look::Icon, PAUSE, name));
    }
    out.push(Item::new(Id::Minimize, Look::Icon, MINIMIZE, words.minimize));
    let mut close = Item::new(Id::Close, Look::Icon, CLOSE, words.close);
    close.enabled = can_close(face);
    out.push(close);
    out
}

/// Whether the window can be closed: not while files are being written, which it would leave half
/// there, nor while Microsoft's own installer runs.
pub fn can_close(face: &Face) -> bool {
    !matches!(face, Face::Work { step, .. } if *step != Step::DownloadingWebview)
}

/// Where the focus starts in a state; none while it works.
pub fn first_focus(face: &Face) -> Option<Id> {
    match face {
        Face::Ask { refused: None } => Some(Id::Main),
        Face::Ask { refused: Some(_) } => Some(Id::Link),
        Face::Work { .. } => None,
        Face::Failed { .. } => Some(Id::Again),
    }
}

/// What Enter presses with the focus on nothing that takes it.
pub fn main_button(face: &Face) -> Option<Id> {
    match face {
        Face::Ask { refused: None } => Some(Id::Main),
        Face::Failed { .. } => Some(Id::Again),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::words::{ENGLISH, PORTUGUESE};
    use std::path::PathBuf;

    /// Every letter 7 wide, on lines of 20.
    struct Even;
    impl Measure for Even {
        fn size(&self, _: Look, text: &str, width: f32) -> (f32, f32) {
            let full: f32 = text.lines().map(|line| line.chars().count() as f32 * 7.0).fold(0.0, f32::max);
            let lines: f32 = text
                .lines()
                .map(|line| (line.chars().count() as f32 * 7.0 / width).ceil().max(1.0))
                .sum();
            (full.min(width), lines * 20.0)
        }
    }

    fn setup(installed: Option<&str>, open: bool) -> Setup {
        Setup {
            words: &ENGLISH,
            version: "0.20.0".into(),
            installed: installed.map(Into::into),
            folder: PathBuf::from("C:\\Users\\Someone\\AppData\\Local\\Save State"),
            open,
            needs: 1,
        }
    }

    fn text(items: &[Item], id: Id) -> Option<&str> {
        items.iter().find(|item| item.id == id).map(|item| item.text.as_str())
    }

    const ASK: Face = Face::Ask { refused: None };

    #[test]
    fn the_button_says_what_it_will_do() {
        for (installed, button, link) in [
            (None, "Install", Some("Change folder")),
            (Some("0.19.1"), "Update", None),
            (Some("0.20.0"), "Open Save State", Some("Reinstall")),
            (Some("0.21.0"), "Open Save State", None),
        ] {
            let all = items(&setup(installed, false), &ASK, Manner::default(), &Even);
            assert_eq!(text(&all, Id::Main), Some(button));
            assert_eq!(text(&all, Id::Link), link);
        }
    }

    #[test]
    fn a_shortened_folder_is_read_whole() {
        let all = items(&setup(None, false), &ASK, Manner::default(), &Even);
        let line = all.iter().find(|item| item.id == Id::Line).unwrap();
        assert!(line.text.contains('…'), "{}", line.text);
        assert_eq!(line.name(), "Installs to C:\\Users\\Someone\\AppData\\Local\\Save State");
    }

    #[test]
    fn an_open_app_is_said_only_where_it_will_close() {
        let line = |installed| {
            let all = items(&setup(Some(installed), true), &ASK, Manner::default(), &Even);
            text(&all, Id::Line).unwrap().to_owned()
        };
        assert!(line("0.19.1").ends_with("Updating will close it."));
        assert!(line("0.20.0").ends_with("Reinstalling will close it."));
        assert!(!line("0.21.0").contains("open."));
    }

    #[test]
    fn it_closes_only_where_nothing_is_left_half_done() {
        let work = |step| Face::Work { doing: Doing::Installing, step, alone: false };
        assert!(can_close(&ASK));
        assert!(can_close(&work(Step::DownloadingWebview)));
        assert!(!can_close(&work(Step::InstallingWebview)));
        assert!(!can_close(&work(Step::Files)));
        assert!(!can_close(&work(Step::Opening)));
        assert!(can_close(&Face::Failed { doing: Doing::Updating, reason: Reason::Other }));
    }

    #[test]
    fn no_pause_where_nothing_moves() {
        for manner in [
            Manner { still: true, ..Manner::default() },
            Manner { contrast: true, ..Manner::default() },
        ] {
            assert_eq!(text(&items(&setup(None, false), &ASK, manner, &Even), Id::Pause), None);
        }
    }

    #[test]
    fn an_update_says_from_which_version() {
        let face = Face::Work { doing: Doing::Updating, step: Step::Files, alone: true };
        let mut setup = setup(Some("0.19.1"), false);
        setup.words = &PORTUGUESE;
        let all = items(&setup, &face, Manner::default(), &Even);
        assert_eq!(text(&all, Id::Note), Some("Da versão 0.19.1 para a 0.20.0"));
        assert_eq!(text(&all, Id::Step), Some("ATUALIZANDO O SAVE STATE"));
        assert_eq!(text(&all, Id::Footer), None);
    }
}
