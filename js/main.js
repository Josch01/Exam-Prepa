// ============================================================
//  ExamApp — main.js (Orquestador principal y punto de entrada)
// ============================================================

import { StateStore } from './core/StateStore.js';
import { ApiService } from './core/ApiService.js';
import { UIManager } from './core/UIManager.js';
import { LatexService } from './core/LatexService.js';
import { ExamSecurityGuard } from './core/ExamSecurityGuard.js';
import { PWAManager } from './core/PWAManager.js';

import { AuthManager } from './modules/AuthManager.js';
import { ContentManager } from './modules/ContentManager.js';
import { StudentDashboard } from './modules/StudentDashboard.js';
import { ExamEngine } from './modules/ExamEngine.js';
import { AnalyticsManager } from './modules/AnalyticsManager.js';
import { MessagingManager } from './modules/MessagingManager.js';
import { LiveQuizManager } from './modules/LiveQuizManager.js';
import { AdminDashboard } from './modules/AdminDashboard.js';
import { ExamEditorManager } from './modules/ExamEditorManager.js';
import { SettingsManager } from './modules/SettingsManager.js';
import { LessonStudioManager } from './modules/LessonStudioManager.js';
import { StudentLessonsManager } from './modules/StudentLessonsManager.js';

export class ExamApp {
  constructor() {
    // 1. Capa núcleo
    this.store = new StateStore();
    this.ui = new UIManager();
    this.api = new ApiService(this.store);
    this.security = new ExamSecurityGuard({ store: this.store, ui: this.ui });
    this.pwa = new PWAManager({ ui: this.ui });

    // 2. Módulos de dominio
    this.content = new ContentManager({
      store: this.store,
      api: this.api,
      ui: this.ui
    });

    this.studentLessons = new StudentLessonsManager({
      store: this.store,
      api: this.api,
      ui: this.ui
    });

    this.lessonStudio = new LessonStudioManager({
      store: this.store,
      api: this.api,
      ui: this.ui
    });

    this.student = new StudentDashboard({
      store: this.store,
      api: this.api,
      ui: this.ui,
      content: this.content,
      lessons: this.studentLessons
    });

    this.examEngine = new ExamEngine({
      store: this.store,
      api: this.api,
      ui: this.ui,
      security: this.security
    });

    this.analytics = new AnalyticsManager({
      api: this.api,
      ui: this.ui
    });

    this.messaging = new MessagingManager({
      store: this.store,
      api: this.api,
      ui: this.ui
    });

    this.liveQuiz = new LiveQuizManager({
      store: this.store,
      api: this.api,
      ui: this.ui,
      security: this.security
    });

    this.settings = new SettingsManager({
      store: this.store,
      api: this.api,
      ui: this.ui,
      onSectionsChanged: () => {
        this.admin.populateSectionFilter();
        this.admin.applyStudentFilters();
      }
    });

    this.admin = new AdminDashboard({
      store: this.store,
      api: this.api,
      ui: this.ui,
      analytics: this.analytics,
      content: this.content,
      messaging: this.messaging,
      liveQuiz: this.liveQuiz,
      settings: this.settings,
      lessonStudio: this.lessonStudio
    });

    this.editor = new ExamEditorManager({
      store: this.store,
      api: this.api,
      ui: this.ui,
      onSaved: () => this.admin.render()
    });

    this.auth = new AuthManager({
      store: this.store,
      api: this.api,
      ui: this.ui,
      onRouteUser: () => this.routeUser(),
      onLogoutCleanup: () => {
        this.messaging.stopPolling();
        this.examEngine.stopTimer();
        this.security.disable();
      }
    });

    // Re-renderizar analíticas al cambiar tema si la vista admin está activa
    this.ui.onThemeChanged = () => {
      const adminView = document.getElementById('view-admin');
      if (adminView && !adminView.classList.contains('hidden')) {
        this.analytics.render();
      }
      const studioEl = document.getElementById('lesson-studio-container');
      if (studioEl && !studioEl.classList.contains('hidden')) {
        this.lessonStudio.onInput(true);
      }
      const readerEl = document.getElementById('view-lesson-reader');
      if (readerEl && !readerEl.classList.contains('hidden') && this.studentLessons.currentLessonId) {
        this.studentLessons.openLesson(this.studentLessons.currentLessonId);
      }
    };
  }

