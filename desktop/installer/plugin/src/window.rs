//! The window itself, on a thread of its own: the installer's own thread copies files, and must
//! never wait for a picture, nor the picture for a file. The two talk through `Window`.

use std::cell::RefCell;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use windows::Win32::Foundation::*;
use windows::Win32::Graphics::Direct2D::Common::*;
use windows::Win32::Graphics::Direct2D::*;
use windows::Win32::Graphics::Dwm::*;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::System::Com::*;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Registry::{HKEY_CURRENT_USER, RRF_RT_REG_DWORD, RegGetValueW};
use windows::Win32::UI::Accessibility::*;
use windows::Win32::UI::Controls::{MARGINS, WM_MOUSELEAVE};
use windows::Win32::UI::HiDpi::*;
use windows::Win32::UI::Input::KeyboardAndMouse::*;
use windows::Win32::UI::Shell::*;
use windows::Win32::UI::WindowsAndMessaging::*;
use windows_core::{BOOL, ComObject, HSTRING, Interface, PCWSTR, Result, w};

use crate::access::{self, Root, Seen};
use crate::app;
use crate::letters::Letters;
use crate::motion::{Pace, Stage, step_only};
use crate::paint::{Kit, System, Touch, draw};
use crate::pen::{Color, Pen, bitmap_properties};
use crate::setup::{Offer, Setup, check, inside};
use crate::shelf::{Shelf, game_at};
use crate::view::*;

/// Where Microsoft gives its WebView2 installer, for the one link that goes out.
pub const WEBVIEW2: &str = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";
/// Where an earlier window was, for the one that takes its place after "Try again".
pub const PLACE: &str = "SAVESTATE_SETUP_AT";

const WAKE: u32 = WM_APP + 1;
/// The window's own loop doesn't run while Windows has one for a drag or the folder picker.
const BUSY: usize = 1;
/// Says what the window opened with, once assistive technology has had the time to meet it: a new
/// window's first words are lost on it.
const GREET: usize = 2;
const GREET_IN: u32 = 600;
/// The light's last spread, and the window's fade.
const FINISH: f32 = 520.0;
const FADE: f32 = 180.0;

/// What the person chose.
#[derive(Clone, Debug, PartialEq)]
pub enum Answer {
    /// Install, update or install again, here.
    Install(PathBuf),
    /// Open the app that is installed.
    Open,
    /// Try the installation again.
    Again,
    /// Close, with nothing done.
    Close,
}

/// How large the window is drawn: as Windows has this screen's scale and the person's text size, and
/// no larger than its free area holds, with a little around it.
fn fit(dpi: u32, text: f32, area: RECT) -> f32 {
    let (w, h) = ((area.right - area.left) as f32, (area.bottom - area.top) as f32);
    let most = (w / (WIDTH + 40.0)).min(h / (HEIGHT + 28.0));
    (dpi as f32 / 96.0 * text).min(most).max(0.5)
}

fn size_at(scale: f32) -> (i32, i32) {
    ((WIDTH * scale).round() as i32, (HEIGHT * scale).round() as i32)
}

/// Windows' own text size (Settings, Accessibility), from 1 to 2.25. It is not in a screen's scale.
fn text_size() -> f32 {
    let (mut percent, mut length) = (100u32, 4u32);
    let read = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!("Software\\Microsoft\\Accessibility"),
            w!("TextScaleFactor"),
            RRF_RT_REG_DWORD,
            None,
            Some((&raw mut percent).cast()),
            Some(&mut length),
        )
    };
    if read.is_ok() { percent.clamp(100, 225) as f32 / 100.0 } else { 1.0 }
}

unsafe fn area_of(monitor: HMONITOR) -> RECT {
    let mut screen = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
    let _ = unsafe { GetMonitorInfoW(monitor, &mut screen) };
    screen.rcWork
}

/// The scale for the screen the window is on.
unsafe fn scale_there(window: HWND, dpi: u32) -> f32 {
    unsafe { fit(dpi, text_size(), area_of(MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST))) }
}

enum Command {
    Step(Step, f32),
    Failed(Reason),
    /// Save State's window is there: finish, and get out of its way.
    Arrived,
    /// Another installer is starting in this one's place.
    Again,
    Leave,
}

/// The window, for the installer's thread.
pub struct Window {
    handle: isize,
    commands: Sender<Command>,
    answers: Receiver<Answer>,
    closing: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

impl Window {
    /// Opens it. `alone`: run by the updater, so there is nothing to ask and it opens at work.
    pub fn open(setup: Setup, program: Option<PathBuf>, alone: bool) -> Option<Self> {
        let (commands, received) = channel();
        let (answer, answers) = channel();
        let (ready, opened) = channel();
        let closing = Arc::new(AtomicBool::new(false));
        let stop = closing.clone();
        let thread = std::thread::Builder::new()
            .name("window".into())
            .spawn(move || run(setup, program, alone, received, answer, stop, ready))
            .ok()?;
        match opened.recv() {
            Ok(Some(handle)) => {
                Some(Self { handle, commands, answers, closing, thread: Some(thread) })
            }
            _ => {
                let _ = thread.join();
                None
            }
        }
    }

    fn tell(&self, command: Command) {
        if self.commands.send(command).is_ok() {
            let window = HWND(self.handle as *mut _);
            let _ = unsafe { PostMessageW(Some(window), WAKE, WPARAM(0), LPARAM(0)) };
        }
    }

    /// Waits for the person. A window that has gone, whatever took it, has been closed.
    pub fn answer(&self) -> Answer {
        self.answers.recv().unwrap_or(Answer::Close)
    }

    /// What is being done, and how far the whole of it is, from 0 to 1.
    pub fn step(&self, step: Step, progress: f32) {
        self.tell(Command::Step(step, progress));
    }

