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
2. **A key for each computer, for what its account said yes to.** 256 random bits, kept here only as their hash
   (`steam_connections`). It opens `/api/v1/steam/…` and nothing else: never the account, the library or a note.
   Scores always; private games only when the computer asked for them and `/connect` said so
   (`private_games`), so one connected before 0.4 goes on with scores alone. Disconnecting deletes the row, so the next request is refused. Ninety days unused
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
8. **Private games' scores are synced like any other's, and nothing says so.** That answer has scores by app id
   alone; which apps are private is a request of its own, refused to a key without it.
9. **Hidden in Steam becomes private here, and never the other way.** A computer can make a game private; only the
   site makes one public. Otherwise a computer long off, with an old list, could show a game to everyone. Each app
   is heard once (`steam_private_apps`): made public again here, it stays public, though the plugin still hides it.
   An app of no game here waits in that table, and the game comes in private when it is added.
10. **"Hide now" is a moment, not a state.** The owner: "o botão de panico esconde em todos os lugares." The account
    keeps when it was last pressed (`users.hidden_at`), by the site or by a computer. Whoever has not seen that
    moment yet hides, private and adult games alike, and remembers it. So a press reaches a computer turned on a
    day later, and showing them again is each place's own choice: nothing shows again by itself.
11. **Archived here is Hidden in Steam, for as long as it is archived.** The owner, 26 Dec 2026: "na steam não tem um
    arquivar. Só tem o ocultar. Aí meio que a gente tem que garantir que aquele game nunca saia do ocultar." The
    answer names archived apps apart from private ones, since showing private games again must not bring these
    back. An app two games claim counts as archived only when both are. Hiding a game by hand in Steam does not
    archive it here, and archiving does not make a game private.

## Consequences

- The plugin keeps its key in a file on the computer, which other programs of the same person can read. What it
  opens is worth little, and Settings > Platforms takes it back.
- A new thing to sync is a new route under the same key. If it opens more than the key was allowed, the words on
  `/connect` change with it, and computers already connected are asked again, as they were for private games.
- The key can now tell which games are private or archived, and that is worth more than scores. It is still one file on the
  person's own computer, where the plugin hides those games and Steam itself lists them.
- `steam_private_apps` keeps the Steam numbers of hidden games that are on no shelf, until the account is deleted.
  `/privacy` says so.
- The tables are additions, safe for the code already deployed.