  routeUser() {
    this.security.disable();
    const user = this.store.currentUser;
    if (!user) {
      this.ui.showView('auth');
      return;
    }
    if (user.role === 'student') {
      this.student.render();
      this.ui.showView('student');
    } else {
      this.admin.render();
      this.ui.showView('admin');
    }
  }

  goHome() {
    this.examEngine.stopTimer();
    this.security.disable();
    if (!this.store.currentUser) {
      this.ui.showView('auth');
      return;
    }
    this.routeUser();
  }

  /**
   * Expone los handlers necesarios en `window` para compatibilidad total con
   * los atributos inline (`onclick`, `onchange`, `oninput`, `onscroll`) del HTML.
   */
  registerGlobals() {
    const bindings = {
      // Router, UI y PWA
      showView: (id) => this.ui.showView(id),
      goView: (id) => this.ui.goView(id),
      goHome: () => this.goHome(),
      openModal: (id) => this.ui.openModal(id),
      closeModal: (id) => this.ui.closeModal(id),
      openLightbox: (url) => this.ui.openLightbox(url),
      toggleDropdown: (id) => this.ui.toggleDropdown(id),
      toggleTheme: () => this.ui.toggleTheme(),
      setAppTheme: (id) => this.ui.setTheme(id),
      pickCustomOption: (selectId, index) => this.ui.pickCustomOption(selectId, index),
      updateIcons: () => this.ui.updateIcons(),
      fixDriveUrl: (url) => LatexService.fixDriveUrl(url),
      installPWA: () => this.pwa.promptInstall(),

      // Auth
      switchAuthTab: (tab) => this.auth.switchAuthTab(tab),
      handleLogin: () => this.auth.handleLogin(),
      handleRegister: () => this.auth.handleRegister(),
      handleForgotPassword: () => this.auth.handleForgotPassword(),
      openChangePasswordModal: (recovery) => this.auth.openChangePasswordModal(recovery),
      changePassword: () => this.auth.changePassword(),
      logout: () => this.auth.logout(),

      // Vista Alumno y Lecciones del alumno
      toggleExamGroup: (gIdx) => this.student.toggleExamGroup(gIdx),
      setStudentMobileTab: (tab) => this.student.setMobileTab(tab),
      openMobileLiveQuizTab: () => this.liveQuiz.showStudentLiveSection(),
      lockedMsg: () => this.student.lockedMsg(),
      openHistoryModal: () => this.student.openHistoryModal(),
      openLeaderboardModal: () => this.student.openLeaderboardModal(),
      setLeaderboardScope: (scope) => this.student.setLeaderboardScope(scope),
      toggleLessonModuleGroup: (gIdx) => this.studentLessons.toggleModuleGroup(gIdx),
      openStudentLesson: (id) => this.studentLessons.openLesson(id),
      closeStudentLessonReader: () => this.studentLessons.closeLessonReader(),
      toggleMarkLessonRead: () => this.studentLessons.toggleMarkAsRead(),

      // Lecciones Studio (Profesor)
      applyLessonsFilter: () => this.lessonStudio.applyFilter(),
      openNewLessonStudio: () => this.lessonStudio.openNewLessonStudio(),
      openEditLessonStudio: (id) => this.lessonStudio.openEditLessonStudio(id),
      closeLessonStudio: () => this.lessonStudio.closeStudio(),
      setStudioPreviewDevice: (mode) => this.lessonStudio.setPreviewDevice(mode),
      studioOnInput: () => this.lessonStudio.onInput(),
      studioOnScroll: () => this.lessonStudio.onScroll(),
      studioInsertSnippet: (key) => this.lessonStudio.insertSnippet(key),
      openStudioDriveMediaModal: () => this.lessonStudio.openDriveMediaModal(),
      previewStudioDriveMedia: () => this.lessonStudio.previewDriveMediaConversion(),
      insertStudioDriveMedia: () => this.lessonStudio.insertDriveMediaBlock(),
      toggleStudioPromptMenu: (e) => this.lessonStudio.togglePromptMenu(e),
      copyStudioMasterPrompt: (area) => this.lessonStudio.copyMasterPrompt(area),
      saveStudioLesson: () => this.lessonStudio.saveLesson(),
      deleteLesson: (id) => this.lessonStudio.deleteLesson(id),

      // Motor de Examen
      startExam: (examId) => this.examEngine.startExam(examId),
      selectOption: (idx) => this.examEngine.selectOption(idx),
      nextQuestion: () => this.examEngine.nextQuestion(),
      skipQuestion: () => this.examEngine.skipQuestion(),
      retakeExam: () => this.examEngine.retakeExam(),
      toggleReview: () => this.examEngine.toggleReview(),

      // Admin Dashboard y Analíticas
      renderAdmin: () => this.admin.render(),
      showPanel: (name) => this.admin.showPanel(name),
      openAdminContentHub: () => this.admin.openContentHub(),
      toggleAdminSidebar: () => this.admin.toggleSidebar(),
      toggleSidebarGroup: (id) => this.admin.toggleSidebarGroup(id),
      applyStudentFilters: () => this.admin.applyStudentFilters(),
      filterUnassignedStudents: () => this.admin.filterUnassignedStudents(),
      applyExamsFilter: () => this.admin.applyExamsFilter(),
      quickTogglePerm: (email, examId, value) => this.admin.quickTogglePerm(email, examId, value),
      toggleModulePerm: (email, examIds, grant) => this.admin.toggleModulePerm(email, examIds, grant),
      quickChangeSection: (email, section) => this.admin.quickChangeSection(email, section),
      changeRole: (email, role) => this.admin.changeRole(email, role),
      deleteStudent: (email) => this.admin.deleteStudent(email),
      deleteExam: (examId) => this.admin.deleteExam(examId),
      openEditStudent: (email) => this.admin.openEditStudent(email),
      saveStudentEdit: () => this.admin.saveStudentEdit(),
      exportCSV: () => this.admin.exportCSV(),
      renderAnalytics: () => this.analytics.render(),

      // Ajustes, Secciones Oficiales y Calendario de Módulos
      switchSettingsTab: (tab) => this.settings.switchTab(tab),
      setSettingsTeacherFilter: (val) => this.settings.setTeacherFilter(val),
      openCreateSectionModal: () => this.settings.openCreateSectionModal(),
      openEditSectionModal: (id) => this.settings.openEditSectionModal(id),
      onModalSectionModuleChange: () => this.settings.onModalSectionModuleChange(),
      saveSectionModal: () => this.settings.saveSectionModal(),
      deleteSection: (id) => this.settings.deleteSection(id),
      onSectionModuleChange: (id) => this.settings.onSectionModuleChange(id),
      saveSectionProgress: (id) => this.settings.saveSectionProgress(id),
      openExportStudentsModal: (id) => this.settings.openExportStudentsModal(id),
      updateExportStartPreview: () => this.settings.updateExportStartPreview(),
      renderExportStudentsList: () => this.settings.renderExportStudentsList(),
      toggleExportStudent: (email, checked) => this.settings.toggleExportStudent(email, checked),
      toggleExportSelectAllVisible: (checked) => this.settings.toggleExportSelectAllVisible(checked),
      saveExportStudents: () => this.settings.saveExportStudents(),
      setVacationWeeksShortcut: (w) => this.settings.setVacationWeeksShortcut(w),
      saveVacation: () => this.settings.saveVacation(),
      deleteVacation: (id) => this.settings.deleteVacation(id),
      saveModuleSchedule: () => this.settings.saveModuleSchedule(),

      // Editor Académico LaTeX e Importador
      openCreateExamModal: (qs) => this.editor.openCreateExamModal(qs),
      openEditExamModal: (examId) => this.editor.openEditExamModal(examId),
      editorClose: () => this.editor.close(),
      editorToggleFileMenu: (e) => this.editor.toggleFileMenu(e),
      editorNewExam: () => this.editor.newExam(),
      editorOpenLoadModal: () => this.editor.openLoadModal(),
      editorLoadExam: (examId) => this.editor.loadExam(examId),
      editorLoadTemplate: (type) => this.editor.loadTemplate(type),
      editorInsert: (snippet) => this.editor.insertSnippet(snippet),
      editorOnScroll: () => this.editor.onScroll(),
      editorOnInput: () => this.editor.onInput(),
      editorSaveExam: () => this.editor.saveEditorExam(),
      openLatexModal: () => this.editor.openLatexModal(),
      updateLatexPreview: () => this.editor.updateLatexPreview(),
      importLatex: () => this.editor.importLatex(),
      addQuestionBlock: (data) => this.editor.addQuestionBlock(data),
      updateManualQPreview: (idx) => this.editor.updateManualQPreview(idx),
      removeQuestion: (idx) => this.editor.removeQuestion(idx),
      saveExam: () => this.editor.saveManualExam(),

      // Anuncios y Material de Estudio
      openAddAnnouncementModal: () => this.content.openAddAnnouncementModal(),
      openEditAnnouncementModal: (id) => this.content.openEditAnnouncementModal(id),
      saveAnnouncement: () => this.content.saveAnnouncement(),
      deleteAnnouncement: (id) => this.content.deleteAnnouncement(id),
      toggleMaterialGroup: (i) => this.content.toggleMaterialGroup(i),
      openAddMaterialModal: () => this.content.openAddMaterialModal(),
      openEditMaterialModal: (id) => this.content.openEditMaterialModal(id),
      applyMaterialFilter: () => this.content.applyMaterialFilter(),
      saveMaterial: () => this.content.saveMaterial(),
      deleteMaterial: (id) => this.content.deleteMaterial(id),

      // Mensajería
      openComposeModal: () => this.messaging.openComposeModal(),
      setComposeMode: (mode) => this.messaging.setComposeMode(mode),
      sendMessage: () => this.messaging.sendMessage(),
      setInboxView: (view) => this.messaging.setInboxView(view),
      loadInbox: () => this.messaging.loadInbox(),
      onMsgCheckChange: () => this.messaging.onMsgCheckChange(),
      toggleSelectAll: (checked) => this.messaging.toggleSelectAll(checked),
      deleteSelectedMessages: () => this.messaging.deleteSelectedMessages(),
      archiveSelectedMessages: (archive) => this.messaging.archiveSelectedMessages(archive),
      deleteMessage: (id) => this.messaging.deleteMessage(id),
      archiveMessage: (id, archive) => this.messaging.archiveMessage(id, archive),
      emptyInbox: () => this.messaging.emptyInbox(),
      viewMessage: (id, fromName, fromSection, subject, body, date) =>
        this.messaging.viewMessage(id, fromName, fromSection, subject, body, date),

      // Quiz en Vivo
      initLivePanel: () => this.liveQuiz.initPanel(),
      lqPreviewQuestions: () => this.liveQuiz.previewQuestions(),
      lqStartSession: () => this.liveQuiz.startSession(),
      lqCancelSession: () => this.liveQuiz.cancelSession(),
      lqBeginQuiz: () => this.liveQuiz.beginQuiz(),
      lqNextQuestion: () => this.liveQuiz.nextQuestion(),
      lqAbortQuiz: () => this.liveQuiz.abortQuiz(),
      lqReset: () => this.liveQuiz.reset(),
      showStudentLiveSection: () => this.liveQuiz.showStudentLiveSection(),
      slqCloseModal: () => this.liveQuiz.closeStudentModal(),
      slqJoin: () => this.liveQuiz.studentJoin(),
      slqAnswer: (idx) => this.liveQuiz.studentAnswer(idx),
      slqExit: () => this.liveQuiz.studentExit()
    };

    Object.assign(window, bindings);
    window.examApp = this;
  }

  async start() {
    this.registerGlobals();
    this.ui.applySavedTheme();
    this.ui.initGlobalListeners();
    this.auth.initListeners();
    this.editor.initListeners();
    this.pwa.init();

    // Cerrar menú de Prompt Maestro del Lesson Studio al hacer clic fuera
    document.addEventListener('click', (e) => {
      const menu = document.getElementById('studio-prompt-menu');
      const btn = document.getElementById('studio-prompt-btn');
      if (menu && !menu.contains(e.target) && btn && !btn.contains(e.target)) {
        menu.classList.add('hidden');
      }
    });

    if (typeof window.AOS !== 'undefined') {
      window.AOS.init({ once: true, duration: 800 });
    }
    this.ui.updateIcons();

    await this.auth.initSession();
  }
}

// Punto de entrada
const app = new ExamApp();

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => app.start());
} else {
  app.start();
}