    /// Whether the person closed it while it could be.
    pub fn closed(&self) -> bool {
        self.closing.load(Ordering::Relaxed)
    }

    pub fn failed(&self, reason: Reason) {
        self.tell(Command::Failed(reason));
    }

    pub fn again(&self) {
        self.tell(Command::Again);
    }

    /// Finishes, and waits for the window to have gone.
    pub fn arrived(mut self) {
        self.tell(Command::Arrived);
        self.join();
    }

    fn join(&mut self) {
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

impl Drop for Window {
    fn drop(&mut self) {
        if self.thread.is_some() {
            self.tell(Command::Leave);
            self.join();
        }
    }
}

/// What a message leads to that Windows answers with messages of its own: done once nothing here
/// is borrowed.
enum After {
    Drag,
    Pick,
    Visit,
    Minimize,
    Destroy,
}

enum Ending {
    No,
    /// The light runs to the end first.
    Arriving,
    Spreading(f32),
    Fading(f32),
}

struct Screen {
    window: HWND,
    setup: Setup,
    program: Option<PathBuf>,
    face: Face,
    stage: Stage,
    focus: Option<Id>,
    /// Whether the window has said its first words (`GREET`).
    greeted: bool,
    /// Whether the keyboard has been used, which is when the focus shows.
    keys: bool,
    touch: Touch,
    letters: Option<Letters>,
    factory: ID2D1Factory1,
    canvas: Option<(ID2D1HwndRenderTarget, Pen, Kit)>,
    system: Option<System>,
    border: bool,
    scale: f32,
    last: Instant,
    dirty: bool,
    asleep: bool,
    ending: Ending,
    commands: Receiver<Command>,
    answers: Sender<Answer>,
    closing: Arc<AtomicBool>,
    root: ComObject<Root>,
    seen: Arc<Mutex<Seen>>,
    taskbar: Option<ITaskbarList3>,
    percent: u32,
}

thread_local! {
    static SCREEN: RefCell<Option<Screen>> = const { RefCell::new(None) };
    /// Beside the screen, not in it: Narrator can ask in the middle of anything.
    static ROOT: RefCell<Option<IRawElementProviderSimple>> = const { RefCell::new(None) };
}

/// The screen, unless it is being used further up: a message Windows sent in the middle of a call.
fn with<T>(act: impl FnOnce(&mut Screen) -> T) -> Option<T> {
    SCREEN.with(|screen| screen.try_borrow_mut().ok()?.as_mut().map(act))
}

fn run(
    setup: Setup,
    program: Option<PathBuf>,
    alone: bool,
    commands: Receiver<Command>,
    answers: Sender<Answer>,
    closing: Arc<AtomicBool>,
    ready: Sender<Option<isize>>,
) {
    unsafe {
        // The installer is a program from before screens had scales; this thread knows them.
        SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let com = CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE).is_ok();
        match create(setup, program, alone, commands, answers, closing) {
            Ok(window) => {
                let _ = ready.send(Some(window.0 as isize));
                pump();
                let _ = UiaReturnRawElementProvider(
                    window,
                    WPARAM(0),
                    LPARAM(0),
                    None::<&IRawElementProviderSimple>,
                );
            }
            Err(_) => {
                let _ = ready.send(None);
            }
        }
        // Everything COM made goes before COM does.
        let screen = SCREEN.with(|screen| screen.borrow_mut().take());
        if let Some(root) = ROOT.with(|root| root.borrow_mut().take()) {
            let _ = UiaDisconnectProvider(&root);
        }
        drop(screen);
        let _ = UnregisterClassW(CLASS, GetModuleHandleW(None).ok().map(Into::into));
        if com {
            CoUninitialize();
        }
    }
}

const CLASS: PCWSTR = w!("SaveStateSetup");

unsafe fn create(
    setup: Setup,
    program: Option<PathBuf>,
    alone: bool,
    commands: Receiver<Command>,
    answers: Sender<Answer>,
    closing: Arc<AtomicBool>,
) -> Result<HWND> {
    unsafe {
        let module: HINSTANCE = GetModuleHandleW(None)?.into();
        let (mut large, mut small) = (HICON::default(), HICON::default());
        if let Ok(own) = std::env::current_exe() {
            ExtractIconExW(&HSTRING::from(own.as_path()), 0, Some(&mut large), Some(&mut small), 1);
        }
        RegisterClassExW(&WNDCLASSEXW {
            cbSize: size_of::<WNDCLASSEXW>() as u32,
            lpfnWndProc: Some(procedure),
            hInstance: module,
            hIcon: large,
            hIconSm: small,
            hCursor: LoadCursorW(None, IDC_ARROW)?,
            lpszClassName: CLASS,
            ..Default::default()
        });
        // A caption and a menu, though neither is drawn: they give it its shadow, its round corners,
        // its place in the taskbar and Windows' own way of minimizing.
        let style = WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX | WS_CLIPCHILDREN;
        let name = HSTRING::from(setup.words.window);
        let (at, of) = place();
        let window = CreateWindowExW(
            WS_EX_APPWINDOW,
            CLASS,
            &name,
            style,
            at.x,
            at.y,
            WIDTH as i32,
            HEIGHT as i32,
            None,
            None,
            Some(module),
            None,
        )?;
        // It is born on its screen, which now gives its scale; then it takes its size there.
        let scale = scale_there(window, GetDpiForWindow(window));
        let (w, h) = size_at(scale);
        let (x, y) = match of {
            Some(area) => (area.left + (area.right - area.left - w) / 2, area.top + (area.bottom - area.top - h) / 2),
            None => (at.x, at.y),
        };
        let flags = SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED;
        SetWindowPos(window, None, x, y, w, h, flags)?;
        let _ = DwmExtendFrameIntoClientArea(
            window,
            &MARGINS { cxLeftWidth: 0, cxRightWidth: 0, cyTopHeight: 0, cyBottomHeight: 1 },
        );
        let dark = BOOL::from(true);
        let _ = DwmSetWindowAttribute(window, DWMWA_USE_IMMERSIVE_DARK_MODE, (&raw const dark).cast(), 4);
        let (border, round) = (0x0038_2b26u32, DWMWCP_ROUND);
        let border = DwmSetWindowAttribute(window, DWMWA_BORDER_COLOR, (&raw const border).cast(), 4).is_err();
        let _ = DwmSetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE, (&raw const round).cast(), 4);

        let system = high_contrast().then(system_colors);
        let manner = Manner { still: !animated(), contrast: system.is_some(), paused: false };
        let face = if alone {
            Face::Work { doing: setup.doing(), step: Step::Files, alone: true }
        } else {
            Face::Ask { refused: None }
        };
        let (root, seen) = Root::create(Seen {
            window,
            scale,
            name: setup.words.window.into(),
            items: Vec::new(),
            focus: None,
            percent: 0,
        });
        ROOT.with(|own| *own.borrow_mut() = Some(root.to_interface()));
        let mut cues = BOOL::default();
        let _ = SystemParametersInfoW(
            SPI_GETKEYBOARDCUES,
            0,
            Some((&raw mut cues).cast()),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
        );
        let mut screen = Screen {
            window,
            setup,
            program,
            face: face.clone(),
            stage: Stage::new(manner, alone),
            focus: None,
            greeted: false,
            keys: cues.as_bool(),
            touch: Touch::default(),
            letters: None,
            factory: D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)?,
            canvas: None,
            system,
            border,
            scale,
            last: Instant::now(),
            dirty: true,
            asleep: false,
            ending: Ending::No,
            commands,
            answers,
            closing,
            root,
            seen,
            taskbar: CoCreateInstance(&TaskbarList, None, CLSCTX_INPROC_SERVER).ok(),
            percent: 0,
        };
        screen.letters = Some(Letters::new()?);
        screen.show(face);
        // The first picture is there before the window is, so it never opens blank.
        screen.paint()?;
        screen.last = Instant::now();
        SCREEN.with(|own| *own.borrow_mut() = Some(screen));
        // The first call does what the program was started with; one started hidden would wait for a
        // press on a window nobody sees.
        for _ in 0..2 {
            let _ = ShowWindow(window, SW_SHOWNORMAL);
        }
        let _ = SetForegroundWindow(window);
        let _ = SetFocus(Some(window));
        SetTimer(Some(window), GREET, GREET_IN, None);
        Ok(window)
    }
}

