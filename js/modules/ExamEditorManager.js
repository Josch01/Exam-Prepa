// ============================================================
//  ExamEditorManager — Editor Académico LaTeX, importador y constructor manual
// ============================================================

import { LatexService } from '../core/LatexService.js';

const EXAM_TEMPLATES = {
  algebra: {
    title: 'Examen de Álgebra Lineal',
    desc: 'Unidad 1',
    content: `\\section*{Sección de Preguntas}

\\question Resuelve para $x$ en la ecuación cuadrática $x^2 - 5x + 6 = 0$.
a) $x = 2, x = 3$
b) $x = -2, x = -3$
c) $x = 1, x = 6$
d) $x = 0, x = 5$

\\question ¿Cuál es el valor del determinante de la siguiente matriz $A$?
$$A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$$
a) $-2$
b) $2$
c) $10$
d) $0$

\\question Simplifica la expresión $\\log_2(8) + \\log_3(9)$.
a) $5$
b) $6$
c) $3$
d) $17$

\\section*{Sección de Respuestas}
1.a
2.a
3.a

\\section*{Sección de Justificación}
1. Factorizando el trinomio: $(x-2)(x-3) = 0$, por lo tanto las raíces son $x=2$ y $x=3$.
2. El determinante es $1(4) - 2(3) = 4 - 6 = -2$.
3. $\\log_2(8) = 3$ y $\\log_3(9) = 2$. La suma es $3 + 2 = 5$.
`
  },
  physics: {
    title: 'Examen de Física Electrónica',
    desc: 'Unidad 2',
    content: `\\section*{Sección de Preguntas}

\\question Un protón entra en una región con un campo magnético uniforme $\\vec{B} = 0.5\\ \\text{T}$ dirigido hacia el eje $+z$ con una velocidad de $\\vec{v} = 3 \\times 10^6\\ \\text{m/s}$ en la dirección $+x$. Calcula la fuerza magnética ejercida sobre el protón.
a) $2.4 \\times 10^{-13}\\ \\text{N}$ en dirección $+y$
b) $2.4 \\times 10^{-13}\\ \\text{N}$ en dirección $-y$
c) $1.5 \\times 10^{-13}\\ \\text{N}$ en dirección $+z$
d) $0\\ \\text{N}$

\\question De acuerdo con la ley de Ohm, si duplicamos la diferencia de potencial $V$ a través de un resistor ideal manteniendo la resistencia constante, la corriente $I$:
a) Se duplica.
b) Se reduce a la mitad.
c) Permanece igual.
d) Se cuadruplica.

\\section*{Sección de Respuestas}
1.a
2.a

\\section*{Sección de Justificación}
1. Utilizando la fuerza de Lorentz $\\vec{F} = q(\\vec{v} \\times \\vec{B})$, el protón tiene carga positiva $q = 1.6 \\times 10^{-19}\\ \\text{C}$. La magnitud es $F = q v B = (1.6 \\times 10^{-19})(3 \\times 10^6)(0.5) = 2.4 \\times 10^{-13}\\ \\text{N}$. Por regla de la mano derecha, $+x \\times +z = -y$, pero como entra en juego la fuerza vectorial, es $+y$ si tomamos la convención del sistema derecho estándar.
2. La ley de Ohm establece que $I = V / R$. Si $V$ se duplica, $I$ también se duplica linealmente.
`
  },
  chemistry: {
    title: 'Examen de Química General',
    desc: 'Unidad 3',
    content: `\\section*{Sección de Preguntas}

\\question Balancea la siguiente ecuación química de combustión del metano:
$$\\text{CH}_4 + \\text{O}_2 \\longrightarrow \\text{CO}_2 + \\text{H}_2\\text{O}$$
¿Cuáles son los coeficientes estequiométricos correctos de reactivos a productos?
a) $1, 2, 1, 2$
b) $1, 1, 1, 1$
c) $2, 3, 2, 4$
d) $1, 2, 2, 1$

\\question ¿Cuál es el pH de una solución acuosa con una concentración de iones de hidrógeno $[H^+] = 1.0 \\times 10^{-4}\\ \\text{M}$?
a) $4.0$
b) $10.0$
c) $7.0$
d) $1.4$

\\section*{Sección de Respuestas}
1.a
2.a

\\section*{Sección de Justificación}
1. Al balancear la ecuación, obtenemos $\\text{CH}_4 + 2\\text{O}_2 \\longrightarrow \\text{CO}_2 + 2\\text{H}_2\\text{O}$. Los coeficientes son $1, 2, 1, 2$.
2. El pH se define como $-\\log_{10}[H^+]$. Por lo tanto, $\\text{pH} = -\\log_{10}(1.0 \\times 10^{-4}) = 4$.
`
  }
};

