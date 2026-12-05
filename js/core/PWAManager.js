// ============================================================
//  PWAManager — Registro de Service Worker e instalación de App
// ============================================================

export class PWAManager {
  constructor({ ui }) {
    this.ui = ui;
    this.deferredPrompt = null;
    this.isInstalled = false;
  }

  init() {
    this.isInstalled =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    this._registerServiceWorker();

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this._updateInstallButtonsVisibility();
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.isInstalled = true;
      this._updateInstallButtonsVisibility();
      this.ui.toast('ExamApp instalada en tu dispositivo.', 'success');
    });

    // En iOS Safari mostrar botón de guía de instalación si aún no está instalada
    this._updateInstallButtonsVisibility();
  }

  _registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    // Solo registrar en http/https (evitar errores en file://)
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') return;

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(err => {
        console.warn('Service Worker no registrado:', err.message);
      });
    });
  }

  _isIOS() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent || '');
  }

  _updateInstallButtonsVisibility() {
    const canInstallNative = !!this.deferredPrompt && !this.isInstalled;
    const canInstallIOS = this._isIOS() && !this.isInstalled;
    const show = canInstallNative || canInstallIOS;

    document.querySelectorAll('.pwa-install-btn').forEach(btn => {
      btn.classList.toggle('hidden', !show);
    });
  }

  async promptInstall() {
    if (this.isInstalled) {
      this.ui.toast('La aplicación ya está instalada.', 'info');
      return;
    }

    if (this.deferredPrompt) {
      this.deferredPrompt.prompt();
      const { outcome } = await this.deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        this.ui.toast('Instalando ExamApp...', 'success');
      }
      this.deferredPrompt = null;
      this._updateInstallButtonsVisibility();
      return;
    }

    if (this._isIOS()) {
      this.ui.openModal('modal-ios-install');
      return;
    }

    this.ui.toast('Usa el menú de tu navegador → "Instalar aplicación" o "Agregar a pantalla de inicio".', 'info');
  }
}
