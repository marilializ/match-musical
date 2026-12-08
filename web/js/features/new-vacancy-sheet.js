/** Perfil de grupo: abrir uma vaga nova (INSERT em Vaga). */
import { errorMessage } from '../core/format.js';
import * as repo from '../core/repo.js';
import { openSheet } from '../ui/sheet.js';
import { setBusy } from '../ui/busy.js';
import { toast } from '../ui/toast.js';
import { textField, textArea, choiceField, levelOptions, fillChoices, readValues, showFieldError, clearFieldErrors } from '../ui/form.js';

export function openNewVacancySheet() {
  const body = `
    <form class="form-stack" id="new-vacancy-form" novalidate>
      ${textField({ id: 'nv-funcao', name: 'funcao', label: 'Quem vocês procuram', placeholder: 'Ex.: Baterista', required: true })}
      ${choiceField({ id: 'nv-nivel', name: 'nivel', label: 'Nível mínimo' })}
      ${textArea({ id: 'nv-descricao', name: 'descricao', label: 'O que a vaga pede', placeholder: 'Ex.: Ensaios aos sábados, repertório de rock' })}
      <p class="field-error" data-form-error role="alert" hidden></p>
    </form>`;
  const foot = '<button class="btn btn-primary btn-block" type="submit" form="new-vacancy-form"><span>Abrir vaga</span></button>';
  const sheet = openSheet({ title: 'Abrir vaga', body, foot });
  const form = sheet.el.querySelector('form');
  const button = sheet.el.querySelector('[type="submit"]');
  fillChoices(form, { nivel: levelOptions('Qualquer nível') });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const general = form.querySelector('[data-form-error]');
    general.hidden = true;
    const values = readValues(form);
    if (!values.funcao) { showFieldError(form, 'funcao', 'Escreva quem vocês procuram. Ex.: Baterista'); form.elements.funcao.focus(); return; }

    setBusy(button, true);
    try {
      await repo.openVacancy(values);
      sheet.close();
      toast(`Vaga aberta: ${values.funcao}`);
    } catch (error) {
      setBusy(button, false);
      general.textContent = errorMessage(error);
      general.hidden = false;
    }
  });
}
