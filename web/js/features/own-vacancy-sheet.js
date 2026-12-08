/**
 * Perfil de grupo: uma vaga sua e quem combina com ela (vw_recomendacao_vagas —
 * gênero em comum com o grupo e nível para a vaga, sem quem já é integrante).
 */
import { state, available, musicianById, displayName } from '../core/state.js';
import { on } from '../core/events.js';
import { levelLabel } from '../core/domain.js';
import { esc, errorMessage } from '../core/format.js';
import * as repo from '../core/repo.js';
import { openSheet } from '../ui/sheet.js';
import { avatar } from '../ui/avatar.js';
import { pill } from '../ui/pill.js';
import { list, row, skeletonList } from '../ui/list.js';
import { openMusicianSheet } from './musician-sheet.js';

function candidateRow(candidate) {
  const musician = musicianById(candidate.id);
  const name = musician ? displayName(musician) : candidate.name;
  const decided = musician && (musician.swiped || state.decisions.has(musician.id));
  return row({
    leading: avatar(candidate.id, name),
    title: name,
    subtitle: [levelLabel(candidate.level), candidate.genres ? `${candidate.genres} em comum` : ''].filter(Boolean).join(', '),
    trailing: decided ? pill('Avaliado') : '',
    chevron: true,
    attrs: `data-open-musician="${candidate.id}"`,
  });
}

export function openOwnVacancySheet(vacancyId) {
  const vacancy = state.data.myVacancies.find((v) => v.id === Number(vacancyId));
  if (!vacancy) return null;
  const body = `
    <div class="tag-row">${pill(levelLabel(vacancy.level) || 'Qualquer nível')}</div>
    ${vacancy.description ? `<p class="detail-desc">${esc(vacancy.description)}</p>` : ''}
    <h3 class="section-title">Quem combina</h3>
    <div data-candidates>${skeletonList(3)}</div>
    <p class="footnote detail-rule">Gênero em comum com o grupo e nível para a vaga.</p>`;
  let rows = null;
  const box = () => sheet.el.querySelector('[data-candidates]');
  // Decidir na sheet do músico (aberta por cima) marca "Avaliado" aqui na hora.
  const stop = on('deck', () => { if (rows?.length && sheet.isOpen) box().innerHTML = list(rows.map(candidateRow)); });
  const sheet = openSheet({ title: vacancy.title || 'Vaga', body, onClose: () => stop() });
  sheet.el.addEventListener('click', (event) => {
    const musician = event.target.closest('[data-open-musician]');
    if (musician) openMusicianSheet(Number(musician.dataset.openMusician));
  });
  fillCandidates(sheet, vacancy, (loaded) => { rows = loaded; });
  return sheet;
}

async function fillCandidates(sheet, vacancy, keep) {
  const box = sheet.el.querySelector('[data-candidates]');
  if (!available('vw_recomendacao_vagas')) { box.innerHTML = '<p class="state-note">Recomendações indisponíveis agora.</p>'; return; }
  try {
    const rows = await repo.candidates(vacancy.id);
    if (!sheet.isOpen) return;
    keep(rows);
    box.innerHTML = rows.length
      ? list(rows.map(candidateRow))
      : '<p class="state-note">Ninguém combina ainda. Descubra músicos no deck.</p>';
  } catch (error) {
    if (!sheet.isOpen) return;
    const message = [404, 501].includes(error.status) ? 'Recomendações indisponíveis agora.' : errorMessage(error);
    box.innerHTML = `<p class="state-note${[404, 501].includes(error.status) ? '' : ' is-error'}">${esc(message)}</p>`;
  }
}
