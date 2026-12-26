//! The scene: a shelf of games in a dark room, the S standing among them, and the LED along the
//! shelf's edge, whose light is the installation's progress (ADR 005, section 10). The games are
//! made up: no real cover may be used here, so each is a few shapes in three colors, and its title
//! is two bars.
//!
//! What doesn't change from frame to frame is drawn once per scale and kept as images: the wall,
//! the rows behind, each game lit and unlit, and the shapes of the light.

use windows::Win32::Graphics::Direct2D::Common::*;
use windows::Win32::Graphics::Direct2D::*;
use windows_core::{Interface, Result};
use windows_numerics::Matrix3x2;

use crate::motion::{Frame, GAMES, MARK_X, clamp, lerp, smooth};
use crate::pen::{Color, Pen, at, rgb};
use crate::view::{HEIGHT, Rect, WIDTH};

// The dark theme's tokens (`src/ui/tokens`), which `desktop.test.ts` holds these to.
pub const WALL: Color = rgb(0x0b0d12);
pub const WALL_DEEP: Color = rgb(0x07080c);
pub const SURFACE: Color = rgb(0x14171f);
pub const LEDGE_TOP: Color = rgb(0x262b38);
pub const TEXT: Color = rgb(0xf2f4f8);
pub const TEXT_MUTED: Color = rgb(0xa3abbb);
pub const ACCENT: Color = rgb(0xa796ff);
pub const ON_ACCENT: Color = rgb(0x0b0d12);
pub const LINE_STRONG: Color = rgb(0x6f7890);
pub const LED: Color = rgb(0x7c5cff);
pub const WINDOW_CLOSE: Color = rgb(0xc42b1c);

const WHITE: Color = rgb(0xffffff);
const BLACK: Color = rgb(0x000000);
const UNLIT_LED: Color = rgb(0x1e2130);

/// The shelf's top, and how thick it is.
const LEDGE: f32 = 408.0;
const BOARD: f32 = 14.0;
/// The LED runs along the shelf's back edge.
const STRIP: f32 = 3.0;
const MARK_HEIGHT: f32 = 150.0;

/// A made-up game's colors: its light, its dark, and what is drawn on them.
#[derive(Clone, Copy)]
struct Palette(Color, Color, Color);
const TEAL: Palette = Palette(rgb(0x2cc7b4), rgb(0x0b3440), rgb(0xdffbf4));
const EMBER: Palette = Palette(rgb(0xff7a3c), rgb(0x47131f), rgb(0xffe3c2));
const GOLD: Palette = Palette(rgb(0xf4c04c), rgb(0x5b2712), rgb(0xfff3cf));
const SKY: Palette = Palette(rgb(0x4aa3ff), rgb(0x10245a), rgb(0xe2f1ff));
const ROSE: Palette = Palette(rgb(0xff5d8f), rgb(0x3a1040), rgb(0xffe0ea));
const LEAF: Palette = Palette(rgb(0x8fd15a), rgb(0x123b2a), rgb(0xeffbd9));
const PLUM: Palette = Palette(rgb(0xb48cff), rgb(0x2a1763), rgb(0xf1e8ff));
const BONE: Palette = Palette(rgb(0xe6dcc6), rgb(0x4a3f38), rgb(0x2a221e));
const PALETTES: [Palette; 8] = [TEAL, EMBER, GOLD, SKY, ROSE, LEAF, PLUM, BONE];

/// A case's plastic: the site's.
const BLUE_CASE: Color = rgb(0x1f5fd0);
const RED_CASE: Color = rgb(0xd9202b);
const GREEN_CASE: Color = rgb(0x2f9a3f);
const BLACK_CASE: Color = rgb(0x17191f);
const CLEAR_CASE: Color = rgb(0xaab6cc);
const CASES: [Color; 5] = [BLUE_CASE, RED_CASE, GREEN_CASE, BLACK_CASE, CLEAR_CASE];

/// What faces out: a cover with a picture, or a spine with one of three marks.
#[derive(Clone, Copy, PartialEq)]
enum Side {
    Sun,
    Planet,
    Towers,
    Waves,
    Gem,
    Spine(u8),
}
use Side::*;

#[derive(Clone, Copy)]
struct Game {
    side: Side,
    w: f32,
    h: f32,
    palette: Palette,
    case: Color,
    lean: f32,
}

const fn game(side: Side, w: f32, h: f32, palette: Palette, case: Color) -> Game {
    Game { side, w, h, palette, case, lean: 0.0 }
}

/// The front shelf, left to right: six games before the mark, six after it.
const FRONT: [Game; GAMES] = [
    game(Spine(1), 17.0, 164.0, LEAF, GREEN_CASE),
    game(Spine(0), 17.0, 164.0, EMBER, GREEN_CASE),
    game(Spine(2), 17.0, 164.0, BONE, BLACK_CASE),
    game(Sun, 106.0, 148.0, GOLD, BLUE_CASE),
    game(Spine(1), 16.0, 148.0, TEAL, BLUE_CASE),
    game(Spine(0), 16.0, 148.0, ROSE, BLUE_CASE),
    game(Spine(2), 15.0, 146.0, SKY, RED_CASE),
    game(Spine(0), 15.0, 146.0, GOLD, RED_CASE),
    game(Planet, 112.0, 176.0, SKY, BLACK_CASE),
    game(Spine(1), 17.0, 164.0, PLUM, CLEAR_CASE),
    game(Spine(2), 17.0, 164.0, EMBER, CLEAR_CASE),
    Game { lean: -6.0, ..game(Spine(0), 17.0, 164.0, TEAL, BLACK_CASE) },
];
const GAP: f32 = 2.0;
/// Where the first six end, and the last six begin.
const LEFT_END: f32 = 162.0;
const RIGHT_START: f32 = 334.0;