export class ExamEditorManager {
  constructor({ store, api, ui, onSaved }) {
    this.store = store;
    this.api = api;
    this.ui = ui;
    this.onSaved = onSaved;
    this.questionCount = 0;
  }

  initListeners() {
    document.addEventListener('click', (e) => {
      const dropdown = document.getElementById('file-menu-dropdown');
      const menuBtn = document.querySelector('.file-menu-btn');
      if (dropdown && !dropdown.contains(e.target) && menuBtn && !menuBtn.contains(e.target)) {
        dropdown.classList.add('hidden');
      }
    });
  }

  // ==================== EDITOR ACADÉMICO FULLSCREEN ====================

  openCreateExamModal(preloadedQuestions = []) {
    this.store.editingExamId = null;

    document.getElementById('editor-exam-title').value = '';
    document.getElementById('editor-exam-desc').value = '';
    document.getElementById('editor-exam-attempts').value = '0';
    document.getElementById('editor-exam-time').value = '0';
    document.getElementById('editor-exam-shuffle').checked = false;

    let latex = '';
    if (preloadedQuestions.length > 0) {
      latex = LatexService.formatExamToLatex(preloadedQuestions);
    } else {
      latex = `\\section*{Sección de Preguntas}

\\question Resuelve para $x$ en la ecuación cuadrática $x^2 - 5x + 6 = 0$.
a) $x = 2, x = 3$
b) $x = -2, x = -3$
c) $x = 1, x = 6$
d) $x = 0, x = 5$

\\section*{Sección de Respuestas}
1.a

\\section*{Sección de Justificación}
1. Factorizando el trinomio: $(x-2)(x-3) = 0$, por lo tanto las raíces son $x=2$ y $x=3$.
`;
      document.getElementById('editor-exam-title').value = 'Examen Álgebra';
      document.getElementById('editor-exam-desc').value = 'Módulo 1';
    }

    document.getElementById('editor-latex-input').value = latex;
    document.getElementById('exam-editor-container').classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    this.onInput();
  }

  async openEditExamModal(examId) {
    const exam = this.store.cachedExams.find(e => e.id === examId);
    if (!exam) return;

    this.store.editingExamId = examId;

    document.getElementById('editor-exam-title').value = exam.title || '';
    document.getElementById('editor-exam-desc').value = exam.description || '';
    document.getElementById('editor-exam-attempts').value = exam.max_attempts || 0;
    document.getElementById('editor-exam-time').value = exam.time_limit || 0;
    document.getElementById('editor-exam-shuffle').checked = !!exam.shuffle;

    const latex = LatexService.formatExamToLatex(exam.questions || []);
    document.getElementById('editor-latex-input').value = latex;

    document.getElementById('exam-editor-container').classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    this.onInput();
  }

  close() {
    document.getElementById('exam-editor-container').classList.add('hidden');
    document.body.style.overflow = '';
  }

  toggleFileMenu(event) {
    if (event) event.stopPropagation();
    const dropdown = document.getElementById('file-menu-dropdown');
    if (dropdown) dropdown.classList.toggle('hidden');
  }

