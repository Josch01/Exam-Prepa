// ============================================================
//  LatexService — Procesamiento LaTeX, KaTeX y utilidades texto
// ============================================================

import { KATEX_DELIMITERS } from '../config/supabase.js';

export class LatexService {
  /**
   * Escapa atributos HTML para prevenir XSS / comillas rotas.
   */
  static escapeAttr(str) {
    return String(str || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /**
   * Convierte links de Google Drive a URLs directas de imagen.
   */
  static fixDriveUrl(url) {
    if (!url) return url;
    const m = url.match(/drive\.google\.com\/file\/d\/([^/]+)/);
    if (m) return 'https://lh3.googleusercontent.com/d/' + m[1];
    return url;
  }

  /**
   * Iniciales para avatares.
   */
  static initials(name) {
    return String(name || '?')
      .split(' ')
      .slice(0, 2)
      .map(w => w[0])
      .join('')
      .toUpperCase();
  }

  /**
   * Extrae la etiqueta de unidad de la descripción ("Unidad 1: ...", "Unidad 2: ...").
   */
  static extractUnit(description) {
    if (!description) return null;
    const m = description.match(/^(Unidad\s+\d+)/i);
    return m ? m[1] : null;
  }

  /**
   * Ordenamiento natural: "Módulo 5" < "Módulo 10" < "Módulo 11".
   */
  static naturalSort(a, b) {
    const re = /(\d+)/g;
    const aParts = String(a).split(re);
    const bParts = String(b).split(re);
    for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
      const ax = aParts[i] || '';
      const bx = bParts[i] || '';
      if (/^\d+$/.test(ax) && /^\d+$/.test(bx)) {
        const diff = parseInt(ax, 10) - parseInt(bx, 10);
        if (diff !== 0) return diff;
      } else {
        const cmp = ax.localeCompare(bx, 'es', { sensitivity: 'base' });
        if (cmp !== 0) return cmp;
      }
    }
    return 0;
  }

  /**
   * Renderiza expresiones matemáticas en un elemento DOM con KaTeX auto-render.
   */
  static renderMath(element) {
    if (!element || typeof window.renderMathInElement !== 'function') return;
    window.renderMathInElement(element, { delimiters: KATEX_DELIMITERS });
  }

  /**
   * Escapa HTML, convierte `\\` o `\n` en `<br>`, y `\rule{...}{...}` en líneas de relleno.
   * Protege bloques matemáticos para que KaTeX (renderMathInElement) procese la salida final.
   */
  static formatLatexText(text) {
    if (!text) return '';

    const mathBlocks = [];
    let safe = text;

    safe = safe.replace(/\$\$[\s\S]+?\$\$/g, m => { mathBlocks.push(m); return `\x00MATH${mathBlocks.length - 1}\x00`; });
    safe = safe.replace(/\\\[[\s\S]+?\\\]/g, m => { mathBlocks.push(m); return `\x00MATH${mathBlocks.length - 1}\x00`; });
    safe = safe.replace(/\$[^\$]+?\$/g, m => { mathBlocks.push(m); return `\x00MATH${mathBlocks.length - 1}\x00`; });
    safe = safe.replace(/\\\([\s\S]+?\\\)/g, m => { mathBlocks.push(m); return `\x00MATH${mathBlocks.length - 1}\x00`; });
    safe = safe.replace(/\\begin\{equation\*?\}[\s\S]+?\\end\{equation\*?\}/g, m => { mathBlocks.push(m); return `\x00MATH${mathBlocks.length - 1}\x00`; });

    safe = safe.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    safe = safe.replace(
      /\\rule\{[^}]+\}\{[^}]+\}/g,
      '<span style="display:inline-block;border-bottom:1px solid currentColor;min-width:3rem;margin:0 4px;"></span>'
    );

