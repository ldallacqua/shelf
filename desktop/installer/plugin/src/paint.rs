//! The whole window, drawn: the scene, and over it the elements of the state (`view`), each where
//! its motion (`motion`) has it. In Windows' high contrast there is no scene, and every color is
//! the system's.

use windows_core::Result;

use crate::letters::Letters;
use crate::motion::Stage;
use crate::pen::{Color, Pen, rgb};
use crate::shelf::{self, Shelf};
use crate::view::{BAR, HEIGHT, Id, Item, Look, Rect, WIDTH};

/// Windows' own colors, for high contrast.
#[derive(Clone, Copy, Debug)]
pub struct System {
    pub window: Color,
    pub text: Color,
    pub gray: Color,
    pub link: Color,
    pub button: Color,
    pub button_text: Color,
    pub highlight: Color,
    pub highlight_text: Color,
}

/// What the person's pointer and keyboard are on.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Touch {
    pub over: Option<Id>,
    pub down: Option<Id>,
    /// Shown only once the keyboard is used.
    pub focus: Option<Id>,
}

/// What draws the window: made once per scale.
pub struct Kit {
    pub letters: Letters,
    pub shelf: Option<Shelf>,
    /// Draws the window's border: Windows does it from 11 on.
    pub border: bool,
}

const WHITE: Color = rgb(0xffffff);
/// How far an accent button goes toward white under the pointer, and pressed.
const HOVER: f32 = 0.06;
const PRESSED: f32 = 0.12;

pub fn draw(pen: &Pen, kit: &Kit, stage: &Stage, touch: Touch, system: Option<&System>) -> Result<()> {
    let window = Rect::new(0.0, 0.0, WIDTH, HEIGHT);
    match (system, &kit.shelf) {
        (None, Some(shelf)) => shelf.draw(pen, &stage.frame())?,
        (Some(system), _) => {
            pen.fill(window, system.window.a(1.0));
            pen.outline(window, 0.0, 1.0, system.text.a(1.0));
            shelf::icon(pen, 200.0, 177.0, 96.0)?;
            if stage.cast.iter().any(|actor| actor.item.id == Id::Number && !actor.going()) {
                pen.outline(BAR, 0.0, 1.0, system.text.a(1.0));
                let done = BAR.w * stage.percent() as f32 / 100.0;
                pen.fill(Rect::new(BAR.x, BAR.y, done, BAR.h), system.highlight.a(1.0));
            }
        }
        // The scene couldn't be made: the words are still there to read and press.
        (None, None) => pen.fill(window, shelf::WALL.a(1.0)),
    }
    if kit.border && system.is_none() {
        pen.outline(window, 0.0, 1.0, shelf::LINE_STRONG.a(1.0));
    }
    for actor in &stage.cast {
        // Nothing fades in the system's colors, so what goes is gone: two steps would be one over the other.
        if system.is_some() && actor.going() {
            continue;
        }
        let (shown, below) = actor.pose(stage.manner.still);
        if shown <= 0.0 {
            continue;
        }
        let mut item = actor.item.clone();
        item.rect.y += below;
        if item.id == Id::Number {
            item.text = format!("{}%", stage.percent());
        }
        let touch = if actor.going() { Touch::default() } else { touch };
        match system {
            None => element(pen, kit, &item, touch, stage.manner.paused, shown),
            Some(system) => plain(pen, kit, &item, touch, system),
        }
    }
    Ok(())
}

fn element(pen: &Pen, kit: &Kit, item: &Item, touch: Touch, paused: bool, shown: f32) {
    let over = item.enabled && touch.over == Some(item.id);
    let down = item.enabled && touch.down == Some(item.id) && over;
    let words = |color: Color| kit.letters.draw(pen, item.look, &item.text, item.rect, color.a(shown));
    match item.look {
        Look::Wordmark | Look::Plain | Look::Number | Look::Title => words(shelf::TEXT),
        Look::Descriptor | Look::Muted | Look::Step | Look::Footer => words(shelf::TEXT_MUTED),
        Look::Primary | Look::PrimarySmall => {
            let (fill, label) = match (item.enabled, down, over) {
                (false, ..) => (shelf::LEDGE_TOP, shelf::TEXT_MUTED),
                (_, true, _) => (shelf::ACCENT.mix(WHITE, PRESSED), shelf::ON_ACCENT),
                (_, _, true) => (shelf::ACCENT.mix(WHITE, HOVER), shelf::ON_ACCENT),
                _ => (shelf::ACCENT, shelf::ON_ACCENT),
            };
            pen.round(item.rect, 8.0, fill.a(shown));
            words(label);
        }
        Look::Secondary => {
            let lift = if down { PRESSED } else if over { HOVER } else { 0.0 };
            pen.round(item.rect, 8.0, shelf::SURFACE.mix(WHITE, lift).a(shown));
            pen.outline(item.rect, 8.0, 1.0, shelf::LINE_STRONG.a(shown));
            words(shelf::TEXT);
        }
        Look::Link => {
            let color = if over { shelf::ACCENT.mix(WHITE, 0.3) } else { shelf::ACCENT };
            words(color);
            underline(pen, item.rect, color, shown);
        }
        Look::Icon => {
            let mut color = shelf::TEXT;
            if item.id == Id::Pause {
                color = if over { shelf::TEXT } else { shelf::TEXT_MUTED };
            }
            if over && item.id == Id::Close {
                pen.fill(item.rect, shelf::WINDOW_CLOSE.a(if down { 0.85 } else { 1.0 }));
                color = WHITE;
            } else if over {
                let radius = if item.id == Id::Pause { 8.0 } else { 0.0 };
                pen.round(item.rect, radius, WHITE.a(if down { 0.14 } else { 0.09 }));
            }
            icon(pen, item, paused, color, if item.enabled { shown } else { shown * 0.35 });
        }
    }
    if touch.focus == Some(item.id) {
        ring(pen, item, shelf::ACCENT, shown);
    }
}

