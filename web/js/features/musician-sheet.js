/**
 * Sheet de detalhes de um músico. Abre do card (perfil de grupo), das vagas do grupo
 * ("quem combina") e dos matches. No perfil de grupo, o rodapé tem os botões do deck.
 */
import { state, musicianById, isGroupProfile } from '../core/state.js';
import { DECISIONS, DECISION_ORDER } from '../core/domain.js';
import { esc } from '../core/format.js';
import { openSheet } from '../ui/sheet.js';
import { icon } from '../ui/icon.js';
import { palette } from '../ui/avatar.js';
import { actionButton } from '../ui/action-button.js';
import { coverArt } from '../ui/group-art.js';
import { musicianName, categoryPill, musicianMeta } from '../ui/musician-art.js';
import { musicianDetails } from './musician-details.js';
import { requestDecision } from './swipe.js';

/** Rodapé: só o perfil de grupo avalia músicos. Mostra o que já foi decidido. */
function footFor(musician) {
  if (!isGroupProfile()) return '';
  if (musician.member) return `<p class="detail-note">${icon('check')}Já faz parte do grupo</p>`;
  const decided = state.decisions.get(musician.id);
  if (decided || musician.swiped) {
    return `<p class="detail-note">${icon('check')}${decided ? DECISIONS[decided].doneMusician : 'Vocês já avaliaram este músico'}</p>`;
  }
  return `<div class="detail-actions">${DECISION_ORDER.map((d) => actionButton(d, 'data-sheet-decision')).join('')}</div>`;
}

export function openMusicianSheet(musicianId) {
  const musician = musicianById(musicianId);
  if (!musician) return null;
  const name = musicianName(musician);
  const body = `
    <div class="detail-cover" style="${palette(musician.id)}">
      ${coverArt({ name })}
      <div class="card-top">${categoryPill(musician)}</div>
      <div class="card-info">
        <h2 class="card-name">${esc(name)}</h2>
        <p class="card-meta">${icon('pin')}${esc(musicianMeta(musician))}</p>
      </div>
    </div>
    ${musicianDetails(musician)}`;

  const sheet = openSheet({ label: name, body, foot: footFor(musician), className: 'sheet-group', floatingClose: true });
  sheet.el.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sheet-decision]');
    if (!button) return;
    sheet.close();
    requestDecision(musician.id, button.dataset.sheetDecision);
  });
  return sheet;
}
