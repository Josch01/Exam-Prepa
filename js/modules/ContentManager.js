// ============================================================
//  ContentManager — Anuncios y Material de Estudio (Alumno + Admin)
// ============================================================

import { LatexService } from '../core/LatexService.js';
import { ModuleScheduleService } from '../core/ModuleScheduleService.js';

export class ContentManager {
  constructor({ store, api, ui }) {
    this.store = store;
    this.api = api;
    this.ui = ui;
  }

  // ==================== ANUNCIOS ====================

  async renderAnnouncements() {
    const section = document.getElementById('announcements-section');
    if (!section) return;
    try {
      const items = await this.api.request('GET', '/api/announcements');
      if (!items.length) { section.innerHTML = ''; return; }

      const banners = items.filter(a => a.image_url);
      const texts = items.filter(a => !a.image_url);

      let html = '<h2 class="text-xl font-black text-white mb-4 flex items-center gap-2 font-outfit px-1"><i data-lucide="megaphone" class="w-5 h-5 text-brand-400"></i> Avisos Importantes</h2>';

      if (banners.length) {
        html += `<div class="flex overflow-x-auto gap-4 pb-4 custom-scrollbar snap-x">${banners.map(a => `
          <div class="relative w-72 h-40 rounded-3xl overflow-hidden shrink-0 snap-center group cursor-pointer border border-white/10 shadow-lg" onclick="openLightbox('${a.image_url}')">
            <img src="${a.image_url}" alt="${a.title}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"/>
            <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent flex flex-col justify-end p-4">
              <span class="text-[0.9rem] font-bold text-white leading-tight drop-shadow-md">${a.title}</span>
              <span class="text-[10px] font-bold text-white/70 uppercase tracking-widest mt-1 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1"><i data-lucide="zoom-in" class="w-3 h-3"></i> Ampliar</span>
            </div>
          </div>`).join('')}</div>`;
      }

      if (texts.length) {
        html += `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">` + texts.map(a => {
          const date = new Date(a.created_at).toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
          const linkBtn = a.link_url
            ? `<a href="${a.link_url}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-white/5 hover:bg-brand-500/20 text-gray-300 hover:text-brand-300 flex items-center gap-1.5 shadow-sm border border-white/5"><i data-lucide="external-link" class="w-3.5 h-3.5"></i> Enlace</a>`
            : '';
          return `
            <div class="glass-card p-5 rounded-3xl flex flex-col border border-white/5 hover:bg-white/5 transition-colors group relative overflow-hidden">
              <div class="absolute top-0 right-0 w-24 h-24 bg-brand-500/10 rounded-bl-full -mr-8 -mt-8 opacity-50 group-hover:scale-125 transition-transform duration-500"></div>
              <div class="text-base font-black text-white font-outfit leading-tight mb-2 pr-6">${a.title}</div>
              ${a.content ? `<div class="text-[0.85rem] text-gray-400 mb-4 line-clamp-3 leading-relaxed relative z-10">${a.content}</div>` : ''}
              <div class="flex items-center justify-between mt-auto pt-4 border-t border-white/5 relative z-10">
                <span class="text-[10px] font-bold text-gray-500 tracking-wider uppercase flex items-center gap-1.5"><i data-lucide="calendar" class="w-3.5 h-3.5"></i> ${date}</span>
                ${linkBtn}
              </div>
            </div>`;
        }).join('') + `</div>`;
      }

      html += '<div style="margin-bottom:1rem;"></div>';
      section.innerHTML = html;
      setTimeout(() => this.ui.updateIcons(section), 10);
    } catch {
      section.innerHTML = '';
    }
  }

