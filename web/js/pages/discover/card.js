/**
 * Card do deck: markup e pintura. É um grupo (perfil de músico) ou um músico
 * (perfil de grupo que procura integrantes); o gesto e a pintura são os mesmos.
 *
 * Cada card guarda seu estado de movimento em `card._s`:
 *   x, y  deslocamento do arrasto (px)      r   rotação (graus)
 *   sc    escala da pilha                   oy  deslocamento da pilha (px)
 * Tudo vira um único `transform` — mover com transform não refaz layout.
 */
import { esc, plural, splitList } from '../../core/format.js';
import { clamp } from '../../core/motion.js';
import { state } from '../../core/state.js';
import { levelLabel } from '../../core/domain.js';
import { icon } from '../../ui/icon.js';
import { palette } from '../../ui/avatar.js';
import { coverArt, identity, nameSize, groupFacts } from '../../ui/group-art.js';
import { musicianName, musicianFacts } from '../../ui/musician-art.js';

/** Quanto arrastar (fração do card) para a decisão valer. */
export const THRESHOLD = { x: 0.3, y: 0.18 };

/** Quantas funções ou instrumentos aparecem antes do "+N". */
const MAX_TRACKS = 2;
const MAX_TAGS = 3;

/** O que um grupo procura: uma faixa por vaga, com o nível de cada uma. */
function lookingFor(group) {
  const vacancies = state.data.vacancies.filter((v) => v.groupId === group.id);
  return {
    label: 'Procura:',
    rows: vacancies.slice(0, MAX_TRACKS).map((v) => [v.title || 'Vaga', levelLabel(v.level) || 'Qualquer nível']),
    rest: Math.max(0, vacancies.length - MAX_TRACKS),
    restWords: ['vaga', 'vagas'],
    only: !vacancies.length && group.openVacancies ? plural(group.openVacancies, 'vaga aberta', 'vagas abertas') : '',
  };
}

/** O que um músico toca (os gêneros ficam separados, no rodapé). */
function plays(musician) {
  const instruments = splitList(musician.instruments);
  return {
    label: 'Toca:',
    rows: instruments.slice(0, MAX_TRACKS).map((instrument) => [instrument]),
    rest: Math.max(0, instruments.length - MAX_TRACKS),
    restWords: ['instrumento', 'instrumentos'],
    only: '',
  };
}

/** O que muda entre grupo e músico: nome, dados, faixas, selo e gêneros. */
function faceOf(item) {
  if (item.kind === 'musician') {
    const name = musicianName(item);
    return {
      name,
      label: `${name}, ${item.category || 'músico'} em ${item.city || 'local não informado'}`,
      facts: musicianFacts(item),
      tracks: plays(item),
      fits: Boolean(item.fits), // vw_recomendacao_vagas: gênero em comum e nível para alguma vaga
      tags: splitList(item.genres).slice(0, MAX_TAGS),
    };
  }
  return {
    name: item.name,
    label: `${item.name}, ${item.type || 'grupo'} em ${item.city || 'local não informado'}`,
    facts: groupFacts(item),
    tracks: lookingFor(item),
    fits: false,
    tags: splitList(item.genres).slice(0, MAX_TAGS),
  };
}

function tracksHtml({ label, rows, rest, restWords, only }, fits) {
  const fit = fits ? `<p class="card-fit">${icon('check')}Combina com uma vaga</p>` : '';
  if (!rows.length && !only) return fit ? `<div class="card-tracks">${fit}</div>` : '';
  const items = rows.map(([title, level]) => `
    <li class="card-track"><b>${esc(title)}</b>${level ? `<i class="leader" aria-hidden="true"></i><span class="card-track-level">${esc(level)}</span>` : ''}</li>`).join('');
  return `
    <div class="card-tracks">
      <p class="card-tracks-label">${label}</p>
      ${items ? `<ul>${items}</ul>` : ''}
      ${rest ? `<p class="card-rest">+${plural(rest, ...restWords)}</p>` : ''}
      ${only ? `<p class="card-rest">${esc(only)}</p>` : ''}
      ${fit}
    </div>`;
}