/// A game's middle along the shelf.
pub fn middle(index: usize) -> f32 {
    let run = |games: &[Game]| games.iter().map(|game| game.w + GAP).sum::<f32>();
    let left = if index < 6 {
        LEFT_END + GAP - run(&FRONT[index..6])
    } else {
        RIGHT_START + run(&FRONT[6..index])
    };
    // The last one leans back on its neighbor, so its foot stands farther out.
    left + FRONT[index].w / 2.0 + if FRONT[index].lean == 0.0 { 0.0 } else { 15.5 }
}

/// The game under the pointer.
pub fn game_at(x: f32, y: f32) -> Option<usize> {
    (0..GAMES).find(|&index| {
        let game = FRONT[index];
        let half = game.w / 2.0 + GAP / 2.0;
        (x - middle(index)).abs() <= half && y <= LEDGE - STRIP && y >= LEDGE - STRIP - game.h
    })
}

/// Numbers that look random and are always the same (mulberry32).
struct Dice(u32);
impl Dice {
    fn roll(&mut self) -> f32 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let s = self.0;
        let mut t = (s ^ (s >> 15)).wrapping_mul(1 | s);
        t = t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t)) ^ t;
        ((t ^ (t >> 14)) as f64 / 4_294_967_296.0) as f32
    }
    fn below(&mut self, most: usize) -> usize {
        (self.roll() * most as f32) as usize
    }
}

/// A made-up cover: a few shapes in three colors, and two bars for its title.
fn cover(pen: &Pen, side: Side, w: f32, h: f32, Palette(a, b, c): Palette) -> Result<()> {
    let scaled = |points: &[(f32, f32)]| points.iter().map(|&(x, y)| (x * w, y * h)).collect::<Vec<_>>();
    let sky = pen.linear((0.0, 0.0), (0.0, h), &[(0.0, b.a(1.0)), (1.0, b.mix(a, 0.75).a(1.0))])?;
    pen.fill_with(Rect::new(0.0, 0.0, w, h), &sky);
    match side {
        Sun => {
            pen.circle(w * 0.5, h * 0.46, w * 0.27, a.a(1.0));
            let far = [(0.0, 0.72), (0.28, 0.5), (0.5, 0.7), (0.74, 0.46), (1.0, 0.68), (1.0, 1.0), (0.0, 1.0)];
            pen.polygon(&scaled(&far), a.mix(b, 0.55).a(1.0))?;
            let near = [(0.0, 0.86), (0.35, 0.7), (0.68, 0.88), (1.0, 0.76), (1.0, 1.0), (0.0, 1.0)];
            pen.polygon(&scaled(&near), b.mix(BLACK, 0.35).a(1.0))?;
        }
        Planet => {
            let (x, y, r) = (w * 0.5, h * 0.48, w * 0.25);
            pen.circle(x, y, r, a.a(1.0));
            // Its shade: a circle of the dark one, only where it is on the planet.
            pen.clipped_round(Rect::new(x - r, y - r, r * 2.0, r * 2.0), r, || {
                pen.circle(w * 0.62, h * 0.56, r, b.a(0.45));
            })?;
            // The ring, seen from the side, open behind the planet.
            let points: Vec<_> = (0..=60)
                .map(|step| {
                    let turn = lerp(-0.35, std::f32::consts::PI + 0.35, step as f32 / 60.0);
                    let (rx, ry) = (turn.cos() * w * 0.42, turn.sin() * w * 0.42 * 0.27);
                    let (sin, cos) = (-0.42f32).sin_cos();
                    (x + rx * cos - ry * sin, y + rx * sin + ry * cos)
                })
                .collect();
            let ring = pen.shape(|sink| unsafe {
                sink.BeginFigure(at(points[0].0, points[0].1), D2D1_FIGURE_BEGIN_HOLLOW);
                for &(x, y) in &points[1..] {
                    sink.AddLine(at(x, y));
                }
                sink.EndFigure(D2D1_FIGURE_END_OPEN);
            })?;
            unsafe { pen.target.DrawGeometry(&ring, pen.solid(c.a(1.0)), w * 0.028, None) };
            let mut dice = Dice(5);
            for _ in 0..14 {
                let bright = 0.35 + 0.6 * dice.roll();
                let (x, y) = (dice.roll() * w, dice.roll() * h * 0.95);
                pen.fill(Rect::new(x, y, 1.3, 1.3), c.a(bright));
            }
        }
        Towers => {
            pen.circle(w * 0.7, h * 0.32, w * 0.12, a.a(0.9));
            for (x, y, wide, dark) in [
                (0.06, 0.5, 0.16, 0.45),
                (0.26, 0.38, 0.13, 0.3),
                (0.43, 0.56, 0.2, 0.45),
                (0.66, 0.46, 0.12, 0.3),
                (0.8, 0.62, 0.16, 0.45),
            ] {
                pen.fill(Rect::new(x * w, y * h, wide * w, h), b.mix(BLACK, dark).a(1.0));
                for i in 0..4 {
                    if (i * 7 + (x * 50.0f32).round() as i32) % 3 != 0 {
                        let y = (y + 0.05 + i as f32 * 0.09) * h;
                        pen.fill(Rect::new((x + wide * 0.3) * w, y, w * 0.03, h * 0.02), c.a(1.0));
                    }
                }
            }
        }
        Waves => {
            for i in 0..5 {
                let i = i as f32;
                let mut points = vec![(0.0, h)];
                let mut x = 0.0;
                while x <= w {
                    let wave = (x / w * std::f32::consts::TAU * (1.0 + i * 0.12) + i * 1.7).sin();
                    points.push((x, h * (0.42 + i * 0.12) + wave * h * 0.045));
                    x += 2.0;
                }
                points.push((w, h));
                pen.polygon(&points, a.mix(b, 0.12 + i * 0.19).a(1.0))?;
            }
        }
        Gem => {
            pen.polygon(&scaled(&[(0.5, 0.26), (0.78, 0.46), (0.5, 0.86), (0.22, 0.46)]), a.a(1.0))?;
            pen.polygon(&scaled(&[(0.5, 0.26), (0.5, 0.5), (0.22, 0.46)]), a.mix(WHITE, 0.45).a(1.0))?;
            pen.polygon(&scaled(&[(0.78, 0.46), (0.5, 0.86), (0.5, 0.5)]), a.mix(b, 0.4).a(1.0))?;
            pen.polygon(&scaled(&[(0.22, 0.46), (0.5, 0.5), (0.5, 0.86)]), a.mix(b, 0.65).a(1.0))?;
        }
        Spine(_) => {}
    }
    pen.round(Rect::new(w * 0.14, h * 0.09, w * 0.56, h * 0.035), 1.0, c.a(0.92));
    pen.round(Rect::new(w * 0.14, h * 0.145, w * 0.34, h * 0.022), 1.0, c.a(0.6));
    Ok(())
}

