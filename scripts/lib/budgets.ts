/**
 * Performance budgets. Sizes are kilobytes as sent over the network (compressed).
 *
 * The JavaScript numbers are a ratchet, not a target picked in advance: each
 * is what the page measured when it was last changed on purpose, plus a
 * little room. A page that grows past its number fails the build, and raising
 * a number is a change someone has to make and explain here.
 *
 * For scale, measured at build step 1: React and Next.js themselves are about
 * 125 KB of every page, and the Radix menu and button-group primitives the
 * header uses are about 45 KB.
 */
export const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3300'

export const javascriptBudgets: { path: string; name: string; kilobytes: number }[] = [
  // Step 3: measured 198.0 KB. Shell, plus the foundations demos. (Messages
  // compiled at build time took 9 KB of message parser off every page.)
  // Accounts (ADR 004): measured 206.2 KB, from 203.2. The header on every
  // page now follows the shelf in the address (its links and search read the
  // handle in the browser) and ends in a visitor's ways in, or the account's
  // menu: 3 KB on every page below too.
  // Step 8: measured 209.1 KB, from 206.2. The landing page replaces the
  // foundations. Its own script is the parts that play: the filters switching
  // on (the filter language and the example shelf are fetched only when one
  // is typed), the views turning, the figures counting, and the marker for
  // browsers that cannot tie an animation to scrolling.
  // Placing in the header (27 Oct 2026): measured 212.2 KB, from 210.6. On every page the
  // line across the top while a link's page is on its way, and, on one's own shelf, the link to
  // placing the games that wait, with their count: the owner asked for both.
  // Tips (29 Oct 2026): measured 215.1 KB, from 211.1. Radix's tooltip, restyled (`Tip`), on
  // the header's buttons on every page and on the page's own icon buttons: the owner asked for
  // the component library's tips in place of the browser's. About 3.3 KB of it is Radix's own
  // tooltip, which no smaller way of loading it saves without losing focus on the button.
  // A game opened from the shelf (ADR 009, 9 Nov 2026): measured 216.03 KB, from 215.99. The
  // line across the top, on every page, follows a game chosen on the shelf as it follows a
  // link (`navigationStarted`): the budget had no room left for its listener.
  // Game media (11 Nov 2026): 221.2 KB, from 216.0. The landing page now demonstrates the real
  // screenshot gallery. Its full-screen viewer and video player stay lazy; posters use plain
  // first-party image URLs rather than shipping Next's interactive Image component. The game's
  // own page fell to 231.7 KB (within its unchanged 234 KB budget).
  // Hide now (26 Dec 2026): measured 222.3 KB, from 221.8 (main the same day), on the owner's Windows
  // computer; CI's runner has read up to 0.2 more. The owner asked for it on every page. The button is
  // fetched only for someone signed in; what every page carries is the way to it, reading an account
  // as hiding while the server has not heard (`account.ts`), and the theme in the phone's menu, which
  // makes the button's room.
  { path: '/en', name: 'Home', kilobytes: 222.8 },
  // Step 3: measured 228.9 KB. The shell (191 KB), plus 38 KB for the library
  // itself: the shelf, the wall and the list, the sheet a game opens in, the
  // address state, and the decoder for the blurred cover previews.
  // Step 4: measured 233.3 KB, 4.4 KB more: the 2D and 3D buttons, the stage
  // that switches between them, and the loader that fetches the 3D shelf. The
  // 3D shelf itself is not in this number; it has its own budget below.
  // Step 5: measured 256.2 KB, 23 KB more: the filter language (parser, writer,
  // the index of bitmaps, counts), the search field, the status row, the chips,
  // the sort, the filter panel and the smart shelves. Fetching the panel, the
  // shortcuts list and the save sheet only when first opened saved 2.7 KB, not
  // worth a wait on a phone's first open; the rest is needed on arrival.
  // Step 6: measured 260.1 KB. The game's page over the shelf is about 9 KB,
  // fetched when a game is first reached for, not with the page; what stays
  // is the cover's flight into it and the game's place in history.
  // After step 7: measured 264.1 KB, from 261.3. The owner's select and
  // calendar use the code that places Radix's menus beside their buttons, so
  // the bundler moved it out of the menus' file into one of its own: one more
  // file on every page, 1.8 KB, none of it the owner's code. The rest is the
  // shared text field and switch. The owner chose this over writing that
  // placing code a second time (21 Oct 2026).
  // Accounts (ADR 004): measured 269.9 KB, from 264.1, on the sample's shelf.
  // The header's 3 KB (above), and which shelf the page is (its context and
  // the addresses built from it). A private shelf's own code is fetched only
  // when one is drawn (`private-later.tsx`): imported directly it was 2 KB
  // more here, and 11.5 on a game's page.
  // Step 9: measured 272.7 KB, from 270.9. The phone's gestures (dragging a
  // game's sheet between its heights, scrubbing a compact ledge) and folding a
  // shelf away, with the store that remembers it.
  // Filters beside the library (issue #62, 27 Oct 2026): measured 277.7 KB, from 276.9. The
  // panel drawn as a column as well as a sheet, the query that says which, the column's skip
  // button and the F key's way into it. Its sections are drawn only on a window wide enough,
  // so a phone hydrates ghosts, not 26 hidden filters; no room was left to make elsewhere.
  // Placing in the header (27 Oct 2026): measured 279.3 KB, from 277.8. On every page the
  // line across the top while a link's page is on its way, and, on one's own shelf, the link to
  // placing the games that wait, with their count: the owner asked for both.
  // Tips (29 Oct 2026): measured 284.2 KB, from 280.0. Radix's tooltip, restyled (`Tip`), on
  // the header's buttons on every page and on the page's own icon buttons: the owner asked for
  // the component library's tips in place of the browser's. About 3.3 KB of it is Radix's own
  // tooltip, which no smaller way of loading it saves without losing focus on the button.
  // Counted hours (31 Oct 2026): measured 285.0 KB, just past 285. Nothing of counting is on this
  // page: its modules load inside the app alone. What grew is the list of what can be fetched.
  // Stores (1 Nov 2026): measured 285.5 KB, just past it. The card on a game's panel and the
  // `store:` filter. Choosing links, and the forms' field, were moved off this page first.
  // Play time to the minute (issue 148, 7 Nov 2026): measured 287.5 KB, from 285.9. One formatter
  // for a game's own hours, drawn by the list's column and the game's panel. Its code is a few
  // hundred bytes; the rest is Turbopack splitting the panel's chunk in two around the module the
  // list and the panel now share. Moving it into a module both already import was looked at: the
  // trophy page imports that one too, with 0.2 KB to spare.
  // The library as I left it (issue 149, 7 Nov 2026): measured 289.3 KB, from 287.5 (main measured
  // the same day). Reading and writing the remembered arrangement, the hook that puts it into the
  // address, and the library view's handlers that remember each choice, which the React Compiler
  // memoizes: 3.9 KB more in the view's chunk before compression. The first screen arrives already
  // arranged, so nothing is redrawn for it.
  // A box never waits (10 Nov 2026): measured 289.7 KB, from 287.7 (main measured the same day).
  // The page draws a game the router is still fetching in the shelf's place, where the window
  // stands, and gives the shelf back when a link is followed (`Arriving`, in `hand-off.tsx`): 1.2 KB
  // more of that module before compression, about 0.5 KB after. The rest is Turbopack splitting the
  // chunk it shares with the library's view in two as it grew: the same modules as before, in one
  // more file, with less for compression to share. The two pages' wraps were taken out to check:
  // the chunks came out the same, so it is the module's size that splits it.
  // Banners (11 Nov 2026): measured 291.1 KB, from 290.0 (main measured the same day). The view's
  // button and icon in the toolbar, its ghosts drawn while its code arrives, and the banner read
  // from the library file. The view itself is fetched only when it is drawn (`banner-later.tsx`):
  // imported directly, it was 293.0.
  // A game drawn twice, seen once (11 Nov 2026): measured 291.5 KB, from 291.3 (main the same
  // day). A cover drawn again keeps a file of it already on the page underneath (`Cover`), and the
  // library file's address carries its revision. The owner saw a game's page blink as it changed.
  // Step 10's review of the library (15 Nov 2026): measured 296.6 KB, from 291.1 (main the same
  // day), for its 46 findings' fixes, a third of them WCAG's. A phone's one row of controls and
  // its view menu, one Tab stop a shelf in the wall, the banners and the list (useRovingShelf),
  // the shelf tabs' keys, the key to the marks' button (its list is fetched only when opened),
  // the keyboard button, the filters' checkboxes, IGDB's vocabularies in the page's language
  // (domain/query/vocab.ts) and four icons. Fetching the phone's menu on opening was weighed and
  // left: about half a kilobyte, for a menu a phone opens first.
  // Its third and fourth reviews (19 Nov 2026): measured 297.7 KB, from 296.6, for a Blocker
  // and two Highs of WCAG's and twelve smaller findings: a grid with no row drawn scrolling to its
  // game (revealRow, useRovingShelf), a folded shelf shown on a phone, the list's platforms a line
  // each, the phone's menu starting at the grouping on G, the strip following the tab chosen, and
  // Unsorted's tag on the shelf (lucide's inbox). Home, Trophies and the game page stay as they
  // were: dropping the dialog Close's tip, as finding 58 first proposed, put 1.1 KB on every page,
  // as the shared files split anew, so the tip stays and shows to a pointer only.
  // Hide filters (22 Nov 2026): measured 298.8 KB, from 297.7 (main the same day, both on CI's
  // runner). The button that hides the filters' column beside the library and brings it back
  // (`FiltersToggle`, on the shared `PanelToggle`, with lucide's PanelLeft new to this page), the
  // device's choice it reads and writes, and F showing a hidden column before focusing it. The
  // owner asked for it. It stands in the toolbar on the first screen, so none of it can be fetched
  // later; the game page, which shares `PanelToggle`, went from 232.6 to 232.8, within its budget.
  // Clean wall covers (22 Nov 2026): measured 299.2 KB, from 298.8 (main after the merge, on CI's
  // runner). The wall draws each cover whole in a 7:10 frame (`WALL_FRAME`, `cover-fit.ts`), keeps
  // a status chip on every cover, and shows the other marks and the platforms on hover or focus.
  // The owner asked for it. It merged after Hide filters without measuring against it, so main's
  // gate failed from that merge until this raise; Home, Trophies and the game page did not move.
  { path: '/en/u/sample', name: 'Library', kilobytes: 300 },
  // Step 3: measured 191.3 KB. Shell only.
  // Accounts: measured 201.4 KB, from 196.5. The header's 3 KB, and the shelf
  // pages' error boundary, which now covers this page too (1.9 KB).
  // Step 9: measured 207.2 KB, from 201.4. The wall itself (spec 3.9) is drawn
  // on the server; its script is the covers (the shared `Cover`, with the
  // decoder for the blurred previews of the covers below the first screen),
  // the figures settling into place, which shelf the page is, and the loader
  // that fetches a private shelf's wall only when one is drawn.
  // Placing in the header (27 Oct 2026): measured 209.9 KB, from 208.3. On every page the
  // line across the top while a link's page is on its way, and, on one's own shelf, the link to
  // placing the games that wait, with their count: the owner asked for both.
  // Tips (29 Oct 2026): measured 213.5 KB, from 209.5. Radix's tooltip, restyled (`Tip`), on
  // the header's buttons on every page and on the page's own icon buttons: the owner asked for
  // the component library's tips in place of the browser's. About 3.3 KB of it is Radix's own
  // tooltip, which no smaller way of loading it saves without losing focus on the button.
  // Games from Steam (1 Nov 2026): measured 214.0 KB, a few bytes over. On every page the two
  // ways to add one, handed to the header, and `imageUrl` reading a Steam image's path (ADR 006).
  // A game drawn twice, seen once (11 Nov 2026): measured 214.7 KB, from 214.4 (main the same
  // day). The shared `Cover` keeps a file of a cover already on the page under one drawn again.
  // CI is the gate (22 Nov 2026): measured 215.1 KB on GitHub's Linux runner (Node 24), where the
  // owner's Windows computer (Node 26) had read 214.9 for the same main. No code changed; the
  // number now follows CI's measure, which is the one that counts.
  // Hide now (26 Dec 2026): measured 215.7 KB, from 215.3, for what the home page's note says.
  { path: '/en/u/sample/trophies', name: 'Trophies', kilobytes: 216.1 },
  // Step 6: measured 201.6 KB. The shell, plus the game's page: the cover, the
  // screenshots and their viewer, and the way back to the library.
  // Accounts: measured 215.3 KB, from 206.3. The header's 3 KB, the shelf
  // pages' error boundary (1.9 KB), which shelf the page is, and the loader
  // that fetches a private shelf's game only when one is drawn.
  // Videos (25 Oct 2026): measured 217.9 KB, from 216.8. The strip's arrows and
  // the ends it fades, the video tiles, and the loader of the player; the
  // player itself is fetched only when a video is pressed. The play sign is
  // drawn in CSS, not an icon. The owner asked for the videos and for the
  // strip without its scrollbar.
  // Placing in the header (27 Oct 2026): measured 219.9 KB, from 218.3. On every page the
  // line across the top while a link's page is on its way, and, on one's own shelf, the link to
  // placing the games that wait, with their count: the owner asked for both.
  // Tips (29 Oct 2026): measured 223.3 KB, from 219.1. Radix's tooltip, restyled (`Tip`), on
  // the header's buttons on every page and on the page's own icon buttons: the owner asked for
  // the component library's tips in place of the browser's. About 3.3 KB of it is Radix's own
  // tooltip, which no smaller way of loading it saves without losing focus on the button.
  // Games from Steam (1 Nov 2026): measured 224.1 KB, from 223.9. The eye and the keeping of
  // screenshots for adults out of the viewer, which the page draws from the server (ADR 006).
  // Play time to the minute (issue 148, 7 Nov 2026): measured 225.1 KB, from 224.5. The same
  // formatter, for a visitor's "Played", and the same split of the panel's chunk.
  // ADR 009 phase 2: measured 230.0 KB. The persistent list's loader, shelf handover and
  // Previous/Next controls add 4.5 KB; the full list stays lazy and is absent on direct phone visits.
  // A row never waits (10 Nov 2026): measured 230.7 KB, from 230.3. The layout draws a game the
  // router has to fetch (`Arriving`, in `hand-off.tsx`) and the list marks it while it does.
  // A box never waits (10 Nov 2026): measured 231.3 KB, from 230.8 (main the same day). The same
  // module, grown by 1.2 KB before compression: a drawing that stands where the window is and
  // ends when a link is followed, which the list's drawing uses too, and the shelf's own.
  // A game drawn twice, seen once (11 Nov 2026): measured 232.1 KB, from 231.5 (main the same
  // day). A score's bar is drawn on the device (`score-meter.tsx`) and fills once for the game
  // shown, where it filled again as the server's page took the library's place; the cover keeps
  // a file of it already on the page underneath. The owner saw the IGDB score blink as a game
  // changed.
  // A game's whole store description (11 Nov 2026): measured 233.6 KB, from 232.1 (main the same
  // day). About draws the description's blocks and folds them (`description.tsx`), and its clips
  // play near the window and pause when pressed, with an adult game's pictures blurred until asked
  // for (`description-media.tsx`). The reader of the store's BBCode stays on the server
  // (`read-description.ts`), and the clips ask the motion query themselves rather than bring every
  // preference: 0.3 KB less than the first measure. ADR 010, decision 11.
  { path: '/en/u/sample/game/bloodborne', name: 'Game', kilobytes: 234.0 },
]

