/**
 * Repositório: a única porta para os dados. Escolhe entre o servidor e a demonstração,
 * normaliza as respostas, atualiza o estado e avisa as telas por eventos.
 */
import { api } from './api.js';
import { createDemoBackend } from './demo.js';
import { state, matchById, targetById, displayName, isGroupProfile } from './state.js';
import { emit } from './events.js';
import { store, KEYS } from './store.js';
import { todayBR } from './format.js';

let demo = null;
const backend = () => (state.demo ? demo : api);

/* ---------- Normalização (ids sempre número, listas sempre array) ---------- */
const toVacancy = (v) => ({ ...v, id: Number(v.id), groupId: Number(v.groupId) });
function normalize(raw) {
  return {
    ...raw,
    // me: { id, kind: 'musician' | 'group' }. A demonstração não manda: é sempre músico.
    me: raw.me ? { id: Number(raw.me.id), kind: raw.me.kind === 'group' ? 'group' : 'musician' } : null,
    musicians: (raw.musicians ?? []).map((m) => ({ ...m, kind: 'musician', id: Number(m.id), swiped: Boolean(m.swiped), member: Boolean(m.member) })),
    groups: (raw.groups ?? []).map((g) => ({ ...g, kind: 'group', id: Number(g.id), openVacancies: Number(g.openVacancies) || 0, swiped: Boolean(g.swiped) })),
    vacancies: (raw.vacancies ?? []).map(toVacancy),
    myVacancies: (raw.myVacancies ?? []).map(toVacancy),
    genres: (raw.genres ?? []).map((g) => ({ id: Number(g.id), name: g.name })),
    matches: (raw.matches ?? []).map((m) => ({ ...m, id: Number(m.id), otherId: Number(m.otherId), otherIsGroup: Boolean(m.otherIsGroup) })),
    stats: raw.stats ?? {},
    objects: raw.objects ?? {},
    matchLog: raw.matchLog === undefined ? [] : raw.matchLog, // null = tabela Log_Match ausente
  };
}

function apply(raw, { isDemo }) {
  state.demo = isDemo;
  state.data = normalize(raw);
  // O servidor diz quem é o perfil (e troca um id que não existe mais pelo primeiro músico).
  if (state.data.me) state.userId = state.data.me.id;
  else if (!state.data.musicians.some((m) => m.id === state.userId)) state.userId = state.data.musicians[0]?.id ?? 0;
  // decisões que o banco já confirmou deixam de ser "locais"
  for (const id of [...state.decisions.keys()]) if (targetById(id)?.swiped) state.decisions.delete(id);
  emit('data');
}

/* ---------- Carregar ---------- */

/** Carrega tudo. Sem banco na primeira vez, entra em demonstração; depois, mantém o que já está na tela. */
export async function load({ reset = false } = {}) {
  if (state.demo && !reset) return apply(await demo.bootstrap(state.userId), { isDemo: true });
  try {
    apply(await api.bootstrap(state.userId), { isDemo: false });
  } catch (error) {
    if (state.data && !state.demo && !reset) return; // falha momentânea
    demo = createDemoBackend();
    apply(await demo.bootstrap(state.userId), { isDemo: true });
  }
}

let refreshTimer = 0;
/** Junta várias mudanças seguidas numa recarga só (o toque nunca espera o banco). */
export function scheduleRefresh(delay = 1500) {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => load(), delay);
}

export async function switchUser(id) {
  state.userId = Number(id);
  store.set(KEYS.user, String(id));
  state.filter = { type: 'Todos', q: '' }; // os filtros de grupo e de músico são diferentes
  state.decisions.clear();
  state.newMatches.clear();
  state.unseenMatches = 0;
  emit('user');
  await load({ reset: true });
}

export async function resetDemo() {
  demo = createDemoBackend();
  state.decisions.clear();
  apply(await demo.bootstrap(state.userId), { isDemo: true });
}

/* ---------- Ações ---------- */

/** Swipe no alvo (grupo, para o músico; músico, para o grupo). */
export async function swipe(targetId, decision) {
  const result = await backend().swipe(state.userId, targetId, decision);
  const target = targetById(targetId);
  if (target) target.swiped = true;
  if (result.matched && target) addMatch(target, Number(result.matchId));
  scheduleRefresh();
  return result;
}

function addMatch(target, id) {
  let match = matchById(id);
  if (!match) {
    match = { id, name: displayName(target), otherId: target.id, otherIsGroup: target.kind === 'group', status: 'Ativo', created: todayBR() };
    state.data.matches.unshift(match);
  }
  state.newMatches.add(id);
  if (state.route !== 'matches') state.unseenMatches += 1;
  emit('matches');
  emit('match', { target, match });
}

export async function convert(matchId, role) {
  await backend().convert(state.userId, matchId, role);
  const match = matchById(matchId);
  if (match) match.status = 'Convertido';
  emit('matches');
  scheduleRefresh(600);
}

/* ---------- Cadastro sem senha e perfil de grupo (só com o banco) ---------- */
const needsDatabase = (what) => Object.assign(new Error(`${what} precisa do banco conectado.`), { status: 503 });

/** Cria o perfil (sem senha) e já entra nele. Devolve { id, kind }. */
export async function createProfile(data) {
  if (state.demo) throw needsDatabase('Criar perfil');
  const result = await api.createProfile(data);
  await switchUser(result.id);
  return result;
}

/** O grupo abre uma vaga nova. */
export async function openVacancy(fields) {
  if (state.demo || !isGroupProfile()) throw needsDatabase('Abrir vaga');
  const result = await api.openVacancy(state.userId, fields);
  await load();
  return result;
}

/** Músicos que combinam com uma vaga do grupo (vw_recomendacao_vagas). */
export async function candidates(vacancyId) {
  const result = await api.candidates(state.userId, vacancyId);
  return (result.rows ?? []).map((row) => ({ ...row, id: Number(row.id) }));
}

export async function syncGroups() {
  const result = await backend().syncGroups();
  await load();
  return result;
}

/* ---------- Consultas sob demanda ---------- */

export async function recommended(filters) {
  const result = await backend().recommended(state.userId, filters);
  return { rows: (result.rows ?? []).map(toVacancy), indicator: result.indicator ?? {} };
}

const membersCache = new Map();
export async function members(groupId) {
  if (membersCache.has(groupId)) return membersCache.get(groupId);
  const result = await backend().members(groupId);
  const rows = result.rows ?? [];
  membersCache.set(groupId, rows);
  return rows;
}

/* ---------- Painel (dashboard) ---------- */
// O painel só mostra dados do banco: na demonstração ele fica indisponível.
const semBanco = () => Object.assign(new Error('O painel lê o banco de dados. Conecte o MySQL para ver os números.'), { status: 503, semBanco: true });

export async function dashboard(filtros) {
  if (state.demo) throw semBanco();
  return api.dashboard(filtros);
}
export async function consultas() {
  if (state.demo) throw semBanco();
  return api.consultas();
}
export async function executarConsulta(numero, valor) {
  if (state.demo) throw semBanco();
  return api.executarConsulta(numero, valor);
}

/** Histórico de situação. Devolve null se a tabela de log não existe no banco. */
export async function matchLog(filters) {
  if (!state.demo && state.data?.matchLog === null) return null;
  const result = await backend().matchLog(state.userId, filters);
  return (result.rows ?? []).map((row) => ({ ...row, match: Number(row.match) }));
}
