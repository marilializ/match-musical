/**
 * Tela Matches: os matches do perfil; tocar abre a conversa e os detalhes.
 */
import { state, isGroupProfile } from '../../core/state.js';
import { on } from '../../core/events.js';
import * as repo from '../../core/repo.js';
import { navBar, bindNavBar } from '../../ui/nav-bar.js';
import { list, skeletonList } from '../../ui/list.js';
import { emptyState } from '../../ui/empty.js';
import { matchRow } from '../../features/rows.js';
import { openMatchSheet } from '../../features/match-sheet.js';

let view;
let content;

export function init(section) {
  view = section;
  view.classList.add('view-matches');
  view.innerHTML = `
    ${navBar('Matches')}
    <div class="view-scroll">
      <h1 class="large-title">Matches</h1>
      <div data-content></div>
    </div>`;
  bindNavBar(view);
  content = view.querySelector('[data-content]');
  render();

  view.addEventListener('click', onClick);
  on('data', render);
  on('matches', render);
  on('user', render);
}

export function onShow() {
  render();
  if (state.data && !state.demo) repo.load();
}

function onClick(event) {
  const match = event.target.closest('[data-open-match]');
  if (match) openMatchSheet(Number(match.dataset.openMatch));
}

function render() {
  content.innerHTML = state.data ? renderConnections() : skeletonList(3);
}

function renderConnections() {
  const matches = state.data.matches;
  if (!matches.length) {
    const group = isGroupProfile();
    return emptyState({
      icon: 'heart', title: 'Nenhum match ainda',
      text: group ? 'Quando um músico curtir vocês de volta, ele aparece aqui.' : 'Quando um grupo curtir você de volta, ele aparece aqui.',
      actions: `<a class="btn btn-primary" href="#descobrir">${group ? 'Descobrir músicos' : 'Descobrir grupos'}</a>`,
    });
  }
  return list(matches.map((match) => matchRow(match, { isNew: state.newMatches.has(match.id) })));
}