/**
 * The 3D shelf's own bundle: what a desktop downloads when 3D opens, on top
 * of the library page. A target set in advance (architecture, section 14),
 * not a ratchet: three.js alone is about 130 KB of it.
 */
export const threeDBudget = { path: '/en/u/sample', kilobytes: 300 }

/**
 * Lighthouse, mobile profile, with its throttling really applied (a slow 4G
 * connection and a slowed processor), so the paint times are measured. Its
 * default mode estimates them from an unthrottled run instead, and against a
 * local server that estimate assumes the page's text waits for all of its
 * JavaScript, which it does not.
 */
export const lighthouseBudgets = {
  paths: ['/en', '/en/u/sample', '/en/u/sample?view=wall', '/en/u/sample/game/bloodborne'],
  performance: 90,
  accessibility: 100,
  largestContentfulPaintMs: 2500,
  cumulativeLayoutShift: 0.1,
}

/**
 * How many times to slow this machine's processor so that it stands in for
 * the mid-range phone Lighthouse scores against.
 *
 * Lighthouse's default, four times, assumes a fast desktop. It measures the
 * machine on every run (the "benchmark index") and says to slow a weaker
 * machine less: docs/throttling.md in its repository, "Calibrating
 * multipliers". The same four times on a CI runner, which is about a third as
 * fast as a desktop, emulates a much slower phone than the one the targets
 * are written for: this library scored 96 on a desktop and 72 on CI from the
 * same build.
 *
 * The steps are those of the Lighthouse team's own calculator
 * (lighthouse-cpu-throttling-calculator.vercel.app), read from its source in
 * October 2026. A machine below 150 cannot stand in for that phone at all.
 *
 * The benchmark times one core doing one thing. That describes a desktop
 * with cores to spare. It overstates a CI runner, whose two cores are shared
 * by the server, the browser and Lighthouse itself: by its benchmark (2480)
 * a runner should be slowed 8 times, and the home page then blocks for
 * 468 ms, against 177 ms on a desktop slowed by its own benchmark. At
 * Lighthouse's stock 4 times the runner gives 180 ms. So CI sets
 * LIGHTHOUSE_SLOWDOWN=4, and the home page's blocked time, about 180 ms,
 * is the check that the two still agree.
 *
 * Since CI became the gate (22 Nov 2026), its runners have come in more than
 * one speed. The same build at the same 4 times: a runner of benchmark 2512
 * blocked the home page for 242 ms and scored the library 88; one of 3511
 * blocked it for 178 ms and scored the library 97. So CI also names the
 * benchmark its 4 times is for, LIGHTHOUSE_SLOWDOWN_AT=3500, the runner whose
 * home page blocks for about the 180 ms above, and a slower runner is slowed
 * less, in proportion (a runner of 2512 by 2.9 times).
 */
export const cpuSlowdownFor = (benchmarkIndex: number): number | undefined => {
  if (!Number.isFinite(benchmarkIndex) || benchmarkIndex < 150) return undefined
  if (benchmarkIndex >= 1300) return 3 + (benchmarkIndex - 1300) / 233
  if (benchmarkIndex >= 800) return 2 + (benchmarkIndex - 800) / 500
  return 1 + (benchmarkIndex - 150) / 650
}

/** Text that only appears in three.js. It must not be in any page's first load. */
export const THREE_MARKERS = ['THREE.WebGLRenderer', 'WebGLRenderer: ']
