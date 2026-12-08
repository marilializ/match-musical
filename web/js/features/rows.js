/** Linhas de lista do domínio, reaproveitadas em Vagas, Matches, Perfil e nas sheets. */
import { COMPATIBLE, BELOW_LEVEL, levelLabel } from '../core/domain.js';
import { avatar, palette } from '../ui/avatar.js';
import { row } from '../ui/list.js';
import { pill, statusPill } from '../ui/pill.js';

/** Selo de compatibilidade de nível (fn_compatibilidade_vaga). */
export function compatibilityPill(compatibility) {
  if (compatibility === COMPATIBLE) return pill('Combina', 'like', 'check');
  if (compatibility === BELOW_LEVEL) return pill('Nível acima');
  return '';
}

/**
 * Vaga.
 *   recommended → mostra os gêneros em comum
 *   inGroup     → dentro dos detalhes do próprio grupo: sem avatar repetido, sem navegação
 */
export function vacancyRow(vacancy, { recommended = false, inGroup = false } = {}) {
  const level = levelLabel(vacancy.level) || 'Qualquer nível';
  if (inGroup) {
    // faixa como no card; o que a vaga pede aparece inteiro
    return row({
      className: 'row-plain',
      title: vacancy.title || 'Vaga',
      aside: level,
      subtitle: vacancy.description || '',
      foot: compatibilityPill(vacancy.compatibility),
    });
  }
  return row({
    className: 'row-vacancy',
    leading: `<span class="mini-cover" style="${palette(vacancy.groupId)}" aria-hidden="true"></span>`,
    title: vacancy.title || 'Vaga',
    aside: level,
    subtitle: [vacancy.group, vacancy.city].filter(Boolean).join(', '),
    subtitle2: recommended && vacancy.genres ? `${vacancy.genres} em comum` : '',
    // em "Para você" todas combinam: o selo "Combina" só se repetiria
    foot: recommended && vacancy.compatibility === COMPATIBLE ? '' : compatibilityPill(vacancy.compatibility),
    chevron: true,
    attrs: `data-open-group="${vacancy.groupId}"`,
  });
}

/** Match. "Novo" vence a situação; "Ativo" é o normal e não precisa de etiqueta. */
export function matchRow(match, { isNew = false } = {}) {
  const badge = isNew ? pill('Novo', 'accent') : match.status !== 'Ativo' ? statusPill(match.status) : '';
  return row({
    leading: avatar(match.otherId, match.name),
    title: match.name,
    subtitle: [match.otherIsGroup ? 'Grupo' : 'Músico', match.created ? `desde ${match.created}` : ''].filter(Boolean).join(', '),
    trailing: badge,
    chevron: true,
    attrs: `data-open-match="${match.id}"`,
  });
}

/** Integrante ativo de um grupo (vw_integrantes_grupo). */
export const memberRow = (member) => row({
  leading: avatar(member.id ?? member.name, member.name),
  title: member.name,
  subtitle: [member.role || 'Função não informada', member.since ? `desde ${member.since}` : ''].filter(Boolean).join(', '),
});
