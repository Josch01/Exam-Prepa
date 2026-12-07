// ============================================================
//  SettingsManager — Gestión de Secciones Oficiales, Avance Semanal y Calendario de Módulos
// ============================================================

import { LatexService } from '../core/LatexService.js';
import { ModuleScheduleService } from '../core/ModuleScheduleService.js';

export class SettingsManager {
  constructor({ store, api, ui, onSectionsChanged }) {
    this.store = store;
    this.api = api;
    this.ui = ui;
    this.onSectionsChanged = onSectionsChanged;

    this.activeTab = 'sections'; // 'sections' | 'schedule'
    this.teacherFilter = 'all';  // 'all' | 'mine' | <email>
    this.exportTargetSectionId = null;
    this.selectedStudentEmails = new Set();
  }

  async renderPanel() {
    try {
      const [sections, schedule, teachers, students, vacations] = await Promise.all([
        this.api.request('GET', '/api/sections'),
        this.api.request('GET', '/api/module-schedule'),
        this.api.request('GET', '/api/teachers'),
        this.api.request('GET', '/api/users'),
        this.api.request('GET', '/api/vacations').catch(() => [])
      ]);
      this.store.cachedSections = sections;
      this.store.moduleSchedule = schedule;
      this.store.cachedTeachers = teachers;
      this.store.cachedStudents = students;
      this.store.cachedVacations = vacations || [];

      this.switchTab(this.activeTab);
    } catch (e) {
      this.ui.toast('Error cargando ajustes: ' + e.message, 'error');
    }
  }

  switchTab(tab) {
    this.activeTab = tab;
    const tabs = ['sections', 'vacations', 'schedule'];
    tabs.forEach(t => {
      const btn = document.getElementById(`settings-tab-${t}`);
      const view = document.getElementById(`settings-view-${t}`);
      const isActive = t === tab;
      if (btn) {
        btn.classList.toggle('bg-brand-500', isActive);
        btn.classList.toggle('text-white', isActive);
        btn.classList.toggle('bg-white/5', !isActive);
        btn.classList.toggle('text-gray-400', !isActive);
      }
      if (view) view.classList.toggle('hidden', !isActive);
    });

    const teacherFilterWrap = document.getElementById('settings-teacher-filter-wrap');
    if (teacherFilterWrap) teacherFilterWrap.classList.toggle('hidden', tab !== 'sections');

    if (tab === 'sections') this.renderSectionsView();
    else if (tab === 'vacations') this.renderVacationsView();
    else this.renderScheduleView();
  }

  setTeacherFilter(value) {
    this.teacherFilter = value;
    this.renderSectionsView();
  }

  _getWeeksForModule(modNum) {
    const map = ModuleScheduleService.buildWeeksMap(this.store.moduleSchedule);
    return map[Number(modNum)] || 3;
  }

  _getTeacherName(email) {
    if (!email) return 'Sin profesor asignado';
    const t = this.store.cachedTeachers.find(x => x.email === email);
    return t ? t.name : email;
  }

