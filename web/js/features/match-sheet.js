/**
 * Sheet de um match: quem é, a participação no grupo (sp_converter_match_em_participacao)
 * e o histórico de situação desse match (Log_Match).
 *   perfil de músico + match com grupo → "Entrar no grupo" (a função é a sua)
 *   perfil de grupo + match com músico → "Adicionar ao grupo" (a função é a do músico)
 */
import { matchById, groupById, musicianById, me, isGroupProfile } from '../core/state.js';
import { esc, errorMessage } from '../core/format.js';
import { haptic } from '../core/motion.js';
import * as repo from '../core/repo.js';
import { openSheet } from '../ui/sheet.js';
import { icon } from '../ui/icon.js';
import { avatar } from '../ui/avatar.js';
import { statusPill } from '../ui/pill.js';
import { list, row, rowIcon, skeletonList } from '../ui/list.js';
import { announce } from '../ui/toast.js';
import { setBusy } from '../ui/busy.js';
import { logRow } from './rows.js';
import { openGroupSheet } from './group-sheet.js';
import { openMusicianSheet } from './musician-sheet.js';

/** Textos de cada lado da participação: quem entra é sempre o músico. */
function wording(match) {
  if (isGroupProfile()) {
    return {
      label: `Função de ${match.name} no grupo`,
      button: 'Adicionar ao grupo',
      done: `${match.name} entrou no grupo`,
      role: musicianById(match.otherId)?.category ?? '',
      notes: { Convertido: 'Faz parte do grupo', Encerrado: 'Este match foi encerrado', Pendente: 'Aguardando o músico' },
    };
  }
  return {
    label: 'Sua função no grupo',
    button: 'Entrar no grupo',
    done: 'Você entrou no grupo',
    role: me()?.category ?? '',
    notes: { Convertido: 'Você faz parte deste grupo', Encerrado: 'Este match foi encerrado', Pendente: 'Aguardando o grupo' },
  };
}

/** A participação só existe entre um músico e um grupo. */
const canJoin = (match) => (isGroupProfile() ? !match.otherIsGroup : match.otherIsGroup);

function convertBlock(match) {
  if (!canJoin(match)) return '';
  const text = wording(match);
  if (match.status !== 'Ativo') {
    const check = match.status === 'Convertido' ? icon('check') : '';
    return `<p class="detail-note">${check}${esc(text.notes[match.status] ?? match.status)}</p>`;
  }
  // A função vem preenchida com a categoria do músico: o sistema já sabe, a pessoa só confirma.
  return `
    <form class="convert" data-convert-form novalidate>
      <div>
        <label class="field-label" for="role-${match.id}">${esc(text.label)}</label>
        <input class="field" id="role-${match.id}" name="role" maxlength="100" autocomplete="off" enterkeyhint="go"
               placeholder="Ex.: Guitarrista" value="${esc(text.role)}" aria-describedby="role-error-${match.id}">
        <p class="field-error" id="role-error-${match.id}" hidden></p>
      </div>
      <button class="btn btn-primary btn-block" type="submit"><span>${esc(text.button)}</span></button>
    </form>`;
}

/** Link para o perfil de quem está do outro lado do match. */
function otherLink(match) {
  if (match.otherIsGroup) {
    const group = groupById(match.otherId);
    return group ? { title: 'Grupo', label: 'Ver perfil do grupo', attrs: `data-open-group="${group.id}"`, icon: 'users' } : null;
  }
  const musician = musicianById(match.otherId);
  return musician ? { title: 'Músico', label: 'Ver perfil do músico', attrs: `data-open-musician="${musician.id}"`, icon: 'person' } : null;
}

export function openMatchSheet(matchId) {
  const match = matchById(matchId);
  if (!match) return null;
  const link = otherLink(match);
  const body = `
    <div class="match-head">
      ${avatar(match.otherId, match.name, { size: 'md' })}
      <h2>${esc(match.name)}</h2>
      <p>${esc(match.created ? `Match desde ${match.created}` : 'Match')}</p>
      <div data-status>${statusPill(match.status)}</div>
    </div>
    <div data-convert>${convertBlock(match)}</div>
    ${link ? `<h3 class="section-title">${link.title}</h3>${list([row({ leading: rowIcon(link.icon, 'var(--color-super)'), title: link.label, chevron: true, attrs: link.attrs })], { compact: true })}` : ''}
    <h3 class="section-title">Histórico</h3>
    <div data-log>${skeletonList(2)}</div>`;

  const sheet = openSheet({ label: `Match com ${match.name}`, body, className: 'sheet-match' });
  sheet.el.addEventListener('submit', (event) => {
    if (!event.target.matches('[data-convert-form]')) return;
    event.preventDefault();
    convert(sheet, match, event.target);
  });
  sheet.el.addEventListener('click', (event) => {
    const group = event.target.closest('[data-open-group]');
    if (group) openGroupSheet(Number(group.dataset.openGroup));
    const musician = event.target.closest('[data-open-musician]');
    if (musician) openMusicianSheet(Number(musician.dataset.openMusician));
  });
  fillLog(sheet, match);
  return sheet;
}

async function convert(sheet, match, form) {
  const input = form.elements.role;
  const error = form.querySelector('.field-error');
  const button = form.querySelector('[type="submit"]');
  const showError = (message) => {
    input.setAttribute('aria-invalid', 'true');
    error.textContent = message;
    error.hidden = false;
  };
  const role = input.value.trim();
  if (!role) { showError('Escreva a função. Ex.: Guitarrista'); input.focus(); return; }

  input.removeAttribute('aria-invalid');
  error.hidden = true;
  setBusy(button, true);
  try {
    await repo.convert(match.id, role);
    if (!sheet.isOpen) return;
    const done = wording(match).done;
    sheet.el.querySelector('[data-convert]').innerHTML =
      `<div class="convert-done"><span class="check-badge is-new">${icon('check')}</span><p>${esc(done)}</p></div>`;
    sheet.el.querySelector('[data-status]').innerHTML = statusPill('Convertido');
    haptic(12);
    announce(isGroupProfile() ? done : `Você entrou no grupo ${match.name}`);
    fillLog(sheet, match);
  } catch (err) {
    setBusy(button, false);
    showError(errorMessage(err));
  }
}

async function fillLog(sheet, match) {
  const box = sheet.el.querySelector('[data-log]');
  try {
    const rows = await repo.matchLog({ match: match.id });
    if (!sheet.isOpen) return;
    if (rows === null) box.innerHTML = '<p class="footnote">Histórico indisponível agora.</p>';
    else box.innerHTML = rows.length ? list(rows.map((entry) => logRow(entry)), { compact: true }) : '<p class="footnote">Nenhuma mudança ainda.</p>';
  } catch (error) {
    if (sheet.isOpen) box.innerHTML = `<p class="footnote">${esc(errorMessage(error))}</p>`;
  }
}
