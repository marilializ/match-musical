/**
 * Decisão de swipe, de qualquer origem (gesto, botão, teclado, sheet do grupo).
 *
 * Otimista: a decisão vale na tela no mesmo instante; o banco grava depois.
 * Se o banco recusar, a decisão é desfeita e o card volta (evento swipe:reverted).
 */
import { state, targetById, displayName, isGroupProfile } from '../core/state.js';
import { emit } from '../core/events.js';
import { store, KEYS } from '../core/store.js';
import { DECISIONS } from '../core/domain.js';
import { errorMessage } from '../core/format.js';
import * as repo from '../core/repo.js';
import { toast, announce } from '../ui/toast.js';

let deckAnimator = null;

/** O Descobrir registra aqui quem sabe animar o card do topo. Devolve true se assumiu a decisão. */
export function setDeckAnimator(animator) { deckAnimator = animator; }

/** Pedido vindo de fora do deck. Se o card estiver no topo e visível, ele sai voando; senão, só grava. */
export function requestDecision(groupId, decision) {
  if (deckAnimator?.(Number(groupId), decision)) return;
  commitDecision(groupId, decision, { confirm: true });
}

/**
 * Registra a decisão.
 * @param confirm  mostrar aviso de confirmação (quando não houve card voando para confirmar)
 */
export async function commitDecision(targetId, decision, { confirm = false } = {}) {
  const target = targetById(targetId); // grupo (perfil de músico) ou músico (perfil de grupo)
  if (!target) return;
  const name = displayName(target);
  const said = isGroupProfile() ? DECISIONS[decision].saidGroup(name) : DECISIONS[decision].said(name);
  state.decisions.set(target.id, decision);
  store.set(KEYS.hint, '1');
  emit('deck');
  announce(said);

  try {
    const result = await repo.swipe(target.id, decision);
    if (!result.matched && confirm) toast(said);
  } catch (error) {
    if (error.status === 409) { target.swiped = true; return; }           // já avaliado: fica fora do deck
    if (error.status === 404) {
      if (target.kind === 'group') target.status = 'Inativo'; else target.swiped = true;
      toast(error.message);
      return;
    }
    state.decisions.delete(target.id);
    toast(errorMessage(error));
    emit('swipe:reverted', { groupId: target.id, decision });
  }
}
