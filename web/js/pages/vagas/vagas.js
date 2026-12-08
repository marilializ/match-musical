/**
 * Tela Vagas.
 * Perfil de músico:
 *   Para você → vw_recomendacao_vagas (gênero em comum + nível), com os 3 indicadores
 *   Todas     → todas as vagas abertas, com a compatibilidade de nível de cada uma
 *   A mesma busca e os mesmos chips de nível valem para as duas abas.
 * Perfil de grupo:
 *   Suas vagas → as vagas abertas do grupo, quantos músicos combinam com cada uma,
 *                e o botão de abrir vaga nova
 */
import { state, available, isGroupProfile } from '../../core/state.js';
import { on } from '../../core/events.js';
import { LEVELS, levelLabel } from '../../core/domain.js';
import { norm, plural, errorMessage } from '../../core/format.js';
import * as repo from '../../core/repo.js';
import { navBar, bindNavBar } from '../../ui/nav-bar.js';
import { segmented, selectSegment } from '../../ui/segmented.js';
import { searchField } from '../../ui/search-field.js';
import { chips } from '../../ui/chips.js';
import { list, row, skeletonList } from '../../ui/list.js';
import { emptyState } from '../../ui/empty.js';
import { icon } from '../../ui/icon.js';
import { pill } from '../../ui/pill.js';
import { vacancyRow } from '../../features/rows.js';
import { openGroupSheet } from '../../features/group-sheet.js';
import { openNewVacancySheet } from '../../features/new-vacancy-sheet.js';
import { openOwnVacancySheet } from '../../features/own-vacancy-sheet.js';

const LEVEL_OPTIONS = [['', 'Qualquer nível'], ...LEVELS.map((level) => [level, levelLabel(level)])];

const local = {
  tab: 'para-voce',
  q: '',
  level: '',
  rec: null,        // { rows, indicator, stale } | { error }
  recKey: '',
  loading: false,
  timer: 0,
};

let view;
let content;
let summaryBox;
let levels;
let tools;

export function init(section) {
  view = section;
  view.classList.add('view-vagas');
  view.innerHTML = `
    ${navBar('Vagas')}
    <div class="view-scroll">
      <div class="vagas-layout">
        <div class="vagas-side">
          <h1 class="large-title">Vagas</h1>
          <div data-musician-tools>
            ${segmented({ name: 'vagas', label: 'Quais vagas', options: [['para-voce', 'Para você'], ['todas', 'Todas']], selected: local.tab })}
            ${searchField({ id: 'vagas-q', label: 'Buscar vaga', placeholder: 'Instrumento ou função' })}
            <div class="level-filter" data-levels></div>
          </div>
          <div data-summary></div>
        </div>
        <div class="vagas-main" data-content></div>
      </div>
    </div>`;
  bindNavBar(view);
  content = view.querySelector('[data-content]');
  summaryBox = view.querySelector('[data-summary]');
  levels = view.querySelector('[data-levels]');
  tools = view.querySelector('[data-musician-tools]');
  renderLevels();
  render();

  view.addEventListener('click', onClick);
  view.querySelector('#vagas-q').addEventListener('input', (event) => {
    local.q = event.target.value;
    ensure({ debounce: 300 });
  });
  on('data', () => {
    if (local.rec && !local.rec.error && !local.rec.unavailable) local.rec.stale = true; // vagas podem ter fechado
    if (state.route === 'vagas') ensure(); else render();
  });
  on('user', () => { local.rec = null; local.recKey = ''; render(); });
}

export function onShow() { ensure(); }

