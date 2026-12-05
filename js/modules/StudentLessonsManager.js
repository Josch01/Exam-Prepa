// ============================================================
//  StudentLessonsManager — Catálogo de Lecciones y Lector Interactivo Fullscreen
// ============================================================

import { LatexService } from '../core/LatexService.js';
import { LessonRenderer } from '../core/LessonRenderer.js';

const READ_STORAGE_KEY = 'examapp_lessons_read_v1';

export class StudentLessonsManager {
  constructor({ store, api, ui }) {
    this.store = store;
    this.api = api;
    this.ui = ui;
    this.activeLessonId = null;
    this.scrollHandler = null;
  }

  _getReadSet() {
    try {
      const email = this.store.currentUser?.email || 'anon';
      const raw = JSON.parse(localStorage.getItem(READ_STORAGE_KEY) || '{}');
      return new Set(raw[email] || []);
    } catch {
      return new Set();
    }
  }

  _saveReadSet(set) {
    try {
      const email = this.store.currentUser?.email || 'anon';
      const raw = JSON.parse(localStorage.getItem(READ_STORAGE_KEY) || '{}');
      raw[email] = [...set];
      localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(raw));
    } catch { /* ignorar cuota localStorage */ }
  }

  // ==================== CATÁLOGO DEL ALUMNO ====================

  async renderCatalog() {
    const section = document.getElementById('lessons-section');
    const grid = document.getElementById('lessons-grid');
    if (!section || !grid) return;

    try {
      const lessons = await this.api.request('GET', '/api/lessons');
      this.store.cachedLessons = lessons || [];

      if (lessons.length === 0) {
        section.style.display = 'none';
        grid.innerHTML = `
          <div class="glass-card rounded-3xl p-8 border border-white/10 text-center col-span-full">
            <div class="w-12 h-12 rounded-2xl bg-brand-500/15 border border-brand-400/25 text-brand-300 flex items-center justify-center mx-auto mb-3">
              <i data-lucide="book-marked" class="w-6 h-6"></i>
            </div>
            <h3 class="font-outfit font-bold text-white text-base mb-1">Sin lecciones disponibles todavía</h3>
            <p class="text-xs text-gray-400">Cuando tu profesor publique lecciones para tu módulo actual aparecerán aquí.</p>
          </div>`;
        this.ui.updateIcons(grid);
        return;
      }

      const readSet = this._getReadSet();
      const groups = {};
      const order = [];

      lessons.forEach(l => {
        const modKey = `Módulo ${l.module_id || '1'}`;
        if (!groups[modKey]) { groups[modKey] = []; order.push(modKey); }
        groups[modKey].push(l);
      });

      order.sort(LatexService.naturalSort);
      Object.values(groups).forEach(g =>
        g.sort((a, b) => (a.sort_order - b.sort_order) || LatexService.naturalSort(a.unit || '', b.unit || ''))
      );

      const currentModNum = this.store.studentSectionInfo?.progress?.module || null;

      grid.innerHTML = order.map((modTitle, gIdx) => {
        const modLessons = groups[modTitle];
        const modNum = parseInt(String(modLessons[0]?.module_id || ''), 10);
        const isCurrent = currentModNum !== null && modNum === currentModNum;
        const shouldOpen = isCurrent || order.length === 1 || gIdx === 0;

        const rowsHtml = modLessons.map(l => {
          const isRead = readSet.has(l.id);
          const tags = LessonRenderer.extractFeatureTags(l.latex_content);
          const idSafe = LatexService.escapeAttr(l.id);
          return `
            <button type="button" class="w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/5 hover:border-brand-400/35 transition-all group/les" onclick="openStudentLesson('${idSafe}')">
              <div class="flex items-start gap-3 min-w-0 flex-1">
                <div class="w-9 h-9 rounded-xl ${isRead ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-brand-500/15 border-brand-400/25 text-brand-300'} border flex items-center justify-center shrink-0 mt-0.5">
                  <i data-lucide="${isRead ? 'check-circle-2' : 'sparkles'}" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="text-xs font-bold text-brand-300 uppercase tracking-wider">${LatexService.escapeAttr(l.unit || 'Lección')}</div>
                  <div class="text-sm font-bold text-white group-hover/les:text-brand-200 transition-colors leading-snug">${LatexService.escapeAttr(l.title)}</div>
                  ${tags.length ? `<div class="text-[11px] text-gray-400 mt-1 truncate">${tags.join(' • ')}</div>` : ''}
                </div>
              </div>
              <div class="shrink-0 flex items-center gap-2">
                ${isRead ? '<span class="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 hidden sm:inline">Leída</span>' : ''}
                <i data-lucide="chevron-right" class="w-4 h-4 text-gray-400 group-hover/les:text-brand-300 transition-colors"></i>
              </div>
            </button>`;
        }).join('');

        return `
          <div class="glass-card rounded-3xl flex flex-col relative overflow-hidden transition-all duration-300 border ${isCurrent ? 'border-brand-400/35' : 'border-white/10'}">
            <div class="p-4 sm:p-5 flex items-center gap-4 cursor-pointer hover:bg-white/5 transition-colors" onclick="toggleLessonModuleGroup(${gIdx})">
              <div class="w-11 h-11 rounded-2xl bg-gradient-to-br from-brand-500/30 to-accent-pink/15 flex items-center justify-center border border-brand-400/25 shrink-0">
                <i data-lucide="book-marked" class="w-5 h-5 text-brand-300"></i>
              </div>
              <div class="flex flex-col flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h4 class="text-base sm:text-lg font-black text-white font-outfit leading-tight">${modTitle}</h4>
                  ${isCurrent ? '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">En curso</span>' : ''}
                </div>
                <span class="text-xs text-gray-400 mt-0.5">${modLessons.length} lección${modLessons.length !== 1 ? 'es' : ''}</span>
              </div>
              <div class="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center shrink-0 border border-white/10 text-gray-400 transition-transform duration-300" id="les-arrow-${gIdx}" style="${shouldOpen ? 'transform:rotate(180deg)' : ''}">
                <i data-lucide="chevron-down" class="w-4 h-4"></i>
              </div>
            </div>
            <div class="${shouldOpen ? 'flex' : 'hidden'} flex-col gap-2 px-3 pb-3.5 pt-2 border-t border-white/5 bg-black/20" id="les-body-${gIdx}">
              ${rowsHtml}
            </div>
          </div>`;
      }).join('');

      section.style.display = '';
      this.ui.updateIcons(grid);
    } catch {
      section.style.display = 'none';
    }
  }

  toggleModuleGroup(gIdx) {
    const body = document.getElementById(`les-body-${gIdx}`);
    const arrow = document.getElementById(`les-arrow-${gIdx}`);
    if (!body) return;
    body.classList.toggle('hidden');
    body.classList.toggle('flex');
    if (arrow) arrow.style.transform = body.classList.contains('hidden') ? '' : 'rotate(180deg)';
  }

  // ==================== LECTOR FULLSCREEN SIN BARRA INFERIOR ====================

  async openLesson(lessonId) {
    const lessons = this.store.cachedLessons || [];
    const lesson = lessons.find(l => l.id === lessonId);
    if (!lesson) return;

    this.activeLessonId = lesson.id;

    document.getElementById('lesson-reader-meta').textContent =
      `Módulo ${lesson.module_id || '1'} • ${lesson.unit || 'Lección'}`;
    document.getElementById('lesson-reader-title').textContent = lesson.title || '';

    const progressFill = document.getElementById('lesson-reading-progress');
    if (progressFill) progressFill.style.width = '0%';

    // Mostrar vista fullscreen de lector (automáticamente oculta #view-student y su barra inferior)
    this.ui.showView('lesson-reader');
    window.scrollTo({ top: 0, behavior: 'instant' });

    const bodyEl = document.getElementById('lesson-reader-body');
    bodyEl.innerHTML = '<div class="text-center py-16 text-gray-400 text-sm">Cargando lección interactiva...</div>';

    await LessonRenderer.renderInto(bodyEl, lesson, { ui: this.ui });

    this._updateReadButton();
    this._updatePrevNextNav(lesson);
    this._attachScrollProgress();
    this.ui.updateIcons(document.getElementById('view-lesson-reader'));
  }

  _updateReadButton() {
    const btn = document.getElementById('btn-toggle-lesson-read');
    if (!btn || !this.activeLessonId) return;
    const isRead = this._getReadSet().has(this.activeLessonId);
    if (isRead) {
      btn.className = 'px-5 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 font-bold text-sm inline-flex items-center gap-2 transition-all';
      btn.innerHTML = '<i data-lucide="check-circle-2" class="w-4 h-4"></i> Lección completada';
    } else {
      btn.className = 'px-5 py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-brand-400 text-white font-bold text-sm shadow-lg inline-flex items-center gap-2 transition-all';
      btn.innerHTML = '<i data-lucide="check" class="w-4 h-4"></i> Marcar como completada';
    }
    this.ui.updateIcons(btn);
  }

  toggleMarkAsRead() {
    if (!this.activeLessonId) return;
    const set = this._getReadSet();
    if (set.has(this.activeLessonId)) {
      set.delete(this.activeLessonId);
      this.ui.toast('Marcada como pendiente.', 'info');
    } else {
      set.add(this.activeLessonId);
      this.ui.toast('Lección marcada como completada.', 'success');
    }
    this._saveReadSet(set);
    this._updateReadButton();
  }

  _updatePrevNextNav(currentLesson) {
    const sameMod = (this.store.cachedLessons || [])
      .filter(l => String(l.module_id) === String(currentLesson.module_id))
      .sort((a, b) => (a.sort_order - b.sort_order) || LatexService.naturalSort(a.unit || '', b.unit || ''));
    const idx = sameMod.findIndex(l => l.id === currentLesson.id);
    const prev = idx > 0 ? sameMod[idx - 1] : null;
    const next = idx >= 0 && idx < sameMod.length - 1 ? sameMod[idx + 1] : null;

    const navEl = document.getElementById('lesson-reader-nav');
    if (!navEl) return;

    navEl.innerHTML = `
      ${prev
        ? `<button type="button" class="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs sm:text-sm font-semibold text-gray-200 inline-flex items-center gap-2" onclick="openStudentLesson('${LatexService.escapeAttr(prev.id)}')"><i data-lucide="arrow-left" class="w-4 h-4"></i> ${LatexService.escapeAttr(prev.unit || 'Anterior')}</button>`
        : '<div></div>'}
      ${next
        ? `<button type="button" class="px-4 py-2.5 rounded-xl bg-brand-500/20 hover:bg-brand-500/30 border border-brand-400/30 text-xs sm:text-sm font-bold text-brand-200 inline-flex items-center gap-2" onclick="openStudentLesson('${LatexService.escapeAttr(next.id)}')">${LatexService.escapeAttr(next.unit || 'Siguiente')} <i data-lucide="arrow-right" class="w-4 h-4"></i></button>`
        : '<div></div>'}`;
    this.ui.updateIcons(navEl);
  }

  _attachScrollProgress() {
    this._detachScrollProgress();
    this.scrollHandler = () => {
      const fill = document.getElementById('lesson-reading-progress');
      if (!fill) return;
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docH > 0 ? Math.min(100, Math.max(0, Math.round((window.scrollY / docH) * 100))) : 100;
      fill.style.width = pct + '%';
    };
    window.addEventListener('scroll', this.scrollHandler, { passive: true });
  }

  _detachScrollProgress() {
    if (this.scrollHandler) {
      window.removeEventListener('scroll', this.scrollHandler);
      this.scrollHandler = null;
    }
  }

  closeLessonReader() {
    this._detachScrollProgress();
    this.activeLessonId = null;
    this.ui.showView('student');
    this.renderCatalog();
  }
}