/// Where the window goes: where the one before it was, or the middle of the screen the pointer is
/// on, whose free area comes along.
unsafe fn place() -> (POINT, Option<RECT>) {
    if let Some(at) = std::env::var(PLACE).ok().and_then(|at| {
        let (x, y) = at.split_once(',')?;
        Some(POINT { x: x.parse().ok()?, y: y.parse().ok()? })
    }) {
        return (at, None);
    }
    unsafe {
        let mut pointer = POINT::default();
        let _ = GetCursorPos(&mut pointer);
        let area = area_of(MonitorFromPoint(pointer, MONITOR_DEFAULTTONEAREST));
        (POINT { x: area.left + 1, y: area.top + 1 }, Some(area))
    }
}

fn animated() -> bool {
    let mut on = BOOL::from(true);
    let _ = unsafe {
        SystemParametersInfoW(
            SPI_GETCLIENTAREAANIMATION,
            0,
            Some((&raw mut on).cast()),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
        )
    };
    on.as_bool()
}

fn high_contrast() -> bool {
    let mut contrast =
        HIGHCONTRASTW { cbSize: size_of::<HIGHCONTRASTW>() as u32, ..Default::default() };
    let read = unsafe {
        SystemParametersInfoW(
            SPI_GETHIGHCONTRAST,
            contrast.cbSize,
            Some((&raw mut contrast).cast()),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
        )
    };
    read.is_ok() && contrast.dwFlags.contains(HCF_HIGHCONTRASTON)
}

fn system_colors() -> System {
    let color = |index| {
        let value = unsafe { GetSysColor(index) };
        let part = |shift: u32| ((value >> shift) & 255) as f32 / 255.0;
        Color(part(0), part(8), part(16))
    };
    System {
        window: color(COLOR_WINDOW),
        text: color(COLOR_WINDOWTEXT),
        gray: color(COLOR_GRAYTEXT),
        link: color(COLOR_HOTLIGHT),
        button: color(COLOR_BTNFACE),
        button_text: color(COLOR_BTNTEXT),
        highlight: color(COLOR_HIGHLIGHT),
        highlight_text: color(COLOR_HIGHLIGHTTEXT),
    }
}

unsafe fn pump() {
    unsafe {
        let mut message = MSG::default();
        loop {
            while PeekMessageW(&mut message, None, 0, 0, PM_REMOVE).as_bool() {
                if message.message == WM_QUIT {
                    return;
                }
                let _ = TranslateMessage(&message);
                DispatchMessageW(&message);
            }
            let wait = beat();
            MsgWaitForMultipleObjectsEx(None, wait, QS_ALLINPUT, MWMO_INPUTAVAILABLE);
        }
    }
}

/// One turn: what the installer said, then a frame. Answers how long to wait, in ms, for the next.
fn beat() -> u32 {
    let mut after = Vec::new();
    let wait = with(|screen| {
        screen.listen();
        screen.turn(&mut after)
    });
    after.into_iter().for_each(act);
    wait.unwrap_or(10)
}