/// A game in its case, lit, with its top left corner at 0, 0.
fn draw_game(pen: &Pen, game: &Game) -> Result<()> {
    let Game { side, w, h, palette, case, .. } = *game;
    let Palette(a, b, c) = palette;
    let is_cover = !matches!(side, Spine(_));
    // The platform's band across the case's top.
    let band = (h * 0.075).round();
    let mut inside = Ok(());
    pen.clipped_round(Rect::new(0.0, 0.0, w, h), if is_cover { 3.0 } else { 2.0 }, || {
        inside = (|| {
            pen.fill(Rect::new(0.0, 0.0, w, h), case.a(1.0));
            if let Spine(mark) = side {
                let body = pen.linear(
                    (0.0, 0.0),
                    (w, 0.0),
                    &[
                        (0.0, b.mix(a, 0.6).a(1.0)),
                        (0.25, a.a(1.0)),
                        (0.6, a.mix(b, 0.3).a(1.0)),
                        (1.0, b.mix(a, 0.25).a(1.0)),
                    ],
                )?;
                pen.fill_with(Rect::new(1.0, band, w - 2.0, h - band - 2.0), &body);
                let top = band + (h - band) * 0.12;
                let title = h * [0.34, 0.42, 0.26][mark as usize];
                pen.round(Rect::new(w / 2.0 - 2.5, top, 5.0, title), 1.0, c.a(0.9));
                match mark {
                    1 => pen.round(Rect::new(w / 2.0 - 1.5, top + h * 0.46, 3.0, h * 0.14), 1.0, c.a(0.55)),
                    2 => pen.circle(w / 2.0, h * 0.62, w * 0.24, c.a(0.55)),
                    _ => pen.fill(Rect::new(w / 2.0 - 3.0, h * 0.7, 6.0, 6.0), c.a(0.55)),
                }
                pen.fill(Rect::new(w * 0.3, h - 11.0, w * 0.4, 3.0), c.a(0.7));
            } else {
                let (cw, ch) = (w - 5.0, h - band - 3.0);
                let mut drawn = Ok(());
                pen.moved(Matrix3x2::translation(3.0, band), || {
                    pen.clipped(Rect::new(0.0, 0.0, cw, ch), || {
                        drawn = cover(pen, side, cw, ch, palette);
                    });
                });
                drawn?;
            }
            let label = if case == CLEAR_CASE { SURFACE } else { WHITE };
            let mark = if is_cover {
                Rect::new(7.0, band / 2.0 - 1.5, w * 0.24, 3.0)
            } else {
                Rect::new(w / 2.0 - 3.0, band / 2.0 - 1.5, 6.0, 3.0)
            };
            pen.round(mark, 1.5, label.a(0.8));
            pen.fill(Rect::new(0.0, band - 1.0, w, 1.0), BLACK.a(0.28));
            // The case's plastic: light down its left edge, along its top and across its face.
            let edge = if is_cover { 7.0 } else { 4.0 };
            let left = pen.linear((0.0, 0.0), (edge, 0.0), &[(0.0, WHITE.a(0.42)), (1.0, WHITE.a(0.0))])?;
            pen.fill_with(Rect::new(0.0, 0.0, edge, h), &left);
            pen.fill(Rect::new(0.0, 0.0, w, 1.0), WHITE.a(0.35));
            if is_cover {
                let sheen = pen.linear(
                    (0.0, 0.0),
                    (w, h * 0.6),
                    &[(0.0, WHITE.a(0.16)), (0.42, WHITE.a(0.05)), (0.43, WHITE.a(0.0))],
                )?;
                pen.fill_with(Rect::new(0.0, 0.0, w, h), &sheen);
            }
            // Shade at the foot, where the shelf is.
            let foot = pen.linear(
                (0.0, h * 0.55),
                (0.0, h),
                &[(0.0, WALL_DEEP.a(0.0)), (1.0, WALL_DEEP.a(0.42))],
            )?;
            pen.fill_with(Rect::new(0.0, h * 0.55, w, h * 0.45), &foot);
            Ok(())
        })();
    })?;
    inside
}

