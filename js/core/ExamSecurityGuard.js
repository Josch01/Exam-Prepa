// ============================================================
//  ExamSecurityGuard — Protección anti-capturas, copia y cambio de pantalla
// ============================================================

export class ExamSecurityGuard {
  constructor({ store, ui }) {
    this.store = store;
    this.ui = ui;
    this.active = false;
    this.incidents = 0;
    this.watermarkEl = null;
    this.curtainEl = null;
    this.boundHandlers = {};
  }

  /**
   * Activa la protección (solo para alumnos, nunca bloquea a profesores).
   */
  enable() {
    if (this.active) return;
    if (!this.store.isStudent) return;

    this.active = true;
    this.incidents = 0;
    document.body.classList.add('exam-protected');

    this._createWatermark();
    this._createPrivacyCurtain();
    this._attachListeners();
  }

  disable() {
    if (!this.active) return;
    this.active = false;
    document.body.classList.remove('exam-protected');

    this._detachListeners();
    this.watermarkEl?.remove();
    this.curtainEl?.remove();
    this.watermarkEl = null;
    this.curtainEl = null;
  }

  _createWatermark() {
    this.watermarkEl?.remove();
    const u = this.store.currentUser || {};
    const stamp = `${u.name || 'Alumno'} · ${u.email || ''} · ${u.section || 'Sin sección'}`;
    const timeStr = new Date().toLocaleDateString('es-MX');
    const text = `${stamp} · ${timeStr}`;

    const el = document.createElement('div');
    el.id = 'exam-security-watermark';
    el.className = 'exam-watermark-overlay';
    el.setAttribute('aria-hidden', 'true');

    // Repetir marca de agua diagonal sutil en toda la pantalla (imposible de recortar)
    const tiles = Array.from({ length: 18 }, () =>
      `<span class="exam-watermark-tile">${text}</span>`
    ).join('');
    el.innerHTML = tiles;
    document.body.appendChild(el);
    this.watermarkEl = el;
  }

  _createPrivacyCurtain() {
    this.curtainEl?.remove();
    const el = document.createElement('div');
    el.id = 'exam-privacy-curtain';
    el.className = 'exam-privacy-curtain hidden';
    el.innerHTML = `
      <div class="glass-card p-8 rounded-3xl border border-red-500/30 max-w-md text-center shadow-2xl">
        <div class="w-16 h-16 rounded-2xl bg-red-500/20 text-red-400 flex items-center justify-center mx-auto mb-4">
          <i data-lucide="shield-alert" class="w-8 h-8"></i>
        </div>
        <h3 class="text-xl font-outfit font-bold text-white mb-2">Contenido Protegido</h3>
        <p class="text-sm text-gray-300 mb-5">Por seguridad, el examen se oculta al cambiar de app, abrir notificaciones o intentar capturar la pantalla.</p>
        <button type="button" id="btn-resume-exam-curtain" class="px-6 py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-brand-400 text-white font-bold text-sm shadow-lg">
          Volver al examen
        </button>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('#btn-resume-exam-curtain')?.addEventListener('click', () => this._hideCurtain());
    this.ui.updateIcons(el);
    this.curtainEl = el;
  }

  _showCurtain(reason) {
    if (!this.active || !this.curtainEl) return;
    this.incidents++;
    this.curtainEl.classList.remove('hidden');
    if (reason) {
      this.ui.toast(`${reason} (Aviso #${this.incidents})`, 'warning');
    }
  }

  _hideCurtain() {
    if (!this.curtainEl) return;
    this.curtainEl.classList.add('hidden');
  }

  _attachListeners() {
    this.boundHandlers.visibility = () => {
      if (document.hidden) {
        this._showCurtain('Saliste de la pantalla del examen');
      }
    };

    this.boundHandlers.blur = () => {
      this._showCurtain('Pantalla protegida al perder foco');
    };

    this.boundHandlers.contextmenu = (e) => {
      e.preventDefault();
      return false;
    };

    this.boundHandlers.copy = (e) => {
      e.preventDefault();
      this.ui.toast('Copiar contenido está deshabilitado durante el examen.', 'warning');
      return false;
    };

    this.boundHandlers.dragstart = (e) => {
      e.preventDefault();
      return false;
    };

    this.boundHandlers.touchstart = (e) => {
      if (e.touches && e.touches.length >= 3) {
        e.preventDefault();
        this._showCurtain('Gesto de captura (3 dedos) detectado');
      }
    };

    this.boundHandlers.touchmove = (e) => {
      if (e.touches && e.touches.length >= 3) {
        e.preventDefault();
        this._showCurtain('Gesto de captura (3 dedos) detectado');
      }
    };

    this.boundHandlers.keydown = (e) => {
      const key = (e.key || '').toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const isVolumeOrPowerKey =
        ['audiovolumedown', 'volumedown', 'audiovolumeup', 'volumeup', 'power', 'snapshot', 'sysrq'].includes(key) ||
        [174, 175, 182, 183].includes(e.keyCode);

      // PrintScreen / Snipping shortcuts / macOS screenshots / Volume+Power keys (cuando el navegador los expone)
      if (
        e.key === 'PrintScreen' ||
        isVolumeOrPowerKey ||
        (e.metaKey && e.shiftKey && ['3', '4', '5', 's'].includes(key)) ||
        (ctrlOrMeta && ['p', 's', 'c', 'x', 'u'].includes(key)) ||
        e.key === 'F12' ||
        (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key))
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('').catch(() => {});
        }
        this._showCurtain(isVolumeOrPowerKey
          ? 'Intento de captura con botones físicos detectado'
          : 'Captura o copia bloqueada durante el examen');
        return false;
      }
    };

    this.boundHandlers.keyup = (e) => {
      const key = (e.key || '').toLowerCase();
      if (
        e.key === 'PrintScreen' ||
        ['audiovolumedown', 'volumedown', 'power', 'snapshot', 'sysrq'].includes(key)
      ) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('').catch(() => {});
        }
        this._showCurtain('Captura de pantalla detectada y bloqueada');
      }
    };

    document.addEventListener('visibilitychange', this.boundHandlers.visibility);
    window.addEventListener('blur', this.boundHandlers.blur);
    document.addEventListener('contextmenu', this.boundHandlers.contextmenu);
    document.addEventListener('copy', this.boundHandlers.copy);
    document.addEventListener('cut', this.boundHandlers.copy);
    document.addEventListener('dragstart', this.boundHandlers.dragstart);
    document.addEventListener('touchstart', this.boundHandlers.touchstart, { passive: false, capture: true });
    document.addEventListener('touchmove', this.boundHandlers.touchmove, { passive: false, capture: true });
    document.addEventListener('keydown', this.boundHandlers.keydown, true);
    document.addEventListener('keyup', this.boundHandlers.keyup, true);
  }

  _detachListeners() {
    document.removeEventListener('visibilitychange', this.boundHandlers.visibility);
    window.removeEventListener('blur', this.boundHandlers.blur);
    document.removeEventListener('contextmenu', this.boundHandlers.contextmenu);
    document.removeEventListener('copy', this.boundHandlers.copy);
    document.removeEventListener('cut', this.boundHandlers.copy);
    document.removeEventListener('dragstart', this.boundHandlers.dragstart);
    document.removeEventListener('touchstart', this.boundHandlers.touchstart, { capture: true });
    document.removeEventListener('touchmove', this.boundHandlers.touchmove, { capture: true });
    document.removeEventListener('keydown', this.boundHandlers.keydown, true);
    document.removeEventListener('keyup', this.boundHandlers.keyup, true);
  }
}
