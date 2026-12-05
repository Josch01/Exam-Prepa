// ============================================================
//  StudentDashboard — Vista del alumno, tarjetas, gamification, historial y ranking
// ============================================================

import { LatexService } from '../core/LatexService.js';
import { ModuleScheduleService } from '../core/ModuleScheduleService.js';

export class StudentDashboard {
  constructor({ store, api, ui, content, lessons }) {
    this.store = store;
    this.api = api;
    this.ui = ui;
    this.content = content;
    this.lessons = lessons;
    this.leaderboardScope = 'section'; // 'section' | 'global'
    this.cachedLeaderboardRows = [];
    this.mobileTab = 'home';           // 'home' | 'exams' | 'lessons' | 'material'
  }

  setMobileTab(tab) {
    const valid = ['home', 'exams', 'lessons', 'material'];
    const next = valid.includes(tab) ? tab : 'home';
    this.mobileTab = next;

    const viewEl = document.getElementById('view-student');
    if (viewEl) viewEl.setAttribute('data-mobile-tab', next);

    ['home', 'exams', 'lessons', 'material', 'quiz'].forEach(t => {
      document.getElementById(`sbn-${t}`)?.classList.toggle('active', t === next);
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async render() {
    const u = this.store.currentUser;
    if (!u) return;

    document.getElementById('student-avatar-sm').textContent = LatexService.initials(u.name);
    document.getElementById('student-name-sm').textContent = u.name.split(' ')[0];
    document.getElementById('student-avatar-big').textContent = LatexService.initials(u.name);
    document.getElementById('student-display-name').textContent = u.name;
    document.getElementById('student-display-email').textContent = u.email;
    document.getElementById('student-display-section').innerHTML = u.section
      ? '<i data-lucide="map-pin" class="w-3.5 h-3.5 text-brand-400 inline mr-1"></i> ' + u.section
      : 'Sin sección asignada';

    const grid = document.getElementById('exams-grid');
    grid.innerHTML = '<div class="no-exams"><div class="no-exams-icon animate-spin"><i data-lucide="loader-2" class="w-12 h-12"></i></div><p>Cargando exámenes...</p></div>';

    // Cargar lecciones, material y anuncios en paralelo (no bloqueante)
    this.setMobileTab(this.mobileTab || 'home');
    this.lessons?.renderCatalog();
    this.content.renderStudyMaterial();
    this.content.renderAnnouncements();
    this.ui.syncThemeIcons();

    try {
      const [exams, logs] = await Promise.all([
        this.api.request('GET', '/api/exams'),
        this.api.request('GET', '/api/logs')
      ]);

      if (exams.length === 0) {
        grid.innerHTML = '<div class="no-exams"><div class="no-exams-icon"><i data-lucide="inbox" class="w-12 h-12"></i></div><p>No hay exámenes disponibles aún.</p></div>';
        this.ui.updateIcons();
        return;
      }

      const groups = {};
      const groupOrder = [];
      exams.forEach(exam => {
        const key = ModuleScheduleService.normalizeGroupKey(exam.title);
        if (!groups[key]) { groups[key] = []; groupOrder.push(key); }
        groups[key].push(exam);
      });

      groupOrder.sort(LatexService.naturalSort);
      Object.values(groups).forEach(g =>
        g.sort((a, b) => LatexService.naturalSort(a.description || '', b.description || ''))
      );

      let html = '';
      groupOrder.forEach((title, gIdx) => {
        const g = groups[title];
        html += g.length === 1
          ? this.renderSingleExamCard(g[0], logs)
          : this.renderExamGroupCard(title, g, logs, gIdx);
      });

      grid.innerHTML = html;
      this.updateGlobalScore(logs);
      this._updateSectionBadge();
      this._renderVacationAndProgressBanners();
      this.ui.updateIcons();
    } catch (e) {
      grid.innerHTML = `<div class="no-exams"><div class="no-exams-icon"><i data-lucide="alert-triangle" class="icon-xl"></i></div><p>${e.message}</p></div>`;
      this.ui.updateIcons();
    }
  }

  _updateSectionBadge() {
    const u = this.store.currentUser;
    const el = document.getElementById('student-display-section');
    if (!el || !u) return;
    const info = this.store.studentSectionInfo;
    if (u.section && info?.progress) {
      const p = info.progress;
      el.innerHTML = `<i data-lucide="map-pin" class="w-3.5 h-3.5 text-brand-400 inline mr-1"></i> ${LatexService.escapeAttr(u.section)} <span class="mx-1 opacity-50">•</span> <span class="text-emerald-300">Módulo ${p.module} · Sem. ${p.week}/${p.moduleWeeks}</span>`;
    } else if (u.section) {
      el.innerHTML = `<i data-lucide="map-pin" class="w-3.5 h-3.5 text-brand-400 inline mr-1"></i> ${LatexService.escapeAttr(u.section)}`;
    } else {
      el.textContent = 'Sin sección asignada';
    }
  }

  updateGlobalScore(logs) {
    const el = document.getElementById('student-global-score');
    const bar = document.getElementById('student-global-progress');
    const txt = document.getElementById('student-global-level-text');
    if (!el || !bar || !txt) return;

    const best = {};
    (logs || []).forEach(l => {
      if (best[l.exam_id] === undefined || l.pct > best[l.exam_id]) best[l.exam_id] = l.pct;
    });
    const total = Object.values(best).reduce((sum, p) => sum + p, 0);

    const levels = [
      { name: 'Nivel Bronce', min: 0, max: 300, color: 'from-yellow-700 to-yellow-500' },
      { name: 'Nivel Plata', min: 300, max: 600, color: 'from-gray-300 to-gray-500' },
      { name: 'Nivel Oro', min: 600, max: 1000, color: 'from-yellow-300 to-yellow-600' },
      { name: 'Diamante', min: 1000, max: 2000, color: 'from-sky-300 to-blue-500' }
    ];
    const lvl = levels.findLast(l => total >= l.min) || levels[0];
    const pct = Math.min(100, Math.round(((total - lvl.min) / (lvl.max - lvl.min)) * 100));
    const remaining = Math.max(0, lvl.max - total);

    el.textContent = total.toLocaleString('es-MX');
    el.className = el.className.replace(/from-\S+ to-\S+/, lvl.color);
    bar.style.width = pct + '%';
    txt.innerHTML = remaining > 0
      ? `¡A ${remaining} pts del siguiente nivel!`
      : `¡<i data-lucide="party-popper" class="w-4 h-4 inline text-brand-400"></i> Máximo nivel alcanzado!`;
  }

  lockedMsg() {
    this.ui.toast('Este examen está bloqueado. Solicita permiso a tu profesor.', 'error');
  }

  scoreTag(pct) {
    const base = 'px-2.5 py-1 rounded-lg text-[10px] font-black tracking-wider uppercase border flex items-center gap-1.5 shadow-sm whitespace-nowrap';
    if (pct === 100) return `<span class="${base} bg-gradient-to-r from-blue-500/30 to-blue-600/20 text-blue-300 border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.2)]"><i data-lucide="star" class="w-3.5 h-3.5 fill-blue-400"></i> 100%</span>`;
    if (pct >= 70) return `<span class="${base} bg-gradient-to-r from-emerald-500/20 to-emerald-600/20 text-emerald-300 border-emerald-500/20"><i data-lucide="check-circle" class="w-3.5 h-3.5"></i> ${pct}%</span>`;
    if (pct >= 40) return `<span class="${base} bg-gradient-to-r from-yellow-500/20 to-yellow-600/20 text-yellow-300 border-yellow-500/20"><i data-lucide="alert-triangle" class="w-3.5 h-3.5"></i> ${pct}%</span>`;
    return `<span class="${base} bg-gradient-to-r from-red-500/20 to-red-600/20 text-red-300 border-red-500/20"><i data-lucide="x-circle" class="w-3.5 h-3.5"></i> ${pct}%</span>`;
  }

  renderSingleExamCard(exam, logs) {
    const myLogs = logs.filter(l => l.exam_id === exam.id);
    const lastLog = myLogs.length ? myLogs[0] : null;
    const pct = lastLog ? lastLog.pct : null;
    const isNew = pct === null;

    let badge = '';
    if (!exam.allowed) {
      badge = `<span class="px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                 <i data-lucide="lock" class="w-3 h-3"></i> Bloqueado
               </span>`;
    } else if (isNew) {
      badge = `<span class="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                 <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> Nuevo
               </span>`;
    } else if (pct >= 100) {
      badge = `<span class="px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                 <i data-lucide="star" class="w-3 h-3 fill-blue-400"></i> ${pct}%
               </span>`;
    } else if (pct >= 70) {
      badge = `<span class="px-2.5 py-1 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-xs font-bold uppercase tracking-wider">
                 Reintentar · ${pct}%
               </span>`;
    } else {
      badge = `<span class="px-2.5 py-1 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-bold uppercase tracking-wider">
                 Mejorar · ${pct}%
               </span>`;
    }

    const examIcon = (exam.icon && exam.icon.length < 4)
      ? `<i data-lucide="file-text" class="w-6 h-6 text-brand-300"></i>`
      : (exam.icon || `<i data-lucide="file-text" class="w-6 h-6 text-brand-300"></i>`);
    const iconBg = !exam.allowed ? 'bg-gray-500/20 border-gray-500/20' : 'bg-brand-400/20 border-brand-500/20';
    const actionIcon = exam.allowed ? (isNew ? 'arrow-right' : 'refresh-cw') : 'lock';
    const hoverBorderColor = !exam.allowed
      ? 'hover:border-red-400/30'
      : (pct !== null ? 'hover:border-accent-pink/50' : 'hover:border-brand-400/50');
    const hoverGlow = !exam.allowed ? '' : (pct !== null ? 'from-accent-pink/5' : 'from-brand-400/5');

    const progressRow = pct !== null && exam.allowed
      ? `<div class="flex flex-col gap-1 w-full mr-4">
          <div class="flex justify-between text-xs font-medium text-gray-400">
            <span>Último intento</span>
            <span class="text-white">${pct}%</span>
          </div>
          <div class="w-full bg-white/5 rounded-full h-1.5 overflow-hidden">
            <div class="bg-gradient-to-r from-accent-pink to-brand-400 h-1.5 rounded-full" style="width: ${pct}%"></div>
          </div>
        </div>`
      : `<div class="flex items-center gap-3 text-xs text-gray-400">
          ${exam.time_limit > 0 ? `<span class="flex items-center gap-1"><i data-lucide="clock" class="w-3.5 h-3.5"></i> ${exam.time_limit}&nbsp;min</span>` : ''}
          <span class="flex items-center gap-1"><i data-lucide="help-circle" class="w-3.5 h-3.5"></i> ${exam.questions.length}&nbsp;Preg.</span>
        </div>`;

    return `
      <div class="group relative glass-card rounded-3xl p-6 border border-white/10 ${hoverBorderColor} transition-all duration-300 ${exam.allowed ? 'hover:-translate-y-2 cursor-pointer' : 'opacity-80 grayscale-[0.3] cursor-not-allowed'} isolate" onclick="${exam.allowed ? `startExam('${exam.id}')` : 'lockedMsg()'}">
        <div class="absolute inset-0 bg-gradient-to-br ${hoverGlow} to-transparent opacity-0 ${exam.allowed ? 'group-hover:opacity-100' : ''} transition-opacity rounded-3xl -z-10"></div>

        <div class="flex justify-between items-start mb-4">
          <div class="w-12 h-12 rounded-2xl ${iconBg} text-brand-400 flex items-center justify-center border transition-transform group-hover:scale-110">
            ${examIcon}
          </div>
          ${badge}
        </div>
        
        <h3 class="font-outfit text-xl font-bold text-white mb-2 group-hover:text-brand-300 transition-colors">${exam.title}</h3>
        <p class="text-gray-400 text-sm mb-6 line-clamp-2">${exam.description || ''}</p>
        
        <div class="flex items-center justify-between pt-4 border-t border-white/5">
          ${progressRow}
          <div class="w-8 h-8 flex-shrink-0 rounded-full bg-white/5 ${exam.allowed ? 'group-hover:bg-brand-400' : ''} flex items-center justify-center transition-colors">
            <i data-lucide="${actionIcon}" class="w-4 h-4 text-white"></i>
          </div>
        </div>
      </div>`;
  }

  renderExamGroupCard(title, exams, logs, gIdx) {
    const anyAllowed = exams.some(e => e.allowed);

    const unitRows = exams.map(exam => {
      const unit = LatexService.extractUnit(exam.description) || exam.description || '';
      const myLogs = logs.filter(l => l.exam_id === exam.id);
      const lastLog = myLogs.length ? myLogs[0] : null;
      const scoreHtml = lastLog
        ? this.scoreTag(lastLog.pct)
        : '<span class="px-2 py-1 rounded-lg text-[9px] font-bold tracking-wider uppercase bg-white/5 text-gray-500 border border-white/5">Sin intentar</span>';

      return `
        <div class="flex items-center justify-between p-3 border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors cursor-pointer group/unit rounded-xl ${!exam.allowed ? 'opacity-60' : ''}" onclick="${exam.allowed ? `startExam('${exam.id}')` : 'lockedMsg()'}">
          <div class="flex items-center gap-3 overflow-hidden">
            <div class="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center shrink-0 border border-white/10 group-hover/unit:bg-white/10 transition-colors">
              ${!exam.allowed ? '<i data-lucide="lock" class="w-3.5 h-3.5 text-gray-500"></i>' : '<i data-lucide="file-text" class="w-3.5 h-3.5 text-brand-400"></i>'}
            </div>
            <div class="flex flex-col truncate">
              <span class="text-sm font-bold text-gray-200 group-hover/unit:text-white transition-colors truncate">${unit}</span>
              ${!exam.allowed ? '<span class="text-[0.7rem] text-red-400/80 font-medium">Bloqueado</span>' : `<span class="text-[0.7rem] text-gray-500">${exam.questions.length} preguntas</span>`}
            </div>
          </div>
          <div class="shrink-0 pl-2 ml-auto">${scoreHtml}</div>
        </div>`;
    }).join('');

    return `
      <div class="glass-card rounded-3xl flex flex-col relative overflow-hidden transition-all duration-300 border border-white/5">
        <div class="p-5 flex items-center gap-4 cursor-pointer hover:bg-white/5 transition-colors z-10" onclick="toggleExamGroup(${gIdx})">
          <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-500/30 to-brand-400/10 flex items-center justify-center text-2xl shadow-inner border border-brand-500/20 shrink-0">
            <i data-lucide="book-open" class="w-6 h-6 text-brand-300"></i>
          </div>
          <div class="flex flex-col flex-1">
            <h3 class="text-lg font-black text-white leading-tight font-outfit mt-0.5">${title}</h3>
            <p class="text-[0.8rem] text-gray-400 font-medium mt-0.5">${exams.length} unidades <span class="mx-1">•</span> ${anyAllowed ? '<span class="text-brand-400">Disponible</span>' : '<span class="text-red-400">Bloqueado</span>'}</p>
          </div>
          <div class="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center shrink-0 border border-white/10 text-gray-400 transition-transform duration-300" id="group-arrow-${gIdx}">
            <i data-lucide="chevron-down" class="w-4 h-4"></i>
          </div>
        </div>
        <div class="hidden flex-col gap-1 px-3 pb-3 pt-1 border-t border-white/5 bg-black/20" id="group-body-${gIdx}">
          ${unitRows}
        </div>
      </div>`;
  }

  toggleExamGroup(gIdx) {
    const body = document.getElementById('group-body-' + gIdx);
    const arrow = document.getElementById('group-arrow-' + gIdx);
    if (!body) return;
    body.classList.toggle('hidden');
    if (arrow) arrow.style.transform = body.classList.contains('hidden') ? '' : 'rotate(180deg)';
  }

  // ── Historial de intentos ──
  async openHistoryModal() {
    const el = document.getElementById('history-modal-body');
    el.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:1rem;">Cargando...</p>';
    this.ui.openModal('modal-history');

    try {
      const [logs, exams] = await Promise.all([
        this.api.request('GET', '/api/logs'),
        this.api.request('GET', '/api/exams')
      ]);
      const examMap = {};
      exams.forEach(e => { examMap[e.id] = e.title; });

      if (!logs.length) {
        el.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:1.5rem;">Aún no tienes intentos registrados.</p>';
        return;
      }

      el.innerHTML = `
        <table style="width:100%;border-collapse:collapse;font-size:0.87rem;">
          <thead style="background:rgba(108,99,255,0.1);">
            <tr>
              <th style="padding:0.7rem 1rem;text-align:left;color:var(--text-muted);">Examen</th>
              <th style="padding:0.7rem;text-align:center;color:var(--text-muted);">Puntaje</th>
              <th style="padding:0.7rem;text-align:center;color:var(--text-muted);">%</th>
              <th style="padding:0.7rem 1rem;text-align:left;color:var(--text-muted);">Fecha</th>
            </tr>
          </thead>
          <tbody>
            ${logs.map(l => {
              const isPass = l.pct >= 70;
              const date = new Date(l.date).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
              return `<tr style="border-top:1px solid var(--card-border);">
                <td style="padding:0.7rem 1rem;font-weight:600;">${examMap[l.exam_id] || 'Desconocido'}</td>
                <td style="padding:0.7rem;text-align:center;">${l.score}</td>
                <td style="padding:0.7rem;text-align:center;">
                  <span style="background:${isPass ? 'rgba(0,200,151,0.15)' : 'rgba(255,92,114,0.15)'};color:${isPass ? 'var(--secondary)' : 'var(--danger)'};padding:0.15rem 0.5rem;border-radius:20px;font-size:0.8rem;font-weight:700;">
                    ${l.pct}%
                  </span>
                </td>
                <td style="padding:0.7rem 1rem;color:var(--text-muted);font-size:0.82rem;">${date}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>`;
    } catch (e) {
      el.innerHTML = `<p style="color:var(--danger);padding:1rem;">${e.message}</p>`;
    }
  }

  _renderVacationAndProgressBanners() {
    const vacBanner = document.getElementById('student-vacation-banner');
    const progBanner = document.getElementById('student-module-progress-banner');
    const info = this.store.studentSectionInfo;

    // 1. Banner automático temporal de Vacaciones (desaparece solo al terminar end_date)
    if (vacBanner) {
      if (info?.activeVacation) {
        const v = info.activeVacation;
        const returnDate = ModuleScheduleService.formatDateMX(ModuleScheduleService.addDaysISO(v.end_date, 1));
        vacBanner.classList.remove('hidden');
        vacBanner.innerHTML = `
          <div class="glass-card rounded-3xl p-5 border border-sky-400/35 bg-gradient-to-r from-sky-500/15 via-brand-500/10 to-transparent flex flex-col sm:flex-row sm:items-center gap-4 shadow-lg">
            <div class="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
              <i data-lucide="calendar-off" class="w-6 h-6"></i>
            </div>
            <div class="flex-1">
              <div class="flex items-center gap-2 flex-wrap mb-1">
                <span class="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-sky-500/25 text-sky-200 border border-sky-400/30">Periodo de vacaciones</span>
                <h3 class="font-outfit font-bold text-white text-lg">${LatexService.escapeAttr(v.title)}</h3>
              </div>
              <p class="text-sm text-gray-300">
                Del <strong>${ModuleScheduleService.formatDateMX(v.start_date)}</strong> al <strong>${ModuleScheduleService.formatDateMX(v.end_date)}</strong>.
                Las semanas de tu módulo están pausadas y retomamos clases el <strong class="text-sky-300">${returnDate}</strong>.
              </p>
            </div>
          </div>`;
      } else if (info?.upcomingVacation) {
        const v = info.upcomingVacation;
        vacBanner.classList.remove('hidden');
        vacBanner.innerHTML = `
          <div class="glass-panel rounded-2xl p-4 border border-sky-400/25 bg-sky-500/5 flex items-center gap-3">
            <div class="p-2 rounded-xl bg-sky-500/15 text-sky-300 shrink-0"><i data-lucide="calendar-clock" class="w-5 h-5"></i></div>
            <div class="text-xs sm:text-sm text-gray-300">
              <strong class="text-sky-300">Próximas vacaciones:</strong> ${LatexService.escapeAttr(v.title)} (${ModuleScheduleService.formatDateMX(v.start_date)} al ${ModuleScheduleService.formatDateMX(v.end_date)}). Las semanas se recorrerán automáticamente.
            </div>
          </div>`;
      } else {
        vacBanner.classList.add('hidden');
        vacBanner.innerHTML = '';
      }
    }

    // 2. Banner de módulo en curso y cuándo abre el examen
    if (progBanner) {
      if (info?.section && info?.progress && info.section.auto_unlock_enabled !== false) {
        const p = info.progress;
        const msg = p.isOnVacation
          ? `Avance pausado por vacaciones. Al regresar continuarás en la Semana ${p.week} de ${p.moduleWeeks}.`
          : (p.remainingWeeksInModule === 0
              ? `Estás en la última semana del Módulo ${p.module}. Su examen se habilitará automáticamente al concluir esta semana.`
              : `El examen del Módulo ${p.module} se habilitará automáticamente al terminar las ${p.moduleWeeks} semanas (faltan ${p.remainingWeeksInModule} sem.).`);
        progBanner.classList.remove('hidden');
        progBanner.innerHTML = `
          <div class="glass-panel rounded-2xl p-4 border border-brand-400/25 bg-brand-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="flex items-start sm:items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-brand-500/20 border border-brand-400/30 text-brand-300 flex items-center justify-center shrink-0">
                <i data-lucide="calendar-check-2" class="w-5 h-5"></i>
              </div>
              <div>
                <div class="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                  <span>Cursando Módulo ${p.module}</span>
                  <span class="px-2 py-0.5 rounded-md text-[11px] bg-brand-500/20 text-brand-300 border border-brand-400/25">Semana ${p.week} de ${p.moduleWeeks}</span>
                </div>
                <p class="text-xs text-gray-400 mt-0.5">${msg}</p>
              </div>
            </div>
            <div class="w-full sm:w-36 shrink-0">
              <div class="w-full bg-white/10 rounded-full h-2 overflow-hidden">
                <div class="bg-gradient-to-r from-brand-500 to-accent-pink h-2 rounded-full" style="width:${p.pct}%"></div>
              </div>
            </div>
          </div>`;
      } else {
        progBanner.classList.add('hidden');
        progBanner.innerHTML = '';
      }
    }
  }

  // ── Ranking / Leaderboard (filtrable por Mi sección / Global) ──
  async openLeaderboardModal() {
    const el = document.getElementById('leaderboard-modal-body');
    el.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:1rem;">Cargando...</p>';
    this.ui.openModal('modal-leaderboard');

    try {
      this.cachedLeaderboardRows = await this.api.request('GET', '/api/leaderboard');
      this.leaderboardScope = this.store.currentUser?.section ? 'section' : 'global';
      this.renderLeaderboardBody();
    } catch (e) {
      el.innerHTML = `<p style="color:var(--danger);padding:1rem;">${e.message}</p>`;
    }
  }

  setLeaderboardScope(scope) {
    this.leaderboardScope = scope;
    this.renderLeaderboardBody();
  }

  renderLeaderboardBody() {
    const el = document.getElementById('leaderboard-modal-body');
    if (!el) return;

    const mySection = this.store.currentUser?.section || '';
    const allRows = this.cachedLeaderboardRows || [];
    const rows = (this.leaderboardScope === 'section' && mySection)
      ? allRows.filter(r => r.section === mySection)
      : allRows;

    const tabsHtml = mySection ? `
      <div class="flex items-center gap-2 mb-4">
        <button class="flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${this.leaderboardScope === 'section' ? 'bg-brand-500 text-white' : 'bg-white/5 text-gray-400 hover:text-white'}" onclick="setLeaderboardScope('section')">
          <i data-lucide="users" class="w-3.5 h-3.5"></i> Mi sección (${LatexService.escapeAttr(mySection)})
        </button>
        <button class="flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${this.leaderboardScope === 'global' ? 'bg-brand-500 text-white' : 'bg-white/5 text-gray-400 hover:text-white'}" onclick="setLeaderboardScope('global')">
          <i data-lucide="globe" class="w-3.5 h-3.5"></i> Ranking global
        </button>
      </div>` : '';

    if (!rows.length) {
      el.innerHTML = tabsHtml + '<p style="color:var(--text-muted);text-align:center;padding:1.5rem;">Aún no hay datos para este ranking.</p>';
      this.ui.updateIcons(el);
      return;
    }

    el.innerHTML = tabsHtml + `
      <table style="width:100%;border-collapse:collapse;font-size:0.87rem;">
        <thead style="background:rgba(108,99,255,0.1);">
          <tr>
            <th style="padding:0.7rem;text-align:center;">#</th>
            <th style="padding:0.7rem 1rem;text-align:left;color:var(--text-muted);">Alumno</th>
            <th style="padding:0.7rem;text-align:center;color:var(--text-muted);">Promedio</th>
            <th style="padding:0.7rem;text-align:center;color:var(--text-muted);">Mejor</th>
            <th style="padding:0.7rem;text-align:center;color:var(--text-muted);">Intentos</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r, i) => {
            const isMe = r.email === this.store.currentUser?.email;
            const medal = i === 0
              ? '<i data-lucide="trophy" class="w-5 h-5 text-yellow-500 mx-auto"></i>'
              : i === 1
                ? '<i data-lucide="award" class="w-5 h-5 text-gray-400 mx-auto"></i>'
                : i === 2
                  ? '<i data-lucide="award" class="w-5 h-5 text-yellow-700 mx-auto"></i>'
                  : `<span class="text-gray-500 text-xs font-bold font-mono">#${i + 1}</span>`;
            return `<tr style="border-top:1px solid var(--card-border);${isMe ? 'background:rgba(108,99,255,0.08);' : ''}">
              <td style="padding:0.7rem;text-align:center;font-size:1rem;">${medal}</td>
              <td style="padding:0.7rem 1rem;">
                <strong>${r.name}${isMe ? ' <span style="color:var(--primary-light);font-size:0.75rem;">(tú)</span>' : ''}</strong>
                <br><span style="font-size:0.77rem;color:var(--text-muted);">${r.section || ''}</span>
              </td>
              <td style="padding:0.7rem;text-align:center;"><strong style="color:var(--secondary);">${r.avg_pct}%</strong></td>
              <td style="padding:0.7rem;text-align:center;">${r.best_pct}%</td>
              <td style="padding:0.7rem;text-align:center;color:var(--text-muted);">${r.attempts}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;
    this.ui.updateIcons(el);
  }
}