/// One of the shelves behind: 760 long, repeating, out of focus and in the dark.
const ROW: f32 = 760.0;
const ROW_HEIGHT: f32 = 190.0;
fn row(pen: &Pen, seed: u32) -> Result<ID2D1Bitmap> {
    let sharp = pen.picture(ROW, ROW_HEIGHT, |pen| {
        let mut dice = Dice(seed);
        let (mut x, mut left, mut case, mut h) = (0.0, 0, BLUE_CASE, 100.0);
        while x < 752.0 {
            // A run of cases of one platform, at one height, as on a real shelf.
            if left == 0 {
                left = 3 + dice.below(5);
                case = CASES[dice.below(5)];
                h = if case == GREEN_CASE || case == BLACK_CASE { 106.0 } else { 95.0 };
                if dice.roll() < 0.35 {
                    x += 10.0 + dice.roll() * 20.0;
                }
            }
            left -= 1;
            let out = dice.roll() < 0.34;
            let w = if out { (h * if case == RED_CASE { 0.62 } else { 0.74f32 }).round() } else { 11.0 };
            if x + w > 758.0 {
                break;
            }
            let palette = PALETTES[dice.below(8)];
            let side = if out {
                [Sun, Planet, Towers, Waves, Gem][dice.below(5)]
            } else {
                Spine(dice.below(3) as u8)
            };
            let mut drawn = Ok(());
            pen.moved(Matrix3x2::translation(x, ROW_HEIGHT - h), || {
                drawn = draw_game(pen, &game(side, w, h, palette, case));
            });
            drawn?;
            x += w + 1.5;
        }
        Ok(())
    })?;
    // In the dark: the wall's own color over each game, and over nothing else.
    let soft = pen.picture(ROW, ROW_HEIGHT, |pen| {
        let all = Rect::new(0.0, 0.0, ROW, ROW_HEIGHT);
        pen.image(&sharp, all, 1.0);
        pen.through(&sharp, &pen.solid(rgb(0x0b0c16).a(0.6)).cast()?, all);
        Ok(())
    })?;
    pen.picture(ROW, ROW_HEIGHT, |pen| {
        // Out of focus: the same picture nine times, each a little aside, evenly mixed.
        const ASIDE: [(f32, f32); 9] = [
            (0.0, 0.0),
            (1.1, 0.0),
            (-1.1, 0.0),
            (0.0, 1.1),
            (0.0, -1.1),
            (0.8, 0.8),
            (-0.8, 0.8),
            (0.8, -0.8),
            (-0.8, -0.8),
        ];
        for (index, (dx, dy)) in ASIDE.into_iter().enumerate() {
            for start in [-ROW, 0.0, ROW] {
                let to = Rect::new(start + dx, dy, ROW, ROW_HEIGHT);
                pen.image(&soft, to, 1.0 / (index + 1) as f32);
            }
        }
        Ok(())
    })
}

