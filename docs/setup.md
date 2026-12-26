# Save State: setup checklist

- **Date:** 12 Oct 2026
- **Reads with:** [the architecture](architecture.md)

These are the things only you can do: accounts, a few clicks, and pasting secret values. There
are four short sessions, each tied to a build step. Nothing here is needed before you approve
this phase.

Three rules I keep throughout:

- I never ask for a secret value in chat, and never print one.
- You paste values straight into Vercel or into `.env.local` on this computer.
- The repository holds names only (`.env.example`).

## At a glance

| Session | You do | Needed before | Time |
| --- | --- | --- | --- |
| [A](#a-vercel-project) | Create the Vercel project | Reviewing build step 1 | 5 min |
| [B](#b-turso-databases) | Create two Turso databases, paste 2 settings | Build step 7 (sooner if you like) | 10 min |
| [C](#c-sign-in) | Choose your email address and password, paste 5 settings | Build step 7 | 5 min |
| [D](#d-daily-refresh) | Paste 1 setting | Build step 9 | 2 min |
| [E](#e-steam-sync) | Get a Steam key, paste 1 setting | Steam sync | 5 min |
| [F](#f-nintendo-sync) | Paste 1 setting, random | Nintendo sync | 2 min |
| [G](#g-your-own-domain) | Move `savestate.gg` to this project, redeploy, reconnect assistants | After the old address is kept for sign-in | 20 min, plus DNS |

Steps 2, 3, 4, 5, 6, 8 and 10 need nothing from you but review.

I will remind you at the start of each step that has a session.

---

## A. Vercel project

**Done on 13 Oct 2026**, by option 1. The project is `shelf-ldallacqua` under "dallacqua's
projects", connected to `ldallacqua/save-state`.

**When:** after I open the pull request for build step 1. I will say so.

There are two ways. The first is less clicking.

### Option 1: you sign in, I do the rest

1. In a terminal on this computer, run `vercel login` and finish the sign-in in the browser it
   opens. Use your GitHub account, `ldallacqua`.
2. Tell me it is done.

I then create the project as `shelf-ldallacqua`, connect it to the GitHub repository, and
push, which produces the first preview. You may see a prompt from GitHub asking to let Vercel
read the `shelf` repository; allow it for that one repository.

### Option 2: the dashboard

1. Go to [vercel.com](https://vercel.com) and sign in **with GitHub**, as `ldallacqua`.
2. **Add New**, then **Project**, then **Import Git Repository**. Pick `ldallacqua/save-state`.
   If it is not listed, choose **Adjust GitHub App Permissions** and grant access to that one
   repository.
3. **Project name:** `shelf-ldallacqua`.
4. **Framework preset:** choose **Next.js** by hand.
5. Leave everything else. Add no environment variables yet. **Deploy.**
6. Tell me it is done, and I push a commit so the pull request gets its preview.

With option 2, the very first deployment will fail. It builds `main`, which has no app until
the step 1 pull request merges. That is expected. The preview on the pull request is the one
to open.

### Either way

- **The address** was `https://shelf-ldallacqua.vercel.app`, free when I checked on 12 Oct 2026.
  Production moves to your own domain, `https://savestate.gg`, in [session G](#g-your-own-domain);
  the `vercel.app` address keeps serving it.
- **Why "with GitHub" matters.** On the free plan Vercel only deploys commits whose author is
  the account owner, and it checks that through the linked GitHub account. Commits in this
  repository are authored as `ldallacqua`.
- **On your phone:** sign in to vercel.com once in the phone's browser. Preview links then
  open. Previews are private to you; the production address is public.

**Check it worked:** the pull request shows a comment from Vercel with a **Visit Preview**
link, and the link opens on your phone.

**Nothing to change, for reference** (Project, then Settings; Vercel's labels may differ a
little from these):

| Setting | Should read |
| --- | --- |
| Build and Deployment, Node.js Version | 24.x |
| Functions, Function Region | São Paulo (`gru1`), set by `vercel.json` |
| Deployment Protection | Vercel Authentication on, Standard Protection |

---

## B. Turso databases

**Production's database was made on 21 Oct 2026**, as `shelf-ldallacqua`, in AWS São Paulo
(`aws-sa-east-1`); the functions moved to São Paulo with it (`gru1`, in `vercel.json`). Its
two settings are for **Production only**. The preview database is not made yet, so previews
keep the sample built into them, which cannot be written to.

**When:** any time before I start build step 7. Nothing before that needs it.

Local work and CI use a file on disk and need none of this. The databases are for the
deployed previews and for production.

**Until you do this**, previews still work: each one is built with the sample library inside
it, and production shows an empty library. That is enough to review steps 2 to 6. It is not
enough for step 7, because a library added through sign-in has to be kept somewhere, and
Save State refuses to save into the built-in sample.

1. Go to [turso.tech](https://turso.tech) and sign up with GitHub. The free plan needs no
   card.
2. Create a database named **`shelf`**. For location choose **AWS South America (São
   Paulo)**, `aws-sa-east-1`. That puts it next to the Vercel function.
3. Create a second database named **`shelf-preview`** in the same location. Never give
   previews production's database: a preview build fills an empty database with the sample
   games.
4. For each database, copy its **URL** (it starts with `libsql://`) and create a **token**
   with read and write access.
5. In Vercel: your project, **Settings**, **Environment Variables**. Add these, marked
   **Sensitive**:

| Name | Environment | Value from |
| --- | --- | --- |
| `TURSO_DATABASE_URL` | Production | `shelf` |
| `TURSO_AUTH_TOKEN` | Production | `shelf` |
| `TURSO_DATABASE_URL` | Preview | `shelf-preview` |
| `TURSO_AUTH_TOKEN` | Preview | `shelf-preview` |

6. Tell me it is done. I push, and the preview builds against `shelf-preview`.

Turso's screens may be worded a little differently from the steps above; I have read its
documentation, not clicked through its dashboard.

**Why two databases:** previews get the 200 sample games and can be reset freely. Nothing a
preview does can touch your real library.

**Check it worked:** the next preview's build log says "Migrated the Turso database" where it
used to warn that no database is connected, and the preview still shows the sample library.

---

## C. Sign-in

**When:** before signing in on the site. Anyone signs up on the site itself, at `/en/sign-up`
(ADR 004); nothing here makes an account. Until 21 Oct 2026 there was one account, made from
`OWNER_EMAIL` and `OWNER_PASSWORD`: those are no longer read, and can be deleted from Vercel.

### Settings in Vercel

For **Production** only (previews have no database to keep a session in yet). Mark all of
them **Sensitive**.

| Name | Value |
| --- | --- |
| `BETTER_AUTH_SECRET` | A random value, 32 characters or more |
| `TWITCH_CLIENT_ID` | From `.env.local` in this project (searching IGDB needs it) |
| `TWITCH_CLIENT_SECRET` | From `.env.local` in this project |

From a terminal in the project folder, each of these asks for its value:

```sh
vercel env add BETTER_AUTH_SECRET production --sensitive
vercel env add TWITCH_CLIENT_ID production --sensitive
vercel env add TWITCH_CLIENT_SECRET production --sensitive
```

To make a random value, run `openssl rand -base64 32`, or, where there is no `openssl`,
`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. Use a terminal
of your own, not the one in the Claude app: I can read that one.

**To change a password,** use the account page. **A forgotten one** has no email reset yet:
run `pnpm account:password <handle>` with the production database's settings in the
environment. It prints a new random password once and ends every session. Five wrong tries a
minute from one address, and sign-in waits.

### Settings on this computer

Not needed: the browser tests sign in to the sample account with a made-up password. To sign
up on `pnpm dev`, add `BETTER_AUTH_SECRET` to `.env.local` yourself, with any value; I can
generate it into the file without displaying it.

**Check it worked:** on production, **Create your shelf** makes an account and opens its empty
shelf, and the **Add** button appears on it. A wrong password is turned away with a plain
message. To let an assistant in, add `https://savestate.gg/api/mcp/owner` to it as an MCP server
(`https://shelf-ldallacqua.vercel.app/api/mcp/owner` until [session G](#g-your-own-domain) is done):
it sends you to sign in, then asks you to say yes. Only production's own address works, since tokens
are issued for one.

---

## D. Daily refresh

**When:** before I start build step 9.

| Name | Environment | Value |
| --- | --- | --- |
| `CRON_SECRET` | Production | A random value (`openssl rand -base64 32`) |

Vercel sends this value with its once-a-day call, so nobody else can trigger the refresh.
One command makes a value and stores it in Vercel without it ever being shown, from this
folder (it is linked to the project):

```bash
openssl rand -base64 32 | vercel env add CRON_SECRET --environment production --sensitive
```

Windows has no `openssl`. In PowerShell, the same:

```powershell
$bytes = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes); [Convert]::ToBase64String($bytes) | vercel env add CRON_SECRET --environment production --sensitive
```

The Vercel CLI drops the line break PowerShell adds to piped text. It takes effect on the
next production deployment. Until then the refresh refuses every
call, so nothing breaks while it is missing; IGDB's records just are not refreshed.

---

## E. Steam sync

**When:** before the Steam sync deploys.

| Name | Environment | Value |
| --- | --- | --- |
| `STEAM_API_KEY` | Production | Save State's Steam Web API key |

The key is Save State's, not your account's: it reads the games of whoever links Steam on their
account page, through Steam's own sign-in. It never signs anyone in.

1. Signed in to Steam in your own browser, open https://steamcommunity.com/dev/apikey. For
   the domain name, give `savestate.gg` (a key made before [session G](#g-your-own-domain) gave
   `shelf-ldallacqua.vercel.app`; step 6 there says what to do). Agree to the Steam Web API Terms
   of Use, and Steam shows the key. (Steam gives keys only to accounts with Steam Guard on that
   have spent at least 5 US dollars.)
2. In a terminal of your own, from this folder, run the command below and paste the key when
   it asks:

```bash
vercel env add STEAM_API_KEY production --sensitive
```

3. To try a real sync on this computer, add `STEAM_API_KEY=` and the key to `.env.local`
   yourself.

It takes effect on the next production deployment. Without it, the account page offers Steam
and says Steam sync is not set up on this server yet.

**Check it worked:** on production, open your account page, then **Platforms**, then **Sign in
through Steam**. Your games arrive with their hours, then their achievements, read with the
same key (nothing else to set). If the card says Steam is not showing
your games, set **Game details** to **Public** in Steam's privacy settings (Edit Profile,
Privacy Settings) and press **Sync now**.

---

## F. Nintendo sync

**When:** before the Nintendo sync deploys.

| Name | Environment | Value |
| --- | --- | --- |
| `PLATFORM_TOKEN_KEY` | Production | 32 random bytes, in base64 |

Linking Nintendo gives Save State a session that reads the person's play history for about two
years. Save State keeps it sealed with this key, so the database alone cannot be used to read
anyone's Nintendo account. Nothing else is needed: Nintendo has no key to apply for.

In a terminal of your own, from this folder:

```bash
openssl rand -base64 32 | vercel env add PLATFORM_TOKEN_KEY production --sensitive
```

Windows has no `openssl`. In PowerShell, the same:

```powershell
$bytes = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes); [Convert]::ToBase64String($bytes) | vercel env add PLATFORM_TOKEN_KEY production --sensitive
```

It takes effect on the next production deployment. Without it, the account page offers
Nintendo, and pasting the link says Nintendo sync is not set up on this server yet. **Never
change the key once Nintendo is linked:** every sealed session stops opening, and each person
has to sign in on Nintendo's page again.

**Check it worked:** on production, open your account page, then **Platforms**, then **Sign in
on Nintendo's page**. Sign in there; when Nintendo shows **Select this account**, copy the
button's link instead of pressing it (right-click, Copy link address; on a phone, press and
hold), and paste it into the card. Your Switch games arrive under "games need you", each with
the game Save State took it for: say **Cartridge** or **Download**, or answer them all at once.

---

## G. Your own domain

**When:** once the pull request that keeps sign-in working on the old address
(`rebrand/domain-transition`) has merged and production runs it. Moving the domain before then
breaks signing in on `shelf-ldallacqua.vercel.app`.

Production moves from `https://shelf-ldallacqua.vercel.app` to `https://savestate.gg`, with
`www.savestate.gg` redirecting to it. The domain belonged to another of your Vercel projects,
`save-state`, the app before this one. The code needs
nothing more. The site's address is Vercel's `VERCEL_PROJECT_PRODUCTION_URL`, which Vercel sets
to "the shortest production custom domain", so the sitemap, `robots.txt`, `llms.txt`, the API's
description, the pictures a shared link shows and the assistants' sign-in all move with it. The
old address keeps serving production and signing people in
([architecture, section 21](architecture.md#21-environments-and-settings)), so nothing anyone saved
stops working.

Do steps 1 to 3 back to back: between them `savestate.gg` answers nothing, then answers with
sign-in failing.

1. **Take the domain off `save-state`.** Vercel, project `save-state`, **Settings**, **Domains**:
   remove `savestate.gg` and `www.savestate.gg`. That project keeps its own `*.vercel.app`
   address. If Vercel offers to move the domain over when you add it in step 2, that does steps 1
   and 2 at once.
2. **Give it to this project, as production.** Project `shelf-ldallacqua`, **Settings**,
   **Domains**, **Add**: `savestate.gg`, for **Production**. Vercel suggests adding
   `www.savestate.gg` too, with the bare domain redirecting to `www`: add `www`, but the other way
   round, so the bare domain serves production and `www.savestate.gg` **redirects to `savestate.gg`**
   (308, permanent). `savestate.gg` is then the address that serves production and the one Vercel
   names. (On 23 Nov 2026 the owner took Vercel's suggestion first and turned it round the same day;
   release builds take both addresses as Save State's own, so either way works.) The
   DNS already points at Vercel for `save-state`; if Vercel shows **Invalid Configuration** or asks
   for a TXT record to prove the domain is yours, add exactly what it shows at your DNS provider.
   Leave `shelf-ldallacqua.vercel.app` as it is, with no redirect (step 10 says when).
3. **Redeploy production.** **Deployments**, the newest production deployment, **⋯**,
   **Redeploy**. A deployment keeps the values it was built with, Vercel's own included, so until
   a new build the site still believes its address is the old one: `savestate.gg` shows pages,
   but signing in there fails with an error, while the old address works.
4. **Check that the address moved.** On both addresses, `/robots.txt` has the line
   `Sitemap: https://savestate.gg/sitemap.xml`, and
   `https://savestate.gg/.well-known/oauth-protected-resource/api/mcp/owner` names its resource
   as `https://savestate.gg/api/mcp/owner`. Then sign in on
   `https://savestate.gg/en/sign-in`, and on the old address. Each address keeps its own sign-in
   (a cookie belongs to the address that set it), so the new one asks once; the old one stays
   signed in.
5. **Reconnect your assistants.** In each assistant that uses Save State, remove the MCP server
   `https://shelf-ldallacqua.vercel.app/api/mcp/owner` and add
   `https://savestate.gg/api/mcp/owner`: the address that serves, not `www`, because an
   assistant checks that the server's own description names the address it was given. One you
   connected to `https://www.savestate.gg/api/mcp/owner` while `www` was the main address is replaced the
   same way.
   It sends you to sign in, then asks you to say yes, as the first time. The old connection stopped
   at step 3: its tokens were issued by the old address, for the old address.
6. **Steam's key.** Its domain name is for Steam's records: Save State's server calls Steam with the key
   directly, so the key goes on working after the move. To have it say `savestate.gg`, open
   https://steamcommunity.com/dev/apikey; if the domain can't be edited there, revoke the key,
   register a new one for `savestate.gg`, paste it into Vercel as in [session E](#e-steam-sync)
   (`vercel env rm STEAM_API_KEY production` first) and redeploy. Steam sync is off from the revoke
   to the redeploy.
7. **Google Search Console.** At https://search.google.com/search-console, add a **Domain**
   property for `savestate.gg` (it covers `www` too), proved with the TXT record Google gives, at
   your DNS provider. Under **Sitemaps**, submit `https://savestate.gg/sitemap.xml`. Google's Change
   of Address tool needs the old site to redirect and to be a property of yours, which a
   `vercel.app` address can't be without a file in the site, so leave it: the redirect of step 10
   moves what Google indexed.
8. **Save State for Windows.** Installed apps open the old address until a release says otherwise. Once
   step 4 checks out, merge the pull requests that move the app to the domain
   (`rebrand/desktop-domain`, then `rebrand/apex-domain` for the bare domain), then raise the version and publish a release
   ([the desktop guide](desktop.md), `pnpm desktop:release`). Each app offers it in its
   header, and once updated opens `savestate.gg`, where it asks for a sign-in once more. Never before step 4: that
   release gives the app's commands (Play, saves, downloads) to pages on `savestate.gg` and
   `www.savestate.gg`, which must be this project's by then.
9. **Google Drive in the app** can now be published at Google: its branding wants a home page, a
   privacy policy and terms on a domain of Save State's own, which `savestate.gg` is
   ([the desktop guide, step 12](desktop.md)).
10. **Later, not now: send the old address to the new one.** Once step 8's release has been out a
    while and every PC you use has started on it, redirect `shelf-ldallacqua.vercel.app` to
    `savestate.gg`, permanently: in **Settings**, **Domains**, edit that address to redirect to
    `savestate.gg` (308), or, if Vercel won't redirect its own address, a `redirects()` rule in
    `next.config.ts` matching that host. Search engines, links and bookmarks then all land on the
    domain. **The cost:** an app from before step 8's release that hasn't started since (closed to
    the tray, it runs for days), or couldn't update, still opens the old address, and its window
    keeps only that one, so the redirect sends its pages to the default browser. Play, saves and
    downloads stop working in it until it starts again and updates. Once redirected, the old address
    can leave `FORMER_PRODUCTION_HOSTS` (`src/server/auth/hosts.ts`).

**Check it worked:** step 4, then the app of step 8 opening `savestate.gg` with Play working.

---

## Good to know

- **A changed setting takes effect on the next deployment.** After pasting values, tell me and
  I push, or press **Redeploy** in Vercel.
- **If a deployment is refused over the commit author,** tell me. The fix is on my side.
- **A domain of Save State's own** is more than adding it in Vercel: a deployment learns its address
  only when it is built, and sign-in, assistants and Save State for Windows each know the address.
  [Session G](#g-your-own-domain) moves production to `savestate.gg`.
- **Free limits** are in [the architecture, section 3](architecture.md#3-services-and-their-free-limits).
  None of these services can bill you on its free plan as set up here.

## Every setting in one place

| Name | Local | Preview | Production | Session |
| --- | --- | --- | --- | --- |
| `TWITCH_CLIENT_ID` | Set already | Not yet | Paste | C |
| `TWITCH_CLIENT_SECRET` | Set already | Not yet | Paste | C |
| `TURSO_DATABASE_URL` | Not used | Not yet (`shelf-preview`) | Set (`shelf-ldallacqua`) | B |
| `TURSO_AUTH_TOKEN` | Not used | Not yet (`shelf-preview`) | Set (`shelf-ldallacqua`) | B |
| `SHELF_MOCKS` | Tests set it | Never | Never | none |
| `BETTER_AUTH_SECRET` | Optional | Not yet | Paste, random | C |
| `CRON_SECRET` | Not used | Not used | Paste, random | D |
| `STEAM_API_KEY` | Optional, yours to add | Not yet | Paste | E |
| `PLATFORM_TOKEN_KEY` | Not used (the doubles bring their own) | Not yet | Paste, random | F |
