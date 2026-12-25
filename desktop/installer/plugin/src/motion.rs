//! The window's motion, as numbers over time: the shelf's light, and the words that come and go.
//! It knows nothing of Windows; `stage.tick` is given the time passed, so any moment can be drawn.
//! Lengths and curves are the site's (`src/ui/tokens`): settle to arrive, leave to go, glide between.

use crate::view::{Face, Id, Item, Manner, Step, WIDTH};

pub fn clamp(value: f32) -> f32 {
    value.clamp(0.0, 1.0)
}
pub fn lerp(from: f32, to: f32, k: f32) -> f32 {
    from + (to - from) * k
}
pub fn smooth(from: f32, to: f32, value: f32) -> f32 {
    let k = clamp((value - from) / (to - from));
    k * k * (3.0 - 2.0 * k)
}

fn bezier(x1: f32, y1: f32, x2: f32, y2: f32, x: f32) -> f32 {
    if x <= 0.0 {
        return 0.0;
    }
    if x >= 1.0 {
        return 1.0;
    }
    let at = |a: f32, b: f32, t: f32| {
        3.0 * (1.0 - t) * (1.0 - t) * t * a + 3.0 * (1.0 - t) * t * t * b + t * t * t
    };
    let (mut low, mut high, mut t) = (0.0, 1.0, x);
    for _ in 0..18 {
        if at(x1, x2, t) < x { low = t } else { high = t }
        t = (low + high) / 2.0;
    }
    at(y1, y2, t)
}
pub fn glide(x: f32) -> f32 {
    bezier(0.45, 0.0, 0.15, 1.0, x)
}
pub fn settle(x: f32) -> f32 {
    bezier(0.16, 1.0, 0.3, 1.0, x)
}
pub fn leave(x: f32) -> f32 {
    bezier(0.4, 0.0, 1.0, 1.0, x)
}

/// The mark's middle, which the last light spreads from.
pub const MARK_X: f32 = 248.0;
/// The games on the front shelf, and each one's middle.
pub const GAMES: usize = 12;

/// How lit the shelf's LED is along it, from 0 to 1, and a little past it at the end.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Led {
    /// Lit up to `front`, at the brightness it rests at.
    Entering { front: f32 },
    /// `off`: how far the room has gone dark; `front`: where the light has got to.
    Working { off: f32, front: f32, entered: f32 },
    /// Lit all along, a brighter wave going out from the mark `t` ms after.
    Done { t: f32 },
    Failed { k: f32, front: f32 },
}

pub const RESTING: f32 = 0.88;

impl Led {
    pub fn at(&self, x: f32) -> f32 {
        let worked = |front: f32| lerp(0.05, 1.0, smooth(0.0, 46.0, front - x));
        let entered = |front: f32| RESTING * smooth(0.0, 80.0, front - x);
        match *self {
            Led::Entering { front } => entered(front),
            Led::Working { off, front, entered: before } => {
                (entered(before) * (1.0 - off)).max(worked(front))
            }
            Led::Done { t } => {
                let wave = ((x - MARK_X).abs() - t / 520.0 * WIDTH) / 90.0;
                1.0 + 0.3 * (-wave * wave).exp() * (1.0 - smooth(300.0, 900.0, t))
            }
            Led::Failed { k, front } => lerp(worked(front), 0.2, k),
        }
    }
}

/// One moment of the scene.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Frame {
    /// For what drifts: the shelves behind and the dust, in ms.
    pub t: f32,
    pub led: Led,
    /// The light's head: where, and how strong.
    pub head: Option<(f32, f32)>,
    /// How far each game is picked out.
    pub picked: [f32; GAMES],
    /// The mark's band, from 0 to 1, and a little past it at the end.
    pub band: f32,
    /// The shelves behind.
    pub wall: f32,
    /// How gray the light has gone.
    pub dead: f32,
    pub dust: bool,
}

#[derive(Clone, Copy, Debug)]
enum Phase {
    /// The first light, and then at rest.
    Shown,
    /// From the press; `band` and `wall` are where it found them.
    Working { band: f32, wall: f32, front: f32 },
    Done,
    Failed { band: f32, wall: f32, front: f32 },
}

