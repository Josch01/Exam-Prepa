// ============================================================
//  UIManager — Vistas, modales, toasts, tema, dropdowns y selects
// ============================================================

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

  // ── Tema Dark / Light ──
  applySavedTheme() {
    const saved = localStorage.getItem('examapp_theme') || localStorage.getItem('theme') || 'dark';
    const html = document.documentElement;
    html.setAttribute('data-theme', saved);
    if (saved === 'light') {
      html.classList.remove('dark');
    } else {
      html.classList.add('dark');
    }
    this.syncThemeIcons();
  }

  syncThemeIcons() {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.querySelectorAll('.theme-toggle-icon').forEach(el => {
      el.setAttribute('data-lucide', isLight ? 'moon' : 'sun');
    });
    this.updateIcons();
  }

  toggleTheme() {
    const html = document.documentElement;
    const isNowLight = html.getAttribute('data-theme') !== 'light';
    const nextTheme = isNowLight ? 'light' : 'dark';
    html.setAttribute('data-theme', nextTheme);
    if (isNowLight) {
      html.classList.remove('dark');
    } else {
      html.classList.add('dark');
    }
    localStorage.setItem('examapp_theme', nextTheme);
    this.syncThemeIcons();

    if (typeof this.onThemeChanged === 'function') {
      this.onThemeChanged(nextTheme);
    }
  }
}
