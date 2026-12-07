// ============================================================
//  ModuleScheduleService — Calendario cíclico oficial (1→4→6→11→13→22→5→12→1), vacaciones y apertura al finalizar módulo
// ============================================================

export const MODULE_CYCLE_ORDER = [
  1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 5, 12
];

export const DEFAULT_MODULE_SCHEDULE = [
  { module_number: 1, title: 'Módulo 1', weeks: 3 },
  { module_number: 2, title: 'Módulo 2', weeks: 3 },
  { module_number: 3, title: 'Módulo 3', weeks: 5 },
  { module_number: 4, title: 'Módulo 4', weeks: 3 },
  { module_number: 6, title: 'Módulo 6', weeks: 3 },
  { module_number: 7, title: 'Módulo 7', weeks: 3 },
  { module_number: 8, title: 'Módulo 8', weeks: 4 },
  { module_number: 9, title: 'Módulo 9', weeks: 4 },
  { module_number: 10, title: 'Módulo 10', weeks: 3 },
  { module_number: 11, title: 'Módulo 11', weeks: 5 },
  { module_number: 13, title: 'Módulo 13', weeks: 3 },
  { module_number: 14, title: 'Módulo 14', weeks: 3 },
  { module_number: 15, title: 'Módulo 15', weeks: 5 },
  { module_number: 16, title: 'Módulo 16', weeks: 3 },
  { module_number: 17, title: 'Módulo 17', weeks: 3 },
  { module_number: 18, title: 'Módulo 18', weeks: 3 },
  { module_number: 19, title: 'Módulo 19', weeks: 5 },
  { module_number: 20, title: 'Módulo 20', weeks: 4 },
  { module_number: 21, title: 'Módulo 21', weeks: 3 },
  { module_number: 22, title: 'Módulo 22', weeks: 3 },
  { module_number: 5, title: 'Módulo 5', weeks: 5 },
  { module_number: 12, title: 'Módulo 12', weeks: 4 }
];

const MS_PER_DAY = 86400000;

export class ModuleScheduleService {
  /**
   * Extrae el número de módulo de un título ("Módulo 19", "Modulo 19", "MÓDULO: 5").
   */
  static extractModuleNumber(title) {
    if (!title) return null;
    const m = String(title).match(/m[oó]dulo\s*:?\s*(\d+)/i);
    return m ? parseInt(m[1], 10) : null;
  }

  /**
   * Normaliza un título para agrupar sin duplicados por acentos/mayúsculas ("Modulo 19" == "Módulo 19").
   */
  static normalizeGroupKey(title) {
    const modNum = this.extractModuleNumber(title);
    if (modNum !== null) return `Módulo ${modNum}`;
    return String(title || '').trim();
  }

  static buildWeeksMap(scheduleList) {
    const list = (Array.isArray(scheduleList) && scheduleList.length)
      ? scheduleList
      : DEFAULT_MODULE_SCHEDULE;
    const map = {};
    list.forEach(item => {
      map[Number(item.module_number)] = Math.max(1, Number(item.weeks) || 3);
    });
    return map;
  }

  static getMaxModule(scheduleList) {
    const list = (Array.isArray(scheduleList) && scheduleList.length)
      ? scheduleList
      : DEFAULT_MODULE_SCHEDULE;
    return Math.max(...list.map(m => Number(m.module_number) || 1), 22);
  }

  static getCycleOrder(scheduleList = null) {
    const base = [...MODULE_CYCLE_ORDER];
    if (Array.isArray(scheduleList) && scheduleList.length) {
      const seen = new Set(base);
      const extras = scheduleList
        .map(m => Number(m.module_number))
        .filter(n => Number.isFinite(n) && n >= 1 && !seen.has(n))
        .sort((a, b) => a - b);
      return [...base, ...extras];
    }
    return base;
  }

  static sortByCycleOrder(scheduleList) {
    const list = (Array.isArray(scheduleList) && scheduleList.length)
      ? scheduleList
      : DEFAULT_MODULE_SCHEDULE;
    const order = this.getCycleOrder(list);
    const posMap = new Map(order.map((num, idx) => [num, idx]));
    return [...list].sort((a, b) => {
      const pa = posMap.has(Number(a.module_number)) ? posMap.get(Number(a.module_number)) : 999 + Number(a.module_number);
      const pb = posMap.has(Number(b.module_number)) ? posMap.get(Number(b.module_number)) : 999 + Number(b.module_number);
      return pa - pb;
    });
  }

  static getTotalCycleWeeks(scheduleList) {
    const weeksMap = this.buildWeeksMap(scheduleList);
    const order = this.getCycleOrder(scheduleList);
    let total = 0;
    for (const m of order) {
      total += weeksMap[m] || 3;
    }
    return total;
  }

  static parseDateOnly(dateInput) {
    if (!dateInput) {
      const now = new Date();
      return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    }
    if (dateInput instanceof Date) {
      return Date.UTC(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate());
    }
    const str = String(dateInput).slice(0, 10);
    const parts = str.split('-').map(Number);
    if (parts.length === 3 && parts.every(n => !Number.isNaN(n))) {
      return Date.UTC(parts[0], parts[1] - 1, parts[2]);
    }
    const d = new Date(dateInput);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }

  static todayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  static formatDateMX(dateStr) {
    if (!dateStr) return '';
    const utc = this.parseDateOnly(dateStr);
    const d = new Date(utc);
    return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  static addDaysISO(dateStr, days) {
    const utc = this.parseDateOnly(dateStr) + days * MS_PER_DAY;
    return new Date(utc).toISOString().slice(0, 10);
  }

  static nextModule(mod, scheduleListOrMax = null) {
    const order = this.getCycleOrder(Array.isArray(scheduleListOrMax) ? scheduleListOrMax : null);
    const idx = order.indexOf(Number(mod));
    if (idx !== -1) return order[(idx + 1) % order.length];
    const maxModule = typeof scheduleListOrMax === 'number' ? scheduleListOrMax : order.length;
    return (Number(mod) % maxModule) + 1;
  }

  // ==================== VACACIONES ====================

  /**
   * Filtra los periodos de vacaciones aplicables a una sección (globales + propios de la sección).
   */
  static getApplicableVacations(vacations, sectionName) {
    if (!Array.isArray(vacations) || vacations.length === 0) return [];
    return vacations.filter(v =>
      v && v.start_date && v.end_date && (!v.section_name || v.section_name === sectionName)
    );
  }

  /**
   * Cuenta exactamente cuántos días dentro de [startUtc, endUtc) caen en vacaciones
   * (fusionando intervalos solapados para nunca restar dos veces el mismo día).
   */
  static countVacationDays(startUtc, endUtc, vacations = [], sectionName = '') {
    if (endUtc <= startUtc) return 0;
    const applicable = this.getApplicableVacations(vacations, sectionName);
    if (applicable.length === 0) return 0;

    // Convertir cada vacación inclusiva [start_date, end_date] al intervalo semiabierto [vStart, vEnd + 1 día)
    const intervals = applicable
      .map(v => [this.parseDateOnly(v.start_date), this.parseDateOnly(v.end_date) + MS_PER_DAY])
      .filter(([s, e]) => e > startUtc && s < endUtc)
      .map(([s, e]) => [Math.max(s, startUtc), Math.min(e, endUtc)])
      .sort((a, b) => a[0] - b[0]);

    if (intervals.length === 0) return 0;

    // Fusionar intervalos solapados
    const merged = [intervals[0]];
    for (let i = 1; i < intervals.length; i++) {
      const prev = merged[merged.length - 1];
      const curr = intervals[i];
      if (curr[0] <= prev[1]) {
        prev[1] = Math.max(prev[1], curr[1]);
      } else {
        merged.push(curr);
      }
    }

    const totalMs = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
    return Math.floor(totalMs / MS_PER_DAY);
  }

  /**
   * Devuelve el periodo de vacaciones ACTIVO hoy (start_date <= hoy <= end_date), o null si ya terminó.
   */
  static getActiveVacation(vacations = [], sectionName = '', nowDate = new Date()) {
    const nowUtc = this.parseDateOnly(nowDate);
    const applicable = this.getApplicableVacations(vacations, sectionName);
    return applicable.find(v => {
      const s = this.parseDateOnly(v.start_date);
      const e = this.parseDateOnly(v.end_date);
      return nowUtc >= s && nowUtc <= e;
    }) || null;
  }

  /**
   * Devuelve el próximo periodo de vacaciones si inicia dentro de `withinDays` días (para aviso previo).
   */
  static getUpcomingVacation(vacations = [], sectionName = '', nowDate = new Date(), withinDays = 7) {
    const nowUtc = this.parseDateOnly(nowDate);
    const limitUtc = nowUtc + withinDays * MS_PER_DAY;
    const applicable = this.getApplicableVacations(vacations, sectionName)
      .filter(v => {
        const s = this.parseDateOnly(v.start_date);
        return s > nowUtc && s <= limitUtc;
      })
      .sort((a, b) => this.parseDateOnly(a.start_date) - this.parseDateOnly(b.start_date));
    return applicable[0] || null;
  }

  // ==================== AVANCE SEMANAL Y DESBLOQUEO ====================

  /**
   * Calcula el módulo y semana EFECTIVOS de una sección en `nowDate`,
   * avanzando cíclicamente (1→4→6→11→13→22→5→12→1) cada 7 días hábiles y pausando en vacaciones.
   */
  static computeEffectiveProgress(section, scheduleList, nowDate = new Date(), vacations = []) {
    const weeksMap = this.buildWeeksMap(scheduleList);
    const order = this.getCycleOrder(scheduleList);
    const maxModule = this.getMaxModule(scheduleList);

    const rawMod = Number(section?.current_module) || 1;
    let mod = order.includes(rawMod) ? rawMod : Math.max(1, Math.min(maxModule, rawMod));
    let modWeeks = weeksMap[mod] || 3;
    let week = Math.max(1, Math.min(modWeeks, Number(section?.current_week) || 1));
    let weeksElapsed = 0;
    let modulesAdvanced = 0;
    let vacationDaysSkipped = 0;

    const sectionName = section?.name || '';
    const activeVacation = this.getActiveVacation(vacations, sectionName, nowDate);
    const isOnVacation = !!activeVacation;

    if (section?.auto_advance !== false && section?.week_started_at) {
      const startUtc = this.parseDateOnly(section.week_started_at);
      const nowUtc = this.parseDateOnly(nowDate);
      const rawDays = Math.max(0, Math.floor((nowUtc - startUtc) / MS_PER_DAY));
      vacationDaysSkipped = this.countVacationDays(startUtc, nowUtc, vacations, sectionName);
      const effectiveDays = Math.max(0, rawDays - vacationDaysSkipped);
      weeksElapsed = Math.floor(effectiveDays / 7);

      if (weeksElapsed > 0) {
        week += weeksElapsed;
        while (week > (weeksMap[mod] || 3)) {
          week -= (weeksMap[mod] || 3);
          mod = this.nextModule(mod, scheduleList);
          modulesAdvanced += 1;
        }
      }
    }

    modWeeks = weeksMap[mod] || 3;
    const remainingWeeksInModule = Math.max(0, modWeeks - week);
    const pct = Math.min(100, Math.round((week / modWeeks) * 100));

    return {
      module: mod,
      week,
      moduleWeeks: modWeeks,
      remainingWeeksInModule,
      weeksElapsed,
      modulesAdvanced,
      vacationDaysSkipped,
      isOnVacation,
      activeVacation,
      pct
    };
  }

  /**
   * Calcula los conjuntos de módulos desbloqueados para un alumno dentro de su sección:
   *  - examModules: módulos YA TERMINADOS acumulativamente desde `student.start_module` hasta antes del módulo actual (ciclo 1→4→6→11→13→22→5→12→1).
   *  - materialModules: todos los `examModules` + el módulo actualmente en curso.
   */
  static getUnlockedModuleSets(section, scheduleList, studentProfile = null, nowDate = new Date(), vacations = []) {
    const progress = this.computeEffectiveProgress(section, scheduleList, nowDate, vacations);
    const examModules = new Set();
    const materialModules = new Set();

    if (!section || section.auto_unlock_enabled === false) {
      return { examModules, materialModules, progress, startModule: null };
    }

    const order = this.getCycleOrder(scheduleList);
    const maxModule = this.getMaxModule(scheduleList);
    const currentMod = progress.module;
    const rawStart = Number(studentProfile?.start_module);
    const startModule = (rawStart >= 1 && rawStart <= maxModule) ? rawStart : currentMod;

    // Verificar ciclo completo descontando días de vacaciones desde section_joined_at
    const totalCycleWeeks = this.getTotalCycleWeeks(scheduleList);
    let completedFullCycle = false;
    if (studentProfile?.section_joined_at) {
      const joinedUtc = this.parseDateOnly(studentProfile.section_joined_at);
      const nowUtc = this.parseDateOnly(nowDate);
      const rawJoinedDays = Math.max(0, Math.floor((nowUtc - joinedUtc) / MS_PER_DAY));
      const vacJoinedDays = this.countVacationDays(joinedUtc, nowUtc, vacations, section.name || '');
      const weeksSinceJoin = Math.floor(Math.max(0, rawJoinedDays - vacJoinedDays) / 7);
      if (weeksSinceJoin >= totalCycleWeeks) {
        completedFullCycle = true;
      }
    }

    if (completedFullCycle) {
      for (const m of order) {
        examModules.add(m);
        materialModules.add(m);
      }
      return { examModules, materialModules, progress, startModule };
    }

    let cursor = startModule;
    let safety = 0;
    while (cursor !== currentMod && safety < order.length) {
      examModules.add(cursor);
      materialModules.add(cursor);
      cursor = this.nextModule(cursor, scheduleList);
      safety++;
    }

    materialModules.add(currentMod);

    return { examModules, materialModules, progress, startModule };
  }

  static isExamAutoUnlocked(title, section, scheduleList, studentProfile = null, nowDate = new Date(), vacations = []) {
    const modNum = this.extractModuleNumber(title);
    if (modNum === null) return false;
    const { examModules } = this.getUnlockedModuleSets(section, scheduleList, studentProfile, nowDate, vacations);
    return examModules.has(modNum);
  }

  static isMaterialAutoUnlocked(title, section, scheduleList, studentProfile = null, nowDate = new Date(), vacations = []) {
    const modNum = this.extractModuleNumber(title);
    if (modNum === null) return false;
    const { materialModules } = this.getUnlockedModuleSets(section, scheduleList, studentProfile, nowDate, vacations);
    return materialModules.has(modNum);
  }

  static isTitleAutoUnlocked(title, section, scheduleList, studentProfile = null, nowDate = new Date(), vacations = []) {
    return this.isExamAutoUnlocked(title, section, scheduleList, studentProfile, nowDate, vacations);
  }
}