/// The mark's two parts (`src/ui/logo.tsx`), on its 32 by 32 square.
fn mark_letter(sink: &ID2D1GeometrySink) {
    let arc = |x: f32, y: f32, r: f32, sweep| {
        let arc = D2D1_ARC_SEGMENT {
            point: at(x, y),
            size: D2D_SIZE_F { width: r, height: r },
            rotationAngle: 0.0,
            sweepDirection: sweep,
            arcSize: D2D1_ARC_SIZE_SMALL,
        };
        unsafe { sink.AddArc(&arc) };
    };
    let (back, on) = (D2D1_SWEEP_DIRECTION_COUNTER_CLOCKWISE, D2D1_SWEEP_DIRECTION_CLOCKWISE);
    unsafe {
        sink.BeginFigure(at(27.5, 2.5), D2D1_FIGURE_BEGIN_FILLED);
        sink.AddLine(at(14.0, 2.5));
        arc(4.5, 12.0, 9.5, back);
        sink.AddLine(at(4.5, 13.0));
        sink.AddLine(at(10.5, 13.0));
        sink.AddLine(at(10.5, 12.0));
        arc(14.0, 8.5, 3.5, on);
        sink.AddLine(at(27.5, 8.5));
        sink.EndFigure(D2D1_FIGURE_END_CLOSED);
        sink.BeginFigure(at(4.5, 29.5), D2D1_FIGURE_BEGIN_FILLED);
        sink.AddLine(at(18.0, 29.5));
        arc(27.5, 20.0, 9.5, back);
        sink.AddLine(at(27.5, 19.0));
        sink.AddLine(at(21.5, 19.0));
        sink.AddLine(at(21.5, 20.0));
        arc(18.0, 23.5, 3.5, on);
        sink.AddLine(at(4.5, 23.5));
        sink.EndFigure(D2D1_FIGURE_END_CLOSED);
    }
}
fn mark_band(sink: &ID2D1GeometrySink) {
    let arc = |x: f32, y: f32| {
        let arc = D2D1_ARC_SEGMENT {
            point: at(x, y),
            size: D2D_SIZE_F { width: 3.0, height: 3.0 },
            rotationAngle: 0.0,
            sweepDirection: D2D1_SWEEP_DIRECTION_CLOCKWISE,
            arcSize: D2D1_ARC_SIZE_SMALL,
        };
        unsafe { sink.AddArc(&arc) };
    };
    unsafe {
        sink.BeginFigure(at(4.5, 13.0), D2D1_FIGURE_BEGIN_FILLED);
        sink.AddLine(at(24.5, 13.0));
        arc(27.5, 16.0);
        sink.AddLine(at(27.5, 19.0));
        sink.AddLine(at(7.5, 19.0));
        arc(4.5, 16.0);
        sink.EndFigure(D2D1_FIGURE_END_CLOSED);
    }
}

struct Mote {
    x: f32,
    p: f32,
    speed: f32,
    radius: f32,
    bright: f32,
    sway: f32,
    phase: f32,
}

struct Boxed {
    lit: ID2D1Bitmap,
    unlit: ID2D1Bitmap,
}

pub struct Shelf {
    wall: ID2D1Bitmap,
    /// The wall again, solid where the shelves behind are to be gone.
    veil: ID2D1Bitmap,
    rows: [ID2D1Bitmap; 2],
    games: Vec<Boxed>,
    /// The light on the wall, above the shelf, and that on the shelf and under it: their shapes.
    glow: ID2D1Bitmap,
    spill: ID2D1Bitmap,
    grain: ID2D1Brush,
    letter: ID2D1Geometry,
    band: ID2D1Geometry,
    head: ID2D1Brush,
    motes: Vec<Mote>,
}

const GLOW_HEIGHT: f32 = 214.0;
const SPILL_TOP: f32 = LEDGE - STRIP - 14.0;
const SPILL_HEIGHT: f32 = 14.0 + STRIP + BOARD + 26.0;
/// The most the light is ever over full: masks are kept that much fainter, as no light is over 1.
const OVER: f32 = 1.3;

fn wall_at(x: f32, y: f32) -> Color {
    let far = ((x - 330.0).powi(2) + (y - 210.0).powi(2)).sqrt();
    let k = clamp((far - 60.0) / (640.0 - 60.0));
    let lift = rgb(0x11131c);
    if k < 0.5 { lift.mix(WALL, k * 2.0) } else { WALL.mix(WALL_DEEP, k * 2.0 - 1.0) }
}

impl Shelf {
    /// Everything that is drawn once, for the scale `pen` draws at.
    pub fn new(pen: &Pen) -> Result<Self> {
        let whole = |x: f32, y: f32| (wall_at(x, y), 1.0);
        let mut games = Vec::with_capacity(GAMES);
        for game in &FRONT {
            let lit = pen.picture(game.w, game.h, |pen| draw_game(pen, game))?;
            let (w, h) = (game.w, game.h);
            let unlit = pen.picture(w, h, |pen| {
                let all = Rect::new(0.0, 0.0, w, h);
                pen.image(&lit, all, 1.0);
                let foot = pen.linear((0.0, h * 0.5), (0.0, h), &[(0.0, LED.a(0.0)), (1.0, LED.a(0.10))])?;
                pen.clipped_round(all, if w > 30.0 { 3.0 } else { 2.0 }, || {
                    pen.fill(all, rgb(0x0c0d14).a(0.86));
                    pen.fill_with(all, &foot);
                    pen.fill(Rect::new(0.0, 0.0, w, 1.0), rgb(0xc8cdff).a(0.10));
                    pen.fill(Rect::new(0.0, 0.0, 1.0, h), rgb(0xc8cdff).a(0.10));
                })
            })?;
            games.push(Boxed { lit, unlit });
        }
        let mut dice = Dice(7);
        let motes = (0..44)
            .map(|_| Mote {
                x: dice.roll() * 600.0,
                p: dice.roll(),
                speed: 5.0 + dice.roll() * 9.0,
                radius: 0.5 + dice.roll() * dice.roll() * 1.5,
                bright: 0.18 + dice.roll() * 0.55,
                sway: 6.0 + dice.roll() * 10.0,
                phase: dice.roll() * std::f32::consts::TAU,
            })
            .collect();
        Ok(Self {
            wall: pen.pixels(WIDTH, HEIGHT, whole)?,
            veil: pen.pixels(WIDTH, LEDGE, |x, y| {
                let across = 1.0 - clamp((x - 400.0) / 185.0);
                let k = y / HEIGHT;
                let down = if k < 0.3 {
                    lerp(0.35, 0.85, k / 0.3)
                } else {
                    lerp(0.85, 1.0, clamp((k - 0.3) / 0.12))
                };
                (wall_at(x, y), 1.0 - across * down)
            })?,
            rows: [row(pen, 11)?, row(pen, 29)?],
            games,
            glow: pen.pixels(WIDTH, GLOW_HEIGHT, |x, y| {
                let past = smooth(500.0, 590.0, x);
                let up = (GLOW_HEIGHT - y) / lerp(GLOW_HEIGHT, 34.0, past);
                let shape = match up {
                    up if up < 0.3 => lerp(0.62, 0.36, up / 0.3),
                    up if up < 0.74 => lerp(0.36, 0.10, (up - 0.3) / 0.44),
                    up if up < 1.0 => lerp(0.10, 0.0, (up - 0.74) / 0.26),
                    _ => 0.0,
                };
                (WHITE, shape * lerp(1.0, 0.55, past) * OVER)
            })?,
            spill: pen.pixels(WIDTH, SPILL_HEIGHT, |_, y| {
                let y = y + SPILL_TOP;
                let shape = if y < LEDGE - STRIP {
                    0.55 * (y - SPILL_TOP) / 14.0
                } else if y < LEDGE {
                    0.0
                } else if y < LEDGE + BOARD {
                    lerp(0.34, 0.04, (y - LEDGE) / BOARD)
                } else {
                    0.30 * (1.0 - (y - LEDGE - BOARD) / 26.0)
                };
                (WHITE, shape)
            })?,
            grain: Self::grain(pen)?,
            letter: pen.shape(mark_letter)?,
            band: pen.shape(mark_band)?,
            head: pen.radial(
                (0.0, 0.0),
                0.0,
                74.0,
                &[
                    (0.0, WHITE.a(0.95)),
                    (0.05, rgb(0xe1d7ff).a(0.8)),
                    (0.18, ACCENT.a(0.42)),
                    (1.0, LED.a(0.0)),
                ],
            )?,
            motes,
        })
    }

