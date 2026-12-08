/**
 * Criar perfil sem senha (ainda não há login).
 *   Músico → Usuario + Musico
 *   Grupo  → Usuario + Grupo_Musical + Banda/Orquestra/Coral + gênero + a primeira vaga:
 *            o grupo entra no app já dizendo quem procura.
 * Tudo numa transação no servidor (CadastroDAO). Depois de criar, o app já entra no perfil.
 */
import { state, displayName, me } from '../../core/state.js';
import { GROUP_KINDS } from '../../core/domain.js';
import { esc, norm, errorMessage } from '../../core/format.js';
import * as repo from '../../core/repo.js';
import { openSheet } from '../../ui/sheet.js';
import { segmented, selectSegment } from '../../ui/segmented.js';
import { chips } from '../../ui/chips.js';
import { icon } from '../../ui/icon.js';
import { setBusy } from '../../ui/busy.js';
import { toast } from '../../ui/toast.js';
import {
  textField, textArea, choiceField, levelOptions, fillChoices, readValues, showFieldError, clearFieldErrors,
} from '../../ui/form.js';

const USERNAME = /^[A-Za-z0-9._-]{3,100}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** "Marina Costa" → "marina_costa" (sugestão de nome de usuário). */
const slug = (text) => norm(text).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);

function musicianFields(values) {
  return `
    ${textField({ id: 'cp-nome', name: 'nome', label: 'Seu nome', value: values.nome, placeholder: 'Ex.: Marina Costa', maxlength: 150, required: true, autocomplete: 'name' })}
    ${textField({ id: 'cp-categoria', name: 'categoria', label: 'Instrumento principal', value: values.categoria, placeholder: 'Ex.: Guitarra' })}
    ${choiceField({ id: 'cp-nivel', name: 'nivel', label: 'Nível' })}
    ${textArea({ id: 'cp-sobre', name: 'sobre', label: 'Sobre você', value: values.sobre, placeholder: 'Uma frase sobre o seu som' })}`;
}

function groupFields(values, tipo) {
  return `
    ${textField({ id: 'cp-nome', name: 'nome', label: 'Nome do grupo', value: values.nome, placeholder: 'Ex.: Banda Horizonte', maxlength: 150, required: true })}
    <div class="form-field">
      <span class="field-label">Tipo</span>
      ${chips({ label: 'Tipo de grupo', options: GROUP_KINDS.map((kind) => [kind, kind]), selected: tipo, attr: 'data-tipo' })}
    </div>
    ${textField({ id: 'cp-cidade', name: 'cidade', label: 'Cidade', value: values.cidade, placeholder: 'Ex.: Recife' })}
    ${choiceField({ id: 'cp-genero', name: 'genero', label: 'Gênero' })}
    ${textField({ id: 'cp-vaga', name: 'vaga', label: 'Quem vocês procuram', value: values.vaga, placeholder: 'Ex.: Baterista', required: true, hint: 'Vira a primeira vaga aberta do grupo.' })}
    ${choiceField({ id: 'cp-vaga-nivel', name: 'vagaNivel', label: 'Nível mínimo da vaga' })}
    ${textArea({ id: 'cp-sobre', name: 'sobre', label: 'Sobre o grupo', value: values.sobre, placeholder: 'O que vocês tocam, onde ensaiam' })}`;
}

