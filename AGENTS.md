# Working on Save State

Save State is a game library: add games from IGDB, then browse them on a lit shelf with strong
filters and sorting. Anyone can sign up for a shelf of their own, at `/u/{handle}`, public or
private ([ADR 004](docs/adr/004-one-library-per-account.md)). This file is for anyone, human or
AI, about to change the code.

**One set of rules for every agent** (the owner's rule, 12 Nov 2026). Claude Code, Codex and any other
agent work here under this file and the documents it links, and nothing else. A tool's own file
(`CLAUDE.md`, `.claude/`, a Codex or editor config) only points here or wraps a procedure written in
`docs/`; a rule, a checklist or a procedure is never written only there, and none here names one tool as
the only way to follow it. Where a tool has a helper for a step (a design skill, a subagent, a browser
panel), say so as one way, beside the plain steps any agent can do by hand.

**Picking up from another computer?** Read [the handoff note](docs/handoff.md) first: where
the build stands, what is still unchecked, and the owner's rules that are not written
anywhere else.

Read first, in this order: [the spec](docs/spec.md) (what it does),
[the architecture](docs/architecture.md) (how it is built), and the decision records in
[`docs/adr/`](docs/adr/). The build runs in ten steps; the README says which one is current.

## Rules that are not negotiable

1. **`~/platform` is read-only.** It is the owner's older app, kept as a reference. Never
   change it, install into it, or run a migration against it.
2. **No secret leaves `.env.local`.** Never print one, commit one, or paste one into a
   message. `.env.example` holds names only. Production values are pasted into Vercel by the
   owner.
3. **Never generate game cover art.** Covers and screenshots come from Steam's store for a game
   with a page there ([ADR 010](docs/adr/010-steam-first-on-a-game-page.md)), and from IGDB for the
   rest ([ADR 006](docs/adr/006-games-from-steam.md) for a game IGDB does not have). A placeholder
   is a blur of color, never a drawing of a cover. Prompts for every generated image go in
   [`design/assets/PROMPTS.md`](design/assets/PROMPTS.md).
4. **It must read as games, not books.** Covers face out. No serif type. See
   [ADR 002](docs/adr/002-visual-direction.md) for what went wrong the first time.
5. **Tests never talk to the real IGDB, Steam, Nintendo or Real-Debrid, or to a real download
   source.** They use fixtures.
6. **No bot commits.** Vercel's free plan only deploys commits authored by the owner's
   account.

## Commands

| Command                                 | Does                                                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`                              | The app at http://localhost:3300                                                                                                           |
| `pnpm build` then `pnpm start`          | A production build, same port                                                                                                              |
| `pnpm check`                            | Format, lint, types, translations, unit and component tests                                                                                |
| `pnpm verify`                           | Every check on this machine: build, browsers, Linux pass in Docker, Lighthouse. Optional: CI is the gate                                   |
| `pnpm test`                             | Unit and component tests (Vitest)                                                                                                          |
| `pnpm e2e`                              | Browser tests (Playwright) against a production build. Add `--project=chromium-desktop` to run one of the nine.                            |
| `pnpm serve:test`                       | The build as the browser tests use it: test doubles on, serving a migrated copy of the database (`.data/e2e.db`)                           |
| `pnpm perf:js`                          | Each page's first-load JavaScript against its budget. Needs a running server.                                                              |
| `pnpm perf:lighthouse`                  | Lighthouse, mobile profile. Needs a running server.                                                                                        |
| `pnpm perf:3d`                          | The 3D shelf's frame time, draw calls and textures on this machine's graphics card. Needs a running server.                                |
| `pnpm ui:capture <screen…>`             | A screen's pictures and facts for the UI/UX review ([how](docs/ui-review.md)). Needs `pnpm serve:test`; `--list` names them                |
| `pnpm storybook`                        | The component workshop at http://localhost:6300                                                                                            |
| `pnpm i18n:check`                       | Fails if the two languages disagree                                                                                                        |
| `pnpm tokens:colorways`                 | After changing a colorway's seeds or the rules in `src/domain/colorway/`: writes `src/ui/tokens/colorways.css`                             |
| `pnpm seed [set]`                       | Migrates `.data/shelf.db` and fills the sample shelf, `/u/sample`: `default` (230 games), `empty` or `stress` (1,280)                      |
| `pnpm account:password <handle>`        | A new random password for that account, printed once, every session ended. No email resets yet                                             |
| `pnpm account:moderator <handle> [off]` | Lets that account add a game IGDB does not have, from its Steam link, to the catalog every shelf shares (ADR 006). Nothing on the site can |
| `pnpm db:generate`                      | After changing `src/server/db/schema.ts`: writes the difference as a SQL migration into `drizzle/`                                         |
| `pnpm db:migrate`                       | Applies migrations without touching the data                                                                                               |
| `pnpm fixtures:fetch`                   | Re-fetches `fixtures/` from the real IGDB. The only command that reaches IGDB; run by hand, review the diff                                |
| `pnpm desktop:dev`                      | Save State for Windows against the local server ([the desktop guide](docs/desktop.md)). Needs Rust                                         |
| `pnpm desktop:build`                    | The desktop app's installer, which opens production                                                                                        |
| `pnpm desktop:test`                     | The desktop app's Rust tests                                                                                                               |
| `pnpm desktop:release`                  | Publishes the desktop app's version in `tauri.conf.json` as a release, signed; from a clean `main` only                                    |
| `pnpm desktop:check`                    | The desktop app against `pnpm serve:test`, its pages read beside a plain Chromium's. Needs a running server                                |

Node 24 and pnpm 10 are pinned (`.nvmrc`, `packageManager`). **CI on GitHub is the gate**
(the owner's rule, 22 Nov 2026), so nothing depends on the owner's computer: every pull
request into `main` runs `.github/workflows/ci.yml`, and `main` is protected, so a pull
request merges only once its **Gate** check passes, and nothing reaches `main` any other
way, the owner's account included. CI runs format, lint, types, translations, unit and
component tests, the build, the JavaScript budgets, Lighthouse and the Storybook build, and
the desktop app's Rust tests when `desktop/` changed, and the Steam plugin's own checks when
`steam-plugin/` did; a change to docs alone skips the build
([what runs, and why](docs/testing.md#continuous-integration)). The repository is public,
so its minutes are free. A build step is done when its pull request merges through the gate.
While working, run what helps: the tests for what you are changing, a type check, `pnpm check`.
**The browser tests (Playwright) are off while Save State is an MVP** (the owner's rules, 22 Nov
2026): not in CI, too slow for every pull request, and not by hand either, on this machine or
on GitHub. Don't run them (`pnpm e2e`, `pnpm verify` without `--skip-browser`, the smoke tests
in `pnpm verify --quick`, the `browsers=true` run), don't wait for them, and don't update their
reference screenshots, until the owner turns them back on; the pull request says they were
skipped. Looking at a page with a headless Chromium script (below) and `pnpm ui:capture` for the
UI/UX review are not browser tests, and still run. Before 22 Nov none ran until the MVP (23 Oct
2026); [testing.md](docs/testing.md#continuous-integration) has the rest.

A fresh clone needs `pnpm seed` once before `pnpm dev` or `pnpm build`: the app reads its
libraries from `.data/shelf.db`, which is not committed. A database seeded before accounts
(ADR 004) has no sample account: seed it again.

**Committing, pull requests and merging** (the owner's rules, 12 and 22 Nov 2026). An agent may commit,
push a branch and open its pull request without asking each time, and the pull request merges itself once
CI's gate passes:

1. Work on a branch of its own, never on `main`. One commit per step, its message saying what changed
   and why.
2. Commit as the owner: their own Git identity, as `git log` shows it, set in this repository's config
   (`git config user.name` and `user.email`), never a bot's (rule 6: Vercel deploys only the owner's
   commits). A `Co-Authored-By` line for the assistant is fine, as the history has.
3. Turn auto-merge on, with a merge commit as the history has: `gh pr merge <number> --auto --merge`.
   GitHub merges when the Gate check passes and deletes the branch. **Never ask the owner first** (the
   owner's rule, 22 Nov 2026): marking the pull request ready, auto-merge and Auto-fix (rule 4) are the
   agent's to turn on, every time. A pull request is a draft only while its UI/UX review (rule below) still
   runs, or while it waits on a question to the owner that changes what gets built; as soon as that is done
   it is marked ready (`gh pr ready <number>`) and auto-merge goes on, without waiting for the owner to look
   at it or say yes. Never merge around the gate (`--admin`).
4. Turn on whatever watches the pull request and fixes it, without asking. In Claude's desktop app, that is
   Auto-fix on the pull request: a CI failure, a merge conflict or a review comment wakes the session to fix
   it. An agent without one, or whose tool refuses to turn it on, watches the run itself
   (`gh pr checks <number> --watch`) and fixes what fails.
5. The pull request says what the change was based on (its design pass, and the design specialist's plan),
   what its UI/UX review found and what happened to each finding, what ran outside CI and what didn't, how
   to look at it on the preview (below), and names any admin job to run after merging.
6. Once it merges, check that Vercel's builds of the merge went live, the site's and Storybook's (Storybook's
   rule, below).
7. Never push to `main` directly, force-push a shared branch, or skip a hook.

**On Windows.** Clone to a short path (`Documents\shelf`, not a deep folder): with `node_modules` past
Windows' 260 characters, esbuild's install fails. Set `git config core.longpaths true` for the reference
screenshots' long names. Node 24 is pinned; a newer one only warns. PowerShell's `pnpm` wrapper hands a
list of arguments over as one, so run a tool on many files through Node (`node
node_modules/prettier/bin/prettier.cjs --write …`), and give `git commit` a long message as a file
(`git commit -F message.txt`).

**Looking at a page, any agent, any computer.** An agent's own browser may have no window, or draw nothing
while its panel is hidden (Claude's desktop app does). Look at pages with a headless Chromium script
instead: Playwright from `node_modules` (`pnpm exec playwright install chromium` once), against
`pnpm dev` with `SHELF_MOCKS=1`, with accounts made through the real sign-up, screenshots at phone and
desktop width in both themes, and `@axe-core/playwright` for accessibility. If `pnpm dev` keeps
reloading a page (it has, while sign-ins wrote to `.data/shelf.db`), look at it on `pnpm build` then
`pnpm serve:test` instead, as the browser tests do; signed in as the sample shelf with the test doubles'
made-up owner (`src/server/mocks/owner.ts`) it has 230 games. Give covers a few seconds to paint before
a screenshot. A dev server left running slows Lighthouse: stop it before `pnpm verify`.

**Reviewing a pull request by eye, without signing in.** Vercel builds a preview of every push; its address
is on the pull request (Vercel's comment and check). A preview asks for a Vercel login (Vercel's protection) and
then has **no sign-in of its own, on purpose**: no `BETTER_AUTH_SECRET` and no database of its own
([architecture, section 21](docs/architecture.md#21-environments-and-settings)), so signing in there answers
"Sign-in is not set up on this server yet." ("A entrada ainda não está configurada neste servidor."). That is
not a bug to fix. Look at the change on the public sample shelf of 230 games instead: `<preview>/u/sample` (the
shelf), with `?view=wall`, `?view=list` or `?view=banner`, and a game's page at `/u/sample/game/<slug>`. What
only an account's owner sees (Settings, Organize, the Add button) can't be seen there: take it locally on
`pnpm dev` with `SHELF_MOCKS=1` (above), which the server refuses on Vercel, and put the screenshots in the pull
request. Every pull request with a visible change links the preview's sample pages that show it, and says what
to try there (hover a cover, open a menu), so the owner can look from a phone; it does not wait for them to
(rule 3 above).

**Lint holds a few of these rules** (`eslint.config.mjs`): the import boundaries, words only from
`messages/`, no `title` tooltips, no "Loading" words or spinners, no link to one release's installer, and
the device's storage only through its store modules (`deviceStores`: a new choice kept on the device gets
a store module of its own, added there). A rule that keeps catching the same mistake belongs there, with
a message that says what to do instead.

## Where code goes

```text
src/domain/     Rules and types. Imports nothing but Zod.
src/server/     Runs only on the server. Imports domain.
src/ui/         The design system: tokens, fonts, buttons, menus, the shelf, the game case.
                Imports nothing of ours and takes its text as props.
src/features/   The interface, by feature. Imports domain and ui.
src/app/        Routes. Thin: they compose features. Imports anything.
src/i18n/       Language setup and the list of pages.
messages/       en.json and pt-BR.json
fixtures/       Real IGDB records for seeds and tests. See fixtures/README.md.
drizzle/        Database migrations, as SQL. Generated; reviewed; never edited after merging.
e2e/            Browser tests and reference screenshots
scripts/        Seeds, checks and measurements
desktop/        Save State for Windows, a Tauri program in Rust (ADR 005): it opens the hosted site
steam-plugin/   Save State for Steam, a Millennium plugin (ADR 012): its own project, with npm and its own AGENTS.md
```

Lint enforces these imports, and that three.js is imported only inside
`src/features/shelf-3d`. A broken rule is an error, not a warning.

## How things are done here

**A change anyone can see.** Anything with a visual effect gets a design pass before its code,
however small: a new element, a moved one, a new state, an animation. The owner's rule, 1 Nov 2026.

**A design specialist plans it before anyone builds it** (the owner's rule, 22 Nov 2026). The pass is
done by a UI/UX and art-direction specialist whose only job is to work out the best way to make the
change: where it stands, which component, its states, its motion and its words. It ends in a written
plan ([what the plan holds](docs/design-pass.md#who-does-it-and-what-it-hands-over)), and the code
follows that plan; a change of course while building goes back to the plan first. An agent that can start
a helper of its own gives the pass to one (Claude Code: the `design-pass` subagent,
`.claude/agents/design-pass.md`, which only reads that file); an agent that can't does the pass as a step of
its own, writes the plan down and only then opens the code. A reviewer after the fact is not enough on its
own: the UI/UX review after building (below) still runs, and judges what was built against the plan.

1. **Research it.** Open how good products do the same thing in a browser (text searches say little
   about layout), and read UI/UX guidance on the question at hand. Note what could not be looked at.
2. **Check it against [the design pass](docs/design-pass.md):** its critique, accessibility (WCAG 2.2
   AA, axe-core run over the pages touched) and copy checklists, for every agent. An agent with design
   tools of its own runs them as well (Claude Code's Design plugin: `design-critique`,
   `accessibility-review`, `ux-copy`); either way the pull request says which parts ran and what they
   changed, rather than skip the thinking they stand for.
3. **Build it from what is here.** `src/ui` and the tokens first, and a place chosen on purpose: it
   has to make sense where it stands, not just be on the page.
4. **Give it a story.** Every new element has its component in Storybook, with each of its states.
5. **Say why.** The spec's section and the pull request say what it was based on.

**Every feature passes the UI/UX review before it merges** (the owner's rule, 13 Nov 2026): **feature → review →
fix → review → deploy.** Once a feature anyone can see is built, its screens are captured (`pnpm ui:capture`,
against `pnpm serve:test`) and judged through the critique, accessibility and the words; every Blocker and High
is fixed in the same pull request, Medium unless the owner says it waits; then the review runs again, until no
Blocker or High is left. The pull request carries the findings and what happened to each, and an issue holds
whatever waits. A new screen or state goes into `ui:capture`'s list in the same change. The procedure is
[docs/ui-review.md](docs/ui-review.md), for any agent; it is also step 10's screen-by-screen review, whose
reports are in `docs/review/`. (Claude Code runs the whole review, all three lenses, as one subagent,
`.claude/agents/ui-review.md`, which only reads that file; never one agent per lens.)

**Text.** Every word a visitor reads comes from `messages/`. English is the source; add the
key to both files or `pnpm i18n:check` fails. A literal string inside a component is a lint
error. Filter keys stay English in both languages. Everything in `messages/{locale}.json` is in every
page's HTML, for every visitor; words for the app alone go in `messages/app/`, imported by what draws them.

**A new page.** Add the folder under `src/app/[locale]/`, then add its address to `pathnames`
in `src/i18n/routing.ts`. Links are type-checked against that list, the proxy answers 404
for anything not on it, and a test fails if the list and the folders disagree.

**Color.** Use the meaning tokens (`bg-wall`, `text-muted`, `bg-accent`), never a palette
color and never a raw hex in a component. Tailwind's stock palette is switched off. The
exception is a game's own colors, which are data. A new text-on-background pair must be added
to the contrast test in `src/ui/tokens/tokens.test.ts`, and to `requiredPairs` in
`domain/colorway/derive.ts`. A colorway (issue 206, spec 9) is other values for those tokens,
worked out from three seeds by `derive.ts`; `pnpm tokens:colorways` writes the presets into
`src/ui/tokens/colorways.css`, and the contrast test runs over every one. Drawn with the tokens,
a component follows every colorway by itself; `data-colors` on an element draws it in one.

**Light.** A theme is a lighting state: room lights on, or off with the LEDs carrying the
room. Draw with the lighting tokens (`--led`, `--led-strength`, `--glow`, `--shadow-depth`)
so one component serves both themes. Set `--led` on a shelf to light it in a game's color.
No text may sit in the bright band right behind the games.

**Motion.** Five lengths (`duration-instant` to `duration-cinematic`) and three curves
(`ease-glide`, `ease-settle`, `ease-leave`). Nothing bounces. Anything that moves does so
under `motion-safe:`, and has a calm version that does not move. Color and opacity may still
change under reduced motion.

**Accessibility.** WCAG 2.2 AA. Focus is always a 2px accent ring. Targets are at least
24 by 24 pixels. State is never shown by color alone. Anything a pointer can do, the keyboard
can do.

**Pages are built ahead of time.** Reading a cookie, a header or the address on the server
makes a page slower for everyone. A component that needs the address (`usePathname`,
`useSearchParams`) goes inside `<Suspense>` with a plainer version of itself as the fallback.

**Data.** ADR 001 is the model: one entry per game, a copy per platform and format, and an
IGDB record belongs to one entry per library. ADR 004 adds the library: each account's id is
its library's, every row that is someone's carries it (`user_id`), and the IGDB cache (`games`,
`vocab`, `platforms`) is shared. Every store function takes the library id after the
database, and every query on someone's rows is scoped by it: an id from another library
answers "not found". Every write goes through `src/server/library/store.ts`, in one
transaction that ends by raising that library's version. The one exception is smart shelves:
they are not in the library file, so a shelf write leaves the version alone and expires the
`shelves:{id}` tag instead. Everything read from outside
(IGDB, settings, fixtures) passes a Zod schema first. Change the schema in
`src/server/db/schema.ts`, run `pnpm db:generate`, and commit the SQL it writes. A migration
must be safe for the code already deployed: add first, remove in a later release.

**The library's views.** The shelf, the wall, the list and the banners draw the same shelves
(`arrangeLibrary` in `src/domain/library/view.ts`) and are given the same props. CSS decides
how many boxes fit on a row; `useRowWindow` keeps rows that are far from the window out of
the page. On a phone the shelves beside the one in view keep only the box Tab stops at
until the page is first touched (`first-touch.ts`). Before a shelf has measured itself it
draws only its share of the first screen (`shareFirstBoxes`): 48 boxes, or 12 for a phone (`isPhone` reads the request; use it only
for guesses that are harmless when wrong). A box, a wall cover and a shelf's section are
memoized; give them props that stay the same from one drawing to the next (one handler per
shelf, never one per box), and do work that is the same for every redraw in a component of
its own, not in a `.map()`. `pnpm perf:lighthouse` slows the processor by an amount worked out from the machine, so a fast Mac stands in for a mid-range phone; it has read a few points kinder than GitHub's runners, so aim above 90. Messages are compiled at build time (`next.config.ts`): `t.raw` does not work. Blurred glass (`backdrop-filter`) is for one or two
bars a page, never for something repeated per shelf: the Linux build of WebKit hangs on a
dozen. A box is a button whose name says in words everything it shows by shape
(`describeBox`). A cover is always drawn by `Cover`. A choice that belongs to the device
(covers or compact, cover size, 2D or 3D) goes through `preferences.ts`, which mirrors it on `<html>`
before the first paint, and the shelves folded away go through `collapsed.ts`, which the same head
script hides before the first paint; a choice that belongs to the address (view, grouping, filter, sort,
seed) goes through `parseLibraryQuery`. The view, grouping and sort last chosen in the toolbar are
remembered in a cookie (`domain/library/remembered.ts`, issue 149): an address that names none of them
is drawn arranged that way by the server (`first-screen.tsx`) and completed in place by `useArrival`,
which reads the cookie again each time the page is shown, as the router may keep a page drawn before
a choice; only a choice in the toolbar writes it, never an address arrived at. Nothing on the shelf fades in: a cover that starts transparent is
counted as painted late.

**A game's page.** A game is always its page, `/u/{handle}/game/{slug}`, drawn by
`src/features/game-detail` ([ADR 009](docs/adr/009-game-page-and-dialogs.md)): built on its first
visit and kept (a page built ahead answers a browser's move to it with a 404 once its tag expires).
Nothing opens over the shelf. Choosing a game in the library goes to the page, at an address
that is the game's alone (no query: on Vercel a page built ahead answers without the one it was
asked with, and the router then stops guessing the route and waits for the server on every game),
and hands the page what the library file knows
(`hand-off.tsx`, drawn by `drawn-page.tsx`, whose code the library fetches as a game is reached
for): the page's Suspense fallback draws that at once, and the server's page replaces it where it
stands, so keep `drawPage` the same page the route draws. The router keeps the library hidden
meanwhile (Activity), so Back is the library as it was left; its effects run again as it shows,
which is how focus returns to the box. What the library file lacks (summary, screenshots, art,
releases) comes from `buildGamePage`. While the editor is on its way to the shelf's own account,
`mine-skeleton.tsx` holds its place in the editor's exact shape: change `mine-editor.tsx` and
change the skeleton with it (a test in `e2e/game.spec.ts` fails when they differ). The cover grows
from the box through `morph.ts`, which names the two ends for that one view transition only and
waits for the page to be drawn (`PageDrawn`, in the page's hero). A private note never leaves the
server except to its own account, in `GET /api/v1/entries/{id}`, which the editor reads.

**The list beside a game.** `features/library-beside` lives in the persistent game layout,
outside the slug. The library hands it its arrangement in memory, never through game query
parameters. It windows rows and keeps search and folds between games; shelf identity keys
reset its file reader when the shelf changes. Direct visits below 1024px do not fetch the list.
Previous/Next use the list's unique game order and replace history; row links add history.
The router forgets what a game's page looks like five minutes after learning it (and after a
server action that changes the library), and then waits for the server's whole page: a game the
shelf or the list opens that the router hasn't drawn within 100 ms is drawn by the page it was
opened from (`Arriving` in `hand-off.tsx`) until the router lands. The library's and a smart
shelf's pages stand in `<Arriving around="shelf">`, which draws the game in the shelf's place with
the list beside it (`WithList`, the game layout's own frame: change one, and the drawing follows);
the game layout's `Arriving` draws it beside the list. The drawing stands where the window is, never
scrolled to, so the browser records the page left at its place for Back. `Arriving` reads the
address only while a game is on its way, so the pages around it are still built ahead whole.

**Filters.** The filter language is `src/domain/query/`: `parse.ts` turns text into a tree
and never throws (what it cannot read becomes a problem with a position), `write.ts` turns a
tree back into canonical text, `evaluate.ts` runs a tree over one index of bitmaps per library
(`indexOnce`), `facets.ts` counts, and `panel.ts` is every edit the panel and the chips make.
The search field and the panel are two views of one tree: change the tree, never the text by
hand. A new filter key goes in `keys.ts` and gets a test in `parse.test.ts` and
`evaluate.test.ts` first. The public API (`src/server/api/`) parses every answer with its own
Zod schema before sending it, and the OpenAPI document is built from those schemas: change
the schema and the document follows.

**Accounts.** Anyone signs up (`/sign-up`) with a name, a handle, an email address and a
password; nothing is emailed, so there is no confirming and no reset but
`pnpm account:password` (`src/server/auth/auth.ts`, ADR 004). The handle is the shelf's
address, `/u/{handle}`; its rules are `src/domain/accounts/handle.ts`. The lock is
`requireAccount()`, inside `forAccount()`, at the top of every service a route, an action or an
MCP tool calls to change or privately read anything: it hands the service the session's own
account, and the service works on that library and no other. A write never names a library.
`signed-out.test.ts` asks each service as nobody, and the store tests ask with another
library's ids. The browser learns who is here from `/api/v1/me` (`useAccount`), and only asks
when the `shelf_signed_in` cookie is there, so a visitor costs nothing. Edit controls and Add
appear only on one's own shelf (`useIsMine`), after that answer. An assistant on
`/api/mcp/owner` has no cookie: the route checks its token and runs the tools inside
`asAccount()`. Never call `asAccount()` anywhere else. Test accounts in the browser tests are
made through the real sign-up, with handles no other run can have.

**A private shelf.** Its pages are frames with no data, built ahead like any other. For its
own account the browser fills them from `/api/v1/me/…`, answered `private, no-store`; anyone
else is told it is private. It never has a file under `/api/v1/libraries/{key}/…`, and is in no
public API or MCP answer. Going private gives the library a new key, so the old files'
addresses lead nowhere.

**Changing the library from the page.** Adding one game and saving shelves are server actions
(`updateTag`). Editing, adding from a list and Undo of a removal go through the API
(`edit-client.ts`, `list-client.ts`): a server action that expires the library draws the
current address again, which is not always the page the change was made on. After a change, call `announceChange()` with the new version: the
library fetches its new file and moves to the game. Every write to the library answers with
its new version for that.

**The landing page.** `/` is where people learn what Save State does (`src/features/landing`, spec
15), so it grows with the product: a feature a visitor would choose Save State for gets its part
there, in the same change, shown working on the example shelf, with its question in the FAQ
if it raises one. A change to something a part shows (a filter key, a view, how copies or
privacy work) changes that part too, and a feature that is taken away leaves the page. The
example shelf is `pnpm landing:demo`; a part that needs a game it lacks adds the game there.
What a link to Save State shows is a picture of the hero (`public/share/`): after changing the
hero, run `pnpm landing:share` against `pnpm serve:test` and look at both pictures.

**Every feature is mapped to the landing page, and a test checks it** (the owner's rule, 12 Nov
2026). `src/features/landing/coverage.ts` names every numbered section of the spec, by number
and title, with the landing page's parts that show it (`shown`) or why none does (`left`).
`coverage.test.ts` fails when the spec gains a section the map doesn't name, a mapped section
leaves the spec or is renamed, a part named there isn't drawn, or a part shows nothing. So a
new feature, which is a new section of the spec, can't merge without a decision about the
landing page. Before finishing any change that adds or changes something a person can do:

1. Run `pnpm exec vitest run src/features/landing`. A failure naming a section is the rule
   speaking, not a test to quiet.
2. If a visitor would choose Save State for it, build its part (or change the part that already
   shows it) in the same change, with the FAQ answer it raises, and map the section to it.
   `left` is only for what no visitor chooses Save State for: internals, rules of every page, the
   owner's tools, experiments behind a switch, and download sources, which are never shown.
   Its reason says which.
3. A feature that changes inside a section already mapped (a new view, filter, colorway or
   platform) changes that part's words and scene too: read the part before calling it done.
4. Say in the pull request which part shows the feature, or why none does.

The audit, step by step, is [docs/feature-coverage.md](docs/feature-coverage.md), for any agent to run
before a pull request. (Claude Code can run it as a subagent, `.claude/agents/landing-coverage.md`, which
only reads that file.)

**Every feature is offered in setup where it helps a new shelf, and a test checks it** (the owner's rule,
12 Nov 2026). Setting a shelf up (`/account/start`, spec 4.6) is where a new account learns what Save State can
do for it, so it grows with the product as the landing page does. `src/features/start/coverage.ts` names
every numbered section of the spec with the setup steps that offer it (`play`, `bring`, `look`, `sort`,
`ready`), or why a new shelf doesn't need it; `coverage.test.ts` fails on a section it doesn't name.
Offer a feature in setup when it fills a new shelf (a new platform or way to add games goes in "Bring your
games in", and "Where do you play?" gains its place), sets up how the shelf looks or who sees it ("Make it
yours"), sorts what came in ("Say where each game stands"), or is the next thing a new owner would reach for
(a card in "What's next"). Reuse the feature's own component there, as the steps reuse the platform cards,
the Add dialog and the colorway picker; never a second copy of it. Going through setup again must still
clear nothing.

**A new feature, then, touches four places in the same change:** its section of the spec; the landing page
and `features/landing/coverage.ts`; setup and `features/start/coverage.ts`; and the FAQ, if it raises a
question. Plus an admin job if production needs one (below), a story for each new element, both
languages, and the UI/UX review before it merges (above). `pnpm exec vitest run src/features/landing
src/features/start` says which map is behind.

**Download buttons** link to `DOWNLOAD_WINDOWS` (`/api/desktop/windows`, `domain/desktop/release.ts`),
which reads the newest release's `latest.json` and sends the browser to its installer, only ever on
this repository's releases. Never link a versioned installer from a page: the page is built ahead,
and the next release would leave it behind.

**Setting a shelf up.** `/account/start` (`src/features/start`, spec 4.6) is where sign-up leads: where I
play, my games in, my colors, my games sorted, then ready. Each step is the address's hash (`#bring`), so
Back works; where the flow stands and where I play are this device's (`setup-memory.ts`, per handle), and
everything a step changes is kept where it always is (platforms on the account, colors on the device).
Settings' "Set up your shelf again" opens `#play` and clears nothing: never make starting over delete a
choice. A step offers what already exists elsewhere (the platform cards, the Add dialog, the colorway
picker, Organize); a new way to fill a shelf belongs in "Bring your games in" too. It reads my library
file through its own fetch (`my-games.ts`), not the library's `loadMine`: importing `use-library.ts`
from another page split the library page's script past its budget. Check `pnpm perf:js` after
importing anything of `features/library` elsewhere. A page reached by a
move from another page is drawn before the router puts its address in the bar, so read the address again
once it has opened (`settleSetupMemory`), never only while drawing; a unit test cannot see this order, a
browser can.

**Syncing.** A store or console fills a shelf through one matcher and one memory
([ADR 003](docs/adr/003-platform-sync.md)). What a source can tell (owned, played, or nothing)
is `src/domain/sync/sources.ts`; how to ask it is its adapter in `src/server/sync/` (Steam's
is `steam.ts`, Nintendo's `nintendo.ts`, each the only code that knows its addresses); the ladder, the steps and the
answers are `src/server/services/sync.ts`, the same for every source. What a source listed and
what was decided about it are `source_items`, the sync's own rows, written by
`server/sync/memory.ts`; a game onto the shelf, or hours onto a copy, go through the store
(`addFromSource`, `feedCopies`) like every other write. A sync never changes what I set, never
deletes, and never puts back a game I took off (`removed`). A game it adds starts `unsorted`
(or playing, if played these two weeks), never in the backlog: owning a game says nothing of
where it stands with me. Before matching, the store says what each item is (`kind`), and
demos, playtests and software are left out by themselves. A source that lists what was
played (Nintendo) puts nothing on the shelf by itself: each match waits for me to say how I
own it (`confirm`, one at a time or many at once). A platform account is linked only through
the platform's own sign-in; Nintendo's page cannot come back, so its button's link is pasted
into Settings' Platforms page (`server/sync/connect.ts`). What a sign-in gives Save State to keep (Nintendo's
session) is stored sealed (`server/sync/sealed.ts`, `PLATFORM_TOKEN_KEY`), opened only to
read the source, and never sent to a browser. Tests never talk to Steam or Nintendo:
`fixtures/steam/`, `fixtures/nintendo/` and the doubles in `server/mocks/` answer; with the
test doubles on, "Sign in through Steam" comes straight back with the made-up account, and
"Sign in on Nintendo's page" opens a stand-in whose button links to the made-up one.

**IGDB.** Only `src/server/igdb` knows IGDB's address. It owns the token, the rate limit and
the checking. Nothing a visitor can reach may call it. Covers and screenshots are used
straight from IGDB's image servers, through `src/domain/igdb/images.ts`.

**Steam first on a game's page.** A game IGDB has that has a page on Steam's store is drawn from that page
first ([ADR 010](docs/adr/010-steam-first-on-a-game-page.md)): its cover wherever a cover is drawn but search,
Add a game and a row's thumbnail (`thumbnailOf`: IGDB's small file, where Steam has none), and its art, screenshots, summary and long description on its page. The description is read from BBCode into blocks Save State draws (`domain/steam/description.ts`, `features/game-detail/description.tsx`): never draw a store's markup, and keep its column (`steam_description`) out of anything a library reads. IGDB fills what the store leaves empty, and
stays the only source of videos, length, storyline, releases and filter values. The store's answer is kept
apart from IGDB's record (`steam_cover`, `steam_page` and their kin on `games`), read by
`services/steam-pages.ts` after an add and daily, and laid over IGDB's as it is read: `drawnCover` in
`server/library/read.ts` for anything that selects a cover to draw (never `games.cover` alone), and
`steamFirst` for the page. A game the store marks for adults is adult on a shelf, whatever IGDB says.

