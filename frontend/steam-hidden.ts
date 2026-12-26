// Save State for Steam — ocultar também na Steam: enquanto o filtro esconde os jogos, eles ficam na
// coleção Ocultos da conta, e somem também dos aparelhos sem o plugin.
//
// Quem salva e sincroniza é a Steam: são os mesmos AddApps/RemoveApps do menu Ocultar dela.
//
// Só desfazemos o que fizemos. Os jogos marcados aqui ficam anotados neste PC, por conta da Steam, e
// a anotação é gravada antes de marcar. Um jogo que o usuário já tinha ocultado nunca entra nela, e
// um que saiu de Ocultos por fora (outro aparelho) não é marcado de novo até o próximo "esconder".
//
// Poucas gravações na nuvem: cada mudança é uma chamada só, com todos os jogos. A Steam junta o que
// muda em 2 s num envio e espera cada vez mais quando o servidor recusa. Por cima disso:
//  - marcar respeita um intervalo mínimo, e só o estado final conta (ligar e desligar várias vezes
//    não vira uma fila);
//  - marcar espera a primeira sincronização da sessão, para não anotar como nosso um jogo que já
//    estava oculto na nuvem, e espera a Steam se recuperar de uma falha;
//  - desmarcar é na hora, senão o jogo continuaria sumido neste PC. Só acontece depois de marcar,
//    então o intervalo limita os dois.
import { notify } from './collections';
import { readPreference, writePreference } from './preferences';

const MARK_GAP = 30_000;
const CLOUD_RETRY = 30_000;
/** Ao abrir, a lista de jogos, os privados e a nuvem ainda estão chegando. */
const START_DELAY = 15_000;

interface App {
  appid: number;
}
interface HiddenCollection {
  apps: { has(appid: number): boolean };
  AddApps(apps: App[]): void;
  RemoveApps(apps: App[]): void;
}
/** O que deve estar oculto. null: nada (os jogos estão à mostra) · undefined: ainda não dá para saber. */
type Wanted = readonly App[] | null | undefined;

let enabled = readPreference('hide-in-steam', false);
let readWanted: () => Wanted = () => undefined;
/** O que não deu certo na última tentativa: colocar em Ocultos ou tirar de lá. */
let failed: 'add' | 'remove' | null = null;
let step: 'add' | 'remove' = 'add';
let notBefore = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export const isHidingInSteam = () => enabled;

function hiddenCollection(): HiddenCollection | null {
  try {
    const hidden = (window as any).collectionStore?.GetCollection?.('hidden')?.AsDragDropCollection?.();
    return typeof hidden?.AddApps === 'function' && typeof hidden.RemoveApps === 'function' && hidden.apps ? hidden : null;
  } catch {
    return null; // a Steam ainda está carregando as coleções
  }
}

// ---------- anotação dos jogos marcados aqui ----------
const account = (): string => String((window as any).App?.m_CurrentUser?.strSteamID ?? '');
const readAll = () => readPreference<Record<string, number[]>>('steam-hidden-apps', {});
const readMarked = (): number[] => readAll()[account()] ?? [];

function writeMarked(ids: number[]) {
  const all = readAll();
  if (ids.length) all[account()] = ids;
  else delete all[account()];
  writePreference('steam-hidden-apps', all);
}

/** A nuvem da Steam já sincronizou nesta sessão e não está se recuperando de uma falha? */
function cloudReady(): boolean {
  const cloud = (window as any).cloudStorageInternalState;
  if (!cloud || !('m_nLastSuccessfulSyncTime' in cloud)) return true; // versão que não informa
  return !!cloud.m_nLastSuccessfulSyncTime && !cloud.m_nRequestFailures;
}

/** O filtro deixou de esconder o jogo? Um que a Steam ainda não carregou (ou tirou da lista) fica como está. */
function isShownAgain(appid: number, wanted: ReadonlySet<number>): boolean {
  const ov = (window as any).appStore?.GetAppOverviewByAppID?.(appid);
  return !!ov && ov.visible_in_game_list !== false && !wanted.has(appid);
}

