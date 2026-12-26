# ADR 012: The Steam plugin lives in this repository

- **Status:** accepted, 26 Dec 2026
- **Date:** 26 Dec 2026
- **Decides:** where Save State for Steam's code lives, what it shares with the rest, and where its releases go.

## Context

Save State for Steam puts statuses and scores in Steam's own library, as a plugin of
[Millennium](https://docs.steambrew.app/). It was written in a repository of its own,
`ldallacqua/save-state-steam`. The owner wants it on the same account as Save State: a score or a status given
in one shows in the other, with Save State as the source of truth, and a game hidden in Steam is private here.

The owner, on 26 Dec 2026: "acho que deveríamos deixar de ter um repo único e colocar o plugin pra buildar
dentro do repo grande. Ai os dois podem compartilhar partes do código se precisar."

## Decisions

1. **The folder `steam-plugin/`, with its history.** Added with `git subtree`, so each of its commits is in
   this repository's history. The API a sync needs and the plugin that calls it then change in one pull request.
2. **A project of its own inside.** It keeps npm, its lockfile, its Node and TypeScript settings and its
   [AGENTS.md](../../steam-plugin/AGENTS.md). It is built by Millennium's own compiler, which knows nothing of
   pnpm, and runs inside Steam with Steam's React. The site's format, lint, types, tests and CSS leave the folder
   out, and a change to it alone builds no site in CI.
3. **Its own CI job,** Steam plugin, in the gate: `npm run verify` on Linux and Windows, when the folder changed.
   Its browser suite is not one of the site's browser tests, which are off: it is how the plugin is tested at all,
   takes a minute or two, and still runs.
4. **Nothing is shared yet.** The first code both need, probably the names of the statuses, goes where both can
   read it when the sync is built, and not before.
5. **Its releases stay at `ldallacqua/save-state-steam`.** Save State for Windows reads its updates from this
   repository's *latest* release ([ADR 005](005-desktop-app.md), section 9): a plugin release here, marked latest
   as GitHub does by default, would leave the installed app without updates. The people who have the plugin, and
   its README, already point there too. That repository is now a published copy: code goes to it from here
   (`git subtree push --prefix=steam-plugin`), never the other way.

## Consequences

- A change to the plugin follows this repository's rules for branches, pull requests and merging.
- Lint and format rules differ between the two. Moving the plugin to the site's is possible later, as a change of
  its own that touches nothing else.