#[derive(Clone, Copy, Debug)]
struct Ease {
    from: f32,
    to: f32,
    since: f32,
}

impl Ease {
    fn now(&self) -> f32 {
        lerp(self.from, self.to, settle(self.since / 480.0))
    }
    fn go(&mut self, to: f32) {
        if self.to != to {
            *self = Ease { from: self.now(), to, since: 0.0 };
        }
    }
}

/// Which game the light stops at, in turn.
const ROUND: [usize; 7] = [3, 8, 5, 10, 4, 6, 9];
const ROUND_EVERY: f32 = 2600.0;
const ENTRY: f32 = 1100.0;
/// The most of the shelf the light runs in a second.
const FASTEST: f32 = 0.55;

/// How long the rest of the light takes once Save State is there, which is not kept waiting.
const HURRY: f32 = 160.0;

/// An element on the screen, coming, there or going.
#[derive(Clone, Debug)]
pub struct Actor {
    pub item: Item,
    /// Since it came, less its turn: below 0 it waits.
    age: f32,
    /// Since it began to go.
    going: Option<f32>,
    /// Where it glides from, and for how long it has.
    from_y: f32,
    moving: f32,
    /// Fades where it is, without rising: a step's words.
    fades: bool,
}

impl Actor {
    /// How much it shows, and how far below its place it is.
    pub fn pose(&self, still: bool) -> (f32, f32) {
        let glided = (self.from_y - self.item.rect.y) * (1.0 - glide(self.moving / 280.0));
        let (shown, below) = if still || self.fades {
            (clamp(self.age / 180.0), 0.0)
        } else {
            let k = settle(self.age / 280.0);
            (k, 8.0 * (1.0 - k))
        };
        let left = match self.going {
            Some(age) if still || self.fades => 1.0 - clamp(age / 180.0),
            Some(age) => 1.0 - leave(age / 100.0),
            None => 1.0,
        };
        (shown * left, below + if still { 0.0 } else { glided })
    }
    pub fn going(&self) -> bool {
        self.going.is_some()
    }
    fn settled(&self) -> bool {
        self.age >= 280.0 && self.moving >= 280.0
    }
}

pub struct Stage {
    phase: Phase,
    /// Since the phase began, in ms.
    since: f32,
    /// What drifts has a clock of its own, which the pause button stops.
    drift: f32,
    pub manner: Manner,
    /// The progress there is, and the one shown, which runs after it.
    target: f32,
    shown: f32,
    breathing: bool,
    creeping: bool,
    /// Save State is there, and this was left to run.
    hurry: Option<f32>,
    picked: [Ease; GAMES],
    turn: usize,
    until_next: f32,
    pointed: Option<usize>,
    pub cast: Vec<Actor>,
}

impl Stage {
    /// `working`: it opens already at work, with no first light: an update, or another try.
    pub fn new(manner: Manner, working: bool) -> Self {
        let phase = if working {
            Phase::Working { band: 0.3, wall: 0.12, front: 0.0 }
        } else {
            Phase::Shown
        };
        Self {
            phase,
            since: if working || manner.still { 10_000.0 } else { 0.0 },
            drift: 0.0,
            manner,
            target: 0.0,
            shown: 0.0,
            breathing: false,
            creeping: false,
            hurry: None,
            picked: [Ease { from: 0.0, to: 0.0, since: 1e6 }; GAMES],
            turn: 0,
            until_next: 0.0,
            pointed: None,
            cast: Vec::new(),
        }
    }

    pub fn tick(&mut self, ms: f32) {
        self.since += ms;
        for actor in &mut self.cast {
            actor.age += ms;
            actor.moving += ms;
            if let Some(going) = &mut actor.going {
                *going += ms;
            }
        }
        self.cast.retain(|actor| actor.going.is_none_or(|age| age < 180.0));
        for ease in &mut self.picked {
            ease.since += ms;
        }
        if !self.manner.paused && !self.manner.still {
            self.drift += ms;
            self.pick(ms);
        }
        if self.creeping {
            // Opening: nobody can say how long, so it goes a tenth of what is left at a time.
            self.target += (0.95 - self.target).max(0.0) * (1.0 - 0.9f32.powf(ms / 300.0));
        }
        let left = self.target - self.shown;
        if self.manner.still || left <= 0.002 {
            self.shown = self.target;
        } else if let Some(run) = self.hurry {
            self.shown = (self.shown + run * ms / HURRY).min(self.target);
        } else {
            self.shown += (left * (1.0 - (-ms / 160.0).exp())).min(FASTEST * ms / 1000.0);
        }
    }

