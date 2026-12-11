// ============================================================
//  LessonRenderer — Compilador Didáctico Interactivo (Markdown + LaTeX + 2D/3D + Mermaid + Quiz + Drive + Widget)
// ============================================================

import { LatexService } from './LatexService.js';

const CDN_LIBS = {
  marked: 'https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js',
  mermaid: 'https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js',
  plotly: 'https://cdn.jsdelivr.net/npm/plotly.js-dist-min@2.32.0/plotly.min.js'
};

const loadedScripts = {};

export class LessonRenderer {
  static _loadScript(name, url) {
    if (loadedScripts[name]) return loadedScripts[name];
    loadedScripts[name] = new Promise((resolve, reject) => {
      if (name === 'marked' && window.marked) return resolve(window.marked);
      if (name === 'mermaid' && window.mermaid) return resolve(window.mermaid);
      if (name === 'plotly' && window.Plotly) return resolve(window.Plotly);

      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => {
        delete loadedScripts[name];
        reject(new Error(`No se pudo cargar ${name}`));
      };
      document.head.appendChild(script);
    });
    return loadedScripts[name];
  }

  /**
   * Extrae etiquetas de recursos presentes en una lección para mostrar en el catálogo del alumno.
   */
  static extractFeatureTags(rawContent = '') {
    const tags = [];
    const src = String(rawContent || '');
    if (/:::graph2d\b/i.test(src)) tags.push('Gráfica 2D');
    if (/:::graph3d\b/i.test(src)) tags.push('Figura 3D');
    if (/```mermaid\b/i.test(src)) tags.push('Mapa / Diagrama');
    if (/:::steps\b/i.test(src)) tags.push('Paso a paso');
    if (/:::quiz\b/i.test(src)) tags.push('Mini-Quiz');
    if (/:::flashcards\b/i.test(src)) tags.push('Flashcards');
    if (/:::media\b/i.test(src)) tags.push('Multimedia');
    if (/:::realworld\b/i.test(src)) tags.push('Caso real');
    if (/:::widget\b/i.test(src)) tags.push('Simulación');
    if (!tags.length && src.includes('\\section')) tags.push('Guía LaTeX');
    return tags.slice(0, 4);
  }

  /**
   * Convierte automáticamente enlaces de Google Drive y YouTube a URLs reproducibles/mostrables.
   */
  static parseMediaUrl(rawUrl, explicitType = '') {
    const url = String(rawUrl || '').trim();
    const typeHint = String(explicitType || '').toLowerCase();
    if (!url) return { kind: 'invalid', embedUrl: '', originalUrl: '' };

    // 1. YouTube
    const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) {
      return {
        kind: 'iframe',
        provider: 'YouTube',
        embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`,
        originalUrl: url
      };
    }

