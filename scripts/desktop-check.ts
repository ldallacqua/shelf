/**
 * pnpm desktop:check
 *
 * Checks Shelf for Windows against the local server (the desktop guide,
 * section 5): starts the app's development build on `BASE_URL` with its web
 * view's debugging port open, connects to it as to any Chromium, signs in as
 * the made-up owner, and reads each page beside the same page read in a plain
 * Chromium the same size, Play left out (the app's and a browser's differ by
 * design), then the library's views again with the window maximized, where a
 * screen 1536 pixels wide or more puts the filters beside the library. Then Play: a file is chosen (a development build takes it from
 * `SHELF_PICK`, since no script can answer Windows' picker) and started,
 * and must start in its own folder. The file is a batch file that writes
 * that folder down and starts the tests' stand-in for a game
 * (`desktop/examples/stand_in.rs`), which Play must turn to Stop for, and back
 * again when it closes: asked, forced, or ended from outside. No game is
 * started, and Steam's link is read, never followed. Fails if a page reads differently, if the bridge does not
 * answer Shelf's page, if the header is not the window's bar (ADR 005,
 * section 8), if linking Steam (the test double) does not come back to the
 * app, if Play does not start the file where it should, if Ready to play
 * does not leave the game whose file was chosen (spec 7.7), if Ready to play
 * and the library's arrangement do not survive Quit (issue 149), or if the
 * console has an error. `DESKTOP_CHECK_SHOTS=<folder>` keeps a picture of the window
 * at each step, for a person to look at.
 *
 * A made-up source on this computer is added, and made-up bytes downloaded from it, paused, resumed and
 * compared, and a made-up archive downloaded and extracted: no real source is read, and nothing that arrives
 * is started (ADR 007).
 *
 * Made-up saves beside the made-up game are found in a folder added (a development build takes it from
 * `SHELF_PICK_SAVES`), backed up twice, and the first snapshot restored (ADR 008); then a folder is chosen
 * as this computer's place (`SHELF_PICK_SAVE_PLACE`), and the history must be copied there. Then saves
 * changed with the game closed must be backed up by Play before it starts, and saves changed while it
 * runs once it has closed. The list of where games save is the hand-written one in `fixtures/saves/`,
 * never the real one.
 *
 * Start the server first: pnpm build && pnpm serve:test. Never against
 * production: it signs in with the test doubles' made-up password.
 */
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { crc32 } from 'node:zlib'

import { chromium, type Browser, type Page } from '@playwright/test'

import { BASE_URL } from './lib/budgets.ts'
import { isProduction } from './lib/production.ts'
import { rustEnv } from './lib/rust-env.ts'

const PORT = 9333
const SHOTS = process.env.DESKTOP_CHECK_SHOTS
const OWNER = { email: 'owner@shelf.test', password: 'test-doubles-only-owner-password' }

/** The pages the owner reads most, as the made-up owner has them. */
const PAGES = [
  '/en/u/sample',
  '/en/u/sample?view=wall',
  '/en/u/sample?view=list',
  '/en/u/sample/game/the-elder-scrolls-v-skyrim',
  '/en/u/sample/trophies',
  '/en/settings',
  '/en/settings/profile',
  '/en/settings/privacy',
  '/en/settings/platforms',
  '/en/settings/security',
  '/en/settings/appearance',
  '/en/settings/app',
  '/en/account/unsorted',
  '/pt-BR/u/sample?view=list',
]
/** The library's views, read again with the window maximized. */
const WIDE_PAGES = ['/en/u/sample', '/en/u/sample?view=wall', '/pt-BR/u/sample?view=list']

const problems: string[] = []
const fail = (problem: string) => {
  problems.push(problem)
  console.log(`  ✗ ${problem}`)
}
const pass = (what: string) => console.log(`  ✓ ${what}`)

/** A zip as it is laid out, with nothing compressed. No script here reaches a real archive. */
const storedZip = (files: readonly (readonly [string, string])[]) => {
  const number = (size: 2 | 4, value: number) => {
    const bytes = Buffer.alloc(size)
    bytes.writeUIntLE(value, 0, size)
    return bytes
  }
  const locals: Buffer[] = []
  const list: Buffer[] = []
  let at = 0
  for (const [name, text] of files) {
    const [nameBytes, data] = [Buffer.from(name), Buffer.from(text)]
    const shared = Buffer.concat([
      ...[20, 0, 0, 0, 33].map((value) => number(2, value)),
      number(4, crc32(data)),
      number(4, data.length),
      number(4, data.length),
      number(2, nameBytes.length),
      number(2, 0),
    ])
    locals.push(Buffer.from('PK\x03\x04', 'latin1'), shared, nameBytes, data)
    list.push(
      Buffer.from('PK\x01\x02', 'latin1'),
      number(2, 20),
      shared,
      ...[0, 0, 0].map((value) => number(2, value)),
      number(4, 0),
      number(4, at),
      nameBytes,
    )
    at += 30 + nameBytes.length + data.length
  }
  const middle = Buffer.concat(list)
  return Buffer.concat([
    ...locals,
    middle,
    Buffer.from('PK\x05\x06', 'latin1'),
    ...[0, 0, files.length, files.length].map((value) => number(2, value)),
    number(4, middle.length),
    number(4, at),
    number(2, 0),
  ])
}

/** Waits for `ready` to be true, or fails with `what` after `seconds`. */
async function until(what: string, seconds: number, ready: () => Promise<boolean>) {
  const deadline = Date.now() + seconds * 1000
  while (Date.now() < deadline) {
    if (await ready().catch(() => false)) return
    await new Promise((done) => setTimeout(done, 500))
  }
  throw new Error(`${what} did not happen within ${seconds} s`)
}

if (isProduction(BASE_URL)) {
  console.error('Never against production: this signs in with a made-up password.')
  process.exit(1)
}
if (
  !(await fetch(`${BASE_URL}/en`).then(
    (answer) => answer.ok,
    () => false,
  ))
) {
  console.error(`Nothing answers at ${BASE_URL}. Start it first: pnpm build && pnpm serve:test`)
  process.exit(1)
}

console.log('Building the app (debug)…')
const built = spawnSync(
  'cargo',
  ['build', '--manifest-path', 'desktop/Cargo.toml', '--bins', '--example', 'stand_in'],
  { stdio: 'inherit', env: rustEnv() },
)
if (built.status !== 0) process.exit(built.status ?? 1)

// A web view profile of its own, so each run starts signed out, and the installed app's is untouched.
const profile = mkdtempSync(join(tmpdir(), 'shelf-desktop-check-'))
// No script can press the tray's Quit: a development build quits as it does once this file appears.
const quitFile = join(mkdtempSync(join(tmpdir(), 'shelf-desktop-quit-')), 'quit')
// A stand-in for a game's file: a batch file that writes down the folder it was started in, and
// starts a stand-in for the game, which leaves the script behind as a launcher would. A name no
// other program has, so ending it from outside can't end anything else.
const STAND_IN = 'shelf-desktop-check-stand-in.exe'
const game = mkdtempSync(join(tmpdir(), 'shelf-desktop-game-'))
const started = join(game, 'started.txt')
const stubborn = join(game, 'stubborn.txt')
const played = join(game, 'played.txt')
/** Made-up saves, beside the made-up game. */
const saved = join(game, 'saves')
/** A folder of the owner's, as one a cloud client syncs. */
const savePlace = mkdtempSync(join(tmpdir(), 'shelf-desktop-place-'))
copyFileSync(resolve('desktop/target/debug/examples/stand_in.exe'), join(game, STAND_IN))
writeFileSync(
  join(game, 'start.bat'),
  [
    '@echo off',
    'echo %CD%> "%~dp0started.txt"',
    `if exist "%~dp0played.txt" (start "" "%~dp0${STAND_IN}" --played) else if exist "%~dp0stubborn.txt" (start "" "%~dp0${STAND_IN}" --ignore-close) else (start "" "%~dp0${STAND_IN}")`,
    '',
  ].join('\r\n'),
)
/** Ends the stand-in from outside, as closing a game any other way would. */
const endStandIn = () =>
  spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      'Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq $env:SHELF_CHECK_STAND_IN } | ForEach-Object { Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }',
    ],
    { stdio: 'ignore', env: { ...process.env, SHELF_CHECK_STAND_IN: join(game, STAND_IN) } },
  )