fn act(after: After) {
    let Some(window) = with(|screen| screen.window) else { return };
    unsafe {
        match after {
            After::Drag => {
                let _ = ReleaseCapture();
                SendMessageW(window, WM_NCLBUTTONDOWN, Some(WPARAM(HTCAPTION as usize)), None);
            }
            After::Pick => {
                SetTimer(Some(window), BUSY, 33, None);
                let chosen = pick(window);
                let _ = KillTimer(Some(window), BUSY);
                if let Some(chosen) = chosen {
                    with(|screen| screen.chose(chosen));
                }
            }
            After::Visit => {
                ShellExecuteW(Some(window), w!("open"), &HSTRING::from(WEBVIEW2), None, None, SW_SHOWNORMAL);
            }
            After::Minimize => {
                let _ = ShowWindow(window, SW_MINIMIZE);
            }
            After::Destroy => {
                let _ = DestroyWindow(window);
            }
        }
    }
}

/// Windows' own folder picker.
unsafe fn pick(window: HWND) -> Option<PathBuf> {
    let (title, start) = with(|screen| {
        let folder = &screen.setup.folder;
        let start = folder.ancestors().skip(1).find(|path| path.is_dir()).map(PathBuf::from);
        (screen.setup.words.picker, start)
    })?;
    unsafe {
        let picker: IFileOpenDialog =
            CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER).ok()?;
        picker.SetOptions(picker.GetOptions().ok()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM).ok()?;
        picker.SetTitle(&HSTRING::from(title)).ok()?;
        if let Some(start) = start
            && let Ok(item) = SHCreateItemFromParsingName::<_, _, IShellItem>(&HSTRING::from(start.as_path()), None)
        {
            let _ = picker.SetFolder(&item);
        }
        // Called off: an error like any other, and nothing changes.
        picker.Show(Some(window)).ok()?;
        let name = picker.GetResult().ok()?.GetDisplayName(SIGDN_FILESYSPATH).ok()?;
        let path = name.to_string().ok().map(PathBuf::from);
        CoTaskMemFree(Some(name.0.cast()));
        path
    }
}

impl Screen {
    /// What the installer has said since.
    fn listen(&mut self) {
        while let Ok(command) = self.commands.try_recv() {
            match command {
                Command::Step(step, progress) => {
                    let (doing, alone) = match self.face {
                        Face::Work { doing, alone, .. } => (doing, alone),
                        _ => (self.setup.doing(), false),
                    };
                    self.stage.progress(progress);
                    let face = Face::Work { doing, step, alone };
                    if face != self.face {
                        self.show(face);
                    }
                }
                Command::Failed(reason) => {
                    let doing = match self.face {
                        Face::Work { doing, .. } => doing,
                        _ => self.setup.doing(),
                    };
                    self.show(Face::Failed { doing, reason });
                    let _ = unsafe { FlashWindow(self.window, true) };
                }
                Command::Arrived => {
                    self.stage.arrive();
                    self.ending = Ending::Arriving;
                    // Over Save State's own window at once, until it uncovers it: never behind it first.
                    let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
                    let _ = unsafe { SetWindowPos(self.window, Some(HWND_TOPMOST), 0, 0, 0, 0, flags) };
                }
                Command::Again => {
                    let doing = match self.face {
                        Face::Failed { doing, .. } => doing,
                        _ => self.setup.doing(),
                    };
                    self.stage = Stage::new(self.stage.manner, true);
                    self.show(Face::Work { doing, step: Step::Files, alone: true });
                    self.stage.settle_words();
                }
                // Closed by the person, it is leaving already.
                Command::Leave if matches!(self.ending, Ending::No) => {
                    self.ending = Ending::Fading(0.0);
                }
                Command::Leave => {}
            }
            self.dirty = true;
        }
    }

    /// Goes to a state: its elements, its light, where the focus is and what is said.
    fn show(&mut self, face: Face) {
        let Some(letters) = self.canvas.as_ref().map(|(_, _, kit)| &kit.letters).or(self.letters.as_ref())
        else {
            return;
        };
        let items = items(&self.setup, &face, self.stage.manner, letters);
        self.stage.show(items.clone(), step_only(&self.face, &face));
        match &face {
            Face::Work { step, .. } => {
                self.stage.work();
                self.stage.step(*step);
            }
            Face::Failed { .. } if !matches!(self.face, Face::Failed { .. }) => self.stage.fail(),
            _ => {}
        }
        let kind = |face: &Face| (std::mem::discriminant(face), matches!(face, Face::Ask { refused: Some(_) }));
        let another = kind(&face) != kind(&self.face) || self.focus.is_none();
        if another {
            self.focus = first_focus(&face);
        }
        // Chosen before this too, as after the folder picker: whoever listens has to know of it.
        let told = self.seen.lock().unwrap_or_else(|broken| broken.into_inner()).focus;
        let moved = another || told != self.focus;
        // The same state with a button's name changed, or the folder, is not said over again.
        let news = face != self.face;
        self.face = face;
        self.tell_apart(items);
        // The focus first: moving it would cut short what is said.
        if moved {
            self.tell_focus();
        }
        // Until the window has said its first words, what it says would be lost: they will be of now.
        if news && self.greeted {
            self.speak();
        }
        unsafe {
            let close = if can_close(&self.face) { MF_ENABLED } else { MF_GRAYED };
            let _ = EnableMenuItem(GetSystemMenu(self.window, false), SC_CLOSE, MF_BYCOMMAND | close);
        }
        self.taskbar();
        self.dirty = true;
    }