/** Tira de Ocultos o que marcamos: tudo ou, com `wanted`, só o que o filtro deixou de esconder. */
function unmark(wanted: ReadonlySet<number> | null): boolean {
  step = 'remove';
  const marked = readMarked();
  const ids = wanted ? marked.filter((id) => isShownAgain(id, wanted)) : marked;
  if (!ids.length) return false;
  const hidden = hiddenCollection();
  if (!hidden) {
    failed = step; // a anotação fica: tenta de novo na próxima mudança
    return false;
  }
  const inside = ids.filter((id) => hidden.apps.has(id));
  const store = (window as any).appStore;
  if (inside.length) hidden.RemoveApps(inside.map((appid) => store?.GetAppOverviewByAppID?.(appid) ?? { appid }));
  writeMarked(marked.filter((id) => !ids.includes(id)));
  return inside.length > 0;
}

/** Jogos que faltam em Ocultos. Os já anotados ficam de fora: se saíram de lá, foi escolha de alguém. */
function missing(wanted: readonly App[], hidden: HiddenCollection): App[] {
  const marked = new Set(readMarked());
  return wanted.filter((app) => !hidden.apps.has(app.appid) && !marked.has(app.appid));
}

function schedule(delay: number) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    guard(mark);
    notify();
  }, delay);
}

function mark() {
  step = 'add';
  clearTimeout(timer);
  timer = undefined;
  const wanted = enabled ? readWanted() : null;
  if (!wanted) return;
  const hidden = hiddenCollection();
  if (!hidden) {
    failed = step;
    return;
  }
  const apps = missing(wanted, hidden);
  failed = null;
  if (!apps.length) return;
  const delay = notBefore - Date.now();
  if (delay > 0) return schedule(delay);
  if (!cloudReady()) return schedule(CLOUD_RETRY);

  notBefore = Date.now() + MARK_GAP;
  const before = readMarked();
  writeMarked([...before, ...apps.map((app) => app.appid)]);
  try {
    hidden.AddApps([...apps]);
  } finally {
    // AddApps atualiza a coleção na hora. O que não entrou não é nosso.
    const added = apps.filter((app) => hidden.apps.has(app.appid)).map((app) => app.appid);
    if (added.length < apps.length) {
      failed = step;
      writeMarked([...before, ...added]);
    }
  }
}

function guard<T>(run: () => T): T | undefined {
  try {
    return run();
  } catch (e) {
    failed = step;
    console.error('[save-state-steam] não consegui atualizar os jogos ocultos da Steam', e);
    return undefined;
  }
}

/**
 * Deixa Ocultos de acordo com o filtro. Nunca lança erro: esconder neste PC não pode depender disto.
 * prune: também desmarca o que o filtro deixou de esconder (os privados saíram dele, por exemplo).
 * Devolve true se algum jogo saiu de Ocultos: as listas precisam ser recalculadas.
 */
export function syncSteamHidden(prune = false): boolean {
  return (
    guard(() => {
      const wanted = enabled ? readWanted() : null;
      if (wanted === undefined) return false;
      failed = null;
      const removed = wanted === null || prune ? unmark(wanted && new Set(wanted.map((app) => app.appid))) : false;
      mark();
      return removed;
    }) ?? false
  );
}

/** Chamado uma vez, quando o filtro termina de carregar. */
export function startSteamHidden(wanted: () => Wanted): boolean {
  readWanted = wanted;
  notBefore = Date.now() + START_DELAY;
  return syncSteamHidden();
}

export function setHideInSteam(v: boolean) {
  enabled = v;
  writePreference('hide-in-steam', v);
  syncSteamHidden();
  notify();
}

/**
 * Para as configurações e o diagnóstico. stuck: jogos podem ter ficado em Ocultos ao mostrar.
 * count: jogos marcados aqui que estão em Ocultos agora.
 */
export function getSteamHiddenInfo(): { state: 'ok' | 'waiting' | 'failed' | 'stuck'; count: number } {
  const hidden = hiddenCollection();
  const count = hidden ? readMarked().filter((id) => hidden.apps.has(id)).length : 0;
  return { state: failed === 'add' ? 'failed' : failed ? 'stuck' : timer !== undefined ? 'waiting' : 'ok', count };
}