const downloaded = mkdtempSync(join(tmpdir(), 'shelf-desktop-downloads-'))
/** A stand-in for Real-Debrid, so a check never reaches the real one. */
const debridFiles = { 'setup.bin': randomBytes(64 * 1024), 'data/more.bin': randomBytes(32 * 1024) }
const debridSecret = 'made-up-real-debrid-token'
const debridAsked: string[] = []
let debridStep = 0
const debrid = createServer((request, response) => {
  const { port } = debrid.address() as AddressInfo
  const path = request.url ?? ''
  debridAsked.push(`${request.method} ${path}`)
  const json = (status: number, body: unknown) => {
    response.statusCode = status
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify(body))
  }
  const names = Object.keys(debridFiles) as (keyof typeof debridFiles)[]
  if (path.startsWith('/oauth/v2/device/code')) {
    json(200, {
      device_code: 'MADE-UP-DEVICE',
      user_code: 'MADEUP12',
      interval: 1,
      expires_in: 600,
      verification_url: 'https://real-debrid.com/device',
    })
  } else if (path.startsWith('/oauth/v2/device/credentials')) {
    json(200, { client_id: 'made-up-client', client_secret: 'made-up-secret' })
  } else if (path.startsWith('/oauth/v2/token')) {
    json(200, { access_token: debridSecret, refresh_token: 'made-up-refresh', expires_in: 3600 })
  } else if (path === '/rest/1.0/user') {
    json(200, { username: 'made-up', type: 'premium', expiration: '2027-01-01T00:00:00.000Z' })
  } else if (path === '/rest/1.0/disable_access_token') {
    response.statusCode = 204
    response.end()
  } else if (path.startsWith('/rest/1.0/torrents?')) {
    json(200, [])
  } else if (path === '/rest/1.0/torrents/addMagnet') {
    json(201, { id: 'MADE-UP-TORRENT' })
  } else if (path.startsWith('/rest/1.0/torrents/selectFiles/')) {
    response.statusCode = 204
    response.end()
  } else if (path.startsWith('/rest/1.0/torrents/info/')) {
    const status = ['waiting_files_selection', 'downloading', 'downloading', 'downloaded'][
      Math.min(debridStep++, 3)
    ]
    json(200, {
      status,
      progress: status === 'downloaded' ? 100 : 40,
      files: names.map((name, id) => ({
        id,
        path: `/${name}`,
        bytes: debridFiles[name].length,
        selected: 1,
      })),
      links: names.map((name) => `https://host.example/${name}`),
    })
  } else if (path === '/rest/1.0/unrestrict/link') {
    let body = ''
    request.on('data', (chunk: Buffer) => (body += chunk.toString()))
    request.on('end', () => {
      const link = new URLSearchParams(body).get('link') ?? ''
      const name = names.find((each) => link.endsWith(each))
      if (!name) return json(503, { error: 'hoster_unsupported', error_code: 16 })
      json(200, {
        filename: name,
        filesize: debridFiles[name].length,
        download: `http://127.0.0.1:${port}/files/${name}`,
      })
    })
  } else if (path.startsWith('/files/')) {
    const name = names.find((each) => path.endsWith(each))
    response.setHeader('content-type', 'application/octet-stream')
    response.end(name ? debridFiles[name] : '')
  } else {
    json(404, { error: 'unknown_ressource', error_code: 7 })
  }
})
await new Promise<void>((listening) => debrid.listen(0, '127.0.0.1', listening))

/**
 * A stand-in for OneDrive (ADR 008, phase 5), as far as Shelf uses it: Microsoft's sign-in, which sends
 * the app straight back with a code, and Graph's app folder. The app's debug build asks for the sign-in
 * page itself (`SHELF_CLOUD_STAND_IN`), so no browser opens and no real account is touched.
 */