**A game IGDB does not have.** A sync reads one Steam lists for an account from its store, by itself
(ADR 006, decision 13). For any other, a moderator (`users.moderator`, set only by `pnpm account:moderator`)
pastes its Steam link in Add a game ([ADR 006](docs/adr/006-games-from-steam.md)). Only the app's
number leaves the pasted text (`steamAppIdIn`): the address is never fetched. Everything else is read
from Steam on the server, by `src/domain/steam/store-game.ts` and `steam.storeGame`, and stored as a
`games` row with no `igdb_id`, a `steam_app_id`, and images whose id is their path on Steam's servers,
which `imageUrl` reads like any other. Services that only a moderator may reach go through
`forModerator`. A game IGDB has is never added this way: the link sends it to the search. A sync
recognizes these games by their app, before IGDB's rungs (`recognize`). A screenshot marked `mature` is
drawn blurred (`screenshots.tsx`), a game for adults' art marked so stands dimmed behind its cover, and
neither goes anywhere a page's rules don't reach: filter them out of anything new
that reads a game's screenshots.

**Stores.** `src/domain/library/stores.ts` knows them and where a download on a PC is from
(`copies.stores`, `entries.wanted_stores`); every shelf loads it, so it stays small and free of Zod. A
store's position in `storeNames` is in the library file, so a new one goes at the end.
`store-choices.ts` is what the forms offer. `store-links.ts` chooses a game's links (`games.store_links`, read from IGDB by `toGameData`), only ever
to the store's own servers. Spec 7.9.