    /// The round of light, while nothing is asked of the scene.
    fn pick(&mut self, ms: f32) {
        if !matches!(self.phase, Phase::Shown) || self.since < ENTRY + 200.0 || self.pointed.is_some() {
            return;
        }
        self.until_next -= ms;
        if self.until_next <= 0.0 {
            self.choose(Some(ROUND[self.turn % ROUND.len()]));
            self.turn += 1;
            self.until_next = ROUND_EVERY;
        }
    }

    fn choose(&mut self, game: Option<usize>) {
        for (index, ease) in self.picked.iter_mut().enumerate() {
            ease.go(if game == Some(index) { 1.0 } else { 0.0 });
        }
    }

    /// The pointer is on a game, or on none.
    pub fn point(&mut self, game: Option<usize>) {
        if game == self.pointed || self.manner.still || !matches!(self.phase, Phase::Shown) {
            return;
        }
        self.pointed = game;
        if game.is_some() {
            self.choose(game);
        } else {
            self.until_next = ROUND_EVERY;
        }
    }

    pub fn work(&mut self) {
        if matches!(self.phase, Phase::Working { .. }) {
            return;
        }
        let frame = self.frame();
        let front = match frame.led {
            Led::Entering { front } => front,
            _ => WIDTH + 80.0,
        };
        self.pointed = None;
        self.choose(None);
        self.phase = Phase::Working { band: frame.band, wall: frame.wall, front };
        self.since = 0.0;
    }

    /// The work is this far along. It never goes back.
    pub fn progress(&mut self, target: f32) {
        self.target = self.target.max(clamp(target));
    }

    pub fn step(&mut self, step: Step) {
        self.breathing = step == Step::InstallingWebview;
        self.creeping = step == Step::Opening;
    }

    /// Save State's window is there: the light runs to the end, and then spreads.
    pub fn arrive(&mut self) {
        self.creeping = false;
        self.target = 1.0;
        self.hurry = Some(1.0 - self.shown);
    }

    /// Whether the light has reached the end of the shelf.
    pub fn full(&self) -> bool {
        self.shown >= 1.0
    }

    pub fn finish(&mut self) {
        self.phase = Phase::Done;
        self.since = 0.0;
    }

    pub fn fail(&mut self) {
        let frame = self.frame();
        self.phase = Phase::Failed { band: frame.band, wall: frame.wall, front: self.shown * WIDTH };
        self.since = 0.0;
        self.breathing = false;
        self.creeping = false;
    }

    /// The number to show.
    pub fn percent(&self) -> u32 {
        (self.shown * 100.0 + 0.001).floor() as u32
    }