export function openCreateProfileSheet() {
  const local = { kind: 'musico', tipo: GROUP_KINDS[0], values: {}, usernameEdited: false };
  const body = `
    ${segmented({ name: 'kind', label: 'Tipo de perfil', options: [['musico', 'Músico'], ['grupo', 'Grupo']], selected: local.kind })}
    <form class="form-stack" id="create-profile-form" novalidate>
      <div class="form-stack" data-kind-fields></div>
      <h3 class="section-title">Conta</h3>
      ${textField({ id: 'cp-usuario', name: 'usuario', label: 'Nome de usuário', placeholder: 'Ex.: marina_costa', required: true, autocomplete: 'username', hint: 'Letras, números, ponto, hífen ou _.' })}
      ${textField({ id: 'cp-email', name: 'email', label: 'E-mail', placeholder: 'voce@exemplo.com', maxlength: 150, required: true, type: 'email', autocomplete: 'email', inputmode: 'email' })}
      <p class="form-note">${icon('info')}<span>Sem senha: quem usar este computador pode entrar no perfil.</span></p>
      <p class="field-error" data-form-error role="alert" hidden></p>
    </form>`;
  const foot = '<button class="btn btn-primary btn-block" type="submit" form="create-profile-form"><span>Criar perfil</span></button>';
  const sheet = openSheet({ title: 'Criar perfil', body, foot });
  const form = sheet.el.querySelector('form');
  const kindFields = form.querySelector('[data-kind-fields]');
  const kinds = sheet.el.querySelector('[data-segmented="kind"]');
  const button = sheet.el.querySelector('[type="submit"]');
  const username = form.elements.usuario;

  const genreOptions = [['', 'Não informar'], ...(state.data?.genres ?? []).map((genre) => [String(genre.id), genre.name])];

  function renderKind() {
    kindFields.innerHTML = local.kind === 'grupo' ? groupFields(local.values, local.tipo) : musicianFields(local.values);
    fillChoices(kindFields, {
      nivel: levelOptions('Não informar'),
      genero: genreOptions,
      vagaNivel: levelOptions('Qualquer nível'),
    }, local.values);
  }
  renderKind();

  // Trocar Músico/Grupo guarda o que já foi digitado (o nome e o texto valem para os dois).
  sheet.el.addEventListener('click', (event) => {
    const option = event.target.closest('[data-segmented="kind"] [data-seg]');
    if (option && option.dataset.seg !== local.kind) {
      Object.assign(local.values, readValues(kindFields));
      local.kind = option.dataset.seg;
      selectSegment(kinds, local.kind);
      clearFieldErrors(form);
      renderKind();
      return;
    }
    const tipo = event.target.closest('[data-tipo]');
    if (tipo) {
      local.tipo = tipo.dataset.tipo;
      tipo.parentElement.querySelectorAll('[data-tipo]').forEach((chip) => {
        chip.setAttribute('aria-checked', String(chip === tipo));
        chip.tabIndex = chip === tipo ? 0 : -1;
      });
    }
  });

  // Sugere o nome de usuário a partir do nome, até a pessoa escrever o dela.
  form.addEventListener('input', (event) => {
    if (event.target === username) { local.usernameEdited = username.value.trim() !== ''; return; }
    if (event.target.name === 'nome' && !local.usernameEdited) username.value = slug(event.target.value);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const general = form.querySelector('[data-form-error]');
    general.hidden = true;
    const values = { kind: local.kind, ...readValues(form) };
    if (local.kind === 'grupo') values.tipo = local.tipo;

    const problems = [];
    if (!values.nome) problems.push(['nome', local.kind === 'grupo' ? 'Escreva o nome do grupo.' : 'Escreva seu nome.']);
    if (local.kind === 'grupo' && !values.vaga) problems.push(['vaga', 'Diga quem vocês procuram. Ex.: Baterista']);
    if (!USERNAME.test(values.usuario)) problems.push(['usuario', 'Use de 3 a 100 letras, números, ponto, hífen ou _.']);
    if (!EMAIL.test(values.email)) problems.push(['email', 'Escreva um e-mail válido. Ex.: voce@exemplo.com']);
    if (problems.length) {
      problems.forEach(([name, message]) => showFieldError(form, name, message));
      form.querySelector(`[name="${problems[0][0]}"]`)?.focus();
      return;
    }

    setBusy(button, true);
    try {
      await repo.createProfile(values);
      sheet.close();
      toast(`Perfil criado: ${displayName(me())}`);
    } catch (error) {
      setBusy(button, false);
      const message = errorMessage(error);
      // Nome de usuário ou e-mail repetidos (UNIQUE de Usuario): o erro vai para o campo certo.
      const field = /nome de usuário/i.test(message) ? 'usuario' : /e-mail/i.test(message) ? 'email' : '';
      if (!field || !showFieldError(form, field, message)) {
        general.innerHTML = esc(message);
        general.hidden = false;
      }
      if (field) form.elements[field].focus();
    }
  });
}
