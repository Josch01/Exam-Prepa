// ============================================================
//  AdminDashboard — Panel de administración, alumnos, permisos, exámenes y CSV
// ============================================================

import { LatexService } from '../core/LatexService.js';
import { ModuleScheduleService } from '../core/ModuleScheduleService.js';

export class AdminDashboard {
  constructor({ store, api, ui, analytics, content, messaging, liveQuiz, settings, lessonStudio }) {
    this.store = store;
    this.api = api;
    this.ui = ui;
    this.analytics = analytics;
    this.content = content;
    this.messaging = messaging;
    this.liveQuiz = liveQuiz;
    this.settings = settings;
    this.lessonStudio = lessonStudio;
    this.lastContentPanel = 'exams'; // 'exams' | 'lessons' | 'material' | 'announcements'
  }

  async render() {
    this.ui.syncThemeIcons();
    this.applySavedSidebarState();

    const user = this.store.currentUser;
    if (user) {
      const isSuperAdmin = this.store.isSuperAdmin;
      const roleLabel = isSuperAdmin ? 'Superadmin' : 'Profesor / Admin';
      const avatarIcon = isSuperAdmin
        ? '<i data-lucide="crown" class="w-5 h-5"></i>'
        : '<i data-lucide="book-open" class="w-5 h-5"></i>';
      const el = document.getElementById('admin-role-label');
      const nm = document.getElementById('admin-name-label');
      const av = document.getElementById('admin-avatar');
      if (el) el.textContent = roleLabel;
      if (nm) nm.textContent = user.name || user.email;
      if (av) av.innerHTML = avatarIcon;
    }

    try {
      const [students, exams, logs, sections, schedule, vacations] = await Promise.all([
        this.api.request('GET', '/api/users'),
        this.api.request('GET', '/api/exams'),
        this.api.request('GET', '/api/logs'),
        this.api.request('GET', '/api/sections').catch(() => []),
        this.api.request('GET', '/api/module-schedule').catch(() => this.store.moduleSchedule),
        this.api.request('GET', '/api/vacations').catch(() => [])
      ]);
      this.store.cachedStudents = students;
      this.store.cachedExams = exams;
      this.store.cachedSections = sections || [];
      this.store.moduleSchedule = schedule || this.store.moduleSchedule;
      this.store.cachedVacations = vacations || [];

      this.renderStats(students, exams, logs);
      this.populateSectionFilter();
      this.applyStudentFilters();
      this.populateExamsModuleFilter();
      this.applyExamsFilter();
      this.renderRecentActivity(logs, students, exams);
      this.analytics.render();

      this.ui.initCustomSelect('analytics-exam-filter');
      this.ui.initCustomSelect('filter-section');
      this.ui.initCustomSelect('filter-role');
    } catch (e) {
      this.ui.toast('Error cargando datos: ' + e.message, 'error');
    }

    this.messaging.startPolling();
  }

  applySavedSidebarState() {
    const view = document.getElementById('view-admin');
    if (!view) return;
    const collapsed = localStorage.getItem('examapp_admin_sidebar_collapsed') === '1';
    view.classList.toggle('sidebar-collapsed', collapsed);
  }

  toggleSidebar() {
    const view = document.getElementById('view-admin');
    if (!view) return;
    const nowCollapsed = view.classList.toggle('sidebar-collapsed');
    localStorage.setItem('examapp_admin_sidebar_collapsed', nowCollapsed ? '1' : '0');
  }

  openContentHub() {
    this.showPanel(this.lastContentPanel || 'exams');
  }

