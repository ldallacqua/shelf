# ADR 013: Save State for Steam on one's account

- **Status:** accepted, 26 Dec 2026
- **Date:** 26 Dec 2026
- **Decides:** how a computer's Steam plugin is let into an account, and how scores stay the same in both.

## Context

The owner wants a score given in Steam to show in Save State and the other way around, with Save State as the
source of truth ([ADR 012](012-steam-plugin-here.md)). Hidden games and statuses come after, over the same
connection.

The plugin runs inside Steam. It has no address to send someone back to, its pages are Steam's, and a password
typed there would pass through code anyone can change. The account it reaches holds private games and notes.

## Decisions

1. **A code, allowed on the site.** The plugin asks for a code (`POST /api/v1/steam/connect`), shows it, and
   opens `/connect` in the person's own browser with it. Signed in there, they see the computer's name and the
   code, are told to allow only what they started themselves, and answer. The plugin, asking again with a secret
   that never left the computer, is handed a key once. This is how a television signs in
   ([RFC 8628](https://www.rfc-editor.org/rfc/rfc8628)). A code is eight consonants, lasts ten minutes and takes
   one answer; one account may look at thirty an hour, and one internet address may ask for thirty.
2. **A key for each computer, for scores alone.** 256 random bits, kept here only as their hash
   (`steam_connections`). It opens `/api/v1/steam/…` and nothing else: never the account, the library, a note, or
   which games are private. Disconnecting deletes the row, so the next request is refused. Ninety days unused
   does the same, and the daily sync's job deletes those rows, and codes that are over.
3. **Not Better Auth's OAuth,** though the MCP endpoint uses it. Its access tokens are signed and checked without
   the database, so a computer disconnected in Settings would go on working until its token ran out. Its refresh
   tokens change with every use, and an answer lost on a home connection would sign the computer out. Its device
   sign-in would also be open to every assistant that can register, and hands out a whole session.
4. **The library is named, never assumed.** These services take the account's id from the key and pass it on.
   `asAccount()` stays the MCP route's alone: under it, every write the site has would be open to the key.
5. **A game is found by its Steam app.** An app a sync found owned is that copy's game; then the game whose own
   IGDB record lists it; then the one with a version that does. Claimed as strongly by two games, it is left out
   rather than guessed. All of a game's apps share its score. An app of no game here is named as `missing`, and
   its score stays in Steam until the game is added.
6. **Save State wins.** The plugin sends what a score was here when it last looked, and the write happens only if
   it still is (`setScores`). Changed on both sides, this side's stays and the plugin takes it. Zero is a score;
   null takes one away. The plugin reads the library's version first, so nothing is sent when nothing changed.
7. **Nothing changes before it is seen.** The first sync is worked out and shown in Steam as counts, and waits
   for a yes.
8. **Private games are synced like any other, and nothing says so.** The answer has scores by app id alone.

## Consequences

- The plugin keeps its key in a file on the computer, which other programs of the same person can read. What it
  opens is worth little, and Settings > Platforms takes it back.
- A new thing to sync is a new route under the same key. If it opens more than scores, the words on `/connect`
  change with it, and computers already connected are asked again.
- The tables are additions, safe for the code already deployed.
