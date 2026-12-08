/** Peças de um músico, usadas no card do deck (perfil de grupo) e na capa dos detalhes. */
import { levelLabel } from '../core/domain.js';

export const musicianName = (musician) => musician?.artist || musician?.name || 'Músico';

/** Instrumento principal (categoria) no lugar do tipo de grupo, cidade e nível. */
export const musicianFacts = (musician) => [
  ['', musician.category || 'Músico'],
  ['pin', musician.city || 'Local não informado'],
  ...(musician.level ? [['chart', levelLabel(musician.level)]] : []),
];
