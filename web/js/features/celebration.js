/**
 * Tela "Deu match!". Escuta o evento `match` (criado pelo trigger no banco) e celebra.
 * Dois discos: as capas entram pelos lados, os vinis rolam para fora e se encontram.
 * É o pico emocional do app: aqui, e só aqui, a mola tem bounce.
 */
import { on } from '../core/events.js';
import { me, displayName, isGroupProfile } from '../core/state.js';
import { esc, initials } from '../core/format.js';
import { haptic, reducedMotion } from '../core/motion.js';
import { palette } from '../ui/avatar.js';
import { icon } from '../ui/icon.js';
import { openMatchSheet } from './match-sheet.js';

let sequence = 0;

export function initCelebration() {
  on('match', ({ target, match }) => celebrate(target, match));
}

/** Um lado do match. Sem `seed`, o disco usa as cores da marca ("você"), como o avatar. */
const record = (side, seed, name) => `
  <span class="match-record ${side}"${seed == null ? '' : ` style="${palette(seed)}"`}>
    <span class="disc"><span class="disc-label">${esc(initials(name))}</span></span>
    <span class="sleeve"></span>
  </span>`;

/** target: o grupo (perfil de músico) ou o músico (perfil de grupo) que curtiu de volta. */
function celebrate(target, match) {
  const name = displayName(target);
  haptic([10, 40, 16]);
  const dialog = document.createElement('dialog');
  const titleId = `celebration-title-${++sequence}`;
  dialog.className = 'celebration';
  dialog.setAttribute('aria-labelledby', titleId);
  dialog.innerHTML = `
    <div class="celebration-bg" aria-hidden="true"></div>
    <div class="celebration-content">
      <div class="celebration-stage" aria-hidden="true">
        <div class="celebration-pair">
          <i class="celebration-wave"></i><i class="celebration-wave"></i><i class="celebration-wave"></i>
          ${record('is-mine', null, displayName(me()))}
          ${record('is-other', target.id, name)}
          <span class="celebration-heart">${icon('heart-fill')}</span>
        </div>
      </div>
      <div class="celebration-copy">
        <h2 class="celebration-title" id="${titleId}">Deu match!</h2>
        <p class="celebration-text">${isGroupProfile() ? 'Vocês' : 'Você'} e ${esc(name)} se curtiram.</p>
        <div class="celebration-buttons">
          <button class="btn btn-light btn-block" type="button" data-see-match>Abrir chat</button>
          <button class="btn btn-ghost-light btn-block" type="button" data-keep-going>Continuar</button>
        </div>
      </div>
    </div>`;
  document.body.append(dialog);
  dialog.showModal();

  let closing = false;
  const close = (then) => {
    if (closing) return;
    closing = true;
    dialog.classList.add('is-closing');
    setTimeout(() => { dialog.close(); dialog.remove(); then?.(); }, reducedMotion() ? 0 : 200);
  };
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-keep-going]')) close();
    if (event.target.closest('[data-see-match]')) {
      close(() => {
        location.hash = 'matches';
        openMatchSheet(match.id, { focusChat: true });
      });
    }
  });
}
