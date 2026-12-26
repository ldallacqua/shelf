// Save State for Steam — jogos privados iguais aqui e no Save State.
//
// Um jogo que o filtro esconde aqui fica privado no Save State, e um privado lá some daqui enquanto o
// filtro estiver ligado. O caminho de volta é só do site: nada daqui torna um jogo público, e mostrar
// os jogos neste PC vale só neste PC.
//
// "Esconder agora" vale em todos os lugares: o toque daqui vai para a conta, e um toque de outro lugar
// esconde aqui, em silêncio. Nenhum texto, aviso ou som conta que isso aconteceu.
//
// Um jogo arquivado no Save State é outra coisa: some da Steam enquanto estiver arquivado, mesmo com os
// jogos à mostra. Quem cuida disso é steam-hidden.ts.
//
// score-sync.ts decide quando chamar; o estado vai com o dele, em sync.json.
import {
  countHiddenBy,
  getFilteredApps,
  hideAdultNow,
  isHidingAdult,
  leaveFilteredPage,
  setSavedArchived,
  setSavedPrivate,
} from './adult-filter';
import { navigate } from './navigate';
import { countOutsideHidden } from './steam-hidden';
import { answerOf, Missing, NotAllowed } from './sync-calls';

/** Quantos jogos o Save State aceita por vez. */
const BATCH = 200;
/** Acima disto não é um jogo da Steam: são os atalhos que a pessoa adicionou. */
const MAX_APP = 2 ** 31;

/** on · unconfirmed: permitido, falta confirmar aqui · only-scores: o site só permitiu as notas ·
 *  unknown: ainda não perguntou. */
export type PrivateState = 'unknown' | 'only-scores' | 'unconfirmed' | 'on';

/** O que o Save State diz: os jogos privados (null: nada mudou desde a última leitura), se a conta os
 *  esconde dela mesma e quando pediu para esconder em todos os lugares. */
export interface PrivateAnswer {
  version: number | null;
  hide: boolean;
  hiddenAt: number;
  apps: number[] | null;
  archived: number[] | null;
}

/** O que confirmar vai fazer. */
export interface FirstPrivate {
  /** Escondidos aqui que ficam privados no Save State. */
  send: number;
  /** Escondidos aqui que ainda não estão no Save State. */
  later: number;
  /** Privados no Save State que somem daqui também. */
  take: number;
  /** A conta já esconde os privados: confirmar liga o filtro neste PC. */
  hidesNow: boolean;
  /** Arquivados no Save State que vão para Ocultos na Steam. */
  archive: number;
}

let started = false;
let allowed: boolean | null = null;
/** A conta da Steam de quem são estes jogos. */
let owner = '';
/** A versão da biblioteca do Save State na última leitura. */
let version: number | null = null;
let hideSeen = false;
let hiddenAt = 0;
/** "Esconder agora" foi apertado aqui e o Save State ainda não ouviu. */
let pressed = false;
/** Já enviados ou já vistos privados lá. Não vão de novo: tornar público no site é a última palavra. */
let settled = new Set<number>();
/** Privados no Save State. */
let there = new Set<number>();
/** Arquivados no Save State. */
let archived = new Set<number>();

const currentUser = (): string => String((window as any).App?.m_CurrentUser?.strSteamID ?? '');
const mine = () => {
  const now = currentUser();
  return !owner || !now || now === owner;
};

export const isPrivateOn = () => started && allowed !== false;
export const isPressWaiting = () => pressed;
export const isPrivateKnown = () => allowed !== null;
export function getPrivateState(): PrivateState {
  if (allowed === false) return 'only-scores';
  if (started) return 'on';
  return allowed ? 'unconfirmed' : 'unknown';
}

const NONE: ReadonlySet<number> = new Set();
/** Entrega ao filtro os privados do Save State. Os de outro usuário da Steam não valem para este. */
function apply() {
  setSavedPrivate(there.size && mine() ? there : NONE);
}
/** Sem a sincronização, null: os que já estão em Ocultos ficam lá. */
function applyArchived() {
  setSavedArchived(isPrivateOn() ? archived : null, owner);
}

/**
 * Algo mudou na Biblioteca. Sem a sincronização (desconectou, perdeu o acesso), os jogos continuam
 * escondidos até a pessoa mostrar os jogos: nada reaparece sozinho. Devolve true se há o que gravar.
 */
export function privateLibraryChanged(): boolean {
  const over = there.size > 0 && !isPrivateOn() && !isHidingAdult();
  if (over) there = new Set();
  apply();
  return over;
}

// ---------- sync.json ----------
const appsIn = (value: unknown): number[] =>
  Array.isArray(value) ? value.map(Number).filter((app) => Number.isInteger(app) && app > 0) : [];

export const privateFile = () => ({
  started, allowed, owner, version, hide: hideSeen, hiddenAt, pressed, settled: [...settled], there: [...there],
  archived: [...archived],
});

export function takePrivateFile(file: any) {
  started = file?.started === true;
  allowed = typeof file?.allowed === 'boolean' ? file.allowed : null;
  owner = typeof file?.owner === 'string' ? file.owner : '';
  version = Number.isInteger(file?.version) ? file.version : null;
  hideSeen = file?.hide === true;
  hiddenAt = Number(file?.hiddenAt) || 0;
  pressed = file?.pressed === true;
  settled = new Set(appsIn(file?.settled));
  there = new Set(appsIn(file?.there));
  archived = new Set(appsIn(file?.archived));
  apply();
  applyArchived();
}