  renderSectionsView() {
    const container = document.getElementById('settings-sections-list');
    const legacyBanner = document.getElementById('settings-legacy-banner');
    const teacherFilterSelect = document.getElementById('settings-teacher-filter');
    if (!container) return;

    // Poblar filtro de profesor
    if (teacherFilterSelect) {
      const myEmail = this.store.currentUser?.email || '';
      const opts = [
        `<option value="all" ${this.teacherFilter === 'all' ? 'selected' : ''}>Todos los profesores</option>`,
        `<option value="mine" ${this.teacherFilter === 'mine' ? 'selected' : ''}>Mis secciones (${this._getTeacherName(myEmail)})</option>`,
        ...this.store.cachedTeachers.map(t =>
          `<option value="${LatexService.escapeAttr(t.email)}" ${this.teacherFilter === t.email ? 'selected' : ''}>${LatexService.escapeAttr(t.name)}</option>`
        )
      ];
      teacherFilterSelect.innerHTML = opts.join('');
    }

    const officialNames = new Set(this.store.cachedSections.map(s => s.name));
    const studentsOnly = this.store.cachedStudents.filter(u => u.role === 'student');

    // Detectar secciones antiguas / sin asignar
    if (legacyBanner) {
      const legacyCounts = {};
      let unassignedCount = 0;
      studentsOnly.forEach(s => {
        if (!s.section) {
          unassignedCount++;
        } else if (!officialNames.has(s.section)) {
          legacyCounts[s.section] = (legacyCounts[s.section] || 0) + 1;
        }
      });
      const legacyEntries = Object.entries(legacyCounts).sort((a, b) => LatexService.naturalSort(a[0], b[0]));

      if (legacyEntries.length > 0 || unassignedCount > 0) {
        const chips = legacyEntries.map(([name, cnt]) =>
          `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs font-medium">${LatexService.escapeAttr(name)} <strong class="text-amber-400">(${cnt})</strong></span>`
        ).join('');
        const unassignedChip = unassignedCount > 0
          ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-gray-300 text-xs font-medium">Sin sección <strong>(${unassignedCount})</strong></span>`
          : '';
        legacyBanner.classList.remove('hidden');
        legacyBanner.innerHTML = `
          <div class="flex items-start gap-3">
            <div class="p-2 rounded-xl bg-amber-500/20 text-amber-400 shrink-0 mt-0.5"><i data-lucide="archive-restore" class="w-5 h-5"></i></div>
            <div class="flex-1">
              <div class="font-bold text-amber-200 text-sm mb-1">Alumnos en secciones antiguas o sin asignar</div>
              <p class="text-xs text-gray-300 mb-3">Crea una sección oficial y usa <strong>"Exportar alumnos"</strong> dentro de esa sección para migrar a los alumnos con unos clics sin perder historial.</p>
              <div class="flex flex-wrap gap-2">${chips}${unassignedChip}</div>
            </div>
          </div>`;
      } else {
        legacyBanner.classList.add('hidden');
        legacyBanner.innerHTML = '';
      }
    }

    // Filtrar secciones oficiales
    const myEmail = this.store.currentUser?.email || '';
    const filtered = this.store.cachedSections.filter(sec => {
      if (this.teacherFilter === 'all') return true;
      if (this.teacherFilter === 'mine') return sec.teacher_email === myEmail;
      return sec.teacher_email === this.teacherFilter;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="glass-card rounded-3xl p-10 border border-white/10 text-center col-span-full">
          <i data-lucide="layers" class="w-12 h-12 mx-auto text-brand-400/50 mb-3"></i>
          <h3 class="text-lg font-outfit font-bold text-white mb-1">No hay secciones creadas todavía</h3>
          <p class="text-sm text-gray-400 max-w-md mx-auto mb-5">Crea tu primera sección oficial para controlar en qué módulo y semana va cada grupo y abrir sus exámenes automáticamente.</p>
          <button class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-brand-400 text-white font-bold text-sm shadow-lg inline-flex items-center gap-2" onclick="openCreateSectionModal()">
            <i data-lucide="plus" class="w-4 h-4"></i> Crear primera sección
          </button>
        </div>`;
      this.ui.updateIcons(container);
      return;
    }

    const schedule = ModuleScheduleService.sortByCycleOrder(this.store.moduleSchedule);
    const vacations = this.store.cachedVacations || [];
    const moduleOptions = schedule.map(m =>
      `<option value="${m.module_number}">Módulo ${m.module_number} (${m.weeks} sem.)</option>`
    ).join('');

    container.innerHTML = filtered.map(sec => {
      const progress = ModuleScheduleService.computeEffectiveProgress(sec, schedule, new Date(), vacations);
      const memberCount = studentsOnly.filter(s => s.section === sec.name).length;
      const teacherName = this._getTeacherName(sec.teacher_email);
      const secIdSafe = LatexService.escapeAttr(sec.id);

      const weekOptions = Array.from({ length: progress.moduleWeeks }, (_, idx) => {
        const w = idx + 1;
        return `<option value="${w}" ${progress.week === w ? 'selected' : ''}>Semana ${w} de ${progress.moduleWeeks}</option>`;
      }).join('');

      const autoAdvancedTag = progress.weeksElapsed > 0
        ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/20 inline-flex items-center gap-1" title="Calculado automáticamente desde ${sec.week_started_at}"><i data-lucide="clock" class="w-3 h-3"></i> +${progress.weeksElapsed} sem. auto</span>`
        : '';

      const vacationTag = progress.isOnVacation
        ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-400/30 inline-flex items-center gap-1"><i data-lucide="calendar-off" class="w-3 h-3"></i> En vacaciones hasta ${ModuleScheduleService.formatDateMX(progress.activeVacation.end_date)}</span>`
        : '';

      const nextMod = ModuleScheduleService.nextModule(progress.module, schedule);
      const weekHint = progress.isOnVacation
        ? `Avance pausado por vacaciones (${LatexService.escapeAttr(progress.activeVacation.title)})`
        : (progress.remainingWeeksInModule === 0
            ? `Última semana: al terminar abre Examen M${progress.module} y pasa a M${nextMod}`
            : `Faltan ${progress.remainingWeeksInModule} sem. para abrir Examen M${progress.module}`);

      return `
        <div class="glass-card rounded-3xl p-6 border border-white/10 hover:border-brand-400/30 transition-all flex flex-col gap-4" id="sec-card-${secIdSafe}">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <h3 class="text-xl font-outfit font-bold text-white truncate">${LatexService.escapeAttr(sec.name)}</h3>
                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-300 border border-blue-500/20 inline-flex items-center gap-1">
                  <i data-lucide="users" class="w-3 h-3"></i> ${memberCount} alumno${memberCount !== 1 ? 's' : ''}
                </span>
                ${autoAdvancedTag}
                ${vacationTag}
              </div>
              <p class="text-xs text-gray-400 mt-1 flex items-center gap-1.5">
                <i data-lucide="graduation-cap" class="w-3.5 h-3.5 text-brand-400"></i> ${LatexService.escapeAttr(teacherName)}
              </p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button class="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors" title="Editar datos de sección" onclick="openEditSectionModal('${secIdSafe}')">
                <i data-lucide="edit-2" class="w-4 h-4"></i>
              </button>
              <button class="p-2 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white transition-colors" title="Eliminar sección" onclick="deleteSection('${secIdSafe}')">
                <i data-lucide="trash-2" class="w-4 h-4"></i>
              </button>
            </div>
          </div>

          <!-- Progreso visual efectivo -->
          <div class="p-3.5 rounded-2xl bg-black/25 border border-white/5">
            <div class="flex items-center justify-between gap-2 text-xs mb-2 flex-wrap">
              <span class="font-bold text-brand-300">Módulo ${progress.module} · Semana ${progress.week} de ${progress.moduleWeeks}</span>
              <span class="text-[11px] text-gray-400">${weekHint}</span>
            </div>
            <div class="w-full bg-white/10 rounded-full h-2 overflow-hidden">
              <div class="bg-gradient-to-r from-brand-500 to-accent-pink h-2 rounded-full transition-all" style="width:${progress.pct}%"></div>
            </div>
          </div>

          <!-- Controles de Módulo y Semana -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-1">Módulo en curso</label>
              <select id="sec-mod-${secIdSafe}" class="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-400" onchange="onSectionModuleChange('${secIdSafe}')">
                ${moduleOptions.replace(`value="${progress.module}"`, `value="${progress.module}" selected`)}
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-1">Semana en curso</label>
              <select id="sec-week-${secIdSafe}" class="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-400">
                ${weekOptions}
              </select>
            </div>
          </div>

          <!-- Reglas automáticas -->
          <div class="flex flex-col gap-2">
            <div class="text-[11px] text-gray-400 bg-white/5 border border-white/5 rounded-xl px-3 py-2 leading-relaxed">
              <i data-lucide="repeat" class="w-3.5 h-3.5 inline text-brand-400 mr-1"></i>
              <strong>Ciclo oficial (…→22→5→12→1):</strong> Material y lecciones abiertos en el módulo actual; exámenes abren al concluir sus semanas (acumulativo desde el módulo en que entró cada alumno).
            </div>
            <div class="flex flex-wrap items-center gap-4 pt-1">
              <label class="flex items-center gap-2 cursor-pointer text-xs text-gray-300">
                <input type="checkbox" id="sec-autounlock-${secIdSafe}" class="w-4 h-4 rounded accent-brand-400" ${sec.auto_unlock_enabled !== false ? 'checked' : ''} />
                <span>Auto-abrir módulos</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer text-xs text-gray-300">
                <input type="checkbox" id="sec-autoadvance-${secIdSafe}" class="w-4 h-4 rounded accent-brand-400" ${sec.auto_advance !== false ? 'checked' : ''} />
                <span>Avance semanal automático</span>
              </label>
            </div>
          </div>

          <!-- Botones de acción -->
          <div class="flex flex-wrap gap-2 pt-3 border-t border-white/10 mt-auto">
            <button class="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-brand-400 hover:from-brand-500 hover:to-brand-400 text-white font-bold text-xs shadow-lg shadow-brand-400/20 transition-all flex items-center justify-center gap-1.5" onclick="saveSectionProgress('${secIdSafe}')">
              <i data-lucide="save" class="w-3.5 h-3.5"></i> Guardar avance
            </button>
            <button class="px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-bold text-xs transition-all flex items-center justify-center gap-1.5" onclick="openExportStudentsModal('${secIdSafe}')">
              <i data-lucide="user-plus" class="w-3.5 h-3.5"></i> Exportar alumnos
            </button>
          </div>
        </div>`;
    }).join('');

    this.ui.updateIcons(container);
    if (legacyBanner) this.ui.updateIcons(legacyBanner);
  }

