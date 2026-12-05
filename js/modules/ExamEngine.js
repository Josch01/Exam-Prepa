// ============================================================
//  ExamEngine — Ejecución de examen, temporizador, feedback y revisión
// ============================================================

import { LatexService } from '../core/LatexService.js';

export class ExamEngine {
  constructor({ store, api, ui, security }) {
    this.store = store;
    this.api = api;
    this.ui = ui;
    this.security = security;
    this.timerInterval = null;
    this.timeRemaining = 0;
  }

  async startExam(examId) {
    try {
      this.store.activeExam = await this.api.request('GET', `/api/exams/${examId}`);
    } catch (e) {
      this.ui.toast(e.message, 'error');
      return;
    }

    const activeExam = this.store.activeExam;

    if (activeExam.max_attempts > 0 && activeExam.attempts_used >= activeExam.max_attempts) {
      this.ui.toast(
        `Alcanzaste el límite de ${activeExam.max_attempts} intento${activeExam.max_attempts !== 1 ? 's' : ''} para este examen.`,
        'error'
      );
      return;
    }

    if (activeExam.shuffle) {
      for (let i = activeExam.questions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [activeExam.questions[i], activeExam.questions[j]] = [activeExam.questions[j], activeExam.questions[i]];
      }
    }

    this.store.examState = {
      currentQ: 0,
      correct: 0,
      wrong: 0,
      answered: false,
      selectedIdx: null,
      questionResults: [],
      flagged: new Set(),
      answeredSet: new Set()
    };

    document.getElementById('exam-nav-title').textContent = activeExam.title;
    document.getElementById('exam-question-view').classList.remove('hidden');
    document.getElementById('exam-results-view').classList.add('hidden');
    document.getElementById('review-section')?.classList.add('hidden');

    this.stopTimer();
    const timerEl = document.getElementById('exam-timer');
    if (activeExam.time_limit > 0) {
      this.timeRemaining = activeExam.time_limit * 60;
      timerEl.classList.remove('hidden');
      this.updateTimerDisplay();
      this.timerInterval = setInterval(() => this.updateTimer(), 1000);
    } else {
      timerEl.classList.add('hidden');
    }

    this.renderQuestion();
    this.ui.showView('exam');
    this.security?.enable();
  }

  updateTimer() {
    this.timeRemaining--;
    if (this.timeRemaining <= 0) {
      this.timeRemaining = 0;
      this.stopTimer();
      this.ui.toast('Tiempo agotado. El examen se envió automáticamente.', 'error');
      const { activeExam, examState } = this.store;
      for (let i = 0; i < activeExam.questions.length; i++) {
        if (!examState.answeredSet.has(i)) {
          examState.wrong++;
          examState.questionResults.push({
            text: activeExam.questions[i].text,
            options: activeExam.questions[i].options,
            correct: activeExam.questions[i].correct,
            chosen: -1,
            isRight: false,
            justification: activeExam.questions[i].justification || '',
            image: activeExam.questions[i].image || ''
          });
          examState.answeredSet.add(i);
        }
      }
      examState.flagged.clear();
      this.showResults();
      return;
    }
    this.updateTimerDisplay();
  }

