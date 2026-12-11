// ============================================================
//  UIManager — Vistas, modales, toasts, selector multi-tema, dropdowns y selects
// ============================================================

export const EXAMAPP_THEMES = [
  // Temas Claros (Alto contraste WCAG AA/AAA)
  {
    id: 'light',
    mode: 'light',
    name: 'Cristal Claro',
    subtitle: 'Limpio, nítido e índigo',
    bg: '#f4f6fb',
    card: '#ffffff',
    accent: '#4f46e5',
    text: '#0f172a',
    themeColor: '#4f46e5'
  },
  {
    id: 'paper',
    mode: 'light',
    name: 'Papel Sepia',
    subtitle: 'Cálido para lectura larga',
    bg: '#f5efe4',
    card: '#fffdf8',
    accent: '#b45309',
    text: '#29221a',
    themeColor: '#b45309'
  },
  {
    id: 'sage',
    mode: 'light',
    name: 'Menta Académica',
    subtitle: 'Fresco y relajante',
    bg: '#edf6f2',
    card: '#ffffff',
    accent: '#0f766e',
    text: '#0f2922',
    themeColor: '#0f766e'
  },
  {
    id: 'rose',
    mode: 'light',
    name: 'Lavanda Suave',
    subtitle: 'Elegante ciruela y rosa',
    bg: '#f8f2fa',
    card: '#ffffff',
    accent: '#7e22ce',
    text: '#1f1629',
    themeColor: '#7e22ce'
  },
  // Temas Oscuros
  {
    id: 'dark',
    mode: 'dark',
    name: 'Medianoche',
    subtitle: 'Oscuro clásico violeta',
    bg: '#0f1221',
    card: '#1a1f35',
    accent: '#9b87f5',
    text: '#f1f5f9',
    themeColor: '#7E69AB'
  },
  {
    id: 'ocean',
    mode: 'dark',
    name: 'Océano Profundo',
    subtitle: 'Azul nocturno y cian',
    bg: '#081322',
    card: '#10243d',
    accent: '#38bdf8',
    text: '#e6f1ff',
    themeColor: '#0284c7'
  },
  {
    id: 'forest',
    mode: 'dark',
    name: 'Bosque Esmeralda',
    subtitle: 'Verde oscuro y menta',
    bg: '#091915',
    card: '#112b24',
    accent: '#34d399',
    text: '#e6f7f1',
    themeColor: '#059669'
  },
  {
    id: 'sunset',
    mode: 'dark',
    name: 'Atardecer Ámbar',
    subtitle: 'Oscuro cálido y coral',
    bg: '#1a1114',
    card: '#2a1b20',
    accent: '#fb923c',
    text: '#fff1eb',
    themeColor: '#ea580c'
  }
];

export class UIManager {
  constructor() {
    this.onThemeChanged = null;
    this.customSelectSyncers = {};
  }

  initGlobalListeners() {
    // Cerrar dropdowns del navbar al hacer clic fuera
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.group')) {
        document.querySelectorAll('[id^="drop-"]').forEach(el => {
          if (!el.classList.contains('hidden')) {
            el.classList.add('hidden');
            const icon = document.getElementById('icon-' + el.id);
            if (icon) icon.classList.remove('rotate-180');
          }
        });
      }

      // Cerrar selects personalizados al hacer clic fuera
      document.querySelectorAll('.custom-select-options').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.custom-select-trigger i').forEach(el => el.classList.remove('rotate-180'));
      document.querySelectorAll('.custom-select-container').forEach(el => { el.style.zIndex = '40'; });

