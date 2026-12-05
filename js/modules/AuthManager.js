// ============================================================
//  AuthManager — Login, registro, recuperación, contraseña y sesión
// ============================================================

import { PASSWORD_RESET_REDIRECT_URL } from '../config/supabase.js';

export class AuthManager {
  constructor({ store, api, ui, onRouteUser, onLogoutCleanup }) {
    this.store = store;
    this.api = api;
    this.ui = ui;
    this.onRouteUser = onRouteUser;
    this.onLogoutCleanup = onLogoutCleanup;
    this.isRecoveryMode = false;
  }

  initListeners() {
    // Enter key en formularios de login/registro
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const loginForm = document.getElementById('form-login');
      const regForm = document.getElementById('form-register');
      if (loginForm && !loginForm.classList.contains('hidden')) {
        const authView = document.getElementById('view-auth');
        if (authView && !authView.classList.contains('hidden')) {
          this.handleLogin();
        }
      } else if (regForm && !regForm.classList.contains('hidden')) {
        const authView = document.getElementById('view-auth');
        if (authView && !authView.classList.contains('hidden')) {
          this.handleRegister();
        }
      }
    });
  }

  switchAuthTab(tab) {
    document.getElementById('tab-login')?.classList.toggle('active', tab === 'login');
    document.getElementById('tab-register')?.classList.toggle('active', tab === 'register');
    document.getElementById('form-login')?.classList.toggle('hidden', tab !== 'login');
    document.getElementById('form-register')?.classList.toggle('hidden', tab !== 'register');
    this.clearErrors();
  }

  clearErrors() {
    ['login-error', 'reg-error'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.classList.add('hidden');
        el.textContent = '';
      }
    });
  }

  showError(id, msg) {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = msg;
      el.classList.remove('hidden');
    }
  }

  async handleLogin() {
    const email = document.getElementById('login-email').value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;
    this.clearErrors();

    if (!email || !password) {
      return this.showError('login-error', 'Por favor llena todos los campos.');
    }

    try {
      const data = await this.api.request('POST', '/api/auth/login', { email, password });
      this.store.setSession(data.token, data.user);
      this.ui.toast('¡Bienvenido/a, ' + data.user.name + '!', 'success');
      this.onRouteUser();
    } catch (e) {
      this.showError('login-error', e.message);
    }
  }

  async handleRegister() {
    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim().toLowerCase();
    const password = document.getElementById('reg-password').value;
    this.clearErrors();

    if (!name || !email || !password) {
      return this.showError('reg-error', 'Por favor llena todos los campos.');
    }

    try {
      const data = await this.api.request('POST', '/api/auth/register', { name, email, password });
      this.store.setSession(data.token, data.user);
      this.ui.toast('¡Cuenta creada! Bienvenido/a, ' + name + '.', 'success');
      this.onRouteUser();
    } catch (e) {
      this.showError('reg-error', e.message);
    }
  }

  async handleForgotPassword() {
    const email = document.getElementById('forgot-pw-email').value.trim().toLowerCase();
    if (!email) {
      this.ui.toast('Por favor, ingresa tu correo electrónico.', 'error');
      return;
    }

    try {
      const { error } = await this.api.supabase.auth.resetPasswordForEmail(email, {
        redirectTo: PASSWORD_RESET_REDIRECT_URL
      });
      if (error) throw error;

      this.ui.toast(
        'Revisa tu bandeja de entrada y tu carpeta de spam. Te hemos enviado un enlace para recuperar tu contraseña.',
        'success'
      );
      this.ui.closeModal('modal-forgot-pw');
    } catch (err) {
      this.ui.toast(err.message, 'error');
    }
  }

  openChangePasswordModal(recovery = false) {
    this.isRecoveryMode = recovery === true;
    document.getElementById('pw-current').value = '';
    document.getElementById('pw-new').value = '';
    document.getElementById('pw-confirm').value = '';

    const currentPwContainer = document.getElementById('pw-current').parentElement;
    currentPwContainer.style.display = this.isRecoveryMode ? 'none' : 'block';

    this.ui.openModal('modal-change-pw');
  }

  async changePassword() {
    const current = document.getElementById('pw-current').value;
    const newPass = document.getElementById('pw-new').value;
    const confirmPw = document.getElementById('pw-confirm').value;

    if (!this.isRecoveryMode && !current) { this.ui.toast('Completa todos los campos.', 'error'); return; }
    if (!newPass || !confirmPw) { this.ui.toast('Completa todos los campos.', 'error'); return; }
    if (newPass !== confirmPw) { this.ui.toast('Las contraseñas nuevas no coinciden.', 'error'); return; }
    if (newPass.length < 6) { this.ui.toast('La nueva contraseña debe tener al menos 6 caracteres.', 'error'); return; }

    try {
      if (this.isRecoveryMode) {
        const { error } = await this.api.supabase.auth.updateUser({ password: newPass });
        if (error) throw error;
        this.ui.toast('Contraseña recuperada y cambiada exitosamente.', 'success');
        this.isRecoveryMode = false;
      } else {
        await this.api.request('PUT', '/api/auth/password', { current, newPass });
        this.ui.toast('Contraseña cambiada exitosamente.', 'success');
      }
      this.ui.closeModal('modal-change-pw');
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  async logout() {
    if (typeof this.onLogoutCleanup === 'function') {
      this.onLogoutCleanup();
    }
    this.store.clearSession();
    try {
      await this.api.supabase.auth.signOut();
    } catch (e) {
      console.error(e);
    }

    ['login-email', 'login-password', 'reg-name', 'reg-email', 'reg-password'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    this.clearErrors();
    this.ui.showView('auth');
    this.ui.toast('Sesión cerrada.', 'info');
  }

  async initSession() {
    try {
      this.api.supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          this.isRecoveryMode = true;
          if (session) {
            this.store.currentToken = session.access_token;
            sessionStorage.setItem('examapp_token', session.access_token);
          }
          this.openChangePasswordModal(true);
        }
      });

      const { data: { session } } = await this.api.supabase.auth.getSession();
      if (session) {
        this.store.currentToken = session.access_token;
        sessionStorage.setItem('examapp_token', session.access_token);
        this.store.currentUser = await this.api.request('GET', '/api/auth/me');
        localStorage.setItem('currentUser', JSON.stringify(this.store.currentUser));
        this.onRouteUser();
        return;
      }
    } catch {
      this.store.currentToken = null;
      sessionStorage.removeItem('examapp_token');
    }

    // Fallback: si no hay sesión activa en Supabase, mostrar pantalla de auth
    this.ui.showView('auth');
  }
}
