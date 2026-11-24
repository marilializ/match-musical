/**
 * Detalhes de um músico: gêneros, biografia, o que toca, nível, disponibilidade e cidade.
 * É o "Ver mais" do perfil de grupo (sheet no celular, card ao lado do deck no tablet/desktop)
 * e o perfil do músico aberto de um match. Mostra o que o card não mostra.
 */
import { esc, splitList } from '../core/format.js';
import { levelLabel } from '../core/domain.js';
import { list, row, rowIcon } from '../ui/list.js';
import { pill } from '../ui/pill.js';

/** tags: false quando o card ao lado já mostra os gêneros e o selo "Combina". */
export function musicianDetails(musician, { tags: showTags = true } = {}) {
  const tags = showTags ? splitList(musician.genres) : [];
  const facts = [
    musician.instruments && row({ leading: rowIcon('music', 'var(--color-super)'), title: musician.instruments, subtitle: 'Toca' }),
    musician.level && row({ leading: rowIcon('chart', 'var(--color-like)'), title: levelLabel(musician.level), subtitle: 'Nível' }),
    musician.availability && row({ leading: rowIcon('calendar', 'var(--color-accent)'), title: musician.availability, subtitle: 'Disponibilidade' }),
    musician.city && row({ leading: rowIcon('pin', 'var(--color-label-2)'), title: musician.city, subtitle: 'Cidade' }),
  ].filter(Boolean);
  return `
    ${showTags && musician.fits ? `<div class="tag-row">${pill('Combina com uma vaga', 'like', 'check')}</div>` : ''}
    ${tags.length ? `<div class="tag-row">${tags.map((tag) => pill(tag)).join('')}</div>` : ''}
    ${musician.bio ? `<p class="detail-desc">${esc(musician.bio)}</p>` : '<p class="footnote">Este músico ainda não escreveu uma biografia.</p>'}
    <h3 class="section-title">Sobre</h3>
    ${facts.length ? list(facts, { compact: true }) : '<p class="footnote">Sem mais informações por enquanto.</p>'}`;
}