  updateTimerDisplay() {
    const min = Math.floor(this.timeRemaining / 60);
    const sec = this.timeRemaining % 60;
    const timerEl = document.getElementById('exam-timer');
    if (!timerEl) return;
    timerEl.innerHTML = `<i data-lucide="clock" class="w-4 h-4 inline mr-1"></i> ${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    if (this.timeRemaining <= 60) {
      timerEl.classList.add('timer-danger');
    } else if (this.timeRemaining <= 120) {
      timerEl.classList.add('timer-warning');
      timerEl.classList.remove('timer-danger');
    } else {
      timerEl.classList.remove('timer-warning', 'timer-danger');
    }
    this.ui.updateIcons(timerEl);
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  renderQuestion() {
    const { activeExam, examState } = this.store;
    examState.answered = false;
    examState.selectedIdx = null;

    const q = activeExam.questions[examState.currentQ];
    const tot = activeExam.questions.length;
    const cur = examState.currentQ + 1;

    document.getElementById('exam-progress-bar').style.width = `${((cur - 1) / tot) * 100}%`;
    document.getElementById('exam-counter').textContent = `Pregunta ${cur} de ${tot}`;
    const scoreLive = document.getElementById('exam-score-live');
    scoreLive.innerHTML = `<span class="inline-flex items-center gap-1 text-emerald-400"><i data-lucide="check-circle" class="w-4 h-4"></i> ${examState.correct}</span> <span class="opacity-40 mx-1">/</span> <span class="inline-flex items-center gap-1 text-red-400"><i data-lucide="x-circle" class="w-4 h-4"></i> ${examState.wrong}</span>`;
    this.ui.updateIcons(scoreLive);
    document.getElementById('question-num-label').textContent = `Pregunta ${cur}`;

    const qTextEl = document.getElementById('question-text');
    qTextEl.innerHTML = LatexService.formatLatexText(q.text) +
      (q.image ? `<img src="${q.image}" alt="Imagen de la pregunta" class="question-image" />` : '');

    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const optsEl = document.getElementById('options-list');
    optsEl.innerHTML = q.options.map((opt, i) => `
      <button class="option-btn w-full text-left p-4 rounded-2xl glass-panel relative overflow-hidden transition-all group hover:-translate-y-1 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-brand-500/50 border border-white/5 flex items-center gap-4 cursor-pointer" id="opt-${i}" onclick="selectOption(${i})">
        <div class="w-10 h-10 rounded-xl bg-white/5 text-gray-400 flex items-center justify-center font-black text-lg border border-white/10 group-hover:bg-white/10 transition-colors shrink-0 shadow-inner option-letter-box">
          ${letters[i]}
        </div>
        <div class="text-[0.95rem] text-gray-300 group-hover:text-white transition-colors flex-1 option-text-box latex-container pointer-events-none">${LatexService.formatLatexText(opt)}</div>
      </button>`).join('');

    LatexService.renderMath(qTextEl);
    LatexService.renderMath(optsEl);

    const fb = document.getElementById('feedback-box');
    fb.className = 'hidden';
    fb.innerHTML = '';

    const btnSkip = document.getElementById('btn-skip');
    if (btnSkip) {
      btnSkip.style.display = examState.answeredSet.has(examState.currentQ) ? 'none' : '';
    }

    this.updateFlaggedBadge();

    const btnNext = document.getElementById('btn-next');
    btnNext.textContent = 'Confirmar respuesta';
    btnNext.onclick = () => this.confirmAnswer();
    btnNext.disabled = true;
    btnNext.style.opacity = '0.5';
  }

  selectOption(idx) {
    const { examState } = this.store;
    if (examState.answered) return;
    examState.selectedIdx = idx;

    document.querySelectorAll('.option-btn').forEach((btn, i) => {
      btn.classList.toggle('selected', i === idx);
    });

    const btnNext = document.getElementById('btn-next');
    btnNext.disabled = false;
    btnNext.style.opacity = '1';
  }

  confirmAnswer() {
    const { activeExam, examState } = this.store;
    if (examState.selectedIdx === null) return;
    examState.answered = true;

    const q = activeExam.questions[examState.currentQ];
    const chosen = examState.selectedIdx;
    const isOk = chosen === q.correct;

    if (isOk) examState.correct++;
    else examState.wrong++;

    examState.questionResults.push({
      text: q.text,
      options: q.options,
      chosen,
      correct: q.correct,
      isRight: isOk,
      justification: q.justification || '',
      image: q.image || ''
    });

    document.querySelectorAll('.option-btn').forEach((btn, i) => {
      btn.disabled = true;
      if (i === q.correct) btn.classList.add('correct');
      else if (i === chosen && !isOk) btn.classList.add('wrong');
    });

    const fb = document.getElementById('feedback-box');
    fb.className = 'feedback-box ' + (isOk ? 'feedback-correct' : 'feedback-wrong');

    const correctText = q.options[q.correct];
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const justHTML = q.justification
      ? `<div class="feedback-justification"><i data-lucide="lightbulb" class="w-4 h-4 inline text-yellow-500 mr-1"></i> <strong>Justificación:</strong> ${LatexService.processRichLatex(q.justification)}</div>`
      : '';

    if (isOk) {
      fb.innerHTML = `<span class="feedback-icon"><i data-lucide="check-circle" class="w-8 h-8 text-emerald-400"></i></span><div><span>¡Correcto! Bien hecho.</span>${justHTML}</div>`;
    } else {
      fb.innerHTML = `
        <span class="feedback-icon"><i data-lucide="x-circle" class="w-8 h-8 text-red-400"></i></span>
        <div>
          <span>Incorrecto. La respuesta correcta era: <strong>${letters[q.correct]}. ${LatexService.formatLatexText(correctText)}</strong></span>
          ${justHTML}
        </div>`;
    }

    LatexService.renderMath(fb);
    this.ui.updateIcons(fb);

    const scoreLive = document.getElementById('exam-score-live');
    scoreLive.innerHTML = `<span class="inline-flex items-center gap-1 text-emerald-400"><i data-lucide="check-circle" class="w-4 h-4"></i> ${examState.correct}</span> <span class="opacity-40 mx-1">/</span> <span class="inline-flex items-center gap-1 text-red-400"><i data-lucide="x-circle" class="w-4 h-4"></i> ${examState.wrong}</span>`;
    this.ui.updateIcons(scoreLive);

    examState.answeredSet.add(examState.currentQ);
    examState.flagged.delete(examState.currentQ);
    this.updateFlaggedBadge();

    const btnSkip = document.getElementById('btn-skip');
    if (btnSkip) btnSkip.style.display = 'none';

    const btnNext = document.getElementById('btn-next');
    const allAnswered = examState.answeredSet.size >= activeExam.questions.length;
    const isLast = examState.currentQ >= activeExam.questions.length - 1 && examState.flagged.size === 0;
    btnNext.textContent = (allAnswered || isLast) ? 'Ver resultados →' : 'Siguiente pregunta →';
    btnNext.onclick = (allAnswered || isLast) ? () => this.showResults() : () => this.advanceToNext();
  }

  nextQuestion() {
    this.store.examState.currentQ++;
    this.renderQuestion();
  }

  skipQuestion() {
    const { examState } = this.store;
    examState.flagged.add(examState.currentQ);
    this.ui.toast('Pregunta marcada. Podrás contestarla después.', 'info');
    this.advanceToNext();
  }

  advanceToNext() {
    const { activeExam, examState } = this.store;
    const total = activeExam.questions.length;

    for (let i = examState.currentQ + 1; i < total; i++) {
      if (!examState.answeredSet.has(i)) {
        examState.currentQ = i;
        this.renderQuestion();
        return;
      }
    }

    if (examState.flagged.size > 0) {
      const nextFlagged = Math.min(...examState.flagged);
      examState.currentQ = nextFlagged;
      this.ui.toast(`Regresando a pregunta ${nextFlagged + 1} (marcada).`, 'info');
      this.renderQuestion();
      return;
    }

    this.showResults();
  }

  updateFlaggedBadge() {
    const el = document.getElementById('exam-flagged-count');
    if (!el) return;
    const size = this.store.examState.flagged?.size || 0;
    if (size > 0) {
      el.innerHTML = `<i data-lucide="bookmark" class="w-3.5 h-3.5 inline mr-1"></i> ${size} pendiente${size !== 1 ? 's' : ''}`;
      el.classList.remove('hidden');
      this.ui.updateIcons(el);
    } else {
      el.classList.add('hidden');
    }
  }

  async showResults() {
    this.stopTimer();
    // Mantener la protección anti-capturas activa en resultados y revisión post-examen
    this.security?.enable();
    const { activeExam, examState } = this.store;
    const tot = activeExam.questions.length;
    const corr = examState.correct;
    const pct = Math.round((corr / tot) * 100);

    try {
      await this.api.request('POST', '/api/logs', { examId: activeExam.id, score: corr, pct });
    } catch { /* no bloquear UI si falla */ }

    document.getElementById('exam-question-view').classList.add('hidden');
    document.getElementById('exam-results-view').classList.remove('hidden');

    let color, cssClass, emoji, title, subtitle;
    if (pct === 100) {
      color = 'var(--secondary)'; cssClass = 'results-excellent';
      emoji = '<i data-lucide="trophy" class="w-16 h-16 text-yellow-500"></i>';
      title = '¡Perfecto!';
      subtitle = 'Obtuviste el máximo puntaje. ¡Excelente trabajo!';
    } else if (pct >= 70) {
      color = '#7be0c5'; cssClass = 'results-excellent';
      emoji = '<i data-lucide="party-popper" class="w-16 h-16 text-emerald-400"></i>';
      title = '¡Bien hecho!';
      subtitle = 'Superaste el 70%. ¡Sigue así!';
    } else if (pct >= 40) {
      color = 'var(--warning)'; cssClass = 'results-good';
      emoji = '<i data-lucide="meh" class="w-16 h-16 text-yellow-400"></i>';
      title = 'Puedes mejorar';
      subtitle = 'Estás en camino. ¡Repasa y vuelve a intentarlo!';
    } else {
      color = 'var(--danger)'; cssClass = 'results-bad';
      emoji = '<i data-lucide="book-open" class="w-16 h-16 text-red-400"></i>';
      title = 'Sigue practicando';
      subtitle = 'No te desanimes. Repasa el material e inténtalo de nuevo.';
    }

    document.getElementById('results-emoji').innerHTML = emoji;
    document.getElementById('results-title').textContent = title;
    document.getElementById('results-subtitle').textContent = subtitle;
    document.getElementById('result-pct').textContent = pct + '%';
    document.getElementById('result-pct').style.color = color;
    document.getElementById('res-correct').textContent = corr;
    document.getElementById('res-wrong').textContent = examState.wrong;
    document.getElementById('res-total').textContent = tot;
    document.getElementById('results-card').className = 'results-card ' + cssClass;
    this.ui.updateIcons(document.getElementById('exam-results-view'));

    const circumference = 427.26;
    const fill = document.getElementById('circular-fill');
    fill.style.stroke = color;
    fill.style.strokeDashoffset = circumference;
    setTimeout(() => {
      fill.style.strokeDashoffset = circumference - (pct / 100) * circumference;
    }, 100);
  }

  retakeExam() {
    if (this.store.activeExam) {
      this.startExam(this.store.activeExam.id);
    }
  }

  toggleReview() {
    const section = document.getElementById('review-section');
    if (!section) return;
    if (!section.classList.contains('hidden')) {
      section.classList.add('hidden');
      return;
    }

    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    this.security?.enable();
    const shieldBanner = this.store.isStudent
      ? `<div class="mb-4 px-4 py-2.5 rounded-xl bg-brand-500/10 border border-brand-400/20 text-xs text-brand-300 flex items-center gap-2">
          <i data-lucide="shield-check" class="w-4 h-4 text-brand-400 shrink-0"></i>
          <span>Revisión protegida: capturas, copia e impresión están restringidas.</span>
        </div>`
      : '';
    section.innerHTML = shieldBanner + (this.store.examState.questionResults || []).map((r, i) => {
      const justHTML = r.justification
        ? `<div class="review-justification"><i data-lucide="lightbulb" class="icon-sm" style="color:var(--secondary)"></i> <strong>Justificación:</strong> ${LatexService.processRichLatex(r.justification)}</div>`
        : '';
      const imgHTML = r.image
        ? `<img src="${LatexService.escapeAttr(r.image)}" alt="Imagen de la pregunta" draggable="false" class="question-image my-2" />`
        : '';
      return `
        <div class="review-item ${r.isRight ? 'review-correct' : 'review-wrong'}">
          <div class="review-q-header">
            <span class="review-badge">${r.isRight ? '<i data-lucide="check-circle" class="w-4 h-4 text-emerald-400"></i>' : '<i data-lucide="x-circle" class="w-4 h-4 text-red-400"></i>'}</span>
            <span class="review-q-num">Pregunta ${i + 1}</span>
          </div>
          <p class="review-q-text latex-container">${LatexService.formatLatexText(r.text)}</p>
          ${imgHTML}
          <div class="review-options">
            ${r.options.map((opt, idx) => {
              let cls = 'review-opt';
              if (idx === r.correct) cls += ' review-opt-correct';
              else if (idx === r.chosen && !r.isRight) cls += ' review-opt-wrong';
              return `<div class="${cls}"><span class="review-opt-letter">${letters[idx]}</span> <span class="latex-container">${LatexService.formatLatexText(opt)}</span></div>`;
            }).join('')}
          </div>
          ${justHTML}
        </div>`;
    }).join('');
    section.classList.remove('hidden');

    LatexService.renderMath(section);
    this.ui.updateIcons(section);
  }
}