/**
 * Os dados recarregaram e o card continua no deck: repinta quem é, as faixas e os gêneros se
 * algo mudou. O elemento, a posição e o botão "Ver mais" continuam os mesmos.
 */
export function refreshCard(card, item) {
  const face = faceOf(item);
  const signature = JSON.stringify(face);
  if (signature === card._face) return;
  const fresh = createCard(item);
  card.querySelector('.card-id').replaceWith(fresh.querySelector('.card-id'));
  card.querySelector('.card-tracks')?.remove();
  const tracks = fresh.querySelector('.card-tracks');
  if (tracks) card.querySelector('.card-foot').before(tracks);
  card.querySelector('.card-tags')?.remove();
  const tags = fresh.querySelector('.card-tags');
  if (tags) card.querySelector('.card-foot').prepend(tags);
  card.classList.remove('has-long-name', 'has-very-long-name');
  if (nameSize(face.name)) card.classList.add(nameSize(face.name));
  card.setAttribute('aria-label', face.label);
  card._face = signature;
}

export function createCard(item) {
  const face = faceOf(item);
  const card = document.createElement('article');
  card.className = ['card', nameSize(face.name)].filter(Boolean).join(' ');
  card.setAttribute('style', palette(item.id));
  card.setAttribute('aria-label', face.label);
  const tags = face.tags.map((tag) => `<li>${esc(tag)}</li>`).join('');
  card.innerHTML = `
    ${coverArt()}
    ${identity(face.name, face.facts)}
    ${tracksHtml(face.tracks, face.fits)}
    <div class="card-foot">
      ${tags ? `<ul class="card-tags">${tags}</ul>` : ''}
      <button class="card-more" type="button" data-details aria-label="Ver mais">${icon('info')}<span class="card-more-label" aria-hidden="true">Ver mais</span></button>
    </div>
    <span class="stamp stamp-like" aria-hidden="true">Curtir</span>
    <span class="stamp stamp-nope" aria-hidden="true">Passar</span>
    <span class="stamp stamp-super" aria-hidden="true">Super like</span>`;
  card._id = item.id;
  card._face = JSON.stringify(face);
  card._s = { x: 0, y: 0, r: 0, sc: 1, oy: 0 };
  card._w = 0;
  card._h = 0;
  card._stamps = {
    like: card.querySelector('.stamp-like'),
    nope: card.querySelector('.stamp-nope'),
    super: card.querySelector('.stamp-super'),
  };
  card.addEventListener('animationend', () => card.classList.remove('is-entering'));
  return card;
}

/** Mede o card (só funciona com a tela visível; senão mantém a última medida). */
export function measure(card) {
  card._w = card.offsetWidth || card._w;
  card._h = card.offsetHeight || card._h;
}

export function paint(card) {
  const { x, y, r, sc, oy } = card._s;
  // escala ancorada na base: o card de trás "aparece" embaixo do da frente
  const anchor = (card._h * (1 - sc)) / 2;
  card.style.transform = `translate3d(${x}px, ${y + oy + anchor}px, 0) rotate(${r}deg) scale(${sc})`;
}

/** Quanto o card "quer" cada decisão agora (0 a 1). 1 = passou do limite. */
export function intent(card) {
  const { x, y } = card._s;
  const width = card._w || 1;
  const height = card._h || 1;
  const vertical = y < 0 && Math.abs(y) > Math.abs(x);
  return {
    like: vertical ? 0 : clamp(x / (width * THRESHOLD.x), 0, 1),
    nope: vertical ? 0 : clamp(-x / (width * THRESHOLD.x), 0, 1),
    super: vertical ? clamp(-y / (height * THRESHOLD.y), 0, 1) : 0,
  };
}

export function paintStamps(card, { like, nope, super: up }) {
  card._stamps.like.style.opacity = like;
  card._stamps.nope.style.opacity = nope;
  card._stamps.super.style.opacity = up;
}