    /// Says what the state is, to who can't see it.
    fn speak(&self) {
        let said = {
            let seen = self.seen.lock().unwrap_or_else(|broken| broken.into_inner());
            let spoken =
                |id| seen.items.iter().find(|item| item.id == id).map(|item| item.name().to_owned());
            match &self.face {
                Face::Ask { refused: Some(_) } => spoken(Id::Line).map(|line| (line, true)),
                Face::Work { .. } => spoken(Id::Step).map(|step| {
                    let note = spoken(Id::Note).map(|note| format!(". {note}")).unwrap_or_default();
                    (step + &note, false)
                }),
                Face::Failed { .. } => {
                    let reason = spoken(Id::Reason).unwrap_or_default();
                    spoken(Id::Title).map(|title| (format!("{title}. {reason}"), true))
                }
                Face::Ask { .. } => None,
            }
        };
        if let Some((words, at_once)) = said {
            access::announce(&self.root, &words, at_once);
        }
    }

    /// The same state with other facts: the folder, or whether the app is open.
    fn refresh(&mut self) {
        self.show(self.face.clone());
    }

    fn tell_apart(&mut self, items: Vec<Item>) {
        let mut seen = self.seen.lock().unwrap_or_else(|broken| broken.into_inner());
        let others = !seen.items.iter().map(|item| item.id).eq(items.iter().map(|item| item.id));
        seen.items = items;
        seen.focus = self.focus;
        seen.scale = self.scale;
        // Whoever listens may ask at once, which needs this.
        drop(seen);
        if others {
            access::rebuilt(&self.root);
        }
    }

    fn tell_focus(&mut self) {
        self.seen.lock().unwrap_or_else(|broken| broken.into_inner()).focus = self.focus;
        if let Some(id) = self.focus {
            access::focused(&self.root, id);
        }
        self.dirty = true;
    }

    fn taskbar(&self) {
        let Some(taskbar) = &self.taskbar else { return };
        unsafe {
            let _ = match &self.face {
                Face::Ask { .. } => taskbar.SetProgressState(self.window, TBPF_NOPROGRESS),
                Face::Work { step: Step::InstallingWebview, .. } => {
                    taskbar.SetProgressState(self.window, TBPF_INDETERMINATE)
                }
                Face::Work { .. } => taskbar
                    .SetProgressState(self.window, TBPF_NORMAL)
                    .and_then(|()| taskbar.SetProgressValue(self.window, u64::from(self.percent), 100)),
                Face::Failed { .. } => taskbar
                    .SetProgressValue(self.window, 100, 100)
                    .and_then(|()| taskbar.SetProgressState(self.window, TBPF_ERROR)),
            };
        }
    }

    /// Moves time on, draws if there is anything new, and answers how long to wait.
    fn turn(&mut self, after: &mut Vec<After>) -> u32 {
        const FOR_EVER: u32 = u32::MAX;
        let pace = self.stage.pace();
        let ending = !matches!(self.ending, Ending::No);
        let elapsed = self.last.elapsed();
        let every = match pace {
            Pace::Full => 7,
            _ if ending => 7,
            Pace::Rest => 33,
            Pace::Still if self.dirty => 0,
            Pace::Still => {
                self.asleep = true;
                return FOR_EVER;
            }
        };
        let since = elapsed.as_millis() as u32;
        // A pointer that moves changes what is lit at once, but not more often than a screen shows.
        let due = if self.dirty { every.min(7) } else { every };
        if since < due {
            return due - since;
        }
        self.last = Instant::now();
        let ms = if std::mem::take(&mut self.asleep) { 0.0 } else { elapsed.as_secs_f32() * 1000.0 };
        self.stage.tick(ms.min(100.0));
        self.end(ms.min(100.0), after);
        if self.stage.percent() != self.percent {
            let before = std::mem::replace(&mut self.percent, self.stage.percent());
            self.seen.lock().unwrap_or_else(|broken| broken.into_inner()).percent = self.percent;
            if matches!(self.face, Face::Work { .. }) {
                self.taskbar();
                // Ten times in all: each one may be read out.
                if before / 10 != self.percent / 10 {
                    access::progressed(&self.root, before, self.percent);
                }
            }
        }
        self.dirty = false;
        if unsafe { IsIconic(self.window) }.as_bool() {
            return 100;
        }
        match self.paint() {
            // Drawn on time with the screen, which `EndDraw` waited for.
            Ok(true) => 1,
            // Covered whole: there is nobody to draw for.
            Ok(false) => 100,
            Err(_) => {
                // The screen's driver was changed or restarted: all of it is made again.
                self.unmake();
                self.dirty = true;
                100
            }
        }
    }

    fn end(&mut self, ms: f32, after: &mut Vec<After>) {
        let hidden = unsafe { IsIconic(self.window) }.as_bool();
        self.ending = match std::mem::replace(&mut self.ending, Ending::No) {
            Ending::No => return,
            _ if hidden => {
                after.push(After::Destroy);
                Ending::Fading(FADE)
            }
            Ending::Arriving if self.stage.full() => {
                self.stage.finish();
                Ending::Spreading(0.0)
            }
            Ending::Spreading(t) if t >= FINISH || self.stage.manner.still => Ending::Fading(0.0),
            Ending::Spreading(t) => Ending::Spreading(t + ms),
            Ending::Fading(t) if t >= FADE => {
                after.push(After::Destroy);
                Ending::Fading(t)
            }
            Ending::Fading(t) => {
                unsafe {
                    if t == 0.0 {
                        let style = GetWindowLongW(self.window, GWL_EXSTYLE);
                        SetWindowLongW(self.window, GWL_EXSTYLE, style | WS_EX_LAYERED.0 as i32);
                    }
                    let left = 1.0 - crate::motion::leave((t + ms) / FADE);
                    let alpha = (left * 255.0) as u8;
                    let _ = SetLayeredWindowAttributes(self.window, COLORREF(0), alpha, LWA_ALPHA);
                }
                Ending::Fading(t + ms)
            }
            waiting => waiting,
        };
    }

