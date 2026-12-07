/**
 * Tela "Deu match!". Escuta o evento `match` (criado pelo trigger no banco) e celebra.
 * É o pico emocional do app: aqui, e só aqui, a mola tem bounce.
 */
import { on } from '../core/events.js';
import { me, displayName, isGroupProfile } from '../core/state.js';
import { esc } from '../core/format.js';
import { haptic } from '../core/motion.js';
import { avatar } from '../ui/avatar.js';
import { icon } from '../ui/icon.js';
import { openMatchSheet } from './match-sheet.js';

export function initCelebration() {
  on('match', ({ target, match }) => celebrate(target, match));
}

/** target: o grupo (perfil de músico) ou o músico (perfil de grupo) que curtiu de volta. */
function celebrate(target, match) {
  const name = displayName(target);
  haptic([10, 40, 16]);
  const dialog = document.createElement('dialog');
  dialog.className = 'celebration';
  dialog.setAttribute('aria-labelledby', 'celebration-title');
  dialog.innerHTML = `
    <div class="celebration-bg"></div>
    <div class="celebration-content">
      <div class="celebration-avatars" aria-hidden="true">
        ${avatar(null, displayName(me()))}
        <span class="celebration-heart">${icon('heart-fill')}</span>
        ${avatar(target.id, name)}
      </div>
      <h2 class="celebration-title" id="celebration-title">Deu match!</h2>
      <p class="celebration-text">${isGroupProfile() ? 'Vocês' : 'Você'} e ${esc(name)} se curtiram.</p>
      <div class="celebration-buttons">
        <button class="btn btn-light btn-block" type="button" data-see-match>Abrir chat</button>
        <button class="btn btn-ghost-light btn-block" type="button" data-keep-going>Continuar</button>
      </div>
    </div>`;
  document.body.append(dialog);
  dialog.showModal();
  requestAnimationFrame(() => requestAnimationFrame(() => dialog.classList.add('is-open')));

  let closing = false;
  const close = (then) => {
    if (closing) return;
    closing = true;
    dialog.classList.add('is-closing');
    setTimeout(() => { dialog.close(); dialog.remove(); then?.(); }, 200);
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