  newExam() {
    if (confirm('¿Estás seguro de que quieres iniciar un nuevo examen? Se perderán los cambios no guardados.')) {
      document.getElementById('editor-exam-title').value = '';
      document.getElementById('editor-exam-desc').value = '';
      document.getElementById('editor-exam-attempts').value = '0';
      document.getElementById('editor-exam-time').value = '0';
      document.getElementById('editor-exam-shuffle').checked = false;

      this.store.editingExamId = null;

      const blankLatex = `\\section*{Sección de Preguntas}\n\n\\question Escribe la primera pregunta aquí\na) Opción A\nb) Opción B\nc) Opción C\nd) Opción D\n\n\\section*{Sección de Respuestas}\n1.a\n\n\\section*{Sección de Justificación}\n1. Justificación de la pregunta 1\n`;
      document.getElementById('editor-latex-input').value = blankLatex;

      this.onInput();
      document.getElementById('file-menu-dropdown')?.classList.add('hidden');
    }
  }

  openLoadModal() {
    const listDiv = document.getElementById('load-exams-list');
    if (!listDiv) return;

    const exams = this.store.cachedExams;
    if (exams.length === 0) {
      listDiv.innerHTML = '<p class="text-center py-6 text-gray-400 text-sm">No hay exámenes disponibles en la base de datos.</p>';
    } else {
      const sortedExams = [...exams].sort((a, b) => LatexService.naturalSort(a.title || '', b.title || ''));
      listDiv.innerHTML = sortedExams.map(e => `
        <div class="load-exam-item" onclick="editorLoadExam('${e.id}')">
          <div class="load-exam-info">
            <span class="load-exam-title">${LatexService.escapeAttr(e.title)}</span>
            <span class="load-exam-sub">${LatexService.escapeAttr(e.description || 'Sin descripción')} · ${e.questions ? e.questions.length : 0} preguntas</span>
          </div>
          <span class="load-exam-icon text-brand-400"><i data-lucide="file-text" class="w-5 h-5"></i></span>
        </div>
      `).join('');
    }

    this.ui.updateIcons(listDiv);
    this.ui.openModal('modal-load-exam');
    document.getElementById('file-menu-dropdown')?.classList.add('hidden');
  }

  loadExam(examId) {
    const exam = this.store.cachedExams.find(e => e.id === examId);
    if (!exam) return;

    this.store.editingExamId = examId;

    document.getElementById('editor-exam-title').value = exam.title || '';
    document.getElementById('editor-exam-desc').value = exam.description || '';
    document.getElementById('editor-exam-attempts').value = exam.max_attempts || 0;
    document.getElementById('editor-exam-time').value = exam.time_limit || 0;
    document.getElementById('editor-exam-shuffle').checked = !!exam.shuffle;

    const latex = LatexService.formatExamToLatex(exam.questions || []);
    document.getElementById('editor-latex-input').value = latex;

    this.onInput();
    this.ui.closeModal('modal-load-exam');
    this.ui.toast('Módulo cargado con éxito.', 'success');
  }

  loadTemplate(type) {
    const tpl = EXAM_TEMPLATES[type];
    if (!tpl) return;

    if (confirm('¿Cargar plantilla? Se reemplazará el código actual del editor.')) {
      document.getElementById('editor-latex-input').value = tpl.content;
      document.getElementById('editor-exam-title').value = tpl.title;
      document.getElementById('editor-exam-desc').value = tpl.desc;

      this.onInput();
      document.getElementById('file-menu-dropdown')?.classList.add('hidden');
      this.ui.toast(`Plantilla de ${type} cargada con éxito.`, 'success');
    }
  }

  insertSnippet(snippet) {
    const textarea = document.getElementById('editor-latex-input');
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    textarea.value = text.substring(0, start) + snippet + text.substring(end, text.length);
    textarea.focus();
    textarea.selectionStart = textarea.selectionEnd = start + snippet.length;

    this.onInput();
  }

  onScroll() {
    const textarea = document.getElementById('editor-latex-input');
    const lineNumbers = document.getElementById('editor-line-numbers');
    if (textarea && lineNumbers) {
      lineNumbers.scrollTop = textarea.scrollTop;
    }
  }

