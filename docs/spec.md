# Save State: product and UX spec

- **Status:** approved, and amended on 12 Oct 2026 by [ADR 002](adr/002-visual-direction.md).
  Written and built on 25 Oct 2026: two statuses (3.12), hiding adult games (3.13), archiving a
  game (7.4), wishing for a game on one platform (7.5), separating a version (7.6) and a game
  only I see (11.1). Written and built on 25 Oct 2026: playing a game (7.7), with the desktop
  app of [ADR 005](adr/005-desktop-app.md), all but its hours.
- **Date:** 12 Oct 2026
- **Builds on:** [research](research.md) and [ADR 001](adr/001-game-entry-model.md)

This document says what Save State does and how it behaves. How it is built (versions, services,
hosting) is Phase 3.

**Visual direction.** This spec was written around my first recommendation, Vitrine. That
direction was built and rejected: it read as a library of books. The direction is now
**Backlit**, a game room's lit display wall, and games stand with their covers toward you.
[ADR 002](adr/002-visual-direction.md) records the change. Sections 3, 9, 13 and 14 below
have been rewritten to match; everything else is as approved.

**Lines marked "Done when"** are the acceptance checks for each feature. They become tests.

## Contents

1. [What Save State is](#1-what-save-state-is)
2. [Pages and addresses](#2-pages-and-addresses)
3. [The library](#3-the-library)
4. [Adding games](#4-adding-games)
5. [Filters](#5-filters)
6. [Sorting](#6-sorting)
7. [Game detail](#7-game-detail)
8. [Data model](#8-data-model)
9. [Themes](#9-themes)
10. [Languages](#10-languages)
11. [Access](#11-access)
12. [Screen sizes and touch](#12-screen-sizes-and-touch)
13. [Accessibility](#13-accessibility)
14. [Motion](#14-motion)
15. [Landing page](#15-landing-page)
16. [Speed targets](#16-speed-targets)
17. [For AI assistants](#17-for-ai-assistants)
18. [Out of scope](#18-out-of-scope)
19. [Decisions I made for you](#19-decisions-i-made-for-you)

---

## 1. What Save State is

A game library for anyone. It does two things: add games, and browse them on a shelf with
strong filters and sorting. Anyone can sign up for a shelf of their own, public or private
([ADR 004](adr/004-one-library-per-account.md)). Mine is `/u/lucas`.

**Two kinds of visitor**

| Who | Can do |
| --- | --- |
| Anyone | Browse any public shelf, open games, filter, sort, switch views, change theme and language; sign up |
| An account, signed in | All of that, plus, on its own shelf: add, edit and remove games, and save smart shelves |

**Principles**

1. **The games supply the color.** Covers are large. The interface around them is quiet.
2. **One game, one entry.** Platforms are copies of it ([ADR 001](adr/001-game-entry-model.md)).
3. **Every view shows the same library.** Shelf in 2D, shelf in 3D, wall and list share one
   order, one set of filters and one address.
4. **The address is the state.** Any filtered, sorted, grouped view can be bookmarked or sent.
5. **Motion answers an action.** Nothing moves for its own sake, and everything has a calm
   version.

---

## 2. Pages and addresses

Every address starts with the language: `/en/…` or `/pt-BR/…`. A visit to `/` goes to the
language the browser asks for.

| Address | What it is |
| --- | --- |
| `/en` | Landing page: what Save State is, told with an example shelf ([section 15](#15-landing-page)) |
| `/en/foundations` | The design foundations, for reference: unlisted, not indexed |
| `/en/u/{handle}` | An account's library. Filters, sort, grouping and view live in the query string. |
| `/en/u/{handle}/shelves/{name}` | A saved smart shelf: the library with a stored filter, sort and grouping |
| `/en/u/{handle}/trophies` | Trophy wall: completed games and stats |
| `/en/u/{handle}/game/{slug}` | A game's page, however it is reached (ADR 009). |
| `/en/sign-up` | A shelf of one's own: name, handle, email address, password, public or private |
| `/en/sign-in` | Sign-in, with an email address or handle, and a password |
| `/en/settings` | Settings ([section 2.1](#21-settings)): every page below, by whose it is, each with what it holds. A phone starts here |
| `/en/settings/profile` | The account's: the shelf's name and handle |
| `/en/settings/privacy` | Privacy & content: who can see the shelf and hiding my private games from myself (the account's, 11.1), and hiding adult games (this device's, 3.13) |
| `/en/settings/platforms` | The account's: the platforms it syncs from ([section 4.4](#44-from-a-store-or-console)), and the computers with Save State for Steam ([section 4.8](#48-scores-and-private-games-in-steam)) |
| `/en/settings/security` | The account's: the password, signing out everywhere, and, last, deleting the account |
| `/en/settings/appearance` | This device's: the theme, the colors ([section 9](#9-themes)), the language and experimental views (3.6) |
| `/en/settings/app` | In Save State for Windows alone: starting with Windows, and this computer's name (7.3). A browser is told the page is the app's |
| `/en/settings/download-sources` | In Save State for Windows alone: download sources (7.10) |
| `/en/settings/download-services` | In Save State for Windows alone: Real-Debrid, one card per service (7.10) |
| `/en/downloads` | In Save State for Windows alone: what is being downloaded on this computer (7.10). A browser goes home |
| `/en/welcome` | In Save State for Windows alone, signed out: where it opens (7.7). A browser goes home |
| `/en/account/start` | Setting a new shelf up, where signing up leads: the platforms to bring games in from, and the way to placing them ([section 4.6](#46-setting-a-new-shelf-up)) |
| `/en/account/unsorted` | One's unsorted games, to rate and give a status, one at a time or many at once, or to archive or remove; Organize's first tab ([section 4.5](#45-placing-what-a-sync-brought-in)) |
| `/en/account/hours` | The games whose stores report far past IGDB's time, to take idle time out of; Organize's second tab ([section 4.7](#47-hours-a-store-counted)) |
| `/en/account/archived` | One's archived games, to bring back; Organize's third tab ([section 7.4](#74-archiving-a-game)) |
| `/en/account/duel` | The duel: my games two at a time, in a bracket, until one is left to play next ([section 3.14](#314-the-duel-choosing-what-to-play-next)) |
| `/en/connect` | Allowing a computer's Save State for Steam into one's account, by the code Steam shows ([section 4.8](#48-scores-and-private-games-in-steam)). Not listed by search engines |
| `/en/privacy` | What Save State keeps about a person, where, who sees it, and how to remove it, Save State for Windows' saves and downloads included; last, whose marks Steam, Nintendo, PlayStation and Xbox are |
| `/en/terms` | The terms for using Save State, its API and Save State for Windows: one's account and shelf, fair use, other services, downloads, saves, what Save State can't promise, and changes |
| `/llms.txt` | A plain-text guide to the site for AI tools |

The addresses from before accounts (`/en/library`, `/en/game/…`, `/en/shelves/…`,
`/en/trophies`) move for good to the same page under `/en/u/lucas`, query string kept. So do the
account page and its Settings tab (`/en/account` to Profile, or to Platforms when it carries how
linking Steam went; `/en/account/settings` to `/en/settings`).

Library query string, in full:

```text
/en/u/lucas?q=status:backlog+genre:rpg+-theme:horror
           &sort=-rating&group=platform&view=shelf
```

| Parameter | Values | Default |
| --- | --- | --- |
| `q` | A filter query ([section 5](#5-filters)) | empty: everything |
| `sort` | A sort key, `-` in front for descending ([section 6](#6-sorting)) | `title` |
| `group` | `none`, `platform`, `status`, `year` | `platform` |
| `view` | `shelf`, `wall`, `list` | `shelf` |
| `seed` | Only with `sort=random`: keeps a shuffle stable | none |

2D or 3D is **not** in the address. It is a per-device preference, and 3D is offered only with
experimental views on ([section 3.6](#36-switching-2d-and-3d)).

**The library opens the way I left it** (issue 149). The view, grouping and sort I last chose in
the toolbar are remembered on this device, for every shelf, mine or anyone's, and a library
address that names none of the three opens arranged that way: the header's link, a bookmark of
`/en/u/{handle}`, a new tab, Save State for Windows starting. The remembered parts are then written
into the address, in place, without a new step in history, so the address still says exactly what
is shown. An address that names any of them shows only what it names, and opening it remembers
nothing: only the toolbar does. A shuffle is remembered as a shuffle, with a new seed each time,
and a sort or grouping that no longer exists is the default. A smart shelf keeps its own grouping
and sort; only the view applies to it, and only its view is remembered from it. It is kept in a
cookie, `shelf_arrangement`, the one place the server can read it too: the library's first screen
is drawn for each visit anyway, so it arrives already arranged. With cookies blocked, the defaults
apply. Following me across devices would mean reading the account on the server: not built.
Ready to play stays a choice of the device's (spec 7.7), kept apart.

**Header, on every page:** the name; Library and Trophies of the shelf in the address (or,
elsewhere, one's own); a search field over it; theme switch, language switch. On the right, a
visitor's Sign in and Create your shelf, or, signed in, a menu: My shelf, Account, Sign out.
On one's own shelf, an Add button; signed in, Hide now while there is something to hide (11.1).
On a phone (below `md`) the links, a visitor's ways in, the theme and the language switch fold
into one menu, the language last and said in full in that language ("Ler o Save State em
português"), so the name keeps its place from 23rem, signed in too. **Footer:** credit to IGDB.com, Privacy, and the sign-in link.

**Done when**

- Loading any library address directly shows exactly the state it describes.
- A library address that names no view, grouping or sort opens as the toolbar last left a library
  on this device, with nothing drawn first in the default arrangement.
- Back and forward step through filter, sort, group and view changes.
- An unknown or malformed parameter falls back to its default and never shows an error page.

### 2.1 Settings

One area (issue 152), each page an address of its own, under three headings that say whose the
choices are: **Account** (Profile, Privacy & content, Platforms, Security), the same wherever I
sign in; **This device** (Appearance), only in this browser; and **Save State for Windows** (App,
Download sources, Download services, Saves), only in the app, whose code and words only the app fetches
(ADR 007, decision 4). Beside each setting's title a small tag says **Account** or **This device**,
instead of the body text explaining it; hiding adult games sits in Privacy & content, where people
look for it (Steam's store preferences, Discord's Content & Social, Hydra's Content & gameplay),
tagged as this device's.

On a wide window a side list stands beside each page, the current one marked by a lit line and
`aria-current`; narrower, a page opens with the way back to the list of every page, `/en/settings`,
which is where the account menu's **Settings** leads. A page of the app's opened in a browser says it
is Save State for Windows' and offers the way back, rather than "not found". Switches act at once; forms
have a Save button. Deleting the account is last on Security, in a bordered box with a warning.

Based on: Hydra's settings (read from its code: a side list of categories with icons, group
headings, debrid services together, content filters apart from downloads), Microsoft's guidelines
for app settings (one-word labels, a toggle for on and off, a change applies at once), and the
research in issue 152 (Steam, Discord and GitHub, from their help pages: they need a sign-in to
open). Organize stays out of Settings: it is work on the library, not a choice.

**Done when**

- Every setting has one home, and a page's tag says whose it is.
- The old addresses lead to the new pages, query string kept.
- Start with Windows can be changed from the app's page, and the tray's check follows.

---

## 3. The library

### 3.1 Layout

Desktop:

```text
┌────────────────────────────────────────────────────────────┐
│ Save State Library   Trophies   [ Search ]   Add   ◐   PT  │
├────────────────────────────────────────────────────────────┤
│ 214 games     61 finished     2,340 hours                   │
│                                                            │
│ All  Playing  Backlog  Completed  Dropped  Wishlist        │
│ Filters 2   Group Platform   Sort Title                     │
│                                         Shelf  Wall  List  │
│ Genre: RPG  x     Not theme: Horror  x     Clear all        │
├────────────────────────────────────────────────────────────┤
│ PlayStation 4    38                                        │
│ ▮▮▮▮▯▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮                     │
│ ══════════════════════════════════════════════════         │
│ Nintendo Switch    27                                      │
│ ▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮                                │
│ ══════════════════════════════════════════════════         │
└────────────────────────────────────────────────────────────┘
```

Phone:

```text
┌──────────────────────────┐
│ Save State         ◐  PT │
│ PS4 38   Switch 27   PC  │  shelf tabs: swipe sideways
├──────────────────────────┤
│ ▮▮▮▮▮▮▮▮▮▮▮              │
│ ════════════════════     │
│ ▮▮▮▮▮▮▮▮▮▮▮              │
│ ════════════════════     │
│                          │
├──────────────────────────┤
│ Filters   Sort   View  + │  within thumb reach
└──────────────────────────┘
```

**Controls**

| Control | Does |
| --- | --- |
| Status row | One tap filters to a status. The commonest filter gets the shortest path. Unsorted is in it only while a shelf has unsorted games, and Someday and Retired only while it has a game in one (3.12). Not shown from 1536px, where the filters' column has the statuses (12), unless that column is hidden. |
| Filters | Opens the filter panel. Shows how many conditions are active. Not shown from 1536px, where the panel stands beside the library (12) and Hide filters takes its place. |
| Group | None, platform, status, year |
| Sort | The sort key and direction |
| Shelf, Wall, List | Switches view |
| 2D, 3D | Only in Shelf view, with experimental views on (3.6). Two labeled buttons, with the current one pressed. |
| Covers, Compact | The same: only in Shelf view, with experimental views on (3.6). |
| Active filter chips | One per condition, each removable, with Clear all |
| Search | Finds games in the library by title as you type. It also accepts filter syntax. |
| Stats line | Games, finished, hours. Reflects the current filter. |

### 3.2 Words used below

| Word | Means |
| --- | --- |
| **Shelf** | One group of games (a platform, a status, a year), with a label and a count |
| **Ledge** | One physical row. A long shelf wraps onto several ledges. |
| **Box** | One game as an object: a game case. Its shape and plastic color follow the platform's real case ([research, section 4](research.md#4-physical-inspiration)). |
| **Cover-out** | A box standing with its cover toward you. This is how games stand on the shelf ([ADR 002](adr/002-visual-direction.md)). |
| **Compact** | The dense option, experimental (3.6): boxes stand spine-out, so more fit on a ledge. A spine shows a platform band and the title, and is generated, because IGDB has no spine art. |
| **LED** | The light bar along the back of each ledge. Its color follows the game in focus. |

**How a box shows its state.** Never by color alone:

| State | On the shelf |
| --- | --- |
| Backlog | Stands in the row |
| Playing | Stands forward of the row, and its shelf's label carries a "playing" marker |
| Someday | Stands set back from the row, toward the wall; in 2D, a little smaller and in shade (3.12) |
| Completed | A small foil seal on the cover's corner |
| Retired | A small matte square tag on the cover's corner, with an infinity sign (3.12) |
| Dropped | Leans against its neighbor |
| Wishlist | An outlined placeholder with a faint cover, not a solid box |
| Unsorted | A small matte square tag on the cover's corner, with an inbox, as the wall's mark: brought in by a sync, waiting to be placed (4.5) |
| Owned only digitally | A cover with no case around it |
| Owned on more than one platform | A small count on the box's foot |

A box's name says all of it in words. For the eye, "What the marks mean", by the totals on the
shelf, the wall and the list, opens a key: each state drawn as a box in small stands, or as the wall's mark
at a cover's foot, beside its words (step 10's review, 01, finding 11).

**Which box a game shows.** Grouped by platform, each copy stands on its own platform's shelf
in that platform's case. Otherwise the game shows one box: the copy I chose for display, or the
first one I added.

### 3.3 Shelf in 3D

Built to look best on a desktop. Experimental: offered only with experimental views on (3.6).

- **Scene.** A game room's display wall. Each shelf is a bay of black ledges, and the bays run
  left to right. Every ledge has an LED bar along its back edge, so the boxes in front of it
  are backlit. A label on the ledge names each shelf and its count.
- **Camera.** It travels sideways along the wall, as a visitor would walk. Scroll, trackpad,
  drag, arrow keys, Page Up, Page Down, Home and End all move it. It eases to a stop and cannot
  leave the wall.
- **Index.** A column of ticks at the edge, one per shelf. Clicking a tick takes the camera
  there. It is also the keyboard and screen-reader route between shelves.
- **Hover or focus.** The box comes toward you and glows, and its ledge's LED glides to that
  game's color. A small label gives title, platform and status.
- **Pull.** Click or Enter. The box slides out and turns to face you, the camera moves in a
  little, the wall behind dims, and the detail opens beside it. Escape or Back puts it back.
- **Detail by distance.** Far boxes show a blur of their cover's colors. Nearer ones get small
  covers. The nearest get full covers. The pulled box gets the largest.
- **When 3D cannot run.** No WebGL, a lost graphics context, or sustained low frame rate: the
  view changes to 2D and says so in one line. Nothing is lost.

### 3.4 Shelf in 2D

Built to feel best on a phone and on modest hardware. It is a design of its own, not a fallback.

- **Layout, desktop and tablet.** Shelves stack down the page. Each wraps onto as many ledges
  as the width needs. The page scrolls normally.
- **Layout, phone.** One shelf fills the screen. Swipe sideways for the next shelf; a row of
  tabs at the top shows where you are. Scroll down through that shelf's ledges. The tabs are the
  shelves' names in the headings' type, the current one underlined: they stand where the shelf's
  heading stood, and don't look like the status row's pills, which filter. Tab stops at the
  current one; arrows, Home and End move between them. A shelf longer than the screen fades into
  the wall at its foot while there is more of it. The controls are one row at the bottom, where
  a thumb reaches: Filters, the sort and its direction, and one menu for the view, the grouping
  and the wall's cover size (step 10's review, 01, finding 7: the first screen had left a
  quarter of itself to the games). On a screen under 36rem tall (a phone at 400% zoom, a phone held sideways) the
  shelves stack and the page scrolls, controls on top, as wider (WCAG 1.4.10).
- **Boxes.** Covers toward you, each in its platform's case: real proportions, the plastic's
  color, a band across the top. Cases differ in height and width, so the row has a real
  silhouette. In the compact option they stand spine-out instead, each spine wide enough to
  tap (at least 24px).
- **Depth.** Three layers move at slightly different rates on scroll: wall, ledge and shadow,
  spines. The total shift is small, about 12px.
- **Light.** Each ledge is lit from behind by its LED bar: a line of light at the ledge, a glow
  on the wall behind the boxes, and a halo round each box. The LED takes the color of the game
  in focus, and returns to violet when nothing is.
- **Hover or focus (desktop).** The box lifts toward you and its neighbors move aside a few pixels.
- **Pull (desktop).** Click or Enter. The box comes forward and its cover grows into the
  detail view.
- **Tap (phone).** The box lifts and the game's page opens (7.2).
- **Scrub (phone, compact option).** Press and slide a finger along a ledge. Each spine tips
  out as the finger passes, with its title shown above. Lift to select. This is how a narrow
  spine is chosen precisely.

### 3.5 What both shelf views must do

| Capability | 2D | 3D |
| --- | --- | --- |
| Same games in the same order | Yes | Yes |
| Filter, sort, group, search | Yes | Yes |
| Reordering animates | Yes | Yes |
| Hover or focus preview | Yes | Yes |
| Open detail with a shared-element transition | Yes | Yes |
| Full keyboard use | Yes | Yes |
| Full screen-reader use | Yes | Yes |
| State marks from 3.2 | Yes | Yes |
| Light and dark themes with different lighting | Yes | Yes |
| Calm version under reduced motion | Yes | Yes |
| Works by touch | Yes | Yes, though 2D is the default there |

### 3.6 Switching 2D and 3D

**Experimental views.** The 3D shelf and the compact shelf are unfinished: in 3D covers are
hard to read, and spines make games hard to recognize (issue 63). They stay out of sight until
I turn on **Experimental views** (Visualizações experimentais) in my settings, a switch with
a line that says they are unfinished and may look or work wrong.

- It belongs to this device, like the theme: off in a fresh browser, kept over a reload and
  over a restart of Save State for Windows.
- While it is off, the shelf is 2D with covers. Neither pair of buttons is shown, `D` does
  nothing and is not in the list of keys, and a choice of 3D or compact stored before cannot
  bring either back, from the first paint on.
- Turned on, both pairs of buttons appear in the library's row of controls, under a label
  "Experimental" with a flask. The shelf stays in 2D with covers until I press 3D or Compact.
- Turned off, the shelf goes back to 2D with covers and the choices made under it are
  forgotten. Filters, sort and grouping are in the address, so nothing else changes.

**Default**

| Situation | Starts in |
| --- | --- |
| Every device | 2D |
| No WebGL | 2D, and the 3D button is disabled with a reason |

Once I press either button, that choice is remembered on this device.

**Covers or spines.** Beside 2D and 3D sits a second pair of buttons: Covers and Compact.
Covers is the default everywhere. Compact stands the boxes spine-out. It is also a per-device
choice, it is not in the address, and it works in both 2D and 3D.

**The switch itself**

- The game nearest the center of the view, or the focused game, is the **anchor**. After the
  switch the anchor is in the same place on screen. That is what "keeps my position" means:
  the two views lay shelves out differently, so pixels cannot match, but the place in the
  library does.
- Filters, sort, grouping, search and focus are untouched.
- Going to 3D, the wall tilts back and the boxes gain depth around the anchor. Going to 2D,
  it flattens. About 700ms.
- Under reduced motion: a 200ms crossfade.
- The 3D code is downloaded the first time 3D is opened, not before.

**Done when**

- Every library test passes in both views.
- Switching views leaves the address unchanged and the anchor game on screen.
- The choice survives a reload and a new visit on the same device.
- A device that has never chosen gets 2D, a desktop too.
- With experimental views off, nothing a control, a key or a stored choice does shows 3D or
  compact.
- With 500 games the 3D view holds 60 frames per second on a mid-range laptop.

### 3.7 Grouping

| Group by | Shelves | Order |
| --- | --- | --- |
| Platform | One per platform I own games on, plus "Not owned" | By family, newest generation first |
| Status | Playing, Backlog, Someday, Completed, Retired, Dropped, Wishlist, Unsorted | That order |
| Year | One per release year | Newest first |
| None | One shelf | |

- A game owned on two platforms stands on both platform shelves. Counts in the stats line and
  in filters count it once.
- Empty shelves are not shown.
- The sort applies inside each shelf.
- A shelf can be collapsed, on anything wider than a phone (a phone shows one shelf at a
  time). Collapsed shelves are remembered on this device.

### 3.8 Wall and List

**Wall.** Covers in a grid, the Letterboxd way: dense, with almost no chrome. Three sizes. A
small status mark sits in each cover's corner, with a lock for a private game, the way Steam's
library grid carries a small badge; the cover's platforms come up beside it only while it is
pointed at or reached by the keyboard, leaving out the shelf's own when the wall is grouped by
platform. No band crosses a cover (the owner, 22 Nov 2026). Shelf labels stay pinned while their games
scroll past, on a phone too. At rest a label sits on the wall like the shelf's and the list's
headings; only once pinned does it take a band of wall color, so no cover shows through it. The
trophy wall's year labels do the same.

**Every cover whole** (issue 193, 10 Nov 2026). Each cover stands in a 2:3 frame, the shape of
Steam's capsules and so of most covers since ADR 010. A cover of that shape, or within a twentieth
of it, fills its frame. On the wall the frame is 7:10 (22 Nov 2026), between Steam's 2:3 and IGDB's
3:4, and a cover within 11% of it fills it: both shapes lose about 3% a side, so a logo that runs
to the cover's edge may touch it, and no row of covers is striped by bands. A version's own cover,
whose shape the library file doesn't keep, is taken there as a capsule from Steam and as 3:4 from
IGDB, so it fills the frame too. Any other, such as IGDB's 3:4 elsewhere, stands whole inside it, centered, over a
blur of itself a little darker, so nothing is cut from a logo or a title and every row keeps one
height. The owner, on 10 Nov 2026, of a cover cut short on the wall and whole on its page: "I
think the proportion of the game covers inside the 'mural' view is wrong." Add a game keeps
IGDB's 3:4, as its results are IGDB's. The trophy wall and its perfect games take the 2:3 frame. On
the shelf, a download stands with no case, at its cover's own shape and its case's height (11 Nov
2026); a copy in a case keeps its platform's case, as a case's shape says what it is for.

**A row's thumbnail is IGDB's** (11 Nov 2026). Where a cover is a thumbnail a few dozen pixels
wide (the list view's rows, the list beside a game, Organize, the account page's lists of archived
games and of hours, a game's versions in Mine, the trophy page's facts and waiting games), it is
IGDB's where the game has one, in a 3:4 frame it fills. Steam keeps no cover narrower than 300
pixels, about 65 KB, where IGDB's 90-pixel file is about 6, and a list's first screen fetched ten
times the bytes it needed. A game with only Steam's fills the frame the same way, a hair cut at a
size where none shows. A cover drawn as a cover, on the shelf, the wall or a game's page, stays
Steam's.

**Banners** (built 11 Nov 2026). The owner, on 11 Nov 2026: "I want a new view called banner view
[...] Similar to what hydra, steam, has". Each game a wide card, as Steam's lists and Hydra's
library show games: the header of its store page on Steam, 460 by 215 with its name drawn in, or,
for a game not there, IGDB's key art in the same frame. Under it, its title and one line of what is
mine: status in words beside its mark, the platforms I have it on, my hours and my rating. As many
to a row as fit at about 19rem: six or seven on a wide screen, one on a phone. Grouped and folded as
the wall is, with the same pinned labels; opening one goes to the game's page without the cover
growing from it, as a wide banner can't become a tall cover. A banner that can't be loaded shows the
title in type over its cover's colors.

**List.** One compact row per game, for fast scanning:

| Column | Notes |
| --- | --- |
| Cover | Thumbnail |
| Title | With the year |
| Platforms owned | Each with Physical or Digital, in words (a cartridge is no disc) |
| Status | |
| My rating | |
| IGDB rating | |
| Playtime | |
| Added | |
| Completed | |

Clicking a column heading sorts by it, which is the same sort as everywhere else. On a phone
the list keeps cover, title, platforms and status, and the rest move into the row's expanded
state.

Both views render only the rows on screen, so 1,000 games scroll as smoothly as 50.

### 3.9 Trophy wall and stats

**Trophy wall** (`/trophies`). Every completed game, face-out, each under its own light, grouped
by the year I finished it, newest first. Under each: title, date finished, hours, my rating.
The light is a small lamp above the cover throwing the game's own color down the wall, fading
out softly with no edge to it, and the cover stands on a short plinth. A trophy opens the game's page. A game finished on a day I
never recorded stands last, under "Day not recorded".

**Above the wall, its figures** (the first three phases of issue 68, built 28 and 29 Oct 2026).
The owner asked for the trophy page to become "a personal gaming museum", after Steam Replay and
PlayStation Wrap-Up: "Every statistic should tell a story, and every story should let users
explore the games behind it."

- **In chapters** (redrawn 29 Oct 2026, when the owner found the figures "thrown on the screen
  everywhere"). The figures read in order, each chapter a title, a line on what it holds, and
  a board of panels on one grid: **Overview** (the headline, what the figures say, the
  records), **Timeline** (when), **Taste** (what is finished, ratings, series),
  **Achievements**, **Vault**, **Backlog** (still to play) and **Wall**, the trophies
  themselves. Links to each stay in view under the site's header to the page's end, plain
  links that work without a script; a chapter with nothing to say has no link. Every panel is
  the same surface, title and padding; figures stand in one band split by hairlines; records
  and sentences are cards, gathered in one panel on a phone; ranked lists carry their columns'
  heads once rather than words on every row. Labels and axes are mono capitals, names and
  sentences plain, the figures that matter in the wide title face.

- **Which trophies.** One row above everything it scopes: All time, then each year something
  was finished in, newest first; and a filter in the library's own language (`genre:rpg
  owned:switch`), with Clear. Both are in the address (`?year=2025&q=genre:rpg`), so a page of
  one year or one filter can be shared, and both work before the page is alive. A year is the
  games finished in it; a filter is the games it matches, as in the library, `keyword:` aside
  (keywords are not in the library file). Every figure below is of the same games. A year or
  filter that leaves nothing says "No finished game matches", with the way back to all time.
- **The headline.** Games finished, large, and under it how many this year and the share of
  started games finished. Beside it: hours played, across the whole library (of one year: the
  hours on its games), said to be the time with each game open (4.7), the average of my ratings (of every game I rated, or of the year's
  games), the median hours of a finished game, and games dropped. The finished game I played
  longest and the platform I played most on are records.
- **What the figures say** (phase 2). Under the headline, up to six sentences, each from enough
  games to mean something and each with the way to its games:
  - this year against the years before: the best yet (past a year of three or more), ahead of
    all of last year, or a few short of it;
  - a game finished in this month of an earlier year;
  - this year's leading genre, when it is not the favorite of all time;
  - the genre I finish most of what I start, ten points or more above the rest (five started
    or more);
  - the developer I rate highest (three of its games rated);
  - how my ratings stand against IGDB's players' (ten games or more, three tenths apart or
    more);
  - how long I take against IGDB's normal playthrough (five games, a quarter longer or a fifth
    shorter);
  - whether the games I finish came out long before (five years or more, for half of ten
    games or more) or only just.

  Of one year's page, only the ones about its own games. Phase 3 adds up to two of the
  achievements, of all time only: this year's unlocks past all of last year's, or every year's
  before (twenty or more); the game fewest achievements from perfect; and the rarest unlock,
  when fewer than 5% of Steam's players have it.
- **Year by year** (the timeline, of all time). A row for every year from the first finish to
  this one, the latest first: its twelve months, darker for more, how many it finished on a bar
  against the busiest year, and what my years say of it: the genre that led it (when one leads
  with two or more, of three or more games), the one it took over from, the best year marked,
  and the milestones reached in it, the 1st, 10th, 25th, 50th, 100th, 250th, 500th and 1000th
  finish and the first game I rated 10. Each year leads to its page; each month to the library
  filtered to the games finished in it (`completed:2025-08`). On a phone what led the year goes
  under its months.
- **Month by month** (the timeline, of one year). Its twelve months as columns, each leading
  to its games. The way back to every year is the period's All time.
- **What is finished.** The eight genres, themes and platforms with the most games finished,
  most first, each with the share of its started games finished once five were started. A
  platform counts every game owned on it, as `owned:` does. Each leads to those games in the
  library. Phase 2 adds five each of modes, perspectives, developers and publishers, and the
  games finished by the decade they came out in (each decade leads to `year:2010..2019`).
  - **Rank by** Finished, Hours (on the games finished), Rating (my average, once three of the
    kind's finished games are rated) or Share finished (once five were started; of all time
    only, since a year's games began whenever they did). The choice is in the address
    (`?by=hours`) and kept by the period, the filter and every way onward. A kind without
    enough to say the measure is left out of that ranking. A rating or a share is drawn against
    the whole; a count or hours against the longest. Each row also says how many it finished.
- **Ratings** (phase 2). How my ratings fall, a column for each point (a half step with the
  point below), each leading to the games of that rating (`rating:8..8.5`). Then mine against
  IGDB's players', one dot a game, on a square where the dashed line is where the two agree;
  both axes start at the same round point under the lowest rating, so the dots spread. Only
  games ten or more IGDB players rated are drawn, and only from five. Under it, the average gap
  in words, and the games I rated 1.5 points or more above IGDB's, and below, the widest first.
- **Series** (phase 2, of all time). How far through each series or franchise on the shelf I
  am: those with two games or more and one finished, the most finished first, eight of them,
  as a bar of finished over had. Wishlist games are not had, and a retired one had no end to
  reach, so neither counts. A series and a franchise of the same name are one. Opened, a series
  lists its games by release with their status, and leads to them in the library. Beside the
  title, how many are finished whole. Only the games on the shelf are known: how many a series
  has in all is IGDB's to say, and is not asked.
- **Achievements** (phase 3). From what Steam last said, for every game of the page's filter,
  whether finished or not; of a year's page, the unlocks in that year, by the day in UTC, and
  the games whose last unlock came in it. A game's page tells each one; here they add up:
  - how many are unlocked, and of all time, the share of all the games' achievements (rounded
    down, so nearly all is never all); the games perfected, every set with achievements
    complete, and their share of the games with an unlock; the average unlock's rarity, as
    the share of Steam's players who have it; and a rarity score, in which each unlock scores
    100 divided by that share, up to 100 (a tenth of the players scores 10), said under it;
  - the unlocks year by year, each year leading to its page; of a year, month by month;
  - by genre, the share of their achievements unlocked, of genres with three games or more,
    each leading to this page kept to the genre;
  - records: the day with the most unlocks and the game most of them were in, the most days
    in a row with one, and the quickest and slowest perfect game of ten achievements or more,
    from its first unlock to its last;
  - milestones: the 1st, 100th, 500th, 1000th, 2500th, 5000th and 10,000th unlock, the first
    perfect game and the first unlock under 1%.

  "From Steam, read" its day stands beside the title. An unlock Steam gave no moment for is
  counted of all time only, and a perfect game without every moment has no day. Nothing here
  changes a status, a rating or a date of mine.
- **Trophy vault** (phase 3). The unlocks by rarity, a column for each: ultra rare (under 1%),
  very rare (1% to 5%), rare (5% to 10%), uncommon, common and most players (50% or more).
  Each column keeps the vault to its rarity (`?rarity=ultra`), and again lets go; "Every
  rarity" lets go too. Beside it, the games five achievements or fewer from perfect and three
  quarters done, the fewest left first. Under them, the rarest unlocks and the latest, twelve
  each (six on a phone), as Steam's artwork with the name, the game, the share and the day,
  the rare ones glowing as on a game's page; then the games perfected, face-out, the latest
  first. Every unlock and game leads to its game's achievements (`#achievements`).
- **Records** (in the overview). The first finish recorded, the longest finished, the quickest
  finish, the game played longest of all when that is not the longest finished, the best rated
  finish, the oldest game finished, the platform I played most on (by the hours on each game's
  main copy), the best year and month, and the longest run of months. A record of a game
  carries its cover. A month or a year leads to its games.
- **Still to play** (phase 4, of all time, after the vault). The backlog, the games I mean to
  play, with Someday beside it; the hours left, IGDB's time for a normal playthrough less the
  hours played, of the backlog's games IGDB has a time for, said as its estimate and of how
  many; and the months they would take at the hours of what I finished in the last twelve
  months, rounded up. Where IGDB has hasty times shorter than its normal ones, both figures
  are ranges, from a hasty playthrough to a normal one ("34–54 hours", "8–12 months"; read
  out as "34 to 54"), said as "From IGDB's hasty to normal times, of 2 of 2 games", and on a
  phone each takes its row. A range is the margin the data has: one figure would claim a
  precision IGDB's players' times do not have (4.7). Then six games each, three on a phone: the backlog's quickest to finish
  by that time (a game played past it has no end it can say), the best rated by IGDB's players
  of what is waiting (once ten rated it), and the released longest ago; and what is waiting by
  genre and by platform, five each. Every figure and game leads to its games. Games a sync
  brought in and nobody placed are in neither, and counted under it as a way to them. How the
  backlog grew is not shown: a game's day on the shelf is the day it came to Save State, not the
  day it was bought, so no shelf has that history yet.
- **Every chart has its table,** folded under it, and a tooltip on hover and on focus; nothing
  is said by color alone. They are drawn without a script.
- **To share** (phase 3). A public shelf's page ends with its card: what a link to it shows
  where it is shared, 1200 by 630. Of all time, "Ana's trophies"; of a year, its recap, "Ana's
  2025 in games". The latest five covers stand face-out on a lit shelf, as the mark draws three
  cases, each under a lamp of its own color as on the wall; under them the games finished,
  large, whose they are, and on one line the hours, the achievements unlocked, the games
  perfected and the leading genre, as many as fit beside the games finished, the genre giving
  way first. A cover that does not come is a block of its own colors. It is in the site's own
  faces, Archivo and Martian Mono. It is drawn without adult games,
  as it is seen where no device's choice reaches. Beside it, **Share the link** (the device's
  own sharing on a phone; elsewhere **Copy the link**, then "Link copied") and **Save the
  card**. A year's page is titled for it in the link too ("Ana's 2025 in games"). A filtered
  page has no card, since the card would say the whole period; a private shelf has none.

Started is playing, finished or dropped; a retired game is out of it, since it had no end to
reach (3.12). What cannot be known yet (no ratings, nothing started, no hours, one year only)
is left out, not shown as nothing: a shelf with no achievements read has no Achievements or
vault. Achievements are Steam's alone so far, so they are not split by platform. Not among the
figures are replays, play sessions or how long a game took from start to finish: the library
does not record them. Release generations are left out too, as no filter could lead to their
games. A public wall is listed for search engines once it has a trophy; an empty one is not. A
private shelf's wall is drawn only in its own browser (ADR 004).

**In the library**, the stats line (games, finished, hours) is always visible and follows the
current filter. Numbers count up once when first seen, and are still under reduced motion.

### 3.10 Empty, loading and failure

| Situation | What appears |
| --- | --- |
| Loading | The wall and ledges first, then boxes arriving in a short stagger. Blurred color placeholders stand in for covers. |
| Loading, anywhere | A skeleton, always: ghosts in the size and shape of what is coming, in the place it will stand, around whatever words are already known. No page says "Loading" in words or shows a spinner; a screen reader alone is told. A button says what it is doing once pressed (Saving…), and a long job counts its way (Adding 3 of 40…): neither is something loading. |
| Empty library, signed in | An illustration of an empty lit ledge, Add your first game, and Bring your games from a platform, which leads to the page that sets a new shelf up ([section 4.6](#46-setting-a-new-shelf-up)) |
| Empty library, visitor | The same ledge and one line saying the shelf has no games yet, and that they will stand there once added: no promise of when |
| No results | "No games match these filters", the active filters as removable chips, and Clear all |
| A cover fails to load | The generated spine colors with the title set in type |
| The library fails to load | What happened, and Try again |

### 3.11 Keyboard

| Key | Does |
| --- | --- |
| Arrow left, right | Previous, next game on the ledge |
| Arrow up, down | Ledge above, below |
| Page Up, Page Down | Previous, next shelf |
| Home, End | First, last game of the shelf |
| Enter or Space | Open the focused game |
| Escape | Close a dialog or a menu; put back a box pulled from the 3D wall |
| `/` | Focus search |
| `F` | Open filters |
| `G` | Change grouping |
| `S` | Change sort |
| `V` | Next view |
| `D` | Switch 2D and 3D, with experimental views on (3.6) |
| `R` | Shuffle ("surprise me") |
| `A` | Add a game (signed in) |
| `?` | Show this list |

In every view a shelf is one Tab stop: the shelf, the wall, the banners and the list alike, the
arrows, Home, End, Page Up and Page Down moving inside and between shelves. Every game used to be
a stop outside the shelf view, so the same library took 50 Tabs in one view and over 400 in
another (step 10's review, 01, finding 20). The list's column headings are stops in the first
shelf's table only; a pointer sorts from any.

Single-key shortcuts are off while typing in a field, and can be turned off entirely, `/` and
`?` with the letters (WCAG 2.1.4). The list, and the switch, also open from the keyboard button
by the totals, at every width, so turning them back on never needs a key. Below 640px, `G` opens
the phone's view menu, which holds the grouping.

### 3.12 Someday and Retired

**Built 25 Oct 2026.** The owner asked on 25 Oct 2026, of a game with no end: "qual status devo
colocar em um jogo que não tem fim? Tipo path of exile. Joguei umas 200 horas e não estou
jogando mais. Significa que eu dropei?"; and of games they may never get to: "Meu backlog tenho
certeza que vou jogar em algum momento, Mas tem uns jogos meio maybe, talvez um dia eu jogue
mas são menos prioridade que os do backlog." Then, of this section and of 3.13, 7.4 and 11.1:
"Escreve tudo essas coisas no spec, mas não constroi nada ainda".

Two statuses join the five, each for a game the others describe wrongly:

| Status | For | Not |
| --- | --- | --- |
| **Someday** (Algum dia) | A game I own and may play one day, after my backlog | Backlog, which I mean to play; Wishlist, which I do not own |
| **Retired** (Aposentado) | A game with no end to reach that I am done with, having had what I wanted from it | Completed, which reached an end; Dropped, which I gave up on before having what I wanted |

A game with a story and play after it (Path of Exile's campaign, then its endgame) is Completed
once the story is done. Retired is for the rest: a game that never ends, multiplayer or endless,
that I have stopped playing.

**On the shelf,** never by color alone, as every status (3.2):

| Status | On the shelf |
| --- | --- |
| Someday | Stands set back from the row, toward the wall: the opposite of Playing. In 2D, a little smaller, and in shade. |
| Retired | A small square tag on the cover's corner, matte, where Completed has a round foil seal |

The wall and the list give each its own mark, and a box's name says its status in words, as
for the others.

**The order,** everywhere statuses are listed (the status row, grouping, sorting, the editor,
adding a game, the placing page and its tally): Playing, Backlog, Someday, Completed, Retired,
Dropped, Wishlist, Unsorted. What I mean to play, then what I am done with, then what I do not
own, then what waits.

- **The status row** shows Someday and Retired only while the shelf has a game in one, as it
  does Unsorted: a shelf that never uses them looks as it does now.
- **The placing page** (4.5) offers both among the others, as shapes and words; on a phone the
  statuses wrap. What a sync brought in is where the two are needed most.
- **Stats** (3.9): a retired game is not finished. It is not on the trophy wall, not counted in
  games finished, here or in the stats line, and never the longest game. The share of started
  games that I finished leaves it out altogether: there was no end to reach, so it neither
  raises nor lowers it. Its hours count in hours played and the most-played platform, as every
  game's do. Someday is not started, as Backlog is not.
- **Neither sets a date.** Completed alone sets the completion date.
- **Filters:** `status:someday`, `status:retired`. The API, the MCP tools and `llms.txt` list
  the seven. The starter shelf Backlog stays `status:backlog`, so Someday is out of it, which is
  the point.
- **A sync never sets either:** a game it adds still starts unsorted, or playing (4.4).

**Done when**

- Someday and Retired each show by posture or mark, and in words, in 2D, 3D, the wall and the
  list, in both themes.
- Grouping and sorting by status give the order above, and the status row shows the two only
  while a game has one.
- A retired game counts in hours played and in nothing finished, and leaves the share of
  finished games as it was.

### 3.13 Hiding adult games

**Built 25 Oct 2026.** The owner asked on 25 Oct 2026: "Preciso de uma opção pra esconder todos os
jogos marcados como erotic. Mas não é uma opção permanente. Ela deve lembrar minha escolha obvio
mas devo poder reverter ou ativar ao pressionar um botão. Mas não quero ter que apertar pra
esconder toda vez que atualizar a pagina, então essa seleção tem que ser lembrada. Erotic e
Adult Only. Tipo se eu quiser mostrar minha biblioteca pra uma pessoa no meu pc e não quiser
mostrar esses games."

- **Adult** means a game IGDB gives the theme Erotic, or that the ESRB rates Adults Only (AO), or
  whose page on Steam's store is marked for adults (ADR 010).
  Save State keeps IGDB's themes already; age ratings are fetched with every game from then on, and
  for the games already cached as the daily refresh reaches them, about a hundred a day, so an
  Adults Only game not Erotic too is known within days. The ESRB gives AO for violence too
  (Hatred, Thrill Kill): those count, as the owner asked for Adults Only.
- **One switch, Hide adult games on this device** (Esconder jogos adultos neste aparelho), on
  my settings, in a section of its own, Adult games, after Experimental views (3.6), with a
  line that says which games it hides. No shelf has a button or a key for it, so nothing beside
  a shelf shows that anything is hidden, or offers to. It began as a button in the library's
  row of controls, shown only on a shelf with an adult game, and `H`; the owner moved it on 28
  Oct 2026: "Vc pode por favor mover o botão esconder jogos adultos do início pras
  configuração?"
- **Remembered on this device,** like 2D or 3D, before the first paint: a reload, a new visit
  and every page keep it until it is switched off. It is not in the address, so a link I share
  shows the person who opens it what they chose. It belongs to whoever is at this screen, so it
  is per device, not per account, and holds on every shelf seen on it. Hiding my private games
  from myself is the account's instead (11.1).
- **While it is on, adult games are drawn nowhere:** not on the shelf, the wall, the list,
  3D, the trophy wall, the placing page, or in the search inside the library, and never drawn
  first and taken away. The counts, the stats line and the stats leave them out, so the numbers
  agree with what is on the screen. A page the server drew holds them until it comes alive,
  except on the trophy wall, whose stats are drawn both ways: a reload shows the library's
  totals with them for a moment, its boxes never. Nothing counts what is hidden, and nothing
  on a shelf is a sign that something is.
- **A game's own page,** reached by its address while it is on, is "not found", in the words of an
  address with no game (changed 26 Dec 2026; it said the game was hidden, and offered to show it).
- **Hide now** (11.1), in the header, turns it on too, on every device the account is on. Only the
  switch turns it off, each device its own.
- **A visitor** to a public shelf who has an account has the same switch, on their own account
  page, for their device; one with no account has none. Until it is on, adult games show, for
  everyone.

**Done when**

- With it on, no adult game's cover or title is drawn on any page of a shelf, in any view,
  from the first paint, and a reload keeps it so.
- Switched off, they are back, and that survives a reload too.
- No shelf has a button or a key for it, and the list of keys does not name one.

### 3.14 The duel: choosing what to play next

**Built 14 Nov 2026.** The owner asked on 14 Nov 2026 for a screen to help decide which game to
play next: "Tipo um fight entre jogos [...] um comparativo entre games mesmo. [...] veja quantos
jogos podem entrar em uma disputa e ir afunilando". It lives at `/account/duel`, my own games
only, and the header names it **Duel** (Duelo), last among my own shelf's links.

**What it was based on.** Choosing among many at once is the hard part: Iyengar and Lepper's jam
study and the choice-overload work since find that more options at once make a choice harder and
less satisfying, and a 2026 preprint ("Pairwise Beats All-at-Once") argues that meeting options two
at a time keeps the better one at each step. Nielsen Norman Group's comparison tables say five
items at most side by side, about two on a phone, with one row per attribute, the same attributes
for every item, a way to see only differences, and sticky headers; Baymard adds grouping the rows
and separating each one. Bracket makers (Bracket Fights, looked at in a browser) run a
single-elimination bracket of a power of two and fill empty places with byes. Versus.com (looked at
in a browser) sets two products face to face with VS between them and lists the biggest
differences with each side's value. A fighting game's select screen sets two fighters' stats as
bars growing out from the middle. Looked at and not opened: the paid parts of Baymard's mobile
research.

- **Two at a time, in a bracket.** Up to sixteen games go in, and every duel sends one on, so N
  games take N − 1 duels: sixteen take fifteen, a few minutes. Past sixteen a duel would take too
  long to finish in one sitting. A bracket holds a power of two; with fewer games, some go
  straight to the second round (a bye, "Goes straight on"), spread through the first round so no
  half of the bracket is all byes. The places are drawn at random: a bracket is a draw, not a
  ranking. Rounds are named as tournaments name them: Round of 16, Quarterfinals, Semifinals,
  Final (Oitavas de final, Quartas de final, Semifinal, Final).
- **Choosing who goes in.** The games come from the statuses I choose ("Games with the status"),
  as chips with their counts: Backlog and Someday first (what is waiting, as the trophy wall's
  backlog counts it), and Wishlist, Playing and Dropped beside them; a status with no game is left
  out, nothing finished or unsorted is offered, and when none of the statuses kept has a game, every
  one that has is chosen. Covers in a grid, by title, each pressed to put it in or take it out, with
  a tick and a ring when in; a search by title, whose count a screen reader hears once typing
  pauses; Draw up to 4, 8 or 16 at random, which keeps the games chosen by hand and fills the rest;
  and Chosen only. A duel holds sixteen, and a seventeenth pressed says so in words beside the count.
  What is in stands beside the list on a wide screen, before it in the Tab order, each with a way to
  take it out, the count and the duels it makes ("8 games · 7 duels"), Start the duel and Clear;
  below that width it is a bar at the bottom of the screen with the count, Clear and Start, as the
  library's phone toolbar stands. Games for adults stay out while this device hides them (3.13).
  Forty-eight at a time, then Show 48 more, as Organize.
- **Face to face.** The round and the duel's place in it ("Quarterfinals · Duel 2 of 4"), the
  duels played of all of them, as words and a bar, Undo and Change the games (which asks first once
  a duel was played, and keeps the games chosen). The two games stand under their own lights, as on
  the trophy wall, with VS between them, each with its title, year and status, Choose, and Open its
  page (named for its game); both Choose buttons stand at the same height whatever the titles.
  Their facts sit between them on a desktop, and under them below that: **Time to beat** (IGDB's
  normal playthrough, as a range from a hasty one where IGDB has both, as the library names it),
  **IGDB rating** (out of 100, as the library sorts by it), **On your shelf** (since it was added),
  **Played** (or Not started), **Released**, **Platforms** (each copy's platform and whether physical
  or digital, or, for a wished-for game, where I want it), **Genres** (three at most) and **Modes**,
  listed with commas. One row a fact, the same rows in the same order every duel, the fact's name in
  the middle and each game's value toward it; the four that are measured have a bar growing out from
  the middle, as long as the value is against the larger one (the rating against its whole scale).
  A row neither game has is left out; one side without it says Not known, and draws no bar, which
  would read as none. Nothing is called better: a shorter game isn't a better one, so the bars only
  show which is more. Underneath it is a table, so a screen reader hears each fact and whose value
  is whose.
- **A choice.** For a moment the game going on steps up into its light and the other dims and
  steps back; then the next two step in from either side. Under reduced motion only the light and
  the dimming change. ← and → choose too, outside a field and while no menu or dialog is open.
  Focus stays on the button pressed, and a screen reader hears who went on and who meets next
  ("Hades goes on. Semifinals: Celeste or Inside."). The bracket under the duel shows every round:
  who met whom, who went on (a tick, and the words), the duel being played (Now) and the ones still
  to be decided; rounds stand side by side on a wide screen, each duel between the two it came
  from, and one under another below that.
- **The game left.** Its cover lit, its heading ("Your next game" and its title, where focus
  comes), the duels it won and against whom, and the runner-up. **Start playing it** sets it to
  Playing on my shelf (the editor's own write), said in words once saved, with focus going on to
  its page's link, or that it couldn't be; a game already Playing says so instead, in words, not
  as a button. Open its page, Undo the final (the last choice can be taken back like any other,
  while the game left isn't Playing),
  Duel again (the same games, a new draw) and Change the games (back to choosing, with these still
  chosen). The bracket stays under it.
- **Remembered on this device,** per account (`shelf:duel:{handle}`): the statuses, the games
  chosen and the duel under way or just won, so a reload, a look at a game's page or Back returns
  to it. A game taken off the shelf meanwhile ends the duel, saying so, with the others still
  chosen. It says nothing while this device hides adult games ([3.13](#313-hiding-adult-games)) or
  the account its private ones (11.1): the game may be one of those, and a game hidden during its
  duel leaves it at once the same way.
- **Its words come with its page** (`messages/duel/`), not with every page's HTML, as the admin
  page's do. Built ahead as its heading and ghosts; a visitor is asked to sign in. A shelf with
  nothing to choose from says what goes there and leads to the shelf, or, when its games only wait
  for a status, says so and leads to Organize.
- **Elsewhere:** the landing page's "What's next" part plays one duel of the example shelf with no
  script, and the FAQ answers whether Save State helps choose; setting a shelf up offers it in "What's
  next" once two of its games could duel, ahead of all but Save State for Windows when four or more
  could (unsorted and finished games don't count).

**Done when**

- Two to sixteen games make a bracket that takes one duel fewer than its games, with byes spread
  through the first round, and the last game left is named.
- Every duel shows the same facts in the same order, and a screen reader hears them as a table.
- Undo takes back the last choice; a reload keeps the duel where it was.
- Start playing it sets the game to Playing, and says so.
- At every width from 320 to 1920, nothing scrolls sideways, and on a desktop both games and their
  Choose buttons fit the first screen.

---

## 4. Adding games

Signed in only. Opened by the Add button, by `A`, or from the empty library.

### 4.1 One game

1. **Type.** Results appear as I type, from two characters on, after a short pause. A newer
   keystroke cancels the older request. A word still being typed counts: "astral cha" finds
   Astral Chain, after the games that have every word whole (the owner, 25 Oct 2026: "astral
   cha -> não acha nada na busca. Astral Chain -> acha o jogo correto.").
2. **Read the results.** Up to eight. Each shows cover, title, **year**, platforms, and a tag
   when it is a remake, remaster or expanded edition. Same-titled games are told apart by year
   and platforms: Prey (2017) and Prey (2006) are both in IGDB under one name.
3. **Editions and ports are folded in.** Search hides edition records, and shows a port as
   "also on Switch" under its parent, not as a second result.
4. **Already have it?** A result I own, under any version, says "In library" and opens that
   entry.
5. **Choose.** Arrow keys and Enter, or tap.
6. **Fill three things:**
   - **Status.** Backlog by default.
   - **Platforms owned.** The platforms this game was released on, as chips, with my most-used
     first. Picking one asks physical or digital, preset to what I last chose for that platform.
     Wishlist needs none, and asks instead which platforms I want it on, if any (7.5).
   - **Optional:** my rating, tags, and a completion date if the status is completed.
7. **Add.** Enter adds and closes. Command+Enter adds and clears the field for the next game.

If the game is related to one already on the shelf, a line says so and offers the default from
[ADR 001](adr/001-game-entry-model.md): "You have Skyrim on PC. Add this as another copy?" with
both choices.

**Afterwards.** The new box slides onto the shelf and the view moves to it. A message offers
Undo. If the current filters hide the new game, the message says so and offers Show.

### 4.2 Many games

A second tab, "Paste a list".

1. Paste titles, one per line. A year in brackets and a platform in square brackets are
   understood: `Hollow Knight (2017) [Switch]`.
2. The app matches every line and shows progress. It can be canceled.
3. **Review.** One row per line: the match with cover and year, how sure it is (exact, close,
   none), and a menu of alternatives. Lines with no match are marked and can be fixed or
   skipped. Games already in the library are marked and skipped unless I say otherwise.
4. Set status, platform and format for all rows at once, and override any row.
5. **Add N games.**

Up to 200 lines at a time. A check against IGDB today showed exact-title lookups can be batched
ten to a request, and anything fuzzier needs its own request, so 200 titles take from a few
seconds to about a minute within IGDB's limit of four requests per second.

**Done when**

- A game can be found and added using only the keyboard.
- Two same-titled games are distinguishable in the results without opening either.
- Adding a second platform to a game I own never creates a second entry.
- A pasted list of 50 known titles produces a review table with every line matched or marked.
- Undo removes the game and everything added with it.

### 4.2a A game IGDB does not have

**Built 1 Nov 2026** ([ADR 006](adr/006-games-from-steam.md)). The owner: "quero colocar um game na
minha wishlist [...] Mas o igdb removeu esse jogo por causa dos termos. Então devemos deixar as
pessoas adicionarem ao nosso banco de dados. Claro que a gente não quer que todo mundo possa fazer
isso." And: "eu não queria ter que colocar todas as informações do jogo na mão."

- **A game a sync finds on Steam** that IGDB has nothing for needs nobody: it is read from Steam and
  goes on the shelf by itself (4.4). The owner, 1 Nov 2026: "nem moderador nem usuário precisa fazer
  nada." **An adult one comes in private** (11.1), for me to show if I want. A game nobody's list has,
  as for a wishlist, is a moderator's:
- A **moderator** pastes the game's Steam link in the field of 4.1. It is read from Steam and shown
  as one result, "from Steam", and chosen as any other: status, platforms, the optional rest. The
  form also asks the **title on every shelf**, Steam's to begin with, because Steam's own name is
  not always how a game is written.
- Anyone else who pastes one is told only a moderator can. Nothing on the page says who is one.
- A link to a **game IGDB has** searches for it instead, so no game stands twice in the catalog.
- A page that is **not a game** (a soundtrack, a DLC, a demo, software), or that Steam does not show,
  says so.
- **From Steam:** the title, the cover, the day it came out, what it runs on, its developers and
  publishers, its short description, and its tags and categories as Save State's genres, themes, modes and
  perspectives. Its screenshots, and its library art as a backdrop. **Not from Steam:** a rating, a length, a franchise, videos. They stay empty.
- **A game Steam marks for adults** counts as adult (3.13), so "Hide adult games" hides it. The form
  says so. Its library art stands dimmed behind its cover, as on any game, and is in no public API
  answer or link's preview. The owner, 1 Nov 2026: "notei que ta faltando banner nos 2 jogos [...]
  seria legal por."
- **A screenshot Steam keeps for adults,** on any game, is blurred under an eye and "+18", after the
  ones for anyone. Pressing one shows that game's, each still marked "+18", and opens nothing;
  the viewer holds none of them until then. They are in no public API answer or link's preview, and
  are no backdrop. The owner, 1 Nov 2026: "pode trazer as imagens adultas tbm. So borra elas ou coloca um aviso do
  olhinho que são +18".
- **A sync finds these games** by their Steam app (4.4), on any shelf linked to Steam: my copy, my hours,
  achievements. A wishlist game keeps its status, as any does (7.5).
- **Pasting a link again** brings the game up to date with its Steam page, all but its title.
- A game a moderator added is in the **catalog every shelf shares**: it is one row, under the title
  first given. A later moderator adding it takes that title.

Not yet: anyone but a moderator finding these games in the search; refreshing one from Steam by itself.

A game IGDB **does** have is drawn from its Steam page too, before IGDB's record, wherever it has one
(7.1, [ADR 010](adr/010-steam-first-on-a-game-page.md)).

### 4.3 When IGDB misbehaves

| Problem | Behavior |
| --- | --- |
| IGDB is slow | Results area shows it is searching; typing stays responsive |
| IGDB is down | "Game search is unavailable right now", with Try again. The library itself keeps working, because it reads from our own copy. |
| Rate limit reached | Requests queue and continue; the bulk progress bar says it is waiting |

### 4.4 From a store or console

In Settings, on **Platforms** ([ADR 003](adr/003-platform-sync.md)), and as the
first step of setting a new shelf up ([section 4.6](#46-setting-a-new-shelf-up)): the same
cards in both. Steam and Nintendo are built; PlayStation and Xbox come next, and the page says
so. Every store and console is named in words: Save State draws none of their logos, which their
owners do not allow, beyond Valve's own sign-in button.

1. **Link.** "Sign in through Steam", Valve's own button, goes to Steam's own sign-in page and
   back. Save State never sees the Steam password. Steam has to show the account's game details
   publicly; the card says where that is set, and links to Steam's own privacy settings, in a
   tab of its own. Steam's sign-in comes back to the page it left.
   An empty shelf leads to these cards too, beside "Add your first game".
2. **The first sync** starts by itself on the way back. Every game the account owns on Steam,
   free games it has played among them, is matched to IGDB: by Steam's own id first, then by
   a strict title match on PC. Matched games go on the shelf at once, twenty at a time, with
   progress: "Added 120 of 480…".
   - **A game already on the shelf**, under any version, gains a PC digital copy, or feeds
     the one it has. Never a second box. Its status, rating, notes, tags and dates are never
     touched.
   - **A game new to the shelf** starts **unsorted**, waiting for me to place it, or as
     playing if Steam saw it played in the last two weeks. Owning a game on Steam does not
     make it my backlog. Placing them, with a rating, one after another, is section
     4.5's page.
   - **What Steam's store says is not a game** is left out by itself, before anything is
     matched: demos, playtests, software, videos and soundtracks. "Left out" says what Steam
     calls each one, and **Ask again** brings it back for good. A mode Steam lists apart from
     its game (a multiplayer, a zombies mode) goes on that game's copy, hours and all.
   - **Steam's hours** go on the copy, in Steam's own row. A game shows the larger of what
     Save State for Windows counted and Steam's hours, less any time I said it sat idle (4.7), so
     nothing is counted twice; the editor shows Steam's hours beside the copy.
3. **What IGDB has nothing for** is read from Steam's store and put on the shelf as a game of
   its own (4.2a), once a game is all Steam says it is. **What is left** (no store page, not a
   game) waits under "2 games need you": **Find it** (IGDB searched by the title, which I can
   change), or **Remove from list**. Every answer is kept, so a sync does not ask again, and
   none was ever on my shelf; "Ask again", under what was left out, undoes it. It began as Not a
   game and Not mine, which did the same. The owner, 1 Nov 2026, of a game's test servers: "acho que
   deveria ter um botão pra deletar [...] Ou se um desses botões ja faz isso renomear eles".
4. **Afterwards:** **Sync now**, and once a day by itself while **Sync once a day** is on. A
   game I take off my shelf stays off. A game Steam stops listing stays on the shelf, under
   "No longer on Steam", for me to decide. **Disconnect** forgets what Steam listed and my
   answers about it; the games stay, with their hours, and so do their achievements, as they
   were when last read.
5. **Achievements** are read once the games are in, the latest played first, while the games
   are already on the shelf: "Reading achievements: 120 of 480…". Steam counts a hundred
   games' unlocks in one question, so a game is asked about on its own only for a list not
   read yet or new unlocks; a large library takes a minute or two the first time, and moments
   after. The card then says "Achievements read for 480 of 480 games". A game's achievements
   are read again after it is played, and after a week; Steam's definitions after a month, or
   as soon as Steam counts another number of them. A game with none is counted again at each
   daily sync, as it may have some after its release. Each game's page shows them (section 7.8).
6. **One game by itself,** without reading the rest (the owner, 1 Nov 2026: "So aquele jogo que abriu
   e fechou. Não precisa syncar tudo"): Steam is asked about that game's apps alone, its copy and
   hours brought up to date, its achievements read at once. When a game **closes** in Save State for Windows
   (7.7), with the next look of the app's page, which happens within a minute with a window open, and
   when the window next opens otherwise; and when a game **leaves the wishlist** (7.5). A game not on
   the shelf waits for a sync, as its hours do. Opening a game asks nothing: nothing has changed yet.
   "Last synced" still speaks of the whole list.

| Problem | Behavior |
| --- | --- |
| Steam's game details are private | "Steam is not showing your games", with a link to where to change it |
| Steam keeps the achievements private | "Steam keeps your achievements private", with the same link; no game is shown as having none unlocked |
| Steam keeps one game's achievements from Save State (a game no longer owned) | That game is read as none unlocked, as Steam counts it; the others are read, and nothing says the account is private |
| Steam keeps a game's own list from Save State for its content (adult games, some mature ones) | Its unlocks are read from Steam's count of them, each "Unlocked, day not known": Steam gives no days there |
| Steam fails on one game's achievements | The others are kept; that game is read again an hour later, or with the next sync |
| Steam does not answer | Said on the card; the next sync tries again |
| A very large library | The rest of the games come with the next step, or the next sync, past 2,000 an hour |

**Done when**

- A first sync puts every matched Steam game on an empty shelf, as a PC digital copy with
  Steam's hours.
- A game already on the shelf gains a copy, never a second entry, and keeps its status.
- A game I removed is not put back by the next sync.
- Steam's hours never overwrite or add to the hours I typed.
- The sign-in links nothing for an answer the browser did not ask for, or one used before.
- A synced game starts unsorted or playing, never in the backlog; demos, playtests and
  software never reach the shelf.
- Every synced game's achievements are read without linking again, in steps, and reading
  them again adds nothing twice.

**Nintendo** reads the play history Nintendo keeps for the account, the one the Nintendo Store
app shows: every game played on a Switch or a Switch 2, with its hours.

1. **Link.** Nintendo's page cannot send the browser back, so the card says three steps:
   **Sign in on Nintendo's page** (a new tab); when Nintendo shows "Select this account", do not
   press it, copy its link (right-click, or press and hold on a phone); paste it into the card
   and **Link Nintendo**. The second step is also drawn: the button, with the menu open on
   "Copy link address". The drawing is Save State's own, with nothing of Nintendo's page in it, and
   is hidden from assistive technology, since the words say it all. A wrong paste says what was wrong: not the button's link, a link from
   another sign-in, or one Nintendo no longer takes (each works once, for a few minutes).
   Save State never sees the Nintendo password; it keeps the session Nintendo gives, sealed.
2. **The first sync** starts once linked. Nintendo lists what was played, not what is owned,
   so nothing goes on the shelf by itself: every game is matched by title on the consoles that
   play it, and waits under "9 games need you" with the game Save State took it for, its cover and
   year. **Cartridge** or **Download**, each with its picture, puts it on the shelf; **Not
   this game** opens Find it; **Remove from list**. One line answers every match at once: "All 7
   games Save State found are: **Cartridges** / **Downloads**". A game I find becomes the match,
   and waits the same way.
   The matched games come first; those it could not find follow, under "These 2 games could not be
   found", each with Find it and Remove from list. The card says "9 games
   wait for your answer", never "up to date" while any do.
   - A game Nintendo lists under two names (Warframe for Nintendo Switch, and Warframe) is
     one row: "Nintendo also lists it as Warframe.", the hours of both, one answer for both,
     and one game in every count.
   - An answered game leaves the list the moment it is answered, not when the list comes
     back; it returns, saying what went wrong, only if the answer fails.
   - Nintendo's names are matched as IGDB writes them: "– Nintendo Switch 2 Edition" finds
     IGDB's "- Nintendo Switch 2 Edition", its own record, where IGDB keeps one, and the game
     itself where it does not; "for Nintendo Switch" is left out.
   - A game played on a Switch and then a Switch 2 is one game, its hours summed. A Switch
     game played on a Switch 2 is a Switch copy; a Switch 2 game, a Switch 2 copy.
   - A game already on the shelf gains the copy, never a second box; a new one starts
     unsorted, or playing if played these two weeks. Nintendo's hours go on the copy, as
     Steam's do.
3. **Afterwards** as Steam: Sync now, once a day, Disconnect. When Nintendo ends Save State's
   session (it lasts about two years), the card says so and shows the three steps again;
   signing in again keeps every answer.

**Done when**

- Linking takes the link from Nintendo's button, pasted in the browser that signed in, and
  nothing else.
- No game Nintendo lists reaches the shelf before I say how I own it.
- One answer can place every match at once.
- A Switch game played on a Switch 2 lands on the Switch shelf; a Switch 2 Edition IGDB keeps
  a record of, on the Switch 2 shelf.
- The session is stored sealed, and is never sent to a browser.

### 4.5 Placing what a sync brought in

The owner asked for it on 23 Oct 2026, after their first Steam sync, with Minimap's "Rate my
games" page as the model: games a platform brought in "are actually in a waiting state, or
unassigned state, we will in a next step, add a review experience where we will allow the
user to assign a score to the game and which status they have." The rating is the editor's,
out of ten, not Minimap's five stars (the owner, 24 Oct 2026: "Usa o de 0-10 que a gente já
tem"). Built 24 Oct 2026. The same day, having used it, they asked that a placed game stay: "não
quero que o jogo desapareça depois de eu colocar um status nele imediatamente. Se eu colocar o
status errado ou não tiver dado uma nota ainda ele está desaparecendo. [...] Se eu atualizar a
pagina e voltar pro organize seus jogos ai beleza".

- **A page of its own**, `/account/unsorted`, for my unsorted games, reached from each
  platform's card ("240 games to place", the games that source brought in still unsorted);
  from the header, among my own shelf's links, "Organize" ("Organizar"; "Place games" until 29
  Oct 2026, when the page became Organize's first tab), with how many
  wait in a small accent count after it, up to "999+", and no count when none does; and from
  the page that sets a new shelf up (4.6). The count follows the library as games are placed
  or synced, on the shelf and on this page. The owner, 27 Oct 2026: "O botão Organizar os
  jogos sem status não esta bom no lugar que ele esta. Adicione uma rota nova na header nav e
  quando tiver jogos sem organizar deixe um numerozinho mostrando quantos faltam". The count
  is after the word, not over it: on a text link, design systems put a count beside the label
  and keep it to four characters; its words are read out, so it is never only a colored shape. Its intro says what the page is for, in one sentence,
  and nothing of how it behaves, which using it shows (the owner, 24 Oct 2026: "esse texto ta
  explicando demais [...] So explica pra que serve e ponto").
- **Organize, in tabs.** The page's heading is "Organize your games" ("Organize seus jogos"),
  and under it a row of tabs, each a list of my games with one thing to say of each, each a
  page of its own so a tab is an address and works without a script: **Unsorted** ("A
  definir"), this page, **Store hours** ("Horas das lojas", `/account/hours`, 4.7) and
  **Archived** ("Arquivados", `/account/archived`, 7.4). Each
  says quietly how many games it holds, in muted digits, with no count when none; the
  header's count stays the unsorted games' only, since the rest are no alarm. The header's
  Organize is lit on every tab. The owner, 29 Oct 2026, of the store hours first put on the
  account page: "é uma configuração de jogo, e não de conta"; the account is who I am and
  the platforms I link, and tidying the games belongs with the games, as Apple's and
  Google's Photos keep their duplicates under Utilities in the library itself. Games
  completed without a rating are to be a tab here too, once built (the owner, the same day).
  The archived games moved here from the account page on 29 Oct 2026, where a hundred of them
  would have filled it: "se eu tiver uma lista de 100 jogos arquivados vão ficar todos ali
  ocupando espaço na aba de conta?".
- **One row per game:** cover, title and year, the platforms of its copies, hours on each
  source that feeds a copy and when I last played it there ("Not played on Steam" when it
  never was), or the hours I typed when no source reported any. Longest played first, as
  Minimap opens; also by last played, by title, and by last added. The first 50 are drawn, and
  50 more at a time.
- **A row is built for working through hundreds** (the owner, 30 Oct 2026: "tem muito espaço
  vazio no modo desktop"). On a desktop it is about as tall as its cover: the title with my
  rating beside it, a line with what is known and Not this game, and every status on one line,
  each in the same place on every row, with Archive and Remove at the end. In a narrower list
  the rating takes a line of its own and the statuses wrap; on a phone the rating and the
  statuses take the row's whole width.
- **On each row, my rating and a status, one tap each, saved at once,** with the controls the
  editor uses: the rating out of ten, and Playing, Backlog, Someday, Completed, Retired,
  Dropped, Wishlist as shapes and words, the one given shown pressed, with a tick. **A game given a status stays in
  the list for the rest of the visit,** so a wrong status is one tap to change and a rating can
  still be given; its pressed status, tapped again, takes it back to unsorted. If saving fails,
  the status is taken back, saying so. The next time the page is opened, it lists only the
  games still unsorted. Nothing else about the game changes: Completed here sets no completion
  day.
- **Not this game,** on a row still waiting, for a game the sync took for the wrong one (the
  owner, 24 Oct 2026: "build 'Não é este jogo' on the placing page, to fix games the sync
  matched wrong while keeping the copy and the hours"). IGDB is searched for its title, which
  I can change, and the game I pick is what it is from then on: its status, rating, notes,
  tags, copy and hours stay, the record it was taken for leaves the shelf, and the sync
  remembers the game I picked, so the next sync keeps it. When that game is on my shelf
  already, under any version, this one folds into it as a sync would have put it there: its
  copy joins (one already there on the same platform and format is fed, its hours added),
  what the other lacks of mine (a status, a rating, notes) it takes, and the row leaves the
  list. A row given a status here is placed: tapping its status again brings the choice back.
- **Archive and Remove from library,** at the end of the row's statuses, for a game I will never
  play (the owner, 29 Oct 2026). For a pointer they are icons, with a tip that names each and
  says where the game goes; a touch has no tips, so it has their words. Archive asks
  nothing, as in the editor (7.4); Remove asks first, in the row, offering Archive instead,
  and focus goes to its answer. Either way the row leaves the list and the game leaves the
  tally, the keyboard goes on to the next row, and Undo puts it back where it stood, with the
  status it had here. A game a sync brought in and I removed is not brought back by the next
  sync (it waits on its platform's card, left out).
- **A tally beside the list,** as Minimap's has: how many games are in each status, and how
  many are still unsorted, moving as I place them. On a phone it sits above the list, the
  statuses on one wrapping line.
- **Many at once:** select rows, "the N games under an hour", or all of them (those two count
  only the games still waiting), and give them one status, in one write, with Undo, which puts
  each back as it was. The bar that does it stays under the header while the list scrolls.
- **Leaving one unsorted is fine:** it stays in the list for another day.
- Keyboard all the way: the list is one stop (each row's checkbox), the arrows move through
  it, Home and End go to either end, Space selects, and Tab goes on into the row's link,
  rating, statuses, Archive and Remove. A row placed from the keyboard stays, and focus with
  it. Both themes, both languages, a phone.

**Done when**

- Every unsorted game can be given a status and a rating from one page, without opening it.
- A game given a status stays, showing it, until the page is opened again; one tap changes
  it, and its own status taken back makes it unsorted.
- A game the sync took for the wrong one becomes the right one from its row, with its copy
  and hours; when the right one is on the shelf, it takes them in, and no second box appears.
- A game I will never play is archived or taken off the library from its row, and Undo puts
  it back where it stood.
- The tally always agrees with the shelf.

### 4.6 Setting a new shelf up

The owner asked for it on 24 Oct 2026: "precisamos de uma pagina de onboarding. Essa pagina o
usuário que acabou de criar uma conta vai poder fazer algumas ações. Tipo importar seus games,
ir na lista e arrumar os jogos que estão errados durante o import". They also asked for
something that says how many games have no status, but "não quero que vc fique adicionando
botões a torto e a direito": the line under the status row (4.5) was that, and nothing else
was added. On 27 Oct 2026 they moved it into the header, as a link with a count (4.5).

**Redesigned 12 Nov 2026,** at the owner's ask: "we need to improve our onboarding experience.
Research how other places do a perfectly good onboarding [...] Then add an option in settings
page for me to redo onboarding without deleting my previous selected options". What it was based
on:

- **Research.** Nielsen Norman Group's studies of onboarding: deck-of-cards tutorials left task
  success unchanged (91% read, 94% skipped) and made tasks feel harder, so the setup teaches by
  doing, never by a tour; onboarding earns its place where an app needs something from the person
  before it is useful, which a shelf with no games is. Product guidance (Appcues, Product School):
  get to the first moment of value fast (here, my own games on a lit shelf), ask a personalising
  question only when the answer changes what follows, show progress and what is ahead, let every
  step be skipped, and end on what to do next. Products looked at: Playnite and GOG Galaxy (a
  game library's ways in, platform by platform), Letterboxd's import (a pasted or uploaded list,
  matches checked before they land), and Save State's own first version, used as a new account.
- **What the first version lacked,** seen as a new account: every platform's instructions at once,
  Nintendo's copy-and-paste for someone with no Switch, adding by title as a small link after
  them (the only way in for PlayStation, Xbox and boxes on a shelf), the second step out of sight
  under the first, no sense of where it ends, and nothing of what makes Save State itself (its colors,
  Save State for Windows, an assistant) before being dropped on the shelf.
- **The design skills ran:** `design-critique` on the first version and on this one,
  `accessibility-review` and `ux-copy` on this one.

The page:

- **A page of its own**, `/account/start`, "Set up your shelf", where signing up leads. An empty
  shelf leads there too, and Settings (below).
- **Four steps and an end,** one at a time, each with its question as the page's large heading,
  under a line of four segments: lit up to the step in view, each named and numbered, ticked once
  what it asks is true, and each a button, as no step is required. A phone shows "Step 2 of 4 ·
  Your games" above the line. Back, Skip for now (while the step is not done) and Continue end
  each step; Finish later leads to the shelf from any of them.
  1. **Where do you play?** PC, Nintendo Switch, PlayStation, Xbox, and boxes on a real shelf,
     any number, as cards to tick, each saying how its games come in ("Brought in from Steam, with
     your hours"; "Added by title for now"). A platform already linked ticks its place.
  2. **Bring your games in:** the platform cards of 4.4 for the places chosen (Steam for a PC,
     Nintendo for a Switch; both when neither is chosen; a linked one always), working as in
     Settings, and **Add games by title**, which opens the Add dialog itself (4.1, 4.2) on its
     search or its pasted list. It leads, as the primary action, when every place chosen is one
     no sync reaches. Done once the shelf has a game and no platform waits for an answer.
  3. **Make it yours:** the lights (the theme picker) and the colors (the colorway picker of 9),
     this device's, changing the page as they are picked. Done once passed.
  4. **Say where each game stands:** how many games have no status, of how many, with a bar, and
     the way to the page for placing them (4.5). Done once none is unsorted.
  - **Your shelf is ready:** its lights come on once over my own games, the ones most played first
    (never an empty ledge on a shelf that has games: the owner, 12 Nov 2026, of 628 games behind an
    empty one), then what was set up in words (games and
    how many wait, platforms linked, the colors, public at `/u/{handle}` or private, with the
    way to change it), **See my shelf**, and three or four things to do next: Save State for Windows
    with its download (first for someone who plays on a PC), the address an AI assistant connects
    to, with a copy button, a filter to try on the shelf, and, once two of my games could duel,
    "Choose your first game" (3.14), next after Save State for Windows (first off a PC) once four could.
- **Beside the steps,** on a wide window, the shelf as it stands: a small lit ledge in the colors
  chosen with my own games on it, most played first, up to seven, read from my library file
  (`showcaseOf`: owned games with a cover, never one for adults); until that arrives, a case in a
  blur of the room's colors (never a drawn cover) for each game. Under it, its address, count,
  links and who can see it, in words.
- **Each step is an address** (`#play`, `#bring`, `#look`, `#sort`, `#ready`), so the browser's
  Back goes to the step before, and focus moves to the step's heading. Back from Steam's sign-in
  opens on step 2. Otherwise the page opens where this device left it: where the flow stands, the
  places chosen and whether the colors were seen are kept on the device, per handle
  (`shelf:setup:{handle}`).
- **Setting up again,** from Settings ("Set up your shelf again", in the account's group of both
  lists): it opens `#play` with every choice as it was. Nothing is cleared: the places stay
  ticked, the platforms linked, the games on the shelf, the colors chosen. It is how the owner
  tests the flow.
- **Nothing else points here:** no banner, no menu item. What waits has its own place:
  platforms in Settings, unsorted games in the header's link to placing them, with
  their count (the owner chose a count on 27 Oct 2026, though leaving games unsorted is
  allowed, so it may stay a while); a banner would push the games down to say what the link
  says; a tour teaches less than doing.

While building it, "Last synced in 2 seconds" showed on the first sync: the server's clock ran
a moment ahead of the browser's. A sync is never said to be in the future.

**Done when**

- Signing up leads here, and Steam's sign-in started here comes back here, to step 2.
- Each step checks itself off as the shelf changes, a sync's progress included.
- Back and Forward move between steps; Settings starts the flow again and nothing is lost.
- Both themes, both languages, a phone.

### 4.7 Hours a store counted

Steam and Nintendo count the whole time a game is open, played or not: a game left running at a
menu counts as played. Where that happens it weighs on every figure made of hours: the longest
played, the hours on a platform, the pace through the backlog. How much of a store's time was
idle cannot be known from outside, so I say it, and only where I want to.

- **Store hours,** Organize's second tab (4.5), `/account/hours`. Each game whose stores report more than twice IGDB's time to see everything (or three
  normal playthroughs, when IGDB has no time for everything), and ten hours past it, the most
  first: its cover and title, what the stores count ("Steam: 112 h") and IGDB's time ("IGDB:
  40 h to see everything"), **Time left idle** (as in 7.3) and **Keep the hours**. Either
  answer is kept, saying so beside the game ("Saved: 40 h count now."), and the game is not
  offered again: it stays in view until the page is left, and the tab's count no longer has
  it. A refusal says why there, and the game stays to try again. With none, the tab says so,
  with the way to the shelf.
- **Never a doubt about me.** Nothing on the shelf, a game's page or the trophies marks a
  game's hours as high, and the list says what the stores count, not that anything is wrong.
  What Save State for Windows counted has no time away in it: never offered, never with time taken off.
- **No margin of error is made up.** No figure says ±: a share of idle time would be a guess
  dressed as a measure. The trophy page's hours say what they are instead: what Save State for Windows
  and the platforms count.

While building it, a check in the database on the new column would have made the migration
rebuild the entries table, which the rows that hang from it would not have survived: the store
keeps the figure whole and not below nothing instead.

**Done when**

- Time taken out comes off the stores' hours on the shelf, a game's page, the trophies and the
  API, and what the stores report later is counted on top of it.
- A game answered is not offered again; one archived, or whose hours I typed, never is.
- Both themes, both languages, a phone.

---

### 4.8 Scores and private games in Steam

Save State for Steam, the plugin ([ADR 012](adr/012-steam-plugin-here.md)), gives games scores inside Steam. The
owner, 25 Dec 2026: "se eu der uma nota no save-state-steam, vai sincronizar no save-state", with Save State as
the source of truth. How: [ADR 013](adr/013-steam-plugin-account.md).

- **Connecting.** The plugin shows a code and opens `/connect` with it. The page shows the computer's name and
  the code, warns to allow only what I started myself, and says what it will be able to do: read my games'
  scores and change them; see which games are private or archived, make games private, and be told of Hide now, when it asks
  for that; and nothing else. A computer connected before private games came goes on with scores alone until I
  allow it again. Signed out, I sign in and come back to the same code. Without a
  code, or with one that is over, I type it.
- **My computers.** Settings > Platforms lists each one, when it was connected and last used, and disconnects
  it after asking. Nothing changes in either place.
- **Which score stays.** Changed on one side, it is changed on the other. Changed on both, Save State's stays.
  Taking a score away takes it away in both. A game that is not in my library keeps its score in Steam, which
  is sent once I add it.
- **Hidden in Steam, private here** (the owner, 25 Dec 2026: "Um jogo escondido pelo plugin deve ficar privado no
  save state"). A game the plugin hides becomes private (11.1), and one that is private here is hidden there. The
  plugin never makes a game public: I do that on its page, and it stays public. A game not in my library comes in
  private when I add it.
- **Archived here, in Steam's Hidden** (the owner, 26 Dec 2026). Steam has no archive, so a game archived here (7.4)
  goes to Hidden there and stays: showing hidden games again does not bring it back, and one taken out of Hidden
  is put back. Bringing it back here takes it out, unless I had hidden it in Steam myself.
- **Hide now** (11.1), pressed in Steam or here, hides in both, and on every other computer when it next looks.
- **Nothing before I say so.** The first sync shows, in Steam, how many scores go each way and how many games
  become private, and waits.
- **Quietly.** Private games' scores are kept in step as any other's, and no page, count or message says that
  any of them is private.

## 5. Filters

### 5.1 What can be filtered

**From IGDB**

IGDB names its genres, themes, game modes and perspectives in English only. Save State says them in
the page's language, in the panel, the chips and a game's page ("Corrida", not "Racing"), from
its own list of IGDB's fixed values (`domain/query/vocab.ts`); the filter text keeps the English
word (`genre:racing`). Keywords, franchises, series and companies are names, and stay IGDB's.

| Field | Key | Kind |
| --- | --- | --- |
| Genre | `genre` | List |
| Theme | `theme` | List |
| Age rating | `age` | List: each board's rating, the board first: `esrb-ao`, `esrb-m`, `pegi-18`, `classind-l`. The ESRB, PEGI, CERO, USK, GRAC, ClassInd and ACB, as IGDB records them. |
| Keyword | `keyword` | List |
| Game mode | `mode` | List |
| Player perspective | `perspective` | List |
| Platform released on | `platform` | List |
| Franchise | `franchise` | List |
| Series | `series` | List |
| Developer | `developer` | List |
| Publisher | `publisher` | List |
| Release year | `year` | Range |
| IGDB rating | `igdb` | Range, 0 to 100 |
| Time to beat | `length` | Range, hours |
| Kind of game | `kind` | List: main, remake, remaster, expanded, port |

**On this shelf** (the panel's heading; it said "Mine", the owner's word, which a visitor read as theirs, and the panel says "Rating" for my rating, as the list and the sort do)

| Field | Key | Kind |
| --- | --- | --- |
| Status | `status` | List |
| My rating | `rating` | Range, 0 to 10 |
| Platform owned | `owned` | List. Also accepts a family: `playstation`, `xbox`, `nintendo`, `pc`. |
| Wanted on | `wanted` | List: the platforms a wishlist game is wanted on (7.5). Families too. |
| Format | `format` | `physical`, `digital` |
| Store | `store` | Where a download on a PC is from, or would be bought from: `steam`, `gog`, `epic`, `microsoft`, `itch`, `ea`, `ubisoft`, `battlenet`, `third-party`. |
| Number of platforms owned | `copies` | Range |
| Completion date | `completed` | Date range |
| Date added | `added` | Date range |
| Playtime | `hours` | Range |
| Tag | `tag` | List |
| Has | `has` | `notes`, `rating`, `playtime`, `cover` |
| Featured | `is` | `featured` |

Franchise and series are two different lists in IGDB (Tomb Raider is a franchise; "Tomb Raider:
Survivor" is a series), so they are two filters.

### 5.2 Combining them

Three levels, each a superset of the one before.

**Level 1: the panel.** Each value of a list filter has three states: off, include, exclude.
Each value is a box to check, which includes it, and a minus button beside it, which leaves it
out; the same with a mouse and on touch. A click that cycled through the three looked like a
checkbox and wasn't one: a second click, meant to untick, excluded (step 10's review, 01,
finding 8). On a window 1536px wide or
more the panel is a column left of the library, always open and in view as the shelves scroll;
narrower, it is a dialog the Filters button opens (13, Dialogs). The two are one panel: a section open in one
is open in the other, and the filter is the same either way.

- Several included values in one filter mean **any of** them. A switch on the filter changes
  that to **all of**.
- Excluded values always mean **none of**.
- Different filters combine with **and**.

That covers most questions: RPG or adventure, not horror, in my backlog, on Switch.

**Level 2: groups.** "Match any of these groups" adds a second group of conditions joined to
the first with **or**: physical on PS5, or anything rated 9 and up.

**Level 3: typed.** The search field accepts the same conditions as text, for anything the
panel cannot express. The panel and the text are two views of one filter: changing either
changes the other.

### 5.3 The filter language

One line of text describes any filter. It is what the address stores, what a smart shelf
stores, and what an AI assistant sends.

| Write | Means |
| --- | --- |
| `genre:rpg` | Genre is RPG |
| `genre:rpg,adventure` | RPG **or** adventure |
| `genre:rpg genre:strategy` | RPG **and** strategy |
| `-theme:horror` | **Not** horror |
| `year:2015..2020` | From 2015 to 2020 |
| `rating:>=8` | My rating 8 or more |
| `hours:<10` | Under ten hours played |
| `completed:2025` | Finished in 2025 |
| `completed:2025-06..2025-08` | Finished June to August 2025 |
| `has:notes` | I wrote notes |
| `-has:rating` | I have not rated it |
| `(owned:ps5 format:physical) OR rating:>=9` | Either group |
| `zelda` | "zelda" in the title |
| `"breath of the wild"` | That phrase in the title |

Rules:

- A space means **and**. `OR` in capitals means or. Brackets group. A leading `-` negates.
- Values are lower-case with hyphens: `developer:eidos-montreal`, `tag:couch-co-op`.
- Keys are always the English ones above, in both languages, so a link works for everyone.
  Labels in the panel are translated.
- Anything that cannot be understood is ignored and shown to me as a struck-through chip, so a
  hand-edited address still loads.

### 5.4 Counts

Beside every value: how many games would match if I picked it, given everything else that is
active. Values that would match nothing are dimmed and sink to the bottom. Long lists
(developers, franchises, keywords) show the top eight with a search box.

### 5.5 Smart shelves

A smart shelf is a named filter with a sort and a grouping. It updates itself as the library
changes, like Steam's dynamic collections.

- **Save** from any library view (signed in): give it a name. It gets its own address.
- **Open** from a list in the library header.
- **Change** it by changing the view while on it. The header says "changed" and offers Save and
  Save as new.
- **Starter shelves**, present from day one and editable:

| Name | Filter |
| --- | --- |
| Playing now | `status:playing` |
| Backlog | `status:backlog`, oldest added first |
| Short ones | `status:backlog length:<10` |
| On the shelf | `format:physical`, grouped by platform |
| Favorites | `rating:>=9` |
| Wishlist | `status:wishlist` |

### 5.6 Speed

Filtering happens on the device, over the library already loaded. A change shows its result on
the next frame. There is no Apply button and no spinner.

**Done when**

- Every filter in 5.1 works alone and combined with any other.
- And, or and not behave as the table in 5.3 says, including nested groups.
- A filter round-trips: panel to address to panel gives the same filter.
- Counts are correct for every value under any active filter.
- With 1,000 games a filter change updates the results in under 50ms.
- A smart shelf's address shows the same games for a visitor as for me.

---

## 6. Sorting

| Sort | Key | Notes |
| --- | --- | --- |
| Title, A to Z or Z to A | `title` | Follows the language's alphabet. A leading "The", "A" or "An" is ignored. |
| Date added | `added` | |
| Release date | `released` | |
| My rating | `rating` | |
| IGDB rating | `igdb` | |
| Playtime | `hours` | |
| Completion date | `completed` | |
| Status | `status` | Playing, Backlog, Someday, Completed, Retired, Dropped, Wishlist, Unsorted |
| Surprise me | `random` | A shuffle. The address keeps a seed, so a shared link shows the same order. Shuffling again picks a new seed. |

Two more that the data makes cheap. Say if you do not want them:

| Sort | Key | Why |
| --- | --- | --- |
| Time to beat | `length` | IGDB provides it. Shortest first is the natural way to work a backlog. |
| Color | `color` | Cover colors are extracted anyway. This gives a rainbow shelf, a common way collectors arrange spines. |

Rules:

- `-` in front of a key reverses it: `sort=-rating`.
- Games with no value for the sort key come last in both directions.
- Ties are broken by title.
- With grouping on, the sort applies inside each shelf.
- Every sort works with every filter.

**The reorder is animated.** Boxes lift slightly, slide to their new places and settle, with a
short stagger. Only boxes on screen animate; the rest are simply in place when scrolled to. The
whole move takes at most 600ms. Under reduced motion it is a 150ms crossfade.

**Done when**

- Each sort gives the documented order, including ties and missing values, in both languages.
- Sort and filter survive a reload together.
- A reorder never drops below 60 frames per second with 500 games.

---

## 7. Game detail

### 7.1 What is on it

| Part | Content |
| --- | --- |
| **Hero** | The cover, large, over the game's key art dimmed behind it: Steam's library hero first. No key art: a screenshot. No screenshot: the cover's own colors. |
| **Heading** | Title, year, developer |
| **Stores** | Where it is sold, with a link to its page there (section 7.9) |
| **Mine** | Status, my rating, platforms owned with format, playtime, date added, date completed, tags, notes |
| **Scores** | What others think of it, a place to a column: IGDB, Steam, and people on Save State (section 7.11) |
| **About** | The long description of its page on Steam's store, its headings, lists, pictures and clips drawn by Save State; without one, Steam's short description or IGDB's summary, and IGDB's storyline, in their paragraphs. A long one shows its first paragraph and about a screen's worth, and the rest behind **Read more**, opened in place |
| **Videos and screenshots** | Immediately after Scores, a large 16:9 selected frame with thumbnails beneath, ahead of About. Named gameplay comes first; at most two videos precede the screenshots, with the remaining videos after them. A thumbnail selects in place; pressing the large screenshot opens the full-screen viewer (arrow keys, swipe, pinch to zoom). Videos play inline from YouTube with its controls; public video posters are fetched through Save State's image service. Thumbnails carry no words, as on Steam's store page: a video's is marked by a play icon, and its name, numbered to tell similarly named trailers apart, is on its poster on the stage; a screenshot shows no name, its number is for screen readers alone (the owner's call, 11 Nov 2026) |
| **Achievements** | For a game a sync brought in from Steam: how many are unlocked, and each one (section 7.8) |
| **Details** | Genres, themes, modes, perspectives, franchise, series, publisher, release dates (one line a date, with every platform it came out on that day), time to beat |
| **Versions** | The editions and ports linked to this entry (signed in) |

Each value under Details is a link to the library filtered by it.

**Media gallery (11 Nov 2026).** The short description introduces the game in the hero; it is not
repeated under About unless it is longer than 300 characters or has several paragraphs and the store
gives no long description, in which case About keeps it whole and the hero shows its first four lines.
Any other summary is whole in the hero, as Steam's page draws its short description: cut there, its end
would be nowhere on the page. The scores keep their place and their meters. The gallery's stage and
rail have matching skeletons during the library's navigation handoff; an empty gallery is omitted, and
a game without videos leads with its screenshots. Mature media waits blurred until explicitly revealed,
and a hidden mature video never autoplays. Selecting a thumbnail does not force full-screen playback.

Videos wait for a press by default. **Autoplay muted videos** is an explicit, remembered device choice
in the gallery, through `preferences.ts`. It only starts a selected video when at least 60% of its stage
is visible, on a fine-pointer device at least 40rem wide, with reduced motion and data saving off.
Turning that preference on allows YouTube contact without pressing each video; the gallery and privacy
page say so. Public posters are proxied through Next's image service, so a visitor's browser does not
contact YouTube for a thumbnail. Playback is always initially muted; sound and captions use YouTube's
own controls. Scrolling away, hiding the tab or leaving a retained page pauses playback; a manual pause
survives scrolling and redraws. Videos do not advance on their own. Description clips yield while the
gallery plays. A refused or unavailable player returns to its poster with a retry explanation.

In a single column, Mine keeps Play outside **Edit your game**, with its full fields folded behind that
control; the visitor's record uses **Your record**. The fields slide open and shut under it, its plus
folding into a minus, and simply appear under reduced motion. Beside a wide page the fields remain open. The editor
and its skeleton share this wrapper, so a long record cannot push all discovery content several screens
down on a narrow page. The same page is still drawn by the server and the library during navigation.

Basis: the owner's Steam/Hydra examples, live Save State game pages,
Steam and GOG's pages, [Steamworks trailer guidance](https://partner.steamgames.com/doc/store/trailer),
[WCAG Pause, Stop, Hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide),
[YouTube's player API](https://developers.google.com/youtube/iframe_api_reference) and
[autoplay visibility requirements](https://developers.google.com/youtube/terms/required-minimum-functionality).
The named design skills were not installed; layout, keyboard behavior, motion and copy were reviewed manually.

**Steam first** (built 10 Nov 2026, [ADR 010](adr/010-steam-first-on-a-game-page.md)). The owner, on
10 Nov 2026: "I want steam to be the main source of truth for everything we show up in the page up to the
point where we don't have the data." A game with a page on Steam's store takes from it, field by field:

- **The cover,** wherever its cover is drawn: the shelf, the wall, the list and this page, so the cover
  that grows from the box is the one that lands. Search and Add a game keep IGDB's.
- **The art behind the cover,** its library hero.
- **The screenshots,** instead of IGDB's: those for anyone first, then those Steam keeps for adults, blurred
  under the eye.
- **The summary,** its short description.
- **About,** its long description (built 11 Nov 2026, ADR 010 decision 11). The owner, the same day: "can we
  grab the full description of a game from steam [...] just fallback to igdb in case we can't". The store
  writes it in BBCode; Save State reads its headings, paragraphs, set words, lists and pictures into blocks it
  draws itself, so no markup of the store's reaches the page and no link leads anywhere. A picture is kept
  only when it is a file on Steam's own servers, and drawn at its own size, never wider than the column; it
  has no words of its own, so a description that is only pictures is led by the summary. A clip that stands
  in for a GIF plays, silent and looping, while it is near the window: pressing it pauses it (WCAG 2.2.2),
  and under reduced motion it stands still until pressed. Its VP9 WebM is offered before its MP4, as on
  Steam's page: Steam's MP4s are HEVC, which Edge and WebView2 take and then cannot decode. A game the
  store keeps for adults has its description's pictures blurred under the eye until one is pressed, which
  shows them all. With a long
  description, About shows neither the summary nor the storyline: it already tells both. Looked at for it:
  Steam's own store page and Hydra (the owner's screenshots), and GOG's.

**About's width (11 Nov 2026).** Its text fills the same main column as the gallery, including the rest
opened by Read more. The page's 90rem outer cap, padding and separate sidebar bound the column; About
has no additional character-width cap. This follows the owner's example of a game page and request to use
the available space, and Steam's description filling its own main column. Line spacing and natural
wrapping remain, with the narrower-line trade-off reviewed against [W3C's visual presentation guidance](https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html).

What the store leaves empty, and the rest of the page (videos, the storyline, time to beat, release dates,
Details), stays IGDB's. A page is read when the game is added, and again once a day; never because someone
opened it. A page the store takes down puts the game back on IGDB's record.

IGDB's text stays in English, as IGDB provides it. In the Portuguese interface those passages
are marked as English, so a screen reader pronounces them correctly.

### 7.2 Opening and going back

A game is always its page, at its own address, from a cover on the shelf or the wall, a row in
the list, or a result anywhere ([ADR 009](adr/009-game-page-and-dialogs.md)), as Steam, Hydra
and GOG Galaxy open a game. There is no panel, frame or sheet over the shelf: what a game's page
opens (its menu's items) stands over the page alone.

- **From the shelf, the wall or the list**, the cover is the shared element: the box's cover (a
  spine's, in compact) grows into the hero as the page changes, 400ms, while the rest crossfades.
  It does not fly back on Back. Under reduced motion, or without the browser's view transitions,
  the page simply changes.
- **At once.** The page is drawn the moment it is chosen, from what the library already knows
  (cover, title, status, copies, Mine), with the rest as ghosts until the page's own arrives:
  a game opened from the shelf never waits on the server to show itself. This holds even when
  the router has to ask the server for the page: chosen on the shelf, the wall or a smart shelf,
  the game is drawn in the shelf's place, with the list beside it; from the list beside a game,
  or its steps, beside the list. Either is drawn within 100 ms, where the window stands, and the
  address follows when the server answers.
- **Back** is the library as I left it: its view, grouping, filter and scroll, and focus on the
  box I opened. The page's **Library** link is Back when the library is the page before it;
  from a game's address opened directly, it leads to the library as this device last arranged
  it. A game's address is the game's alone: it carries none of the library's arrangement.
- **In 3D**, a click pulls the box from the wall, as before, and a bar under it says its title,
  status and platform, with **Open** and **Put it back** (Escape too). Open, or the pulled box
  chosen again, goes to the page; the pulled box is the cover, so nothing grows. A filter that
  takes its game off the wall puts it back.
- **The header** is the same on the library and on a game: on a very wide window both use the
  library's width, and the game's own parts keep their measure inside it.
- **The library beside the game**, from 1024px: a persistent column with small covers, titles,
  the current game marked, search, and folding groups. It carries the library's filter (one
  removable chip), grouping and order; its own search and grouping last between games.
  Only visible rows are drawn. The column is 17rem wide below 1280px, then 19rem; the game
  uses container queries so its body fits the space left. Below 1024px the page stands alone.
  Navigation stands above search; grouping and the desktop-only Ready to play filter share a
  row below it, both 40px high, Ready to play last. A labeled Hide list / Show list button stays
  in the game's top row. Hiding gives the space to the game, keeps search, folds and scroll,
  and remembers the device's choice before the next paint. The button keeps keyboard focus;
  no hover or invisible edge is needed to bring the list back.
- **Next and previous** and Left/Right follow this list, each game once even when grouped on
  multiple platforms. They replace the current history entry; row links add one. The Library
  link can go back through consecutive games of this shelf to the library. Shortcuts leave
  typing, menus, dialogs and horizontal screenshot strips alone. Up/Down and Home/End move
  focus within the virtual list. A direct visit on a phone does not fetch the list; arriving
  from the library keeps its order available for the step buttons.

### 7.3 Editing

Signed in, every field under Mine is edited in place and saved as I go. A change shows
immediately; if saving fails it reverts and says why. Mine is in groups set apart by a rule:
how I play it (status, rating, hours, completion date), what I own, tags and notes, privacy,
the versions, and archiving or removing.

- **Labelled as the page is** (the owner, 10 Nov 2026: "cada sub titulo de cada sessão tem uma fonte /
  estilos diferentes"). Every group's and field's label in Mine (Status, My rating, Play time, Completed
  on, Owned on, Which store?, Tags, Notes, Versions, and a new copy's Platform and Format) is written as
  every label on the page: small mono capitals, muted, as Story under About, each row of Details and a
  visitor's Mine are. Martian Mono does numbers and labels and Archivo names and values (Foundations,
  Type), so what I chose stands out, and the word above it doesn't. A card's name (PC, a version's title,
  New copy) is Archivo semibold; the words beside a switch are an option's, in Archivo. Forms elsewhere,
  as Add a game's, keep a form's labels. In Portuguese my notes are **Anotações**, as Scores are Notas on
  the same page, and tags are **Tags** everywhere, as a visitor and the filters already said.

- **Status** changes take effect on the shelf at once: the box changes posture.
- **Completed** sets the completion date to the day a linked platform (Steam, Nintendo, any
  that syncs) or Save State for Windows last saw the game played, editable. The owner, 28 Oct 2026: "I
  don't remember most of the time when I finished my games", and the last play is nearer the
  finish than the day it was marked. A line under the date says that, with no day chosen, the
  last play's counts; the day itself is under the play time (#153). A game nothing saw played
  takes today, as before.
  - **Every way of marking it does the same:** many at once (4.5), the API and the MCP tools.
    A completed game left with no date, or whose date I take away, takes its last play's; a
    sync dates those a platform has only now seen played. Once set the day stays: a later play
    moves nothing, and a day I chose is never replaced.
- **Play time** can't be typed (the owner, 31 Oct 2026). Redesigned in #153 (7 Nov 2026) to read
  at a glance, as HowLongToBeat's game page does (a headline figure, then a table by platform):
  - **One total,** in the shared format: minutes under an hour ("45 min"), hours and minutes
    under a hundred ("1 h 25 min"), whole hours past it ("312 h"), and a few seconds as "Less
    than a minute", never "0 h" (`durationOf`, #148). The list's column says the same; the trophy
    page keeps whole hours, as its figures are totals across games. Under it, muted, **Last
    played** and its day, for any status: the latest of what a linked platform saw and the end of
    the latest session Save State for Windows counted. With nothing counted, one quiet line, "No play
    time yet", and a second saying it is counted by Save State for Windows and my **linked platforms**,
    a link to them in Settings.
  - **By platform,** the largest first: the platform of the copy the hours are on, not the
    source (`playTimeOf`). Save State for Windows' hours are always on the PC. One row per platform,
    with what it adds to the total and a thin bar of one hue for its share; under it, smaller and
    muted, each source and what it reports. With a single platform there is no row nor bar, only
    its sources. A source that saw the same play as another on the platform, whose hours count
    instead, carries the tag **Same play, not added**; pressing it says which and that the larger
    counts. On a PC that is Steam's and the app's hours, and would be Xbox's on a PC copy (PC Game
    Pass, #73); a console's hours always add. A linked platform whose last sync failed carries
    **May be behind**. The hours change in place when a game closes in Save State for Windows, without
    undoing an edit on its way. Hours from every computer with Save State for Windows add up, and each
    session knows which of them it came from; I name each computer in Settings, **This
    computer**, in the app alone (ADR 005, section 12).
  - **Idle time** (4.7): **⋯** beside the heading holds **Remove idle time…**, offered only while
    a store reports hours and none is set. It opens a small dialog: **Idle time** in hours, a
    line saying it comes off what the stores report and never off what Save State for Windows counted,
    and Save. Once set it is a row at the end, "Idle time removed − 2 h", with **Edit**, and every
    platform's figure is what is left: idle time comes off the PC's stores first, then the
    largest console's.
  - **(i)** beside the heading opens how it is counted, in three points (Save State for Windows counts
    a game in front and in use and stops after 5 minutes without input; stores report totals that
    include time left open; the same play never counts twice and every computer adds up), and a
    link to the question in the FAQ.
  - **What Save State for Windows counts** (ADR 005, section 12): a PC game while it is in front and in
    use, however it was opened, for as long as the app runs, which it does in the tray from when
    Windows starts unless I turn that off. Consoles keep their platform's hours.
  - **A visitor** sees the total alone, in the game's facts. Which platforms, which sources and
    idle time are not in the public library file, and stay out of it.
- **Platforms owned:** each copy on a card of its own, with its platform, the hours a store
  reports on it, physical or digital, and a button to remove it. **Add a copy** opens a new one
  apart from them: a platform, physical or digital (one I own already cannot be picked), and
  Add.
- **A copy a linked account lists is fixed.** The owner, 1 Nov 2026: "se a gente importou que o cara
  tem o game na steam [...] o icone de lixo so deve funcionar se ele manualmente foi la e adicinou".
  It has no button to remove it, and says where it is from beside a lock: **From your Steam account:
  145.9 h**. The server refuses too. The words stand in the card and not in a tooltip, since a
  control that is gone needs its reason in plain sight, and a phone has no hover. It lasts while the
  account does list it: unlink the account, or lose the game from it, and the copy is like any other.
  Physical or digital stays mine to say, since a boxed PC game can be activated on Steam. Taking the
  whole game off the shelf is still possible, with the question it asks (Remove from library).
- **Versions:** each on a card with its cover, what it is (main version, edition, port), its
  year and platforms; the others offer Make main and Separate (7.6).
- **Notes** are private unless I mark them public for that game.
- **Archive** takes the game out of sight, kept whole, and offers Undo (7.4).
- **Remove from library** asks once, offers archiving instead, and offers Undo.

**Done when**

- The shared-element transition runs from all four views, and its reduced-motion version is a
  short crossfade.
- A direct visit to a game's address renders the full page without the library loading first.
- A visitor never sees private notes or any edit control.
- An address for a game that is not in the library returns "not found".

### 7.4 Archiving a game

**Built 25 Oct 2026.** The owner asked on 25 Oct 2026 for "um jogo que eu quero que suma do meu
shelf, que esteja em um lugar escondido. Tipo, não quero ficar olhando pra ele pq eu não comprei
de fato. Ganhei de presente se la. Mas não quero deletar ele completamente, quero poder restaurar
ele se quiser."

Remove from library does part of that for a game a sync brought in: it waits on its platform's
card, left out, and "Put back on my shelf" brings it back, but as new, without what I had
set. For a game I added myself it does none of it: Undo lasts a day. And its name says delete.

- **Archive** (Arquivar), in the editor beside Remove from library, and on each row waiting
  on the placing page (4.5). It takes the game off my shelf at once, says so, and offers Undo.
  It asks nothing first, since nothing is lost.
- **An archived game is kept whole:** status, rating, notes, tags, dates, copies and hours.
- **It is nowhere else,** to me or anyone: not on the shelf, the wall, the list, 3D or the
  trophy wall; not in a count, a stat, a filter's values or a smart shelf; not on the placing
  page or in the search inside the library; not on the public shelf or in an API or MCP answer.
  Its address answers "not found". To look at it again, I bring it back.
- **One place lists them:** Organize's **Archived** tab (`/account/archived`, 4.5), the
  latest archived first. Each row has the cover, the title and the platforms, and **Bring
  back** (Trazer de volta), which puts the game on the shelf exactly as it was and says so;
  it stays in view, saying so, until the page is left. From ten games there is a search by
  title, and the first 50 are drawn, 50 more at a time. With none, the tab says how a game
  gets there. It was on the account page until 29 Oct 2026 (4.5, Organize, in tabs).
- **A sync** still feeds its copies' hours, and a copy found on another platform joins it, but
  it stays archived: never back on the shelf by itself, never listed for placing.
- **Adding it again,** by search or a pasted list, finds it archived and offers Bring back, not
  a second box: an IGDB record belongs to one entry per library (ADR 001).
- **Remove from library** stays as it is. Its question names the other way: archiving keeps
  the game out of sight with everything I set, and is one button there.

**Done when**

- An archived game is in no view, count or answer, to me or anyone, and comes back exactly as
  it was.
- A sync neither puts it back nor gives it a second entry, and adding it again offers Bring
  back.
- Organize's Archived tab lists every archived game, a hundred as easily as one, and says how
  one gets there when there is none.

### 7.5 Wishing for a game on one platform

**Built 25 Oct 2026.** The owner asked on 25 Oct 2026, of Tsukihime, on the wishlist and released
on PS4 and Switch: "eu não quero ele no ps4, eu quero ele no switch. [...] Tem como colocar que
eu desejo esse game no switch? Sei que tem a opção tenho em: mas eu não tenho, então não faria
sentido eu colocar tenho em switch sendo que ta na minha lista de desejos certo?"

Right: Platforms owned is for what I own. Until then a wishlist game had no platform of its own,
so its box took the case of the first platform IGDB lists it on, PS4's here.

- **Want it on** (Quero em), in place of Platforms owned while a game is on the wishlist: the
  platforms it was released on, as chips, and I pick one or more, or none, each saved at once.
  Adding a game as Wishlist (4.1) asks the same, and needs none. A wishlist game that has a copy
  already (a sync found it owned) shows its copies too.
- **Its box** stands in the case of the first platform I want it on, outlined as a wishlist
  game is, still on the Not owned shelf when grouped by platform. With none wanted, it is as
  before.
- **Its page and its box's name** say where I want it: "Wanted on: Nintendo Switch", and
  "Wishlist, wanted on Switch".
- **Filter:** `wanted:switch`, a list like `owned`, families included (`wanted:nintendo`).
- **When I get it,** changing its status from Wishlist turns Want it on back into Platforms
  owned, with the platform I wanted already picked, asking only physical or digital. What I
  wanted is then let go. If Steam lists the game for me, its copy, hours and achievements come at
  once (4.4), and it is otherwise left to me. The owner, 1 Nov 2026: "Precisamos syncar quando ele
  troca da lista de desejos pra um jogo [...] 'owned' pra aparecer os achievements".

**Done when**

- A wishlist game wanted on Switch stands in a Switch case, says so in words, and is found by
  `wanted:switch` and not by `owned:switch`.
- Leaving the wishlist starts its first copy on the platform I wanted.

### 7.6 Separating a version

**Built 25 Oct 2026.** The owner asked on 25 Oct 2026, of Dark Souls II and Scholar of the First
Sin standing as one game: "esses jogos são dois jogos diferentes, não acho que deveriam estar
agrupados assim. [...] Se for cagar outros varios games tudo bem. Pode deixar assim."

IGDB files Scholar as an expanded game of Dark Souls II, and ADR 001 folds an expanded game into
the game it expands; a sync, which cannot ask, takes that default. The default stays: it is right
for Skyrim and its Special Edition, and for Persona 5 and Royal. What was missing is a way to undo
it for one game.

- **Separate into its own game** (Separar em outro jogo), on each version under Versions in the
  editor except the main one. It asks first, saying what goes with it and what stays, since
  joining two games back is not built.
- **The version becomes a game of its own,** titled, dated and covered by itself, in Unsorted,
  to be placed as a game a sync brings in is. It is private if the game was, and keeps the
  game's date added.
- **What goes with it:** the copies that name that version, and every store item matched to it,
  with its hours. A copy both fed (Dark Souls II and Scholar both on Steam, one PC digital copy)
  becomes two, each with its own game's hours.
- **What stays:** status, rating, notes, tags, dates, the hours I typed, and every other version
  and copy.
- **Afterwards** it says so, with Open, which goes to the new game's page.
- **A sync leaves them apart:** each store item feeds its own game, and nothing joins them
  again. Searching for the separated game finds it on the shelf as itself.

**Done when**

- Separating Scholar from Dark Souls II leaves two games, each with its own copies and the hours
  its store items report, and the first keeps everything I set.
- A copy both fed is split, and no hour is counted twice or lost.
- The next sync changes neither.

### 7.7 Playing a game

**Built in the steps of [the desktop guide](desktop.md#4-the-steps) on 25 Oct 2026: Play on
Steam in a browser, the app, Play in it, the window's own title bar, Ready to play, updates
and the installer in one step; hours after them.** The owner
asked on 25 Oct 2026: "quero converter esse projeto não somente em um browser mas tbm em um
projeto que vai rodar no meu computar para eu executar meus jogos direito dele, tipo o hydra
sabe. [...] Eu vou poder apontar o caminho no meu pc do game local e ele vai rodar o game, se o
game for da steam ele vai rodar o comando que executa o game pela steam." Then, choosing Tauri:
"Desde que o projeto continue mostrando todos os meus dados corretamente na versão baixada ta
tudo certo." Then, having installed it:
"* vai ter um instalador no github para as pessoas baixarem ne mas eu queria atualização
automatica, é o melhor cenario, tem como? * Tem como tirar a barra de cima nativa do windows?
queria algo mais parecido com o discord, mais integrado sabe? Sem redundacia do nome shelf
tanto na barra nativa quanto na nav bar. * No app instalado precisamos de um "filtro" que
mostre jogos instalados. Igual o botão da steam "Exibir apenas jogos prontos para jogar" * Se
possivel queria que o instalador fosse mais paracido com o do discord. Que não tem que ficar
clicando setup setup, next, next. E sim aparecesse uma splashzinha."

- **Save State for Windows** ([ADR 005](adr/005-desktop-app.md)) is the same Save State in a window of
  its own: the same pages, the same sign-in, the same data, served by the same server. What it
  adds is Play.
- **Play** (Jogar) is the first thing under Mine, on my own shelf only, never to a visitor: on a line
  of its own under Mine's heading, as Steam's play bar is under its game's art, Play and its menu first and
  then, once a game's saves are on, their state (7.12). The heading stands alone, as every section's does
  (the owner, 10 Nov 2026: Mine was the one section whose title shared its line, and the saves' state made
  it wrap). In the app the line is kept from the start, so nothing under it moves when Play comes.
- **In a browser,** on a computer: **Play on Steam** (Jogar na Steam), for a game the Steam
  sync brought in. It opens Steam on that game; the browser asks once whether it may open
  Steam. Nothing else: a browser cannot start a file. Not on a phone.
- **In the app,** Play starts the game:
  - a game with a file chosen for it starts from that file, in the file's own folder;
  - else a game owned on Steam, or one IGDB lists on Steam and Steam has installed here, starts
    through Steam;
  - a game owned on Steam and not installed offers **Install on Steam** (Instalar na Steam);
  - any other offers **Choose the game's file** (Escolher o arquivo do jogo): Windows' own
    picker, for an `.exe`, a shortcut (`.lnk`, `.url`) or a `.bat`.
- **The file's name** is in a menu beside Play (Formas de jogar), with **Change the file**,
  **Show in folder** and **Forget the file**; for a game played through Steam, the menu offers
  **Choose a file instead**. A file no longer there says so and offers to choose it again.
- **Play turns to Stop while the game runs** (issue 102, built 31 Oct 2026), in the app only, and
  whoever started it, when the app can show which program is the game
  ([ADR 005, section 11](adr/005-desktop-app.md#11-whether-a-game-is-running-and-stopping-it)).
  Play says **Starting…** (Abrindo…) until the game shows, or for a minute. **Stop** (Parar) asks
  the game to close, and says **Stopping…** (Parando…) until it has gone; closing the game any
  other way brings Play back. A game that doesn't answer offers **Force stop** (Forçar parada),
  after a question that says what is not saved is lost. When something may be running that the
  app can't tell or can't touch, the button says **Running** (Em execução) or **Open** (Aberto)
  with why, and offers no Stop. A browser shows none of this.
- **The files chosen stay on this computer.** Save State's server never sees them, and another
  computer keeps its own.
- **Its own title bar.** The app's window has no Windows bar: Save State's header is the bar, with
  minimize, maximize and close at its right end. Dragging the header moves the window, and a
  double click maximizes it.
- **Ready to play** (Prontos para jogar), on my own shelf, in the app: a button among the
  library's controls that leaves only the games I can start on this computer, as Steam's "show
  only games ready to play" does: a file chosen and still there, or a Steam app installed here.
  It is this computer's choice and stays until pressed again. Counts, filters and sorting work
  on what it leaves; with nothing ready, the shelf says so and offers to show every game.
- **Installing** is one window with one button (25 Dec 2026, the owner: "queria um instalador muito bonito
  estilo o Hydra 5.0"): a shelf of games in the dark, whose light runs along it as the install goes. **Install**
  (Instalar) names the folder, which a quiet link changes; then Save State opens in the window's place. Over an older
  version it offers **Update** (Atualizar), over the same one **Open Save State** (Abrir o Save State) with
  **Reinstall** (Reinstalar), and it never replaces a newer one. What fails is said in a sentence, with **Try
  again** (Tentar de novo). An update shows the same window, already at work.
- **The first start** (25 Dec 2026, a design pass on installing and starting). Signed out, the app opens on
  its **welcome**, never on the landing page, which is about getting the app: the mark on its lit shelf,
  "Welcome to Save State", **Create your shelf** (Crie sua estante) and **Sign in** (Entrar), a line
  telling someone with a shelf on the site to sign in with the same account, and three cards on what only the app
  does: Play, hours and saves, each with what it needs. It is one screen, with no steps: setting a shelf
  up stays the one place for that, after signing up. It shows on every signed-out start and after signing
  out in the app, and never to someone signed in or in a browser, which its address takes home. One exception: when the sign-in was ended elsewhere, the app
  can't tell as it starts, so the landing page may show for the moment it takes the server to say so.
- **Updates wait for me** (25 Dec 2026, the owner: "não deixa o update automático mais. Coloca um
  botão"). The app looks for a newer version soon after it starts and every hour while it runs, and
  downloads one without a word. Then the header shows **Update** (Atualizar): it names the version, with
  **Restart and update** and **Later**. Nothing is installed until I say so, however often the app starts.
  While a game's saves are being backed up it waits, saying so, and restarts by itself once they are; Later
  calls that off. The tray's menu offers the same update, for when the page can't open, and **Updates**, first
  on Settings' App page, says the version I have and when a newer one was last looked for, with **Check for
  updates** (Procurar atualizações) to look now.
- **Which version I have** (26 Dec 2026, the owner: "adiciona em algum lugar a versão do app instalada"). In the
  app, the account's menu ends with **App version** (Versão do app) and its number, on every page, and leads to
  Settings' App page. Resting on the tray's icon says it too, with no page open.
- **The installer is public,** on this repository's releases.
- **Hours,** built after Play: the time a game the app can start is open, however it was opened, is added
  to its PC copy, as a store's hours are, but paused once no key, mouse or controller has moved for
  five minutes, so a game left running does not count as played (4.7). For a game on Steam the larger of
  the app's figure and Steam's shows, never the two added ([ADR 005, section 12](adr/005-desktop-app.md)).

**Done when**

- Signed in in the app, every page shows what a browser shows: the shelf in every view, a
  game's page and panel with Mine and private notes, a private game, the trophy wall, the
  placing page and the account page.
- Play starts a game from its file, from its folder, and one that needs administrator gets
  Windows' prompt.
- A Steam game starts through Steam, and nothing a page sends can start anything but a file I
  chose or Steam.
- A visitor sees no Play, and a phone no Play on Steam.
- The window has one bar, Save State's, and Save State's name once; it moves, maximizes, minimizes and
  closes from the header.
- Ready to play leaves exactly the games with a file that is still there or a Steam app
  installed, in every view, with counts to match.
- Signed out, the app opens on the welcome and the landing page never shows, but for the exception above;
  signing out leads there.
- One press in the installer opens Save State, with no splash between them, and a newer release shows Update in the header and is
  installed only once I press it, there, in Settings or in the tray.

The first start is based on: Overwolf's guidelines for a first start (a brief welcome, what the app gives shown
first) and elementary's guide on first launch (no setup wizard). Playnite's first start, a wizard of Next, Next
before the library, is what the owner had turned down for the installer, which has one screen and one
button. The installer's look is based on Hydra 5.0's and on the owner's own app Sentinela's.

---

### 7.8 Achievements

A game a sync brought in from Steam has an **Achievements** section, after its videos and
screenshots, asked for as the page opens (never part of the library file).

- **How far:** "34 of 50 unlocked", a bar, and 68%, rounded down, so 99.5% is never 100%.
  "All 50 unlocked" when every one is. Under it, where they are from and when: "From Steam,
  read 3 hours ago."
- **Every one at once, as its icon** (the owner, 28 Oct 2026: the list "expands too long"):
  Steam's artwork in color when unlocked, its gray one when locked, a closed eye for a hidden
  one. An unlock fewer than a tenth of Steam's players have glows in the room's light, as
  Steam's own library marks them, and says "Rare". A set of 49 takes about three rows on a
  game's page.
- **One told in full, under the icons:** Steam's artwork, its name and description, and in
  words whether it is unlocked and when ("Unlocked Oct 10, 2025", or "Unlocked, day not known"
  when Steam does not say; never a made-up date), and how rare it is: "2.1% of Steam players",
  Steam's own share, not Save State's. It opens on the rarest one unlocked, or the first when none
  is; choosing another icon tells that one. The icons take one stop of the keyboard, and the
  arrow keys move between them, up and down by the row as drawn.
- **As a list,** one choice away (Icons or List): each told in full, locked ones dimmed and
  saying "Locked", in two columns where the section is wide enough. It shows 10, then "Show
  all 120".
- **Hidden ones** say "Hidden achievement" until they are unlocked, with no name or
  description, until I turn on "Show the 3 hidden ones".
- **Which and in what order,** for the icons and the list alike: All, Unlocked or Locked, each
  with its count; Steam's order, Recently unlocked, or Rarest first.
- **A game with two Steam apps** (a game and its multiplayer app) shows each set apart, named:
  "Half-Life 2 on Steam".
- **In Portuguese** the names are Steam's own Portuguese ones where Steam has them, and its
  English ones, marked as English, where it does not.

| State | Shown |
| --- | --- |
| Not read yet | "Not read from Steam yet. They come with the next sync." |
| No achievements | "This game has no achievements on Steam." Never "0 of 0" |
| Kept private on Steam | "Steam keeps these achievements private." Never "0 unlocked" |
| Steam did not answer | Said, and read again with the next sync; what was read before stays, "as of" its day |
| One added since the last read | Counted, but no percentage until it is read: "One achievement was added since, and is read with the next sync." |
| Steam disconnected | What was read stays, "From Steam, as of Oct 19, 2025. Steam is no longer linked, so they are not read again." |
| Could not be loaded | "The achievements could not be loaded." and **Try again** |

A private game's achievements are its own account's alone, on its page and in every total. A
shelf's achievements change no status, rating or date of mine, and say nothing about whether I
finished a game.

**Done when**

- A game's page shows its achievements, and how many are unlocked, from what Steam last said.
- A hidden achievement's details stay hidden until it is unlocked or I ask.
- Private, not read, none and failed are each said, never shown as none unlocked.
- Both languages, both themes, a phone and the keyboard work.

### 7.9 Stores

**Built 1 Nov 2026.** The owner, of a game on the wishlist: "dar o link pro jogo na plataforma em
algum lugar. Ai quando eu quiser comprar por exemplo não tenho que ficar caçando o link do jogo",
and of a game on PC: "eu posso ter o game na steam, na gog, na epic por exemplo. Então dizer da
onde veio o game é importante".

- **Where it stands:** a card of its own at the head of the column Mine is in, on the page and in
  the panel, a line to a store, as Letterboxd lists where to watch a film under its poster. Backloggd,
  IGDB and HowLongToBeat, looked at the same day, leave them out or deep in the page, which is what
  the owner did not want to hunt through. Called **Where to buy** on the wishlist and on a game with
  no copy, **Stores** otherwise.
- **The links** are every store IGDB lists, read from both of its lists (`external_games` and
  `websites`), each store once, its best address, with the language taken out where the store then
  answers in the visitor's own. A game from Steam (ADR 006) has Steam's. A store's name is in words,
  never its logo. Each opens in a new tab, says so to assistive technology, and shows lucide's arrow.
  A link is kept only on that store's own servers: IGDB is written by its community, and a link
  never goes anywhere but where it says.
- **What shows:** mine first, tinted and ticked as a chosen chip is, with the words **I have it
  here** or **I want it here**; then the store of a console I have it on or want it on. Where to buy
  shows at least four, and Stores only those, since the page is then about my copy. The rest is
  behind a fold that needs no script. A store with no link (Battle.net) still shows if it is mine.
- **Saying where it is from:** a download on a PC has **Which store?** on its card; on the wishlist,
  with a PC chosen under Want it on, it is the store I would buy it from. Any number of them, since
  I can have a game on two: it stays one copy, on one box. First what the game is sold on, then
  **Another store** for the rest, which IGDB does not know. Only PC downloads for now: a disc, or a
  console, has no such field, and switching a copy to physical lets its stores go.
- **Third-party** (Terceiros) is the choice for anywhere else: a reseller, or a download from outside
  the big stores (the owner, 2 Nov 2026). No game's record can say it is sold there, so it is always
  among the first choices instead of behind Another store. It has no link, and shows as mine like
  Battle.net. A disc bought in a shop is already **Physical**, so it is not this. Playnite's Source
  field and GOG Galaxy's Other platform answer the same need; only their docs and forums were read.
- **A sync says it itself:** a copy a sync brings from Steam is marked Steam as it comes on, and
  the same for copies already there when this was built. While the account lists it, that chip is
  ticked with a lock and cannot be unticked (7.3).
- **Leaving the wishlist** starts the first copy on the PC, from the store I wanted, as a download.
- **Records stored before this** have only their Steam link until the daily refresh stores them again.

### 7.10 Download sources

In Save State for Windows alone, on Settings' Download sources page. Why it is built this way:
[ADR 007](adr/007-download-sources.md).

- **Adding one.** I paste the address of a list in the format Hydra uses, and the app reads it and keeps
  it on this computer. Adding downloads nothing, so it asks nothing first.
- **The warning stands beside the field.** That is where the choice is made, and it says what a source
  can do (its programs run with my access) and what to do about it. A warning read only after adding
  would come too late, and a general one is hard to act on.
- **What a source shows:** its name and address, how many downloads, by which kind of link, how many were
  left out, and when it was read. The address is not a link. Nothing else from the list reaches the page.
- **A slow address says so.** Some take minutes. Past five seconds the page says the reading goes on, and how much
  has arrived when the app can tell. Cancel is there from the start: it gives the page back at once, stops the reading
  and keeps the address in the field. Reading one again and Read all have it too. With nothing arriving for ninety
  seconds, the app gives up by itself.
- **An address that only answers a browser** opens in a window of the app as I add it or read it again, a
  normal one I can see. If it asks me something, I answer; once it shows the file, it closes by itself and the
  source is read as any other. Closing it first says so, and nothing changes.
- **Read all,** over the cards, reads every source with an address, one at a time, opening those windows one at
  a time. It says how far along it is, and how it ended. The reading by itself never opens a window, so a source
  that needs one says on its card that Read all will. Closing a window, or Cancel, stops there: that is me saying enough.
- **From a saved file** stands beside Add. An address may answer a browser and not the app, so I can save the
  file and choose it in Windows' picker. The card says which file, and its Read again chooses a file again.
- **Refused:** an address that isn't `https`, one on this computer or its network, one whose name leads nowhere from
  here, one with no secure connection, one too slow, one it can't otherwise connect to, one that answers
  without the file, which says to save it in a browser and add it from there, a file over
  200 MB, and anything without a name and a list of downloads. Each says which, with the address kept in
  the field to be corrected.
- **Read again** happens by itself once a day while the app runs, and by hand whenever I press it. If it
  fails, the list it has stays, and one that failed by itself says why on its card until one works.
- **Remove** asks first. It forgets the list, and what was downloaded stays.
- **It isn't on the landing page,** by decision ([ADR 007](adr/007-download-sources.md), decision 4).
- **Find a download** is in the ⋯ menu beside Play on my own game, once I have a source. Without one, it isn't
  there. A row that also holds Play has room for one button and a menu, and I look for a game once, not every
  time I open it. Choosing it closes the menu and opens a dialog over the game's page (13, Dialogs), on every
  width. It has the game's name in a field and what my sources have with every one of
  those words, closest first: title, size, source and date, and Download. Nothing is chosen for me.
- **Downloading** asks Windows for a folder, then waits in line: one at a time. A link that leads to a web
  page isn't a file, so the next is tried, and if all of them are it says so. What has only magnet links,
  or comes only in parts, has no button until Real-Debrid is signed in, and says so with a link to do it.
- **Real-Debrid** is a card on Settings' Download services page, the shape every other service's
  card will take. **Sign in** shows a code, large, to enter on
  its own page, which opens in the browser; it moves on by itself once entered, and a code that runs out
  says so. Signed in, it says who and until when Premium lasts, with Sign out, which asks. Save State never sees
  the password, and no page sees what the sign-in gives.
- **Through Real-Debrid** stands first beside Download once signed in, since what it opens is likelier to be a
  file. A magnet is fetched to its servers first: the card says **Real-Debrid is getting it** with how far.
  A set of files stands in a folder named for the title. When it can't, the card says which of signed out, not
  Premium, its filters, nobody sharing it, a virus, a host it doesn't open, its limits, or another refusal.
- **Downloads** are a page of their own, `/downloads`, reached from an icon in the header beside the theme, there
  once I have a source or a download. A ring around the icon fills with how far along what is moving is, so
  it is there on any page, and a dot says one has stopped. The page puts what is under way first, then what
  waits, then what is finished. Each shows a bar with how far along, how fast and about how long, or a bar that
  only moves where the server doesn't say its size, with Pause and Cancel, which asks. A finished one offers Show in
  folder and Take off the list, which leaves the file. **Nothing offers to start a file,** and the card says
  why. It goes on with the window closed to the tray; after Quit or a restart it waits for Resume.
- **Never written over:** a name already in the folder becomes `name (2).zip`.
- **Extract** comes first on a finished download that brought a `zip`, `7z` or `rar`, and only happens when I
  press it, since it takes the time and the disk. The card says it is reading the archive, then how far along
  it is, with Stop extracting, which asks and says the archive stays. It comes out into a folder beside the
  archive, named for it, and the archive stays too.
- **When it can't,** the card says which: a password (Save State doesn't ask for one), paths that would leave the
  folder or links (nothing is extracted, and it says to be careful with it), damaged or unreadable, a part
  missing, no room, can't write, or the app closing first. Try again is there for what another go could change.
- **Choose the game's file** comes first once it is extracted, or at once when it wasn't an archive, on what was
  looked for from a game's page. It is Windows' picker, opening in the folder it came out in, and the same one
  Play has, which opens there too. The card then says what Play opens. **Still nothing starts a file:** an
  installer among what arrived is for me to run from its folder.

Based on: Hydra's own settings (a card per source with its name, count and address, though with no empty
state and no reason given for a failure), F-Droid's "add a repository" (saved, and nothing installed until I
choose), and a GNOME Podcasts report of a feed that wasn't one being accepted in silence. Finding and
downloading: Hydra's options list (a search, and a line of details per download, then a folder) and its
downloads page, without its speed charts and hero art, as this is one section of a page; and Mozilla's
notes on a download manager (time left, amount, speed, and pause together, the speed averaged so it doesn't jump).
Signing in: Real-Debrid's own device flow, as its documentation sets it out. The page and its icon: Steam's downloads page (under way, up next, finished) and Chrome's toolbar button, whose ring fills; one modal at a time, from the case against nesting them. Extracting: Hydra's own extract
step, as a button rather than its setting; Windows' Extract All and 7-Zip's Extract to, for a folder beside the
archive named for it; and browsers' mark on what they download, which Explorer passes on to what it extracts.

**Done when:** an address that isn't a source says so and adds nothing; a source added is there after the
app restarts; a browser's Settings show nothing of this; a download paused and resumed ends as the
same bytes as the file; a link to a web page writes nothing to the folder; nothing offers to start a file;
no page ever holds a Real-Debrid token.

### 7.11 Scores

**Built 2 Nov 2026.** The owner: "queria mostrar a nota do igdb, da steam, e eventualmente da nossa
propria plataforma em uma sessão ali na pagina do jogo", and then "uma sessão dedicada pras notas do
game bem bonitinho [...] vamos mostrar notas de varios lugares diferentes".

- **Where it stands:** a section of its own at the head of the page's main column, above About. In the
  panel it comes after Mine, as the rest of that column does. IGDB's rating left Details for it.
- **One panel, a place to a column,** in the look of the stores' card; narrower than 34rem, a place to a
  line. Adding another place means adding one more column.
- **Never one number.** A share of people who recommend a game (Steam) is not a mark out of a hundred
  (IGDB) or out of ten (Save State), so each keeps its own scale and they are not averaged. IsThereAnyDeal
  shows the same mix as bars, and the eye still compares them.
- **Who and how many:** under each number, who it speaks for and how many it rests on, as Rotten
  Tomatoes puts its count under each score. Counts are short ("393 mil"). Steam's own words ("Muito
  positivas") stand where the others name who is speaking; under ten reviews Steam has none.
- **The bar** is what makes it Save State's and not a table: twenty segments, like a game's health bar, lit in
  the accent and glowing with the shelf's LEDs, so it is strongest with the room's lights off. Whole
  segments only, rounded down: full means a hundred. It is decoration for the eye: the number and words
  are what a screen reader gets. It fills once as the page opens, and under reduced motion it is simply
  there. No color judges a score: a green or red would say what only the words should.
- **Resting on a few** (under five): the bar dims, and the count says how few in words.
- **Where they come from.** IGDB's as ever. Steam's from its store, once a day, for every game with a page
  there (named by IGDB's ids or by a Steam link among its stores), and right after a game is added, once
  the answer has gone; across its editions the most reviewed. A visitor never reaches Steam. A game's name leads to
  where its score came from, in a tab of its own, and neither is a logo. Save State's is the average of what
  public shelves gave it, from every entry holding any of its versions: no private shelf, no game kept
  private, nothing archived, and only the sum and the count ever leave the database. A page shows it as
  of the last time that shelf changed or a score of the game moved.
- **Nothing yet:** Save State's place stands empty and says "No ratings yet", to show it is coming. With no score
  from anywhere, the section is not drawn.
- **Looked at:** Backloggd and Letterboxd (an average over a histogram of their own, which only one's own
  ratings can give), OpenCritic (a ring for each score, stacked), IsThereAnyDeal (a bar for each source),
  Rotten Tomatoes (two named scores side by side) and Steam (words, not a number). Trakt's page stood behind a
  seasonal overlay and was not seen. Checked against the Design plugin's `design-critique`, `ux-copy` and
  `accessibility-review` and `frontend-design`, read from their public source, not installed.

### 7.12 Saves

In Save State for Windows alone, for a game whose file is chosen on this computer. Why it is built this way, and
what comes next (a folder or a cloud of my own, and the same saves on every PC): [ADR 008](adr/008-save-sync.md).
What it shows first, and what moved one step back: [ADR 009](adr/009-game-page-and-dialogs.md), decision 5.

- **Where it is.** **Saves** in the ⋯ menu beside Play, under the file's own items: a game's saves belong
  with how it is started here, and the row that holds Play has room for one button and a menu. Choosing it
  closes the menu and opens a dialog over the page, as Find a download does. A game played through Steam
  has no file chosen and no Saves: Steam Cloud carries it.
- **Beside Play, once on,** their state, as Steam's play bar has **Cloud status** over "Up to date"
  after its Play: **Saves** in the page's small capitals, and under it "Google Drive · 11h ago", "Your
  folder · 11h ago", "This computer · 2h ago", "Waiting to go", "Not backed up", "Newer in Google Drive ·
  2h ago", and, as a warning with a mark, "Choose which to keep", "Signed out of OneDrive", "Google Drive
  is full", "Add their folder", "Couldn't be read". "Syncing…" while Play says Syncing. It is read as one,
  "Saves: Google Drive · 11h ago". After Play and its menu on their line, and under them when the column
  is too narrow. Pressing it opens the dialog, and closing the dialog comes back to it. It is read once as the page shows it and again after each sync, never on a
  timer, and follows what is done in the dialog without asking again. Off, it isn't there; an app too old
  to say whether a game's saves are on shows none.
- **The dialog, top to bottom.** First the answer, one sentence with where and when, and the action that
  fits it: "In step with Google Drive, backed up 11 hours ago" or "In step with your folder" with the folder
  under it, and **Back up now**; "Backed up 2 hours ago, on this computer only", with **Choose where they
  go**; "Backed up on this computer 1 hour ago. It goes to Google Drive as soon as it can"; "Changed since
  the last backup" or "Not backed up yet", with Back up now first; "Google Drive can't be reached now, so
  new backups wait on this computer"; "Save State is signed out of OneDrive" with **Sign in again in Settings**;
  "OneDrive is full" with **Choose another place in Settings**; "No saves found for this game yet" when
  finding them is the task. While a backup or a restore runs, its bar stands there instead. It never says a
  backup reached a place it is still waiting to go to.
- **Off until I turn it on.** The switch, on one line. While it is off, what it does is said under it:
  backups on this computer, with their history, and nothing sent to Save State. Turned on, a first backup is
  made at once, unless the game is running. When the list says stores carry the game's saves, it names
  them, for a copy bought there, while it is off.
- **History,** newest first, the newest three, and **All 12** for the rest: each on one line, when and which
  of my computers made it, by the name I gave it in Settings. Marks say whether it is on this computer now
  and whether it is at the place yet, as icons whose words are a tip and are read aloud; one still waiting
  here says **Waiting to go** in words. **Restore** asks in its row, never in a second dialog, keeps what is
  here as a backup, and makes what it put back the latest. The folder button shows the backup's zip in
  Explorer, from which a save can be taken by hand.
- **Where they are,** folded into one line: "1 folder · 38 files · 2 MB", with Change. It opens by itself when
  nothing usable was found, as then it is the task. Opened: each place found, with how many files and how
  large, as Ludusavi lists them, credited to PCGamingWiki and the Ludusavi manifest by name, with links.
  Places the list names with nothing there are counted, not listed. A place can be left out, a folder added
  through Windows' picker, and the game's own folder changed. A folder that holds more than a game's saves,
  or that another PC couldn't find, is refused, and says why. A game the list doesn't know says so; when
  other games in the list have the same name, I can choose one; saves in Windows' registry are said not to
  be copied yet.
- **What left the dialog:** the limits and where backups go, which are Settings' and stay there; the
  sentence at the top says the place and its trouble.
- **Never while the game runs:** Back up and Restore say to close it first.
- **Another PC's newer saves are never a question** (the owner, 10 Nov 2026, back from a handheld: "tem
  que ser meio seamless"). What is here is what this computer last backed up or brought, unchanged since,
  so taking them loses nothing: Play brings them before the game starts, as Steam brings the cloud's newer
  files before a launch. Beside Play they are "Newer in Google Drive · 2h ago", with no warning; at the top
  of the dialog, which computer made them and when, that Play brings them, and **Bring them now**, which
  asks nothing, for a game started from somewhere else. A question waits only when both changed, as
  below: Steam asks then too, after a game played offline on two computers.
- **Two copies that differ** (changed here and on another PC without a backup between, or backed up from
  the same backup on two) are a choice at the top, never made by itself: a card for this computer's,
  with when it changed, and one for each latest backup, with its computer and date, each with **Keep
  this one**, as Steam's conflict window offers its two. The other stays in the history, and what was
  here is backed up first.
- **By itself, once on** (ADR 008's phase 4). When the game closes, its saves are backed up if they
  changed, with no one asking. Play looks first, saying Syncing meanwhile, and gives up only after 30
  seconds with nothing moving: it backs up what changed with the game closed, or puts back another PC's
  newer backup, and then starts the game. Two copies that differ stop Play and open the game's Saves on
  the choice, titled "Choose which saves to play with": **Keep and play** on each card, and **Decide
  later**, which plays what is here and writes nothing. A place that can't be reached, or a look that
  fails, starts the game anyway and says so in a notice whose action opens Saves. After a session, a
  Windows notification, headed by the game's title, says only what needs me: a choice waiting for the next
  Play, a backup that failed, a place that can't be reached.
- **Where they go, as a list** (ADR 008's phase 5): this computer only, a folder of mine, OneDrive and
  Google Drive, a row each, the one in use marked **In use**, as Windows' settings list accounts. Each row
  says what it is and what using it takes: Keep them on this computer only, Choose a folder, or **Sign in
  to OneDrive**, which opens Microsoft's page in my browser while the row says Save State is waiting, with
  Cancel. Signed in, the row names the account and where Save State keeps them (Apps › Shelf in OneDrive,
  Shelf saves in Google Drive), with **Use** and **Sign out**. A service that took the sign-in back says
  so, with Sign in again, and so does a button in the app's header until it is fixed. A build not
  registered with a service doesn't list it.
- **Settings' Saves page** says where backups go, this computer's choice: this computer alone, until I
  choose a folder (one OneDrive, Google Drive for desktop or Dropbox syncs, a network drive or a USB
  drive), the same on each PC. Choosing one copies this computer's backups there; going back leaves it
  as it is. A folder that can't be reached is said there and on each game, and new backups wait here.
  Under it, the limits, the same for every game and this computer's own: how many backups are kept per
  game (20, never fewer than 3) and the largest one (500 MB).
- **Words.** "Backup" and "history", in both languages, for what the app and its files call a snapshot, the
  Windows notifications the app writes itself included (from 0.18.0).
- **It isn't on the landing page yet,** as nothing of Save State for Windows is there; it goes with the app's part.

Based on: Steam's Cloud help (a switch per game in its properties, a Cloud status beside Play, and the
window that offers two copies with their dates), Xbox's save dialogs (one sentence, then two or three
actions), Heroic's save path folded into the game's settings, Ludusavi's window (each game's places with
their size, the backups by date), and NN/g on progressive disclosure. The accessibility-review skill's
WCAG checklist was run on the dialog's states by hand.

**Done when**

- A game's saves are found, or their folder added, then backed up and restored, on this computer.
- Played on one PC then opened on another, both pointed at the same folder, the second starts with the
  first's progress once restored; changes on both are a clear choice, and the copy not chosen is kept.
- A restore never runs while the game runs, and one cut short is undone at the next start.
- Once on, the words beside Play and the dialog's first sentence say whether a game's saves are safe, where
  and since when, and what needs doing, with no section to open; every action of before is in the dialog or
  one fold away.

## 8. Data model

[ADR 001](adr/001-game-entry-model.md) is the decision; [ADR 004](adr/004-one-library-per-account.md)
gives each account a library of its own. In short:

- A **library** is an account's: its entries, tags and smart shelves. The IGDB cache is shared
  by all of them.
- An **entry** is the game as I think of it: status, rating, notes, tags, dates.
- An entry links to one or more IGDB records. One is **primary** and supplies title, cover and
  metadata. Editions, ports and remasters I fold in are the others.
- A **copy** is one thing I own: a platform plus physical or digital.
- **Playtime** is stored per source, so a sync never overwrites what I typed. A game shows the
  larger of what I typed and what its sources report together.
- A **source item** is a game a store or console listed, and what was decided about it
  ([ADR 003](adr/003-platform-sync.md)): the IGDB record it matched, and the copy it feeds, or
  "not a game", "not mine", "removed".
- IGDB data for my games is **cached** in our own database. The library never waits on IGDB.

Two additions the brief did not ask for, both small:

| Addition | Why |
| --- | --- |
| **Featured** (yes or no, per game) | Decides which boxes stand face-out. A shelf with a few covers showing reads far better than a wall of spines. |
| **Notes public** (yes or no, per game) | The library is public and notes may not be meant to be |

An entry's status is one of eight since 25 Oct 2026, with Someday and Retired (3.12); a
wishlist entry keeps the **platforms wanted** (7.5); an entry can be **archived** (7.4); and
an entry can be **private** (11.1). A game's cached IGDB data says whether the ESRB rates it
Adults Only (3.13).

---

## 9. Themes

Light, dark, and "follow my system", which is the default. The switch is in the header. The
choice is remembered, and the right theme is applied before the first paint, with no flash.

A theme is a **lighting state**, not an inversion ([research, section 4](research.md#4-physical-inspiration)):

| | Light: room lights on | Dark: room lights off |
| --- | --- | --- |
| Light source | Daylight | The LED bar behind each ledge |
| Wall | Pale cool gray | Near-black |
| Ledge | Black, strong against the wall | Black, seen by its line of light |
| LED | A thin line and a faint tint | Carries the room: a glow up the wall, a halo round each box |
| Shadows | Soft, under ledges | Replaced by light spilling under ledges |
| Covers | Evenly lit | Lit from the front as in daylight, rimmed with LED light |
| Reflection | Faint | Stronger, on the floor and ledge top |

Covers are never tinted. The LED lights the wall and the edges of a box, never the cover's
face.

**Changing theme** is itself the lighting change: about a second in which the room lights
fade and the LEDs come up, or the reverse. Under reduced motion it is immediate.

### Colors

Apart from the theme, this device keeps a **colorway** (issue 206): the paint on the walls, the
shelves and the buttons, and the color of the LEDs at rest. Each works in both themes. Six are vivid:
Violet, Save State's own and the default; Ocean; Ember; Arcade; Crimson; Graphite. Five are pastel: Lilac,
Mint, Peach, Sky, Rose. And one's own. They are chosen in
Settings, Appearance, under Theme, and like the theme they are on the device, for anyone, and
applied before the first paint. Choosing one repaints the page as a change of light, about a
second, at once under reduced motion.

A colorway changes the colors, never the lighting. Lights on is still daylight with thin LEDs,
lights off is still the LEDs carrying the room, and the shelves stay black. A game in focus still
lights its shelf in its own color. It leaves alone what is not the room's: a game's own colors, the
green of "playing", scrims over art, the gold seal of a finished game, and the pictures the
server draws (the trophy card, the landing page's share pictures).

Every colorway is worked out from three colors by the same rules (`domain/colorway/derive.ts`):
its accent, a tint for the room, and its light. The walls keep Save State's own lightness and take the
room's hue; the accent keeps its hue, deeper with the lights on and paler with them off; every pair
of colors the interface uses is moved until it reaches its contrast, in both themes. So a preset
is three colors, and so is one's own.

**Pastel** colorways are worked out softer from their three colors: with the lights on, walls
clearly tinted in the room's color and a dusty accent, deep enough to read on them, as a pastel accent
on a pale wall can't; with the lights off, pale pastel accents and light on a muted wall. The shelves
stay near black, so a warm room never turns to wood (ADR 002). One's own can be pastel too, a switch
under its colors.

**Pure black** with the lights off is a switch under the theme, for OLED screens, and works with
every colorway: the walls turn fully black, and panels, shelves and lines keep 72% of what they were,
mixed with black, so depth still shows where shadows can't on black. Text stays off-white. Like the
theme, it is the device's, and applied before the first paint.

**Follow the game** is a switch under the colorways. With it on, the room takes the colors of the
game in focus, worked out from the three its cover gave (its accent, a room tinted by its most
common color, and the light its shelf already takes) by the same rules, so they stay readable:

- **A game's page** is in its game's colors as it opens, and gives the room back as it closes.
- **The library**, in every view (the shelf, the wall, the list, the banners), follows the game the
  pointer rests on (about a third of a second) or the keyboard reaches, and gives the room back a
  moment after leaving the games. Not for a touch screen, which has no hover, nor under reduced
  motion, where colors changing under the pointer are too much.
- **Everywhere else** keeps the colorway chosen: Settings, so what is picked is what is seen; the
  trophies, whose page has no room in its script's budget yet (a later step could follow the trophy
  in focus); the landing page.

The colors glide for half a second, every part of the page together: what animates its own colors (a
button on hover, the chosen view) waits meanwhile, so nothing snaps while the rest glides, and nothing
lags behind. A whole page gliding is heavy for a slow device: measured with the processor four times
slower, it dropped about a dozen frames each time. So the first glide is watched, and a device that
dropped frames changes at once from then on. Under reduced motion it changes at once too. Pure black
still makes the walls black, and a pastel colorway makes the games' colors pastel too.

**One's own** is the last card, "Your own". Chosen the first time, it starts from the colorway on
screen; under the cards it then opens its three colors, Accent, Room and Light, each the device's own
color picker with the color written beside it and what it is for. The page is the preview: each
color repaints it as it is picked. The words say that Save State keeps each color's hue and sets how light
or dark it is, which is why what is picked may come out deeper or paler, and "Start again from Ocean"
(the preset it started from) puts its three colors back. Choosing a preset keeps one's own for
coming back to. The device keeps it worked out, every color of both themes, so the theme script
paints a page in it before the first paint, and anything in storage that is not a whole set of
colors leaves the page in Save State's own.

**The picker** is a card per colorway: a corner of the room in it (its wall, a button, a line of
text, a lit shelf), drawn in the theme that is on, then its name and a few words ("Blue, with cyan
light"), as a radio group. Based on Slack and Linear, which keep light and dark apart from the
colors and offer presets beside one's own built from a few colors, and GitHub, which shows each
theme as a card with a picture of it.

**Done when**

- Every screen is designed in both themes, and screenshots of both are part of each step's
  review.
- Every text and control meets its contrast requirement in both themes, in every colorway.
- No flash of the wrong theme or the wrong colors on load, checked with the system set each way.

---

## 10. Languages

English and Brazilian Portuguese from the first build.

| Topic | Behavior |
| --- | --- |
| First visit | The browser's language decides. Portuguese gets pt-BR; everything else gets English. |
| Switcher | In the header. Changes language in place, keeping the page, filters and position. The choice is remembered. |
| Interface text | Every string comes from a translation file. None is written into a component. |
| Plurals | Per language: "1 game", "2 games"; "1 jogo", "2 jogos" |
| Numbers | `2,340.5 h` in English, `2.340,5 h` in Portuguese |
| Dates | `12 Oct 2026` and `12 de out. de 2026` |
| Alphabetical sort | Follows the language |
| IGDB data | Stays as IGDB provides it: titles, genres, summaries |
| Addresses | `/en/…` and `/pt-BR/…`. Filter keys stay English in both. |
| Screen readers | Labels exist in both languages. English passages inside a Portuguese page are marked as English. |

**Done when**

- A check fails the build if any string is missing from either file, or if interface text
  appears outside the translation files.
- Key screens have reference screenshots in both languages.
- Switching language on a filtered library keeps the same games on screen.

---

## 11. Access

| | Visitor | Another account | The shelf's own account |
| --- | --- | --- | --- |
| See a public shelf: library, trophy wall, smart shelves, game pages | Yes | Yes | Yes |
| See a private shelf | No: told it is private | No | Yes |
| See public notes | Yes | Yes | Yes |
| See private notes | No | No | Yes |
| Search IGDB | No | For its own shelf | Yes |
| Add, edit, remove games; save smart shelves | No | On its own shelf only | Yes |
| See a game marked private (11.1) | No | No | Yes |

- **Sign-up** is open to anyone: a name, a handle (the shelf's address, `/u/{handle}`), an
  email address and a password of 10 characters or more, and public or private, with Public
  picked. Three new accounts an hour from one address. No email is sent yet: no confirming,
  and no reset by email (21 Oct 2026, ADR 004). Signing up leads to the page that sets the
  new shelf up (4.6).
- **Sign-in** is an email address or handle, and the password. A wrong one is turned away with
  a plain message, and repeated tries are slowed down.
- **The account's settings** change the name and the handle (Profile; the old address then
  leads nowhere), the visibility (Privacy & content) and the password; sign out everywhere; and
  delete the account and everything on its shelf, after the password (Security, last, in a box of
  its own). The archived games are Organize's (7.4).
- **Every change** is checked on the server, against the session's own account. A write never
  names a library: it acts on one's own. Hiding a button is never the protection.
- **IGDB search is for accounts**, each limited per hour, so no one spends the whole site's
  request allowance.
- **A linked platform is one's own.** Its link, what it listed and the answers about it are
  read and changed only by its account, and a platform account is linked only through the
  platform's own sign-in.
- **Edit controls are absent** for anyone but the shelf's own account, not disabled.
- Search engines may index public shelves. A private shelf, or an address with no shelf, is
  marked not to be.

**Done when**

- Every write request without a valid session is refused, tested request by request.
- Another account's ids answer "not found", for every service, tested.
- A wrong password cannot sign in.
- The public pages contain no private note text, and a private shelf's pages and files none of
  its games, checked in the page source.

### 11.1 A game only I see

**Built 25 Oct 2026.** The owner asked on 25 Oct 2026 for "outra opção de esconder o game do
publico. Não so erotic mas qualquer jogo. Tipo a opção da steam que eu posso deixar o jogo como
privado. Ou seja, so eu vejo ele no meu shelf."

- **Private** (Privado), a switch per game in the editor, under Mine: off unless I turn it on,
  and saved at once, like everything there.
- **On my own shelf, signed in, it is there as ever** (unless I hide my private games from
  myself too, below), in every view, count and stat, with a
  small closed lock on the box's foot, the same mark on the wall and in the list, and "only you
  see it" in its name. In 3D the box's name says so; no lock is drawn on it. `is:private` finds
  them. Its own account's browser reads its own files for that: the public ones never carry it.
  Its address opens for its account, and the trophy wall counts it there.
- **To anyone else it does not exist:** a visitor, another account, a search engine, the public
  API, the MCP tools, `llms.txt` and the structured data. It is not on the shelf, the wall, the
  list or the trophy wall, and not in a count, a stat, a smart shelf or a filter's values (a
  developer only it has is not offered); its address answers "not found". The public shelf's
  pages and files never carry it, so it cannot be read from the page source.
- **On a private shelf** every game is already only mine. The switch is still there, and what
  it says is kept for when the shelf goes public.
- **A sync** never changes it, and the games it adds are not private.
- **Hidden from me too** (built 26 Dec 2026). The owner asked on 26 Dec 2026 for "uma nova
  configuração que esconde os jogos privados no save state tbm. Essa configuração pode ser feita a
  level de conta." **Hide private games on your own shelf** (Esconder jogos privados na sua própria
  estante) is a switch in Settings, Privacy & content, between who can see the shelf and adult
  games. It is off until I turn it on, saved at once, and the account's, not the device's: it holds
  wherever I sign in.
  - **While it is on, my private games are nowhere of mine:** not on the shelf in any view, the
    trophy wall, the duel, a filter's values, Organize and its count in the header, or in what my own
    assistant reads (MCP); no count or stat has them, `is:private` finds none, and nothing says how
    many there are. They are left out on the server, so no page or file holds one. Nothing is
    deleted: turned off, they are back. A sync goes on updating them, and Save State for Windows
    still knows the games it can start.
  - **Nothing says that anything is hidden** (changed 26 Dec 2026). The owner: "o objetivo é
    justamente esconder para caso alguem usando o pc da outra pessoa não ver essas coisas. Dessa
    forma vc ta literalmente dizendo oooooo tem coisa escondida." Only the setting itself explains
    it.
  - **A hidden game's own address** is "not found" to its account too, in the same words, title and
    API answer as an address with no game.
  - **Add a game finds a hidden one as any game I do not have** (changed 26 Dec 2026): in the search
    and in a pasted list it is not marked "In library" or "Archived", and it is never named as a
    game another one is related to. Added again, it takes the copies it lacked and stays hidden:
    the status, rating and tags in the form are left aside and what I had written stays, so whoever is
    at the screen can't change it unseen. The notice says only "Saved." and has Undo; so does a list
    with one in it, whose count would not add up. "Not this game" says "Saved." too when the game I
    pick is a hidden one.
  - **Hide now** (Esconder agora, built 26 Dec 2026). The owner: "o botão de panico esconde em todos os
    lugares. Inclsuive precisamos de um botão de panico no save state." An eye struck through, first
    on the right of the header on every page, there only while I am signed in and this device shows a
    private or an adult game of mine; with none, or with them hidden, there is no sign of it. One
    press, no question: this setting goes on for the account and adult games are hidden (3.13) here,
    on my other browsers within a minute of being looked at, and in Steam (4.8). It happens on the
    screen before the server answers. A private or adult game's page gives way to my shelf, and a
    notice that names a game goes. Offline it hides all the same and is told to the account later;
    only this setting says "Not saved to your account yet."
  - **Nothing shows again by itself.** Hidden everywhere, each is shown again where its switch is:
    private games here, for the account; adult games on each device.
  - **A linked account's counts and lists** in Settings leave them out: games on the shelf, waiting
    to be placed, no longer listed, and with achievements read.
  - **Making a game private while it is on** takes it away with a notice that says only "Saved."
    and has Undo. The switch reads as it does with the setting off.
  - **Based on** the switch for adult games (3.13), archiving (7.4), and
    [Nielsen Norman Group on toggle switches](https://www.nngroup.com/articles/toggle-switch-guidelines/):
    a switch takes effect at once, and its label says what is so when it is on.
- **The table above** has a row for it, "See a game marked private". The landing page's part 8,
  its question on who can see a shelf (15), and `/privacy` say that any one game can be kept to
  oneself.

**Done when**

- A private game's title, cover and data are in no public page, file, API or MCP answer,
  checked in the page source, and in no count or filter value a visitor sees.
- Its own account sees it everywhere, marked, in both themes and both languages.
- With private games hidden from oneself, no page, file, count or filter value of its own account
  has one, and no page drawn before shows one after.
- Switching it on or off is what a visitor sees the next time the shelf loads.
- After Hide now, nothing on any page, in any count or notice, after Back, a reload or in another
  tab, shows or hints at what was hidden, with no connection too.

---

## 12. Screen sizes and touch

| | Phone (under 640px) | Tablet (640 to 1023px) | Desktop (1024px and up) |
| --- | --- | --- | --- |
| Shelf default | 2D | 2D | 2D; 3D is experimental (3.6) |
| Shelf layout | One shelf per screen, swipe between | Shelves stacked, ledges wrap | 2D: stacked. 3D: bays along a wall. |
| Main controls | Bar at the bottom | Row under the header | Row under the header |
| Filters | Dialog, the whole screen | Dialog | Dialog; from 1536px, a column beside the library |
| Sort and group | Menus | Menus | Menus |
| Detail | Its page (7.2) | Its page | Its page |
| Add | Dialog, the whole screen | Dialog | Dialog |
| List columns | Four | Six | All |

**Touch, designed on purpose**

| Gesture | Does | Without the gesture |
| --- | --- | --- |
| Swipe sideways on the shelf | Next or previous shelf | Shelf tabs |
| Tap a spine | Open the game's page | |
| Press and slide along a ledge | Scrub through spines | Tap, or the List view |
| Pinch a screenshot | Zoom | Zoom buttons |

Every gesture has a plain tap equivalent. A dialog closes with its close button, Escape or a tap
outside it; the browser's Back leaves the page, as it does anywhere.

**Wide screens.** From 1536px the library's filters stand in a column of their own, 304px wide,
left of the shelves, and the library's page widens from 1440px to as much as 2560px, the header
and footer with it, so on a 1080p screen the shelves gain room: at 1920 they are 1496px wide, where
they were 1360. Only the library's pages widen; every other page keeps 1440px. The title and
totals head the shelves' side, so the column starts just under the header and is whole on the
first screen; it stays in view as the shelves scroll, its list scrolling inside it with a slim
scrollbar, and an edge with more of the list past it fades. The status row is not shown there:
the column's Status section, open from the start and counting, does its work. A Hide filters
button, first in the toolbar where the Filters button stands on a narrower window, gives the
column's room to the shelves, and the status row comes back in its place; the same button, now
Show filters and counting the conditions on as the Filters button does, brings it back, and so
does F, which then goes to the column. Up to 1600px the views are icons with their tips, as below
1280px, so the toolbar keeps one row with the button in it. The choice is kept on the device,
apart from the list beside a game's (Hide list), and is on the page before its first paint, so
the column never shows to be taken away. It changes at once, as the list does. Between 1536 and
about 1785px the column takes a little of the shelves' room. The
breakpoint is where the shelves keep about as much room beside the column as a 1200px laptop
gives them, so a 1080p screen at 125% scaling has it and a 1440px one does not. Browser zoom
moves it, as it moves every breakpoint here.

**Done when**

- Each screen is reviewed at 390, 820 and 1440 pixels wide, in both themes, and the library
  at 1920 as well, with its filters beside it.
- Nothing scrolls sideways unintentionally at any width from 320px up.
- Every gesture's alternative reaches the same result.

---

## 13. Accessibility

The target is WCAG 2.2 level AA in both themes.

| Area | Requirement |
| --- | --- |
| **Keyboard** | Everything in 3.11. Focus is always visible: a 2px ring in the accent color, with an offset. Focus is never trapped except inside an open dialog, and returns on close to where it was, or to the control that survives it (a menu's button, when the dialog came from its item). |
| **Shelf structure** | Each shelf is a labeled list under a heading. Each game is one item named with title, platforms, status and my rating. One Tab stop per shelf; arrows move within it. |
| **3D** | The canvas is hidden from assistive technology. The same labeled lists exist alongside it and drive it: moving focus moves the camera. A screen-reader user gets the same shelf, in the same order, in both views. |
| **Announcements** | Filter and sort changes announce the result: "42 games, sorted by my rating". Adding, removing and undo are announced. |
| **Targets** | At least 24 by 24 pixels, including spines |
| **Ghosts** | Where something is on its way, a quiet bar or block in its size and shape, pulsing in a wave down the page, and still under reduced motion. Never words saying it loads, and never a spinner ([section 3.10](#310-empty-loading-and-failure)). |
| **Tips** | A control that shows only an icon or a mark (S, M, L) has a tip: its words beside it, on hover and when the keyboard reaches it, saying what it does. Never the browser's own `title`. A touch opens none, Escape hides one, and focus a dialog or a menu puts on a button shows none. A control whose words are on screen has none, unless it says why it cannot be used (3D without WebGL 2). |
| **Dialogs** | What a menu's item, a button or a key opens is one dialog over the page ([ADR 009](adr/009-game-page-and-dialogs.md)), never a menu grown into a panel: centered, with the page's margin round it, as tall as its content up to the window's height and as wide as its task (a form, a list to read, a list's review); on a phone, the whole screen, risen from the bottom, so a keyboard and a long list have the room. Its title and close button are always there, at the top; the body scrolls between them and any row of buttons at its foot. One at a time: a question asked inside one (Restore) opens in place, under what it asks about, with Cancel first and Escape as its answer. While it is open the page behind is inert and Tab stays inside; Escape, the close button or a press outside closes it. |
| **Contrast** | Text 4.5:1, large text and control boundaries 3:1, in both themes. Text over art sits on a scrim. |
| **State** | Never by color alone ([3.2](#32-words-used-below)) |
| **Motion** | Everything has a calm version ([section 14](#14-motion)). Nothing flashes more than three times a second. |
| **Gestures** | Every swipe, drag and pinch has a single-tap alternative ([section 12](#12-screen-sizes-and-touch)) |
| **Language** | The page declares its language; English passages in a Portuguese page are marked |
| **Zoom** | Usable at 200% zoom and at 320px wide |

**Done when**

- Automated accessibility checks pass on every key screen, in both themes and both views.
- Every library scenario is completed in tests using the keyboard alone, in 2D and in 3D.
- The 2D and 3D views expose the same names in the same order to assistive technology.

---

## 14. Motion

Motion is quick and exact, like a console's home screen: things snap to attention and settle.
Nothing bounces.

| Name | Length | Used for |
| --- | --- | --- |
| Instant | 100ms | Press feedback |
| Quick | 180ms | Hover, focus, chips |
| Base | 280ms | Dialogs, panels, menus |
| Slow | 480ms | A box lifting, sliding, turning; the LED changing color |
| Cinematic | 800ms | Camera moves, the 2D and 3D switch, theme change |

Only position, scale, rotation and opacity are animated.

**Each animation and its calm version**

| Animation | Full | Under reduced motion |
| --- | --- | --- |
| Shelf loads | Boxes arrive in a stagger | Appear together |
| Hover or focus | Box comes toward you; the LED glides to its color | Outline; the LED changes color at once |
| Pull | Slide, turn, camera moves in; the bar with Open rises under it | The bar simply appears |
| Reorder | Lift, slide, settle | 150ms crossfade |
| 2D and 3D switch | Wall tilts and gains depth | 200ms crossfade |
| Theme change | Room lights and LEDs trade places over a second | Immediate |
| Camera travel | Eased glide | Jumps to the destination |
| Depth on scroll | Layers shift | None |
| Stat numbers | Count up | Final value shown |
| Dialogs | Rise a little and fade in; on a phone, rise from the bottom | Fade in |
| A game opened from the library | Its cover grows into the page's hero, the rest crossfades | The page simply changes |
| Images, as they arrive | Fade in, every one of them, over what stood in their place. One the browser already has is simply there | Simply there |

Reduced motion follows the system setting. Smooth scrolling is never applied to touch or under
reduced motion.

---

## 15. Landing page

A product page, for people who have not made a shelf yet (ADR 004): what Save State does, shown
working, part by part, with one call to action, **Create your shelf**. It is built from an
**example shelf**, labelled as one: 61 games from the sample library, real IGDB covers, with
what was done with each invented (`pnpm landing:demo`). No account's games are ever on it.

| Part | What happens |
| --- | --- |
| **1. Arrival** | "Every game you own, on one shelf.", a line on physical and digital, every console, the call to action and **Download for Windows** beside it, and four facts in a line (free, Steam and Nintendo, an app for Windows, two languages). Beside it (under it, on a phone) three bays of real covers in near darkness; their lights come on bay by bay, once, with the flutter of a tube catching. |
| **Everything in one place** | Eight tiles, each a feature in a line and a link to its part below: for a visitor who came for one thing, and one deciding whether to read on. |
| **2. Ask it anything** | The example shelf and the real filter language. As it comes into view, three filters switch on in turn, "Not started", "Under 10 hours", "On Switch", and the boxes rearrange for each: 61, 26, 6, 3. Then it is the visitor's: a filter on or off, or typed. |
| **3. One game, every copy** | One game owned three ways, each copy in its platform's case, then the one box the shelf stands, with its count of copies. |
| **4. Add in seconds** | A search typed letter by letter and the games it finds; a pasted list and the game each line matched. |
| **5. Bring your Steam library** | Games arriving from Steam one by one, each with its hours, then the count, and "Again tomorrow, by itself". |
| **6. Shelf, wall or list** | The same games three ways, turning by itself until the visitor picks one; covers travel between the shelf and the wall. |
| **Paint the room your way** | The example shelf in each colorway (9), lights off and on side by side, chosen by a row of chips. The chips are radio buttons and every room is drawn ahead; CSS shows the checked one, so it needs no script. |
| **Press Play on your shelf** | Save State for Windows (7.7, 7.12) as a picture of its window: a game ready to play with its hours and where its saves are, Ready to play, the shelf under it. Beside it what the app does, **Download for Windows** with its facts, and the release notes. Never its downloads (7.10). |
| **7. How far you got** | A glimpse of the trophy wall: its stats counting up (finished, this year, hours, the average rating), over the example shelf's latest year of trophies, each under its own light. |
| **A closer look** | The game page's real screenshot gallery, using a game from the example shelf: select a thumbnail, open full screen and zoom. It links nowhere: the example shelf is drawn on this page alone, with no shelf of its own in production to open the game on. Its words describe scores, trailers and the full description, and the FAQ explains the optional muted autoplay. |
| **8. Yours to show, or to keep** | Public or private, as sign-up offers them, and that notes stay private unless marked public. |
| **9. Your AI assistant** | A conversation: asked for something short, not started, on the Switch, it answers from the shelf (section 17). |
| **Ready in a minute** | The three steps from signing up to a shelf of one's own, as setting a shelf up (4.6) walks through them. |
| **10. The close** | An empty lit shelf, "Your shelf is waiting.", the call to action and the download again, and the questions people ask: free, where game data comes from, bringing in games one already owns, the app for a computer, Windows' warning about its installer, hours, changing the colors, videos, who can see a shelf, taking the games away. |

**Every section of this spec is mapped** to the parts above that show it, or says why none does, in
`src/features/landing/coverage.ts`; its test fails when a section is added, renamed or removed without
the map following (AGENTS.md, "Every feature is mapped to the landing page"). **Download buttons** lead to
`/api/desktop/windows`, which answers with the newest release's installer, so the page, built ahead, never
names an old version.

- **Signed in**, the call to action is **Go to your shelf**.
- **Motion** is the product's own: lights, boxes rearranging, numbers counting. Parts rise into
  place as they scroll into view, by CSS where the browser ties animations to scrolling, and
  by a small script elsewhere. Only opacity and position move.
- **Under reduced motion** nothing plays by itself. Each part is there as it ends.
- **Nothing moves the page.** A part that rearranges or turns keeps the same room throughout.
- The page is built ahead whole. Nothing on it asks the server anything, and no 3D code loads.
- **A link to it** shows its first screen in the dark, in the link's language: the eyebrow,
  the headline and the lit shelf (`pnpm landing:share`).
- **It follows the product.** Every later step that adds something a visitor would choose
  Save State for adds its part here, and a step that changes what a part shows changes the part.
  Step 9's trophy wall, for one, turned part 7 into a glimpse of the wall itself, and the
  Steam sync added part 5.

**Done when**

- The page scores 90 or more on Lighthouse for mobile.
- Its call to action leads to sign-up, and works before any script has run.
- Every part reads the same in both themes and both languages, at every width.

---

## 16. Speed targets

| Measure | Target |
| --- | --- |
| Lighthouse, mobile, landing and library | 90 or more |
| Largest contentful paint, mobile | Under 2.5s |
| Response to input | Under 200ms |
| Layout shift | Under 0.1 |
| Filter or sort change, 1,000 games | Under 50ms |
| Animation | 60 frames per second |
| 3D shelf, 500 games, mid-range laptop | 60 frames per second |
| 3D code on a page that has not opened 3D | None |
| Lists of 1,000 or more | Only visible rows are rendered |

Covers come from IGDB's image servers in the size each view needs, with a blurred color
placeholder first. Fonts are subset, preloaded, and never block text from showing.

---

## 17. For AI assistants

| Piece | What it gives |
| --- | --- |
| **A typed core** | The rules for library, games, filters and sorting live apart from the interface, so the app, the API and an assistant all get identical answers |
| **A documented API** | Read the library with any filter, sort and grouping; read one game; read the available filter values |
| **An MCP server** | The same as tools: search a public shelf by its handle, apply filters and sorting, read a game; signed in as an account, the same on its own shelf, and add a game, change a status |
| **The filter language** | One line of text an assistant can write and a person can read ([5.3](#53-the-filter-language)) |
| **`llms.txt`** | What the site is and where its data lives |
| **Structured data** | Each public page describes itself to search engines: the site, the collection, each game |

Reading a public shelf is open, as it is in the browser. Adding and changing need the same
sign-in as the interface, and act on that account's own shelf.

---

## 17a. The admin page

**Built 10 Nov 2026.** The owner, on 10 Nov 2026: "create [...] admin dashboard that will run admin commands [...]
Add a password to it only I will know [...] So I don't have to trigger a vercel flow and pick up only 2 minutes. Our
server will do it."

- `/admin`, in both languages, linked from nowhere and not indexed. It asks for a password once; right, it stays
  open on that browser for twelve hours, with **Lock** to close it sooner.
- **Jobs:** Steam pages of new games, every Steam page, Steam scores, IGDB records, the daily sync, and everything
  (IGDB, then scores, then every page). Each says what it does and what it would read now ("312 pages never read"),
  with **Run**. A job running can't be started twice.
- **Runs:** the latest twenty, newest first: how each went in words beside its mark (Running, Done, Failed, Stopped,
  Not answering), when it started, how long it took, its steps, and how many games it read and changed. A failure
  says why. **Stop** ends a running one after the step under way. The list reads itself again every five seconds
  while a run is going, and says aloud when one ends.
- A job runs **on the server**, a few minutes a step, each step asking for the next, until it's done: closing the
  page stops nothing. A run with no step for ten minutes is shown as not answering.

## 18. Out of scope

Not built now. The design leaves room for each.

| Later feature | What already makes room for it |
| --- | --- |
| Export and import, backups | Stable ids; every table holds plain data; filters are text |
| Importing from the reference app | Entries link to IGDB ids, which the reference app also stores |
| PlayStation, Xbox and Nintendo sync | Steam is built ([section 4.4](#44-from-a-store-or-console)). The others plug into the same matcher and memory; how each is read: [ADR 003](adr/003-platform-sync.md) |
| Offline use | The library is one loaded data set filtered on the device; the desktop app ([section 7.7](#77-playing-a-game)) shows the hosted Save State and needs the internet, and its guide lists playing offline as a later step |
| Games not on IGDB | A game record does not require an IGDB id |
| Extracting what is downloaded | Downloads are built ([section 7.10](#710-download-sources)); the phases are in [ADR 007](adr/007-download-sources.md) |
| Saves through OneDrive and Google Drive | Built ([section 7.12](#712-saves), [ADR 008](adr/008-save-sync.md)'s phase 5); offered once Save State is registered with each, which only the owner can do. S3-compatible storage comes after |
| Editions and regions | A copy can already name its exact version; region is one more attribute |
| Merging two entries | A row move in the model, as separating a version is ([section 7.6](#76-separating-a-version)) |
| DLC, replays, subscriptions | Noted in ADR 001 |

---

## 19. Decisions I made for you

Each is a default you can overturn. None blocks Phase 3.

| # | Decision | Alternative |
| --- | --- | --- |
| 1 | ~~Visual direction is Vitrine~~ Overturned: the direction is Backlit, with covers facing out ([ADR 002](adr/002-visual-direction.md)) | |
| 2 | Ports and editions join the existing entry silently; remasters and expanded editions ask, defaulting to "same game"; remakes ask, defaulting to "separate" | Different defaults per kind |
| 3 | Notes are private unless marked public per game | Public by default |
| 4 | A "featured" flag keeps chosen games cover-out in the compact option, where the rest stand spine-out | No featured games, or automatic (top rated) |
| 5 | Two extra sorts: time to beat, and color | Only the nine in the brief |
| 6 | On a phone, a tap raises a preview sheet first; a second step opens full detail | Tap opens full detail directly |
| 7 | A compilation box is one entry | Split into its games |
| 8 | Addresses carry the language (`/en`, `/pt-BR`) | No prefix for English |
| 9 | Search engines may index the public pages | Ask them not to |
| 10 | My rating is out of ten, in half steps | Five stars, or out of 100 |
| 11 | DLC is not tracked | Track it under its game |
| 12 | In 3D the wall runs sideways and the camera walks along it; in 2D on desktop the page scrolls down | The same direction in both |
| 13 | Franchise and series are separate filters, as in IGDB | Merge them |
| 14 | The library opens grouped by platform, sorted by title | Ungrouped, newest first |

Made on 25 Oct 2026 for the five sections not built yet (3.12, 3.13, 7.4, 7.5, 11.1):

| # | Decision | Alternative |
| --- | --- | --- |
| 15 | Someday and Retired are in the status row only while a game has one | Always there |
| 16 | A retired game is out of the share of finished games altogether | Counted as finished, or as dropped |
| 17 | Archiving asks nothing and offers Undo; removing still asks | Both ask |
| 18 | An archived game's address is not found, to me too: I bring it back to look at it | Its own account sees its page, marked archived |
| 19 | Adult is IGDB's Erotic theme or the ESRB's Adults Only | Also IGDB's keywords for sexual content, or a mark of my own per game |
| 20 | Hiding adult games is per device, and off until turned on, for visitors too | Per account, or on by default for visitors |
| 21 | Nothing counts the hidden adult games, and from 28 Oct 2026 nothing on a shelf is a sign of them: the switch is in Settings, on Privacy & content | Say how many are hidden |
| 22 | IGDB's results when adding a game are not hidden: they are not the shelf's games, and it is me typing | Hidden too, which needs every result's themes and age ratings |
| 23 | A wished game stays on the Not owned shelf, in the case of the platform I want it on | It stands, outlined, on that platform's shelf |
| 24 | A wish names platforms, not physical or digital | The format too |

Made on 25 Oct 2026 for separating a version (7.6):

| # | Decision | Alternative |
| --- | --- | --- |
| 25 | A separated game starts Unsorted, with nothing of mine on it but its copies | It takes the status of the game it left |
| 26 | Separating asks first | Undo, which needs joining two games, not built |
| 27 | A sync still folds an expanded game into the game it expands | Expanded games stand apart unless I join them |
| 28 | Only the version I pick moves, not versions of it | Its editions and ports go with it |

Made on 25 Oct 2026 for a game's videos (7.1):

| # | Decision | Alternative |
| --- | --- | --- |
| 29 | A video's tile shows one of the game's own screenshots, so a page reaches YouTube only when a video is pressed | YouTube's own thumbnail, fetched from YouTube on every visit |
| 30 | A video plays over the page, in YouTube's privacy-enhanced player | A link out to YouTube |
| 31 | At most six videos a game, in IGDB's order | All of them |

Made on 25 Oct 2026 for playing a game (7.7), with the owner's choice of Tauri:

| # | Decision | Alternative |
| --- | --- | --- |
| 32 | The app opens the hosted Save State, so it shows exactly what the site does | A copy of the site inside the app, with a server of its own |
| 33 | A game's file is kept on the computer that chose it, never on the server | Kept with the account, for every computer |
| 34 | In a browser, Play on Steam only for a game the Steam sync brought in | Also for a game IGDB lists on Steam, which may be owned elsewhere |
| 35 | A chosen file wins over Steam | Steam first, for a game owned there |
| 36 | The app counts hours only for games it starts from a file | Every game it starts, Steam's too, which would count them twice |
| 37 | Windows only, at first | Mac and Linux too, untested |
| 38 | The installer is not signed, and Windows warns once | A signing service, open to individuals in the USA and Canada only |
| 39 | Save State's header is the app's title bar | Windows' bar above the header, and the name twice |
| 40 | Ready to play is this computer's choice, kept on it | A filter in the address, which means nothing on another computer |
| 41 | Installers and updates are releases of this repository, made public by the owner | A public repository of installers only, the code staying private |
| 42 | The app looks for an update and downloads it, and installs it only from the button in its header, or from Settings or the tray (the owner, 25 Dec 2026, in place of installing one at every start) | Installing it as the app starts, or as it closes |