    /// Draws a frame; false when the window can't be seen.
    fn paint(&mut self) -> Result<bool> {
        unsafe {
            if self.canvas.is_none() {
                self.canvas = Some(self.make()?);
            }
            let Some((target, pen, kit)) = &self.canvas else { return Ok(false) };
            if target.CheckWindowState().contains(D2D1_WINDOW_STATE_OCCLUDED) {
                return Ok(false);
            }
            let touch = Touch { focus: self.focus.filter(|_| self.keys), ..self.touch };
            pen.target.BeginDraw();
            let drawn = draw(pen, kit, &self.stage, touch, self.system.as_ref());
            pen.target.EndDraw(None, None)?;
            drawn?;
            Ok(true)
        }
    }

    /// Lets go of what belongs to one screen's scale and driver. The typefaces belong to neither.
    fn unmake(&mut self) {
        if let Some((_, _, kit)) = self.canvas.take() {
            self.letters = Some(kit.letters);
        }
    }

    unsafe fn make(&mut self) -> Result<(ID2D1HwndRenderTarget, Pen, Kit)> {
        unsafe {
            let dpi = 96.0 * self.scale;
            let mut size = RECT::default();
            GetClientRect(self.window, &mut size)?;
            let target = self.factory.CreateHwndRenderTarget(
                // With an alpha: without one the line of glass under the window's last row shows.
                &D2D1_RENDER_TARGET_PROPERTIES {
                    pixelFormat: bitmap_properties(dpi).pixelFormat,
                    dpiX: dpi,
                    dpiY: dpi,
                    ..Default::default()
                },
                &D2D1_HWND_RENDER_TARGET_PROPERTIES {
                    hwnd: self.window,
                    pixelSize: D2D_SIZE_U { width: size.right as u32, height: size.bottom as u32 },
                    ..Default::default()
                },
            )?;
            // The words fade and rise over a picture, which colored edges would show on.
            target.SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
            let pen = Pen::new(&self.factory, target.cast()?)?;
            // Without the scene the window still works; without the words it doesn't.
            let shelf = if self.system.is_none() { Shelf::new(&pen).ok() } else { None };
            let letters = match self.letters.take() {
                Some(letters) => letters,
                None => Letters::new()?,
            };
            Ok((target, pen, Kit { letters, shelf, border: self.border }))
        }
    }

    fn at(&self, l: LPARAM) -> (f32, f32) {
        let x = (l.0 & 0xffff) as i16 as f32;
        let y = ((l.0 >> 16) & 0xffff) as i16 as f32;
        (x / self.scale, y / self.scale)
    }

    fn items(&self) -> impl DoubleEndedIterator<Item = &Item> {
        self.stage.cast.iter().filter(|actor| !actor.going()).map(|actor| &actor.item)
    }

    /// What can be pressed at a point. A small icon's target is all of its box.
    fn under(&self, x: f32, y: f32) -> Option<Id> {
        self.items()
            .find(|item| item.look.pressed() && item.enabled && item.rect.holds(x, y))
            .map(|item| item.id)
    }

    fn look(&self, id: Id) -> Option<Look> {
        self.items().find(|item| item.id == id).map(|item| item.look)
    }

    fn press(&mut self, id: Id) -> Option<After> {
        if !self.items().any(|item| item.id == id && item.enabled) || !matches!(self.ending, Ending::No) {
            return None;
        }
        self.dirty = true;
        match (id, self.setup.offer()) {
            (Id::Main, Offer::Same | Offer::Newer) => {
                self.show(Face::Work { doing: self.setup.doing(), step: Step::Opening, alone: false });
                let _ = self.answers.send(Answer::Open);
            }
            (Id::Main, offer) => {
                // Only a new folder can be a wrong one: what is there already was written before.
                let chosen = self.chosen();
                if offer == Offer::Install
                    && let Err(refused) = check(&self.setup.folder, &chosen, self.setup.needs)
                {
                    self.show(Face::Ask { refused: Some(refused) });
                    return None;
                }
                self.install();
            }
            (Id::Link, Offer::Same) => self.install(),
            (Id::Link, _) => return Some(After::Pick),
            (Id::Again, _) => {
                let _ = self.answers.send(Answer::Again);
            }
            (Id::Get, _) => return Some(After::Visit),
            (Id::Pause, _) => {
                let words = self.setup.words;
                let paused = !self.stage.manner.paused;
                self.stage.manner.paused = paused;
                self.refresh();
                let (from, to) =
                    if paused { (words.pause, words.resume) } else { (words.resume, words.pause) };
                access::renamed(&self.root, Id::Pause, from, to);
            }
            (Id::Minimize, _) => return Some(After::Minimize),
            (Id::Close | Id::Leave, _) => self.close(),
            _ => {}
        }
        None
    }

    fn install(&mut self) {
        self.show(Face::Work { doing: self.setup.doing(), step: Step::Files, alone: false });
        let _ = self.answers.send(Answer::Install(self.setup.folder.clone()));
    }

    /// The folder as the person knows it: without the one of the app's own name.
    fn chosen(&self) -> PathBuf {
        let folder = &self.setup.folder;
        folder.parent().map_or_else(|| folder.clone(), PathBuf::from)
    }

    fn chose(&mut self, chosen: PathBuf) {
        self.setup.folder = inside(&chosen);
        let refused = check(&self.setup.folder, &chosen, self.setup.needs).err();
        self.focus = Some(if refused.is_some() { Id::Link } else { Id::Main });
        // The same refusal again is still news to who chose again.
        let again = self.face == Face::Ask { refused: refused.clone() };
        self.show(Face::Ask { refused });
        if again {
            self.speak();
        }
    }

