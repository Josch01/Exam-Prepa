// ============================================================
//  LiveQuizManager — Quiz en Vivo (Supabase Realtime Presence + Broadcast)
// ============================================================

import { LatexService } from '../core/LatexService.js';

export class LiveQuizManager {
  constructor({ store, api, ui, security }) {
    this.store = store;
    this.supabase = api.supabase;
    this.ui = ui;
    this.security = security;

    // Estado del HOST
    this.hostChannel = null;
    this.sessionCode = '';
    this.questions = [];
    this.currentQ = 0;
    this.timeSec = 20;
    this.hostTimerInterval = null;
    this.players = {};
    this.answersThisRound = {};
    this.questionStart = 0;
    this.isHost = false;
    this.phase = 'idle';
    this.autoMode = false;
    this.autoNextTimeout = null;

    // Estado del ALUMNO
    this.studentChannel = null;
    this.myEmail = '';
    this.myName = '';
    this.studentTimerInterval = null;
    this.scoreboardTimeout = null;
    this.answered = false;
    this.lastQuestionIdx = -1;
    this.currentOptions = [];
  }

  // ==================== HELPERS Y SONIDO ====================

  genCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  showHostPhase(phase) {
    ['live-setup', 'live-lobby', 'live-question-ctrl', 'live-final'].forEach(id => {
      document.getElementById(id)?.classList.add('hidden');
    });
    document.getElementById(phase)?.classList.remove('hidden');
  }

  showStudentPhase(phase) {
    ['slq-join', 'slq-waiting', 'slq-countdown', 'slq-question', 'slq-answered', 'slq-scoreboard', 'slq-final'].forEach(id => {
      document.getElementById(id)?.classList.add('hidden');
    });
    document.getElementById(phase)?.classList.remove('hidden');
  }