    pub fn frame(&self) -> Frame {
        let t = self.since;
        let still = self.manner.still;
        let mut frame = Frame {
            t: self.drift,
            led: Led::Entering { front: WIDTH + 80.0 },
            head: None,
            picked: self.picked.map(|ease| ease.now()),
            band: 1.0,
            wall: 1.0,
            dead: 0.0,
            dust: !still,
        };
        // With animations off, one state gives way to the next by fading alone.
        let over = |length: f32| if still { clamp(t / 180.0) } else { glide(t / length) };
        match self.phase {
            Phase::Shown => {
                let front = glide(t / ENTRY) * (WIDTH + 80.0);
                frame.led = Led::Entering { front };
                if t < ENTRY {
                    frame.head = Some((front - 40.0, 1.0));
                }
                frame.band = smooth(500.0, 900.0, t);
                frame.wall = glide((t - 300.0) / 1000.0);
            }
            Phase::Working { band, wall, front } => {
                let off = over(360.0);
                let shown = if still { (self.shown * 100.0).floor() / 100.0 } else { self.shown };
                frame.led = Led::Working { off, front: shown * WIDTH, entered: front };
                if t > 200.0 && self.shown < 1.0 && !still {
                    let breath = if self.breathing {
                        0.775 + 0.225 * (self.drift / 1600.0 * std::f32::consts::TAU).cos()
                    } else {
                        1.0
                    };
                    frame.head = Some((shown * WIDTH, breath * clamp((t - 200.0) / 160.0)));
                }
                frame.band = lerp(band, 0.3, off);
                frame.wall = lerp(wall, 0.12 + 0.5 * shown, off);
            }
            Phase::Done if still => frame.led = Led::Done { t: 1e6 },
            Phase::Done => {
                frame.led = Led::Done { t };
                for (index, picked) in frame.picked.iter_mut().enumerate() {
                    let far = (crate::shelf::middle(index) - MARK_X).abs();
                    *picked = 0.55 * smooth(0.0, 1.0, settle((t - far * 0.9) / 480.0));
                }
                frame.band = if t < 180.0 {
                    lerp(0.3, 1.4, t / 180.0)
                } else {
                    lerp(1.4, 1.0, settle((t - 180.0) / 700.0))
                };
                frame.wall = lerp(0.62, 1.0, settle(t / 600.0));
            }
            Phase::Failed { band, wall, front } => {
                let k = over(480.0);
                frame.led = Led::Failed { k, front };
                frame.band = lerp(band, 0.45, k);
                frame.wall = lerp(wall, 0.1, k);
                frame.dead = k;
                frame.dust = false;
            }
        }
        frame
    }

    /// Whether anything changes from one frame to the next, and how soon it should be drawn.
    pub fn pace(&self) -> Pace {
        let words = self.cast.iter().any(|actor| actor.going() || !actor.settled());
        let picking = self.picked.iter().any(|ease| ease.since < 480.0);
        let running = match self.phase {
            Phase::Shown => self.since < ENTRY + 200.0,
            Phase::Working { .. } => self.since < 400.0 || self.creeping || self.shown != self.target,
            Phase::Done => self.since < 1000.0,
            Phase::Failed { .. } => self.since < 500.0,
        };
        if words || picking || running {
            Pace::Full
        } else if self.manner.still
            || self.manner.paused
            || self.manner.contrast
            || matches!(self.phase, Phase::Failed { .. })
        {
            Pace::Still
        } else {
            Pace::Rest
        }
    }

    /// The elements to show from now on. Those that stay glide to their place, those that go fade,
    /// and those that come rise one after another.
    pub fn show(&mut self, items: Vec<Item>, step_only: bool) {
        for actor in &mut self.cast {
            if actor.going.is_none() && !items.iter().any(|item| same(&actor.item, item)) {
                actor.going = Some(0.0);
                actor.fades = step_only;
            }
        }
        let first = self.cast.iter().all(|actor| actor.going());
        let wait = match (first, step_only) {
            // The very first: after the light has begun.
            (true, _) => 200.0,
            (_, true) => 0.0,
            _ => 100.0,
        };
        let mut turn = 0.0;
        for item in items {
            let there = self
                .cast
                .iter_mut()
                .find(|actor| actor.going.is_none() && same(&actor.item, &item));
            if let Some(actor) = there {
                if actor.item.rect.y != item.rect.y {
                    let now = actor.item.rect.y + (actor.from_y - actor.item.rect.y)
                        * (1.0 - glide(actor.moving / 280.0));
                    actor.from_y = now;
                    actor.moving = 0.0;
                }
                actor.item = item;
                continue;
            }
            // The window's own buttons are there from the first moment.
            let own = matches!(item.id, Id::Pause | Id::Minimize | Id::Close);
            let age = if own { 1000.0 } else { -(wait + turn) };
            if !own && !step_only {
                turn += 40.0;
            }
            let from_y = item.rect.y;
            self.cast.push(Actor { item, age, going: None, from_y, moving: 1000.0, fades: step_only });
        }
    }

