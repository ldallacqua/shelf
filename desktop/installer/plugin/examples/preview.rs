//! Every state of the installer's window, as a picture, with nothing installed:
//!
//!     cargo run --manifest-path desktop/installer/plugin/Cargo.toml --example preview -- <folder> [scale]

use std::path::{Path, PathBuf};

use savestate::letters::Letters;
use savestate::motion::{Stage, step_only};
use savestate::paint::{Kit, System, Touch, draw};
use savestate::pen::{Pen, rgb};
use savestate::setup::{Doing, Refused, Setup};
use savestate::shelf::Shelf;
use savestate::view::{Face, HEIGHT, Id, Manner, Reason, Step, WIDTH, items};
use savestate::words::{ENGLISH, PORTUGUESE, Words};

use windows::Win32::Foundation::GENERIC_WRITE;
use windows::Win32::Graphics::Direct2D::Common::*;
use windows::Win32::Graphics::Direct2D::*;
use windows::Win32::Graphics::Imaging::*;
use windows::Win32::System::Com::*;
use windows_core::{HSTRING, Interface, Result};

struct Shot {
    name: &'static str,
    installed: Option<&'static str>,
    open: bool,
    folder: &'static str,
    /// The states it goes through, each for so many ms, and the progress in it.
    path: Vec<(Face, f32, f32)>,
    touch: Touch,
    still: bool,
    contrast: bool,
}

const HOME: &str = "C:\\Users\\Someone\\AppData\\Local\\Save State";
const ASK: Face = Face::Ask { refused: None };

fn work(doing: Doing, step: Step) -> Face {
    Face::Work { doing, step, alone: doing == Doing::Updating }
}

fn shots() -> Vec<Shot> {
    let plain = |name, path| Shot {
        name,
        installed: None,
        open: false,
        folder: HOME,
        path,
        touch: Touch::default(),
        still: false,
        contrast: false,
    };
    let refused = |refused| Face::Ask { refused: Some(refused) };
    let long = "D:\\Games\\Launchers and other programs\\Things\\Save State";
    let installing = || work(Doing::Installing, Step::Files);
    let failed = |doing, reason| Face::Failed { doing, reason };
    vec![
        plain("install-entry", vec![(ASK, 420.0, 0.0)]),
        plain("install", vec![(ASK, 3000.0, 0.0)]),
        Shot {
            touch: Touch { over: Some(Id::Main), ..Touch::default() },
            folder: long,
            ..plain("install-hover", vec![(ASK, 5600.0, 0.0)])
        },
        Shot {
            touch: Touch { focus: Some(Id::Link), over: Some(Id::Close), ..Touch::default() },
            ..plain("install-focus", vec![(ASK, 3000.0, 0.0)])
        },
        plain("refused-admin", vec![(refused(Refused::Admin(PathBuf::from("C:\\Program Files"))), 3000.0, 0.0)]),
        plain("refused-write", vec![(refused(Refused::CannotWrite(PathBuf::from(long))), 3000.0, 0.0)]),
        plain("refused-space", vec![(refused(Refused::NoSpace("D".into())), 3000.0, 0.0)]),
        Shot { installed: Some("0.20.0"), ..plain("same", vec![(ASK, 3000.0, 0.0)]) },
        Shot { installed: Some("0.20.0"), open: true, ..plain("same-open", vec![(ASK, 3000.0, 0.0)]) },
        Shot { installed: Some("0.19.1"), open: true, ..plain("older-open", vec![(ASK, 3000.0, 0.0)]) },
        Shot { installed: Some("0.21.0"), ..plain("newer", vec![(ASK, 3000.0, 0.0)]) },
        plain("work-8", vec![(ASK, 1500.0, 0.0), (installing(), 3000.0, 0.08)]),
        plain("work-52", vec![(ASK, 1500.0, 0.0), (installing(), 3000.0, 0.52)]),
        plain("work-change", vec![(ASK, 1500.0, 0.0), (installing(), 60.0, 0.1)]),
        plain(
            "webview-download",
            vec![(ASK, 1500.0, 0.0), (work(Doing::Installing, Step::DownloadingWebview), 3000.0, 0.2)],
        ),
        plain(
            "webview-install",
            vec![(ASK, 1500.0, 0.0), (work(Doing::Installing, Step::InstallingWebview), 3000.0, 0.35)],
        ),
        Shot {
            installed: Some("0.19.1"),
            ..plain("update-closing", vec![(work(Doing::Updating, Step::Closing), 3000.0, 0.0)])
        },
        Shot {
            installed: Some("0.19.1"),
            ..plain("update", vec![(work(Doing::Updating, Step::Files), 3000.0, 0.62)])
        },
        plain("done", vec![(ASK, 1500.0, 0.0), (work(Doing::Installing, Step::Opening), 300.0, 1.0)]),
        plain(
            "failed-download",
            vec![(installing(), 1500.0, 0.2), (failed(Doing::Installing, Reason::Download), 1000.0, 0.0)],
        ),
        Shot {
            touch: Touch { focus: Some(Id::Again), ..Touch::default() },
            ..plain(
                "failed-webview",
                vec![(installing(), 1500.0, 0.35), (failed(Doing::Installing, Reason::Webview), 1000.0, 0.0)],
            )
        },
        Shot {
            folder: long,
            ..plain(
                "failed-files",
                vec![(installing(), 1500.0, 0.6), (failed(Doing::Reinstalling, Reason::Files), 1000.0, 0.0)],
            )
        },
        plain(
            "failed-open",
            vec![(installing(), 1500.0, 0.05), (failed(Doing::Updating, Reason::Open), 1000.0, 0.0)],
        ),
        Shot { still: true, ..plain("still", vec![(ASK, 1000.0, 0.0)]) },
        Shot { still: true, ..plain("still-work", vec![(ASK, 10.0, 0.0), (installing(), 1000.0, 0.52)]) },
        Shot {
            contrast: true,
            touch: Touch { focus: Some(Id::Main), ..Touch::default() },
            ..plain("contrast", vec![(ASK, 1000.0, 0.0)])
        },
        Shot { contrast: true, ..plain("contrast-work", vec![(ASK, 10.0, 0.0), (installing(), 3000.0, 0.52)]) },
    ]
}