  playSound(type) {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const g = ctx.createGain();
      g.connect(ctx.destination);
      const play = (freq, oscType, start, dur, vol = 0.3) => {
        const o = ctx.createOscillator();
        o.type = oscType;
        o.frequency.setValueAtTime(freq, ctx.currentTime + start);
        o.connect(g);
        g.gain.setValueAtTime(vol, ctx.currentTime + start);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
        o.start(ctx.currentTime + start);
        o.stop(ctx.currentTime + start + dur);
      };
      if (type === 'tick') play(900, 'sine', 0, 0.08, 0.15);
      if (type === 'tick-last') play(1100, 'sine', 0, 0.12, 0.25);
      if (type === 'correct') {
        play(523, 'sine', 0, 0.15);
        play(659, 'sine', 0.13, 0.15);
        play(784, 'sine', 0.26, 0.3);
      }
      if (type === 'wrong') {
        play(300, 'sawtooth', 0, 0.15, 0.25);
        play(220, 'sawtooth', 0.15, 0.25, 0.2);
      }
      if (type === 'timeout') play(440, 'triangle', 0, 0.5, 0.2);
      if (type === 'countdown') play(660, 'sine', 0, 0.12, 0.3);
      if (type === 'go') {
        play(523, 'sine', 0, 0.1);
        play(784, 'sine', 0.12, 0.25);
      }
      if (type === 'final') {
        [0, 0.15, 0.3, 0.45, 0.6].forEach((s, i) =>
          play([523, 659, 784, 1047, 1318][i], 'sine', s, 0.2)
        );
      }
    } catch { /* AudioContext no disponible */ }
  }

  renderPodium(containerId, scores) {
    const sorted = [...scores].sort((a, b) => b.score - a.score);
    const container = document.getElementById(containerId);
    if (!container) return;

    const heights = ['h-40 md:h-48', 'h-52 md:h-60', 'h-32 md:h-40'];
    const colors = ['bg-slate-400 text-slate-900', 'bg-yellow-400 text-yellow-900', 'bg-amber-700 text-amber-100'];
    const pData = [sorted[1], sorted[0], sorted[2]];

    container.innerHTML = pData.map((p, i) => {
      if (!p) return `<div class="flex-1 max-w-[120px]"></div>`;
      const rank = i === 0 ? 2 : i === 1 ? 1 : 3;
      return `
        <div class="flex-1 max-w-[160px] flex flex-col items-center justify-end" data-aos="fade-up" data-aos-delay="${i * 150}">
          <div class="text-sm md:text-base font-bold text-white mb-1 truncate w-full text-center px-1">${p.name}</div>
          <div class="text-xs font-medium text-brand-300 mb-3">${p.score} pts</div>
          <div class="w-full ${heights[i]} ${colors[i]} rounded-t-2xl border border-white/20 shadow-[0_0_20px_rgba(255,255,255,0.1)] flex items-start justify-center pt-4 transition-all hover:scale-105">
            <span class="font-black text-4xl opacity-40">${rank}</span>
          </div>
        </div>`;
    }).join('');
    this.ui.updateIcons(container);
  }

  renderScoreRows(containerId, scores) {
    const sorted = [...scores].sort((a, b) => b.score - a.score);
    const medals = [
      '<i data-lucide="trophy" class="w-4 h-4 text-yellow-400"></i>',
      '<i data-lucide="award" class="w-4 h-4 text-gray-300"></i>',
      '<i data-lucide="award" class="w-4 h-4 text-amber-600"></i>'
    ];
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = sorted.map((p, i) => `
      <div class="lq-score-row ${i === 0 ? 'lq-first' : ''} ${p.name === this.myName ? 'lq-me' : ''}">
        <span class="lq-rank inline-flex items-center justify-center">${medals[i] || (i + 1)}</span>
        <span class="lq-player-name">${p.name}${p.name === this.myName ? ' (tú)' : ''}</span>
        <span class="lq-player-score">${p.score} pts</span>
      </div>`).join('');
    this.ui.updateIcons(el);
  }

  parseQuestions(qRaw, aRaw) {
    const qs = LatexService.parseLatexQuestions(qRaw);
    if (qs.length && aRaw && aRaw.trim()) {
      const answers = LatexService.parseLatexAnswers(aRaw);
      qs.forEach((q, i) => {
        const key = i + 1;
        if (answers[key] !== undefined && answers[key] < (q.options || []).length) {
          q.correct = answers[key];
        }
      });
    }
    return qs;
  }

  // ==================== ADMIN / HOST ====================

  initPanel() {
    this.reset();
  }

  previewQuestions() {
    const qRaw = document.getElementById('lq-latex-q').value;
    const aRaw = document.getElementById('lq-latex-a').value;
    if (!qRaw.trim()) { this.ui.toast('Escribe las preguntas primero.', 'error'); return; }
    const qs = this.parseQuestions(qRaw, aRaw);
    if (!qs.length) { this.ui.toast('No se detectaron preguntas. Revisa el formato.', 'error'); return; }

    const el = document.getElementById('lq-preview');
    if (!el) return;

    el.innerHTML = `
      <div class="flex items-center gap-2 mb-6 p-3 bg-brand-400/5 border-l-4 border-brand-400 rounded-r-xl" data-aos="fade-right">
        <i data-lucide="check-square" class="w-5 h-5 text-brand-400"></i>
        <span class="text-sm font-bold text-gray-200">${qs.length} pregunta(s) detectadas</span>
        <span class="text-[0.7rem] text-gray-500 ml-auto uppercase tracking-widest font-bold">Resumen de contenido</span>
      </div>
      <div class="space-y-4 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
        ${qs.map((q, i) => `
          <div class="glass-panel p-5 rounded-[1.5rem] border border-white/5 hover:border-brand-400/30 transition-all duration-300 group" data-aos="fade-up" data-aos-delay="${i * 50}">
            <div class="flex gap-4">
              <div class="flex-shrink-0 w-8 h-8 rounded-xl bg-gradient-to-br from-brand-600 to-brand-400 flex items-center justify-center text-xs font-black text-white shadow-lg shadow-brand-400/10 group-hover:scale-110 transition-transform">
                ${i + 1}
              </div>
              <div class="flex-1 pt-1">
                <div class="text-[0.95rem] text-gray-100 leading-relaxed font-medium mb-4">${LatexService.processRichLatex(q.text)}</div>
                ${q.options && q.options.length ? `
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/5">
                    ${q.options.map((opt, oi) => {
                      const isCorrect = q.correct === oi;
                      return `
                        <div class="flex items-center gap-2 p-2.5 rounded-xl bg-white/5 border ${isCorrect ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-white/5'} transition-colors">
                          <span class="text-[0.7rem] font-bold ${isCorrect ? 'text-emerald-400' : 'text-brand-400'} w-5 h-5 rounded-lg bg-black/20 flex items-center justify-center">${String.fromCharCode(65 + oi)}</span>
                          <div class="text-[0.8rem] text-gray-400 truncate">${LatexService.processRichLatex(opt)}</div>
                          ${isCorrect ? '<i data-lucide="check" class="w-3.5 h-3.5 text-emerald-400 ml-auto"></i>' : ''}
                        </div>`;
                    }).join('')}
                  </div>` : ''}
              </div>
            </div>
          </div>`).join('')}
      </div>`;

    this.ui.updateIcons(el);
    if (typeof window.AOS !== 'undefined') window.AOS.refresh();
  }

  async startSession() {
    const qRaw = document.getElementById('lq-latex-q').value;
    const aRaw = document.getElementById('lq-latex-a').value;
    if (!qRaw.trim()) { this.ui.toast('Escribe las preguntas primero.', 'error'); return; }
    this.questions = this.parseQuestions(qRaw, aRaw);
    if (!this.questions.length) { this.ui.toast('No se detectaron preguntas válidas.', 'error'); return; }

    this.timeSec = parseInt(document.getElementById('lq-time').value, 10) || 20;
    this.autoMode = document.getElementById('lq-auto')?.checked || false;
    this.sessionCode = this.genCode();
    this.isHost = true;
    this.players = {};
    this.currentQ = 0;
    this.phase = 'lobby';

    this.hostChannel = this.supabase.channel(`quiz-${this.sessionCode}`, {
      config: {
        broadcast: { self: false },
        presence: { key: 'host' }
      }
    });

    this.hostChannel.on('presence', { event: 'sync' }, () => {
      const state = this.hostChannel.presenceState();
      Object.values(state).flat().forEach(p => {
        if (p.type === 'player' && !this.players[p.email]) {
          this.players[p.email] = { name: p.name, score: 0 };
        }
      });
      this.updateLobby();
    });

    this.hostChannel.on('broadcast', { event: 'answer' }, ({ payload }) => {
      if (this.phase !== 'question') return;
      if (this.answersThisRound[payload.email] !== undefined) return;
      this.answersThisRound[payload.email] = payload.answerIdx;

      const elapsed = (Date.now() - this.questionStart) / 1000;
      const q = this.questions[this.currentQ];
      const correct = payload.answerIdx === q.correct;
      let pts = 0;
      if (correct) pts = Math.max(100, Math.round(1000 - elapsed * 40));
      if (this.players[payload.email]) this.players[payload.email].score += pts;

      const answeredCount = Object.keys(this.answersThisRound).length;
      const el = document.getElementById('lq-answered-count');
      if (el) el.textContent = ' ' + answeredCount;

      this.hostChannel.send({
        type: 'broadcast',
        event: 'answer_result',
        payload: { email: payload.email, correct, pts, correctIdx: q.correct }
      });

      const totalPlayers = Object.keys(this.players).length;
      if (totalPlayers > 0 && answeredCount >= totalPlayers) {
        clearInterval(this.hostTimerInterval);
        setTimeout(() => {
          if (this.phase === 'question') this.timeUp();
        }, 600);
      }
    });

    await this.hostChannel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await this.hostChannel.track({ type: 'host', phase: 'lobby', code: this.sessionCode });
      }
    });

    document.getElementById('lq-code-display').textContent = this.sessionCode;
    this.showHostPhase('live-lobby');
  }

  updateLobby() {
    const playersList = Object.values(this.players);
    const countEl = document.getElementById('lq-player-count');
    const listEl = document.getElementById('lq-players-list');
    const btn = document.getElementById('lq-start-btn');
    if (countEl) countEl.textContent = playersList.length;
    if (listEl) listEl.innerHTML = playersList.map(p => `<span class="lq-player-chip">${p.name}</span>`).join('');
    if (btn) btn.disabled = playersList.length === 0;
  }

  cancelSession() {
    if (this.hostChannel) {
      this.hostChannel.track({ type: 'host', phase: 'cancelled' });
      this.hostChannel.send({ type: 'broadcast', event: 'cancelled', payload: {} });
    }
    setTimeout(() => this.reset(), 500);
  }

  async beginQuiz() {
    this.currentQ = 0;
    this.phase = 'question';
    this.showHostPhase('live-question-ctrl');
    this.showHostQuestion();
  }

  showHostQuestion() {
    const q = this.questions[this.currentQ];
    this.answersThisRound = {};
    this.questionStart = Date.now();

    const payload = {
      questionIdx: this.currentQ,
      text: q.text,
      options: q.options || [],
      total: this.questions.length,
      timeSec: this.timeSec,
      startTime: Date.now()
    };

    this.hostChannel.track({ type: 'host', phase: 'question', ...payload });
    this.hostChannel.send({ type: 'broadcast', event: 'question', payload });

    const qCounter = document.getElementById('lq-q-counter');
    const qText = document.getElementById('lq-host-question');
    const qOpts = document.getElementById('lq-host-options') || document.getElementById('lq-host-opts');
    const qAns = document.getElementById('lq-answered-count');
    const scoreMid = document.getElementById('lq-scoreboard-mid');
    const nextBtn = document.getElementById('lq-next-btn');

    if (qCounter) qCounter.textContent = ` ${this.currentQ + 1} / ${this.questions.length}`;
    if (qText) {
      try { qText.innerHTML = LatexService.processRichLatex(q.text); } catch { qText.textContent = q.text; }
    }
    if (qAns) qAns.textContent = ' 0';
    if (scoreMid) scoreMid.classList.add('hidden');
    if (nextBtn) nextBtn.textContent = 'Ver respuestas →';

    const letters = ['A', 'B', 'C', 'D'];
    const colors = ['lq-opt-red', 'lq-opt-blue', 'lq-opt-yellow', 'lq-opt-green'];
    if (qOpts) {
      qOpts.innerHTML = (q.options || []).map((o, i) => {
        try { return `<div class="lq-host-opt ${colors[i]}">${letters[i]}) ${LatexService.processRichLatex(o)}</div>`; }
        catch { return `<div class="lq-host-opt ${colors[i]}">${letters[i]}) ${o}</div>`; }
      }).join('');
    }

    LatexService.renderMath(qText);
    LatexService.renderMath(qOpts);

    let t = this.timeSec;
    const timerEl = document.getElementById('lq-host-timer');
    if (timerEl) timerEl.textContent = t;
    if (this.hostTimerInterval) clearInterval(this.hostTimerInterval);
    this.hostTimerInterval = setInterval(() => {
      t--;
      if (timerEl) timerEl.textContent = t;
      if (t <= 0) {
        clearInterval(this.hostTimerInterval);
        this.timeUp();
      }
    }, 1000);
  }

  timeUp() {
    this.phase = 'scores';
    const scores = Object.values(this.players).map(p => ({ name: p.name, score: p.score }));
    const correctIdx = this.questions[this.currentQ]?.correct ?? -1;

    this.hostChannel.track({ type: 'host', phase: 'scores', scores, correctIdx });
    this.hostChannel.send({ type: 'broadcast', event: 'scores', payload: { scores, correctIdx } });

    const rowsEl = document.getElementById('lq-scoreboard-rows');
    const midEl = document.getElementById('lq-scoreboard-mid');
    const nextBtn = document.getElementById('lq-next-btn');
    if (rowsEl) this.renderScoreRows('lq-scoreboard-rows', scores);
    if (midEl) midEl.classList.remove('hidden');
    if (nextBtn) {
      nextBtn.innerHTML = this.currentQ + 1 < this.questions.length
        ? 'Siguiente pregunta →'
        : '<i data-lucide="trophy" class="icon-sm"></i> Ver ganador';
      this.ui.updateIcons(nextBtn);
    }

    if (this.autoMode) {
      if (this.autoNextTimeout) clearTimeout(this.autoNextTimeout);
      this.autoNextTimeout = setTimeout(() => this.nextQuestion(), 5000);
    }
  }

  nextQuestion() {
    if (this.phase === 'question') {
      clearInterval(this.hostTimerInterval);
      this.timeUp();
      return;
    }
    if (this.autoNextTimeout) { clearTimeout(this.autoNextTimeout); this.autoNextTimeout = null; }

    this.currentQ++;
    if (this.currentQ >= this.questions.length) { this.endQuiz(); return; }

    this.phase = 'transition';
    const midEl = document.getElementById('lq-scoreboard-mid');
    if (midEl) midEl.classList.remove('hidden');

    const scores = Object.values(this.players).map(p => ({ name: p.name, score: p.score }));
    this.hostChannel.track({ type: 'host', phase: 'scores', scores, correctIdx: -1 });
    this.hostChannel.send({ type: 'broadcast', event: 'scores', payload: { scores, correctIdx: -1 } });

    const nextBtn = document.getElementById('lq-next-btn');
    if (nextBtn) {
      nextBtn.disabled = true;
      nextBtn.textContent = 'Preparando pregunta...';
    }

    setTimeout(() => {
      this.phase = 'question';
      if (midEl) midEl.classList.add('hidden');
      if (nextBtn) {
        nextBtn.disabled = false;
        nextBtn.textContent = 'Ver respuestas →';
      }
      this.showHostQuestion();
    }, 2000);
  }

  endQuiz() {
    if (this.autoNextTimeout) { clearTimeout(this.autoNextTimeout); this.autoNextTimeout = null; }
    this.phase = 'final';
    const scores = Object.values(this.players).map(p => ({ name: p.name, score: p.score }));
    this.hostChannel.track({ type: 'host', phase: 'final', scores });
    this.hostChannel.send({ type: 'broadcast', event: 'final', payload: { scores } });
    this.showHostPhase('live-final');
    this.renderPodium('lq-final-podium', scores);
  }

  abortQuiz() {
    if (!confirm('¿Terminar el quiz antes de que termine?')) return;
    clearInterval(this.hostTimerInterval);
    if (this.autoNextTimeout) { clearTimeout(this.autoNextTimeout); this.autoNextTimeout = null; }
    this.endQuiz();
  }

  reset() {
    clearInterval(this.hostTimerInterval);
    if (this.autoNextTimeout) { clearTimeout(this.autoNextTimeout); this.autoNextTimeout = null; }
    if (this.hostChannel) {
      this.supabase.removeChannel(this.hostChannel);
      this.hostChannel = null;
    }
    this.phase = 'idle';
    this.players = {};
    this.currentQ = 0;
    this.isHost = false;
    this.showHostPhase('live-setup');
    const preview = document.getElementById('lq-preview');
    if (preview) preview.innerHTML = '';
  }

  // ==================== ALUMNO / PARTICIPANTE ====================

  async studentJoin() {
    const code = document.getElementById('slq-code-input').value.trim().toUpperCase();
    if (code.length < 4) { this.ui.toast('Ingresa el código de la sala.', 'error'); return; }

    const user = this.store.currentUser;
    this.myEmail = user?.email || 'anon';
    this.myName = user?.name || user?.email || 'Alumno';

    if (this.studentChannel) {
      this.supabase.removeChannel(this.studentChannel);
      this.studentChannel = null;
    }

    this.studentChannel = this.supabase.channel(`quiz-${code}`, {
      config: {
        broadcast: { self: false },
        presence: { key: this.myEmail }
      }
    });

    const handleQuestion = (h) => {
      if (!h) return;
      if (this.scoreboardTimeout) { clearTimeout(this.scoreboardTimeout); this.scoreboardTimeout = null; }
      const qIdx = h.questionIdx ?? 0;
      if (qIdx !== this.lastQuestionIdx) {
        this.answered = false;
        this.lastQuestionIdx = qIdx;
      }
      if (!this.answered) {
        try {
          const elapsed = Math.round((Date.now() - (h.startTime || Date.now())) / 1000);
          this.studentStartCountdown(h, elapsed);
        } catch (e) { console.error('studentStartCountdown:', e); }
      }
    };

    const handleScores = (d) => {
      if (!d) return;
      clearInterval(this.studentTimerInterval);
      if (this.scoreboardTimeout) { clearTimeout(this.scoreboardTimeout); this.scoreboardTimeout = null; }
      if (d.correctIdx === -1) {
        this.showStudentPhase('slq-scoreboard');
        this.renderScoreRows('slq-score-rows', d.scores || []);
      } else {
        this.studentRevealCorrectAnswer(d.correctIdx ?? -1);
        this.scoreboardTimeout = setTimeout(() => {
          this.showStudentPhase('slq-scoreboard');
          this.renderScoreRows('slq-score-rows', d.scores || []);
        }, 2200);
      }
    };

    const handleFinal = (d) => {
      if (!d) return;
      clearInterval(this.studentTimerInterval);
      if (this.scoreboardTimeout) { clearTimeout(this.scoreboardTimeout); this.scoreboardTimeout = null; }
      this.playSound('final');
      this.showStudentPhase('slq-final');
      this.renderPodium('slq-final-podium', d.scores || []);
    };

    const handleCancelled = () => {
      this.ui.toast('El profesor canceló el quiz.', 'info');
      this.studentExit();
    };

    this.studentChannel.on('presence', { event: 'sync' }, () => {
      const state = this.studentChannel.presenceState();
      const hostArr = state['host'];
      if (!hostArr || hostArr.length === 0) return;
      const h = hostArr[0];
      if (h.phase === 'question') handleQuestion(h);
      else if (h.phase === 'scores') handleScores(h);
      else if (h.phase === 'final') handleFinal(h);
      else if (h.phase === 'cancelled') handleCancelled();
    });

    this.studentChannel.on('broadcast', { event: 'question' }, ({ payload }) => handleQuestion(payload));
    this.studentChannel.on('broadcast', { event: 'scores' }, ({ payload }) => handleScores(payload));
    this.studentChannel.on('broadcast', { event: 'final' }, ({ payload }) => handleFinal(payload));
    this.studentChannel.on('broadcast', { event: 'cancelled' }, () => handleCancelled());

    this.studentChannel.on('broadcast', { event: 'answer_result' }, ({ payload }) => {
      if (payload.email !== this.myEmail) return;
      clearInterval(this.studentTimerInterval);
      if (payload.correct) this.playSound('correct'); else this.playSound('wrong');
      this.showStudentPhase('slq-answered');

      const iconEl = document.getElementById('slq-result-icon');
      iconEl.innerHTML = payload.correct
        ? '<i data-lucide="check-circle" class="w-20 h-20 text-emerald-400" style="filter:drop-shadow(0 0 10px rgba(52,211,153,0.5))"></i>'
        : '<i data-lucide="x-octagon" class="w-20 h-20 text-red-400" style="filter:drop-shadow(0 0 10px rgba(248,113,113,0.5))"></i>';
      this.ui.updateIcons(iconEl);

      document.getElementById('slq-result-text').textContent = payload.correct ? '¡Correcto!' : 'Incorrecto';
      document.getElementById('slq-points-gained').textContent = payload.correct ? `+${payload.pts} puntos` : '+0 puntos';

      if (payload.correctIdx !== undefined) {
        const letters = ['A', 'B', 'C', 'D'];
        const correctText = (this.currentOptions && this.currentOptions[payload.correctIdx])
          ? `${letters[payload.correctIdx]}) ${this.currentOptions[payload.correctIdx]}`
          : 'Cargando...';

        const rev = document.getElementById('slq-correct-reveal');
        const text = document.getElementById('slq-correct-text');
        if (rev && text) {
          text.innerHTML = LatexService.processRichLatex(correctText);
          rev.classList.remove('hidden');
          LatexService.renderMath(text);
        }
      }
    });

    await this.studentChannel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await this.studentChannel.track({ type: 'player', email: this.myEmail, name: this.myName });
      }
    });

    document.getElementById('slq-room-display').textContent = code;
    this.showStudentPhase('slq-waiting');
    this.security?.enable();
  }

  studentRenderQuestion(h, elapsedSec) {
    const remaining = Math.max(2, (h.timeSec || 20) - elapsedSec);
    this.answered = false;
    this.showStudentPhase('slq-question');

    const numEl = document.getElementById('slq-q-num');
    const textEl = document.getElementById('slq-q-text');
    const optsEl = document.getElementById('slq-options');
    const timerEl = document.getElementById('slq-timer');

    if (numEl) numEl.textContent = `Pregunta ${(h.questionIdx || 0) + 1} de ${h.total || '?'}`;
    if (textEl) textEl.innerHTML = LatexService.processRichLatex(h.text || '');

    this.currentOptions = h.options || [];

    const colors = ['lq-opt-red', 'lq-opt-blue', 'lq-opt-yellow', 'lq-opt-green'];
    const letters = ['A', 'B', 'C', 'D'];
    if (optsEl) {
      optsEl.innerHTML = this.currentOptions.map((o, i) => `
        <button class="lq-student-btn ${colors[i]}" onclick="slqAnswer(${i})" id="slq-btn-${i}">
          <span class="lq-btn-letter">${letters[i]}</span>
          <span class="lq-btn-text">${LatexService.processRichLatex(o)}</span>
        </button>`).join('');
    }

    LatexService.renderMath(textEl);
    LatexService.renderMath(optsEl);

    if (timerEl) { timerEl.textContent = remaining; timerEl.style.color = ''; }
    if (this.studentTimerInterval) clearInterval(this.studentTimerInterval);
    let t = remaining;
    this.studentTimerInterval = setInterval(() => {
      t--;
      if (timerEl) {
        timerEl.textContent = t;
        if (t <= 3) timerEl.style.color = 'var(--danger)';
      }
      if (t <= 0) {
        clearInterval(this.studentTimerInterval);
        this.studentTimeOut();
      }
    }, 1000);
  }

  studentTimeOut() {
    if (this.answered) return;
    this.answered = true;
    this.playSound('timeout');
    if (this.studentChannel) {
      this.studentChannel.send({
        type: 'broadcast',
        event: 'answer',
        payload: { email: this.myEmail, answerIdx: -1 }
      });
    }
    this.showStudentPhase('slq-answered');
    const iconEl = document.getElementById('slq-result-icon');
    iconEl.innerHTML = '<i data-lucide="clock" class="icon-hero" style="color:#eab308"></i>';
    this.ui.updateIcons(iconEl);
    document.getElementById('slq-result-text').textContent = '¡Tiempo agotado!';
    document.getElementById('slq-points-gained').textContent = '+0 puntos';
    document.getElementById('slq-correct-reveal')?.classList.add('hidden');
  }

  studentRevealCorrectAnswer(correctIdx) {
    if (correctIdx < 0 || !this.currentOptions[correctIdx]) return;
    const letters = ['A', 'B', 'C', 'D'];
    const answer = `${letters[correctIdx]}) ${this.currentOptions[correctIdx]}`;
    const rev = document.getElementById('slq-correct-reveal');
    const text = document.getElementById('slq-correct-text');
    if (!rev || !text) return;

    const answeredPanel = document.getElementById('slq-answered');
    if (answeredPanel && !answeredPanel.classList.contains('hidden')) {
      text.innerHTML = LatexService.processRichLatex(answer);
      rev.classList.remove('hidden');
      LatexService.renderMath(text);
    }
  }

  studentStartCountdown(h, elapsedSec) {
    if (elapsedSec >= 3) { this.studentRenderQuestion(h, elapsedSec); return; }

    this.showStudentPhase('slq-countdown');
    const numEl = document.getElementById('slq-countdown-num');
    const qEl = document.getElementById('slq-countdown-q');
    if (qEl) qEl.textContent = `Pregunta ${(h.questionIdx || 0) + 1} de ${h.total || '?'}`;

    let count = 3;
    if (numEl) numEl.textContent = count;
    this.playSound('countdown');

    const iv = setInterval(() => {
      count--;
      if (count <= 0) {
        clearInterval(iv);
        this.playSound('go');
        this.studentRenderQuestion(h, elapsedSec + 3);
      } else {
        if (numEl) {
          numEl.style.transform = 'scale(1.4)';
          numEl.textContent = count;
          setTimeout(() => { numEl.style.transform = 'scale(1)'; }, 150);
        }
        this.playSound('countdown');
      }
    }, 1000);
  }

  studentAnswer(idx) {
    if (this.answered) return;
    this.answered = true;
    clearInterval(this.studentTimerInterval);

    document.querySelectorAll('.lq-student-btn').forEach(b => { b.disabled = true; });
    document.getElementById(`slq-btn-${idx}`)?.classList.add('lq-selected');

    this.studentChannel?.send({
      type: 'broadcast',
      event: 'answer',
      payload: { email: this.myEmail, answerIdx: idx }
    });

    this.showStudentPhase('slq-answered');
    const iconEl = document.getElementById('slq-result-icon');
    iconEl.innerHTML = '<i data-lucide="hourglass" class="icon-hero" style="color:var(--primary-light)"></i>';
    this.ui.updateIcons(iconEl);
    document.getElementById('slq-result-text').textContent = 'Respuesta enviada';
    document.getElementById('slq-points-gained').textContent = 'Esperando resultado...';
  }

  studentExit() {
    this.security?.disable();
    clearInterval(this.studentTimerInterval);
    if (this.scoreboardTimeout) { clearTimeout(this.scoreboardTimeout); this.scoreboardTimeout = null; }
    if (this.studentChannel) {
      this.supabase.removeChannel(this.studentChannel);
      this.studentChannel = null;
    }
    this.answered = false;
    this.myEmail = '';
    this.myName = '';
    this.closeStudentModal();
  }

  showStudentLiveSection() {
    const overlay = document.getElementById('slq-modal-overlay');
    const drawer = document.getElementById('slq-modal-drawer');
    if (!overlay) return;
    // Ocultar barra inferior móvil mientras el Quiz en Vivo está abierto
    document.getElementById('student-bottom-nav')?.classList.add('hidden');
    overlay.classList.remove('hidden');
    setTimeout(() => {
      overlay.classList.remove('opacity-0');
      overlay.classList.add('opacity-100');
      if (drawer) {
        drawer.classList.remove('scale-95');
        drawer.classList.add('scale-100');
      }
    }, 10);
    this.showStudentPhase('slq-join');
    const input = document.getElementById('slq-code-input');
    if (input) {
      input.value = '';
      setTimeout(() => input.focus(), 200);
    }
  }

  closeStudentModal() {
    this.security?.disable();
    // Restaurar barra inferior móvil al cerrar Quiz en Vivo
    document.getElementById('student-bottom-nav')?.classList.remove('hidden');
    const overlay = document.getElementById('slq-modal-overlay');
    const drawer = document.getElementById('slq-modal-drawer');
    if (!overlay) return;
    overlay.classList.remove('opacity-100');
    overlay.classList.add('opacity-0');
    if (drawer) {
      drawer.classList.remove('scale-100');
      drawer.classList.add('scale-95');
    }
    setTimeout(() => overlay.classList.add('hidden'), 300);
  }
}