    /// Everything where it will end up: the state as it is once nothing moves.
    pub fn settle_words(&mut self) {
        self.cast.retain(|actor| actor.going.is_none());
        for actor in &mut self.cast {
            actor.age = 1000.0;
            actor.moving = 1000.0;
        }
    }
}

/// Whether an element of one state is the same one in the next, there with other words perhaps.
fn same(before: &Item, after: &Item) -> bool {
    if before.id != after.id || before.look != after.look {
        return false;
    }
    match after.id {
        // Other words are another element: they cross-fade.
        Id::Step | Id::Note | Id::Line | Id::Link | Id::Reason => before.text == after.text,
        _ => true,
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pace {
    /// As often as the screen draws.
    Full,
    /// Thirty times a second.
    Rest,
    /// Only when something changes.
    Still,
}

/// Whether going from one state to another only changes the step's words.
pub fn step_only(before: &Face, after: &Face) -> bool {
    matches!((before, after), (Face::Work { .. }, Face::Work { .. }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(stage: &mut Stage, ms: f32) {
        let mut left = ms;
        while left > 0.0 {
            stage.tick(left.min(16.0));
            left -= 16.0;
        }
    }

    #[test]
    fn the_curves_start_and_end_where_they_should() {
        for curve in [glide, settle, leave] {
            assert_eq!(curve(0.0), 0.0);
            assert_eq!(curve(1.0), 1.0);
            assert_eq!(curve(-3.0), 0.0);
            assert!(curve(0.3) < curve(0.6));
        }
    }

    #[test]
    fn the_light_runs_after_the_progress_and_no_faster_than_it_should() {
        let mut stage = Stage::new(Manner::default(), true);
        stage.progress(0.7);
        run(&mut stage, 500.0);
        assert!(stage.shown > 0.2 && stage.shown < 0.29, "{}", stage.shown);
        run(&mut stage, 3000.0);
        assert_eq!(stage.percent(), 70);
        // It never goes back, whatever it is told.
        stage.progress(0.3);
        run(&mut stage, 500.0);
        assert_eq!(stage.percent(), 70);
    }

    #[test]
    fn opening_never_says_it_is_done_before_it_is() {
        let mut stage = Stage::new(Manner::default(), true);
        stage.progress(0.7);
        stage.step(Step::Opening);
        run(&mut stage, 60_000.0);
        assert!(stage.percent() < 96, "{}", stage.percent());
        assert!(!stage.full());
        stage.arrive();
        run(&mut stage, HURRY + 20.0);
        assert!(stage.full(), "Save State is there: nothing left to wait for");
        assert_eq!(stage.percent(), 100);
    }

    #[test]
    fn a_press_in_the_middle_of_the_first_light_does_not_jump() {
        let mut stage = Stage::new(Manner::default(), false);
        run(&mut stage, 500.0);
        let before = stage.frame();
        stage.work();
        let after = stage.frame();
        for x in [10.0, 300.0, 600.0] {
            assert!((before.led.at(x) - after.led.at(x)).abs() < 0.06, "at {x}");
        }
        assert_eq!(before.band, after.band);
        assert_eq!(before.wall, after.wall);
    }

    #[test]
    fn at_rest_the_light_goes_from_game_to_game_until_it_is_paused() {
        let mut stage = Stage::new(Manner::default(), false);
        run(&mut stage, 2500.0);
        assert!(stage.frame().picked[ROUND[0]] > 0.99);
        run(&mut stage, 2600.0);
        assert!(stage.frame().picked[ROUND[1]] > 0.99);
        assert!(stage.frame().picked[ROUND[0]] < 0.01);
        stage.manner.paused = true;
        let before = stage.frame();
        run(&mut stage, 6000.0);
        assert_eq!(stage.frame(), before);
        assert_eq!(stage.pace(), Pace::Still);
    }

    #[test]
    fn with_animations_off_nothing_moves_by_itself() {
        let mut stage = Stage::new(Manner { still: true, ..Manner::default() }, false);
        run(&mut stage, 1000.0);
        let before = stage.frame();
        assert_eq!(before.head, None);
        run(&mut stage, 9000.0);
        assert_eq!(stage.frame(), before);
        assert_eq!(stage.pace(), Pace::Still);
    }
}