function onClick(event) {
  const target = event.target;
  const tab = target.closest('[data-segmented="vagas"] [data-seg]');
  if (tab) { local.tab = tab.dataset.seg; selectSegment(tab.parentElement, local.tab); ensure(); return; }
  const level = target.closest('[data-level]');
  if (level) { local.level = level.dataset.level; renderLevels(); ensure(); return; }
  const group = target.closest('[data-open-group]');
  if (group) { openGroupSheet(Number(group.dataset.openGroup)); return; }
  if (target.closest('[data-new-vacancy]')) { openNewVacancySheet(); return; }
  const own = target.closest('[data-open-vacancy]');
  if (own) { openOwnVacancySheet(Number(own.dataset.openVacancy)); return; }
  if (target.closest('[data-goto-all]')) {
    local.tab = 'todas';
    selectSegment(view.querySelector('[data-segmented="vagas"]'), 'todas');
    ensure();
    return;
  }
  if (target.closest('[data-clear]')) {
    local.q = '';
    local.level = '';
    view.querySelector('#vagas-q').value = '';
    renderLevels();
    ensure();
    return;
  }
  if (target.closest('[data-retry]')) { local.rec = null; local.recKey = ''; ensure(); }
}

const hasFilters = () => Boolean(local.q.trim() || local.level);
const clearButton = () => '<button class="btn btn-secondary" type="button" data-clear>Limpar busca</button>';

/** Os chips ficam numa linha que rola: são desenhados uma vez, para a rolagem não voltar ao começo. */
function renderLevels() {
  if (!levels.firstElementChild) levels.innerHTML = chips({ label: 'Nível mínimo', options: LEVEL_OPTIONS, selected: local.level, attr: 'data-level' });
  for (const chip of levels.querySelectorAll('[data-level]')) {
    const checked = chip.dataset.level === local.level;
    chip.setAttribute('aria-checked', String(checked));
    chip.tabIndex = checked ? 0 : -1;
    if (checked) reveal(chip);
  }
}

/** Rola só a linha dos chips até o escolhido aparecer inteiro, fora da borda esmaecida. */
function reveal(chip) {
  const line = chip.parentElement;
  const visible = line.getBoundingClientRect();
  const box = chip.getBoundingClientRect();
  const edge = parseFloat(getComputedStyle(line).paddingRight) || 0;
  if (box.left < visible.left) line.scrollLeft -= visible.left - box.left + edge;
  else if (box.right > visible.right - edge) line.scrollLeft += box.right - visible.right + edge;
}

/** side = coluna dos filtros (resumo); main = lista. No celular, um vem logo depois do outro. */
function paint({ side = '', main = '' }) {
  summaryBox.innerHTML = side;
  content.innerHTML = main;
}

function render() {
  if (!state.data) { paint({ main: skeletonList(4) }); return; }
  const group = isGroupProfile();
  tools.hidden = group; // busca e abas são do lado do músico
  if (group) paint(renderOwn());
  else paint(local.tab === 'todas' ? renderAll() : renderForYou());
}

/* ---------- Perfil de grupo: suas vagas ---------- */

const newVacancyButton = (className = 'btn-primary') =>
  `<button class="btn ${className}" type="button" data-new-vacancy><span>${icon('plus')}Abrir vaga</span></button>`;

function ownVacancyRow(vacancy) {
  const count = vacancy.candidates;
  return row({
    className: 'row-vacancy row-own',
    title: vacancy.title || 'Vaga',
    aside: levelLabel(vacancy.level) || 'Qualquer nível',
    subtitle: vacancy.description || '',
    foot: count ? pill(count === 1 ? '1 combina' : `${count} combinam`, 'like') : '',
    chevron: true,
    attrs: `data-open-vacancy="${vacancy.id}"`,
  });
}

function renderOwn() {
  const rows = state.data.myVacancies;
  if (!rows.length) {
    return {
      main: emptyState({
        icon: 'briefcase', title: 'Nenhuma vaga aberta',
        text: 'Abra uma vaga para dizer quem vocês procuram.',
        actions: newVacancyButton(),
      }),
    };
  }
  return {
    side: `
      <div class="own-vacancies-head">
        <h2 class="section-title">${plural(rows.length, 'vaga aberta', 'vagas abertas')}</h2>
        ${newVacancyButton('btn-secondary btn-compact')}
      </div>`,
    main: `${list(rows.map(ownVacancyRow))}<p class="footnote">Toque numa vaga para ver quem combina.</p>`,
  };
}

