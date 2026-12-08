/** Lista agrupada estilo iOS: um container arredondado com linhas separadas por fios. */
import { esc } from '../core/format.js';
import { icon } from './icon.js';

/** Envolve linhas já renderizadas numa lista. compact = linhas com ícone pequeno em vez de avatar. */
export const list = (rows, { compact = false, className = '' } = {}) =>
  `<ul class="group${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}">${rows.map((row) => `<li>${row}</li>`).join('')}</ul>`;

/**
 * Uma linha. Com `attrs` (ex.: data-open-group="3") vira <button>; sem, é estática.
 * title/aside/subtitle/subtitle2 são texto (escapados). leading/foot/trailing são HTML.
 * aside = dado curto ligado ao título por um pontilhado (nível da vaga).
 */
export function row({ leading = '', title = '', aside = '', subtitle = '', subtitle2 = '', subtitleHtml = '', foot = '', trailing = '', chevron = false, attrs = '', className = '' } = {}) {
  const tag = attrs ? 'button' : 'div';
  const type = tag === 'button' ? ' type="button"' : '';
  const subs = [
    subtitleHtml ? `<span class="row-sub">${subtitleHtml}</span>` : subtitle ? `<span class="row-sub">${esc(subtitle)}</span>` : '',
    subtitle2 ? `<span class="row-sub">${esc(subtitle2)}</span>` : '',
  ].join('');
  const trail = trailing || chevron ? `<span class="row-trail">${trailing}${chevron ? icon('chevron', 'chev') : ''}</span>` : '';
  const name = `<span class="row-title">${esc(title)}</span>`;
  const heading = aside ? `<span class="row-track">${name}<i class="leader" aria-hidden="true"></i><span class="row-aside">${esc(aside)}</span></span>` : name;
  const below = foot ? `<span class="row-foot">${foot}</span>` : '';
  return `<${tag} class="row${className ? ` ${className}` : ''}"${type}${attrs ? ` ${attrs}` : ''}>${leading}<span class="row-main">${heading}${subs}${below}</span>${trail}</${tag}>`;
}

/** Ícone quadrado no começo de uma linha de informação. Neutro: as cores ficam para o que decide. */
export const rowIcon = (name) => `<span class="row-icon" aria-hidden="true">${icon(name)}</span>`;

/** Esqueleto enquanto a lista carrega: a forma do conteúdo aparece antes dele. */
export const skeletonList = (count = 3) => `<div class="group" aria-hidden="true">${'<div class="skeleton-row"></div>'.repeat(count)}</div>`;