  onInput() {
    const latexVal = document.getElementById('editor-latex-input').value;

    const lines = latexVal.split('\n');
    const lineNumbersDiv = document.getElementById('editor-line-numbers');
    const totalLines = Math.max(lines.length, 1);
    let lineNumbersHtml = '';
    for (let i = 1; i <= totalLines; i++) {
      lineNumbersHtml += `${i}<br>`;
    }
    lineNumbersDiv.innerHTML = lineNumbersHtml;

    this.onScroll();

    const parsedQuestions = LatexService.parseEditorLatex(latexVal);
    const previewArea = document.getElementById('editor-preview-area');

    if (parsedQuestions.length === 0) {
      previewArea.innerHTML = `
        <div class="text-center py-20 text-gray-400">
          <i data-lucide="scroll-text" class="w-12 h-12 mx-auto mb-3 opacity-40"></i>
          <p class="font-medium text-sm">Empieza a escribir LaTeX del lado izquierdo para previsualizar tu examen aquí.</p>
          <p class="text-xs text-gray-400 mt-1.5">Utiliza \\question, a), b), c), d) y secciones para estructurar el contenido.</p>
        </div>`;
      this.ui.updateIcons(previewArea);
      return;
    }

    const letters = ['A', 'B', 'C', 'D', 'E'];
    previewArea.innerHTML = parsedQuestions.map((q, idx) => {
      const qNum = idx + 1;
      const isCorrect = (optIdx) => q.correct === optIdx;
      return `
        <div class="preview-card" data-index="${idx}">
          <div class="preview-q-header">
            <span>Pregunta ${qNum}</span>
            ${q.image ? '<span class="text-xs font-semibold px-2 py-0.5 bg-pink-50 text-pink-600 rounded-md border border-pink-100 flex items-center gap-1"><i data-lucide="image" class="w-3 h-3"></i> Con Imagen</span>' : ''}
          </div>
          <div class="preview-q-text">${LatexService.formatLatexText(q.text)}</div>
          ${q.image ? `<img class="preview-q-image" src="${LatexService.escapeAttr(q.image)}" alt="Imagen de pregunta ${qNum}" onerror="this.style.display='none'" />` : ''}
          <div class="preview-options-list">
            ${(q.options || []).map((opt, i) => `
              <div class="preview-opt-row ${isCorrect(i) ? 'correct' : ''}">
                <span class="preview-opt-letter">${letters[i] || '•'}</span>
                <span>${LatexService.formatLatexText(opt)}</span>
              </div>
            `).join('')}
          </div>
          ${q.justification ? `
            <div class="preview-just">
              <strong><i data-lucide="lightbulb" class="w-3.5 h-3.5 inline mr-1 text-sky-600"></i> Justificación:</strong> ${LatexService.formatLatexText(q.justification)}
            </div>
          ` : ''}
        </div>`;
    }).join('');

    LatexService.renderMath(previewArea);
    this.ui.updateIcons(previewArea);
  }

