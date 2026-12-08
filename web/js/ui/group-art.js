/** Peças visuais de um grupo, usadas no card do deck e na capa dos detalhes. */
import { esc } from '../core/format.js';
import { icon } from './icon.js';

/** O vinil saindo do envelope. Decorativo: o nome vem em texto logo ao lado. */
export const coverArt = () => '<div class="disc-art" aria-hidden="true"><span class="disc"></span><span class="sleeve"></span></div>';

/** Classe pelo tamanho do nome: nomes longos descem um degrau na escala. */
export const nameSize = (name) => (String(name).length > 56 ? 'has-very-long-name' : String(name).length > 28 ? 'has-long-name' : '');

/** Quem é: dados curtos em linha e o nome. facts = lista de [ícone ou '', texto]. */
export const identity = (name, facts) => `
  <div class="card-id">
    <p class="card-where">${facts.map(([iconName, text]) => `<span>${iconName ? icon(iconName) : ''}${esc(text)}</span>`).join('')}</p>
    <h2 class="card-name">${esc(name)}</h2>
  </div>`;

export const groupFacts = (group) => [['', group.type || 'Grupo'], ['pin', group.city || 'Local não informado']];
