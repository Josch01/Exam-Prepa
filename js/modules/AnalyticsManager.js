// ============================================================
//  AnalyticsManager — Gráficas Chart.js y tabla de preguntas difíciles
// ============================================================

import { LatexService } from '../core/LatexService.js';

export class AnalyticsManager {
  constructor({ api, ui }) {
    this.api = api;
    this.ui = ui;
    this.chartAvgExam = null;
    this.chartDistribution = null;
    this.chartTimeline = null;
  }

  async render() {
    try {
      const data = await this.api.request('GET', '/api/analytics');

      const filterEl = document.getElementById('analytics-exam-filter');
      if (!filterEl) return;

      const currentVal = filterEl.value;
      if (filterEl.options.length <= 1) {
        data.avgByExam.forEach(e => {
          const opt = document.createElement('option');
          opt.value = e.id;
          opt.textContent = e.title + (e.description ? ' — ' + e.description : '');
          filterEl.appendChild(opt);
        });
        filterEl.value = currentVal;
      }

      this.ui.syncCustomSelect('analytics-exam-filter');

      const isLight = document.documentElement.getAttribute('data-theme-mode') === 'light';
      const gridColor = isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.06)';
      const tickColor = isLight ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.5)';
      const labelColor = isLight ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.7)';

      const filterId = filterEl.value;
      const avgData = filterId ? data.avgByExam.filter(e => e.id === filterId) : data.avgByExam;

      // 1. Gráfica: Promedio por examen (barras)
      if (this.chartAvgExam) this.chartAvgExam.destroy();
      const ctxBar = document.getElementById('chart-avg-exam').getContext('2d');
      this.chartAvgExam = new window.Chart(ctxBar, {
        type: 'bar',
        data: {
          labels: avgData.map(e => e.title + (e.description ? '\n' + e.description : '')),
          datasets: [{
            label: 'Promedio %',
            data: avgData.map(e => e.avg),
            backgroundColor: avgData.map(e =>
              e.avg >= 70 ? 'rgba(0, 200, 151, 0.7)' :
                e.avg >= 40 ? 'rgba(255, 193, 7, 0.7)' : 'rgba(239, 68, 68, 0.7)'
            ),
            borderRadius: 6,
            borderSkipped: false
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                afterLabel: (ctx) => {
                  const e = avgData[ctx.dataIndex];
                  return `${e.attempts} intento${e.attempts !== 1 ? 's' : ''}`;
                }
              }
            }
          },
          scales: {
            x: { max: 100, grid: { color: gridColor }, ticks: { color: tickColor } },
            y: { grid: { display: false }, ticks: { color: labelColor, font: { size: 11 } } }
          }
        }
      });

      // 2. Gráfica: Distribución de rendimiento (dona)
      if (this.chartDistribution) this.chartDistribution.destroy();
      const ctxDonut = document.getElementById('chart-distribution').getContext('2d');
      const dist = data.distribution;
      this.chartDistribution = new window.Chart(ctxDonut, {
        type: 'doughnut',
        data: {
          labels: ['Excelente (≥90%)', 'Bien (70-89%)', 'Regular (40-69%)', 'Reprobado (<40%)'],
          datasets: [{
            data: [dist.excellent, dist.good, dist.needsWork, dist.failing],
            backgroundColor: [
              'rgba(0, 200, 151, 0.8)',
              'rgba(99, 102, 241, 0.8)',
              'rgba(255, 193, 7, 0.8)',
              'rgba(239, 68, 68, 0.8)'
            ],
            borderWidth: 0,
            hoverOffset: 8
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '60%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: { color: labelColor, padding: 12, font: { size: 11 } }
            }
          }
        }
      });

      // 3. Gráfica: Intentos por día (línea)
      if (this.chartTimeline) this.chartTimeline.destroy();
      const ctxLine = document.getElementById('chart-timeline').getContext('2d');
      this.chartTimeline = new window.Chart(ctxLine, {
        type: 'line',
        data: {
          labels: data.timeline.map(t => {
            const d = new Date(t.date + 'T12:00:00');
            return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
          }),
          datasets: [{
            label: 'Intentos',
            data: data.timeline.map(t => t.count),
            borderColor: 'rgba(99, 102, 241, 0.9)',
            backgroundColor: 'rgba(99, 102, 241, 0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 3,
            pointBackgroundColor: 'rgba(99, 102, 241, 1)',
            pointHoverRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              grid: { color: gridColor },
              ticks: { color: tickColor, maxRotation: 45, font: { size: 10 } }
            },
            y: {
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: { color: tickColor, stepSize: 1 }
            }
          }
        }
      });

      // 4. Tabla: Preguntas más difíciles
      const tableEl = document.getElementById('hardest-questions-table');
      if (!data.hardestQuestions.length) {
        tableEl.innerHTML = '<div class="flex flex-col items-center justify-center py-10 opacity-50"><i data-lucide="inbox" class="w-12 h-12 mb-3"></i><p class="text-sm font-medium">Se necesitan más intentos para generar datos.</p></div>';
        this.ui.updateIcons(tableEl);
      } else {
        tableEl.innerHTML = `
          <div class="w-full">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="text-[10px] uppercase tracking-widest text-gray-500 border-b border-white/10">
                  <th class="pb-3 px-4 font-bold text-center w-12">#</th>
                  <th class="pb-3 font-bold">Examen</th>
                  <th class="pb-3 font-bold">Pregunta</th>
                  <th class="pb-3 font-bold text-center">Promedio</th>
                  <th class="pb-3 px-4 font-bold text-center">Intentos</th>
                </tr>
              </thead>
              <tbody>
                ${data.hardestQuestions.map((q, i) => {
                  const colorClass = q.examAvg >= 70
                    ? 'text-emerald-400 bg-emerald-500/10 ring-emerald-500/20'
                    : q.examAvg >= 40
                      ? 'text-yellow-400 bg-yellow-500/10 ring-yellow-500/20'
                      : 'text-red-400 bg-red-500/10 ring-red-500/20';
                  return `<tr class="border-b border-white/5 hover:bg-white/5 transition-colors">
                    <td class="p-4 text-center text-gray-500 font-mono text-xs">${i + 1}</td>
                    <td class="p-4 text-sm font-bold text-gray-300">${q.examTitle}</td>
                    <td class="p-4 text-sm text-gray-300 latex-container min-w-[250px]">${LatexService.formatLatexText(q.questionText)}</td>
                    <td class="p-4 text-center">
                      <span class="px-2.5 py-1 rounded-lg font-black text-xs ring-1 shadow-sm ${colorClass}">${q.examAvg}%</span>
                    </td>
                    <td class="p-4 text-center text-gray-400 text-sm">${q.attempts}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>`;
        LatexService.renderMath(tableEl);
      }
    } catch (e) {
      this.ui.toast('Error cargando analíticas: ' + e.message, 'error');
    }
  }
}