    /// A still grain, a pixel of the screen each, which keeps the dark from showing in bands.
    fn grain(pen: &Pen) -> Result<ID2D1Brush> {
        let mut dice = Dice(3);
        let mut data = Vec::with_capacity(180 * 180 * 4);
        for _ in 0..180 * 180 {
            let gray = (128.0 + (dice.roll() - 0.5) * 220.0) / 255.0;
            data.extend([(gray * 9.0 + 0.5) as u8; 3]);
            data.push(9);
        }
        let tile = pen.bitmap(180, 180, &data, pen.dpi())?;
        let repeat = D2D1_BITMAP_BRUSH_PROPERTIES {
            extendModeX: D2D1_EXTEND_MODE_WRAP,
            extendModeY: D2D1_EXTEND_MODE_WRAP,
            interpolationMode: D2D1_BITMAP_INTERPOLATION_MODE_NEAREST_NEIGHBOR,
        };
        unsafe { pen.target.CreateBitmapBrush(&tile, Some(&repeat), None)?.cast() }
    }

    pub fn draw(&self, pen: &Pen, frame: &Frame) -> Result<()> {
        let window = Rect::new(0.0, 0.0, WIDTH, HEIGHT);
        let led = LED.mix(LINE_STRONG, frame.dead * 0.8);
        pen.image(&self.wall, window, 1.0);
        self.behind(pen, frame, led)?;

        pen.adding(true);
        let light = along(pen, led, OVER, |x| frame.led.at(x))?;
        pen.through(&self.glow, &light, Rect::new(0.0, LEDGE - GLOW_HEIGHT, WIDTH, GLOW_HEIGHT));
        self.halos(pen, frame)?;
        pen.adding(false);

        for (index, boxed) in self.games.iter().enumerate() {
            self.game(pen, frame, index, boxed);
        }
        self.mark(pen, frame, led)?;

        // The shelf, and the LED on its back edge.
        pen.fill(Rect::new(0.0, LEDGE, WIDTH, BOARD), SURFACE.a(1.0));
        pen.fill(Rect::new(0.0, LEDGE, WIDTH, 2.0), LEDGE_TOP.a(1.0));
        pen.fill(Rect::new(0.0, LEDGE + BOARD, WIDTH, 3.0), BLACK.a(0.7));
        let strip = Rect::new(0.0, LEDGE - STRIP, WIDTH, STRIP);
        pen.fill(strip, UNLIT_LED.a(1.0));
        pen.fill_with(strip, &along(pen, led.mix(WHITE, 0.28), 1.0, |x| frame.led.at(x))?);
        pen.adding(true);
        let light = along(pen, led, 1.0, |x| frame.led.at(x))?;
        pen.through(&self.spill, &light, Rect::new(0.0, SPILL_TOP, WIDTH, SPILL_HEIGHT));
        if let Some((x, strength)) = frame.head {
            unsafe { self.head.SetOpacity(strength) };
            pen.moved(Matrix3x2::translation(x, LEDGE - 2.0), || {
                pen.fill_with(Rect::new(-74.0, -74.0, 148.0, 148.0), &self.head);
            });
        }
        if frame.dust {
            self.dust(pen, frame);
        }
        pen.adding(false);
        pen.fill_with(window, &self.grain);
        Ok(())
    }

