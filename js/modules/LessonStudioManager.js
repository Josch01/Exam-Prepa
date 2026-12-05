// ============================================================
//  LessonStudioManager — Panel Admin de Lecciones + IDE Interactivo con IA
// ============================================================

import { LatexService } from '../core/LatexService.js';
import { LessonRenderer } from '../core/LessonRenderer.js';

const STUDIO_SNIPPETS = {
  table: `\n| Concepto | Fórmula / Regla | Ejemplo |\n|---|---|---|\n| Término 1 | $a^2 + b^2 = c^2$ | Triángulo 3-4-5 |\n| Término 2 | $v = d / t$ | $60\\text{ km/h}$ |\n`,
  steps: `\n:::steps Ejemplo Paso a Paso\n1. Identifica los datos: Anota las variables conocidas del problema.\n2. Plantea la ecuación: Sustituye los valores en la fórmula $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$.\n3. Simplifica y comprueba: Verifica el resultado final sustituyendo en la ecuación original.\n:::\n`,
  realworld: `\n:::realworld Caso de la Vida Real\nExplica aquí cómo se aplica este tema en un escenario cotidiano (por ejemplo: puentes colgantes, finanzas personales, trayectorias deportivas o procesos biológicos).\n:::\n`,
  graph2d: `\n:::graph2d Gráfica de la función\n{\n  "title": "Parábola f(x) = x^2 - 4x + 3",\n  "fn": "x^2 - 4*x + 3",\n  "xRange": [-1, 5],\n  "xLabel": "x",\n  "yLabel": "f(x)"\n}\n:::\n`,
  graph3d: `\n:::graph3d Superficie 3D Interactiva\n{\n  "title": "Paraboloide z = x^2 + y^2",\n  "fn": "x^2 + y^2",\n  "xRange": [-3, 3],\n  "yRange": [-3, 3]\n}\n:::\n`,
  mermaid: `\n\`\`\`mermaid\nflowchart TD\n  A[Tema Principal] --> B[Causa / Base]\n  A --> C[Proceso Clave]\n  A --> D[Consecuencia]\n\`\`\`\n`,
  timeline: `\n\`\`\`mermaid\ntimeline\n  title Línea de Tiempo del Tema\n  1910 : Inicio del proceso histórico\n  1917 : Consolidación constitucional\n  1940 : Etapa de transformación económica\n\`\`\`\n`,
  mindmap: `\n\`\`\`mermaid\nmindmap\n  root((Tema Central))\n    Concepto A\n      Detalle 1\n      Detalle 2\n    Concepto B\n      Aplicación real\n\`\`\`\n`,
  quiz: `\n:::quiz Comprueba lo aprendido\npregunta: ¿Cuál es el vértice de $f(x) = x^2 - 4x + 3$?\na) $(2, -1)$\nb) $(1, 0)$\nc) $(0, 3)$\nd) $(-2, 1)$\ncorrecta: a\nexplicacion: Usamos $h = -b / (2a) = 4 / 2 = 2$, y al evaluar $f(2) = 4 - 8 + 3 = -1$.\n:::\n`,
  flashcards: `\n:::flashcards Tarjetas de Repaso\nVelocidad media | Desplazamiento dividido entre el tiempo transcurrido ($v = \\Delta x / \\Delta t$)\nAceleración | Cambio de velocidad por unidad de tiempo ($a = \\Delta v / \\Delta t$)\nFuerza neta | Producto de la masa por la aceleración ($F = m \\cdot a$)\n:::\n`,
  widget: `\n:::widget Simulación Interactiva\n<div style="text-align:center;">\n  <label style="font-size:13px;">Valor de $a$: <strong id="val">2</strong></label><br/>\n  <input id="rng" type="range" min="1" max="10" value="2" style="width:80%;margin:10px 0;"/>\n  <div id="out" style="font-size:18px;font-weight:700;color:#9b87f5;">Resultado: 4</div>\n</div>\n<script>\n  const rng = document.getElementById('rng');\n  rng.oninput = () => {\n    document.getElementById('val').textContent = rng.value;\n    document.getElementById('out').textContent = 'Resultado: ' + (rng.value * rng.value);\n  };\n</script>\n:::\n`
};