  onSectionModuleChange(sectionId) {
    const modEl = document.getElementById(`sec-mod-${sectionId}`);
    const weekEl = document.getElementById(`sec-week-${sectionId}`);
    if (!modEl || !weekEl) return;
    const modNum = parseInt(modEl.value, 10) || 1;
    const maxWeeks = this._getWeeksForModule(modNum);
    const prevWeek = parseInt(weekEl.value, 10) || 1;
    const nextWeek = Math.min(prevWeek, maxWeeks);
    weekEl.innerHTML = Array.from({ length: maxWeeks }, (_, idx) => {
      const w = idx + 1;
      return `<option value="${w}" ${w === nextWeek ? 'selected' : ''}>Semana ${w} de ${maxWeeks}</option>`;
    }).join('');
  }

  async saveSectionProgress(sectionId) {
    const current_module = parseInt(document.getElementById(`sec-mod-${sectionId}`)?.value, 10) || 1;
    const current_week = parseInt(document.getElementById(`sec-week-${sectionId}`)?.value, 10) || 1;
    const auto_unlock_enabled = !!document.getElementById(`sec-autounlock-${sectionId}`)?.checked;
    const auto_advance = !!document.getElementById(`sec-autoadvance-${sectionId}`)?.checked;

    try {
      await this.api.request('PUT', `/api/sections/${encodeURIComponent(sectionId)}`, {
        current_module,
        current_week,
        week_started_at: ModuleScheduleService.todayISO(),
        unlock_mode: 'up_to_current',
        auto_unlock_enabled,
        auto_advance
      });
      this.ui.toast(`Avance guardado: Módulo ${current_module}, Semana ${current_week}.`, 'success');
      await this.renderPanel();
      if (typeof this.onSectionsChanged === 'function') this.onSectionsChanged();
    } catch (e) {
      this.ui.toast('Error al guardar avance: ' + e.message, 'error');
    }
  }