**Scores.** A game's page shows what others think (`features/game-detail/scores.tsx`, spec 7.11): each place keeps
its own scale, and they are never averaged. `readShelfScore` is the one read across libraries: it gives a sum and a
count, of public shelves only, and never whose. A new place is one more column, in the same bar.

**Download sources.** Lists of downloads in Hydra's format, read by Save State for Windows from an address
the person pastes, and kept on that computer ([ADR 007](docs/adr/007-download-sources.md)). Save State's server
never sees one, and Real-Debrid's terms forbid it from reaching that service. Save State ships, suggests and
links to no source, and no test or check reads a real one. No code that runs a host's script for a
token, no passwords of cracking sites, and nothing downloaded ever runs by itself. A page gets a
source's name, counts and titles, never its links, and names a download by its place in a list. Downloads
are `desktop/src/downloads.rs`, one at a time, on a task of the app's own. `desktop/src/extract.rs` opens what
arrived when asked, reads every path before writing anything, and writes every file itself: the RAR decoder is
only ever asked to test, as it is old C++ that shouldn't choose where anything goes. `desktop/src/real_debrid.rs` is the
only code that knows Real-Debrid's addresses; what its sign-in gives stays in Windows' Credential Manager, and
a page is only told who is signed in. This is the exception to the landing page's rule: it is not
shown there.