  async renderAnnouncementsPanel() {
    try {
      this.store.cachedAnnouncements = await this.api.request('GET', '/api/announcements');
      const items = this.store.cachedAnnouncements;
      const tbody = document.getElementById('announcements-tbody');
      if (!items.length) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center p-8 text-gray-500 font-medium">Sin anuncios. Crea uno con el botón de arriba.</td></tr>';
        return;
      }
      tbody.innerHTML = items.map(a => `
        <tr class="border-b border-white/5 hover:bg-white/5 transition-colors group">
          <td class="p-4">
            <strong class="text-white flex items-center gap-2">${a.title}
            ${a.image_url ? '<i data-lucide="image" class="w-3.5 h-3.5 text-blue-400" title="Tiene imagen"></i>' : ''}
            ${a.link_url ? '<i data-lucide="link" class="w-3.5 h-3.5 text-brand-400" title="Tiene link"></i>' : ''}
            </strong>
          </td>
          <td class="p-4 text-[0.85rem] text-gray-400 max-w-[220px] truncate" title="${a.content || ''}">${a.content || '—'}</td>
          <td class="p-4"><span class="px-2 py-1 rounded-md text-[10px] font-bold tracking-wider uppercase border shadow-sm inline-flex items-center gap-1 ${a.active ? 'bg-gradient-to-r from-emerald-500/20 to-emerald-600/20 text-emerald-300 border-emerald-500/20' : 'bg-gradient-to-r from-gray-500/20 to-gray-600/20 text-gray-400 border-gray-500/20'}">${a.active ? '<i data-lucide="eye" class="w-3 h-3"></i> Visible' : '<i data-lucide="eye-off" class="w-3 h-3"></i> Oculto'}</span></td>
          <td class="p-4 pr-6">
            <div class="flex justify-end gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
              <button class="px-3 py-2 rounded-xl text-[11px] font-bold transition-all relative overflow-hidden bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center shadow-sm" onclick="openEditAnnouncementModal('${a.id}')">
                <i data-lucide="edit-2" class="w-3.5 h-3.5"></i>
              </button>
              <button class="px-3 py-2 rounded-xl text-[11px] font-bold transition-all bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white flex items-center shadow-sm" onclick="deleteAnnouncement('${a.id}')">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </td>
        </tr>`).join('');
      setTimeout(() => this.ui.updateIcons(tbody), 10);
    } catch (e) {
      this.ui.toast('Error: ' + e.message, 'error');
    }
  }

  openAddAnnouncementModal() {
    document.getElementById('ann-edit-id').value = '';
    document.getElementById('ann-title').value = '';
    document.getElementById('ann-content').value = '';
    document.getElementById('ann-link').value = '';
    document.getElementById('ann-image').value = '';
    document.getElementById('ann-active').checked = true;
    document.getElementById('modal-ann-title').textContent = 'Nuevo anuncio';
    this.ui.openModal('modal-announcement');
  }

  openEditAnnouncementModal(id) {
    const a = this.store.cachedAnnouncements.find(x => x.id === id);
    if (!a) return;
    document.getElementById('ann-edit-id').value = a.id;
    document.getElementById('ann-title').value = a.title;
    document.getElementById('ann-content').value = a.content || '';
    document.getElementById('ann-link').value = a.link_url || '';
    document.getElementById('ann-image').value = a.image_url || '';
    document.getElementById('ann-active').checked = !!a.active;
    document.getElementById('modal-ann-title').textContent = 'Editar anuncio';
    this.ui.openModal('modal-announcement');
  }

  async saveAnnouncement() {
    const id = document.getElementById('ann-edit-id').value;
    const title = document.getElementById('ann-title').value.trim();
    const content = document.getElementById('ann-content').value.trim();
    const link_url = document.getElementById('ann-link').value.trim();
    const image_url = document.getElementById('ann-image').value.trim();
    const active = document.getElementById('ann-active').checked;

    if (!title) { this.ui.toast('El título es obligatorio.', 'error'); return; }

    try {
      if (id) {
        await this.api.request('PUT', `/api/announcements/${id}`, { title, content, active, link_url, image_url });
        this.ui.toast('Anuncio actualizado.', 'success');
      } else {
        await this.api.request('POST', '/api/announcements', { title, content, active, link_url, image_url });
        this.ui.toast('Anuncio publicado.', 'success');
      }
      this.ui.closeModal('modal-announcement');
      this.renderAnnouncementsPanel();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  async deleteAnnouncement(id) {
    if (!confirm('¿Eliminar este anuncio?')) return;
    try {
      await this.api.request('DELETE', `/api/announcements/${id}`);
      this.ui.toast('Anuncio eliminado.', 'info');
      this.renderAnnouncementsPanel();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  // ==================== MATERIAL DE ESTUDIO ====================

  async renderMaterialPanel() {
    try {
      this.store.cachedMaterial = await this.api.request('GET', '/api/material');
      this.populateMaterialModuleFilter();
      this.applyMaterialFilter();
    } catch (e) {
      this.ui.toast('Error cargando material: ' + e.message, 'error');
    }
  }

  populateMaterialModuleFilter() {
    const sel = document.getElementById('filter-material-module');
    if (!sel) return;
    const prev = sel.value;
    const modules = [...new Set((this.store.cachedMaterial || []).map(m => ModuleScheduleService.normalizeGroupKey(m.title)))]
      .sort(LatexService.naturalSort);
    sel.innerHTML = '<option value="">Todos los módulos</option>' +
      modules.map(m => `<option value="${LatexService.escapeAttr(m)}">${LatexService.escapeAttr(m)}</option>`).join('');
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  }

  applyMaterialFilter() {
    const search = (document.getElementById('filter-material-search')?.value || '').trim().toLowerCase();
    const modFilter = document.getElementById('filter-material-module')?.value || '';
    const items = (this.store.cachedMaterial || []).filter(m => {
      const matchSearch = !search ||
        (m.title || '').toLowerCase().includes(search) ||
        (m.file_name || '').toLowerCase().includes(search);
      const matchMod = !modFilter || ModuleScheduleService.normalizeGroupKey(m.title) === modFilter;
      return matchSearch && matchMod;
    });

    const tbody = document.getElementById('material-tbody');
    if (!tbody) return;
    if (!items.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center p-8 text-gray-500 font-medium">No se encontró material con ese filtro.</td></tr>';
      return;
    }

    items.sort((a, b) => LatexService.naturalSort(a.title || '', b.title || ''));

    tbody.innerHTML = items.map(m => {
      const shortLink = m.link.length > 45 ? m.link.slice(0, 45) + '…' : m.link;
      return `<tr class="border-b border-white/5 hover:bg-white/5 transition-colors group">
        <td class="p-4"><strong class="flex items-center gap-2 text-white"><i data-lucide="${m.icon && m.icon.length > 2 ? m.icon : 'file-text'}" class="w-5 h-5 text-brand-400"></i> ${m.title}</strong></td>
        <td class="p-4 text-sm text-gray-300">${m.file_name}</td>
        <td class="p-4"><a href="${m.link}" target="_blank" class="text-[0.82rem] text-brand-400 hover:text-brand-300 transition-colors break-all flex items-center gap-1.5"><i data-lucide="external-link" class="w-3.5 h-3.5"></i> ${shortLink}</a></td>
        <td class="p-4 pr-6">
          <div class="flex justify-end gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
            <button class="px-3 py-2 rounded-xl text-[11px] font-bold transition-all bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center shadow-sm" onclick="openEditMaterialModal('${m.id}')">
              <i data-lucide="edit-2" class="w-3.5 h-3.5"></i>
            </button>
            <button class="px-3 py-2 rounded-xl text-[11px] font-bold transition-all bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white flex items-center shadow-sm" onclick="deleteMaterial('${m.id}')">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </td>
      </tr>`;
    }).join('');
    setTimeout(() => this.ui.updateIcons(tbody), 10);
  }

  async renderStudyMaterial() {
    const section = document.getElementById('material-section');
    const grid = document.getElementById('material-grid');
    if (!section || !grid) return;
    try {
      const items = await this.api.request('GET', '/api/material');
      if (!items.length) {
        section.style.display = 'none';
        grid.innerHTML = `
          <div class="glass-card rounded-3xl p-8 border border-white/10 text-center col-span-full">
            <div class="w-12 h-12 rounded-2xl bg-brand-500/15 border border-brand-400/25 text-brand-300 flex items-center justify-center mx-auto mb-3">
              <i data-lucide="folder-open" class="w-6 h-6"></i>
            </div>
            <h3 class="font-outfit font-bold text-white text-base mb-1">Sin material disponible todavía</h3>
            <p class="text-xs text-gray-400">Cuando tu profesor suba guías o archivos para tu módulo aparecerán aquí.</p>
          </div>`;
        this.ui.updateIcons(grid);
        return;
      }

      const groups = {};
      const order = [];
      items.forEach(m => {
        const key = ModuleScheduleService.normalizeGroupKey(m.title);
        if (!groups[key]) { groups[key] = []; order.push(key); }
        groups[key].push(m);
      });

      order.sort(LatexService.naturalSort);
      Object.values(groups).forEach(g =>
        g.sort((a, b) => LatexService.naturalSort(a.file_name || '', b.file_name || ''))
      );

      const currentModNum = this.store.studentSectionInfo?.progress?.module || null;

      grid.innerHTML = order.map((title, i) => {
        const files = groups[title];
        const modNum = ModuleScheduleService.extractModuleNumber(title);
        const isCurrentMod = currentModNum !== null && modNum === currentModNum;
        const fileRows = files.map(m => `
          <a class="flex items-center justify-between p-3 border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors cursor-pointer group/file rounded-xl" href="${m.link}" target="_blank" rel="noopener noreferrer">
            <div class="flex items-center gap-3 overflow-hidden">
              <div class="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center shrink-0 border border-white/10 group-hover/file:bg-white/10 transition-colors">
                <i data-lucide="${m.icon && m.icon.length > 2 ? m.icon : 'file-text'}" class="w-4 h-4 text-brand-300"></i>
              </div>
              <span class="text-sm font-bold text-gray-200 group-hover/file:text-white transition-colors truncate">${m.file_name}</span>
            </div>
            <span class="text-[10px] uppercase tracking-wider font-bold text-brand-400 sm:opacity-0 sm:group-hover/file:opacity-100 transition-opacity whitespace-nowrap pl-2 flex items-center gap-1.5"><i data-lucide="external-link" class="w-3.5 h-3.5 inline"></i> <span class="hidden sm:inline">Abrir</span></span>
          </a>`).join('');

        return `
          <div class="glass-card rounded-3xl flex flex-col relative overflow-hidden transition-all duration-300 border ${isCurrentMod ? 'border-brand-400/35' : 'border-white/5'} mb-2 sm:mb-4">
            <div class="p-4 flex items-center gap-4 cursor-pointer hover:bg-white/5 transition-colors z-10" onclick="toggleMaterialGroup(${i})">
              <div class="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500/30 to-blue-400/10 flex items-center justify-center text-xl shadow-inner border border-blue-500/20 shrink-0">
                <i data-lucide="folder" class="w-5 h-5 text-blue-300"></i>
              </div>
              <div class="flex flex-col flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h4 class="text-base font-black text-white leading-tight font-outfit mt-0.5">${title}</h4>
                  ${isCurrentMod ? '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">En curso</span>' : ''}
                </div>
                <span class="text-[0.75rem] text-gray-400 font-medium mt-0.5">${files.length} archivo${files.length !== 1 ? 's' : ''}</span>
              </div>
              <div class="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center shrink-0 border border-white/10 text-gray-400 transition-transform duration-300" id="mat-arrow-${i}" style="${isCurrentMod ? 'transform:rotate(180deg)' : ''}">
                <i data-lucide="chevron-down" class="w-4 h-4"></i>
              </div>
            </div>
            <div class="${isCurrentMod ? 'flex' : 'hidden'} flex-col gap-1 px-3 pb-3 pt-1 border-t border-white/5 bg-black/20" id="mat-body-${i}">
              ${fileRows}
            </div>
          </div>`;
      }).join('');

      section.style.display = '';
      setTimeout(() => this.ui.updateIcons(grid), 10);
    } catch {
      section.style.display = 'none';
    }
  }

  toggleMaterialGroup(i) {
    const body = document.getElementById('mat-body-' + i);
    const arrow = document.getElementById('mat-arrow-' + i);
    if (!body) return;
    body.classList.toggle('hidden');
    if (arrow) arrow.style.transform = body.classList.contains('hidden') ? '' : 'rotate(180deg)';
  }

  openAddMaterialModal() {
    document.getElementById('mat-edit-id').value = '';
    document.getElementById('mat-title').value = '';
    document.getElementById('mat-filename').value = '';
    document.getElementById('mat-link').value = '';
    document.getElementById('mat-icon').value = 'file-text';
    document.getElementById('mat-order').value = '0';
    document.getElementById('modal-material-title').textContent = 'Agregar material';
    this.ui.openModal('modal-material');
  }

  openEditMaterialModal(id) {
    const m = this.store.cachedMaterial.find(x => x.id === id);
    if (!m) return;
    document.getElementById('mat-edit-id').value = m.id;
    document.getElementById('mat-title').value = m.title;
    document.getElementById('mat-filename').value = m.file_name;
    document.getElementById('mat-link').value = m.link;
    document.getElementById('mat-icon').value = m?.icon || 'file-text';
    document.getElementById('mat-order').value = m?.sort_order || 0;
    document.getElementById('modal-material-title').textContent = 'Editar material';
    this.ui.openModal('modal-material');
  }

  async saveMaterial() {
    const id = document.getElementById('mat-edit-id').value;
    const title = document.getElementById('mat-title').value.trim();
    const file_name = document.getElementById('mat-filename').value.trim();
    const link = document.getElementById('mat-link').value.trim();
    const icon = document.getElementById('mat-icon').value.trim() || 'file-text';
    const sort_order = parseInt(document.getElementById('mat-order').value, 10) || 0;

    if (!title || !file_name || !link) {
      this.ui.toast('Título, nombre de archivo y link son obligatorios.', 'error');
      return;
    }

    try {
      if (id) {
        await this.api.request('PUT', `/api/material/${id}`, { title, file_name, link, icon, sort_order });
        this.ui.toast('Material actualizado.', 'success');
      } else {
        await this.api.request('POST', '/api/material', { title, file_name, link, icon, sort_order });
        this.ui.toast('Material agregado.', 'success');
      }
      this.ui.closeModal('modal-material');
      this.renderMaterialPanel();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  async deleteMaterial(id) {
    if (!confirm('¿Eliminar este archivo de material?')) return;
    try {
      await this.api.request('DELETE', `/api/material/${id}`);
      this.ui.toast('Material eliminado.', 'info');
      this.renderMaterialPanel();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }
}