    /// The two shelves on the wall behind, drifting, and gone before the words.
    fn behind(&self, pen: &Pen, frame: &Frame, led: Color) -> Result<()> {
        const TO: f32 = 590.0;
        for (row, base, speed, full) in
            [(&self.rows[0], 176.0, -5.0, 0.8), (&self.rows[1], 34.0, 4.0, 0.62)]
        {
            let offset = (frame.t / 1000.0 * speed).rem_euclid(ROW);
            pen.clipped(Rect::new(0.0, 0.0, TO, base), || {
                for start in [offset - ROW, offset] {
                    let to = Rect::new(start, base - ROW_HEIGHT, ROW, ROW_HEIGHT);
                    let shown = lerp(0.10, full, frame.wall);
                    pen.image(row, to, shown);
                }
            });
            pen.fill(Rect::new(0.0, base, TO, 7.0), SURFACE.a(1.0));
            let line = led.mix(WHITE, 0.2).a(lerp(0.08, 0.6, frame.wall));
            pen.fill(Rect::new(0.0, base - 1.5, TO, 1.5), line);
            pen.adding(true);
            let up = pen.linear(
                (0.0, base),
                (0.0, base - 70.0),
                &[(0.0, led.a(0.30 * frame.wall)), (1.0, led.a(0.0))],
            )?;
            pen.fill_with(Rect::new(0.0, base - 70.0, TO, 70.0), &up);
            let down = pen.linear(
                (0.0, base + 7.0),
                (0.0, base + 52.0),
                &[(0.0, led.a(0.20 * frame.wall)), (1.0, led.a(0.0))],
            )?;
            pen.fill_with(Rect::new(0.0, base + 7.0, TO, 45.0), &down);
            pen.adding(false);
        }
        pen.image(&self.veil, Rect::new(0.0, 0.0, WIDTH, LEDGE), 1.0);
        Ok(())
    }

    /// Behind each game picked out, light of its own color, gone before the words.
    fn halos(&self, pen: &Pen, frame: &Frame) -> Result<()> {
        for (index, &picked) in frame.picked.iter().enumerate() {
            if picked < 0.004 {
                continue;
            }
            let Game { w, h, palette, .. } = FRONT[index];
            let (x, y) = (middle(index), LEDGE - h * 0.45);
            let color = palette.0;
            let halo = pen.radial(
                (x, y),
                w * 0.2,
                (h * 0.78).max(w * 0.2 + 1.0),
                &[(0.0, color.a(0.85)), (0.45, color.a(0.28)), (1.0, color.a(0.0))],
            )?;
            let to = Rect::new(x - 160.0, LEDGE - 330.0, 320.0, 330.0);
            let right = (to.x + to.w).min(575.0);
            unsafe { halo.SetOpacity(picked) };
            pen.fill_with(Rect::new(to.x, to.y, right.min(525.0) - to.x, to.h), &halo);
            let mut slice = to.x.max(525.0);
            while slice < right {
                unsafe { halo.SetOpacity(picked * (1.0 - (slice + 1.0 - 525.0) / 50.0)) };
                pen.fill_with(Rect::new(slice, to.y, 2.0, to.h), &halo);
                slice += 2.0;
            }
        }
        Ok(())
    }

    fn game(&self, pen: &Pen, frame: &Frame, index: usize, boxed: &Boxed) {
        let Game { w, h, lean, .. } = FRONT[index];
        let (x, picked) = (middle(index), frame.picked[index]);
        let lit = clamp(clamp(frame.led.at(x)) * (0.80 + 0.20 * picked));
        let grown = 1.0 + 0.035 * picked;
        // At rest a game stands on whole pixels of the screen, so its picture is sharp.
        let scale = pen.dpi() / 96.0;
        let left = x - w / 2.0;
        let aside = ((left * scale).round() / scale - left) * (1.0 - picked);
        let grow = Matrix3x2 { M11: grown, M12: 0.0, M21: 0.0, M22: grown, M31: 0.0, M32: 0.0 };
        let mut place = grow;
        if lean != 0.0 {
            place = place
                * Matrix3x2::translation(w / 2.0, 0.0)
                * Matrix3x2::rotation(lean)
                * Matrix3x2::translation(-w / 2.0, 0.0);
        }
        place = place * Matrix3x2::translation(x + aside, LEDGE - STRIP - 5.0 * picked);
        pen.moved(place, || {
            pen.fill(Rect::new(-w / 2.0 + 2.0, -h + 3.0, w + 1.0, h - 3.0), BLACK.a(0.5));
            let to = Rect::new(-w / 2.0, -h, w, h);
            pen.image(&boxed.unlit, to, 1.0);
            pen.image(&boxed.lit, to, lit);
        });
    }