const DEFAULT_STARTER_LESSON = `## 1. Introducción al Tema

Bienvenido a esta lección interactiva. Puedes combinar **Markdown**, fórmulas en LaTeX como $f(x) = x^2 - 4x + 3$, gráficas interactivas 2D y 3D, mapas conceptuales y mini-quizzes.

:::realworld Caso de la Vida Real
Las parábolas describen desde la trayectoria de un balón de fútbol hasta la forma de los cables de un puente colgante y las antenas satelitales.
:::

:::graph2d Gráfica de f(x) = x^2 - 4x + 3
{
  "title": "Parábola con raíces en x = 1 y x = 3",
  "fn": "x^2 - 4*x + 3",
  "xRange": [-1, 5],
  "xLabel": "x",
  "yLabel": "f(x)"
}
:::

:::steps Ejemplo Paso a Paso: Encuentra el vértice y las raíces
1. Identifica los coeficientes: En $f(x) = x^2 - 4x + 3$ tenemos $a = 1$, $b = -4$ y $c = 3$.
2. Calcula el vértice: $h = \\frac{-b}{2a} = \\frac{4}{2} = 2$ y $k = f(2) = (2)^2 - 4(2) + 3 = -1$. El vértice es $(2, -1)$.
3. Factoriza para hallar raíces: $(x - 1)(x - 3) = 0$, por lo tanto cruza el eje $X$ en $x = 1$ y $x = 3$.
:::

:::quiz Comprueba lo aprendido
pregunta: ¿En qué puntos cruza el eje $X$ la función $f(x) = x^2 - 4x + 3$?
a) $x = -1$ y $x = -3$
b) $x = 1$ y $x = 3$
c) $x = 2$ y $x = -1$
d) $x = 0$ y $x = 3$
correcta: b
explicacion: Al factorizar $x^2 - 4x + 3 = (x - 1)(x - 3)$, las raíces son $x = 1$ y $x = 3$.
:::
`;

export class LessonStudioManager {
  constructor({ store, api, ui }) {
    this.store = store;
    this.api = api;
    this.ui = ui;

    this.editingLessonId = null;
    this.editingFormat = 'studio';
    this.previewDevice = 'desktop'; // 'desktop' | 'mobile'
    this.previewDebounce = null;
  }

  // ==================== PANEL ADMIN: TABLA DE LECCIONES ====================

  async renderPanel() {
    try {
      const lessons = await this.api.request('GET', '/api/lessons');
      this.store.cachedLessons = lessons || [];
      this.populateModuleFilter();
      this.applyFilter();
    } catch (e) {
      this.ui.toast('Error cargando lecciones: ' + e.message, 'error');
    }
  }

  populateModuleFilter() {
    const sel = document.getElementById('filter-lessons-module');
    if (!sel) return;
    const prev = sel.value;
    const mods = [...new Set((this.store.cachedLessons || []).map(l => String(l.module_id || '1')))]
      .sort(LatexService.naturalSort);
    sel.innerHTML = '<option value="">Todos los módulos</option>' +
      mods.map(m => `<option value="${LatexService.escapeAttr(m)}">Módulo ${LatexService.escapeAttr(m)}</option>`).join('');
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  }