/// The same element in the system's colors.
fn plain(pen: &Pen, kit: &Kit, item: &Item, touch: Touch, system: &System) {
    let over = item.enabled && touch.over == Some(item.id);
    let words = |color: Color| kit.letters.draw(pen, item.look, &item.text, item.rect, color.a(1.0));
    match item.look {
        Look::Primary | Look::PrimarySmall | Look::Secondary => {
            let (fill, label) = match (item.enabled, over) {
                (false, _) => (system.window, system.gray),
                (_, true) => (system.highlight, system.highlight_text),
                _ => (system.button, system.button_text),
            };
            pen.fill(item.rect, fill.a(1.0));
            pen.outline(item.rect, 0.0, 1.0, label.a(1.0));
            words(label);
        }
        Look::Link => {
            words(system.link);
            underline(pen, item.rect, system.link, 1.0);
        }
        Look::Icon => {
            let mut color = if item.enabled { system.text } else { system.gray };
            if over {
                pen.fill(item.rect, system.highlight.a(1.0));
                color = system.highlight_text;
            }
            icon(pen, item, false, color, 1.0);
        }
        _ => words(system.text),
    }
    if touch.focus == Some(item.id) {
        ring(pen, item, system.highlight, 1.0);
    }
}

fn underline(pen: &Pen, rect: Rect, color: Color, shown: f32) {
    // Under the letters by 4, on whole pixels of the screen.
    let scale = pen.dpi() / 96.0;
    let y = ((rect.y + 20.0) * scale).round() / scale;
    pen.fill(Rect::new(rect.x, y, rect.w, scale.round().max(1.0) / scale), color.a(shown));
}

/// Two around the element, two away from it. The window's own buttons touch its edge, so theirs is
/// inside.
fn ring(pen: &Pen, item: &Item, color: Color, shown: f32) {
    let edge = matches!(item.id, Id::Minimize | Id::Close);
    let by = if edge { -2.0 } else { 4.0 };
    let rect = Rect::new(
        item.rect.x - by,
        item.rect.y - by,
        item.rect.w + by * 2.0,
        item.rect.h + by * 2.0,
    );
    let radius = match item.look {
        Look::Link => 6.0,
        Look::Icon if edge => 4.0,
        _ => 12.0,
    };
    pen.outline(rect, radius, 2.0, color.a(shown));
}

/// The icons, drawn on 16 by 16 in the middle of their target.
fn icon(pen: &Pen, item: &Item, paused: bool, color: Color, shown: f32) {
    let Rect { x, y, w, h } = item.rect;
    let (x, y) = (x + w / 2.0, y + h / 2.0);
    let color = color.a(shown);
    match item.id {
        Id::Minimize => pen.line((x - 5.0, y), (x + 5.0, y), 1.5, color),
        Id::Close => {
            pen.line((x - 5.0, y - 5.0), (x + 5.0, y + 5.0), 1.5, color);
            pen.line((x + 5.0, y - 5.0), (x - 5.0, y + 5.0), 1.5, color);
        }
        Id::Pause if paused => {
            let _ = pen.polygon(&[(x - 4.0, y - 6.0), (x + 6.0, y), (x - 4.0, y + 6.0)], color);
        }
        Id::Pause => {
            pen.line((x - 2.5, y - 4.5), (x - 2.5, y + 4.5), 1.75, color);
            pen.line((x + 2.5, y - 4.5), (x + 2.5, y + 4.5), 1.75, color);
        }
        _ => {}
    }
}
