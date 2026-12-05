// ============================================================
//  StateStore — Estado centralizado de la aplicación
// ============================================================

import { DEFAULT_MODULE_SCHEDULE } from './ModuleScheduleService.js';

export class StateStore {
  constructor() {
    this.currentUser = null;
    this.currentToken = null;
    this.activeExam = null;
    this.examState = {};
    this.editingExamId = null;

    // Caches compartidos para paneles admin/contenido/ajustes
    this.cachedStudents = [];
    this.cachedExams = [];
    this.cachedAnnouncements = [];
    this.cachedMaterial = [];
    this.cachedTeachers = [];
    this.cachedSections = [];
    this.cachedVacations = [];
    this.cachedLessons = [];
    this.moduleSchedule = [...DEFAULT_MODULE_SCHEDULE];
    this.studentSectionInfo = null; // { section, progress, activeVacation, upcomingVacation } para vista alumno
  }

  setSession(token, user) {
    this.currentToken = token;
    this.currentUser = user;
    if (token) {
      sessionStorage.setItem('examapp_token', token);
    }
    if (user) {
      localStorage.setItem('currentUser', JSON.stringify(user));
    }
  }

  clearSession() {
    this.currentUser = null;
    this.currentToken = null;
    this.activeExam = null;
    this.examState = {};
    this.editingExamId = null;
    this.cachedStudents = [];
    this.cachedExams = [];
    this.cachedAnnouncements = [];
    this.cachedMaterial = [];
    this.cachedTeachers = [];
    this.cachedSections = [];
    this.cachedVacations = [];
    this.cachedLessons = [];
    this.studentSectionInfo = null;
    sessionStorage.removeItem('examapp_token');
    localStorage.removeItem('currentUser');
  }

  get isStudent() {
    return this.currentUser?.role === 'student';
  }

  get isSuperAdmin() {
    return this.currentUser?.role === 'superadmin';
  }
}
