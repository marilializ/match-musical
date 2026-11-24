/** Peças visuais de um músico, usadas no card do deck (perfil de grupo) e na capa dos detalhes. */
import { esc, splitList } from '../core/format.js';
import { levelLabel } from '../core/domain.js';
import { icon } from './icon.js';

export const musicianName = (musician) => musician?.artist || musician?.name || 'Músico';

/** Instrumento principal (categoria) no lugar do tipo de grupo. */
export const categoryPill = (musician) => `<span class="glass-pill">${esc(musician.category || 'Músico')}</span>`;

/** Selo de vw_recomendacao_vagas: gênero em comum e nível para alguma vaga do grupo. */
export const fitPill = (musician) => (musician.fits ? `<span class="glass-pill">${icon('check')}Combina com uma vaga</span>` : '');

/** "Recife · Intermediário" */
export const musicianMeta = (musician) =>
  [musician.city || 'Local não informado', levelLabel(musician.level)].filter(Boolean).join(' · ');

/** O que toca primeiro, depois os gêneros de interesse. */
export const musicianTags = (musician, max = 3) =>
  [...new Set([...splitList(musician.instruments), ...splitList(musician.genres)])].slice(0, max);