const cloudFiles = new Map<string, Buffer>()
const cloudUploads = new Map<string, { at: string; bytes: Buffer[] }>()
const cloudToken = 'made-up-cloud-token'
const cloud = createServer((request, response) => {
  const { port } = cloud.address() as AddressInfo
  const base = `http://127.0.0.1:${port}/onedrive`
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${port}`)
  const path = decodeURIComponent(url.pathname).replace(/^\/onedrive/, '')
  const body: Buffer[] = []
  request.on('data', (chunk: Buffer) => body.push(chunk))
  request.on('end', () => {
    const json = (status: number, value: unknown) => {
      response.statusCode = status
      response.setHeader('content-type', 'application/json')
      response.end(JSON.stringify(value))
    }
    if (path === '/common/oauth2/v2.0/authorize') {
      const back = new URL(url.searchParams.get('redirect_uri') ?? '')
      back.searchParams.set('code', 'made-up-code')
      back.searchParams.set('state', url.searchParams.get('state') ?? '')
      response.statusCode = 302
      response.setHeader('location', back.toString())
      return response.end()
    }
    if (path === '/common/oauth2/v2.0/token') {
      const claims = Buffer.from(JSON.stringify({ preferred_username: 'someone@example.com' }))
      return json(200, {
        access_token: cloudToken,
        refresh_token: 'made-up-refresh',
        expires_in: 3600,
        id_token: `h.${claims.toString('base64url')}.s`,
      })
    }
    const session = path.match(/^\/session\/(.+)$/)?.[1]
    if (session) {
      const upload = cloudUploads.get(session)
      if (!upload) return json(404, {})
      upload.bytes.push(Buffer.concat(body))
      const total = Number(request.headers['content-range']?.split('/')[1])
      const whole = Buffer.concat(upload.bytes)
      if (whole.length < total) return json(202, {})
      cloudFiles.set(upload.at, whole)
      cloudUploads.delete(session)
      return json(201, {})
    }
    if (request.headers.authorization !== `Bearer ${cloudToken}`) return json(401, {})
    const at = path.match(/^\/v1\.0\/me\/drive\/special\/approot:\/(.+?):?(\/[a-zA-Z]+)?$/)
    if (!at) return json(404, {})
    const [, item, action] = at
    if (action === '/children') {
      const inIt = [...cloudFiles].filter(([name]) => name.startsWith(`${item}/`))
      if (inIt.length === 0) return json(404, { error: { code: 'itemNotFound' } })
      return json(200, {
        value: inIt.map(([name, bytes]) => ({
          name: name.slice(item!.length + 1),
          size: bytes.length,
          file: {},
        })),
      })
    }
    if (action === '/createUploadSession') {
      const id = randomBytes(8).toString('hex')
      cloudUploads.set(id, { at: item!, bytes: [] })
      return json(200, { uploadUrl: `${base}/session/${id}` })
    }
    if (action === '/content' && cloudFiles.has(item!)) {
      response.setHeader('content-type', 'application/octet-stream')
      return response.end(cloudFiles.get(item!))
    }
    if (request.method === 'DELETE') {
      cloudFiles.delete(item!)
      response.statusCode = 204
      return response.end()
    }
    json(404, { error: { code: 'itemNotFound' } })
  })
})
await new Promise<void>((listening) => cloud.listen(0, '127.0.0.1', listening))
/** Where Windows has an app's window and the page in it, in physical pixels: the page can't tell. */
const windowOf = (pid?: number) => {
  const script = `
Add-Type @'
using System; using System.Runtime.InteropServices;
public class Main {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct Point { public int X, Y; }
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr window, out Rect rect);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr window, ref Point point);
}
'@
[void][Main]::SetProcessDpiAwarenessContext([IntPtr](-4))
$window = (Get-Process -Id ${pid}).MainWindowHandle
$rect = New-Object Main+Rect; $page = New-Object Main+Point
[void][Main]::GetWindowRect($window, [ref]$rect); [void][Main]::ClientToScreen($window, [ref]$page)
@{ left = $rect.Left; top = $rect.Top; pageLeft = $page.X; pageTop = $page.Y } | ConvertTo-Json -Compress`
  const encoded = Buffer.from(script, 'utf16le').toString('base64')
  const { stdout } = spawnSync('powershell.exe', ['-NoProfile', '-EncodedCommand', encoded], {
    encoding: 'utf8',
  })
  try {
    return JSON.parse(stdout.trim()) as Record<'left' | 'top' | 'pageLeft' | 'pageTop', number>
  } catch {
    return undefined
  }
}
/** The archives in the stand-in's OneDrive. */
const inOneDrive = () => [...cloudFiles.keys()].filter((name) => name.endsWith('.zip')).length
const app = spawn(resolve('desktop/target/debug/shelf-desktop.exe'), [], {
  env: {
    ...process.env,
    SHELF_URL: BASE_URL,
    SHELF_DATA_DIR: profile,
    SHELF_PICK: join(game, 'start.bat'),
    SHELF_PICK_FOLDER: downloaded,
    SHELF_PICK_SOURCE: resolve('fixtures/sources/hydra-format.json'),
    SHELF_PICK_SAVES: saved,
    SHELF_PICK_SAVE_PLACE: savePlace,
    SHELF_SAVE_MANIFEST: `file:${resolve('fixtures/saves/manifest.yaml')}`,
    SHELF_REAL_DEBRID: `http://127.0.0.1:${(debrid.address() as AddressInfo).port}`,
    SHELF_CLOUD_STAND_IN: `http://127.0.0.1:${(cloud.address() as AddressInfo).port}`,
    SHELF_ONEDRIVE_CLIENT_ID: 'made-up-client',
    SHELF_REOPEN_AFTER: '5',
    SHELF_QUIT_ON: quitFile,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`,
  },
  stdio: 'inherit',
})
/** The app opened again after Quit, on the same profile. */
let reopened: ReturnType<typeof spawn> | undefined

let plain: Browser | undefined
let exitCode = 0
try {
  await until(
    'the app’s web view opening its debugging port',
    60,
    async () => (await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok,
  )
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`)
  const pageOfApp = async () =>
    browser
      .contexts()
      .flatMap((context) => context.pages())
      .find((page) => page.url().startsWith(BASE_URL))
  await until('the app opening Save State', 30, async () => (await pageOfApp()) !== undefined)
  const shelf = (await pageOfApp())!
  // The splash opened Shelf in the main window, and goes once Shelf is there (ADR 005, section 9).
  const splashOf = (connected: Browser) =>
    connected
      .contexts()
      .flatMap((context) => context.pages())
      .find((page) => page.url().includes('tauri.localhost'))
  await until('the splash closing once Save State is there', 20, async () => !splashOf(browser))
  /** A picture of the app's page, when a person asked for them. */
  const shot = async (name: string) => {
    if (SHOTS) await shelf.screenshot({ path: join(SHOTS, `${name.replace(/[^\w-]+/g, '_')}.png`) })
  }
  const errors: string[] = []
  shelf.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${shelf.url()}: ${message.text()}`)
  })
  shelf.on('pageerror', (error) => errors.push(`${shelf.url()}: ${error.message}`))

  console.log('\nThe app')
  pass(`opened ${BASE_URL}, and the splash went`)
  // Nobody is signed in on this fresh profile (spec 7.7).
  if (new URL(shelf.url()).pathname.endsWith('/welcome')) pass('starts at the welcome, signed out')
  else fail(`signed out, it started at ${shelf.url()}`)
  await shot('welcome')

  const info = await shelf.evaluate(async () => {
    const tauri = (
      window as unknown as {
        __TAURI__?: { core: { invoke: (command: string) => Promise<unknown> } }
      }
    ).__TAURI__
    return tauri ? await tauri.core.invoke('desktop_info') : undefined
  })
  if (info && typeof (info as { version?: unknown }).version === 'string')
    pass(`its bridge answers Save State's page (version ${(info as { version: string }).version})`)
  else fail('its bridge did not answer Save State’s page')

  // The window has no Windows bar: Shelf's header is the bar, with the window's controls.
  // In English, whatever Windows' language, so the controls are found by their English names.
  await shelf.goto(`${BASE_URL}/en`)
  await until('the landing page giving way to the welcome', 15, async () =>
    shelf.url().endsWith('/en/welcome'),
  )
  pass('the landing page gives way to the welcome')
  // What makes the header the bar is fetched once the page runs, in that window only.
  await shelf
    .waitForFunction(() => document.querySelector('header[data-tauri-drag-region]'), null, {
      timeout: 10_000,
    })
    .catch(() => {})
  const bar = await shelf.evaluate(() => ({
    frameless: document.documentElement.getAttribute('data-window'),
    drag: document.querySelector('header')?.getAttribute('data-tauri-drag-region'),
  }))
  const control = (name: string) =>
    shelf.locator('header').getByRole('button', { name, exact: true })
  const shown = await Promise.all(
    ['Minimize', 'Maximize', 'Close'].map((name) => control(name).isVisible()),
  )
  if (bar.frameless === 'frameless' && bar.drag === 'deep' && shown.every(Boolean))
    pass('its header is the window’s bar, with minimize, maximize and close')
  else fail(`its header is not the window’s bar: ${JSON.stringify({ ...bar, shown })}`)
  await shot('header')
  await control('Maximize').click()
  await control('Restore').waitFor({ timeout: 5_000 })
  await control('Restore').click()
  await control('Maximize').waitFor({ timeout: 5_000 })
  pass('maximizes and restores from its header')

  // A link to a new tab goes through the window's own rules (`on_new_window`, then the browser).
  // Nothing of the page may take it first, as the opener plugin's script did, asking for a
  // permission no page here has, so that a store's link did nothing. Stopped here, after the
  // page's own listeners: this checks the click and opens nothing.
  const taken = await shelf.evaluate((href) => {
    const link = document.createElement('a')
    link.href = href
    link.target = '_blank'
    document.body.append(link)
    let prevented = true
    window.addEventListener(
      'click',
      (event) => {
        prevented = event.defaultPrevented
        event.preventDefault()
      },
      { once: true },
    )
    link.click()
    link.remove()
    return prevented
  }, `${BASE_URL}/en`)
  if (taken) fail('something in the page took a link to a new tab before the window could')
  else pass('leaves a link to a new tab to the window’s rules')

  const size = await shelf.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }))
  plain = await chromium.launch()
  const context = await plain.newContext({ viewport: size, locale: 'en-US' })
  const browserPage = await context.newPage()
  // Counts that count up as they appear would be read halfway: both read the calm version.
  for (const page of [shelf, browserPage]) await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const page of [shelf, browserPage]) await askEveryTime(page)

  for (const page of [shelf, browserPage]) await signIn(page)
  pass('signed in as the made-up owner')

  console.log(`\nEach page, beside a plain Chromium at ${size.width} by ${size.height}`)
  for (const path of PAGES) {
    const [inApp, inBrowser] = await Promise.all([
      readPage(shelf, path),
      readPage(browserPage, path),
    ])
    if (inApp === inBrowser) pass(`${path} reads the same (${inApp.length} characters)`)
    else fail(`${path} reads differently:\n${difference(inApp, inBrowser)}`)
    await shot(path)
  }

  // Maximized on a wide screen the filters stand beside the library (spec 12, issue #62). The
  // window opens at 1280, where they do not, so the library is read again maximized. The
  // window's controls are found by their English names, so from an English page.
  const inEnglish = async () => {
    await shelf.goto(`${BASE_URL}/en`)
    await shelf
      .waitForFunction(() => document.querySelector('header[data-tauri-drag-region]'), null, {
        timeout: 10_000,
      })
      .catch(() => {})
  }
  await inEnglish()
  await control('Maximize').click()
  await control('Restore').waitFor({ timeout: 5_000 })
  const wide = await shelf.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    beside: window.matchMedia('(width >= 96rem)').matches,
  }))
  await browserPage.setViewportSize({ width: wide.width, height: wide.height })
  console.log(`\nMaximized, beside a plain Chromium at ${wide.width} by ${wide.height}`)
  for (const path of WIDE_PAGES) {
    const [inApp, inBrowser] = await Promise.all([
      readPage(shelf, path),
      readPage(browserPage, path),
    ])
    if (inApp === inBrowser) pass(`${path} reads the same (${inApp.length} characters)`)
    else fail(`${path} reads differently:\n${difference(inApp, inBrowser)}`)
    const column = shelf.locator('#library-filters')
    const drawn = (await column.isVisible()) && (await column.locator('details').count()) > 0
    if (wide.beside === drawn)
      pass(drawn ? 'its filters stand beside it' : 'its filters stay in their dialog')
    else fail(`its filters ${drawn ? 'stand' : 'do not stand'} beside it at ${wide.width} pixels`)
    await shot(`maximized${path}`)
  }
  if (!wide.beside) console.log('  (This screen is too narrow for the filters beside the library.)')
  await inEnglish()
  await control('Restore').click()
  await control('Maximize').waitFor({ timeout: 5_000 })

  console.log('\nLinking Steam (the test double)')
  await shelf.goto(`${BASE_URL}/api/v1/me/platforms/steam/connect?locale=en`)
  await until('coming back from Steam', 20, async () =>
    /\/en\/settings\/platforms/.test(shelf.url()),
  )
  pass(`came back to ${new URL(shelf.url()).pathname}, in the app`)

  console.log('\nSettings, in the app')
  // Shelf for Windows' own pages (issue 152): drawn in the app, and only said to be its in a browser.
  await shelf.goto(`${BASE_URL}/en/settings/app`)
  const starting = shelf.getByRole('switch', {
    name: 'Start Save State for Windows in the tray when Windows starts',
  })
  await starting.waitFor({ timeout: 20_000 })
  // A development build never writes to the registry: the switch is there, and may not be changed.
  if (await starting.isDisabled())
    pass('shows starting with Windows, which a debug build may not change')
  else fail('a debug build offers to change starting with Windows')
  // A development build finds nothing newer, and talks to no one: the look itself is what is seen.
  await shelf.getByRole('button', { name: 'Check for updates' }).click()
  await shelf.getByText('You have the newest version.').waitFor({ timeout: 10_000 })
  pass('looks for a newer version when asked, and says this is the newest')
  await shot('settings-app')
  await browserPage.goto(`${BASE_URL}/en/settings/app`)
  if (
    await browserPage.getByRole('heading', { name: 'Part of Save State for Windows' }).isVisible()
  )
    pass('a browser is told the page is Save State for Windows’')
  else fail('a browser opening the app’s page is not told whose it is')

  console.log('\nPlay, from a file')
  await shelf.goto(`${BASE_URL}/en/u/sample/game/bloodborne`)
  await shelf.getByRole('button', { name: 'Choose the game’s file' }).click()
  await shelf.getByRole('button', { name: 'Play', exact: true }).click()
  await until('the file starting', 15, async () => existsSync(started))
  const folder = readFileSync(started, 'utf8').trim()
  if (folder.toLowerCase() === game.toLowerCase()) pass(`started the file, in its own folder`)
  else fail(`started the file in ${folder}, not in its own folder, ${game}`)

  console.log('\nPlay turns to Stop')
  const button = (name: string) => shelf.getByRole('button', { name, exact: true })
  await button('Stop').waitFor({ timeout: 15_000 })
  pass('Stop shows once the game runs, the script that started it having left')
  await shot('stop')
  await button('Stop').click()
  await button('Play').waitFor({ timeout: 15_000 })
  pass('Stop asked it to close, and Play came back once it had gone')

  await button('Play').click()
  await button('Stop').waitFor({ timeout: 15_000 })
  endStandIn()
  await button('Play').waitFor({ timeout: 15_000 })
  pass('closing it from outside brings Play back')

  writeFileSync(stubborn, '')
  await button('Play').click()
  await button('Stop').waitFor({ timeout: 15_000 })
  await button('Stop').click()
  await button('Stopping…').waitFor({ timeout: 5_000 })
  await button('Force stop').waitFor({ timeout: 30_000 })
  pass('a game that doesn’t answer stays Stopping…, then offers Force stop')
  await shot('force-stop')
  await button('Force stop').click()
  const question = shelf.getByRole('alertdialog')
  await question.waitFor({ timeout: 5_000 })
  await shot('force-stop-question')
  await question.getByRole('button', { name: 'Force stop', exact: true }).click()
  await button('Play').waitFor({ timeout: 15_000 })
  pass('Force stop, once answered, ends it, and Play comes back')
  rmSync(stubborn)

  console.log('\nCounting what is played')
  // The stand-in takes the focus for a few seconds here, and touches a key nothing uses. The page
  // may send what was counted the moment it has ended, so it is read on its way to Shelf.
  const unsent = () =>
    shelf.evaluate(async () => {
      const tauri = (
        window as unknown as {
          __TAURI__: { core: { invoke: (command: string) => Promise<unknown> } }
        }
      ).__TAURI__
      return (await tauri.core.invoke('play_sessions')) as unknown[]
    })
  type Sent = { sessions: { id: string; game: object; seconds: number }[] }
  let sent: Sent | undefined
  let kept: string[] = []
  shelf.on('response', (response) => {
    if (!response.url().endsWith('/api/v1/me/play/sessions')) return
    sent = response.request().postDataJSON() as Sent
    void response.json().then((answer: { kept: string[] }) => (kept = answer.kept))
  })
  writeFileSync(played, '')
  await button('Play').click()
  await button('Stop').waitFor({ timeout: 15_000 })
  await new Promise((done) => setTimeout(done, 20_000))
  await button('Stop').click()
  await button('Play').waitFor({ timeout: 15_000 })
  rmSync(played)
  await until('the page sending what was counted', 90, async () => {
    await shelf.evaluate(() => window.dispatchEvent(new Event('focus')))
    return kept.length > 0 && (await unsent()).length === 0
  }).catch(() => fail(`what was counted did not reach Save State: ${JSON.stringify(sent)}`))
  const session = sent?.sessions[0]
  if (session && 'entry' in session.game && session.seconds > 0 && kept.includes(session.id))
    pass(`counted ${session.seconds} s of the game in front, and Save State kept it`)
  else fail(`counted ${JSON.stringify(sent)}, and Save State kept ${JSON.stringify(kept)}`)

  console.log('\nSaves, on this computer (ADR 008)')
  // The list doesn't know the game, so its folder is added by hand, as a person would.
  mkdirSync(saved, { recursive: true })
  writeFileSync(join(saved, 'slot1.sav'), 'chapter one')
  await shelf.goto(`${BASE_URL}/en/u/sample/game/bloodborne`)
  await shelf.getByRole('button', { name: 'Ways to play' }).click()
  await shelf.getByRole('menuitem', { name: 'Saves' }).click()
  const savesPanel = shelf.getByRole('dialog', { name: 'Saves for Bloodborne' })
  await savesPanel.getByText(/doesn’t say where this game saves/).waitFor({ timeout: 30_000 })
  await savesPanel.getByRole('button', { name: 'Add a folder' }).click()
  await savesPanel.getByText(/^1 file · /).waitFor({ timeout: 15_000 })
  await savesPanel.getByRole('switch', { name: 'Back up this game’s saves' }).click()
  // Said first, with when and where: on this computer alone, as no place is chosen yet.
  await savesPanel.getByText(/^Backed up .+, on this computer only\.$/).waitFor({ timeout: 15_000 })
  pass('finds the folder added, and makes a first backup once turned on')
  writeFileSync(join(saved, 'slot1.sav'), 'chapter two')
  await savesPanel.getByRole('button', { name: 'Back up now' }).click()
  await savesPanel.getByText('Backed up.').waitFor({ timeout: 15_000 })
  const snapshots = savesPanel.locator('ol > li')
  if ((await snapshots.count()) === 2) pass('backs up what changed, keeping the first')
  else fail(`has ${await snapshots.count()} backups in its history after two`)
  await snapshots.nth(1).getByRole('button', { name: 'Restore' }).click()
  // Asked in the row, as the dialog stays the only layer (ADR 009).
  if ((await shelf.getByRole('alertdialog').count()) > 0) fail('restoring asked in a second dialog')
  await snapshots.nth(1).getByRole('group').getByRole('button', { name: 'Restore' }).click()
  await savesPanel.getByText(/Put back the saves from/).waitFor({ timeout: 15_000 })
  if (readFileSync(join(saved, 'slot1.sav'), 'utf8') === 'chapter one')
    pass('restores the first, and it becomes the latest')
  else fail('restored, and the save is not the first snapshot’s')
  await shot('saves')
  await shelf.keyboard.press('Escape')
  // Once on, their state stands beside Play, as Steam's Cloud status does (ADR 009, decision 5).
  await shelf
    .getByRole('button', { name: /^Saves: This computer · / })
    .waitFor({ timeout: 15_000 })
    .then(() => pass('beside Play, their state in a few words, once they are on'))
    .catch(() => fail('nothing beside Play says where the saves are'))
  await shelf.goto(`${BASE_URL}/en/settings/saves`)
  const keptField = shelf.getByRole('textbox', { name: 'Backups kept per game' })
  await keptField.waitFor({ timeout: 20_000 })
  if ((await keptField.inputValue()) === '20') pass('Settings shows the backups kept per game')
  else fail(`Settings shows ${await keptField.inputValue()} backups kept per game`)
  await shelf.getByRole('button', { name: 'Choose a folder' }).click()
  await shelf
    .getByText(/Those made on this computer were copied there too/)
    .waitFor({ timeout: 15_000 })
  const copied = readdirSync(join(savePlace, 'Shelf saves'), { recursive: true }).filter((name) =>
    String(name).endsWith('.zip'),
  )
  if (copied.length >= 3)
    pass(`chose a folder, and this computer's ${copied.length} snapshots went there`)
  else fail(`chose a folder, and ${copied.length} snapshots went there`)

  console.log('\nSaves, by themselves (ADR 008, phase 4)')
  const inPlace = () =>
    readdirSync(join(savePlace, 'Shelf saves'), { recursive: true }).filter((name) =>
      String(name).endsWith('.zip'),
    ).length
  // Changed with the game closed, as a game started from a shortcut leaves them: Play backs them up first.
  writeFileSync(join(saved, 'slot1.sav'), 'chapter three')
  await shelf.goto(`${BASE_URL}/en/u/sample/game/bloodborne`)
  const beforePlay = inPlace()
  writeFileSync(played, '')
  await button('Play').click()
  await button('Stop').waitFor({ timeout: 30_000 })
  if (inPlace() === beforePlay + 1) pass('Play backed up what changed before the game started')
  else fail(`Play left ${inPlace() - beforePlay} new snapshots before the game started`)
  // Changed while it runs, in front: once it has closed, a snapshot is made with no one asking.
  writeFileSync(join(saved, 'slot1.sav'), 'chapter four')
  await new Promise((done) => setTimeout(done, 8_000))
  await button('Stop').click()
  await button('Play').waitFor({ timeout: 15_000 })
  rmSync(played)
  await until('a snapshot after the session', 30, async () => inPlace() === beforePlay + 2)
    .then(() => pass('backed up the saves once the game had closed'))
    .catch(() => fail(`made ${inPlace() - beforePlay - 1} snapshots after the session`))

  console.log('\nSaves through OneDrive, a stand-in (ADR 008, phase 5)')
  await shelf.goto(`${BASE_URL}/en/settings/saves`)
  const inFolder = inPlace()
  await shelf.getByRole('button', { name: 'Sign in to OneDrive' }).click()
  await shelf
    .getByText('Signed in. Backups go to OneDrive now', { exact: false })
    .waitFor({ timeout: 30_000 })
  if ((await shelf.locator('li[aria-current]').innerText()).includes('someone@example.com'))
    pass('signed in on the service’s page and came back, OneDrive in use, its account named')
  else fail('signed in, and OneDrive isn’t the place in use with its account')
  await until('this computer’s history reaching OneDrive', 30, async () => inOneDrive() >= inFolder)
    .then(() => pass(`took this computer's ${inOneDrive()} snapshots along to OneDrive`))
    .catch(() => fail(`${inOneDrive()} of ${inFolder} snapshots reached OneDrive`))
  // Changed with the game closed: Play backs them up first, into OneDrive.
  writeFileSync(join(saved, 'slot1.sav'), 'chapter five')
  const beforeCloudPlay = inOneDrive()
  await shelf.goto(`${BASE_URL}/en/u/sample/game/bloodborne`)
  await button('Play').click()
  await button('Stop').waitFor({ timeout: 30_000 })
  if (inOneDrive() === beforeCloudPlay + 1) pass('Play backed up what changed into OneDrive')
  else fail(`Play sent ${inOneDrive() - beforeCloudPlay} snapshots to OneDrive`)
  await button('Stop').click()
  await button('Play').waitFor({ timeout: 15_000 })
  await shelf.goto(`${BASE_URL}/en/settings/saves`)
  await shelf.locator('li[aria-current]').getByRole('button', { name: 'Sign out' }).click()
  await shelf
    .getByText('Signed out of OneDrive on this computer.', { exact: false })
    .waitFor({ timeout: 15_000 })
  if ((await shelf.locator('li[aria-current]').innerText()).includes('This computer only'))
    pass('signing out here leaves OneDrive as it is, and this computer alone again')
  else fail('signed out, and this computer alone isn’t the place in use')

  console.log('\nReady to play')
  // Bloodborne has a file now. What else is ready comes from this computer's own Steam, read,
  // never opened: the count is checked against the whole shelf, not against a number.
  await shelf.goto(`${BASE_URL}/en/u/sample?view=list`)
  const counted = async () =>
    Number(
      (await shelf.locator('main').innerText())
        .match(/([\d,]+)\s*games/i)?.[1]
        ?.replace(/,/g, '') ?? Number.NaN,
    )
  const ready = shelf.getByRole('button', { name: 'Ready to play' })
  await ready.waitFor({ timeout: 10_000 })
  const whole = await counted()
  await ready.click()
  await shelf
    .locator('main')
    .getByText('Bloodborne', { exact: true })
    .first()
    .waitFor({ timeout: 10_000 })
    .catch(async (error: unknown) => {
      await shot('ready-to-play')
      throw error
    })
  const left = await counted()
  if (left >= 1 && left < whole) pass(`leaves ${left} of ${whole} games, Bloodborne among them`)
  else fail(`Ready to play left ${left} of ${whole} games`)
  await shot('ready-to-play')
  await ready.click()

  await shelf.goto(`${BASE_URL}/en/u/sample/game/bloodborne`)
  await shelf.getByRole('button', { name: 'Ways to play' }).click()
  await shelf
    .getByRole('menuitem', { name: 'Forget the file' })
    .click()
    .catch(async (error: unknown) => {
      await shot('ways-to-play')
      throw error
    })
  await shelf.getByRole('button', { name: 'Choose the game’s file' }).waitFor({ timeout: 10_000 })
  pass('forgot it, and asks for the file again')

  console.log('\nPlay, through Steam (read, never followed)')
  // Linked, then synced, from the app's own page: Skyrim comes from the made-up Steam account.
  await shelf.evaluate(async () => {
    let body: object = { read: true }
    for (let step = 0; step < 20; step++) {
      const answer = await fetch('/api/v1/me/platforms/steam/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const { remaining } = (await answer.json()) as { remaining?: number }
      if (!remaining) return
      body = {}
    }
  })
  await shelf.goto(`${BASE_URL}/en/u/sample/game/the-elder-scrolls-v-skyrim`)
  const steam = shelf.locator('[data-play] a[href^="steam://"]')
  await steam.waitFor({ timeout: 10_000 })
  pass(`Skyrim offers “${await steam.textContent()}”, to ${await steam.getAttribute('href')}`)

  console.log('\nDownload sources (ADR 007), a made-up one on this computer')
  const guardedAsks: string[] = []
  const madeUpLargeSource = JSON.stringify({
    name: 'Made-up large source',
    downloads: Array.from({ length: 60_000 }, (_, at) => ({
      title: `Made-up download ${at}`,
      uris: [`magnet:?xt=urn:btih:${at.toString(16).padStart(40, '0')}&tr=${'x'.repeat(200)}`],
      uploadDate: '2026-01-01T00:00:00.000Z',
      fileSize: '1 GB',
    })),
  })
  // A made-up archive, as a zip is laid out, holding what could be started and what couldn't.
  const madeUpArchive = storedZip([
    ['Made-up Game/bin/made-up.exe', 'not a program: the words alone'],
    ['Made-up Game/data.txt', 'made-up data'],
  ])
  // Made-up bytes to download, sent in two goes: the second waits for a request that continues.
  const madeUpFile = randomBytes(4 * 1024 * 1024)
  const half = madeUpFile.length / 2
  const ranges: string[] = []
  let slowLeft = false
  const source = createServer((request, response) => {
    const { port } = source.address() as AddressInfo
    if (request.url === '/source.json') {
      response.setHeader('content-type', 'application/json')
      response.end(readFileSync('fixtures/sources/hydra-format.json'))
    } else if (request.url === '/with-files.json') {
      response.setHeader('content-type', 'application/json')
      const at = `http://127.0.0.1:${port}`
      response.end(
        JSON.stringify({
          name: 'Made-up files',
          downloads: [
            { title: 'Bloodborne, a made-up file', uris: [`${at}/made-up.bin`], fileSize: '4 MB' },
            { title: 'Bloodborne, a made-up page', uris: [`${at}/page.html`], fileSize: '1 GB' },
            { title: 'Bloodborne, a made-up archive', uris: [`${at}/made-up-archive.zip`] },
            {
              title: 'Bloodborne, a made-up magnet',
              uris: ['magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567'],
            },
            { title: 'Something else', uris: [`${at}/made-up.bin`] },
          ],
        }),
      )
    } else if (request.url === '/slow.json') {
      // Some of it, and then nothing: slow for as long as someone waits.
      response.setHeader('content-length', 3_000_000)
      response.write('{"name": "Made-up slow source",'.padEnd(100_000))
      response.on('close', () => (slowLeft = true))
    } else if (request.url === '/asks-a-browser.json') {
      // As an address behind a browser check: the app is turned away, and a window passes by itself here,
      // where a real one would have the person answer. Large, as a real list is.
      guardedAsks.push(request.headers['user-agent'] ?? '')
      if (request.headers.cookie?.includes('made-up-pass=1')) {
        response.setHeader('content-type', 'application/json')
        response.end(madeUpLargeSource)
      } else {
        response.statusCode = 403
        response.setHeader('content-type', 'text/html')
        response.end(
          '<!doctype html><script>document.cookie = "made-up-pass=1"; location.reload()</script>',
        )
      }
    } else if (request.url === '/made-up-archive.zip') {
      response.setHeader('content-type', 'application/zip')
      response.end(madeUpArchive)
    } else if (request.url === '/made-up.bin') {
      response.setHeader('etag', '"made-up"')
      const range = request.headers.range
      if (range) {
        ranges.push(range)
        const from = Number(/bytes=(\d+)-/.exec(range)?.[1] ?? 0)
        response.statusCode = 206
        response.setHeader(
          'content-range',
          `bytes ${from}-${madeUpFile.length - 1}/${madeUpFile.length}`,
        )
        response.end(madeUpFile.subarray(from))
      } else {
        // The first half, and the connection held open: Pause has something to stop.
        response.setHeader('content-length', madeUpFile.length)
        response.write(madeUpFile.subarray(0, half))
      }
    } else {
      response.setHeader('content-type', 'text/html')
      response.end('<html>not a source</html>')
    }
  })
  await new Promise<void>((listening) => source.listen(0, '127.0.0.1', listening))
  try {
    const { port } = source.address() as AddressInfo
    await shelf.goto(`${BASE_URL}/en/settings/download-sources`)
    const field = shelf.getByLabel('Source address')
    await field.waitFor({ timeout: 20_000 })
    const add = shelf.getByRole('button', { name: 'Add source' })
    await field.fill(`http://127.0.0.1:${port}/page.html`)
    await add.click()
    await shelf.getByText('That address has no source').waitFor({ timeout: 15_000 })
    pass('says a page is not a source, and adds nothing')
    await field.fill(`http://127.0.0.1:${port}/source.json`)
    await add.click()
    const card = shelf.locator('article').filter({ hasText: 'Made-up source' })
    await card.waitFor({ timeout: 15_000 })
    const words = (await card.innerText()).replace(/\s+/g, ' ')
    if (/3 downloads/.test(words) && /5 left out/.test(words))
      pass('reads a source: 3 downloads, 5 left out')
    else fail(`the source's card said: ${words}`)
    await shot('download-sources')
    await shelf.reload()
    await card.waitFor({ timeout: 20_000 })
    pass('is still there after the page is opened again')
    await card.getByRole('button', { name: 'Read again' }).click()
    await shelf.getByRole('status').getByText('Read Made-up source').waitFor({ timeout: 15_000 })
    pass('reads it again')
    await card.getByRole('button', { name: 'Remove' }).click()
    await shelf.getByRole('button', { name: 'Remove source' }).click()
    await shelf.getByText('No sources yet.').waitFor({ timeout: 10_000 })
    pass('removes it, after asking')

    await field.fill(`http://127.0.0.1:${port}/slow.json`)
    await add.click()
    await shelf
      .getByText(/still sending its list: .* of 2\.9 MB so far/)
      .waitFor({ timeout: 20_000 })
    pass('says how much of a slow source has arrived')
    await shot('download-sources-slow')
    await shelf.getByRole('button', { name: 'Cancel' }).click()
    await shelf.getByRole('status').getByText('Stopped. Nothing was added.').waitFor()
    await until('The slow reading ending', 5, () => Promise.resolve(slowLeft))
    if ((await field.inputValue()).endsWith('/slow.json'))
      pass('Cancel ends the reading, and keeps the address')
    else fail('Cancel lost the address')

    // It stands where Cancel stood, and a press there within half a second is taken for a double click.
    await shelf.waitForTimeout(600)
    await shelf.getByRole('button', { name: 'From a saved file' }).click()
    const saved = shelf.locator('article').filter({ hasText: 'From a file: hydra-format.json' })
    await saved.waitFor({ timeout: 15_000 })
    if (/3 downloads/.test((await saved.innerText()).replace(/\s+/g, ' ')))
      pass('adds a source from a file a person saved, as it reads one from an address')
    else fail(`from a file it said: ${await saved.innerText()}`)
    await saved.getByRole('button', { name: 'Choose the file again' }).click()
    await shelf
      .getByRole('status')
      .getByText(/^Read /)
      .waitFor({ timeout: 15_000 })
    pass('gives it a new list by choosing the file again')
    await saved.getByRole('button', { name: 'Remove' }).click()
    await shelf.getByRole('button', { name: 'Remove source' }).click()
    await saved.waitFor({ state: 'detached', timeout: 10_000 })

    console.log('\nAn address that only answers a browser (ADR 007), made up on this computer')
    await field.fill(`http://127.0.0.1:${port}/asks-a-browser.json`)
    await add.click()
    const guarded = shelf.locator('article').filter({ hasText: 'Made-up large source' })
    await guarded.waitFor({ timeout: 60_000 })
    const guardedText = (await guarded.innerText()).replace(/\s+/g, ' ')
    if (/60,000 downloads/.test(guardedText))
      pass(
        `adding it opens a window, and reads ${Math.round(madeUpLargeSource.length / 1e6)} MB through it`,
      )
    else fail(`through a window it said: ${guardedText}`)
    if (
      guardedAsks[0]?.startsWith('Shelf/') &&
      guardedAsks.some((each) => !each.startsWith('Shelf/'))
    )
      pass('asks by itself first, as itself, and only then through the window')
    else fail(`it was asked by: ${guardedAsks.join(', ')}`)
    await shelf.getByRole('button', { name: 'Read all' }).click()
    await shelf.getByRole('status').getByText('Read 1.').waitFor({ timeout: 60_000 })
    pass('Read all goes through the window too, for the one that needs it')
    await guarded.getByRole('button', { name: 'Remove' }).click()
    await shelf.getByRole('button', { name: 'Remove source' }).click()
    await guarded.waitFor({ state: 'detached', timeout: 10_000 })

    console.log('\nDownloading from a source (ADR 007), made-up bytes on this computer')
    const findADownload = async () => {
      await shelf.getByRole('button', { name: 'Ways to play' }).click()
      await shelf.getByRole('menuitem', { name: 'Find a download' }).click()
    }
    await field.fill(`http://127.0.0.1:${port}/with-files.json`)
    await add.click()
    await shelf.locator('article').filter({ hasText: 'Made-up files' }).waitFor({ timeout: 15_000 })
    await shelf.goto(`${BASE_URL}/en/u/sample/game/bloodborne`)
    // Maximized, as on the owner's TV: one dialog in the middle, and the menu gone (ADR 009).
    await control('Maximize').click()
    await control('Restore').waitFor({ timeout: 5_000 })
    await findADownload()
    const wide = shelf.getByRole('dialog', { name: 'Find a download for Bloodborne' })
    await wide.getByText('Bloodborne, a made-up file').waitFor({ timeout: 15_000 })
    const centered = await wide.evaluate((dialog) => {
      const box = dialog.getBoundingClientRect()
      return Math.abs(box.left + box.width / 2 - innerWidth / 2) <= 2
    })
    if (centered && (await shelf.getByRole('menu').count()) === 0)
      pass('maximized, it opens as one dialog in the middle, and the menu closes')
    else fail('maximized, it did not open as one centered dialog')
    await shot('find-download-wide')
    await shelf.keyboard.press('Escape')
    await wide.waitFor({ state: 'detached', timeout: 5_000 })
    if (
      await shelf
        .getByRole('button', { name: 'Ways to play' })
        .evaluate((more) => more === document.activeElement)
    )
      pass('Escape closes it and hands focus back to the menu’s button')
    else fail('closing it lost the focus')
    await control('Restore').click()
    await control('Maximize').waitFor({ timeout: 5_000 })

    await findADownload()
    const made = shelf.getByRole('button', { name: 'Download Bloodborne, a made-up file' })
    await made.waitFor({ timeout: 15_000 })
    const found = (await shelf.getByRole('dialog').innerText()).replace(/\s+/g, ' ')
    if (/Only by magnet link/.test(found) && !found.includes('Something else'))
      pass('lists what has every word of the game’s name, and says what it can’t download')
    else fail(`finding a download said: ${found}`)
    // Past the dialog's coming in, so the picture is of it and not of what is behind.
    await shelf.waitForTimeout(600)
    await shot('find-download')
    await made.click()
    await shelf.getByRole('status').getByText('On its way').waitFor({ timeout: 15_000 })
    await shelf.getByRole('button', { name: 'Download Bloodborne, a made-up page' }).click()
    await shelf
      .getByRole('button', { name: 'In your downloads: Bloodborne, a made-up page' })
      .waitFor({ timeout: 15_000 })
    pass('puts two in line, in the folder chosen')

    // Past the dialog: it holds focus, and covers the header.
    await shelf.keyboard.press('Escape')
    const toDownloads = shelf.getByRole('banner').getByRole('link', { name: /^Downloads/ })
    await toDownloads.waitFor({ timeout: 15_000 })
    pass('the header has a way to the downloads')
    await toDownloads.click()
    await shelf.waitForURL('**/en/downloads', { timeout: 15_000 })
    pass('and it leads to a page of their own')
    const file = shelf.locator('article').filter({ hasText: 'a made-up file' })
    await file.getByText(/2 MB of 4 MB/).waitFor({ timeout: 20_000 })
    await file.scrollIntoViewIfNeeded()
    await shot('downloading')
    pass('shows how far along it is')
    await file.getByRole('button', { name: 'Pause' }).click()
    await file.getByText(/^Paused/).waitFor({ timeout: 10_000 })
    if (existsSync(join(downloaded, 'made-up.bin.part'))) pass('pauses, and keeps what came')
    else fail('paused with no .part in the folder')
    // The second waits its turn: the first paused, it goes, and it is a page.
    const page = shelf.locator('article').filter({ hasText: 'a made-up page' })
    await page.getByText(/web pages, not files/).waitFor({ timeout: 15_000 })
    pass('says a link that is a web page is no file, and writes nothing')

    await file.getByRole('button', { name: 'Resume' }).click()
    await file.getByText(/Finished/).waitFor({ timeout: 20_000 })
    if (ranges.length === 1 && ranges[0] === `bytes=${half}-`)
      pass('resumes from where it stopped, and doesn’t start over')
    else fail(`resuming asked for ${JSON.stringify(ranges)}`)
    const arrived = readFileSync(join(downloaded, 'made-up.bin'))
    if (arrived.equals(madeUpFile)) pass('ends as the same bytes as the file')
    else fail(`ended with ${arrived.length} bytes of ${madeUpFile.length}, or different ones`)
    if (readdirSync(downloaded).sort().join() === 'made-up.bin') pass('leaves nothing else there')
    else fail(`the folder holds ${readdirSync(downloaded).join(', ')}`)
    const mark = readFileSync(`${join(downloaded, 'made-up.bin')}:Zone.Identifier`, 'utf8')
    if (mark.includes('ZoneId=3')) pass('marks it as from the internet, as a browser does')
    else fail(`its mark says: ${mark}`)
    const offered = await file.getByRole('button').allTextContents()
    if (offered.join() === 'Choose the game’s file,Show in folder,Take off the list')
      pass('offers the picker and the folder, and nothing that starts it')
    else fail(`a finished file offers: ${offered.join(', ')}`)
    await shot('downloaded')

    await page.getByRole('button', { name: 'Cancel' }).click()
    await shelf.getByRole('button', { name: 'Cancel the download' }).click()
    await page.waitFor({ state: 'detached', timeout: 10_000 })
    await file.getByRole('button', { name: 'Take off the list' }).click()
    await file.waitFor({ state: 'detached', timeout: 10_000 })
    if (existsSync(join(downloaded, 'made-up.bin'))) pass('taken off the list, the file stays')
    else fail('taking it off the list deleted the file')

    console.log('\nExtracting (ADR 007), a made-up archive on this computer')
    await shelf.goto(`${BASE_URL}/en/u/sample/game/bloodborne`)
    await findADownload()
    await shelf.getByRole('button', { name: 'Download Bloodborne, a made-up archive' }).click()
    await shelf
      .getByRole('button', { name: 'In your downloads: Bloodborne, a made-up archive' })
      .waitFor({ timeout: 15_000 })
    await shelf.goto(`${BASE_URL}/en/downloads`)
    const packed = shelf.locator('article').filter({ hasText: 'a made-up archive' })
    await packed.getByRole('button', { name: 'Extract' }).click({ timeout: 20_000 })
    await packed.getByText(/^Extracted/).waitFor({ timeout: 20_000 })
    const out = join(downloaded, 'made-up-archive')
    if (
      readFileSync(join(out, 'data.txt'), 'utf8') === 'made-up data' &&
      existsSync(join(out, 'bin', 'made-up.exe'))
    )
      pass('extracts into a folder named for the archive, with the one folder around it all gone')
    else fail(`it came out as ${readdirSync(out).join(', ')}`)
    if (existsSync(join(downloaded, 'made-up-archive.zip'))) pass('the archive stays')
    else fail('extracting took the archive away')
    if (!existsSync(`${out}.part`)) pass('leaves no unfinished folder')
    else fail('an unfinished folder stayed')
    if (
      readFileSync(`${join(out, 'bin', 'made-up.exe')}:Zone.Identifier`, 'utf8').includes(
        'ZoneId=3',
      )
    )
      pass('what could be started keeps the mark of having come from the internet')
    else fail('what could be started lost its mark')
    const next = await packed.getByRole('button').allTextContents()
    if (next.join() === 'Choose the game’s file,Show in folder,Take off the list')
      pass('offers the game’s file through the picker, and nothing that starts it')
    else fail(`extracted, it offers: ${next.join(', ')}`)
    await packed.scrollIntoViewIfNeeded()
    await shot('extracted')
    await packed.getByRole('button', { name: 'Choose the game’s file' }).click()
    await packed.getByText(/is what Play opens now/).waitFor({ timeout: 10_000 })
    pass('the file chosen is the game’s it was looked for from')
    await packed.getByRole('button', { name: 'Take off the list' }).click()
    await packed.waitFor({ state: 'detached', timeout: 10_000 })
    if (existsSync(join(out, 'data.txt'))) pass('taken off the list, what came out stays')
    else fail('taking it off the list deleted what came out')

    console.log('\nThrough Real-Debrid (ADR 007), a stand-in on this computer')
    await shelf.goto(`${BASE_URL}/en/settings/download-services`)
    await shelf.getByRole('button', { name: 'Sign in to Real-Debrid' }).click()
    await shelf.getByText('MADEUP12').waitFor({ timeout: 15_000 })
    const signIn = shelf.getByRole('link', { name: 'Open Real-Debrid’s page' })
    if ((await signIn.getAttribute('href')) === 'https://real-debrid.com/device')
      pass('shows a code, and sends to its own page')
    else fail(`sends to ${await signIn.getAttribute('href')}`)
    await signIn.scrollIntoViewIfNeeded()
    await shot('real-debrid-code')
    await shelf.getByText('Signed in as made-up').waitFor({ timeout: 20_000 })
    pass('moves on by itself once the code is entered')

    await shelf.goto(`${BASE_URL}/en/u/sample/game/bloodborne`)
    await findADownload()
    await shelf
      .getByRole('button', { name: 'Through Real-Debrid: Bloodborne, a made-up magnet' })
      .click()
    await shelf.getByRole('status').getByText('On its way').waitFor({ timeout: 15_000 })
    pass('offers Real-Debrid for what has only a magnet')

    await shelf.goto(`${BASE_URL}/en/downloads`)
    const fetched = shelf.locator('article').filter({ hasText: 'a made-up magnet' })
    await fetched.getByText(/Finished/).waitFor({ timeout: 40_000 })
    const set = join(downloaded, 'Bloodborne, a made-up magnet')
    if (
      readFileSync(join(set, 'setup.bin')).equals(debridFiles['setup.bin']) &&
      readFileSync(join(set, 'data', 'more.bin')).equals(debridFiles['data/more.bin'])
    )
      pass('fetches a torrent’s files into a folder of its own, as the same bytes')
    else fail('the files that arrived are not the ones it had')
    await fetched.scrollIntoViewIfNeeded()
    await shot('real-debrid-done')
    if (debridAsked.filter((line) => line.endsWith('addMagnet')).length === 1)
      pass('puts the magnet on the account once')
    else fail(`asked ${debridAsked.filter((line) => line.endsWith('addMagnet')).length} times`)

    const leaked = await shelf.evaluate(
      (secret) =>
        document.documentElement.outerHTML.includes(secret) ||
        JSON.stringify(localStorage).includes(secret) ||
        JSON.stringify(sessionStorage).includes(secret) ||
        document.cookie.includes(secret),
      debridSecret,
    )
    if (leaked) fail('a page holds the Real-Debrid token')
    else pass('no page holds what the sign-in gave')

    await shelf.goto(`${BASE_URL}/en/settings/download-services`)
    await shelf.getByRole('button', { name: 'Sign out of Real-Debrid' }).click()
    await shelf
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Sign out of Real-Debrid' })
      .click()
    await shelf.getByRole('button', { name: 'Sign in to Real-Debrid' }).waitFor({ timeout: 15_000 })
    if (debridAsked.includes('GET /rest/1.0/disable_access_token'))
      pass('signing out ends the token there too')
    else fail('signing out never told Real-Debrid')
  } finally {
    source.closeAllConnections()
    source.close()
    debrid.closeAllConnections()
    debrid.close()
  }

  console.log('\nThe splash, with no Save State to open')
  // A second app, on an address nothing answers, with a profile and a port of its own.
  const nowhere = mkdtempSync(join(tmpdir(), 'shelf-desktop-check-'))
  const lost = spawn(resolve('desktop/target/debug/shelf-desktop.exe'), [], {
    env: {
      ...process.env,
      SHELF_URL: 'http://127.0.0.1:9',
      SHELF_DATA_DIR: nowhere,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT + 1}`,
    },
    stdio: 'inherit',
  })
  try {
    await until(
      'its web view opening its debugging port',
      60,
      async () => (await fetch(`http://127.0.0.1:${PORT + 1}/json/version`)).ok,
    )
    const other = await chromium.connectOverCDP(`http://127.0.0.1:${PORT + 1}`)
    await until('the splash', 20, async () => splashOf(other) !== undefined)
    const splash = splashOf(other)!
    await splash
      .getByRole('button', { name: /^(Try again|Tentar de novo)$/ })
      .waitFor({ timeout: 20_000 })
    const words = await splash.locator('body').innerText()
    if (/can't be reached|não respondeu/.test(words))
      pass('says Save State can’t be reached, with Try again and Close')
    else fail(`the splash said: ${words.replace(/\s+/g, ' ')}`)
    if (SHOTS) await splash.screenshot({ path: join(SHOTS, 'splash-unreachable.png') })
  } finally {
    if (lost.pid) spawnSync('taskkill', ['/pid', String(lost.pid), '/t', '/f'], { stdio: 'ignore' })
    try {
      rmSync(nowhere, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
    } catch {
      console.log(`(Left ${nowhere} behind: a web view process still holds it.)`)
    }
  }

  console.log('\nThe console')
  if (errors.length === 0) pass('no error')
  else for (const error of errors) fail(error)

  console.log('\nClosing the window')
  await inEnglish()
  await control('Close').click()
  await until('the window closing', 15, async () => shelf.isClosed())
  if (app.exitCode === null) pass('the app goes on, in the tray')
  else fail(`the app ended with ${app.exitCode}`)
  await until('the window opening again', 60, async () => {
    const again = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`)
    const page = again
      .contexts()
      .flatMap((context) => context.pages())
      .find((each) => each.url().startsWith(BASE_URL))
    return page !== undefined && (await page.locator('header').count()) > 0
  })
  pass('opens again from the tray, through the splash')

  console.log('\nQuit, and open again')
  // What the page keeps on this computer, Ready to play and the library's arrangement, must
  // survive Quit (issue 149): chosen a moment before, then the app ends as the tray's Quit ends it.
  const back = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`)
  const before = back
    .contexts()
    .flatMap((context) => context.pages())
    .find((each) => each.url().startsWith(BASE_URL))!
  await before.goto(`${BASE_URL}/en/u/sample`)
  await before.getByRole('button', { name: 'Ready to play' }).click()
  await before.getByRole('radio', { name: 'Wall', exact: true }).click()
  await before.waitForURL(/view=wall/)
  const placed = windowOf(app.pid)
  const ended = new Promise<number | null>((resolve) => app.once('exit', resolve))
  writeFileSync(quitFile, '')
  const code = await Promise.race([
    ended,
    new Promise<'running'>((r) => setTimeout(r, 20_000, 'running')),
  ])
  if (code === 0) pass('Quit ends the app')
  else fail(`Quit left the app ${code === 'running' ? 'running' : `ended with ${code}`}`)
  rmSync(quitFile)
  await until('its web view ending', 30, async () => {
    try {
      await fetch(`http://127.0.0.1:${PORT}/json/version`)
      return false
    } catch {
      return true
    }
  })
  // As left maximized, its window against the screen's left edge before that: opened so, it stood
  // too low and its header was cut (`desktop/src/maximized.rs`).
  const x = placed ? placed.left - placed.pageLeft : 0
  const edge = { x, y: 200, prev_x: x, prev_y: 200, width: 1600, height: 1000 }
  const asLeft = { ...edge, maximized: true, visible: true, decorated: true, fullscreen: false }
  writeFileSync(join(profile, 'window-state.json'), JSON.stringify({ main: asLeft }))
  reopened = spawn(resolve('desktop/target/debug/shelf-desktop.exe'), [], {
    env: {
      ...process.env,
      SHELF_URL: BASE_URL,
      SHELF_DATA_DIR: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`,
    },
    stdio: 'inherit',
  })
  await until(
    'the app opening again',
    60,
    async () => (await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok,
  )
  const anew = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`)
  const pageAnew = () =>
    anew
      .contexts()
      .flatMap((context) => context.pages())
      .find((each) => each.url().startsWith(BASE_URL))
  await until('Save State in its window', 60, async () => pageAnew() !== undefined)
  const library = pageAnew()!
  if (/\/(en|pt-BR)?$/.test(new URL(library.url()).pathname))
    pass('signed in, it starts past the welcome')
  else fail(`signed in, it started at ${library.url()}`)
  await library.waitForFunction(() => document.documentElement.hasAttribute('data-maximized'))
  await new Promise((done) => setTimeout(done, 1_000))
  const stands = windowOf(reopened.pid)
  if (stands && stands.top <= stands.pageTop && stands.left <= stands.pageLeft)
    pass('opens maximized, as it was left, with nothing of its top cut')
  else fail(`opened maximized with its window and page at ${JSON.stringify(stands)}`)
  // The bare address, as the header's link opens it.
  await library.goto(`${BASE_URL}/en/u/sample`)
  await library.getByRole('button', { name: 'Ready to play' }).waitFor({ timeout: 15_000 })
  await library.waitForURL(/view=wall/, { timeout: 10_000 }).catch(() => {})
  const survived = {
    ready: await library
      .getByRole('button', { name: 'Ready to play' })
      .getAttribute('aria-pressed'),
    view: await library.locator('.library:not([aria-busy])').getAttribute('data-view'),
    address: new URL(library.url()).search,
  }
  if (survived.ready === 'true' && survived.view === 'wall' && survived.address === '?view=wall')
    pass('opens with Ready to play on, on the wall, as it was left')
  else fail(`after Quit it opened with ${JSON.stringify(survived)}`)

  console.log('\nSigning out')
  await library
    .getByRole('button', { name: /, your account$/ })
    .first()
    .click()
  await library.getByRole('menuitem', { name: 'Sign out' }).click()
  await library.waitForURL(/\/en\/welcome$/, { timeout: 15_000 })
  pass('leads to the welcome')
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
} finally {
  await plain?.close()
  // The app and the web view's own processes, which hold its profile until they end.
  for (const each of [app, reopened])
    if (each?.pid)
      spawnSync('taskkill', ['/pid', String(each.pid), '/t', '/f'], { stdio: 'ignore' })
  endStandIn()
  rmSync(game, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
  rmSync(downloaded, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
  } catch {
    console.log(`(Left ${profile} behind: a web view process still holds it.)`)
  }
  exitCode = problems.length > 0 ? 1 : 0
}

console.log(
  problems.length > 0
    ? `\n${problems.length} problem(s).`
    : '\nThe app shows what a browser shows.',
)
process.exit(exitCode)

async function signIn(page: Page) {
  await page.goto(`${BASE_URL}/en/sign-in`)
  await page.getByLabel('Email address or handle').fill(OWNER.email)
  await page.getByLabel('Password', { exact: true }).fill(OWNER.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL((url) => !url.pathname.endsWith('/sign-in'), { timeout: 20_000 })
}

/**
 * Has a page's browser ask the server for every answer, as production makes
 * it: Vercel sends a shelf's pages and their prefetches to a browser with
 * `max-age=0, must-revalidate`, where `next start` sends
 * `stale-while-revalidate`. With that, from the second page on, Chromium
 * answered the header's prefetch of Trophies from its cache and refreshed
 * its copy behind the page, a refresh it never reports finished, so a page
 * never went idle (`readPage`) and the check timed out on about every other
 * run.
 */
async function askEveryTime(page: Page) {
  const session = await page.context().newCDPSession(page)
  await session.send('Network.enable')
  await session.send('Network.setCacheDisabled', { cacheDisabled: true })
}

/**
 * A page's words once it has settled (every ghost gone, nothing left to
 * fetch), without Play and what a device's abilities decide (`data-device`: WebView2 can share
 * a link, and a plain Chromium here can't), which the app and a browser draw differently.
 */
async function readPage(page: Page, path: string) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle' })
  await until(`${path} settling`, 20, async () => (await page.locator('.ghost').count()) === 0)
  return page.evaluate(() => {
    const main = document.querySelector('main') ?? document.body
    const words = main.cloneNode(true) as HTMLElement
    for (const differs of words.querySelectorAll('[data-play], [data-device]')) differs.remove()
    // A detached copy has no layout, so its text is read as written, then spaced as one line.
    return (words.textContent ?? '').replace(/\s+/g, ' ').trim()
  })
}

/** Where two readings part, with a little of each around it. */
function difference(a: string, b: string) {
  let at = 0
  while (at < a.length && a[at] === b[at]) at++
  const from = Math.max(0, at - 60)
  return `    app:     …${a.slice(from, at + 80)}…\n    browser: …${b.slice(from, at + 80)}…`
}