function renderAll() {
  const query = norm(local.q);
  const rows = state.data.vacancies.filter((v) =>
    (!query || norm(`${v.title} ${v.group} ${v.city}`).includes(query)) && (!local.level || v.level === local.level));
  if (!rows.length) {
    return {
      main: emptyState({
        icon: 'search', title: 'Nenhuma vaga',
        text: hasFilters() ? 'Tente outro instrumento ou nível.' : 'Quando abrirem vagas, elas aparecem aqui.',
        actions: hasFilters() ? clearButton() : '',
      }),
    };
  }
  return { main: `<p class="footnote list-count">${plural(rows.length, 'vaga aberta', 'vagas abertas')}</p>${list(rows.map((v) => vacancyRow(v)))}` };
}

function renderForYou() {
  const rec = local.rec;
  if (!available('vw_recomendacao_vagas') || rec?.unavailable) {
    return {
      main: emptyState({
        icon: 'sparkles', title: 'Recomendações indisponíveis', text: 'Veja todas as vagas abertas.',
        actions: '<button class="btn btn-secondary" type="button" data-goto-all>Ver todas</button>',
      }),
    };
  }
  if (!rec) return { side: '<div class="summary-skeleton" aria-hidden="true"></div>', main: skeletonList(4) };
  if (rec.error) {
    return {
      main: emptyState({
        icon: 'info', title: 'Não deu para carregar', text: rec.error,
        actions: '<button class="btn btn-secondary" type="button" data-retry>Tentar de novo</button>',
      }),
    };
  }
  const { open = 0, compatible = 0, recommended = 0 } = rec.indicator;
  const summary = `
    <div class="summary">
      <p class="summary-main"><strong>${recommended}</strong> ${recommended === 1 ? 'vaga combina' : 'vagas combinam'} com você</p>
      <p class="summary-sub">Seu nível atende ${compatible} de ${plural(open, 'vaga aberta', 'vagas abertas')}</p>
    </div>`;
  if (!rec.rows.length) {
    return {
      side: summary,
      main: emptyState({
        icon: 'sparkles',
        title: hasFilters() ? 'Nada com essa busca' : 'Nenhuma recomendação',
        text: hasFilters() ? 'Mude o instrumento ou o nível.' : 'Veja todas as vagas abertas.',
        actions: hasFilters() ? clearButton() : '<button class="btn btn-secondary" type="button" data-goto-all>Ver todas</button>',
      }),
    };
  }
  const count = hasFilters() ? `<p class="footnote list-count">${plural(rec.rows.length, 'resultado', 'resultados')}</p>` : '';
  return { side: summary, main: count + list(rec.rows.map((v) => vacancyRow(v, { recommended: true })), { className: rec.stale ? 'is-stale' : '' }) };
}

/** Renderiza já o que tem e busca recomendações se a combinação de filtros mudou. */
function ensure({ debounce = 0 } = {}) {
  render();
  if (isGroupProfile() || local.tab !== 'para-voce' || !state.data || !available('vw_recomendacao_vagas')) return;
  const key = `${state.userId}|${local.q.trim()}|${local.level}`;
  if (local.rec?.unavailable) return;
  if (local.recKey === key && (local.loading || (local.rec && !local.rec.stale))) return;
  clearTimeout(local.timer);
  local.timer = setTimeout(() => fetchRecommended(key), debounce);
}

async function fetchRecommended(key) {
  local.recKey = key;
  local.loading = true;
  if (local.rec?.error) local.rec = null;
  else if (local.rec) local.rec.stale = true; // mostra a lista anterior esmaecida enquanto busca
  render();
  let result;
  try {
    result = await repo.recommended({ funcao: local.q.trim(), nivel: local.level });
  } catch (error) {
    // 501 = view/função não instalada no banco: tentar de novo não adianta
    result = error.status === 501 ? { unavailable: true } : { error: errorMessage(error) };
  }
  if (local.recKey !== key) return; // chegou resposta de uma busca antiga
  local.loading = false;
  local.rec = result;
  render();
}