    safe = safe.replace(/\\textbf\{([^}]+)\}/g, (m, p1) => `<strong>${p1}</strong>`);
    safe = safe.replace(/\\textit\{([^}]+)\}/g, (m, p1) => `<em>${p1}</em>`);
    safe = safe.replace(/\\underline\{([^}]+)\}/g, (m, p1) => `<u>${p1}</u>`);

    safe = safe.replace(/\\\\/g, '<br>').replace(/\n/g, '<br>');

    safe = safe.replace(/\\begin\{enumerate\}(?:\[.*?\])?/g, '<ol class="list-decimal ml-6 mb-4 space-y-1">');
    safe = safe.replace(/\\end\{enumerate\}/g, '</ol>');
    safe = safe.replace(/\\item\s+/g, '<li>');

    safe = safe.replace(/\x00MATH(\d+)\x00/g, (m, idx) => mathBlocks[parseInt(idx, 10)]);

    return safe;
  }

  /**
   * Procesa texto con LaTeX renderizando KaTeX directamente a HTML (usado en justificaciones y Live Quiz).
   */
  static processRichLatex(raw) {
    if (!raw) return '';

    const mathBlocks = [];
    const placeholder = (i) => `\x00MATH${i}\x00`;

    function renderKatex(math, display) {
      try {
        return typeof window.katex !== 'undefined'
          ? window.katex.renderToString(math.trim(), { displayMode: display, throwOnError: false })
          : (display ? `\\[${math}\\]` : `$${math}$`);
      } catch {
        return display ? `[${math}]` : `$${math}$`;
      }
    }

    let t = raw;

    t = t.replace(/\\begin\{equation\*?\}([\s\S]+?)\\end\{equation\*?\}/gi, (_, math) => {
      const idx = mathBlocks.length; mathBlocks.push(renderKatex(math, true)); return placeholder(idx);
    });
    t = t.replace(/\\\[([\s\S]+?)\\\]/g, (_, math) => {
      const idx = mathBlocks.length; mathBlocks.push(renderKatex(math, true)); return placeholder(idx);
    });
    t = t.replace(/\$\$([\s\S]+?)\$\$/g, (_, math) => {
      const idx = mathBlocks.length; mathBlocks.push(renderKatex(math, true)); return placeholder(idx);
    });
    t = t.replace(/\\\(([\s\S]+?)\\\)/g, (_, math) => {
      const idx = mathBlocks.length; mathBlocks.push(renderKatex(math, false)); return placeholder(idx);
    });
    t = t.replace(/\$([^\$]+?)\$/g, (_, math) => {
      const idx = mathBlocks.length; mathBlocks.push(renderKatex(math, false)); return placeholder(idx);
    });

    t = t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    t = t.replace(/\\textbf\{([^}]*)\}/g, '<strong>$1</strong>');
    t = t.replace(/\\textit\{([^}]*)\}/g, '<em>$1</em>');
    t = t.replace(/\\emph\{([^}]*)\}/g, '<em>$1</em>');
    t = t.replace(/\\underline\{([^}]*)\}/g, '<u>$1</u>');
    t = t.replace(/\\texttt\{([^}]*)\}/g, '<code>$1</code>');
    t = t.replace(/\\textsc\{([^}]*)\}/g, '<span style="font-variant:small-caps">$1</span>');
    t = t.replace(/\\textsuperscript\{([^}]*)\}/g, '<sup>$1</sup>');
    t = t.replace(/\\textsubscript\{([^}]*)\}/g, '<sub>$1</sub>');
    t = t.replace(/\\text\{([^}]*)\}/g, '$1');

    t = t.replace(/\\\\/g, '<br>');
    t = t.replace(/\\newline/g, '<br>');
    t = t.replace(/\\linebreak/g, '<br>');
    t = t.replace(/\\par\b/g, '</p><p>');
    t = t.replace(/\\noindent\b/g, '');

    t = t.replace(/\\begin\{enumerate\}(?:\[.*?\])?/g, '<ol class="list-decimal ml-6 mb-4 space-y-1">');
    t = t.replace(/\\end\{enumerate\}/g, '</ol>');
    t = t.replace(/\\begin\{itemize\}/g, '<ul class="list-disc ml-6 mb-4 space-y-1">');
    t = t.replace(/\\end\{itemize\}/g, '</ul>');
    t = t.replace(/\\item\s+/g, '<li>');

    t = t.replace(/\\qquad/g, '&emsp;&emsp;');
    t = t.replace(/\\quad/g, '&emsp;');
    t = t.replace(/\\[,;:]/g, '&thinsp;');
    t = t.replace(/\\hspace\{[^}]*\}/g, '&emsp;');
    t = t.replace(/\\vspace\{[^}]*\}/g, '<br>');
    t = t.replace(/\\ldots|\\dots|\\cdots/g, '…');
    t = t.replace(/\\%/g, '%');
    t = t.replace(/\\#/g, '#');
    t = t.replace(/\\rule\{[^}]*\}\{[^}]*\}/g, '<span class="lq-blank">______</span>');

    t = t.replace(/\x00MATH(\d+)\x00/g, (_, i) => mathBlocks[+i] || '');

    return t;
  }

  /**
   * Parsea preguntas LaTeX en formato enumerate/\item.
   */
  static parseLatexQuestions(rawText) {
    if (!rawText) return [];
    const text = rawText.replace(/\r\n/g, '\n').replace(/(?<!\\)%[^\n]*/g, '');

    const tokens = [];
    const tokenRe = /\\(item|begin|end)\b/gi;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      tokens.push({ type: match[1].toLowerCase(), index: match.index, length: match[0].length });
    }

    const questionChunks = [];
    let depth = 0;
    let lastIdx = -1;

    tokens.forEach(t => {
      if (t.type === 'begin') {
        depth++;
      } else if (t.type === 'end') {
        if (depth === 1 && lastIdx !== -1) {
          questionChunks.push(text.substring(lastIdx, t.index));
          lastIdx = -1;
        }
        depth--;
      } else if (t.type === 'item') {
        if (depth <= 1) {
          if (lastIdx !== -1) {
            questionChunks.push(text.substring(lastIdx, t.index));
          }
          lastIdx = t.index;
        }
      }
    });

    if (lastIdx !== -1) {
      questionChunks.push(text.substring(lastIdx));
    }

    const questions = [];
    questionChunks.forEach(chunk => {
      const beginTagRe = /\\begin\{(enumerate|itemize|tasks|description)\}/gi;
      let lastBeginMatch = null;
      let bm;
      while ((bm = beginTagRe.exec(chunk)) !== null) {
        lastBeginMatch = bm;
      }

      if (lastBeginMatch) {
        const lastBeginIdx = lastBeginMatch.index;
        const envName = lastBeginMatch[1];
        const endTagStr = `\\end{${envName}}`;
        const lastEndIdx = chunk.toLowerCase().lastIndexOf(endTagStr.toLowerCase());

        if (lastEndIdx !== -1 && lastEndIdx > lastBeginIdx) {
          let qText = chunk.substring(0, lastBeginIdx).trim();
          qText = qText.replace(/^\\item\b/i, '').trim();

          const optsRaw = chunk.substring(lastBeginIdx + lastBeginMatch[0].length, lastEndIdx).trim();
          const options = [];
          const optRe = /\\item\b\s*([\s\S]*?)(?=\\item\b|$)/gi;
          let om;
          while ((om = optRe.exec(optsRaw)) !== null) {
            const opt = om[1].trim();
            if (opt) options.push(opt);
          }

          if (qText && options.length >= 2) {
            questions.push({ text: qText, options, correct: 0 });
          }
        }
      }
    });

    return questions;
  }

  /**
   * Parsea respuestas en formato "\item 1. C" o "1) C".
   */
  static parseLatexAnswers(rawText) {
    const text = rawText.replace(/\r\n/g, '\n').replace(/(?<!\\)%[^\n]*/g, '');
    const map = {};
    const re = /(?:\\item\s+)?(\d+)[.)]\s*([A-Ea-e])/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const num = parseInt(m[1], 10);
      const idx = 'ABCDE'.indexOf(m[2].toUpperCase());
      if (idx >= 0) map[num] = idx;
    }
    return map;
  }

  /**
   * Parsea justificaciones numeradas o con \item.
   */
  static parseLatexJustifications(rawText) {
    const text = rawText
      .replace(/\r\n/g, '\n')
      .replace(/(?<!\\)%[^\n]*/g, '')
      .replace(/\\begin\{[^}]+\}/g, '')
      .replace(/\\end\{[^}]+\}/g, '')
      .trim();

    const map = {};

    if (/\\item/.test(text) && !/^\d+[.)]/.test(text.trimStart())) {
      const parts = text.split(/\\item\s+/).filter(s => s.trim());
      parts.forEach((part, i) => {
        map[i + 1] = part.replace(/\s+/g, ' ').trim();
      });
      return map;
    }

    const lines = text.split('\n');
    let current = null;
    let buffer = [];

    const flush = () => {
      if (current !== null && buffer.length) {
        map[current] = buffer
          .join(' ')
          .replace(/\\item\s+/g, '• ')
          .replace(/\s+/g, ' ')
          .trim();
      }
    };

    lines.forEach(line => {
      const m = line.match(/^(\d+)[.)]\s+(.+)/);
      if (m) {
        flush();
        current = parseInt(m[1], 10);
        buffer = [m[2].trim()];
      } else if (current !== null && line.trim()) {
        buffer.push(line.trim());
      }
    });
    flush();
    return map;
  }

  /**
   * Formatea una lista de preguntas estructuradas de vuelta a texto LaTeX del editor.
   */
  static formatExamToLatex(questions) {
    let latex = `\\section*{Sección de Preguntas}\n\n`;
    const letters = ['a', 'b', 'c', 'd', 'e'];

    (questions || []).forEach(q => {
      latex += `\\question ${q.text}\n`;
      if (q.image) {
        latex += `\\includegraphics{${q.image}}\n`;
      }
      (q.options || []).forEach((opt, i) => {
        latex += `${letters[i]}) ${opt}\n`;
      });
      latex += `\n`;
    });

    latex += `\\section*{Sección de Respuestas}\n`;
    (questions || []).forEach((q, idx) => {
      const letter = letters[q.correct] || 'a';
      latex += `${idx + 1}.${letter}\n`;
    });
    latex += `\n`;

    latex += `\\section*{Sección de Justificación}\n`;
    (questions || []).forEach((q, idx) => {
      if (q.justification) {
        latex += `${idx + 1}. ${q.justification}\n`;
      } else {
        latex += `${idx + 1}. \n`;
      }
    });

    return latex;
  }

  /**
   * Parsea texto LaTeX del editor académico en preguntas estructuradas.
   */
  static parseEditorLatex(latexStr) {
    if (!latexStr) return [];
    const cleanStr = latexStr.replace(/\r\n/g, '\n');

    const sectionRegex = /\\section\*?\s*\{([^}]+)\}/gi;
    const sections = [];
    let match;
    while ((match = sectionRegex.exec(cleanStr)) !== null) {
      sections.push({
        name: match[1].trim(),
        index: match.index,
        length: match[0].length
      });
    }

    let questionsText = '';
    let answersText = '';
    let justificationsText = '';

    for (let i = 0; i < sections.length; i++) {
      const current = sections[i];
      const name = current.name.toLowerCase();
      const startIdx = current.index + current.length;
      const endIdx = (i + 1 < sections.length) ? sections[i + 1].index : cleanStr.length;
      const content = cleanStr.substring(startIdx, endIdx);

      if (name.includes('pregunta')) {
        questionsText = content;
      } else if (name.includes('respuesta')) {
        answersText = content;
      } else if (name.includes('justifica')) {
        justificationsText = content;
      }
    }

    if (sections.length === 0) {
      questionsText = cleanStr;
    }

    const qChunks = questionsText.split(/\\question\b/gi);
    const questionsList = [];
    const startIndex = questionsText.toLowerCase().includes('\\question') ? 1 : 0;

    for (let i = startIndex; i < qChunks.length; i++) {
      const chunk = qChunks[i];
      if (!chunk.trim()) continue;

      let image = '';
      const cleanedChunk = chunk.replace(/\\(?:includegraphics|image)\{([^}]+)\}/gi, (m, g1) => {
        image = g1.trim();
        return '';
      });

      const lines = cleanedChunk.split('\n');
      const qTextParts = [];
      const options = [];
      let currentOpt = null;

      for (const line of lines) {
        const optMatch = line.match(/^\s*([a-eA-E])[).]\s*(.*)/);
        if (optMatch) {
          if (currentOpt !== null) {
            options.push(currentOpt.text.trim());
          }
          currentOpt = { letter: optMatch[1].toLowerCase(), text: optMatch[2] };
        } else {
          if (currentOpt !== null) {
            currentOpt.text += '\n' + line;
          } else if (line.trim() !== '' || qTextParts.length > 0) {
            qTextParts.push(line);
          }
        }
      }
      if (currentOpt !== null) {
        options.push(currentOpt.text.trim());
      }

      const text = qTextParts.join('\n').trim();
      if (text) {
        questionsList.push({
          text,
          options,
          image,
          correct: 0,
          justification: ''
        });
      }
    }

    const ansMap = {};
    for (const line of answersText.split('\n')) {
      const m = line.match(/^\s*(\d+)\s*[.):-]?\s*([a-eA-E])\b/);
      if (m) {
        const qNum = parseInt(m[1], 10);
        const idx = 'abcde'.indexOf(m[2].toLowerCase());
        if (idx >= 0) ansMap[qNum] = idx;
      }
    }

    const justMap = {};
    let currentQNum = null;
    let currentText = '';
    for (const line of justificationsText.split('\n')) {
      const m = line.match(/^\s*(\d+)\s*[.):-]\s*(.*)/);
      if (m) {
        if (currentQNum !== null) {
          justMap[currentQNum] = currentText.trim();
        }
        currentQNum = parseInt(m[1], 10);
        currentText = m[2];
      } else if (currentQNum !== null) {
        currentText += '\n' + line;
      }
    }
    if (currentQNum !== null) {
      justMap[currentQNum] = currentText.trim();
    }

    questionsList.forEach((q, idx) => {
      const qNum = idx + 1;
      if (ansMap[qNum] !== undefined) q.correct = ansMap[qNum];
      if (justMap[qNum] !== undefined) q.justification = justMap[qNum];
    });

    return questionsList;
  }
}
