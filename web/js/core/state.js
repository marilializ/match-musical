/**
 * Estado global do app e seletores derivados.
 * Só o repositório (repo.js) e as ações de domínio escrevem aqui; as telas leem.
 *
 * O perfil pode ser um músico (desliza grupos) ou um grupo que procura
 * integrantes (desliza músicos). O "alvo" do swipe é sempre o outro lado.
 */
import { store, KEYS } from './store.js';
import { norm } from './format.js';
import { FIT_FILTER } from './domain.js';

export const state = {
  data: null,            // resposta do bootstrap (normalizada)
  demo: false,           // true quando o banco não respondeu
  userId: Number(store.get(KEYS.user)) || 0,
  route: 'descobrir',
  filter: { type: 'Todos', q: '' },
  decisions: new Map(),  // alvo → decisão tomada nesta sessão (antes do banco confirmar)
  newMatches: new Set(), // matches criados nesta sessão (selo "Novo")
  unseenMatches: 0,      // contador do badge da aba Matches
};

export const groupById = (id) => state.data?.groups.find((group) => group.id === Number(id)) ?? null;
export const musicianById = (id) => state.data?.musicians.find((m) => m.id === Number(id)) ?? null;
export const matchById = (id) => state.data?.matches.find((match) => match.id === Number(id)) ?? null;

/** O perfil escolhido é um grupo? (na demonstração, sempre músico) */
export const isGroupProfile = () => state.data?.me?.kind === 'group';

/** O perfil escolhido: um músico ou um grupo. */
export const me = () => (isGroupProfile()
  ? groupById(state.userId)
  : state.data?.musicians.find((m) => m.id === state.userId) ?? state.data?.musicians[0] ?? null);

export const displayName = (profile) => profile?.artist || profile?.name || 'Você';

/** Alvo de um swipe pelo id: grupo para o músico, músico para o grupo. */
export const targetById = (id) => (isGroupProfile() ? musicianById(id) : groupById(id));

/** Grupos que procuram integrantes (vaga aberta), para escolher como perfil. Só com o banco. */
export function groupProfiles() {
  if (!state.data || state.demo) return [];
  return state.data.groups
    .filter((group) => group.openVacancies > 0 || group.id === state.userId)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export const filterActive = () => state.filter.type !== 'Todos' || Boolean(state.filter.q.trim());

/**
 * Quem ainda pode aparecer no deck, na ordem certa.
 *   músico → grupos ativos (o servidor já manda os com mais vagas primeiro)
 *   grupo  → músicos que ainda não são integrantes; os que combinam com as vagas primeiro
 */
export function deckItems() {
  if (!state.data) return [];
  const { type, q } = state.filter;
  const query = norm(q);
  const fresh = (item) => !item.swiped && !state.decisions.has(item.id);
  if (isGroupProfile()) {
    const people = state.data.musicians.filter((m) =>
      fresh(m)
      && !m.member
      && (type !== FIT_FILTER || m.fits)
      && (!query || norm(`${m.name} ${m.artist} ${m.category} ${m.instruments} ${m.genres} ${m.city}`).includes(query)));
    return people.sort((a, b) => Number(Boolean(b.fits)) - Number(Boolean(a.fits)));
  }
  return state.data.groups.filter((group) =>
    fresh(group)
    && group.status !== 'Inativo'
    && (type === 'Todos' || group.type === type)
    && (!query || norm(`${group.name} ${group.city} ${group.genres}`).includes(query)));
}

/** Um objeto do banco (view/função da Etapa 4/5) está instalado? Na demonstração, sempre. */
export const available = (objectName) => state.demo || state.data?.objects?.[objectName] !== false;