  applyFilter() {
    const search = (document.getElementById('filter-lessons-search')?.value || '').trim().toLowerCase();
    const modFilter = document.getElementById('filter-lessons-module')?.value || '';
    const tbody = document.getElementById('lessons-tbody');
    if (!tbody) return;

    const list = (this.store.cachedLessons || []).filter(l => {
      const matchSearch = !search ||
        (l.title || '').toLowerCase().includes(search) ||
        (l.unit || '').toLowerCase().includes(search) ||
        `módulo ${l.module_id}`.includes(search);
      const matchMod = !modFilter || String(l.module_id) === modFilter;
      return matchSearch && matchMod;
    }).sort((a, b) => {
      const modCmp = LatexService.naturalSort(`Módulo ${a.module_id}`, `Módulo ${b.module_id}`);
      if (modCmp !== 0) return modCmp;
      return LatexService.naturalSort(a.unit || '', b.unit || '');
    });

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center p-8 text-gray-500 font-medium">No hay lecciones con ese filtro. Crea una con "Nueva Lección en Studio".</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(l => {
      const idSafe = LatexService.escapeAttr(l.id);
      const tags = LessonRenderer.extractFeatureTags(l.latex_content);
      const isPub = l.published !== false;
      return `
        <tr class="border-b border-white/5 hover:bg-white/5 transition-colors group">
          <td class="p-4">
            <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-brand-500/15 text-brand-300 border border-brand-400/20">Módulo ${LatexService.escapeAttr(l.module_id)}</span>
          </td>
          <td class="p-4 text-sm text-gray-300 font-medium">${LatexService.escapeAttr(l.unit || '—')}</td>
          <td class="p-4">
            <div class="font-bold text-white text-sm">${LatexService.escapeAttr(l.title)}</div>
            <div class="flex flex-wrap gap-1 mt-1">
              ${tags.map(t => `<span class="px-1.5 py-0.5 rounded text-[10px] bg-white/5 text-gray-400 border border-white/10">${t}</span>`).join('')}
            </div>
          </td>
          <td class="p-4 text-center">
            <span class="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 border ${isPub ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25' : 'bg-white/5 text-gray-400 border-white/10'}">
              <i data-lucide="${isPub ? 'eye' : 'eye-off'}" class="w-3 h-3"></i> ${isPub ? 'Publicada' : 'Borrador'}
            </span>
          </td>
          <td class="p-4 pr-6">
            <div class="flex justify-end gap-2">
              <button class="px-3 py-2 rounded-xl text-[11px] font-bold bg-brand-500/15 hover:bg-brand-500 text-brand-300 hover:text-white transition-all inline-flex items-center gap-1.5" onclick="openEditLessonStudio('${idSafe}')">
                <i data-lucide="code-2" class="w-3.5 h-3.5"></i> Abrir Studio
              </button>
              <button class="px-2.5 py-2 rounded-xl text-[11px] font-bold bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white transition-all inline-flex items-center" onclick="deleteLesson('${idSafe}')" title="Eliminar">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </td>
        </tr>`;
    }).join('');
    this.ui.updateIcons(tbody);
  }

  // ==================== FULLSCREEN LESSON STUDIO IDE ====================

  _populateStudioModuleSelect(selected = '1') {
    const sel = document.getElementById('studio-lesson-module');
    if (!sel) return;
    const schedule = this.store.moduleSchedule || [];
    sel.innerHTML = schedule.map(m =>
      `<option value="${m.module_number}" ${String(m.module_number) === String(selected) ? 'selected' : ''}>Módulo ${m.module_number}</option>`
    ).join('');
  }

  openNewLessonStudio() {
    this.editingLessonId = null;
    this.editingFormat = 'studio';
    this._populateStudioModuleSelect('1');

    document.getElementById('studio-lesson-unit').value = 'Unidad 1';
    document.getElementById('studio-lesson-title').value = '';
    document.getElementById('studio-lesson-published').checked = true;
    document.getElementById('studio-code-input').value = DEFAULT_STARTER_LESSON;

    document.getElementById('lesson-studio-container')?.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    this.setPreviewDevice('desktop');
    this.onInput(true);
    this.ui.updateIcons(document.getElementById('lesson-studio-container'));
  }

  openEditLessonStudio(lessonId) {
    const lesson = (this.store.cachedLessons || []).find(l => l.id === lessonId);
    if (!lesson) return;

    this.editingLessonId = lesson.id;
    this.editingFormat = lesson.content_format || 'studio';
    this._populateStudioModuleSelect(lesson.module_id || '1');

    document.getElementById('studio-lesson-unit').value = lesson.unit || '';
    document.getElementById('studio-lesson-title').value = lesson.title || '';
    document.getElementById('studio-lesson-published').checked = lesson.published !== false;
    document.getElementById('studio-code-input').value = lesson.latex_content || '';

    document.getElementById('lesson-studio-container')?.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    this.setPreviewDevice('desktop');
    this.onInput(true);
    this.ui.updateIcons(document.getElementById('lesson-studio-container'));
  }

  closeStudio() {
    document.getElementById('lesson-studio-container')?.classList.add('hidden');
    document.body.style.overflow = '';
  }

  setPreviewDevice(mode) {
    this.previewDevice = mode === 'mobile' ? 'mobile' : 'desktop';
    const frame = document.getElementById('studio-preview-frame');
    const btnDesk = document.getElementById('studio-prev-desktop');
    const btnMob = document.getElementById('studio-prev-mobile');

    if (frame) {
      frame.classList.toggle('studio-mobile-frame', this.previewDevice === 'mobile');
    }
    if (btnDesk) {
      btnDesk.classList.toggle('bg-brand-500', this.previewDevice === 'desktop');
      btnDesk.classList.toggle('text-white', this.previewDevice === 'desktop');
    }
    if (btnMob) {
      btnMob.classList.toggle('bg-brand-500', this.previewDevice === 'mobile');
      btnMob.classList.toggle('text-white', this.previewDevice === 'mobile');
    }
    // Re-ajustar gráficas Plotly al nuevo ancho
    setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
  }

  onScroll() {
    const ta = document.getElementById('studio-code-input');
    const ln = document.getElementById('studio-line-numbers');
    if (ta && ln) ln.scrollTop = ta.scrollTop;
  }

  onInput(immediate = false) {
    const ta = document.getElementById('studio-code-input');
    const ln = document.getElementById('studio-line-numbers');
    if (!ta) return;

    const linesCount = Math.max(1, ta.value.split('\n').length);
    if (ln) {
      let html = '';
      for (let i = 1; i <= linesCount; i++) html += `${i}<br>`;
      ln.innerHTML = html;
      ln.scrollTop = ta.scrollTop;
    }

    // Si el usuario edita una lección legacy en el studio, cambiarla a studio si escribe sintaxis studio
    if (this.editingFormat === 'legacy_latex' && (/:::|```mermaid|^##\s/m.test(ta.value))) {
      this.editingFormat = 'studio';
    }

    clearTimeout(this.previewDebounce);
    const renderPreview = () => {
      const previewEl = document.getElementById('studio-preview-area');
      const existing = this.editingLessonId
        ? (this.store.cachedLessons || []).find(l => l.id === this.editingLessonId)
        : null;
      LessonRenderer.renderInto(previewEl, {
        content_format: this.editingFormat,
        latex_content: ta.value,
        html_content: this.editingFormat === 'legacy_latex' ? (existing?.html_content || '') : ''
      }, { ui: this.ui });
    };

    if (immediate) renderPreview();
    else this.previewDebounce = setTimeout(renderPreview, 320);
  }

  insertSnippet(key) {
    const snippet = STUDIO_SNIPPETS[key];
    if (!snippet) return;
    this._insertAtCursor(snippet);
  }

  _insertAtCursor(textToInsert) {
    const ta = document.getElementById('studio-code-input');
    if (!ta) return;
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, start) + textToInsert + ta.value.slice(end);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = start + textToInsert.length;
    this.editingFormat = 'studio';
    this.onInput(true);
  }

  // ==================== CONVERSOR RÁPIDO DE GOOGLE DRIVE / YOUTUBE ====================

  openDriveMediaModal() {
    document.getElementById('studio-media-url').value = '';
    document.getElementById('studio-media-title').value = '';
    document.getElementById('studio-media-type').value = 'image';
    document.getElementById('studio-media-preview-hint').textContent = '';
    this.ui.openModal('modal-studio-media');
  }

  previewDriveMediaConversion() {
    const url = document.getElementById('studio-media-url')?.value || '';
    const type = document.getElementById('studio-media-type')?.value || 'image';
    const hint = document.getElementById('studio-media-preview-hint');
    if (!hint) return;
    if (!url.trim()) { hint.textContent = ''; return; }
    const parsed = LessonRenderer.parseMediaUrl(url, type);
    if (parsed.kind === 'invalid') {
      hint.textContent = 'Pega un enlace válido de Google Drive, YouTube o imagen.';
    } else {
      hint.textContent = `Detectado (${parsed.provider} · ${parsed.kind}): ${parsed.embedUrl}`;
    }
  }

  insertDriveMediaBlock() {
    const url = (document.getElementById('studio-media-url')?.value || '').trim();
    const type = document.getElementById('studio-media-type')?.value || 'image';
    const title = (document.getElementById('studio-media-title')?.value || '').trim();

    if (!url) {
      this.ui.toast('Pega el enlace de Google Drive o YouTube.', 'error');
      return;
    }

    const block = `\n:::media ${title || (type === 'video' ? 'Video de Clase' : 'Imagen Ilustrativa')}\ntipo: ${type}\nurl: ${url}\n:::\n`;
    this.ui.closeModal('modal-studio-media');
    this._insertAtCursor(block);
    this.ui.toast('Bloque multimedia insertado y convertido automáticamente.', 'success');
  }

  // ==================== PROMPT MAESTRO PARA GOOGLE NOTEBOOKLM / GEMINI ====================

  buildMasterPrompt(area = 'general') {
    const mod = document.getElementById('studio-lesson-module')?.value || '1';
    const unit = document.getElementById('studio-lesson-unit')?.value || 'Unidad 1';
    const title = document.getElementById('studio-lesson-title')?.value || '[ESCRIBE AQUÍ EL TEMA]';

    const areaHints = {
      exactas: 'Incluye fórmulas claras en LaTeX ($...$ y $$...$$), al menos UNA gráfica interactiva :::graph2d o :::graph3d, un ejemplo resuelto paso a paso (:::steps), un caso de la vida real (:::realworld) y 2 mini-quizzes (:::quiz).',
      ciencias: 'Incluye tablas comparativas en Markdown, un diagrama o mapa conceptual en ```mermaid, fórmulas químicas/biológicas en LaTeX si aplica, un caso de la vida real (:::realworld), flashcards (:::flashcards) y 2 mini-quizzes (:::quiz).',
      humanidades: 'Incluye una línea de tiempo (```mermaid timeline) o mapa mental (```mermaid mindmap), tabla resumen en Markdown, análisis con ejemplo actual (:::realworld), tarjetas de repaso (:::flashcards) y 2 mini-quizzes (:::quiz).',
      ingles: 'Incluye tabla de gramática/estructuras, ejemplos cotidianos en contexto real (:::realworld), tarjetas de vocabulario en inglés | español (:::flashcards), guía paso a paso (:::steps) y 2 mini-quizzes de práctica (:::quiz).',
      general: 'Incluye explicación clara con tablas Markdown, al menos un elemento visual (```mermaid, :::graph2d o :::graph3d según la materia), un :::realworld, un :::steps o :::flashcards y 2 :::quiz de autoevaluación.'
    };

    return `Actúa como un diseñador instruccional experto de Prepa Abierta.
Genera una LECCIÓN COMPLETA, CLARA Y DIDÁCTICA sobre:
- Módulo: Módulo ${mod}
- Unidad: ${unit}
- Tema: ${title}

${areaHints[area] || areaHints.general}

REGLAS ESTRICTAS DE FORMATO (devuelve SOLO el contenido listo para copiar y pegar en ExamApp Lesson Studio, sin texto introductorio fuera de la lección):
1. Usa Markdown estándar (## títulos, ### subtítulos, **negritas**, tablas |...|) y LaTeX ($...$ en línea, $$...$$ en bloque).
2. NO uses HTML suelto ni emojis decorativos. Usa únicamente estos bloques especiales cuando aporten valor pedagógico:

- Caso de la vida real / Consejo / Fórmula / Advertencia:
:::realworld Título opcional
Texto explicativo...
:::
(También existen :::tip, :::formula y :::warning)

- Ejemplo paso a paso desplegable:
:::steps Título del ejemplo
1. Nombre del paso: Explicación detallada con fórmulas si aplica.
2. Siguiente paso: Desarrollo claro.
:::

- Gráfica 2D interactiva (JSON estricto):
:::graph2d Título de la gráfica
{"title":"Título","fn":"x^2 - 4*x + 3","xRange":[-2,6],"xLabel":"x","yLabel":"f(x)"}
:::
(También admite múltiples funciones con "fns":[{"expr":"sin(x)","name":"sen(x)"}] o barras con "type":"bar","x":["A","B"],"y":[10,20])

- Figura o superficie 3D rotable (JSON estricto):
:::graph3d Título 3D
{"title":"Superficie","fn":"x^2 + y^2","xRange":[-3,3],"yRange":[-3,3]}
:::
(También admite "solid":"sphere"|"cylinder"|"cone"|"cube"|"torus" o "vectors":[[2,1,3],[-1,2,1]])

- Mapa conceptual, mapa mental o línea de tiempo:
\`\`\`mermaid
flowchart TD
  A[Idea Central] --> B[Rama 1]
  A --> C[Rama 2]
\`\`\`
(O usa \`mindmap\` o \`timeline\`. Evita paréntesis o comillas raras dentro de nodos Mermaid.)

- Mini-Quiz interactivo:
:::quiz Comprueba lo aprendido
pregunta: Texto de la pregunta
a) Opción A
b) Opción B
c) Opción C
d) Opción D
correcta: b
explicacion: Explicación clara de por qué es correcta.
:::

- Tarjetas de repaso (Flashcards):
:::flashcards Repaso rápido
Concepto 1 | Definición o respuesta 1
Concepto 2 | Definición o respuesta 2
:::

- Fotos o videos (si debo insertar uno después):
:::media Título
tipo: image
url: https://...
:::`;
  }

  async copyMasterPrompt(area = 'general') {
    const prompt = this.buildMasterPrompt(area);
    try {
      await navigator.clipboard.writeText(prompt);
      this.ui.toast('Prompt Maestro copiado. Pégalo en Google NotebookLM o Gemini.', 'success');
    } catch {
      // Fallback modal/prompt si el portapapeles está bloqueado
      const ta = document.createElement('textarea');
      ta.value = prompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      this.ui.toast('Prompt Maestro copiado al portapapeles.', 'success');
    }
    document.getElementById('studio-prompt-menu')?.classList.add('hidden');
  }

  togglePromptMenu(event) {
    if (event) event.stopPropagation();
    document.getElementById('studio-prompt-menu')?.classList.toggle('hidden');
  }

  // ==================== GUARDAR Y ELIMINAR LECCIÓN ====================

  async saveLesson() {
    const module_id = document.getElementById('studio-lesson-module')?.value || '1';
    const unit = (document.getElementById('studio-lesson-unit')?.value || '').trim() || 'Unidad 1';
    const title = (document.getElementById('studio-lesson-title')?.value || '').trim();
    const published = !!document.getElementById('studio-lesson-published')?.checked;
    const latex_content = document.getElementById('studio-code-input')?.value || '';

    if (!title) {
      this.ui.toast('Escribe un título para la lección.', 'error');
      return;
    }
    if (!latex_content.trim()) {
      this.ui.toast('La lección no puede estar vacía.', 'error');
      return;
    }

    const payload = {
      module_id,
      unit,
      title,
      latex_content,
      content_format: this.editingFormat || 'studio',
      published
    };

    try {
      if (this.editingLessonId) {
        await this.api.request('PUT', `/api/lessons/${encodeURIComponent(this.editingLessonId)}`, payload);
        this.ui.toast('Lección actualizada correctamente.', 'success');
      } else {
        const created = await this.api.request('POST', '/api/lessons', payload);
        this.editingLessonId = created?.id || null;
        this.ui.toast('Lección publicada en ExamApp.', 'success');
      }
      this.closeStudio();
      await this.renderPanel();
    } catch (e) {
      this.ui.toast('Error al guardar lección: ' + e.message, 'error');
    }
  }

  async deleteLesson(lessonId) {
    if (!confirm('¿Eliminar esta lección de forma permanente?')) return;
    try {
      await this.api.request('DELETE', `/api/lessons/${encodeURIComponent(lessonId)}`);
      this.ui.toast('Lección eliminada.', 'info');
      await this.renderPanel();
    } catch (e) {
      this.ui.toast('Error al eliminar lección: ' + e.message, 'error');
    }
  }
}