    fn mark(&self, pen: &Pen, frame: &Frame, led: Color) -> Result<()> {
        let top = LEDGE - STRIP - MARK_HEIGHT;
        let lit = clamp(frame.band);
        pen.adding(true);
        let halo = pen.radial(
            (MARK_X, top + 75.0),
            20.0,
            190.0,
            &[(0.0, led.a(0.50 * frame.band)), (0.5, led.a(0.16 * frame.band)), (1.0, led.a(0.0))],
        )?;
        pen.fill_with(Rect::new(MARK_X - 190.0, top - 115.0, 380.0, LEDGE - top + 115.0), &halo);
        pen.adding(false);

        let k = MARK_HEIGHT / 27.0;
        let bright = lerp(0.42, 1.0, lit);
        let letter = pen.linear(
            (0.0, 2.5),
            (0.0, 29.5),
            &[
                (0.0, WALL.mix(WHITE, bright).a(1.0)),
                (0.62, WALL.mix(TEXT, bright).a(1.0)),
                (1.0, WALL.mix(TEXT.mix(LED, 0.34), bright).a(1.0)),
            ],
        )?;
        let shine = pen.linear(
            (0.0, 13.0),
            (0.0, 19.0),
            &[(0.0, WHITE.a(0.28 * lit)), (0.35, WHITE.a(0.0))],
        )?;
        let place = Matrix3x2::translation(-4.5, -2.5)
            * Matrix3x2 { M11: k, M12: 0.0, M21: 0.0, M22: k, M31: MARK_X - 23.0 * k / 2.0, M32: top };
        pen.moved(place, || {
            pen.fill_shape(&self.letter, &letter);
            let plain = |color: D2D1_COLOR_F| unsafe {
                pen.target.FillGeometry(&self.band, pen.solid(color), None);
            };
            plain(rgb(0x2a2348).mix(led, lit).a(1.0));
            if frame.band > 1.0 {
                plain(WHITE.a((frame.band - 1.0) * 1.6));
            }
            pen.fill_shape(&self.band, &shine);
        });
        Ok(())
    }

    /// Dust, seen only where there is light.
    fn dust(&self, pen: &Pen, frame: &Frame) {
        let seconds = frame.t / 1000.0;
        for mote in &self.motes {
            let up = (mote.p + seconds * mote.speed / 300.0) % 1.0;
            let y = LEDGE - 6.0 - up * 300.0;
            let x = mote.x + (seconds / mote.sway * std::f32::consts::TAU + mote.phase).sin() * 9.0;
            let light = clamp(frame.led.at(x))
                * smooth(0.0, 0.06, up)
                * (1.0 - smooth(0.45, 1.0, up))
                * (1.0 - smooth(500.0, 580.0, x));
            if light > 0.0 {
                pen.circle(x, y, mote.radius, rgb(0xd9cfff).a(mote.bright * light));
            }
        }
    }
}

/// A brush of one color, as solid along the shelf as the LED is lit there. `most`: what the light
/// is measured against.
fn along(pen: &Pen, color: Color, most: f32, led: impl Fn(f32) -> f32) -> Result<ID2D1Brush> {
    const EVERY: f32 = 5.0;
    let count = (WIDTH / EVERY) as usize;
    let level = |index: usize| led(index as f32 * EVERY).min(most) / most;
    let mut stops: Vec<(f32, f32)> = Vec::new();
    for index in 0..=count {
        let now = level(index);
        // Only where it bends: a level or a straight run needs its two ends.
        let straight = index > 0
            && index < count
            && (level(index - 1) - 2.0 * now + level(index + 1)).abs() < 0.0008;
        if !straight {
            stops.push((index as f32 / count as f32, now));
        }
    }
    let stops: Vec<_> = stops.into_iter().map(|(at, level)| (at, color.a(level))).collect();
    pen.linear((0.0, 0.0), (WIDTH, 0.0), &stops)
}

/// The app's icon, for high contrast, where there is no scene: the mark on its dark tile.
pub fn icon(pen: &Pen, x: f32, y: f32, size: f32) -> Result<()> {
    pen.round(Rect::new(x, y, size, size), size * 0.22, WALL.a(1.0));
    let k = size * 0.62 / 27.0;
    let place = Matrix3x2 {
        M11: k,
        M12: 0.0,
        M21: 0.0,
        M22: k,
        M31: x + size / 2.0 - 16.0 * k,
        M32: y + size / 2.0 - 16.0 * k,
    };
    let (letter, band) = (pen.shape(mark_letter)?, pen.shape(mark_band)?);
    pen.moved(place, || unsafe {
        pen.target.FillGeometry(&letter, pen.solid(TEXT.a(1.0)), None);
        pen.target.FillGeometry(&band, pen.solid(LED.a(1.0)), None);
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_games_stand_side_by_side_around_the_mark() {
        for index in 1..GAMES {
            assert!(middle(index) > middle(index - 1));
        }
        let half = MARK_HEIGHT / 27.0 * 23.0 / 2.0;
        assert!(middle(5) + FRONT[5].w / 2.0 < MARK_X - half);
        assert!(middle(6) - FRONT[6].w / 2.0 > MARK_X + half);
    }

    #[test]
    fn a_game_is_found_where_it_is_drawn() {
        for index in 0..GAMES {
            assert_eq!(game_at(middle(index), 380.0), Some(index));
        }
        assert_eq!(game_at(MARK_X, 380.0), None);
        assert_eq!(game_at(700.0, 380.0), None);
        assert_eq!(game_at(middle(3), 200.0), None);
    }

    #[test]
    fn the_dice_always_fall_the_same() {
        let mut dice = Dice(11);
        let first = dice.roll();
        assert!((0.0..1.0).contains(&first));
        assert_eq!(first, Dice(11).roll());
        assert_ne!(first, dice.roll());
    }
}
