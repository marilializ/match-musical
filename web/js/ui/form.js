/**
 * Campos de formulário (cadastro de perfil, abrir vaga). Rótulo sempre visível em cima;
 * o que é opcional diz "(opcional)" — o resto é obrigatório, sem asterisco.
 * O erro aparece embaixo do campo que precisa de ajuste.
 */
import { esc } from '../core/format.js';
import { LEVELS, levelLabel } from '../core/domain.js';
import './dropdown.js';

const optional = (required) => (required ? '' : ' <span class="field-optional">(opcional)</span>');
const errorSlot = (id) => `<p class="field-error" id="${id}-error" hidden></p>`;

export function textField({ id, name, label, value = '', placeholder = '', maxlength = 100, required = false,
  type = 'text', autocomplete = 'off', inputmode = '', hint = '' }) {
  return `
    <div class="form-field">
      <label class="field-label" for="${id}">${esc(label)}${optional(required)}</label>
      <input class="field" id="${id}" name="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}"
             maxlength="${maxlength}" autocomplete="${autocomplete}"${inputmode ? ` inputmode="${inputmode}"` : ''}
             autocapitalize="${type === 'email' || name === 'usuario' ? 'off' : 'sentences'}" spellcheck="false"
             aria-describedby="${id}-error${hint ? ` ${id}-hint` : ''}">
      ${hint ? `<p class="field-hint" id="${id}-hint">${esc(hint)}</p>` : ''}
      ${errorSlot(id)}
    </div>`;
}

export function textArea({ id, name, label, value = '', placeholder = '', maxlength = 500 }) {
  return `
    <div class="form-field">
      <label class="field-label" for="${id}">${esc(label)}${optional(false)}</label>
      <textarea class="field" id="${id}" name="${name}" rows="3" maxlength="${maxlength}" placeholder="${esc(placeholder)}"
                aria-describedby="${id}-error">${esc(value)}</textarea>
      ${errorSlot(id)}
    </div>`;
}

/** Escolha única com <sync-dropdown>. As opções entram depois, com fillChoices(). */
export const choiceField = ({ id, name, label }) => `
  <div class="form-field">
    <span class="field-label" id="${id}-label">${esc(label)}${optional(false)}</span>
    <sync-dropdown variant="field" id="${id}" data-name="${name}" label="${esc(label)}"></sync-dropdown>
  </div>`;

/** Opções de nível: a primeira é "sem nível" (valor vazio). */
export const levelOptions = (none) => [['', none], ...LEVELS.map((level) => [level, levelLabel(level)])];

/** Preenche os <sync-dropdown> de um formulário: { nome: [opções], ... } e os valores atuais. */
export function fillChoices(root, options, values = {}) {
  for (const dropdown of root.querySelectorAll('sync-dropdown[data-name]')) {
    const name = dropdown.dataset.name;
    if (options[name]) dropdown.options = options[name];
    dropdown.value = values[name] ?? '';
  }
}

/** Todos os valores (inputs, textareas e dropdowns), já sem espaços nas pontas. */
export function readValues(root) {
  const values = {};
  for (const field of root.querySelectorAll('input[name], textarea[name]')) values[field.name] = field.value.trim();
  for (const dropdown of root.querySelectorAll('sync-dropdown[data-name]')) values[dropdown.dataset.name] = dropdown.value;
  return values;
}

export function showFieldError(root, name, message) {
  const field = root.querySelector(`[name="${name}"]`);
  if (!field) return false;
  const error = root.querySelector(`#${field.id}-error`);
  field.setAttribute('aria-invalid', 'true');
  error.textContent = message;
  error.hidden = false;
  return true;
}

export function clearFieldErrors(root) {
  root.querySelectorAll('[aria-invalid="true"]').forEach((field) => field.removeAttribute('aria-invalid'));
  root.querySelectorAll('.field-error').forEach((error) => { error.hidden = true; });
}