    fn close(&mut self) {
        if can_close(&self.face) && matches!(self.ending, Ending::No) {
            self.closing.store(true, Ordering::Relaxed);
            let _ = self.answers.send(Answer::Close);
            self.ending = Ending::Fading(0.0);
            self.dirty = true;
        }
    }

    /// The focus goes to the next element that takes it, or the one before, around the window.
    fn walk(&mut self, back: bool) {
        // Tab goes through them as they are read, not as they came to the window.
        let order = [Id::Main, Id::Again, Id::Leave, Id::Link, Id::Get, Id::Pause, Id::Minimize, Id::Close];
        let stops: Vec<Id> = order
            .into_iter()
            .filter(|id| self.items().any(|item| item.id == *id && item.enabled))
            .collect();
        let now = self.focus.and_then(|id| stops.iter().position(|stop| *stop == id));
        let next = match (now, back) {
            (Some(now), false) => (now + 1) % stops.len(),
            (Some(now), true) => (now + stops.len() - 1) % stops.len(),
            (None, false) => 0,
            (None, true) => stops.len().saturating_sub(1),
        };
        self.focus = stops.get(next).copied();
        self.tell_focus();
    }

    fn key(&mut self, key: VIRTUAL_KEY, repeated: bool) -> Option<After> {
        match key {
            VK_TAB => {
                let back = unsafe { GetKeyState(VK_SHIFT.0.into()) } < 0;
                self.keys = true;
                self.walk(back);
                self.dirty = true;
            }
            VK_RETURN if !repeated => {
                let id = self.focus.or(main_button(&self.face))?;
                return self.press(id);
            }
            VK_SPACE if !repeated => return self.press(self.focus?),
            VK_ESCAPE if !repeated => self.close(),
            _ => {}
        }
        None
    }

    /// Windows' settings changed: its colors, whether things move, or how large they are. Answers with
    /// the window's new size, if it has one.
    fn settle(&mut self) -> Option<(i32, i32)> {
        let scale = unsafe { scale_there(self.window, GetDpiForWindow(self.window)) };
        // Out of sight it keeps the size it comes back with, and changes then.
        let resized = scale != self.scale && !unsafe { IsIconic(self.window) }.as_bool();
        if resized {
            self.rescale(scale);
        }
        let system = high_contrast().then(system_colors);
        let manner = Manner {
            still: !animated(),
            contrast: system.is_some(),
            paused: self.stage.manner.paused,
        };
        if system.is_some() || self.system.is_some() || manner != self.stage.manner {
            if system.is_some() != self.system.is_some() {
                self.unmake();
            }
            self.system = system;
            self.stage.manner = manner;
            self.refresh();
        }
        resized.then(|| size_at(scale))
    }

    fn rescale(&mut self, scale: f32) {
        self.scale = scale;
        self.unmake();
        self.refresh();
    }
}

/// Takes Windows' settings as they are now, and the size they give the window.
fn settle(window: HWND) {
    if let Some((width, height)) = with(Screen::settle).flatten() {
        // From its middle, and whole on the screen.
        unsafe {
            let mut now = RECT::default();
            let _ = GetWindowRect(window, &mut now);
            let area = area_of(MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST));
            let x = (now.left + now.right - width) / 2;
            let y = (now.top + now.bottom - height) / 2;
            let x = x.min(area.right - width).max(area.left);
            let y = y.min(area.bottom - height).max(area.top);
            let flags = SWP_NOZORDER | SWP_NOACTIVATE;
            let _ = SetWindowPos(window, None, x, y, width, height, flags);
        }
    }
}