  // ==================== MODAL: CREAR / EDITAR SECCIÓN ====================

  _populateModalSectionSelects(selectedMod = 1, selectedWeek = 1, selectedTeacher = '') {
    const teacherSel = document.getElementById('sec-modal-teacher');
    if (teacherSel) {
      teacherSel.innerHTML = '<option value="">— Sin profesor asignado —</option>' +
        this.store.cachedTeachers.map(t =>
          `<option value="${LatexService.escapeAttr(t.email)}" ${t.email === selectedTeacher ? 'selected' : ''}>${LatexService.escapeAttr(t.name)} (${t.role === 'superadmin' ? 'Admin' : 'Profesor'})</option>`
        ).join('');
    }

    const modSel = document.getElementById('sec-modal-module');
    if (modSel) {
      const orderedSchedule = ModuleScheduleService.sortByCycleOrder(this.store.moduleSchedule);
      modSel.innerHTML = orderedSchedule.map(m =>
        `<option value="${m.module_number}" ${m.module_number === selectedMod ? 'selected' : ''}>Módulo ${m.module_number} (${m.weeks} semanas)</option>`
      ).join('');
    }

    this.onModalSectionModuleChange(selectedWeek);
  }

  onModalSectionModuleChange(forceWeek = null) {
    const modSel = document.getElementById('sec-modal-module');
    const weekSel = document.getElementById('sec-modal-week');
    if (!modSel || !weekSel) return;
    const modNum = parseInt(modSel.value, 10) || 1;
    const maxWeeks = this._getWeeksForModule(modNum);
    const chosen = forceWeek ? Math.min(forceWeek, maxWeeks) : 1;
    weekSel.innerHTML = Array.from({ length: maxWeeks }, (_, idx) => {
      const w = idx + 1;
      return `<option value="${w}" ${w === chosen ? 'selected' : ''}>Semana ${w} de ${maxWeeks}</option>`;
    }).join('');
  }

  openCreateSectionModal() {
    document.getElementById('sec-modal-id').value = '';
    document.getElementById('sec-modal-prev-name').value = '';
    document.getElementById('sec-modal-name').value = '';
    document.getElementById('sec-modal-mode').value = 'up_to_current';
    document.getElementById('sec-modal-autounlock').checked = true;
    document.getElementById('sec-modal-autoadvance').checked = true;
    document.getElementById('modal-section-title').textContent = 'Nueva Sección Oficial';

    const defaultTeacher = this.store.currentUser?.email || '';
    this._populateModalSectionSelects(1, 1, defaultTeacher);
    this.ui.openModal('modal-section');
  }

  openEditSectionModal(sectionId) {
    const sec = this.store.cachedSections.find(s => s.id === sectionId);
    if (!sec) return;
    const progress = ModuleScheduleService.computeEffectiveProgress(
      sec,
      this.store.moduleSchedule,
      new Date(),
      this.store.cachedVacations || []
    );

    document.getElementById('sec-modal-id').value = sec.id;
    document.getElementById('sec-modal-prev-name').value = sec.name;
    document.getElementById('sec-modal-name').value = sec.name;
    document.getElementById('sec-modal-mode').value = sec.unlock_mode || 'up_to_current';
    document.getElementById('sec-modal-autounlock').checked = sec.auto_unlock_enabled !== false;
    document.getElementById('sec-modal-autoadvance').checked = sec.auto_advance !== false;
    document.getElementById('modal-section-title').textContent = 'Editar Sección';

    this._populateModalSectionSelects(progress.module, progress.week, sec.teacher_email || '');
    this.ui.openModal('modal-section');
  }

