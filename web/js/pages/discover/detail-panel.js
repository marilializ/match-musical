/**
 * Card de detalhes ao lado do card do deck (tablet e desktop). Mora escondido dentro
 * do card principal e desliza para fora, colado nele, quando a pessoa pede "Ver mais".
 * O movimento é todo em CSS (classe .is-expanded no container); aqui entram o conteúdo
 * e o estado. Mostra só o que o card NÃO mostra: descrição, vagas em detalhe, integrantes.
 */
import { esc } from '../../core/format.js';
import { icon } from '../../ui/icon.js';
import { groupDetails, fillMembers } from '../../features/group-details.js';
import { musicianDetails } from '../../features/musician-details.js';

const ABOUT = { Banda: 'Sobre a banda', Orquestra: 'Sobre a orquestra', Coral: 'Sobre o coral' };

/**
 * @param {HTMLElement} container  elemento que recebe .is-expanded (o card se desloca junto)
 * @param {HTMLElement} panel      o card lateral
 * @param {object} hooks           onClose() — chamado quando fecha pelo próprio botão
 */
export function createDetailPanel(container, panel, { onClose } = {}) {
  let openId = null;
  panel.inert = true;
  panel.tabIndex = -1; // clicar no texto deixa o foco aqui (fora da ordem do Tab): as setas rolam o painel
  panel.setAttribute('aria-labelledby', 'detail-panel-title');

  /** item: o grupo (perfil de músico) ou o músico (perfil de grupo) do card do topo. */
  function open(item) {
    openId = item.id;
    const musician = item.kind === 'musician';
    const title = musician ? 'Sobre o músico' : ABOUT[item.type] ?? 'Sobre o grupo';
    panel.innerHTML = `
      <div class="detail-panel-head">
        <h2 class="detail-panel-title" id="detail-panel-title">${esc(title)}</h2>
        <button class="close-btn" type="button" data-close-panel aria-label="Fechar detalhes"><span>${icon('x')}</span></button>
      </div>
      ${musician ? musicianDetails(item, { tags: false }) : groupDetails(item, { tags: false })}`;
    panel.scrollTop = 0;
    panel.inert = false;
    container.classList.add('is-expanded');
    panel.focus({ preventScroll: true }); // quem abriu quer ler: as setas passam a rolar os detalhes
    if (!musician) fillMembers(panel, item.id, () => openId === item.id);
  }

  function close() {
    if (openId == null) return;
    openId = null;
    const hadFocus = panel.contains(document.activeElement); // antes do inert, que derruba o foco
    panel.inert = true;
    container.classList.remove('is-expanded'); // o conteúdo fica até o fade terminar
    // devolve o foco ao "Ver mais"; se a pessoa já está em outro lugar, não puxa de volta
    if (hadFocus) container.querySelector('.card[data-depth="0"] [data-details]')?.focus({ preventScroll: true });
  }

  panel.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-panel]')) { close(); onClose?.(); }
  });

  return {
    open,
    close,
    get openId() { return openId; },
  };
}
