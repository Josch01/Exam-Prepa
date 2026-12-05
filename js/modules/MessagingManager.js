// ============================================================
//  MessagingManager — Composición, bandeja de entrada y polling
// ============================================================

import { LatexService } from '../core/LatexService.js';

export class MessagingManager {
  constructor({ store, api, ui }) {
    this.store = store;
    this.api = api;
    this.ui = ui;
    this.composeMode = 'message'; // 'message' | 'suggestion'
    this.inboxView = 'inbox';     // 'inbox' | 'archived'
    this.pollInterval = null;
  }

  // ==================== ALUMNO: ENVIAR MENSAJES ====================

  async openComposeModal() {
    const user = this.store.currentUser;
    if (user && user.role === 'student' && !user.section) {
      this.ui.toast('Necesitas tener una sección asignada para enviar mensajes. Habla con tu profesor.', 'error');
      return;
    }

    try {
      this.store.cachedTeachers = await this.api.request('GET', '/api/teachers');
    } catch {
      this.store.cachedTeachers = [];
    }

    const teachers = this.store.cachedTeachers;
    const sel = document.getElementById('compose-to');
    if (teachers.length) {
      sel.innerHTML = teachers.map(t =>
        `<option value="${t.email}">${t.name} — ${t.role === 'superadmin' ? 'Administrador' : 'Profesor'}</option>`
      ).join('');
    } else {
      sel.innerHTML = '<option value="">No hay profesores registrados</option>';
    }

    document.getElementById('compose-subject').value = '';
    document.getElementById('compose-body').value = '';
    this.setComposeMode('message');
    this.ui.openModal('modal-compose');
  }

  setComposeMode(mode) {
    this.composeMode = mode;
    const isMsg = mode === 'message';
    document.getElementById('tab-msg')?.classList.toggle('active', isMsg);
    document.getElementById('tab-sug')?.classList.toggle('active', !isMsg);
    document.getElementById('compose-recipient-group').style.display = isMsg ? '' : 'none';

    if (!isMsg) {
      const sa = this.store.cachedTeachers.find(t => t.role === 'superadmin');
      if (sa) {
        document.getElementById('compose-to').value = sa.email;
      } else {
        const firstOption = document.querySelector('#compose-to option');
        if (firstOption) document.getElementById('compose-to').value = firstOption.value;
      }
    }

    const titleEl = document.getElementById('compose-title');
    if (titleEl) {
      titleEl.innerHTML = isMsg
        ? '<i data-lucide="message-circle" class="w-5 h-5 text-brand-400 inline mr-1.5"></i> Enviar mensaje a profesor'
        : '<i data-lucide="lightbulb" class="w-5 h-5 text-yellow-400 inline mr-1.5"></i> Enviar sugerencia al administrador';
      this.ui.updateIcons(titleEl);
    }
  }