unsafe extern "system" fn procedure(window: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    const DONE: LRESULT = LRESULT(0);
    let otherwise = || unsafe { DefWindowProcW(window, message, w, l) };
    let then = |after: Option<Option<After>>| {
        if let Some(after) = after.flatten() {
            act(after);
        }
        DONE
    };
    match message {
        // All of the window is ours to draw, its caption too.
        WM_NCCALCSIZE if w.0 != 0 => DONE,
        // Without this Windows draws its own caption over it when it loses the focus.
        WM_NCACTIVATE => unsafe { DefWindowProcW(window, message, w, LPARAM(-1)) },
        WM_NCHITTEST => LRESULT(HTCLIENT as isize),
        WM_ERASEBKGND => LRESULT(1),
        WM_PAINT => {
            let _ = unsafe { ValidateRect(Some(window), None) };
            with(|screen| screen.dirty = true);
            DONE
        }
        WAKE => DONE,
        WM_ENTERSIZEMOVE => {
            unsafe { SetTimer(Some(window), BUSY, 16, None) };
            DONE
        }
        WM_EXITSIZEMOVE => {
            let _ = unsafe { KillTimer(Some(window), BUSY) };
            DONE
        }
        WM_TIMER if w.0 == GREET => {
            let _ = unsafe { KillTimer(Some(window), GREET) };
            with(|screen| {
                screen.greeted = true;
                screen.speak();
            });
            DONE
        }
        WM_TIMER => {
            beat();
            DONE
        }
        WM_GETOBJECT if l.0 as i32 == UiaRootObjectId => {
            match ROOT.with(|root| root.borrow().clone()) {
                Some(root) => unsafe { UiaReturnRawElementProvider(window, w, l, &root) },
                None => otherwise(),
            }
        }
        WM_DPICHANGED => {
            let to = unsafe { *(l.0 as *const RECT) };
            let scale = unsafe { scale_there(window, (w.0 & 0xffff) as u32) };
            with(|screen| screen.rescale(scale));
            let (width, height) = size_at(scale);
            let flags = SWP_NOZORDER | SWP_NOACTIVATE;
            let _ = unsafe { SetWindowPos(window, None, to.left, to.top, width, height, flags) };
            DONE
        }
        WM_GETDPISCALEDSIZE => {
            // Its size is the picture's, with nothing around it for Windows to add.
            let (cx, cy) = size_at(unsafe { scale_there(window, w.0 as u32) });
            unsafe { *(l.0 as *mut SIZE) = SIZE { cx, cy } };
            LRESULT(1)
        }
        WM_SETTINGCHANGE | WM_SYSCOLORCHANGE | WM_THEMECHANGED => {
            settle(window);
            otherwise()
        }
        WM_SIZE if w.0 as u32 == SIZE_RESTORED => {
            settle(window);
            otherwise()
        }
        // The window opening, or coming back to it: Narrator is told which element has the focus, and
        // not only which window.
        WM_SETFOCUS => {
            with(Screen::tell_focus);
            DONE
        }
        WM_ACTIVATE => {
            with(|screen| {
                // The app may have been closed, or opened, since this window was last looked at.
                let open = screen.program.as_deref().is_some_and(|program| !app::running(program).is_empty());
                if open != screen.setup.open && matches!(screen.face, Face::Ask { refused: None }) {
                    screen.setup.open = open;
                    screen.refresh();
                }
            });
            otherwise()
        }
        WM_MOUSEMOVE => {
            with(|screen| {
                let (x, y) = screen.at(l);
                let over = screen.under(x, y);
                screen.stage.point(if over.is_none() { game_at(x, y) } else { None });
                if over != screen.touch.over {
                    screen.touch.over = over;
                    screen.dirty = true;
                }
                let mut leaving = TRACKMOUSEEVENT {
                    cbSize: size_of::<TRACKMOUSEEVENT>() as u32,
                    dwFlags: TME_LEAVE,
                    hwndTrack: screen.window,
                    dwHoverTime: 0,
                };
                let _ = unsafe { TrackMouseEvent(&mut leaving) };
            });
            DONE
        }
        WM_MOUSELEAVE => {
            with(|screen| {
                screen.touch.over = None;
                screen.stage.point(None);
                screen.dirty = true;
            });
            DONE
        }
        WM_LBUTTONDOWN => {
            let after = with(|screen| {
                let (x, y) = screen.at(l);
                let Some(id) = screen.under(x, y) else { return Some(After::Drag) };
                screen.touch.down = Some(id);
                screen.touch.over = Some(id);
                screen.keys = false;
                if !matches!(id, Id::Minimize | Id::Close) {
                    screen.focus = Some(id);
                    screen.tell_focus();
                }
                screen.dirty = true;
                unsafe { SetCapture(screen.window) };
                None
            });
            then(after)
        }
        WM_LBUTTONUP => {
            let after = with(|screen| {
                let down = screen.touch.down.take();
                screen.dirty = true;
                let (x, y) = screen.at(l);
                let over = screen.under(x, y);
                down.filter(|_| down == over)
            });
            let _ = unsafe { ReleaseCapture() };
            then(after.map(|id| with(|screen| screen.press(id?)).flatten()))
        }
        WM_CAPTURECHANGED => {
            with(|screen| {
                screen.touch.down = None;
                screen.dirty = true;
            });
            DONE
        }
        WM_SETCURSOR => {
            let link = with(|screen| screen.touch.over.and_then(|id| screen.look(id)) == Some(Look::Link));
            let cursor = if link == Some(true) { IDC_HAND } else { IDC_ARROW };
            unsafe { SetCursor(LoadCursorW(None, cursor).ok()) };
            LRESULT(1)
        }
        WM_KEYDOWN => {
            let repeated = l.0 & (1 << 30) != 0;
            then(with(|screen| screen.key(VIRTUAL_KEY(w.0 as u16), repeated)))
        }
        access::PRESS => then(with(|screen| {
            let id = screen.items().map(|item| item.id).find(|id| *id as usize == w.0)?;
            screen.press(id)
        })),
        access::FOCUS => {
            with(|screen| {
                let stop = |item: &&Item| item.id as usize == w.0 && item.look.pressed() && item.enabled;
                let id = screen.items().find(stop).map(|item| item.id);
                if id.is_some() {
                    screen.focus = id;
                    screen.keys = true;
                    screen.tell_focus();
                }
            });
            DONE
        }
        // Alt+F4, the taskbar, and Windows shutting down.
        WM_CLOSE => {
            with(Screen::close);
            DONE
        }
        WM_DESTROY => {
            unsafe { PostQuitMessage(0) };
            DONE
        }
        _ => otherwise(),
    }
}

/// Where the window is, for the one that takes its place.
pub fn position(window: &Window) -> String {
    let mut rect = RECT::default();
    let _ = unsafe { GetWindowRect(HWND(window.handle as *mut _), &mut rect) };
    format!("{},{}", rect.left, rect.top)
}

/// How long a new installer may take to show its window, before this one goes anyway.
pub const TAKES_OVER_IN: Duration = Duration::from_secs(15);


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_grows_with_windows_text_and_never_past_the_screen() {
        let area = |right, bottom| RECT { left: 0, top: 0, right, bottom };
        assert_eq!(fit(96, 1.0, area(1920, 1032)), 1.0);
        assert_eq!(fit(144, 1.0, area(2560, 1392)), 1.5);
        assert_eq!(fit(96, 1.5, area(1920, 1032)), 1.5);
        for (dpi, text, right, bottom) in
            [(144, 1.0, 1366, 696), (192, 1.0, 1920, 984), (96, 2.25, 1280, 680), (240, 2.25, 3840, 2040)]
        {
            let (w, h) = size_at(fit(dpi, text, area(right, bottom)));
            assert!(w < right && h < bottom, "{w}x{h} in {right}x{bottom}");
        }
    }
}