const NIGHT: System = System {
    window: rgb(0x000000),
    text: rgb(0xffffff),
    gray: rgb(0xa6a6a6),
    link: rgb(0x8080ff),
    button: rgb(0x000000),
    button_text: rgb(0xffffff),
    highlight: rgb(0xd6b4fd),
    highlight_text: rgb(0x2b2b2b),
};

fn shoot(kit: &Kit, pen: &Pen, words: &'static Words, shot: &Shot) -> Result<()> {
    let setup = Setup {
        words,
        version: "0.20.0".into(),
        installed: shot.installed.map(Into::into),
        folder: PathBuf::from(shot.folder),
        open: shot.open,
        needs: 1,
    };
    let manner = Manner { still: shot.still, contrast: shot.contrast, paused: false };
    let mut stage = Stage::new(manner, matches!(shot.path[0].0, Face::Work { .. }));
    let mut before: Option<&Face> = None;
    for (face, ms, progress) in &shot.path {
        stage.show(
            items(&setup, face, manner, &kit.letters),
            before.is_some_and(|before| step_only(before, face)),
        );
        match face {
            Face::Work { step, .. } => {
                stage.work();
                stage.step(*step);
                stage.progress(*progress);
            }
            Face::Failed { .. } => stage.fail(),
            Face::Ask { .. } => {}
        }
        let mut left = *ms;
        while left > 0.0 {
            stage.tick(left.min(16.0));
            left -= 16.0;
        }
        before = Some(face);
    }
    if shot.name == "done" {
        stage.arrive();
        for _ in 0..130 {
            stage.tick(16.0);
        }
        stage.finish();
        stage.tick(300.0);
    }
    unsafe {
        pen.target.BeginDraw();
        draw(pen, kit, &stage, shot.touch, shot.contrast.then_some(&NIGHT))?;
        pen.target.EndDraw(None, None)
    }
}

fn save(wic: &IWICImagingFactory, bitmap: &IWICBitmap, path: &Path, w: u32, h: u32) -> Result<()> {
    unsafe {
        let stream = wic.CreateStream()?;
        stream.InitializeFromFilename(&HSTRING::from(path), GENERIC_WRITE.0)?;
        let encoder = wic.CreateEncoder(&GUID_ContainerFormatPng, std::ptr::null())?;
        encoder.Initialize(&stream, WICBitmapEncoderNoCache)?;
        let mut frame = None;
        encoder.CreateNewFrame(&mut frame, std::ptr::null_mut())?;
        let frame = frame.unwrap();
        frame.Initialize(None)?;
        frame.SetSize(w, h)?;
        let mut format = GUID_WICPixelFormat24bppBGR;
        frame.SetPixelFormat(&mut format)?;
        frame.WriteSource(bitmap, std::ptr::null())?;
        frame.Commit()?;
        encoder.Commit()
    }
}

fn main() -> Result<()> {
    let mut args = std::env::args().skip(1);
    let folder = PathBuf::from(args.next().expect("a folder to write to"));
    let scale: f32 = args.next().map_or(1.0, |scale| scale.parse().expect("a scale, as 1.5"));
    std::fs::create_dir_all(&folder).unwrap();
    let (w, h) = ((WIDTH * scale) as u32, (HEIGHT * scale) as u32);
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let wic: IWICImagingFactory = CoCreateInstance(&CLSID_WICImagingFactory, None, CLSCTX_INPROC_SERVER)?;
        let bitmap = wic.CreateBitmap(w, h, &GUID_WICPixelFormat32bppPBGRA, WICBitmapCacheOnLoad)?;
        let factory: ID2D1Factory1 = D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)?;
        let properties = D2D1_RENDER_TARGET_PROPERTIES {
            dpiX: 96.0 * scale,
            dpiY: 96.0 * scale,
            pixelFormat: D2D1_PIXEL_FORMAT { alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED, ..Default::default() },
            ..Default::default()
        };
        let target = factory.CreateWicBitmapRenderTarget(&bitmap, &properties)?;
        target.SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
        let pen = Pen::new(&factory, target.cast()?)?;
        let began = std::time::Instant::now();
        let kit = Kit { letters: Letters::new()?, shelf: Some(Shelf::new(&pen)?), border: false };
        println!("made in {:?}; own typefaces: {}", began.elapsed(), kit.letters.own());
        for (language, words) in [("en", &ENGLISH), ("pt", &PORTUGUESE)] {
            for shot in shots() {
                let began = std::time::Instant::now();
                shoot(&kit, &pen, words, &shot)?;
                println!("{language} {}: {:?}", shot.name, began.elapsed());
                save(&wic, &bitmap, &folder.join(format!("{}-{language}.png", shot.name)), w, h)?;
            }
        }
    }
    Ok(())
}