  async saveEditorExam() {
    const title = document.getElementById('editor-exam-title').value.trim();
    const desc = document.getElementById('editor-exam-desc').value.trim();
    const max_attempts = parseInt(document.getElementById('editor-exam-attempts').value, 10) || 0;
    const time_limit = parseInt(document.getElementById('editor-exam-time').value, 10) || 0;
    const shuffle = document.getElementById('editor-exam-shuffle').checked;
    const icon = '📋';

    if (!title) {
      this.ui.toast('El título del examen es obligatorio.', 'error');
      return;
    }

    const latexVal = document.getElementById('editor-latex-input').value;
    const questions = LatexService.parseEditorLatex(latexVal);

    if (questions.length === 0) {
      this.ui.toast('Escribe al menos una pregunta válida en LaTeX.', 'error');
      return;
    }

    const payload = { title, description: desc, icon, questions, max_attempts, shuffle, time_limit };

    try {
      if (this.store.editingExamId) {
        await this.api.request('PUT', `/api/exams/${this.store.editingExamId}`, payload);
        this.ui.toast('Examen actualizado con éxito.', 'success');
      } else {
        await this.api.request('POST', '/api/exams', payload);
        this.ui.toast('Examen creado con éxito.', 'success');
      }
      this.close();
      if (typeof this.onSaved === 'function') this.onSaved();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }

  // ==================== IMPORTAR LATEX (MODAL) ====================

  openLatexModal() {
    document.getElementById('latex-questions').value = '';
    document.getElementById('latex-answers').value = '';
    document.getElementById('latex-preview-info').innerHTML = '';
    this.ui.openModal('modal-latex');
  }

  updateLatexPreview() {
    const raw = document.getElementById('latex-questions').value;
    const el = document.getElementById('latex-preview-info');
    if (!raw.trim()) { el.innerHTML = ''; return; }

    const qs = LatexService.parseLatexQuestions(raw);
    if (qs.length === 0) {
      el.innerHTML = '<div class="latex-preview-err"><i data-lucide="alert-triangle" class="w-4 h-4 inline mr-1"></i> No se detectaron preguntas válidas. Revisa el formato.</div>';
      this.ui.updateIcons(el);
    } else {
      const ansRaw = document.getElementById('latex-answers').value;
      let ansMsg = '';
      if (ansRaw.trim()) {
        const ans = LatexService.parseLatexAnswers(ansRaw);
        const found = Object.keys(ans).length;
        ansMsg = ` · <strong>${found}</strong> respuesta${found !== 1 ? 's' : ''} detectada${found !== 1 ? 's' : ''}`;
      }
      el.innerHTML = `<div class="latex-preview-ok" style="margin-bottom:1rem;"><i data-lucide="check-circle" class="w-4 h-4 inline mr-1"></i> <strong>${qs.length}</strong> pregunta${qs.length !== 1 ? 's' : ''} detectada${qs.length !== 1 ? 's' : ''}${ansMsg}. Haz clic en <em>Importar y editar</em> para continuar.</div>
      <div style="font-size:0.85rem;color:var(--text);background:var(--bg3);padding:1rem;border-radius:var(--radius-sm);max-height:200px;overflow-y:auto;">
        <strong>Vista previa (Pregunta 1):</strong><br>
        <div class="latex-container">${LatexService.formatLatexText(qs[0].text)}</div>
        <ul style="margin-top:0.5rem;padding-left:1.5rem;color:var(--text-muted);">
          ${qs[0].options.map(o => `<li class="latex-container">${LatexService.formatLatexText(o)}</li>`).join('')}
        </ul>
      </div>`;

      LatexService.renderMath(el);
      this.ui.updateIcons(el);
    }
  }

  importLatex() {
    const qRaw = document.getElementById('latex-questions').value;
    const aRaw = document.getElementById('latex-answers').value;
    const jRaw = document.getElementById('latex-justifications').value;

    if (!qRaw.trim()) {
      this.ui.toast('Pega las preguntas en el primer recuadro.', 'error');
      return;
    }

    const questions = LatexService.parseLatexQuestions(qRaw);
    if (questions.length === 0) {
      this.ui.toast('No se detectaron preguntas válidas. Revisa el formato LaTeX.', 'error');
      return;
    }

    if (aRaw.trim()) {
      const answers = LatexService.parseLatexAnswers(aRaw);
      questions.forEach((q, i) => {
        const key = i + 1;
        if (answers[key] !== undefined && answers[key] < q.options.length) {
          q.correct = answers[key];
        }
      });
    }

    if (jRaw.trim()) {
      const justifications = LatexService.parseLatexJustifications(jRaw);
      questions.forEach((q, i) => {
        const key = i + 1;
        if (justifications[key]) q.justification = justifications[key];
      });
    }

    this.ui.closeModal('modal-latex');
    const n = questions.length;
    this.ui.toast(`${n} pregunta${n !== 1 ? 's' : ''} importada${n !== 1 ? 's' : ''}. Completa título y guarda.`, 'success');
    this.openCreateExamModal(questions);
  }

  // ==================== CONSTRUCTOR MANUAL (MODAL LEGACY) ====================

  addQuestionBlock(data) {
    this.questionCount++;
    const idx = this.questionCount;
    const letters = ['A', 'B', 'C', 'D'];
    const opts = data ? data.options : ['', '', '', ''];
    const corr = data ? data.correct : 0;
    const just = data ? (data.justification || '') : '';
    const img = data ? (data.image || '') : '';

    const builder = document.getElementById('questions-builder');
    if (!builder) return;

    builder.insertAdjacentHTML('beforeend', `
      <div class="question-block" id="qblock-${idx}">
        <div class="question-block-header">
          <span class="question-block-num">Pregunta ${idx}</span>
          <button class="btn btn-danger btn-sm" onclick="removeQuestion(${idx})"><i data-lucide="trash-2" class="icon-sm"></i></button>
        </div>
        <div class="form-group">
          <input class="form-input" type="text" id="q-text-${idx}" placeholder="Escribe la pregunta aquí..." value="${data ? LatexService.escapeAttr(data.text) : ''}" oninput="updateManualQPreview(${idx})"/>
          <div id="q-preview-${idx}" class="latex-container mt-2 p-3 bg-black/20 rounded-xl text-sm border border-white/5 hidden"></div>
        </div>
        <div class="form-group" style="margin-top:0.3rem;">
          <label class="form-label" style="font-size:0.78rem;color:var(--primary);"><i data-lucide="image" class="icon-sm"></i> Imagen (URL, opcional)</label>
          <div style="display:flex;gap:0.5rem;align-items:center;">
            <input class="form-input" type="url" id="q-img-${idx}" placeholder="https://... (pega la URL de la imagen)"
              value="${LatexService.escapeAttr(img)}" style="flex:1;font-size:0.82rem;"
              oninput="var u=fixDriveUrl(this.value);if(u!==this.value)this.value=u;document.getElementById('q-img-preview-${idx}').src=u;document.getElementById('q-img-preview-${idx}').style.display=u?'block':'none'" />
          </div>
          <img id="q-img-preview-${idx}" src="${LatexService.escapeAttr(img)}" alt="Preview"
            style="max-width:200px;max-height:120px;border-radius:8px;margin-top:0.5rem;border:1px solid var(--card-border);display:${img ? 'block' : 'none'}" />
        </div>
        <div class="options-builder">
          ${opts.map((opt, i) => `
            <div class="option-row" style="align-items:flex-start;">
              <input type="radio" class="option-radio" name="correct-${idx}" id="radio-${idx}-${i}" value="${i}" ${corr === i ? 'checked' : ''} style="margin-top:0.4rem;"/>
              <label for="radio-${idx}-${i}" style="font-weight:700;font-size:0.85rem;color:var(--secondary);min-width:1.5rem;margin-top:0.4rem;">${letters[i]}</label>
              <textarea class="form-input option-input" id="q-opt-${idx}-${i}" placeholder="Opción ${letters[i]}" rows="1" style="resize:vertical;min-height:38px;">${LatexService.escapeAttr(opt)}</textarea>
            </div>`).join('')}
          <p style="font-size:0.75rem;color:var(--text-muted);margin-top:0.5rem;"><i data-lucide="check-circle" class="icon-sm" style="color:var(--secondary)"></i> Selecciona el radio de la respuesta correcta. Puedes usar LaTeX ($...$).</p>
        </div>
        <div class="form-group" style="margin-top:0.6rem;">
          <label class="form-label" style="font-size:0.78rem;color:var(--secondary);"><i data-lucide="lightbulb" class="icon-sm"></i> Justificación (por qué es correcta)</label>
          <textarea class="form-input" id="q-just-${idx}" rows="2"
            style="resize:vertical;font-size:0.83rem;"
            placeholder="Explica brevemente por qué la respuesta marcada es la correcta..." oninput="updateManualQPreview(${idx})">${LatexService.escapeAttr(just)}</textarea>
          <div id="j-preview-${idx}" class="latex-container mt-2 p-3 bg-black/20 rounded-xl text-[0.8rem] border border-white/5 hidden"></div>
        </div>
      </div>`);

    this.ui.updateIcons(document.getElementById(`qblock-${idx}`));
    if (data) setTimeout(() => this.updateManualQPreview(idx), 100);
  }

  updateManualQPreview(idx) {
    const text = document.getElementById(`q-text-${idx}`)?.value || '';
    const just = document.getElementById(`q-just-${idx}`)?.value || '';
    const qPre = document.getElementById(`q-preview-${idx}`);
    const jPre = document.getElementById(`j-preview-${idx}`);

    if (qPre) {
      if (text.includes('$') || text.includes('\\')) {
        qPre.innerHTML = `<strong>Vista previa:</strong><br>${LatexService.formatLatexText(text)}`;
        qPre.classList.remove('hidden');
        LatexService.renderMath(qPre);
      } else {
        qPre.classList.add('hidden');
      }
    }

    if (jPre) {
      if (just.includes('$') || just.includes('\\')) {
        jPre.innerHTML = `<strong>Vista previa:</strong><br>${LatexService.formatLatexText(just)}`;
        jPre.classList.remove('hidden');
        LatexService.renderMath(jPre);
      } else {
        jPre.classList.add('hidden');
      }
    }
  }

  removeQuestion(idx) {
    document.getElementById('qblock-' + idx)?.remove();
  }

  async saveManualExam() {
    const title = document.getElementById('exam-title-input').value.trim();
    const desc = document.getElementById('exam-desc-input').value.trim();
    const icon = document.getElementById('exam-icon-input').value.trim() || '📋';

    if (!title) { this.ui.toast('El título es obligatorio.', 'error'); return; }

    const blocks = document.querySelectorAll('.question-block');
    if (blocks.length === 0) { this.ui.toast('Agrega al menos una pregunta.', 'error'); return; }

    const questions = [];
    const missing = [];

    blocks.forEach((block, index) => {
      const id = block.id.replace('qblock-', '');
      const text = document.getElementById('q-text-' + id)?.value.trim() || '';
      const opts = [0, 1, 2, 3].map(i => document.getElementById(`q-opt-${id}-${i}`)?.value.trim() || '');
      const corrEl = document.querySelector(`input[name="correct-${id}"]:checked`);
      const corr = corrEl ? parseInt(corrEl.value, 10) : 0;
      const just = document.getElementById('q-just-' + id)?.value.trim() || '';
      const image = LatexService.fixDriveUrl(document.getElementById('q-img-' + id)?.value.trim() || '');

      if (!text || opts.some(o => !o)) { missing.push(index + 1); return; }
      questions.push({ text, options: opts, correct: corr, justification: just, image });
    });

    if (missing.length > 0) {
      this.ui.toast(`Completa las siguientes preguntas: ${missing.join(', ')}.`, 'error');
      return;
    }

    const max_attempts = parseInt(document.getElementById('exam-max-attempts').value, 10) || 0;
    const time_limit = parseInt(document.getElementById('exam-time-limit').value, 10) || 0;
    const shuffle = document.getElementById('exam-shuffle').checked;

    const payload = { title, description: desc, icon, questions, max_attempts, shuffle, time_limit };

    try {
      if (this.store.editingExamId) {
        await this.api.request('PUT', `/api/exams/${this.store.editingExamId}`, payload);
        this.ui.toast('Examen actualizado.', 'success');
      } else {
        await this.api.request('POST', '/api/exams', payload);
        this.ui.toast('Examen creado.', 'success');
      }
      this.ui.closeModal('modal-exam');
      if (typeof this.onSaved === 'function') this.onSaved();
    } catch (e) {
      this.ui.toast(e.message, 'error');
    }
  }
}