**Saves.** Save State for Windows keeps snapshots of a game's saves ([ADR 008](docs/adr/008-save-sync.md)), in
`desktop/src/saves/`: `paths.rs` turns the Ludusavi manifest's placeholders into this computer's folders and
refuses any folder too wide to be one game's, `manifest.rs` reads the manifest from its own address (Save State
ships and serves no copy: its data is PCGamingWiki's), `snapshot.rs` writes a zip and its list and decides
which copy wins by parents, never clocks, and `restore.rs` checks every path before writing anything.
Save State's server never receives a save, a token or a key: no endpoint for them may exist. A command takes
entry ids, titles, Steam ids and snapshot ids, never a path; folders come from Windows' picker. A game's
saves are never read or written while it runs. Tests use `fixtures/saves/manifest.yaml`, temporary folders
and made-up games, never the real manifest or a real save. A place (a folder of the owner's, chosen per PC)
only ever gets new files, in a folder of Save State's own (`Shelf saves`); what can't reach it waits on the PC.
Once on, a game's saves are backed up when its sitting ends (`watch.rs` → `commands::after_session`) and
looked at before Play (`play`'s `check`); a choice is always the person's, and a Windows notification says
only what needs them. A place can also be OneDrive or Google Drive, signed in on the service's own page
(`saves/sign_in.rs`); `saves/cloud.rs` alone knows their addresses, a sign-in stays in Credential Manager
(`vault.rs`), and tests and `pnpm desktop:check` use stand-ins, never a real account. Spec 7.12.

**The admin page.** `/admin` starts the server's jobs by hand (refreshing IGDB's records, reading Steam's
scores and store pages, the daily sync), for whoever has `ADMIN_PASSWORD`, which only the owner knows; it lives in
`.env.local` and Vercel's Production settings, and is never printed. Its words are `messages/admin`, loaded with its
code only. A job is stages (`domain/admin/jobs.ts`), a stage runs in steps of a few minutes (`server/admin/runs.ts`),
and a step asks this server for the next while there is more (`continueRun`), so no job is held to one request's
time. A new job is a stage that does what it can within the time it is given and says whether there is more. To start
one from a terminal: `POST /api/admin/runs` with `{"job": …}` and the password as a bearer token.

**Every admin action a feature needs is on the admin page, in the same change** (the owner's rule, 11 Nov 2026). When a
feature needs something done on the server by hand before production shows it whole (reading every game again for a
field it now keeps, filling a new column, running a sync or a reading out of turn), the pull request gives it a job
on `/admin`, or says which job already does it and makes that job's words say so. Never only a script, a terminal
command or a note in a handoff. The pull request names the job to run after merging.

**Storybook is deployed with every change to it** (the owner's rule, 11 Nov 2026). `shelf-storybook` builds `main` at
https://shelf-storybook.vercel.app (`deploy/storybook/`). After merging anything that changes a story, a component a
story draws or Storybook's setup, check the merge commit's `Vercel – shelf-storybook` status: a deployment that went
live, not "Canceled by Ignored Build Step" and not failed. If it did not go live, find out why and deploy it, or ask
the owner to; never leave the workshop behind `main`. From 21 Oct to 11 Nov 2026 its skip check skipped every build,
and nobody looked.

**Icons.** lucide's, and `src/ui/icons.tsx` for what it lacks, drawn as lucide draws. Never a
store's or console's logo: Nintendo, Microsoft and Sony allow none, and Valve only its sign-in
button (architecture, section 11). Name them in words. An icon beside words is `aria-hidden`.

**Loading.** Everywhere something loads, the page draws a skeleton, and never says "Loading" in
words or spins (spec 3.10; lint refuses both). Ghosts come from `src/ui/ghost.tsx`: `Loading` wraps
them and gives the words to assistive technology alone, `Ghost` takes the size and shape of what
replaces it, and `GhostText` a line of the type around it; `Ghosts`, in `ghosts.tsx`, is a paragraph.
What every page draws, such as the header, uses the `.ghost` class on a plain element, to keep the
module out of every page's script. Words that do not
depend on the answer (a heading, a label, an intro) are drawn for real around the ghosts, so only
what is unknown changes. Share the layout's classes between a thing and its ghost, so the content
arrives where its ghosts stood; a ghost must not outlive a failed read. A page only for an account
asks `useAccount('checking')`, so it is built ahead as its ghosts and tells nobody signed in to
sign in, and a public page's header answers the `hinted:` variant, on where the browser has signed
in. Two things are not a load and keep their words: a button saying what it is doing because
I pressed it (Saving…, Signing in…), and the count of a long job (Adding 3 of 40…). Nothing is
drawn for what may never come, as the owner's Add button is to a visitor.

**Comments** say why, in plain words. They do not restate the code.

## Done means

- CI's gate passes on the pull request (`pnpm check`, the build, the budgets, Lighthouse). The browser tests
  are off while Save State is an MVP (above): not run, not waited for.
- No error in the browser console.
- Both themes and both languages were looked at, at phone and desktop width, and the layout at every main
  breakpoint, 320 to 1920 (`pnpm ui:capture` takes them all), with nothing scrolling sideways.
- New behavior has a test. A bug fix has a test that failed before it.
- A visual change had its design pass, planned by a design specialist before the code, and a new element has
  its story in Storybook (see [A change anyone can see](#how-things-are-done-here)).
- A feature anyone can see passed the UI/UX review, was fixed and reviewed again, with no Blocker or High
  left; the pull request carries the findings, and an issue what waits ([docs/ui-review.md](docs/ui-review.md)).
- The landing page shows the feature, and still tells the truth about the ones it changed; its
  section is in `src/features/landing/coverage.ts` and that test passes.
- Setting a shelf up offers it where it helps a new shelf, or `src/features/start/coverage.ts` says
  why not, and that test passes.
- Reference screenshots wait with the browser tests (above); once those are back, they are updated if the
  look changed on purpose ([how](docs/testing.md#reference-screenshots)).
- One commit per build step, with a message that says what changed and why.
- After merging: Storybook's build of the merge went live, and the pull request named any admin job to run
  ([the two rules above](#how-things-are-done-here)).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