  async sendMessage() {
    const to_email = document.getElementById('compose-to').value;
    const subject = document.getElementById('compose-subject').value.trim();
    const body = document.getElementById('compose-body').value.trim();

    if (!to_email) { this.ui.toast('Selecciona un destinatario.', 'error'); return; }
    if (!body) { this.ui.toast('El mensaje no puede estar vacío.', 'error'); return; }

    try {
      await this.api.request('POST', '/api/messages', { to_email, subject, body, type: this.composeMode });
      this.ui.closeModal('modal-compose');
      this.ui.toast('Mensaje enviado correctamente.', 'success');
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  // ==================== ADMIN: BANDEJA DE ENTRADA ====================

  setInboxView(view) {
    this.inboxView = view;
    document.getElementById('inbox-tab-inbox')?.classList.toggle('active', view === 'inbox');
    document.getElementById('inbox-tab-arch')?.classList.toggle('active', view === 'archived');
    this.loadInbox();
  }

  async loadInbox() {
    const container = document.getElementById('inbox-list');
    if (!container) return;

    container.innerHTML = `
      <div class="flex items-center gap-2 mb-4">
        <button class="px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2.5 transition-all ${this.inboxView === 'inbox' ? 'bg-brand-500 text-white shadow-lg shadow-brand-500/30 ring-1 ring-brand-400' : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'}" id="inbox-tab-inbox" onclick="setInboxView('inbox')"><i data-lucide="inbox" class="w-4 h-4"></i> Recibidos</button>
        <button class="px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2.5 transition-all ${this.inboxView === 'archived' ? 'bg-brand-500 text-white shadow-lg shadow-brand-500/30 ring-1 ring-brand-400' : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'}" id="inbox-tab-arch" onclick="setInboxView('archived')"><i data-lucide="archive" class="w-4 h-4"></i> Archivados</button>
      </div>
      <div id="inbox-toolbar" class="hidden items-center gap-3 p-3 bg-white/5 rounded-2xl border border-white/5 mb-4 shadow-sm"></div>
      <div id="inbox-messages" class="flex flex-col gap-2"><div class="flex flex-col items-center justify-center py-10 opacity-50"><i data-lucide="loader" class="w-8 h-8 animate-spin mb-3"></i><p class="text-sm font-medium">Cargando...</p></div></div>`;

    try {
      const allMsgs = await this.api.request('GET', '/api/messages/inbox');
      const msgs = allMsgs.filter(m =>
        this.inboxView === 'archived' ? (m.archived === true || m.archived === 1) : (!m.archived)
      );
      const msgDiv = document.getElementById('inbox-messages');
      const toolbar = document.getElementById('inbox-toolbar');

      if (!msgs.length) {
        msgDiv.innerHTML = `<div class="flex flex-col items-center justify-center py-16 opacity-50"><i data-lucide="${this.inboxView === 'archived' ? 'archive' : 'mail-open'}" class="w-12 h-12 mb-4 text-gray-400"></i><p class="text-sm font-medium text-gray-300">${this.inboxView === 'archived' ? 'No hay mensajes archivados.' : 'No tienes mensajes nuevos.'}</p></div>`;
        this.ui.updateIcons(container);
        return;
      }

      toolbar.classList.remove('hidden');
      toolbar.classList.add('flex');
      toolbar.innerHTML = `
        <label class="flex items-center cursor-pointer select-none gap-2 hover:bg-white/5 px-2 py-1 rounded-lg transition-colors group">
          <div class="relative flex items-center justify-center">
            <input type="checkbox" id="inbox-select-all" class="peer appearance-none w-4 h-4 border border-gray-500 rounded bg-transparent checked:border-brand-500 checked:bg-brand-500 transition-all cursor-pointer" onchange="toggleSelectAll(this.checked)" />
            <i data-lucide="check" class="absolute w-2.5 h-2.5 text-white opacity-0 peer-checked:opacity-100 pointer-events-none"></i>
          </div>
          <span class="text-[0.83rem] text-gray-400 group-hover:text-gray-300 font-medium tracking-wide">Seleccionar todo</span>
        </label>
        <div class="flex items-center gap-2 border-l border-white/10 pl-3" id="inbox-bulk-actions" style="display:none;">
          ${this.inboxView === 'inbox'
            ? `<button class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center gap-1.5 shadow-sm" onclick="archiveSelectedMessages()"><i data-lucide="archive" class="w-3.5 h-3.5"></i> Archivar</button>`
            : `<button class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center gap-1.5 shadow-sm" onclick="archiveSelectedMessages(false)"><i data-lucide="inbox" class="w-3.5 h-3.5"></i> Mover a recibidos</button>`}
          <button class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white flex items-center gap-1.5 shadow-sm" onclick="deleteSelectedMessages()"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Eliminar</button>
        </div>
        <button class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all text-gray-400 hover:bg-red-500/10 hover:text-red-400 flex items-center gap-1.5 shadow-sm ml-auto" onclick="emptyInbox()">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> ${this.inboxView === 'archived' ? 'Vaciar archivo' : 'Vaciar bandeja'}
        </button>`;

      msgDiv.innerHTML = msgs.map(m => {
        const date = new Date(m.created_at).toLocaleDateString('es-MX', {
          day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
        const badge = m.type === 'suggestion'
          ? '<span class="px-2 py-0.5 rounded-md text-[9px] font-bold tracking-wider uppercase bg-yellow-500/20 text-yellow-300 border border-yellow-500/20 flex items-center gap-1 shadow-sm"><i data-lucide="lightbulb" class="w-3 h-3"></i> Sugerencia</span>'
          : '<span class="px-2 py-0.5 rounded-md text-[9px] font-bold tracking-wider uppercase bg-brand-500/20 text-brand-300 border border-brand-500/20 flex items-center gap-1 shadow-sm"><i data-lucide="message-circle" class="w-3 h-3"></i> Mensaje</span>';

        const isUnread = !m.is_read && !m.archived;
        const archBtn = this.inboxView === 'inbox'
          ? `<button class="px-2 py-2 rounded-xl text-xs font-bold transition-all bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center justify-center shadow-sm" title="Archivar" onclick="event.stopPropagation();archiveMessage(${m.id})"><i data-lucide="archive" class="w-4 h-4"></i></button>`
          : `<button class="px-2 py-2 rounded-xl text-xs font-bold transition-all bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center justify-center shadow-sm" title="Mover a recibidos" onclick="event.stopPropagation();archiveMessage(${m.id}, false)"><i data-lucide="inbox" class="w-4 h-4"></i></button>`;

        return `
          <div class="glass-panel p-4 rounded-2xl flex gap-3 group border hover:-translate-y-0.5 hover:shadow-lg transition-all cursor-pointer ${m.is_read ? 'opacity-80 border-white/5 hover:bg-white/5' : 'bg-gradient-to-r from-brand-500/10 to-transparent border-brand-500/20'}" id="msg-card-${m.id}" onclick="viewMessage(${m.id},'${LatexService.escapeAttr(m.from_name || m.from_email)}','${LatexService.escapeAttr(m.from_section || '')}','${LatexService.escapeAttr(m.subject || '(sin asunto)')}','${LatexService.escapeAttr(m.body)}','${date}')">
            <label class="flex shrink-0 pt-1" onclick="event.stopPropagation()">
              <div class="relative flex items-center justify-center">
                <input type="checkbox" class="inbox-msg-check peer appearance-none w-4 h-4 border border-gray-500 rounded bg-transparent checked:border-brand-500 checked:bg-brand-500 transition-all cursor-pointer" value="${m.id}" onchange="onMsgCheckChange()" />
                <i data-lucide="check" class="absolute w-2.5 h-2.5 text-white opacity-0 peer-checked:opacity-100 pointer-events-none"></i>
              </div>
            </label>
            <div class="flex-1 flex flex-col overflow-hidden">
              <div class="flex items-center justify-between mb-1">
                <div class="flex items-center gap-2">
                  ${isUnread ? '<div class="w-2 h-2 rounded-full bg-brand-400 shadow-[0_0_8px_rgba(108,99,255,0.8)] animate-pulse shrink-0"></div>' : ''}
                  <span class="text-white font-bold text-sm flex items-center gap-2 truncate">${m.from_name || m.from_email} ${m.from_section ? `<span class="bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded text-[9px] font-mono tracking-wider">${m.from_section}</span>` : ''}</span>
                </div>
                <div class="flex items-center gap-3 shrink-0">
                  ${badge}
                  <span class="text-[0.7rem] text-gray-500 font-medium">${date}</span>
                </div>
              </div>
              <div class="text-[0.9rem] font-medium ${m.is_read ? 'text-gray-300' : 'text-white drop-shadow-sm'} mb-1 leading-tight truncate px-1">${m.subject || '(sin asunto)'}</div>
              <div class="text-[0.8rem] text-gray-400 line-clamp-1 leading-relaxed px-1">${m.body}</div>
            </div>
            <div class="flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity pl-2 shrink-0">
              ${archBtn}
              <button class="px-2 py-2 rounded-xl text-xs font-bold transition-all bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white flex items-center justify-center shadow-sm" title="Eliminar" onclick="event.stopPropagation();deleteMessage(${m.id})"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
            </div>
          </div>`;
      }).join('');

      this.ui.updateIcons(container);

      msgs.filter(m => !m.is_read && this.inboxView === 'inbox').forEach(m => {
        setTimeout(() => this.api.request('PUT', `/api/messages/${m.id}/read`).catch(() => {}), 1500);
      });
      if (this.inboxView === 'inbox') this.updateUnreadBadge(0);
    } catch (e) {
      document.getElementById('inbox-messages').innerHTML = `<p style="color:var(--danger);padding:1rem;">${e.message}</p>`;
    }
  }

  onMsgCheckChange() {
    const anyChecked = document.querySelectorAll('.inbox-msg-check:checked').length > 0;
    const bulk = document.getElementById('inbox-bulk-actions');
    if (bulk) bulk.style.display = anyChecked ? 'flex' : 'none';
  }

  toggleSelectAll(checked) {
    document.querySelectorAll('.inbox-msg-check').forEach(cb => { cb.checked = checked; });
    this.onMsgCheckChange();
  }

  getSelectedIds() {
    return Array.from(document.querySelectorAll('.inbox-msg-check:checked')).map(cb => Number(cb.value));
  }

  async deleteSelectedMessages() {
    const ids = this.getSelectedIds();
    if (!ids.length) return;
    if (!confirm(`¿Eliminar ${ids.length} mensaje(s)?`)) return;
    try {
      await this.api.request('DELETE', '/api/messages/bulk', { ids });
      this.ui.toast('Mensajes eliminados.', 'info');
      this.loadInbox();
    } catch (e) { this.ui.toast(e.message, 'error'); }
  }

  async archiveSelectedMessages(archive = true) {
    const ids = this.getSelectedIds();
    if (!ids.length) return;
    try {
      await Promise.all(ids.map(id => this.api.request('PUT', `/api/messages/${id}/archive`, { archived: archive })));
      this.ui.toast(archive ? 'Mensajes archivados.' : 'Mensajes movidos a recibidos.', 'success');
      this.loadInbox();
    } catch (e) { this.ui.toast(e.message, 'error'); }
  }

  async deleteMessage(id) {
    if (!confirm('¿Eliminar este mensaje?')) return;
    try {
      await this.api.request('DELETE', `/api/messages/${id}`);
      this.ui.toast('Mensaje eliminado.', 'info');
      this.loadInbox();
    } catch (e) { this.ui.toast(e.message, 'error'); }
  }

  async archiveMessage(id, archive = true) {
    try {
      await this.api.request('PUT', `/api/messages/${id}/archive`, { archived: archive });
      this.ui.toast(archive ? 'Archivado.' : 'Movido a recibidos.', 'success');
      this.loadInbox();
    } catch (e) { this.ui.toast(e.message, 'error'); }
  }

  async emptyInbox() {
    const label = this.inboxView === 'archived' ? 'el archivo' : 'la bandeja';
    if (!confirm(`¿Eliminar TODOS los mensajes de ${label}? Esta acción no se puede deshacer.`)) return;
    try {
      const archived = this.inboxView === 'archived';
      await this.api.request('DELETE', '/api/messages/bulk', { all: true, archived });
      this.ui.toast('Bandeja vaciada.', 'info');
      this.loadInbox();
    } catch (e) { this.ui.toast(e.message, 'error'); }
  }

  viewMessage(id, fromName, fromSection, subject, body, date) {
    document.getElementById('msg-detail-subject').textContent = subject;
    document.getElementById('msg-detail-meta').innerHTML =
      `<strong>De:</strong> ${fromName}${fromSection ? ' · ' + fromSection : ''} &nbsp;|&nbsp; <strong>Fecha:</strong> ${date}`;
    document.getElementById('msg-detail-body').textContent = body;
    this.ui.openModal('modal-msg-detail');
  }

  updateUnreadBadge(count) {
    const badge = document.getElementById('msg-badge');
    if (!badge) return;
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : count;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  async pollUnreadCount() {
    try {
      const { count } = await this.api.request('GET', '/api/messages/unread');
      this.updateUnreadBadge(count);
    } catch { /* silencioso */ }
  }

  startPolling() {
    this.pollUnreadCount();
    if (this.pollInterval) clearInterval(this.pollInterval);
    this.pollInterval = setInterval(() => this.pollUnreadCount(), 30000);
  }

  stopPolling() {
    if (this.pollInterval) clearInterval(this.pollInterval);
    this.pollInterval = null;
  }
}
