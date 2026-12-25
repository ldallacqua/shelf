//! The site's own typefaces, carried inside the plugin: the installer runs on computers that don't
//! have them, and nothing is installed for it. Without them, Windows' own.

use std::ffi::c_void;

use windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F;
use windows::Win32::Graphics::Direct2D::D2D1_DRAW_TEXT_OPTIONS_NONE;
use windows::Win32::Graphics::DirectWrite::*;
use windows_core::{HSTRING, IUnknown, Interface, Result, w};

use crate::pen::{Pen, at};
use crate::view::{Look, Measure, Rect};

const FILES: [&[u8]; 5] = [
    include_bytes!("../../fonts/archivo-400.ttf"),
    include_bytes!("../../fonts/archivo-500.ttf"),
    include_bytes!("../../fonts/archivo-600.ttf"),
    include_bytes!("../../fonts/archivo-title.ttf"),
    include_bytes!("../../fonts/martian-mono-500.ttf"),
];

const TEXT: &str = "SaveState Archivo 400";
const LABEL: &str = "SaveState Archivo 500";
const STRONG: &str = "SaveState Archivo 600";
const TITLE: &str = "SaveState Archivo Title";
const MONO: &str = "SaveState Martian Mono";

struct Spec {
    family: &'static str,
    size: f32,
    /// How tall a line is; for a button, the button.
    line: f32,
    /// Between letters, in parts of the size.
    spacing: f32,
    centered: bool,
}

const fn spec(family: &'static str, size: f32, line: f32) -> Spec {
    Spec { family, size, line, spacing: 0.0, centered: false }
}

fn spec_of(look: Look) -> Spec {
    match look {
        Look::Wordmark => Spec { spacing: -0.025, ..spec(TITLE, 40.0, 44.0) },
        Look::Descriptor => spec(TEXT, 15.0, 22.0),
        Look::Primary => Spec { centered: true, ..spec(LABEL, 16.0, 48.0) },
        Look::PrimarySmall | Look::Secondary => Spec { centered: true, ..spec(LABEL, 15.0, 44.0) },
        Look::Muted | Look::Plain | Look::Icon => spec(TEXT, 13.0, 20.0),
        // Four of these are above the letters, so the target is 24 high.
        Look::Link => spec(LABEL, 13.0, 24.0),
        Look::Number => Spec { spacing: -0.03, ..spec(TITLE, 64.0, 64.0) },
        Look::Step => Spec { spacing: 0.12, ..spec(MONO, 11.0, 16.0) },
        Look::Footer => spec(TEXT, 12.0, 18.0),
        Look::Title => spec(STRONG, 18.0, 24.0),
    }
}

pub struct Letters {
    factory: IDWriteFactory5,
    fonts: Option<IDWriteFontCollection>,
}

impl Letters {
    pub fn new() -> Result<Self> {
        // Its own factory, not the shared one: the fonts go with it when the plugin does.
        let factory: IDWriteFactory5 = unsafe { DWriteCreateFactory(DWRITE_FACTORY_TYPE_ISOLATED)? };
        let fonts = Self::collection(&factory).ok();
        Ok(Self { factory, fonts })
    }

    fn collection(factory: &IDWriteFactory5) -> Result<IDWriteFontCollection> {
        unsafe {
            let loader = factory.CreateInMemoryFontFileLoader()?;
            factory.RegisterFontFileLoader(&loader)?;
            let set = factory.CreateFontSetBuilder()?;
            for bytes in FILES {
                let file = loader.CreateInMemoryFontFileReference(
                    factory,
                    bytes.as_ptr().cast::<c_void>(),
                    bytes.len() as u32,
                    None::<&IUnknown>,
                )?;
                set.AddFontFile(&file)?;
            }
            factory.CreateFontCollectionFromFontSet(&set.CreateFontSet()?)?.cast()
        }
    }

    /// Whether the site's typefaces are the ones drawn.
    pub fn own(&self) -> bool {
        self.fonts.is_some()
    }

    fn layout(&self, look: Look, text: &str, width: f32) -> Result<IDWriteTextLayout> {
        let spec = spec_of(look);
        let Spec { size, line, .. } = spec;
        let wide: Vec<u16> = text.encode_utf16().collect();
        let all = DWRITE_TEXT_RANGE { startPosition: 0, length: wide.len() as u32 };
        unsafe {
            let weight = match (&self.fonts, spec.family) {
                (None, TITLE) => DWRITE_FONT_WEIGHT_BOLD,
                (None, LABEL | STRONG | MONO) => DWRITE_FONT_WEIGHT_SEMI_BOLD,
                // Each of the site's cuts is a family of its own.
                _ => DWRITE_FONT_WEIGHT_NORMAL,
            };
            let family = if self.own() { spec.family } else { "Segoe UI" };
            let format = self.factory.cast::<IDWriteFactory>()?.CreateTextFormat(
                &HSTRING::from(family),
                self.fonts.as_ref(),
                weight,
                DWRITE_FONT_STYLE_NORMAL,
                DWRITE_FONT_STRETCH_NORMAL,
                size,
                w!(""),
            )?;
            // The line is as tall as CSS makes it, with the letters in its middle.
            let (above, below) = if spec.family == MONO { (1.0, 0.2) } else { (0.878, 0.21) };
            let baseline = (line - (above + below) * size) / 2.0 + above * size;
            format.SetLineSpacing(DWRITE_LINE_SPACING_METHOD_UNIFORM, line, baseline)?;
            if spec.centered {
                format.SetTextAlignment(DWRITE_TEXT_ALIGNMENT_CENTER)?;
            }
            // A width with no end is one DirectWrite rounds badly.
            let layout = self.factory.CreateTextLayout(&wide, &format, width.min(16_000.0), 1000.0)?;
            if spec.spacing != 0.0 {
                let spaced: IDWriteTextLayout1 = layout.cast()?;
                spaced.SetCharacterSpacing(0.0, spec.spacing * size, 0.0, all)?;
            }
            if look == Look::Number {
                // Figures of one width, so the number doesn't shake as it goes.
                let figures = self.factory.CreateTypography()?;
                figures.AddFontFeature(DWRITE_FONT_FEATURE {
                    nameTag: DWRITE_FONT_FEATURE_TAG_TABULAR_FIGURES,
                    parameter: 1,
                })?;
                layout.SetTypography(&figures, all)?;
            }
            Ok(layout)
        }
    }

    pub fn draw(&self, pen: &Pen, look: Look, text: &str, rect: Rect, color: D2D1_COLOR_F) {
        let Ok(layout) = self.layout(look, text, rect.w.max(1.0) + slack(look)) else { return };
        unsafe {
            pen.target.DrawTextLayout(
                at(rect.x, rect.y),
                &layout,
                pen.solid(color),
                D2D1_DRAW_TEXT_OPTIONS_NONE,
            );
        }
    }
}

/// A link's box is exactly its words' width, which rounding could otherwise break in two.
fn slack(look: Look) -> f32 {
    if look == Look::Link { 2.0 } else { 0.0 }
}

impl Measure for Letters {
    fn size(&self, look: Look, text: &str, width: f32) -> (f32, f32) {
        let mut metrics = DWRITE_TEXT_METRICS::default();
        let measured = self
            .layout(look, text, width)
            .and_then(|layout| unsafe { layout.GetMetrics(&mut metrics) });
        match measured {
            Ok(()) => (metrics.width, metrics.lineCount as f32 * spec_of(look).line),
            Err(_) => (0.0, spec_of(look).line),
        }
    }
}