  async saveSectionModal() {
    const id = document.getElementById('sec-modal-id').value;
    const previous_name = document.getElementById('sec-modal-prev-name').value;
    const name = document.getElementById('sec-modal-name').value.trim();
    const teacher_email = document.getElementById('sec-modal-teacher').value;
    const current_module = parseInt(document.getElementById('sec-modal-module').value, 10) || 1;
    const current_week = parseInt(document.getElementById('sec-modal-week').value, 10) || 1;
    const unlock_mode = document.getElementById('sec-modal-mode').value || 'up_to_current';
    const auto_unlock_enabled = document.getElementById('sec-modal-autounlock').checked;
    const auto_advance = document.getElementById('sec-modal-autoadvance').checked;

    if (!name) {
      this.ui.toast('El nombre de la sección es obligatorio.', 'error');
      return;
    }

    try {
      let createdOrUpdated;
      if (id) {
        createdOrUpdated = await this.api.request('PUT', `/api/sections/${encodeURIComponent(id)}`, {
          previous_name,
          name,
          teacher_email,
          current_module,
          current_week,
          week_started_at: ModuleScheduleService.todayISO(),
          unlock_mode,
          auto_unlock_enabled,
          auto_advance
        });
        this.ui.toast('Sección actualizada.', 'success');
      } else {
        createdOrUpdated = await this.api.request('POST', '/api/sections', {
          name,
          teacher_email,
          current_module,
          current_week,
          week_started_at: ModuleScheduleService.todayISO(),
          unlock_mode,
          auto_unlock_enabled,
          auto_advance
        });
        this.ui.toast(`Sección "${name}" creada. Ahora puedes exportar alumnos hacia ella.`, 'success');
      }

      this.ui.closeModal('modal-section');
      await this.renderPanel();
      if (typeof this.onSectionsChanged === 'function') this.onSectionsChanged();

      // Si se creó nueva sección, abrir opcionalmente el flujo rápido solo si hay alumnos
      return createdOrUpdated;
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  async deleteSection(sectionId) {
    const sec = this.store.cachedSections.find(s => s.id === sectionId);
    if (!sec) return;
    if (!confirm(`¿Eliminar la sección "${sec.name}"? Los alumnos no se borran, pero perderán el desbloqueo automático hasta asignarles otra sección.`)) {
      return;
    }
    try {
      await this.api.request('DELETE', `/api/sections/${encodeURIComponent(sectionId)}`);
      this.ui.toast('Sección eliminada.', 'info');
      await this.renderPanel();
      if (typeof this.onSectionsChanged === 'function') this.onSectionsChanged();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  // ==================== MODAL: EXPORTAR / IMPORTAR ALUMNOS A UNA SECCIÓN ====================

  openExportStudentsModal(sectionId) {
    const sec = this.store.cachedSections.find(s => s.id === sectionId);
    if (!sec) return;

    this.exportTargetSectionId = sectionId;
    this.selectedStudentEmails = new Set();

    document.getElementById('export-target-section-name').textContent = sec.name;
    const searchInput = document.getElementById('export-students-search');
    if (searchInput) searchInput.value = '';

    // Poblar filtro de origen con todas las secciones existentes en profiles (antiguas y oficiales)
    const studentsOnly = this.store.cachedStudents.filter(u => u.role === 'student');
    const officialNames = new Set(this.store.cachedSections.map(s => s.name));
    const distinctSources = [...new Set(studentsOnly.map(s => s.section || '').filter(Boolean))]
      .sort(LatexService.naturalSort);

    const sourceSel = document.getElementById('export-source-filter');
    if (sourceSel) {
      sourceSel.innerHTML = [
        '<option value="__all__">Todos los alumnos</option>',
        '<option value="__legacy__">Solo secciones antiguas o sin asignar</option>',
        '<option value="__none__">Sin sección asignada</option>',
        ...distinctSources.map(src => {
          const tag = officialNames.has(src) ? '' : ' (Antigua)';
          return `<option value="${LatexService.escapeAttr(src)}">${LatexService.escapeAttr(src)}${tag}</option>`;
        })
      ].join('');
    }

    // Poblar selector de "Módulo desde el que inician los alumnos exportados"
    const progress = ModuleScheduleService.computeEffectiveProgress(
      sec,
      this.store.moduleSchedule,
      new Date(),
      this.store.cachedVacations || []
    );
    const startModSel = document.getElementById('export-start-module');
    if (startModSel) {
      const orderedSchedule = ModuleScheduleService.sortByCycleOrder(this.store.moduleSchedule);
      startModSel.innerHTML = [
        `<option value="${progress.module}" selected>Módulo ${progress.module} (actual — solo desde aquí)</option>`,
        ...orderedSchedule
          .filter(m => m.module_number !== progress.module)
          .map(m => `<option value="${m.module_number}">Desde Módulo ${m.module_number}</option>`)
      ].join('');
    }
    this.updateExportStartPreview();

    this.renderExportStudentsList();
    this.ui.openModal('modal-export-students');
  }

  updateExportStartPreview() {
    const previewEl = document.getElementById('export-start-preview');
    const sec = this.store.cachedSections.find(s => s.id === this.exportTargetSectionId);
    const startMod = parseInt(document.getElementById('export-start-module')?.value, 10);
    if (!previewEl || !sec || Number.isNaN(startMod)) return;

    const { examModules, materialModules, progress } = ModuleScheduleService.getUnlockedModuleSets(
      sec,
      this.store.moduleSchedule,
      { start_module: startMod },
      new Date(),
      this.store.cachedVacations || []
    );
    const examList = [...examModules];
    const matList = [...materialModules];
    const examTxt = examList.length
      ? `Módulos ${examList.join(', ')}`
      : `Ninguno todavía (se abrirá M${progress.module} al terminar sus ${progress.moduleWeeks} sem.)`;
    const matTxt = matList.length ? `Módulos ${matList.join(', ')}` : 'Ninguno';
    previewEl.innerHTML = `<strong>Hoy se abriría:</strong> Exámenes: <span class="text-emerald-300">${examTxt}</span> · Material: <span class="text-brand-300">${matTxt}</span>`;
  }

  _getFilteredExportCandidates() {
    const targetSec = this.store.cachedSections.find(s => s.id === this.exportTargetSectionId);
    const officialNames = new Set(this.store.cachedSections.map(s => s.name));
    const sourceFilter = document.getElementById('export-source-filter')?.value || '__all__';
    const search = (document.getElementById('export-students-search')?.value || '').trim().toLowerCase();

    return this.store.cachedStudents
      .filter(u => u.role === 'student')
      .filter(s => {
        if (sourceFilter === '__none__') return !s.section;
        if (sourceFilter === '__legacy__') return !s.section || !officialNames.has(s.section);
        if (sourceFilter !== '__all__') return s.section === sourceFilter;
        return true;
      })
      .filter(s => !search || (s.name || '').toLowerCase().includes(search) || (s.email || '').toLowerCase().includes(search))
      .sort((a, b) => {
        // Primero los que NO están en la sección destino
        const aIn = targetSec && a.section === targetSec.name ? 1 : 0;
        const bIn = targetSec && b.section === targetSec.name ? 1 : 0;
        if (aIn !== bIn) return aIn - bIn;
        return LatexService.naturalSort(a.name || '', b.name || '');
      });
  }

  renderExportStudentsList() {
    const listEl = document.getElementById('export-students-list');
    const countEl = document.getElementById('export-selected-count');
    const targetSec = this.store.cachedSections.find(s => s.id === this.exportTargetSectionId);
    const officialNames = new Set(this.store.cachedSections.map(s => s.name));
    if (!listEl || !targetSec) return;

    const candidates = this._getFilteredExportCandidates();

    if (candidates.length === 0) {
      listEl.innerHTML = '<div class="text-center py-8 text-gray-400 text-sm">No hay alumnos con este filtro.</div>';
    } else {
      listEl.innerHTML = candidates.map(s => {
        const isAlreadyInTarget = s.section === targetSec.name;
        const isLegacy = s.section && !officialNames.has(s.section);
        const checked = this.selectedStudentEmails.has(s.email);
        const emailEsc = LatexService.escapeAttr(s.email);

        let badge = '';
        if (isAlreadyInTarget) {
          badge = '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/20">Ya está aquí</span>';
        } else if (!s.section) {
          badge = '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/10 text-gray-400">Sin sección</span>';
        } else if (isLegacy) {
          badge = `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/25">Antigua: ${LatexService.escapeAttr(s.section)}</span>`;
        } else {
          badge = `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-500/15 text-blue-300 border border-blue-500/20">${LatexService.escapeAttr(s.section)}</span>`;
        }

        return `
          <label class="flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${isAlreadyInTarget ? 'bg-emerald-500/5 border-emerald-500/15 opacity-60 cursor-default' : 'bg-white/5 border-white/5 hover:border-brand-400/30 cursor-pointer'}">
            <div class="flex items-center gap-3 min-w-0">
              <input type="checkbox" class="w-4 h-4 rounded accent-brand-400 shrink-0" ${checked ? 'checked' : ''} ${isAlreadyInTarget ? 'disabled' : ''} onchange="toggleExportStudent('${emailEsc}', this.checked)" />
              <div class="min-w-0">
                <div class="text-sm font-bold text-white truncate">${LatexService.escapeAttr(s.name)}</div>
                <div class="text-[11px] text-gray-400 truncate">${emailEsc}</div>
              </div>
            </div>
            <div class="shrink-0">${badge}</div>
          </label>`;
      }).join('');
    }

    if (countEl) {
      countEl.textContent = `${this.selectedStudentEmails.size} seleccionado${this.selectedStudentEmails.size !== 1 ? 's' : ''}`;
    }
  }

  toggleExportStudent(email, checked) {
    if (checked) this.selectedStudentEmails.add(email);
    else this.selectedStudentEmails.delete(email);
    const countEl = document.getElementById('export-selected-count');
    if (countEl) {
      countEl.textContent = `${this.selectedStudentEmails.size} seleccionado${this.selectedStudentEmails.size !== 1 ? 's' : ''}`;
    }
  }

  toggleExportSelectAllVisible(checked) {
    const targetSec = this.store.cachedSections.find(s => s.id === this.exportTargetSectionId);
    const candidates = this._getFilteredExportCandidates();
    candidates.forEach(s => {
      if (targetSec && s.section === targetSec.name) return;
      if (checked) this.selectedStudentEmails.add(s.email);
      else this.selectedStudentEmails.delete(s.email);
    });
    this.renderExportStudentsList();
  }

  async saveExportStudents() {
    const targetSec = this.store.cachedSections.find(s => s.id === this.exportTargetSectionId);
    if (!targetSec) return;
    const emails = [...this.selectedStudentEmails];
    if (emails.length === 0) {
      this.ui.toast('Selecciona al menos un alumno para mover.', 'error');
      return;
    }

    const start_module = parseInt(document.getElementById('export-start-module')?.value, 10)
      || ModuleScheduleService.computeEffectiveProgress(targetSec, this.store.moduleSchedule).module;

    try {
      await this.api.request('PUT', '/api/sections/assign-students', {
        sectionName: targetSec.name,
        emails,
        start_module
      });
      this.ui.toast(`${emails.length} alumno${emails.length !== 1 ? 's' : ''} exportado${emails.length !== 1 ? 's' : ''} a "${targetSec.name}" (desde Módulo ${start_module}).`, 'success');
      this.ui.closeModal('modal-export-students');
      await this.renderPanel();
      if (typeof this.onSectionsChanged === 'function') this.onSectionsChanged();
    } catch (e) {
      this.ui.toast('Error al mover alumnos: ' + e.message, 'error');
    }
  }

  // ==================== PESTAÑA: VACACIONES Y PERIODOS INHÁBILES ====================

  renderVacationsView() {
    const listEl = document.getElementById('settings-vacations-list');
    const secSelect = document.getElementById('vac-section-select');
    if (secSelect) {
      const prev = secSelect.value;
      secSelect.innerHTML =
        '<option value="">Todas las secciones (Global)</option>' +
        this.store.cachedSections
          .map(s => `<option value="${LatexService.escapeAttr(s.name)}">${LatexService.escapeAttr(s.name)}</option>`)
          .join('');
      if ([...secSelect.options].some(o => o.value === prev)) secSelect.value = prev;
    }

    const startInput = document.getElementById('vac-start-date');
    const endInput = document.getElementById('vac-end-date');
    if (startInput && !startInput.value) {
      const today = ModuleScheduleService.todayISO();
      startInput.value = today;
      if (endInput && !endInput.value) {
        endInput.value = ModuleScheduleService.addDaysISO(today, 6);
      }
    }

    if (!listEl) return;
    const vacations = this.store.cachedVacations || [];
    if (vacations.length === 0) {
      listEl.innerHTML = `
        <div class="glass-card rounded-3xl p-8 border border-white/10 text-center">
          <i data-lucide="calendar-off" class="w-10 h-10 mx-auto text-sky-400/50 mb-3"></i>
          <h4 class="text-base font-outfit font-bold text-white mb-1">Sin periodos de vacaciones programados</h4>
          <p class="text-xs text-gray-400 max-w-md mx-auto">Agrega una fecha de vacaciones arriba para pausar el avance semanal automáticamente y mostrar un aviso temporal a los alumnos.</p>
        </div>`;
      this.ui.updateIcons(listEl);
      return;
    }

    const todayUtc = ModuleScheduleService.parseDateOnly(new Date());
    listEl.innerHTML = vacations.map(v => {
      const sUtc = ModuleScheduleService.parseDateOnly(v.start_date);
      const eUtc = ModuleScheduleService.parseDateOnly(v.end_date);
      const days = Math.max(1, Math.round((eUtc - sUtc) / 86400000) + 1);
      const weeksApprox = (days / 7).toFixed(days % 7 === 0 ? 0 : 1);
      const returnDate = ModuleScheduleService.formatDateMX(ModuleScheduleService.addDaysISO(v.end_date, 1));
      const vIdSafe = LatexService.escapeAttr(v.id);

      let statusBadge = '';
      if (todayUtc >= sUtc && todayUtc <= eUtc) {
        statusBadge = '<span class="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1"><i data-lucide="sun" class="w-3 h-3"></i> Activa ahora · Anuncio visible</span>';
      } else if (todayUtc < sUtc) {
        statusBadge = '<span class="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-sky-500/15 text-sky-300 border border-sky-500/30 inline-flex items-center gap-1"><i data-lucide="calendar-clock" class="w-3 h-3"></i> Programada</span>';
      } else {
        statusBadge = '<span class="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-white/10 text-gray-400 border border-white/10 inline-flex items-center gap-1"><i data-lucide="check-circle-2" class="w-3 h-3"></i> Finalizada · Anuncio oculto</span>';
      }

      return `
        <div class="glass-card rounded-2xl p-5 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="flex items-start gap-3.5 min-w-0">
            <div class="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-400/25 text-sky-300 flex items-center justify-center shrink-0">
              <i data-lucide="calendar-range" class="w-5 h-5"></i>
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap mb-1">
                <h4 class="font-outfit font-bold text-white text-base">${LatexService.escapeAttr(v.title)}</h4>
                ${statusBadge}
              </div>
              <p class="text-xs text-gray-300 flex items-center gap-1.5 flex-wrap">
                <i data-lucide="calendar" class="w-3.5 h-3.5 text-brand-400"></i>
                <span>${ModuleScheduleService.formatDateMX(v.start_date)} al ${ModuleScheduleService.formatDateMX(v.end_date)}</span>
                <span class="opacity-40">•</span>
                <span class="text-brand-300 font-semibold">${days} días (${weeksApprox} sem.)</span>
                <span class="opacity-40">•</span>
                <span>Regreso: <strong>${returnDate}</strong></span>
              </p>
              <p class="text-[11px] text-gray-400 mt-1 flex items-center gap-1.5">
                <i data-lucide="layers" class="w-3 h-3 text-gray-500"></i>
                Aplica a: <strong class="text-gray-200">${v.section_name ? LatexService.escapeAttr(v.section_name) : 'Todas las secciones'}</strong>
              </p>
            </div>
          </div>
          <button class="px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white text-xs font-bold transition-all inline-flex items-center gap-1.5 self-start sm:self-center shrink-0" onclick="deleteVacation('${vIdSafe}')">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Eliminar
          </button>
        </div>`;
    }).join('');

    this.ui.updateIcons(listEl);
  }

  setVacationWeeksShortcut(weeks) {
    const startInput = document.getElementById('vac-start-date');
    const endInput = document.getElementById('vac-end-date');
    if (!startInput || !endInput) return;
    const base = startInput.value || ModuleScheduleService.todayISO();
    startInput.value = base;
    // N semanas completas = N * 7 - 1 días inclusivos (ej. 1 semana = 7 días: inicio + 6)
    endInput.value = ModuleScheduleService.addDaysISO(base, weeks * 7 - 1);
  }

  async saveVacation() {
    const title = (document.getElementById('vac-title')?.value || '').trim();
    const start_date = document.getElementById('vac-start-date')?.value || '';
    const end_date = document.getElementById('vac-end-date')?.value || '';
    const section_name = document.getElementById('vac-section-select')?.value || '';

    if (!title) { this.ui.toast('Escribe un nombre para el periodo de vacaciones.', 'error'); return; }
    if (!start_date || !end_date) { this.ui.toast('Selecciona fecha de inicio y fecha de fin.', 'error'); return; }
    if (end_date < start_date) { this.ui.toast('La fecha de fin no puede ser anterior al inicio.', 'error'); return; }

    try {
      await this.api.request('POST', '/api/vacations', { title, start_date, end_date, section_name });
      document.getElementById('vac-title').value = '';
      this.ui.toast('Periodo de vacaciones guardado. Las semanas se recorrerán automáticamente.', 'success');
      await this.renderPanel();
      if (typeof this.onSectionsChanged === 'function') this.onSectionsChanged();
    } catch (e) {
      this.ui.toast('Error al guardar vacaciones: ' + e.message, 'error');
    }
  }

  async deleteVacation(id) {
    if (!confirm('¿Eliminar este periodo de vacaciones?')) return;
    try {
      await this.api.request('DELETE', `/api/vacations/${encodeURIComponent(id)}`);
      this.ui.toast('Periodo de vacaciones eliminado.', 'info');
      await this.renderPanel();
      if (typeof this.onSectionsChanged === 'function') this.onSectionsChanged();
    } catch (e) {
      this.ui.toast('Error al eliminar vacaciones: ' + e.message, 'error');
    }
  }

  // ==================== PESTAÑA: CALENDARIO DE 22 MÓDULOS ====================

  renderScheduleView() {
    const grid = document.getElementById('settings-schedule-grid');
    if (!grid) return;

    const list = ModuleScheduleService.sortByCycleOrder(this.store.moduleSchedule);
    grid.innerHTML = list.map((m, idx) => `
      <div class="glass-panel p-4 rounded-2xl border border-white/10 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-brand-500/20 border border-brand-500/30 text-brand-300 font-outfit font-bold text-sm flex items-center justify-center shrink-0">
            ${m.module_number}
          </div>
          <div>
            <div class="text-sm font-bold text-white">Módulo ${m.module_number}</div>
            <div class="text-[11px] text-gray-400">Orden #${idx + 1} del ciclo</div>
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <input type="number" min="1" max="52" id="sched-weeks-${m.module_number}" value="${m.weeks}" class="w-16 bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-center text-sm font-bold text-white focus:outline-none focus:border-brand-400" />
          <span class="text-xs text-gray-400">sem.</span>
        </div>
      </div>
    `).join('');
  }

  async saveModuleSchedule() {
    const updated = this.store.moduleSchedule.map(m => {
      const val = parseInt(document.getElementById(`sched-weeks-${m.module_number}`)?.value, 10);
      return {
        module_number: m.module_number,
        title: m.title || `Módulo ${m.module_number}`,
        weeks: Math.max(1, Math.min(52, Number.isNaN(val) ? m.weeks : val))
      };
    });

    try {
      await this.api.request('PUT', '/api/module-schedule', { modules: updated });
      this.ui.toast('Calendario de módulos actualizado.', 'success');
      this.renderScheduleView();
    } catch (e) {
      this.ui.toast('Error al guardar calendario: ' + e.message, 'error');
    }
  }
}