/** Outra conexão, ou nenhuma. O que está escondido continua até a pessoa mostrar. */
export function forgetPrivate() {
  started = false;
  allowed = null;
  version = null;
  hideSeen = false;
  hiddenAt = 0;
  pressed = false;
  settled = new Set();
  if (!isHidingAdult()) there = new Set();
  archived = new Set();
  apply();
  applyArchived();
}

// ---------- Save State ----------
function readAnswer(got: any): PrivateAnswer {
  return {
    version: Number.isInteger(got.version) ? got.version : null,
    hide: got.hide === true,
    hiddenAt: Number(got.hiddenAt) || 0,
    apps: Array.isArray(got.apps) ? appsIn(got.apps) : null,
    archived: Array.isArray(got.archived) ? appsIn(got.archived) : null,
  };
}

/** Todos os privados de lá, sem mudar nada aqui. null: este PC não pode, ou o site não conhece isto. */
export async function readPrivate(valid: () => boolean): Promise<PrivateAnswer | null> {
  try {
    const got = readAnswer(await answerOf(valid, () => backend.sync_private_read(-1)));
    if (valid()) allowed = true;
    return got;
  } catch (e) {
    if (e instanceof NotAllowed) {
      if (valid()) allowed = false;
      return null;
    }
    if (e instanceof Missing) return null;
    throw e;
  }
}

/** Faz aqui o que a conta pediu desde a última vez. ours: é a resposta ao nosso próprio toque. */
function follow(got: PrivateAnswer, ours = false) {
  const hide = !ours && (got.hiddenAt > hiddenAt || (got.hide && !hideSeen));
  hiddenAt = Math.max(hiddenAt, got.hiddenAt);
  hideSeen = got.hide;
  if (got.apps) {
    there = new Set(got.apps);
    for (const app of got.apps) settled.add(app);
    apply();
  }
  if (got.archived) {
    archived = new Set(got.archived);
    applyArchived();
  }
  if (hide) hideAdultNow(navigate);
  else if (got.apps && isHidingAdult()) leaveFilteredPage(navigate);
}

/** Escondidos aqui que o Save State ainda não ouviu. */
export function unsentPrivate(): number[] {
  if (!isPrivateOn() || !mine()) return [];
  return (getFilteredApps() ?? []).filter((app) => app < MAX_APP && !settled.has(app) && !there.has(app));
}

async function send(valid: () => boolean, apps: number[], hide: boolean) {
  const body = JSON.stringify({ apps: apps.map(String), ...(hide ? { hide: true } : {}) });
  const got = readAnswer(await answerOf(valid, () => backend.sync_private_send(body)));
  if (!valid()) return;
  if (hide) pressed = false;
  for (const app of apps) settled.add(app);
  follow(got, hide);
}

/** Negado ou desconhecido não atrapalha as notas: só para de sincronizar os privados. */
async function quietly(valid: () => boolean, run: () => Promise<void>) {
  try {
    await run();
  } catch (e) {
    if (e instanceof NotAllowed) {
      if (valid()) allowed = false;
    } else if (!(e instanceof Missing)) throw e;
  }
}

/** O toque em "Esconder agora" que ainda não saiu daqui: antes de tudo. */
export async function sendPress(valid: () => boolean) {
  if (pressed && isPrivateOn()) await quietly(valid, () => send(valid, [], true));
}

/** library: a versão que a leitura das notas acabou de trazer. Igual à daqui, não há o que ler. */
export async function syncPrivate(valid: () => boolean, library: number | null) {
  if (!started) {
    if (allowed === null) await readPrivate(valid);
    return;
  }
  if (allowed === false) return;
  await quietly(valid, async () => {
    if (version === null || version !== library) {
      const since = version ?? -1;
      const got = readAnswer(await answerOf(valid, () => backend.sync_private_read(since)));
      if (!valid()) return;
      follow(got);
      version = got.version;
    }
    for (let apps = unsentPrivate(); apps.length && valid(); apps = unsentPrivate()) {
      await send(valid, apps.slice(0, BATCH), false);
    }
  });
}

// ---------- a primeira vez ----------
/** inSaveState: o jogo está no Save State. */
export function firstPrivate(got: PrivateAnswer, inSaveState: (app: number) => boolean): FirstPrivate {
  const known = new Set(got.apps ?? []);
  // A conta já esconde os privados: confirmar esconde aqui também, e isso conta como escondido.
  const apps = (getFilteredApps(got.hide) ?? []).filter((app) => app < MAX_APP && !known.has(app));
  const send = apps.filter(inSaveState).length;
  return {
    send,
    later: apps.length - send,
    hidesNow: got.hide && !isHidingAdult(),
    take: isHidingAdult() || got.hide ? countHiddenBy(known) : 0,
    archive: countOutsideHidden(new Set(got.archived ?? [])),
  };
}

export function startPrivate(got: PrivateAnswer) {
  started = true;
  allowed = true;
  owner = currentUser();
  version = null; // a primeira sincronização lê de novo: algo pode ter mudado no meio
  hiddenAt = got.hiddenAt;
  hideSeen = false;
  follow(got);
}

/** "Esconder agora", para a conta inteira. Sem resposta, espera em sync.json. */
export function notePress(): boolean {
  if (!isPrivateOn() || !mine()) return false;
  pressed = true;
  return true;
}
