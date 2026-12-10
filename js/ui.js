// 화면 공통 도구
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
// d 를 주면 그 자리까지 반올림(계산값용), 안 주면 원본 숫자를 그대로 표시
export const fmt = (v, d) => (v === null || v === undefined || v === '') ? '' : (typeof v === 'number' ? (Number.isInteger(v) || d === undefined ? String(v) : v.toFixed(d).replace(/0+$/, '').replace(/\.$/, '')) : esc(v));
export const dash = (v, d) => (v === null || v === undefined || v === '') ? '<span class="muted">–</span>' : fmt(v, d);

// 9등급 환산: 표의 두 대응점 사이를 비례(선형) 계산. 범위 밖이면 null.
export function convert5to9(x, table) {
  if (x === null || x === undefined || !table?.pairs5to9) return null;
  const p = table.pairs5to9;
  if (x < p[0][0] || x > p[p.length - 1][0]) return null;
  for (let i = 0; i < p.length; i++) {
    if (x === p[i][0]) return p[i][1];
    if (i < p.length - 1 && x > p[i][0] && x < p[i + 1][0]) {
      const [a5, a9] = p[i], [b5, b9] = p[i + 1];
      return a9 + (x - a5) * (b9 - a9) / (b5 - a5);
    }
  }
  return null;
}

// 과목명 → 교과(군)
const GROUPS = [
  ['제2외국어', /중국어|일본어|독일어|프랑스어|스페인어|한문/],
  ['수학', /수학|대수|미적분|기하|확률/],
  ['영어', /영어/],
  ['국어', /문학|독서|화법|작문|언어|매체|국어|글쓰기/],
  ['과학', /물리|화학|생명|지구|과학|역학|물질|세포|에너지/],
  ['사회', /지리|역사|세계사|사회|윤리|정치|법|경제|한국사/],
  ['예체능', /체육|음악|미술|운동|스포츠|예술/],
  ['정보', /정보/],
];
export function subjectGroup(name) {
  for (const [g, re] of GROUPS) if (re.test(name)) return g;
  return '기타';
}
export const GROUP_ORDER = ['국어', '수학', '영어', '사회', '과학', '정보', '제2외국어', '예체능', '기타'];

// 정렬 가능한 표: 머리글 클릭 시 정렬
export function makeSortable(table) {
  $$('th.sortable', table).forEach((th, idx) => {
    th.addEventListener('click', () => {
      const col = +th.dataset.col; const tbody = table.tBodies[0];
      const dir = th.dataset.dir === 'asc' ? 'desc' : 'asc'; th.dataset.dir = dir;
      const rows = [...tbody.rows];
      const val = r => { const t = r.cells[col]?.dataset.v ?? r.cells[col]?.textContent ?? ''; const n = parseFloat(t); return Number.isNaN(n) || !/^-?[\d.]+%?$/.test(t.trim()) ? t : n; };
      rows.sort((a, b) => { const x = val(a), y = val(b); const c = (typeof x === 'number' && typeof y === 'number') ? x - y : String(x).localeCompare(String(y), 'ko'); return dir === 'asc' ? c : -c; });
      rows.forEach(r => tbody.appendChild(r));
    });
  });
}

// 꺾은선 그래프 (SVG). invert=true면 값이 작을수록 위(등급용)
export const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];
export function lineChart({ labels, series, min, max, invert = false, height = 220, yLabel = '' }) {
  const W = 640, H = height, L = 40, R = 16, T = 16, B = 34;
  const vals = series.flatMap(s => s.values).filter(v => v !== null && v !== undefined);
  if (!vals.length) return '<div class="empty">표시할 값이 없습니다.</div>';
  const lo = min ?? Math.floor(Math.min(...vals)), hi = max ?? Math.ceil(Math.max(...vals));
  const span = hi - lo || 1;
  const x = i => L + (labels.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (labels.length - 1));
  const y = v => invert ? T + (v - lo) / span * (H - T - B) : H - B - (v - lo) / span * (H - T - B);
  const ticks = []; const step = span <= 9 ? 1 : Math.ceil(span / 8 / 5) * 5;
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  let g = `<svg viewBox="0 0 ${W} ${H}" role="img">`;
  for (const t of ticks) g += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#e2e5eb"/><text x="${L - 6}" y="${y(t) + 4}" font-size="11" text-anchor="end" fill="#6b7385">${t}</text>`;
  labels.forEach((lb, i) => { g += `<text x="${x(i)}" y="${H - 12}" font-size="11" text-anchor="middle" fill="#6b7385">${esc(lb)}</text>`; });
  if (yLabel) g += `<text x="4" y="12" font-size="11" fill="#6b7385">${esc(yLabel)}</text>`;
  series.forEach((s, si) => {
    const c = s.color || COLORS[si % COLORS.length];
    const pts = s.values.map((v, i) => v === null || v === undefined ? null : [x(i), y(v), v]);
    g += `<path d="${pathFrom(pts)}" fill="none" stroke="${c}" stroke-width="2.2" ${s.dash ? 'stroke-dasharray="5 4"' : ''}/>`;
    pts.forEach(p => { if (p) g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${c}"><title>${esc(s.name)}: ${fmt(p[2])}</title></circle>`; });
  });
  g += '</svg>';
  const legend = `<div class="legend">${series.map((s, si) => `<span><i style="background:${s.color || COLORS[si % COLORS.length]}"></i>${esc(s.name)}</span>`).join('')}</div>`;
  return `<div class="chart">${g}${legend}</div>`;
}
function pathFrom(pts) {
  let d = '', pen = false;
  for (const p of pts) { if (!p) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)} `; pen = true; }
  return d.trim();
}

export function modal(title, html) {
  $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html; $('#modal').classList.remove('hidden');
  return $('#modalBody');
}
export function closeModal() { $('#modal').classList.add('hidden'); }

export function highlight(text, word) {
  const t = esc(text); if (!word) return t;
  const w = esc(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return t.replace(new RegExp(w, 'g'), m => `<mark>${m}</mark>`);
}