  showPanel(name) {
    const contentPanels = new Set(['exams', 'lessons', 'material', 'announcements']);
    const isContent = contentPanels.has(name);
    if (isContent) this.lastContentPanel = name;

    document.querySelectorAll('.admin-panel').forEach(p => {
      p.classList.remove('active');
      p.classList.add('hidden');
    });
    const panel = document.getElementById('panel-' + name);
    if (panel) {
      panel.classList.add('active');
      panel.classList.remove('hidden');
    }

    // Mostrar/ocultar sub-barra segmentada móvil del Hub de Contenido
    const subnav = document.getElementById('admin-content-subnav');
    if (subnav) {
      subnav.classList.toggle('hidden', !isContent);
      subnav.querySelectorAll('[data-content-panel]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-content-panel') === name);
      });
    }

    // Sincronizar estado activo en Sidebar Izquierdo (PC/Tableta)
    document.querySelectorAll('#admin-sidebar [data-sb-panel]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-sb-panel') === name);
    });

    // Sincronizar estado activo en Barra Inferior Móvil
    const activeGroup = isContent ? 'content' : name;
    document.querySelectorAll('#admin-bottom-nav [data-admin-group]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-admin-group') === activeGroup);
    });

    // Actualizar breadcrumb en móvil y en PC/tableta
    const panelMeta = {
      overview: { group: 'Principal', label: 'Inicio' },
      students: { group: 'Principal', label: 'Alumnos' },
      exams: { group: 'Contenido', label: 'Exámenes' },
      lessons: { group: 'Contenido', label: 'Lecciones Studio' },
      material: { group: 'Contenido', label: 'Material de Estudio' },
      announcements: { group: 'Contenido', label: 'Anuncios' },
      live: { group: 'Herramientas', label: 'Quiz en Vivo' },
      settings: { group: 'Herramientas', label: 'Ajustes y Secciones' },
      messages: { group: 'Cuenta', label: 'Mensajes' }
    };
    const meta = panelMeta[name] || { group: 'Panel', label: 'Inicio' };

    const crumb = document.getElementById('admin-section-crumb');
    if (crumb) crumb.textContent = meta.label;
    const deskGroup = document.getElementById('admin-desktop-group');
    if (deskGroup) deskGroup.textContent = meta.group;
    const deskCrumb = document.getElementById('admin-desktop-crumb');
    if (deskCrumb) deskCrumb.textContent = meta.label;

    document.querySelectorAll('.sidebar-item').forEach(b => b.classList.remove('active'));
    const navItem = document.getElementById('nav-' + name);
    if (navItem) navItem.classList.add('active');

    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (name === 'material') this.content.renderMaterialPanel();
    if (name === 'announcements') this.content.renderAnnouncementsPanel();
    if (name === 'overview') this.analytics.render();
    if (name === 'live') this.liveQuiz.initPanel();
    if (name === 'settings' && this.settings) this.settings.renderPanel();
    if (name === 'lessons' && this.lessonStudio) this.lessonStudio.renderPanel();
  }

  toggleSidebarGroup() {
    // Mantenido por retrocompatibilidad
  }

  renderStats(students, exams, logs) {
    const studentCount = students.filter(u => u.role === 'student').length;
    const avgPct = logs.length ? Math.round(logs.reduce((a, l) => a + l.pct, 0) / logs.length) : 0;
    const examsCount = exams.length;

    document.getElementById('admin-stats').innerHTML = `
      <div class="glass-card p-6 rounded-3xl border border-white/5 hover:border-white/10 transition-all hover:-translate-y-1">
        <div class="flex justify-between items-start mb-4">
          <div class="p-3 rounded-xl bg-blue-500/20 text-blue-400">
            <i data-lucide="users" class="w-6 h-6"></i>
          </div>
          <span class="flex items-center text-xs font-semibold text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded-lg">
            <i data-lucide="trending-up" class="w-3 h-3 mr-1"></i> +12%
          </span>
        </div>
        <div class="text-gray-400 text-sm font-medium mb-1">Total Alumnos</div>
        <div class="text-4xl font-outfit font-bold">${studentCount}</div>
      </div>

      <div class="glass-card p-6 rounded-3xl border border-white/5 hover:border-white/10 transition-all hover:-translate-y-1">
        <div class="flex justify-between items-start mb-4">
          <div class="p-3 rounded-xl bg-emerald-500/20 text-emerald-400">
            <i data-lucide="check-circle" class="w-6 h-6"></i>
          </div>
        </div>
        <div class="text-gray-400 text-sm font-medium mb-1">Promedio General</div>
        <div class="text-4xl font-outfit font-bold">${avgPct}<span class="text-xl text-gray-500">%</span></div>
      </div>

      <div class="glass-card p-6 rounded-3xl border border-white/5 hover:border-white/10 transition-all hover:-translate-y-1">
        <div class="flex justify-between items-start mb-4">
          <div class="p-3 rounded-xl bg-purple-500/20 text-purple-400">
            <i data-lucide="file-text" class="w-6 h-6"></i>
          </div>
          <div class="px-2 py-1 text-xs font-bold bg-white/10 rounded-lg text-white tracking-widest uppercase">Activos</div>
        </div>
        <div class="text-gray-400 text-sm font-medium mb-1">Exámenes Creados</div>
        <div class="text-4xl font-outfit font-bold">${examsCount}</div>
      </div>`;
    setTimeout(() => this.ui.updateIcons(), 10);
  }

  // ── Filtros de alumnos (solo secciones oficiales creadas) ──
  populateSectionFilter() {
    const sections = (this.store.cachedSections || [])
      .map(s => s.name)
      .sort(LatexService.naturalSort);
    const sel = document.getElementById('filter-section');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML =
      '<option value="">Todas las secciones</option>' +
      sections.map(s => `<option value="${LatexService.escapeAttr(s)}">${LatexService.escapeAttr(s)}</option>`).join('') +
      '<option value="__unassigned__">Sin sección / Antigua</option>';
    if ([...sel.options].some(o => o.value === prev)) {
      sel.value = prev;
    }
    this.ui.syncCustomSelect('filter-section');
    this._renderPendingSectionAlert();
  }

  _renderPendingSectionAlert() {
    const banner = document.getElementById('students-unassigned-alert');
    if (!banner) return;
    const officialNames = new Set((this.store.cachedSections || []).map(s => s.name));
    const pendingCount = this.store.cachedStudents.filter(
      s => s.role === 'student' && (!s.section || !officialNames.has(s.section))
    ).length;

    if (pendingCount > 0) {
      banner.classList.remove('hidden');
      banner.innerHTML = `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="p-2 rounded-xl bg-amber-500/20 text-amber-300 shrink-0"><i data-lucide="user-round-plus" class="w-4 h-4"></i></div>
            <span class="text-xs sm:text-sm text-amber-100"><strong>${pendingCount}</strong> alumno${pendingCount !== 1 ? 's' : ''} pendiente${pendingCount !== 1 ? 's' : ''} de asignar a una sección oficial.</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button class="px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-200 text-xs font-bold transition-all inline-flex items-center gap-1.5" onclick="filterUnassignedStudents()">
              <i data-lucide="filter" class="w-3.5 h-3.5"></i> Ver pendientes
            </button>
            <button class="px-3.5 py-1.5 rounded-xl bg-brand-500/20 hover:bg-brand-500/30 border border-brand-400/30 text-brand-200 text-xs font-bold transition-all inline-flex items-center gap-1.5" onclick="showPanel('settings')">
              <i data-lucide="sliders" class="w-3.5 h-3.5"></i> Ir a Ajustes
            </button>
          </div>
        </div>`;
      this.ui.updateIcons(banner);
    } else {
      banner.classList.add('hidden');
      banner.innerHTML = '';
    }
  }

  filterUnassignedStudents() {
    const sel = document.getElementById('filter-section');
    if (sel) {
      sel.value = '__unassigned__';
      this.ui.syncCustomSelect('filter-section');
    }
    this.applyStudentFilters();
  }

  applyStudentFilters() {
    const search = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
    const section = document.getElementById('filter-section')?.value || '';
    const role = document.getElementById('filter-role')?.value || '';
    const officialNames = new Set((this.store.cachedSections || []).map(s => s.name));

    const filtered = this.store.cachedStudents.filter(s => {
      const matchSearch = !search || s.name.toLowerCase().includes(search) || s.email.toLowerCase().includes(search);
      const matchSection =
        !section ||
        (section === '__unassigned__'
          ? (!s.section || !officialNames.has(s.section))
          : s.section === section);
      const matchRole = !role || s.role === role;
      return matchSearch && matchSection && matchRole;
    });

    this.renderStudentsTable(filtered, this.store.cachedExams);
  }

  renderStudentsTable(students, exams) {
    const tbody = document.getElementById('students-tbody');
    if (!tbody) return;
    const isSuperAdmin = this.store.isSuperAdmin;

    if (!students || students.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:2rem;">No se encontraron alumnos.</td></tr>';
      return;
    }

    students.sort((a, b) => LatexService.naturalSort(a.name || '', b.name || ''));

    tbody.innerHTML = students.map(s => {
      const roleBadge = s.role === 'admin'
        ? '<span class="px-2 py-1 rounded-md text-[10px] font-bold tracking-wider uppercase bg-gradient-to-r from-yellow-500/20 to-yellow-600/20 text-yellow-300 border border-yellow-500/20 shadow-sm flex items-center gap-1"><i data-lucide="graduation-cap" class="w-3 h-3"></i> Profesor</span>'
        : '<span class="px-2 py-1 rounded-md text-[10px] font-bold tracking-wider uppercase bg-gradient-to-r from-emerald-500/20 to-emerald-600/20 text-emerald-300 border border-emerald-500/20 shadow-sm flex items-center gap-1"><i data-lucide="user" class="w-3 h-3"></i> Alumno</span>';

      const moduleMap = {};
      const moduleOrder = [];
      exams.forEach(e => {
        const key = ModuleScheduleService.normalizeGroupKey(e.title);
        if (!moduleMap[key]) { moduleMap[key] = []; moduleOrder.push(key); }
        moduleMap[key].push(e);
      });
      moduleOrder.sort(LatexService.naturalSort);

      const allowedSet = new Set(s.allowedExams || []);
      const sEmail = s.email;

      // Calcular módulos abiertos automáticamente para este alumno según su sección oficial
      const secObj = (this.store.cachedSections || []).find(sec => sec.name === s.section);
      const autoExamMods = secObj
        ? ModuleScheduleService.getUnlockedModuleSets(
            secObj,
            this.store.moduleSchedule,
            s,
            new Date(),
            this.store.cachedVacations || []
          ).examModules
        : new Set();

      const permToggles = moduleOrder.length === 0
        ? '<span class="text-xs text-gray-500 italic">Sin exámenes</span>'
        : moduleOrder.map(title => {
            const group = moduleMap[title];
            const allIds = group.map(e => e.id);
            const allOn = allIds.every(id => allowedSet.has(id));
            const someOn = !allOn && allIds.some(id => allowedSet.has(id));
            const modNum = ModuleScheduleService.extractModuleNumber(title);
            const isAutoOpen = modNum !== null && autoExamMods.has(modNum);

            const moduleBtnLabel = allOn
              ? '<i data-lucide="lock" class="w-3 h-3 inline"></i> Quitar'
              : '<i data-lucide="check" class="w-3 h-3 inline"></i> Todo';
            const moduleBtnClass = allOn
              ? 'px-2 py-1 rounded-lg text-[10px] font-bold transition-all bg-yellow-500/20 hover:bg-yellow-500 text-yellow-500 hover:text-black flex items-center gap-1'
              : 'px-2 py-1 rounded-lg text-[10px] font-bold transition-all bg-brand-500/20 hover:bg-brand-500 text-brand-400 hover:text-white flex items-center gap-1';
            const autoBadge = isAutoOpen
              ? '<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 inline-flex items-center gap-0.5 shrink-0" title="Abierto automáticamente por el avance semanal de su sección"><i data-lucide="sparkles" class="w-2.5 h-2.5"></i> Auto</span>'
              : '';
            const partialBadge = someOn
              ? '<span class="text-[0.65rem] text-yellow-400 ml-1 bg-yellow-400/10 px-1 rounded">parcial</span>'
              : '';
            return `<div class="flex items-center justify-between py-1.5 border-b border-white/5 last:border-0 gap-2">
              <span class="text-xs font-medium text-gray-300 truncate max-w-[130px] flex items-center gap-1" title="${title}">${title}${partialBadge}${autoBadge}</span>
              <button class="${moduleBtnClass}" onclick="toggleModulePerm('${sEmail}', ${JSON.stringify(allIds).replace(/"/g, '&quot;')}, ${!allOn})">${moduleBtnLabel}</button>
            </div>`;
          }).join('');

      const roleBtn = isSuperAdmin
        ? (s.role === 'admin'
            ? `<button class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-yellow-500/20 hover:bg-yellow-500 text-yellow-500 hover:text-black flex items-center gap-1.5 shadow-sm" onclick="changeRole('${s.email}','student')"><i data-lucide="arrow-down" class="w-3.5 h-3.5"></i> Quitar admin</button>`
            : `<button class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-brand-500/20 hover:bg-brand-500 text-brand-400 hover:text-white flex items-center gap-1.5 shadow-sm" onclick="changeRole('${s.email}','admin')"><i data-lucide="arrow-up" class="w-3.5 h-3.5"></i> Hacer admin</button>`)
        : '';

      const officialSections = (this.store.cachedSections || [])
        .map(sec => sec.name)
        .sort(LatexService.naturalSort);
      const isOfficial = s.section && officialSections.includes(s.section);
      const isLegacy = s.section && !isOfficial;

      const startModTag = isOfficial && s.start_module
        ? `<span class="text-[10px] text-emerald-300/90 font-medium">Inició en Módulo ${s.start_module}</span>`
        : '';

      const sectionCell = officialSections.length > 0
        ? `<div class="flex flex-col gap-1">
            <select class="bg-black/40 border ${isOfficial ? 'border-blue-500/30 text-blue-200' : 'border-amber-500/30 text-amber-200'} rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:border-brand-400 cursor-pointer max-w-[175px]" onchange="quickChangeSection('${LatexService.escapeAttr(s.email)}', this.value)">
              <option value="" ${!isOfficial ? 'selected' : ''}>— Sin sección —</option>
              ${officialSections.map(secName => `<option value="${LatexService.escapeAttr(secName)}" ${s.section === secName ? 'selected' : ''}>${LatexService.escapeAttr(secName)}</option>`).join('')}
            </select>
            ${isLegacy ? `<span class="text-[10px] text-amber-400/90 font-medium truncate max-w-[175px]" title="Sección antigua: ${LatexService.escapeAttr(s.section)}">Antigua: ${LatexService.escapeAttr(s.section)}</span>` : startModTag}
          </div>`
        : `<span class="px-2 py-1 rounded-md border border-blue-500/20 text-[10px] font-mono font-bold bg-blue-500/10 text-blue-300 whitespace-nowrap uppercase tracking-wider">${s.section || '—'}</span>`;

      return `<tr class="border-b border-white/5 hover:bg-white/5 transition-colors group">
        <td class="p-4">
          <div class="font-bold text-white text-sm mb-0.5">${s.name}</div>
          <div class="text-[0.7rem] text-gray-400 truncate max-w-[160px]" title="${s.email}">${s.email}</div>
        </td>
        <td class="p-4">${roleBadge}</td>
        <td class="p-4">${sectionCell}</td>
        <td class="p-4"><div class="max-h-[120px] overflow-y-auto custom-scrollbar pr-2 min-w-[200px]">${permToggles}</div></td>
        <td class="p-4 whitespace-nowrap">
          <div class="flex items-center justify-end gap-2">
            <button class="px-2 py-1.5 rounded-xl text-xs font-bold transition-all text-gray-400 hover:bg-white/10 hover:text-white flex items-center shadow-sm" onclick="openEditStudent('${s.email}')"><i data-lucide="edit-2" class="w-4 h-4"></i></button>
            ${roleBtn}
            ${s.role !== 'admin' ? `<button class="px-2 py-1.5 rounded-xl text-xs font-bold transition-all bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white flex items-center shadow-sm" onclick="deleteStudent('${s.email}')"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
          </div>
        </td>
      </tr>`;
    }).join('');
    setTimeout(() => this.ui.updateIcons(tbody), 10);
  }

  populateExamsModuleFilter() {
    const sel = document.getElementById('filter-exams-module');
    if (!sel) return;
    const prev = sel.value;
    const modules = [...new Set((this.store.cachedExams || []).map(e => ModuleScheduleService.normalizeGroupKey(e.title)))]
      .sort(LatexService.naturalSort);
    sel.innerHTML = '<option value="">Todos los módulos</option>' +
      modules.map(m => `<option value="${LatexService.escapeAttr(m)}">${LatexService.escapeAttr(m)}</option>`).join('');
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  }

  applyExamsFilter() {
    const search = (document.getElementById('filter-exams-search')?.value || '').trim().toLowerCase();
    const modFilter = document.getElementById('filter-exams-module')?.value || '';
    const filtered = (this.store.cachedExams || []).filter(e => {
      const matchSearch = !search ||
        (e.title || '').toLowerCase().includes(search) ||
        (e.description || '').toLowerCase().includes(search);
      const matchMod = !modFilter || ModuleScheduleService.normalizeGroupKey(e.title) === modFilter;
      return matchSearch && matchMod;
    });
    this.renderExamsTable(filtered);
  }

  renderExamsTable(exams) {
    const tbody = document.getElementById('exams-tbody');
    if (!tbody) return;

    if (!exams || exams.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:2rem;">No hay exámenes. Crea uno con el botón de arriba.</td></tr>';
      return;
    }

    exams.sort((a, b) => LatexService.naturalSort(a.title || '', b.title || ''));

    tbody.innerHTML = exams.map(e => `
      <tr class="border-b border-white/5 hover:bg-white/5 transition-colors group">
        <td class="p-4"><strong class="flex items-center gap-2 text-white text-sm whitespace-nowrap"><span class="w-8 h-8 rounded-lg bg-brand-500/10 flex items-center justify-center text-brand-400 border border-brand-500/10"><i data-lucide="${e.icon && e.icon.length < 4 ? 'file-text' : (e.icon || 'file-text')}" class="w-4 h-4"></i></span> ${e.title}</strong></td>
        <td class="p-4 text-[0.85rem] text-gray-400 max-w-[200px] truncate" title="${e.description || ''}">${e.description || '—'}</td>
        <td class="p-4 text-center"><span class="text-emerald-300 bg-emerald-500/10 px-2.5 py-1 rounded-lg text-xs font-bold ring-1 ring-emerald-500/20">${e.questions.length}</span></td>
        <td class="p-4 pr-6">
          <div class="flex justify-end gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
            <button class="px-3 py-2 rounded-xl text-[11px] font-bold transition-all relative overflow-hidden group/btn bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center gap-1.5 shadow-sm" onclick="openEditExamModal('${e.id}')">
              <i data-lucide="edit-2" class="w-3.5 h-3.5"></i> Editar
            </button>
            <button class="px-3 py-2 rounded-xl text-[11px] font-bold transition-all bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white flex items-center shadow-sm relative overflow-hidden group/btn2" onclick="deleteExam('${e.id}')">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </td>
      </tr>`).join('');
    setTimeout(() => this.ui.updateIcons(tbody), 10);
  }

  renderRecentActivity(logs, students, exams) {
    const recent = logs.slice(0, 8);
    const el = document.getElementById('recent-activity');
    if (!el) return;

    if (!recent.length) {
      el.innerHTML = '<p style="text-align:center;padding:1rem;color:var(--text-muted);">Sin actividad reciente.</p>';
      return;
    }

    el.innerHTML = recent.map(l => {
      const user = students.find(u => u.email === l.student_email);
      const exam = exams.find(e => e.id === l.exam_id);
      const date = new Date(l.date).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      const isExcellent = l.pct >= 90;
      const colorClass = l.pct >= 70
        ? 'text-emerald-400 bg-emerald-500/10 ring-emerald-500/20'
        : l.pct >= 40
          ? 'text-yellow-400 bg-yellow-500/10 ring-yellow-500/20'
          : 'text-red-400 bg-red-500/10 ring-red-500/20';
      return `<div class="flex items-center justify-between p-3 border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors rounded-xl group/log mb-1">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-full bg-gradient-to-br from-brand-600/30 to-brand-400/20 text-brand-300 flex items-center justify-center text-xs font-bold shrink-0 border border-brand-500/20 shadow-inner overflow-hidden">
            ${user?.name ? LatexService.initials(user.name) : '<i data-lucide="user" class="w-5 h-5 opacity-50"></i>'}
          </div>
          <div class="flex flex-col">
            <span class="text-[0.85rem] text-gray-200"><strong>${user ? user.name : l.student_email}</strong> <span class="opacity-70 text-gray-400">tomó</span> <em class="not-italic text-brand-300 font-medium">${exam ? exam.title : 'Examen ' + l.exam_id}</em></span>
            <span class="text-[0.7rem] text-gray-500 mt-0.5 flex items-center gap-1"><i data-lucide="clock" class="w-3 h-3"></i> ${date}</span>
          </div>
        </div>
        <div class="flex items-center gap-2">
          ${isExcellent ? '<i data-lucide="star" class="w-4 h-4 text-emerald-400 mr-1 animate-pulse" title="¡Excelente!"></i>' : ''}
          <div class="px-3 py-1.5 rounded-xl font-black text-[13px] shadow-sm tracking-wide lowercase ring-1 ${colorClass}">
            ${l.pct}%
          </div>
        </div>
      </div>`;
    }).join('');
    setTimeout(() => this.ui.updateIcons(el), 10);
  }

  // ── Permisos, roles y CRUD de alumnos / exámenes ──
  async quickTogglePerm(email, examId, value) {
    const student = this.store.cachedStudents.find(u => u.email === email);
    if (!student) return;

    let perms = [...(student.allowedExams || [])];
    if (value && !perms.includes(examId)) perms.push(examId);
    if (!value) perms = perms.filter(id => id !== examId);

    try {
      await this.api.request('PUT', `/api/users/${encodeURIComponent(email)}/permissions`, { allowedExams: perms });
      student.allowedExams = perms;
      this.ui.toast(value ? 'Permiso otorgado' : 'Permiso revocado', value ? 'success' : 'info');
    } catch (e) {
      this.ui.toast(e.message, 'error');
      this.render();
    }
  }

  async toggleModulePerm(email, examIds, grant) {
    const student = this.store.cachedStudents.find(u => u.email === email);
    if (!student) return;

    let perms = [...(student.allowedExams || [])];
    if (grant) {
      examIds.forEach(id => { if (!perms.includes(id)) perms.push(id); });
    } else {
      perms = perms.filter(id => !examIds.includes(id));
    }

    try {
      await this.api.request('PUT', `/api/users/${encodeURIComponent(email)}/permissions`, { allowedExams: perms });
      student.allowedExams = perms;
      student.allowed_exams = perms;
      this.applyStudentFilters();
      this.ui.toast(grant ? 'Módulo completo desbloqueado' : 'Módulo completo bloqueado', grant ? 'success' : 'info');
    } catch (e) {
      this.ui.toast(e.message, 'error');
      this.render();
    }
  }

  async changeRole(email, role) {
    const label = role === 'admin' ? 'profesor (admin)' : 'alumno';
    if (!confirm(`¿Cambiar el rol de este usuario a ${label}?`)) return;
    try {
      await this.api.request('PUT', `/api/users/${encodeURIComponent(email)}/role`, { role });
      this.ui.toast(`Rol cambiado a ${label}.`, 'success');
      this.render();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  async deleteStudent(email) {
    if (!confirm('¿Eliminar este alumno? Esta acción no se puede deshacer.')) return;
    try {
      await this.api.request('DELETE', `/api/users/${encodeURIComponent(email)}`);
      this.ui.toast('Alumno eliminado.', 'info');
      this.render();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  async deleteExam(examId) {
    if (!confirm('¿Eliminar este examen y todos sus registros?')) return;
    try {
      await this.api.request('DELETE', `/api/exams/${examId}`);
      this.ui.toast('Examen eliminado.', 'info');
      this.render();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  _getSectionCurrentModule(sectionName) {
    if (!sectionName) return null;
    const sec = (this.store.cachedSections || []).find(s => s.name === sectionName);
    if (!sec) return null;
    return ModuleScheduleService.computeEffectiveProgress(
      sec,
      this.store.moduleSchedule,
      new Date(),
      this.store.cachedVacations || []
    ).module;
  }

  async quickChangeSection(email, section) {
    const student = this.store.cachedStudents.find(u => u.email === email);
    const start_module = section ? this._getSectionCurrentModule(section) : null;
    const section_joined_at = section ? ModuleScheduleService.todayISO() : null;
    try {
      await this.api.request('PUT', `/api/users/${encodeURIComponent(email)}/section`, {
        section,
        start_module,
        section_joined_at
      });
      if (student) {
        student.section = section;
        student.start_module = start_module;
        student.section_joined_at = section_joined_at;
      }
      this.ui.toast(
        section
          ? `Alumno asignado a "${section}" (inicia desde Módulo ${start_module || 1}).`
          : 'Sección removida.',
        'success'
      );
      this.applyStudentFilters();
    } catch (e) {
      this.ui.toast('Error cambiando sección: ' + e.message, 'error');
      this.render();
    }
  }

  // ── Modal: Editar alumno ──
  async openEditStudent(email) {
    const user = this.store.cachedStudents.find(u => u.email === email);
    if (!user) return;

    document.getElementById('edit-student-email').value = email;
    document.getElementById('edit-student-name').value = user.name;

    const secSelect = document.getElementById('edit-student-section');
    const startModSelect = document.getElementById('edit-student-start-module');
    const legacyHint = document.getElementById('edit-student-legacy-hint');
    const officialSections = (this.store.cachedSections || [])
      .map(s => s.name)
      .sort(LatexService.naturalSort);
    const isOfficial = user.section && officialSections.includes(user.section);

    if (secSelect && secSelect.tagName === 'SELECT') {
      secSelect.innerHTML =
        '<option value="">— Sin sección asignada —</option>' +
        officialSections.map(name =>
          `<option value="${LatexService.escapeAttr(name)}" ${user.section === name ? 'selected' : ''}>${LatexService.escapeAttr(name)}</option>`
        ).join('');
      if (!isOfficial) secSelect.value = '';
    } else if (secSelect) {
      secSelect.value = user.section || '';
    }

    if (startModSelect) {
      const schedule = ModuleScheduleService.sortByCycleOrder(this.store.moduleSchedule || []);
      startModSelect.innerHTML =
        '<option value="">Automático (módulo actual de la sección)</option>' +
        schedule.map(m =>
          `<option value="${m.module_number}" ${Number(user.start_module) === m.module_number ? 'selected' : ''}>Desde Módulo ${m.module_number}</option>`
        ).join('');
    }

    if (legacyHint) {
      if (user.section && !isOfficial) {
        legacyHint.textContent = `Sección anterior: "${user.section}". Selecciona una sección oficial de la lista.`;
        legacyHint.classList.remove('hidden');
      } else if (officialSections.length === 0) {
        legacyHint.textContent = 'Aún no hay secciones oficiales creadas. Crea una en Gestión → Ajustes.';
        legacyHint.classList.remove('hidden');
      } else {
        legacyHint.classList.add('hidden');
      }
    }

    const list = document.getElementById('edit-perms-list');
    const exams = this.store.cachedExams;
    const titleCount = {};
    exams.forEach(e => { titleCount[e.title] = (titleCount[e.title] || 0) + 1; });

    list.innerHTML = exams.map(e => {
      const on = (user.allowedExams || []).includes(e.id);
      const unit = titleCount[e.title] > 1 ? LatexService.extractUnit(e.description) : null;
      const label = unit ? `${e.title} <span class="perm-unit-tag">${unit}</span>` : e.title;
      const iHtml = e.icon === '📋' ? '<i data-lucide="file-text" class="icon-sm"></i>' : e.icon;
      return `<div class="perm-exam-row">
        <label class="toggle-switch">
          <input type="checkbox" id="mperm-${e.id}" ${on ? 'checked' : ''}/>
          <span class="toggle-slider"></span>
        </label>
        <span>${iHtml || '<i data-lucide="file-text" class="icon-sm"></i>'} ${label}</span>
      </div>`;
    }).join('') || '<span style="color:var(--text-muted);font-size:0.85rem;">No hay exámenes creados.</span>';

    this.ui.updateIcons(list);
    this.ui.openModal('modal-student');
  }

  async saveStudentEdit() {
    const email = document.getElementById('edit-student-email').value;
    const section = document.getElementById('edit-student-section').value.trim();
    const rawStartMod = document.getElementById('edit-student-start-module')?.value || '';
    const perms = this.store.cachedExams
      .filter(e => document.getElementById('mperm-' + e.id)?.checked)
      .map(e => e.id);

    try {
      const student = this.store.cachedStudents.find(u => u.email === email);
      const sectionChanged = student && student.section !== section;
      let start_module = rawStartMod ? parseInt(rawStartMod, 10) : null;
      if (section && !start_module) {
        start_module = this._getSectionCurrentModule(section);
      }
      if (!section) start_module = null;

      const section_joined_at = section
        ? ((sectionChanged || !student?.section_joined_at) ? ModuleScheduleService.todayISO() : student.section_joined_at)
        : null;

      await Promise.all([
        this.api.request('PUT', `/api/users/${encodeURIComponent(email)}/section`, {
          section,
          start_module,
          section_joined_at
        }),
        this.api.request('PUT', `/api/users/${encodeURIComponent(email)}/permissions`, { allowedExams: perms })
      ]);
      if (student) {
        student.section = section;
        student.start_module = start_module;
        student.section_joined_at = section_joined_at;
        student.allowedExams = perms;
        student.allowed_exams = perms;
      }
      this.ui.closeModal('modal-student');
      this.ui.toast('Cambios guardados.', 'success');
      this.render();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  // ── Exportar CSV ──
  async exportCSV() {
    try {
      const [logs, students, exams] = await Promise.all([
        this.api.request('GET', '/api/logs'),
        this.api.request('GET', '/api/users'),
        this.api.request('GET', '/api/exams')
      ]);

      const studentMap = {};
      students.forEach(s => { studentMap[s.email] = s; });
      const examMap = {};
      exams.forEach(e => { examMap[e.id] = e; });

      const header = ['Nombre', 'Email', 'Sección', 'Examen', 'Preguntas', 'Correctas', 'Porcentaje', 'Estado', 'Fecha'];
      const rows = logs.map(l => {
        const s = studentMap[l.student_email] || {};
        const e = examMap[l.exam_id] || {};
        const pass = l.pct >= 70 ? 'Aprobado' : 'Reprobado';
        const date = new Date(l.date).toLocaleString('es-MX');
        return [s.name || '', l.student_email, s.section || '', e.title || '', e.questions?.length || '', l.score, l.pct + '%', pass, date];
      });

      const csv = [header, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `calificaciones_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      this.ui.toast('CSV descargado correctamente.', 'success');
    } catch (e) {
      this.ui.toast('Error al exportar: ' + e.message, 'error');
    }
  }
}