    // 2. Google Drive
    const driveMatch =
      url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/) ||
      url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([^&#]+)/);
    if (driveMatch) {
      const fileId = driveMatch[1];
      if (typeHint === 'video' || typeHint === 'pdf' || typeHint === 'embed') {
        return {
          kind: 'iframe',
          provider: 'Google Drive',
          embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
          originalUrl: url
        };
      }
      // Por defecto imagen directa desde Google Drive
      return {
        kind: 'image',
        provider: 'Google Drive',
        embedUrl: `https://lh3.googleusercontent.com/d/${fileId}`,
        originalUrl: url
      };
    }

    // 3. Video directo mp4/webm
    if (typeHint === 'video' || /\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) {
      return { kind: 'video', provider: 'Video', embedUrl: url, originalUrl: url };
    }

    // 4. Imagen directa
    return { kind: 'image', provider: 'Imagen', embedUrl: url, originalUrl: url };
  }

  /**
   * Evaluador matemático seguro (sin acceso a window/DOM) para gráficas 2D y 3D.
   * Soporta: x, y, pi, e, ^, multiplicación implícita (2x -> 2*x), sin/sen, cos, tan, sqrt, abs, log, ln, exp.
   */
  static compileMathExpression(exprStr) {
    let expr = String(exprStr || '').trim();
    if (!expr) return () => NaN;

    // Normalizar funciones en español y notación amigable
    expr = expr
      .replace(/^y\s*=\s*/i, '')
      .replace(/^z\s*=\s*/i, '')
      .replace(/^f\s*\([^)]*\)\s*=\s*/i, '')
      .replace(/\bsen\b/gi, 'sin')
      .replace(/\bln\b/gi, 'log')
      .replace(/\^/g, '**');

    // Multiplicación implícita: 2x -> 2*x, 3(x+1) -> 3*(x+1), (x)(y) -> (x)*(y), x(y) -> x*(y)
    expr = expr
      .replace(/(\d)([a-zA-Z(])/g, '$1*$2')
      .replace(/(\))(\d|[a-zA-Z(])/g, '$1*$2')
      .replace(/\b([xy])\s*\(/g, '$1*(');

    // Validar que solo contenga tokens matemáticos seguros
    const allowedTokens = expr.replace(
      /\b(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|sqrt|cbrt|abs|log|log10|exp|pow|min|max|floor|ceil|round|pi|e|x|y)\b/gi,
      ''
    );
    if (/[a-zA-Z_$]/.test(allowedTokens)) {
      throw new Error(`Expresión matemática no permitida: ${exprStr}`);
    }

    const body = `
      const { sin, cos, tan, asin, acos, atan, sinh, cosh, tanh, sqrt, cbrt, abs, log, log10, exp, pow, min, max, floor, ceil, round } = Math;
      const pi = Math.PI, PI = Math.PI, e = Math.E, E = Math.E;
      return (${expr});
    `;
    // eslint-disable-next-line no-new-func
    const fn = new Function('x', 'y', body);
    return (x, y = 0) => {
      try {
        const v = fn(x, y);
        return Number.isFinite(v) ? v : null;
      } catch {
        return null;
      }
    };
  }

  /**
   * Parsea JSON tolerante (limpia comillas tipográficas y comas finales que a veces generan las IAs).
   */
  static safeParseJSON(raw) {
    const cleaned = String(raw || '')
      .trim()
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(cleaned);
  }

  /**
   * Renderiza una lección completa (formato 'studio' o 'legacy_latex') dentro de `container`.
   */
  static async renderInto(container, lesson, { ui } = {}) {
    if (!container) return;

    const format = lesson?.content_format || 'studio';
    const raw = lesson?.latex_content || '';

    // Compatibilidad total con lecciones previas guardadas como HTML compilado de LaTeX
    if (format === 'legacy_latex' && lesson?.html_content) {
      container.innerHTML = `<div class="lesson-prose lesson-legacy">${lesson.html_content}</div>`;
      LatexService.renderMath(container);
      ui?.updateIcons(container);
      return;
    }

    if (!raw.trim()) {
      container.innerHTML = `
        <div class="text-center py-16 text-gray-400">
          <i data-lucide="book-open-text" class="w-12 h-12 mx-auto mb-3 opacity-40"></i>
          <p class="text-sm font-medium">Empieza a escribir o pega el contenido generado por tu IA para ver la lección en vivo.</p>
        </div>`;
      ui?.updateIcons(container);
      return;
    }

    // 0. Asegurar carga de marked.js para tablas GFM y Markdown completo
    try {
      await this._loadScript('marked', CDN_LIBS.marked);
    } catch {
      /* fallback parser */
    }

    const compiled = this.compileStudioSource(raw);
    container.innerHTML = `<div class="lesson-prose">${compiled.html}</div>`;

    // 1. Renderizar matemáticas con KaTeX
    LatexService.renderMath(container);

    // 2. Renderizar íconos SVG Lucide
    ui?.updateIcons(container);

    // 3. Conectar interactividad nativa (Pasos, Mini-Quizzes, Flashcards)
    this._bindInteractiveBlocks(container, ui);

    // 4. Cargar y renderizar Mermaid si hay diagramas
    if (compiled.mermaids.length > 0) {
      await this._renderMermaidBlocks(container, compiled.mermaids);
    }

    // 5. Cargar y renderizar Plotly 2D / 3D si hay gráficas
    if (compiled.plots2d.length > 0 || compiled.plots3d.length > 0) {
      await this._renderPlotlyBlocks(container, compiled.plots2d, compiled.plots3d);
    }
  }

  /**
   * Compila Markdown + LaTeX + bloques declarativos (:::bloque) en HTML seguro + metadatos de hidratación.
   */
  static compileStudioSource(rawSource) {
    let text = String(rawSource || '').replace(/\r\n/g, '\n');

    const blocks = [];
    const mermaids = [];
    const plots2d = [];
    const plots3d = [];
    const uid = 'lb' + Math.random().toString(36).slice(2, 7);

    const makePlaceholder = (html) => {
      const idx = blocks.length;
      blocks.push(html);
      return `\n\n<div data-lesson-block="${idx}"></div>\n\n`;
    };

    // 1. Extraer bloques ```mermaid ... ```
    text = text.replace(/```mermaid\s*\n([\s\S]*?)```/gi, (_, code) => {
      const id = `${uid}-merm-${mermaids.length}`;
      mermaids.push({ id, code: code.trim() });
      return makePlaceholder(`
        <div class="lesson-card lesson-diagram-card">
          <div class="lesson-card-head">
            <span class="lesson-card-badge"><i data-lucide="git-branch" class="w-4 h-4"></i> Diagrama / Mapa Visual</span>
          </div>
          <div class="lesson-mermaid-box" id="${id}">
            <div class="text-xs text-gray-400 py-4 text-center">Renderizando diagrama...</div>
          </div>
        </div>`);
    });

    // 2. Extraer bloques declarativos :::tipo ... :::
    text = text.replace(/:::([a-z0-9_-]+)(?:[ \t]+([^\n]*))?\n([\s\S]*?)\n:::/gi, (_, rawType, titleArg, body) => {
      const type = rawType.toLowerCase();
      const customTitle = (titleArg || '').trim();
      const content = (body || '').trim();

      if (type === 'graph2d') {
        const id = `${uid}-p2d-${plots2d.length}`;
        plots2d.push({ id, raw: content, title: customTitle });
        return makePlaceholder(`
          <div class="lesson-card lesson-plot-card">
            <div class="lesson-card-head">
              <span class="lesson-card-badge"><i data-lucide="trending-up" class="w-4 h-4"></i> ${LatexService.escapeAttr(customTitle || 'Gráfica 2D Interactiva')}</span>
              <span class="lesson-card-hint">Toca o haz zoom</span>
            </div>
            <div class="lesson-plot-viewport" id="${id}">
              <div class="text-xs text-gray-400 py-10 text-center">Cargando gráfica 2D...</div>
            </div>
          </div>`);
      }

      if (type === 'graph3d') {
        const id = `${uid}-p3d-${plots3d.length}`;
        plots3d.push({ id, raw: content, title: customTitle });
        return makePlaceholder(`
          <div class="lesson-card lesson-plot-card">
            <div class="lesson-card-head">
              <span class="lesson-card-badge"><i data-lucide="box" class="w-4 h-4"></i> ${LatexService.escapeAttr(customTitle || 'Figura 3D Interactiva')}</span>
              <span class="lesson-card-hint">Arrastra para rotar</span>
            </div>
            <div class="lesson-plot-viewport lesson-plot-3d" id="${id}">
              <div class="text-xs text-gray-400 py-10 text-center">Cargando figura 3D...</div>
            </div>
          </div>`);
      }

      if (type === 'steps') {
        return makePlaceholder(this._buildStepsHTML(content, customTitle));
      }

      if (type === 'quiz') {
        return makePlaceholder(this._buildQuizHTML(content, customTitle));
      }

      if (type === 'flashcards') {
        return makePlaceholder(this._buildFlashcardsHTML(content, customTitle));
      }

      if (type === 'media') {
        return makePlaceholder(this._buildMediaHTML(content, customTitle));
      }

      if (type === 'widget') {
        return makePlaceholder(this._buildWidgetHTML(content, customTitle));
      }

      if (['realworld', 'tip', 'formula', 'warning', 'note'].includes(type)) {
        return makePlaceholder(this._buildCalloutHTML(type, content, customTitle));
      }

      // Fallback genérico
      return makePlaceholder(this._buildCalloutHTML('note', content, customTitle || type));
    });

    // 3. Proteger bloques matemáticos antes de convertir Markdown (evita que _ o \ se corrompan)
    const mathBlocks = [];
    const protectMath = (m) => {
      mathBlocks.push(m);
      return `@@LMATH${mathBlocks.length - 1}@@`;
    };
    text = text.replace(/\$\$[\s\S]+?\$\$/g, protectMath);
    text = text.replace(/\\\[[\s\S]+?\\\]/g, protectMath);
    text = text.replace(/\$[^$\n]+?\$/g, protectMath);
    text = text.replace(/\\\([\s\S]+?\\\)/g, protectMath);

    // 4. Convertir Markdown a HTML (usa marked si está disponible, o fallback seguro)
    let html = this._markdownToHtml(text);

    // 5. Restaurar bloques matemáticos
    html = html.replace(/@@LMATH(\d+)@@/g, (_, idx) => mathBlocks[parseInt(idx, 10)] || '');

    // 6. Reemplazar placeholders de bloques didácticos
    html = html.replace(/<div data-lesson-block="(\d+)"><\/div>/g, (_, idx) => blocks[parseInt(idx, 10)] || '');

    return { html, mermaids, plots2d, plots3d };
  }

  static _markdownToHtml(md) {
    if (typeof window !== 'undefined' && window.marked && typeof window.marked.parse === 'function') {
      return window.marked.parse(md, { gfm: true, breaks: true });
    }
    // Fallback Markdown limpio (también sirve en Node para pruebas unitarias sin CDN)
    let out = String(md || '');
    out = out.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');
    out = out.replace(/^##\s+(.+)$/gm, '<h2>$1</h2>');
    out = out.replace(/^#\s+(.+)$/gm, '<h1>$1</h1>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/^\s*[-*]\s+(.+)$/gm, '<li>$1</li>');
    out = out.replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>');
    out = out.replace(/\n{2,}/g, '</p><p>');
    return `<p>${out}</p>`;
  }

  static _renderInlineRich(str) {
    let s = String(str || '').trim();
    const math = [];
    s = s.replace(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\$[^$\n]+?\$|\\\([\s\S]+?\\\)/g, m => {
      math.push(m);
      return `@@IM${math.length - 1}@@`;
    });
    s = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\n/g, '<br>');
    s = s.replace(/@@IM(\d+)@@/g, (_, i) => math[parseInt(i, 10)] || '');
    return s;
  }

  static _buildCalloutHTML(type, content, customTitle) {
    const presets = {
      realworld: { title: 'Caso de la Vida Real', icon: 'globe', cls: 'lesson-callout-sky' },
      tip: { title: 'Consejo Clave', icon: 'lightbulb', cls: 'lesson-callout-emerald' },
      formula: { title: 'Fórmula Importante', icon: 'sigma', cls: 'lesson-callout-brand' },
      warning: { title: 'Error Común / Atención', icon: 'alert-triangle', cls: 'lesson-callout-amber' },
      note: { title: 'Nota Importante', icon: 'info', cls: 'lesson-callout-brand' }
    };
    const p = presets[type] || presets.note;
    const title = customTitle || p.title;

    return `
      <div class="lesson-callout ${p.cls}">
        <div class="lesson-callout-head">
          <i data-lucide="${p.icon}" class="w-4 h-4 shrink-0"></i>
          <span>${LatexService.escapeAttr(title)}</span>
        </div>
        <div class="lesson-callout-body">${this._renderInlineRich(content)}</div>
      </div>`;
  }

  static _buildStepsHTML(content, customTitle) {
    const lines = content.split('\n');
    const steps = [];
    let current = null;

    lines.forEach(line => {
      const m = line.match(/^\s*(?:[-*]|\d+[.)])\s+(.+)$/);
      if (m) {
        const full = m[1].trim();
        const colonIdx = full.indexOf(':');
        if (colonIdx > 0 && colonIdx < 70) {
          current = { title: full.slice(0, colonIdx).trim(), body: full.slice(colonIdx + 1).trim() };
        } else {
          current = { title: full, body: '' };
        }
        steps.push(current);
      } else if (current && line.trim()) {
        current.body += (current.body ? '\n' : '') + line.trim();
      }
    });

    if (steps.length === 0) {
      return this._buildCalloutHTML('tip', content, customTitle || 'Ejemplo Paso a Paso');
    }

    const itemsHtml = steps.map((st, idx) => `
      <div class="lesson-step-item ${idx === 0 ? 'open' : ''}" data-step-item>
        <button type="button" class="lesson-step-trigger" data-step-toggle>
          <span class="lesson-step-num">${idx + 1}</span>
          <span class="lesson-step-title">${this._renderInlineRich(st.title)}</span>
          <i data-lucide="chevron-down" class="w-4 h-4 lesson-step-chevron shrink-0"></i>
        </button>
        ${st.body ? `<div class="lesson-step-body">${this._renderInlineRich(st.body)}</div>` : ''}
      </div>`).join('');

    return `
      <div class="lesson-card lesson-steps-card">
        <div class="lesson-card-head">
          <span class="lesson-card-badge"><i data-lucide="list-ordered" class="w-4 h-4"></i> ${LatexService.escapeAttr(customTitle || 'Ejemplo Paso a Paso')}</span>
          <span class="lesson-card-hint">Toca cada paso</span>
        </div>
        <div class="lesson-steps-list">${itemsHtml}</div>
      </div>`;
  }

  static _buildQuizHTML(content, customTitle) {
    let qObj = null;
    try {
      if (content.trim().startsWith('{')) {
        qObj = this.safeParseJSON(content);
      }
    } catch { /* fallback a formato de líneas simples */ }

    if (!qObj) {
      // Parser simple estilo YAML:
      // pregunta: ...
      // a) ...
      // b) ...
      // correcta: b
      // explicacion: ...
      qObj = { pregunta: '', opciones: [], correcta: 0, explicacion: '' };
      const lines = content.split('\n');
      for (const line of lines) {
        const t = line.trim();
        if (!t) continue;
        const mQ = t.match(/^(?:pregunta|question)\s*:\s*(.+)$/i);
        const mC = t.match(/^(?:correcta|correct|respuesta)\s*:\s*(.+)$/i);
        const mE = t.match(/^(?:explicaci[oó]n|justificaci[oó]n|explanation)\s*:\s*(.+)$/i);
        const mOpt = t.match(/^(?:[-*]\s*)?["']?([A-Ea-e])[).]\s*(.+?)["']?$/);
        if (mQ) qObj.pregunta = mQ[1].replace(/^["']|["']$/g, '').trim();
        else if (mC) {
          const val = mC[1].replace(/^["']|["']$/g, '').trim();
          const letterIdx = 'abcde'.indexOf(val.toLowerCase()[0]);
          qObj.correcta = letterIdx >= 0 ? letterIdx : (parseInt(val, 10) || 0);
        } else if (mE) qObj.explicacion = mE[1].replace(/^["']|["']$/g, '').trim();
        else if (mOpt) qObj.opciones.push(mOpt[2].trim());
        else if (!qObj.pregunta && !/^opciones\s*:/i.test(t)) qObj.pregunta = t;
      }
    }

    const pregunta = qObj.pregunta || qObj.question || 'Pregunta de práctica';
    const opciones = Array.isArray(qObj.opciones || qObj.options) ? (qObj.opciones || qObj.options) : [];
    let correcta = qObj.correcta ?? qObj.correct ?? 0;
    if (typeof correcta === 'string') {
      const idx = 'abcde'.indexOf(correcta.trim().toLowerCase()[0]);
      correcta = idx >= 0 ? idx : 0;
    }
    const explicacion = qObj.explicacion || qObj.explanation || qObj.justificacion || '';
    const letters = ['A', 'B', 'C', 'D', 'E'];

    if (opciones.length < 2) {
      return this._buildCalloutHTML('warning', 'El bloque :::quiz necesita al menos 2 opciones.', 'Mini-Quiz incompleto');
    }

    return `
      <div class="lesson-card lesson-quiz-card" data-lesson-quiz data-correct="${correcta}" data-explanation="${LatexService.escapeAttr(explicacion)}">
        <div class="lesson-card-head">
          <span class="lesson-card-badge"><i data-lucide="help-circle" class="w-4 h-4"></i> ${LatexService.escapeAttr(customTitle || 'Comprueba lo aprendido')}</span>
          <span class="lesson-card-hint">Mini-Quiz</span>
        </div>
        <div class="lesson-quiz-question">${this._renderInlineRich(pregunta)}</div>
        <div class="lesson-quiz-options">
          ${opciones.map((opt, idx) => `
            <button type="button" class="lesson-quiz-opt" data-quiz-opt="${idx}">
              <span class="lesson-quiz-letter">${letters[idx] || idx + 1}</span>
              <span class="lesson-quiz-text">${this._renderInlineRich(opt)}</span>
            </button>`).join('')}
        </div>
        <div class="lesson-quiz-feedback hidden" data-quiz-feedback></div>
      </div>`;
  }

  static _buildFlashcardsHTML(content, customTitle) {
    let cards = [];
    try {
      if (content.trim().startsWith('[')) {
        cards = this.safeParseJSON(content);
      }
    } catch { /* fallback a formato Frente | Reverso */ }

    if (!cards.length) {
      content.split('\n').forEach(line => {
        const t = line.replace(/^\s*[-*]\s*/, '').trim();
        if (!t || !t.includes('|')) return;
        const [front, ...rest] = t.split('|');
        const back = rest.join('|').trim();
        if (front.trim() && back) cards.push({ front: front.trim(), back });
      });
    }

    if (!cards.length) {
      return this._buildCalloutHTML('note', content, customTitle || 'Flashcards');
    }

    return `
      <div class="lesson-card lesson-flashcards-card">
        <div class="lesson-card-head">
          <span class="lesson-card-badge"><i data-lucide="layers" class="w-4 h-4"></i> ${LatexService.escapeAttr(customTitle || 'Tarjetas de Repaso')}</span>
          <span class="lesson-card-hint">Toca una tarjeta para voltearla</span>
        </div>
        <div class="lesson-flashcards-grid">
          ${cards.map(c => `
            <button type="button" class="lesson-flashcard" data-flashcard>
              <div class="lesson-fc-face lesson-fc-front">
                <span class="lesson-fc-tag">Concepto</span>
                <div class="lesson-fc-text">${this._renderInlineRich(c.front || c.frente || '')}</div>
              </div>
              <div class="lesson-fc-face lesson-fc-back">
                <span class="lesson-fc-tag">Respuesta</span>
                <div class="lesson-fc-text">${this._renderInlineRich(c.back || c.reverso || '')}</div>
              </div>
            </button>`).join('')}
        </div>
      </div>`;
  }

  static _buildMediaHTML(content, customTitle) {
    let url = '';
    let type = '';
    let caption = customTitle || '';

    try {
      if (content.trim().startsWith('{')) {
        const obj = this.safeParseJSON(content);
        url = obj.url || obj.src || '';
        type = obj.type || obj.tipo || '';
        caption = obj.caption || obj.titulo || caption;
      }
    } catch { /* fallback líneas clave:valor */ }

    if (!url) {
      content.split('\n').forEach(line => {
        const t = line.trim();
        const mUrl = t.match(/^(?:url|link|src)\s*:\s*(.+)$/i);
        const mType = t.match(/^(?:tipo|type)\s*:\s*(.+)$/i);
        const mCap = t.match(/^(?:titulo|título|caption|descripcion|descripción)\s*:\s*(.+)$/i);
        if (mUrl) url = mUrl[1].trim();
        else if (mType) type = mType[1].trim();
        else if (mCap) caption = mCap[1].trim();
        else if (!url && /^https?:\/\//i.test(t)) url = t;
      });
    }

    const parsed = this.parseMediaUrl(url, type);
    if (parsed.kind === 'invalid') {
      return this._buildCalloutHTML('warning', 'Agrega una URL válida de Google Drive, YouTube o imagen directa.', 'Multimedia sin enlace');
    }

    if (parsed.kind === 'iframe') {
      return `
        <div class="lesson-card lesson-media-card">
          <div class="lesson-card-head">
            <span class="lesson-card-badge"><i data-lucide="play-circle" class="w-4 h-4"></i> ${LatexService.escapeAttr(caption || 'Video de Clase')}</span>
            <span class="lesson-card-hint">${parsed.provider}</span>
          </div>
          <div class="lesson-video-frame">
            <iframe src="${LatexService.escapeAttr(parsed.embedUrl)}" allow="autoplay; fullscreen; encrypted-media" allowfullscreen loading="lazy"></iframe>
          </div>
        </div>`;
    }

    if (parsed.kind === 'video') {
      return `
        <div class="lesson-card lesson-media-card">
          <div class="lesson-card-head">
            <span class="lesson-card-badge"><i data-lucide="play-circle" class="w-4 h-4"></i> ${LatexService.escapeAttr(caption || 'Video')}</span>
          </div>
          <video controls playsinline class="w-full rounded-2xl bg-black max-h-[420px]" src="${LatexService.escapeAttr(parsed.embedUrl)}"></video>
        </div>`;
    }

    return `
      <div class="lesson-card lesson-media-card">
        ${caption ? `<div class="lesson-card-head"><span class="lesson-card-badge"><i data-lucide="image" class="w-4 h-4"></i> ${LatexService.escapeAttr(caption)}</span><span class="lesson-card-hint">Toca para ampliar</span></div>` : ''}
        <img src="${LatexService.escapeAttr(parsed.embedUrl)}" alt="${LatexService.escapeAttr(caption || 'Imagen de la lección')}" class="lesson-media-img cursor-pointer" onclick="openLightbox('${LatexService.escapeAttr(parsed.embedUrl)}')" loading="lazy" />
      </div>`;
  }

  static _buildWidgetHTML(content, customTitle) {
    const isLight = typeof document !== 'undefined' && document.documentElement?.getAttribute('data-theme-mode') === 'light';
    const doc = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:14px;font-family:Inter,system-ui,sans-serif;background:${isLight ? '#f8fafc' : '#111625'};color:${isLight ? '#0f172a' : '#f1f5f9'};overflow-x:hidden;}*{box-sizing:border-box;}</style></head><body>${content}</body></html>`;
    return `
      <div class="lesson-card lesson-widget-card">
        <div class="lesson-card-head">
          <span class="lesson-card-badge"><i data-lucide="cpu" class="w-4 h-4"></i> ${LatexService.escapeAttr(customTitle || 'Simulación Interactiva')}</span>
          <span class="lesson-card-hint">Widget aislado</span>
        </div>
        <iframe class="lesson-widget-iframe" sandbox="allow-scripts" srcdoc="${LatexService.escapeAttr(doc)}" loading="lazy"></iframe>
      </div>`;
  }

  // ==================== HIDRATACIÓN INTERACTIVA ====================

  static _bindInteractiveBlocks(container, ui) {
    // 1. Pasos desplegables
    container.querySelectorAll('[data-step-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        btn.closest('[data-step-item]')?.classList.toggle('open');
      });
    });

    // 2. Flashcards giratorias
    container.querySelectorAll('[data-flashcard]').forEach(card => {
      card.addEventListener('click', () => {
        card.classList.toggle('flipped');
      });
    });

    // 3. Mini-Quizzes interactivos
    container.querySelectorAll('[data-lesson-quiz]').forEach(quiz => {
      const correctIdx = parseInt(quiz.getAttribute('data-correct'), 10);
      const explanation = quiz.getAttribute('data-explanation') || '';
      const feedback = quiz.querySelector('[data-quiz-feedback]');
      const opts = quiz.querySelectorAll('[data-quiz-opt]');

      opts.forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.getAttribute('data-quiz-opt'), 10);
          const isOk = idx === correctIdx;

          opts.forEach(b => {
            const bIdx = parseInt(b.getAttribute('data-quiz-opt'), 10);
            b.classList.remove('correct', 'wrong');
            if (bIdx === correctIdx) b.classList.add('correct');
            else if (bIdx === idx && !isOk) b.classList.add('wrong');
          });

          if (feedback) {
            feedback.className = `lesson-quiz-feedback ${isOk ? 'ok' : 'err'}`;
            feedback.innerHTML = `
              <div class="flex items-start gap-2">
                <i data-lucide="${isOk ? 'check-circle' : 'x-circle'}" class="w-4 h-4 shrink-0 mt-0.5"></i>
                <div>
                  <strong>${isOk ? '¡Correcto!' : 'Revisa la respuesta correcta:'}</strong>
                  ${explanation ? `<div class="mt-1 opacity-90">${this._renderInlineRich(explanation)}</div>` : ''}
                </div>
              </div>`;
            LatexService.renderMath(feedback);
            ui?.updateIcons(feedback);
          }
        });
      });
    });
  }

  static async _renderMermaidBlocks(container, mermaids) {
    try {
      await this._loadScript('mermaid', CDN_LIBS.mermaid);
      const isLight = document.documentElement.getAttribute('data-theme-mode') === 'light';
      window.mermaid.initialize({
        startOnLoad: false,
        theme: isLight ? 'default' : 'dark',
        securityLevel: 'strict',
        fontFamily: 'Inter, sans-serif'
      });

      for (const item of mermaids) {
        const el = container.querySelector(`#${item.id}`);
        if (!el) continue;
        try {
          const { svg } = await window.mermaid.render(`${item.id}-svg`, item.code);
          el.innerHTML = svg;
        } catch (err) {
          el.innerHTML = `<div class="text-xs text-amber-300 p-3 bg-amber-500/10 rounded-xl border border-amber-500/20">Error en sintaxis Mermaid: ${LatexService.escapeAttr(err.message || String(err))}</div>`;
        }
      }
    } catch (e) {
      mermaids.forEach(item => {
        const el = container.querySelector(`#${item.id}`);
        if (el) el.innerHTML = `<div class="text-xs text-red-400 p-3">No se pudo cargar Mermaid: ${e.message}</div>`;
      });
    }
  }

  static async _renderPlotlyBlocks(container, plots2d, plots3d) {
    try {
      await this._loadScript('plotly', CDN_LIBS.plotly);
      const isLight = document.documentElement.getAttribute('data-theme-mode') === 'light';
      const fontColor = isLight ? '#0f172a' : '#e2e8f0';
      const gridColor = isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.12)';
      const paperBg = 'rgba(0,0,0,0)';

      // Gráficas 2D
      for (const item of plots2d) {
        const el = container.querySelector(`#${item.id}`);
        if (!el) continue;
        try {
          const cfg = this.safeParseJSON(item.raw);
          const traces = [];
          const palette = ['#9b87f5', '#38bdf8', '#f472b6', '#34d399', '#fbbf24'];

          if (cfg.fn || Array.isArray(cfg.fns)) {
            const fns = cfg.fn ? [{ expr: cfg.fn, name: cfg.label || `f(x) = ${cfg.fn}` }] : cfg.fns;
            const [xMin, xMax] = Array.isArray(cfg.xRange) ? cfg.xRange : [-10, 10];
            const steps = Math.min(400, Math.max(80, Number(cfg.samples) || 180));
            const dx = (xMax - xMin) / steps;

            fns.forEach((fItem, idx) => {
              const expr = typeof fItem === 'string' ? fItem : fItem.expr || fItem.fn;
              const evaluator = this.compileMathExpression(expr);
              const xs = [];
              const ys = [];
              for (let i = 0; i <= steps; i++) {
                const x = xMin + i * dx;
                xs.push(x);
                ys.push(evaluator(x));
              }
              traces.push({
                x: xs,
                y: ys,
                type: 'scatter',
                mode: 'lines',
                name: typeof fItem === 'string' ? expr : (fItem.name || expr),
                line: { color: fItem.color || palette[idx % palette.length], width: 3 }
              });
            });
          } else if (Array.isArray(cfg.traces)) {
            cfg.traces.forEach((t, idx) => {
              traces.push({
                type: t.type || 'scatter',
                mode: t.mode || 'lines+markers',
                marker: { color: palette[idx % palette.length] },
                ...t
              });
            });
          } else if (Array.isArray(cfg.x) && Array.isArray(cfg.y)) {
            traces.push({
              x: cfg.x,
              y: cfg.y,
              type: cfg.type || 'bar',
              name: cfg.label || '',
              marker: { color: palette[0] }
            });
          }

          el.innerHTML = '';
          window.Plotly.newPlot(el, traces, {
            title: cfg.title ? { text: cfg.title, font: { color: fontColor, size: 14 } } : undefined,
            paper_bgcolor: paperBg,
            plot_bgcolor: paperBg,
            font: { color: fontColor, family: 'Inter, sans-serif', size: 12 },
            margin: { l: 44, r: 18, t: cfg.title ? 38 : 16, b: 42 },
            xaxis: { title: cfg.xLabel || 'x', gridcolor: gridColor, zerolinecolor: '#9b87f5' },
            yaxis: { title: cfg.yLabel || 'y', gridcolor: gridColor, zerolinecolor: '#9b87f5' },
            legend: { orientation: 'h', y: -0.22 },
            autosize: true
          }, { responsive: true, displayModeBar: false });
        } catch (err) {
          el.innerHTML = `<div class="text-xs text-amber-300 p-3 bg-amber-500/10 rounded-xl border border-amber-500/20">Error en gráfica 2D: ${LatexService.escapeAttr(err.message)}</div>`;
        }
      }

      // Figuras y Gráficas 3D
      for (const item of plots3d) {
        const el = container.querySelector(`#${item.id}`);
        if (!el) continue;
        try {
          const cfg = this.safeParseJSON(item.raw);
          const traces = this._build3DTraces(cfg);
          el.innerHTML = '';
          window.Plotly.newPlot(el, traces, {
            title: cfg.title ? { text: cfg.title, font: { color: fontColor, size: 14 } } : undefined,
            paper_bgcolor: paperBg,
            plot_bgcolor: paperBg,
            font: { color: fontColor, family: 'Inter, sans-serif', size: 11 },
            margin: { l: 0, r: 0, t: cfg.title ? 34 : 6, b: 0 },
            scene: {
              bgcolor: paperBg,
              xaxis: { title: cfg.xLabel || 'X', gridcolor: gridColor, color: fontColor },
              yaxis: { title: cfg.yLabel || 'Y', gridcolor: gridColor, color: fontColor },
              zaxis: { title: cfg.zLabel || 'Z', gridcolor: gridColor, color: fontColor }
            },
            autosize: true
          }, { responsive: true, displayModeBar: false });
        } catch (err) {
          el.innerHTML = `<div class="text-xs text-amber-300 p-3 bg-amber-500/10 rounded-xl border border-amber-500/20">Error en figura 3D: ${LatexService.escapeAttr(err.message)}</div>`;
        }
      }
    } catch (e) {
      [...plots2d, ...plots3d].forEach(item => {
        const el = container.querySelector(`#${item.id}`);
        if (el) el.innerHTML = `<div class="text-xs text-red-400 p-3">No se pudo cargar Plotly: ${e.message}</div>`;
      });
    }
  }

  static _build3DTraces(cfg) {
    const colorscale = [[0, '#38bdf8'], [0.5, '#9b87f5'], [1, '#f472b6']];

    // 1. Superficie z = f(x, y)
    if (cfg.fn) {
      const evaluator = this.compileMathExpression(cfg.fn);
      const [xMin, xMax] = Array.isArray(cfg.xRange) ? cfg.xRange : [-3, 3];
      const [yMin, yMax] = Array.isArray(cfg.yRange) ? cfg.yRange : [-3, 3];
      const n = Math.min(48, Math.max(16, Number(cfg.samples) || 28));
      const xs = [];
      const ys = [];
      const zs = [];
      for (let i = 0; i <= n; i++) xs.push(xMin + (i * (xMax - xMin)) / n);
      for (let j = 0; j <= n; j++) {
        const y = yMin + (j * (yMax - yMin)) / n;
        ys.push(y);
        const row = [];
        for (let i = 0; i <= n; i++) row.push(evaluator(xs[i], y));
        zs.push(row);
      }
      return [{ type: 'surface', x: xs, y: ys, z: zs, colorscale, showscale: false, opacity: 0.92 }];
    }

    // 2. Sólidos geométricos 3D predefinidos (sphere, cylinder, cone, torus, cube)
    if (cfg.solid) {
      const s = String(cfg.solid).toLowerCase();
      const r = Number(cfg.radius) || 2;
      const h = Number(cfg.height) || 4;
      const n = 28;
      const x = [], y = [], z = [];

      if (s === 'sphere' || s === 'esfera') {
        for (let i = 0; i <= n; i++) {
          const theta = (i * Math.PI) / n;
          const rx = [], ry = [], rz = [];
          for (let j = 0; j <= n; j++) {
            const phi = (j * 2 * Math.PI) / n;
            rx.push(r * Math.sin(theta) * Math.cos(phi));
            ry.push(r * Math.sin(theta) * Math.sin(phi));
            rz.push(r * Math.cos(theta));
          }
          x.push(rx); y.push(ry); z.push(rz);
        }
        return [{ type: 'surface', x, y, z, colorscale, showscale: false, opacity: 0.92 }];
      }

      if (s === 'cylinder' || s === 'cilindro' || s === 'cone' || s === 'cono') {
        for (let i = 0; i <= n; i++) {
          const frac = i / n;
          const rad = (s === 'cone' || s === 'cono') ? r * (1 - frac) : r;
          const zVal = frac * h;
          const rx = [], ry = [], rz = [];
          for (let j = 0; j <= n; j++) {
            const phi = (j * 2 * Math.PI) / n;
            rx.push(rad * Math.cos(phi));
            ry.push(rad * Math.sin(phi));
            rz.push(zVal);
          }
          x.push(rx); y.push(ry); z.push(rz);
        }
        return [{ type: 'surface', x, y, z, colorscale, showscale: false, opacity: 0.92 }];
      }

      if (s === 'torus' || s === 'toro' || s === 'dona') {
        const R = Number(cfg.majorRadius) || 3;
        const rr = Number(cfg.minorRadius) || 1;
        for (let i = 0; i <= n; i++) {
          const u = (i * 2 * Math.PI) / n;
          const rx = [], ry = [], rz = [];
          for (let j = 0; j <= n; j++) {
            const v = (j * 2 * Math.PI) / n;
            rx.push((R + rr * Math.cos(v)) * Math.cos(u));
            ry.push((R + rr * Math.cos(v)) * Math.sin(u));
            rz.push(rr * Math.sin(v));
          }
          x.push(rx); y.push(ry); z.push(rz);
        }
        return [{ type: 'surface', x, y, z, colorscale, showscale: false, opacity: 0.92 }];
      }

      // Cubo / prisma por mesh3d
      const half = (Number(cfg.size) || 2) / 2;
      return [{
        type: 'mesh3d',
        x: [-half, -half, half, half, -half, -half, half, half],
        y: [-half, half, half, -half, -half, half, half, -half],
        z: [-half, -half, -half, -half, half, half, half, half],
        i: [7, 0, 0, 0, 4, 4, 6, 6, 4, 0, 3, 2],
        j: [3, 4, 1, 2, 5, 6, 5, 2, 0, 1, 6, 3],
        k: [0, 7, 2, 3, 6, 7, 1, 1, 5, 5, 7, 6],
        color: '#9b87f5',
        opacity: 0.82
      }];
    }

    // 3. Vectores 3D
    if (Array.isArray(cfg.vectors)) {
      const palette = ['#9b87f5', '#38bdf8', '#f472b6', '#34d399'];
      return cfg.vectors.map((v, idx) => {
        const vec = Array.isArray(v) ? v : (v.coords || [1, 1, 1]);
        const name = Array.isArray(v) ? `v${idx + 1} (${vec.join(', ')})` : (v.name || `v${idx + 1}`);
        return {
          type: 'scatter3d',
          mode: 'lines+markers',
          name,
          x: [0, vec[0]],
          y: [0, vec[1]],
          z: [0, vec[2]],
          line: { width: 6, color: palette[idx % palette.length] },
          marker: { size: 5, color: palette[idx % palette.length] }
        };
      });
    }

    if (Array.isArray(cfg.traces)) return cfg.traces;
    throw new Error('Define "fn", "solid" o "vectors" en :::graph3d');
  }
}
