/**
 * Filtros do Descobrir. Aplicam na hora; o botão mostra quantos sobram.
 *   perfil de músico → tipo de grupo + busca
 *   perfil de grupo  → todos os músicos ou só os que combinam com as vagas + busca
 */
import { state, deckItems, filterActive, isGroupProfile, available } from '../../core/state.js';
import { GROUP_TYPES, FIT_FILTER } from '../../core/domain.js';
import { emit } from '../../core/events.js';
import { plural } from '../../core/format.js';
import { openSheet } from '../../ui/sheet.js';
import { segmented, selectSegment } from '../../ui/segmented.js';
import { searchField } from '../../ui/search-field.js';

export function openFilterSheet() {
  const group = isGroupProfile();
  // "Combinam" vem de vw_recomendacao_vagas: sem a view, só a busca.
  const segments = group
    ? (available('vw_recomendacao_vagas') ? [['Todos', 'Todos'], [FIT_FILTER, 'Combinam com suas vagas']] : [])
    : GROUP_TYPES.map((type) => [type, type]);
  const kindLabel = group ? 'Quais músicos' : 'Tipo de grupo';
  const searchLabel = group ? 'Buscar músico' : 'Buscar grupo';
  const placeholder = group ? 'Instrumento, gênero ou cidade' : 'Cidade, gênero ou nome';
  // Os rótulos visíveis repetem o nome acessível de cada controle (por isso aria-hidden).
  const caption = (text) => `<span class="field-label" aria-hidden="true">${text}</span>`;
  const body = `
    ${segments.length ? `${caption(kindLabel)}${segmented({ name: 'tipo', label: kindLabel, options: segments, selected: state.filter.type })}` : ''}
    ${caption(searchLabel)}
    ${searchField({ id: 'filter-q', label: searchLabel, placeholder, value: state.filter.q, enterkeyhint: 'done' })}`;
  const foot = `
    <button class="btn btn-primary btn-block" type="button" data-filter-done></button>
    <button class="btn btn-plain btn-block" type="button" data-filter-clear>Limpar filtros</button>`;
  const sheet = openSheet({ title: 'Filtros', body, foot });

  const input = sheet.el.querySelector('#filter-q');
  const types = sheet.el.querySelector('[data-segmented]');
  const done = sheet.el.querySelector('[data-filter-done]');
  const clear = sheet.el.querySelector('[data-filter-clear]');

  const apply = () => {
    emit('deck');
    const count = deckItems().length;
    const [one, many] = group ? ['músico', 'músicos'] : ['grupo', 'grupos'];
    done.textContent = count ? `Ver ${plural(count, one, many)}` : `Nenhum ${one}`;
    clear.hidden = !filterActive();
  };
  apply();

  sheet.el.addEventListener('click', (event) => {
    const option = event.target.closest('[data-seg]');
    if (option) { state.filter.type = option.dataset.seg; selectSegment(types, state.filter.type); apply(); }
    if (event.target.closest('[data-filter-done]')) sheet.close();
    if (event.target.closest('[data-filter-clear]')) {
      state.filter = { type: 'Todos', q: '' };
      input.value = '';
      if (types) selectSegment(types, 'Todos');
      apply();
    }
  });
  input.addEventListener('input', () => { state.filter.q = input.value; apply(); });
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); sheet.close(); } });
}
