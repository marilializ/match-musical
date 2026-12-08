/**
 * Setas, Home e End nos grupos de escolha única (abas internas e chips): o teclado que os
 * papéis ARIA "tablist" e "radiogroup" prometem. Mover o foco já escolhe a opção.
 */
const GROUP = '[role="tablist"], [role="radiogroup"]';
const ITEM = '[role="tab"], [role="radio"]';

export function initChoiceKeys() {
  document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const item = event.target.closest?.(ITEM);
    const group = item?.closest(GROUP);
    if (!group) return;
    const items = [...group.querySelectorAll(ITEM)];
    const at = items.indexOf(item);
    const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const index = (to + items.length) % items.length;
    const holder = group.parentElement;
    const label = group.getAttribute('aria-label');
    items[index].focus();
    items[index].click();
    // os chips são redesenhados ao escolher: devolve o foco à mesma posição
    if (!group.isConnected) holder.querySelector(`[aria-label="${CSS.escape(label)}"]`)?.querySelectorAll(ITEM)[index]?.focus();
  });
}
