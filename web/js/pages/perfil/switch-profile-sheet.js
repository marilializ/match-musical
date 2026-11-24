/**
 * Escolher o perfil (ainda não há login): um músico ou um grupo que procura integrantes
 * (grupo com vaga aberta). No fim, criar um perfil novo, sem senha.
 */
import { state, me, displayName, groupProfiles, isGroupProfile } from '../../core/state.js';
import { levelLabel } from '../../core/domain.js';
import { plural } from '../../core/format.js';
import * as repo from '../../core/repo.js';
import { openSheet } from '../../ui/sheet.js';
import { segmented, selectSegment } from '../../ui/segmented.js';
import { avatar } from '../../ui/avatar.js';
import { list, row } from '../../ui/list.js';
import { icon } from '../../ui/icon.js';
import { toast } from '../../ui/toast.js';
import { openCreateProfileSheet } from './create-profile-sheet.js';

const profileRow = (id, name, subtitle) => {
  const current = id === state.userId;
  return row({
    leading: avatar(id, name),
    title: name,
    subtitle,
    trailing: current ? icon('check', 'row-check') : '',
    attrs: `data-pick-user="${id}" aria-pressed="${current}"`,
  });
};

export function openSwitchProfileSheet() {
  const musicians = state.data.musicians.map((musician) =>
    profileRow(musician.id, displayName(musician), [musician.category, levelLabel(musician.level)].filter(Boolean).join(' · ')));
  const groups = groupProfiles().map((group) =>
    profileRow(group.id, group.name, [group.type, group.city, group.openVacancies ? plural(group.openVacancies, 'vaga', 'vagas') : '']
      .filter(Boolean).join(' · ')));

  // Abas em vez de uma lista só: os grupos não ficam escondidos depois de todos os músicos.
  const lists = {
    musicos: list(musicians),
    grupos: `${list(groups)}<p class="footnote">Grupos procurando integrantes (com vaga aberta).</p>`,
  };
  let tab = isGroupProfile() && groups.length ? 'grupos' : 'musicos';
  const body = `
    ${groups.length ? segmented({ name: 'perfis', label: 'Tipo de perfil', options: [['musicos', 'Músicos'], ['grupos', 'Grupos']], selected: tab }) : ''}
    <div class="profile-picker" data-profile-list>${lists[tab]}</div>`;
  const foot = state.demo
    ? '<button class="btn btn-secondary btn-block" type="button" disabled><span>Criar perfil</span></button><p class="footnote sheet-foot-note">Criar perfil precisa do banco conectado.</p>'
    : `<button class="btn btn-primary btn-block" type="button" data-create-profile><span>${icon('person-add')}Criar perfil</span></button>`;
  const sheet = openSheet({ title: 'Trocar perfil', body, foot });

  sheet.el.addEventListener('click', async (event) => {
    const segment = event.target.closest('[data-segmented="perfis"] [data-seg]');
    if (segment && segment.dataset.seg !== tab) {
      tab = segment.dataset.seg;
      selectSegment(segment.parentElement, tab);
      sheet.el.querySelector('[data-profile-list]').innerHTML = lists[tab];
      sheet.body.scrollTop = 0;
      return;
    }
    if (event.target.closest('[data-create-profile]')) {
      sheet.close();
      openCreateProfileSheet();
      return;
    }
    const option = event.target.closest('[data-pick-user]');
    if (!option) return;
    const id = Number(option.dataset.pickUser);
    sheet.close();
    if (id === state.userId) return;
    await repo.switchUser(id);
    toast(`Perfil: ${displayName(me())}`);
  });
}