      // Cerrar modal al hacer clic en overlay
      if (e.target.classList.contains('modal-overlay')) {
        e.target.classList.add('hidden');
        document.body.style.overflow = '';
      }
    });
  }

  updateIcons(root = undefined) {
    if (typeof window.lucide !== 'undefined') {
      if (root) window.lucide.createIcons({ root });
      else window.lucide.createIcons();
    }
  }

  // ── Router de vistas ──
  showView(id) {
    document.querySelectorAll('.view').forEach(v => {
      v.classList.remove('active');
      v.classList.add('hidden');
    });
    const el = document.getElementById('view-' + id);
    if (el) {
      el.classList.remove('hidden');
      el.classList.add('active');
    }
  }

  goView(id) {
    const cleanId = id.startsWith('view-') ? id.replace('view-', '') : id;
    this.showView(cleanId);
  }

  // ── Modales & Lightbox ──
  openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('hidden');
    document.body.style.overflow = '';
  }

  openLightbox(url) {
    const img = document.getElementById('lightbox-img');
    if (img) img.src = url;
    this.openModal('modal-lightbox');
  }

  // ── Notificaciones Toast ──
  toast(msg, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const icons = {
      success: '<i data-lucide="check-circle" class="icon-md" style="color:var(--secondary)"></i>',
      error: '<i data-lucide="x-circle" class="icon-md" style="color:var(--danger)"></i>',
      info: '<i data-lucide="info" class="icon-md" style="color:var(--primary)"></i>',
      warning: '<i data-lucide="alert-triangle" class="icon-md" style="color:#eab308"></i>'
    };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<span>${icons[type] || icons.info}</span><span>${msg}</span>`;
    container.appendChild(el);
    this.updateIcons(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(120%)';
      el.style.transition = 'all 0.4s ease';
      setTimeout(() => el.remove(), 400);
    }, 3000);
  }

  // ── Dropdowns Navbar ──
  toggleDropdown(id) {
    const dropdown = document.getElementById(id);
    const icon = document.getElementById('icon-' + id);
    if (!dropdown) return;

    document.querySelectorAll('[id^="drop-"]').forEach(el => {
      if (el.id !== id && !el.classList.contains('hidden')) {
        el.classList.add('hidden');
        const otherIcon = document.getElementById('icon-' + el.id);
        if (otherIcon) otherIcon.classList.remove('rotate-180');
      }
    });

    dropdown.classList.toggle('hidden');
    if (icon) icon.classList.toggle('rotate-180');
  }

  // ── Custom Select Component ──
  initCustomSelect(selectId) {
    const select = document.getElementById(selectId);
    const container = document.getElementById('container-' + selectId);
    if (!select || !container) return;

    let trigger = document.getElementById(selectId + '-trigger');
    if (!trigger) {
      trigger = document.createElement('div');
      trigger.className = 'custom-select-trigger w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm';
      trigger.id = selectId + '-trigger';
      container.appendChild(trigger);
    }

    trigger.innerHTML = `<span id="${selectId}-label" class="pointer-events-none text-xs sm:text-sm truncate mr-2">${select.options[select.selectedIndex]?.text || ''}</span> <i data-lucide="chevron-down" class="w-4 h-4 text-gray-400 transition-transform shrink-0" id="${selectId}-arrow"></i>`;

    let optionsDiv = document.getElementById(selectId + '-options');
    if (!optionsDiv) {
      optionsDiv = document.createElement('div');
      optionsDiv.className = 'custom-select-options glass-card rounded-xl border border-white/10 overflow-hidden shadow-2xl';
      optionsDiv.id = selectId + '-options';
      container.appendChild(optionsDiv);
    }

    const syncFn = () => {
      const s = document.getElementById(selectId);
      const opts = document.getElementById(selectId + '-options');
      const lbl = document.getElementById(selectId + '-label');
      if (!s || !opts || !lbl) return;

      opts.innerHTML = Array.from(s.options).map((opt, i) => `
        <div class="custom-select-option text-xs sm:text-sm ${s.selectedIndex === i ? 'selected' : ''}" onclick="pickCustomOption('${selectId}', ${i})">
          ${opt.text}
        </div>
      `).join('');
      lbl.textContent = s.options[s.selectedIndex]?.text || '';
      this.updateIcons();
    };

    const key = 'sync' + selectId.replace(/-/g, '');
    this.customSelectSyncers[selectId] = syncFn;
    window[key] = syncFn;

    trigger.onclick = (e) => {
      e.stopPropagation();
      const isActive = optionsDiv.classList.contains('active');

      document.querySelectorAll('.custom-select-options').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.custom-select-trigger i').forEach(el => el.classList.remove('rotate-180'));
      document.querySelectorAll('.custom-select-container').forEach(el => { el.style.zIndex = '40'; });

      if (!isActive) {
        optionsDiv.classList.add('active');
        container.style.zIndex = '100';
        const arrowIcon = trigger.querySelector('i');
        if (arrowIcon) arrowIcon.classList.add('rotate-180');
      }
    };

    syncFn();
  }

  syncCustomSelect(selectId) {
    const fn = this.customSelectSyncers[selectId];
    if (fn) fn();
  }

  pickCustomOption(selectId, index) {
    const select = document.getElementById(selectId);
    if (!select) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event('change'));
    const opts = document.getElementById(selectId + '-options');
    if (opts) opts.classList.remove('active');
    const arrow = document.getElementById(selectId + '-arrow');
    if (arrow) arrow.classList.remove('rotate-180');

    const container = document.getElementById('container-' + selectId);
    if (container) container.style.zIndex = '40';

    this.syncCustomSelect(selectId);
  }

  // ── Sistema Multi-Tema (4 Claros + 4 Oscuros) ──
  getThemeMeta(themeId) {
    return EXAMAPP_THEMES.find(t => t.id === themeId) || EXAMAPP_THEMES.find(t => t.id === 'dark');
  }

  getCurrentTheme() {
    const id = document.documentElement.getAttribute('data-theme') || 'dark';
    return this.getThemeMeta(id);
  }

  applySavedTheme() {
    const saved = localStorage.getItem('examapp_theme') || localStorage.getItem('theme') || 'dark';
    this.setTheme(saved, { silent: true });
  }

  setTheme(themeId, { silent = false } = {}) {
    const theme = this.getThemeMeta(themeId);
    const html = document.documentElement;
    html.setAttribute('data-theme', theme.id);
    html.setAttribute('data-theme-mode', theme.mode);

    if (theme.mode === 'light') {
      html.classList.remove('dark');
    } else {
      html.classList.add('dark');
    }

    const metaColor = document.querySelector('meta[name="theme-color"]');
    if (metaColor) metaColor.setAttribute('content', theme.themeColor);

    localStorage.setItem('examapp_theme', theme.id);
    this.syncThemeIcons();
    this.renderThemePicker();

    if (!silent) {
      this.toast(`Tema aplicado: ${theme.name}`, 'info');
      if (typeof this.onThemeChanged === 'function') {
        this.onThemeChanged(theme.id, theme.mode);
      }
    }
  }

  syncThemeIcons() {
    const theme = this.getCurrentTheme();
    document.querySelectorAll('.theme-toggle-icon').forEach(el => {
      el.setAttribute('data-lucide', 'palette');
    });
    document.querySelectorAll('.theme-current-label').forEach(el => {
      el.textContent = theme.name;
    });
    this.updateIcons();
  }

  renderThemePicker() {
    const lightGrid = document.getElementById('theme-picker-light-grid');
    const darkGrid = document.getElementById('theme-picker-dark-grid');
    if (!lightGrid || !darkGrid) return;

    const currentId = this.getCurrentTheme().id;

    const cardHtml = (t) => {
      const isActive = t.id === currentId;
      return `
        <button type="button"
          class="theme-swatch-card ${isActive ? 'is-active' : ''}"
          onclick="setAppTheme('${t.id}')"
          aria-pressed="${isActive}">
          <div class="theme-swatch-preview" style="background:${t.bg}; border-color:${t.mode === 'light' ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.14)'};">
            <div class="theme-swatch-bar" style="background:${t.card};">
              <span class="theme-swatch-dot" style="background:${t.accent};"></span>
              <span class="theme-swatch-line" style="background:${t.text}; opacity:0.65;"></span>
            </div>
            <div class="theme-swatch-body">
              <div class="theme-swatch-box" style="background:${t.card}; border-color:${t.accent}55;">
                <span class="theme-swatch-pill" style="background:${t.accent};"></span>
                <span class="theme-swatch-line-sm" style="background:${t.text}; opacity:0.5;"></span>
              </div>
            </div>
          </div>
          <div class="theme-swatch-meta">
            <div class="theme-swatch-title-row">
              <span class="theme-swatch-name">${t.name}</span>
              ${isActive ? '<span class="theme-swatch-check"><i data-lucide="check" class="w-3.5 h-3.5"></i></span>' : ''}
            </div>
            <span class="theme-swatch-sub">${t.subtitle}</span>
          </div>
        </button>`;
    };

    lightGrid.innerHTML = EXAMAPP_THEMES.filter(t => t.mode === 'light').map(cardHtml).join('');
    darkGrid.innerHTML = EXAMAPP_THEMES.filter(t => t.mode === 'dark').map(cardHtml).join('');
    this.updateIcons(lightGrid);
    this.updateIcons(darkGrid);
  }

  openThemeModal() {
    this.renderThemePicker();
    this.openModal('modal-theme-picker');
  }

  toggleTheme() {
    this.openThemeModal();
  }
}
