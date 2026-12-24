// ① 학생검색 탭
import { state, memos, stars, toggleStar, loadRecord, onChange } from './store.js';
import { ctx, setCtx } from './ctx.js';
import { esc, $, $$, fmt, dash, convert5to9, subjectGroup, GROUP_ORDER, lineChart, modal, makeSortable, highlight } from './ui.js';
import { renderPages } from './pdfview.js';

let root, sub = '내신';
const S = () => state.data.students?.students || [];
const byId = (id) => S().find(s => s.id === id);

export function mountStudent(el) {
  root = el;
  onChange(w => { if (w === 'log' && ctx.sid && !root.classList.contains('hidden')) renderHopes(); });
  document.addEventListener('click', e => { if (!e.target.closest('.searchbar')) $('#suggest', root)?.classList.add('hidden'); });
  render();
}

export function render() {
  if (state.studentMode) { root.innerHTML = '<div id="stuBody"></div>'; renderStudent(); return; }
  const cls = [...new Set(S().map(s => s.cls))].sort();
  root.innerHTML = `
    <div class="searchbar">
      <input id="q" placeholder="학번 또는 이름으로 검색 (예: 2301, 홍길동)" autocomplete="off">
      <select id="clsPick"><option value="">반별 보기</option>${cls.map(c => `<option value="${c}">2-${c}</option>`).join('')}</select>
      <div id="suggest" class="suggest hidden"></div>
    </div>
    <div id="stuBody">${ctx.sid ? '' : '<div class="empty">학생을 검색하세요.</div>'}</div>`;
  const q = $('#q', root), sg = $('#suggest', root);
  const show = (list) => {
    sg.innerHTML = list.slice(0, 40).map(s => `<div data-id="${s.id}">${s.id} ${esc(s.name)}</div>`).join('') || '<div class="muted">검색 결과 없음</div>';
    sg.classList.remove('hidden');
  };
  q.addEventListener('input', () => {
    const v = q.value.trim(); if (!v) { sg.classList.add('hidden'); return; }
    show(S().filter(s => s.id.startsWith(v) || (s.name || '').includes(v)));
  });
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { const f = $('div[data-id]', sg); if (f) select(f.dataset.id); } });
  $('#clsPick', root).addEventListener('change', e => { if (e.target.value) show(S().filter(s => String(s.cls) === e.target.value)); });
  sg.addEventListener('click', e => { const d = e.target.closest('[data-id]'); if (d) select(d.dataset.id); });
  if (ctx.sid) renderStudent();
}

export function select(id) {
  setCtx({ sid: id, tab: `학생검색 › ${sub}`, item: '' });
  $('#suggest', root)?.classList.add('hidden');
  const q = $('#q', root); if (q) q.value = '';
  renderStudent();
}

function birthText(b) {
  if (!b || !/^\d{6}$/.test(b)) return dash(b);
  const yy = +b.slice(0, 2); const y = (yy <= 30 ? 2000 : 1900) + yy;
  return `${y}.${b.slice(2, 4)}.${b.slice(4, 6)} <span class="muted">(${b})</span>`;
}

function renderStudent() {
  const s = byId(ctx.sid); const body = $('#stuBody', root);
  if (!s) { body.innerHTML = '<div class="empty">학생을 찾을 수 없습니다.</div>'; return; }
  const G = state.data.grades?.students?.[s.id];
  const semSubj = (sem) => (G?.subjects || []).filter(x => x.sem === sem).map(x => esc(x.name)).join(', ');
  body.innerHTML = `
    <div class="rowflex" style="justify-content:space-between;margin-bottom:10px">
      <h2 class="stuname">${s.id} ${esc(s.name)} <span class="muted" style="font-size:16px">${esc(s.gender || '')}</span></h2>
      ${state.studentMode ? '' : '<button id="btnMemoAll" class="btn">메모정리</button>'}
    </div>
    <div class="stutop">
      <div class="card compact" data-item="인적사항">
        <h3>인적사항</h3>
        <dl class="kv4">
          <dt>생년월일</dt><dd>${birthText(s.birth)}</dd><dt>통학</dt><dd>${dash(s.commute)}</dd>
          <dt>학생</dt><dd>${dash(s.phone)}</dd><dt>보호자1</dt><dd>${dash(s.parent1)}</dd>
          <dt>보호자2</dt><dd>${dash(s.parent2)}</dd><dt></dt><dd></dd>
          <dt>주소</dt><dd class="wide">${dash(s.address)}</dd>
          <dt>희망진로</dt><dd class="wide">${dash(s.dream)}</dd>
          <dt>좋아하는 과목</dt><dd>${dash(s.likeSubject)}</dd><dt>싫어하는 과목</dt><dd>${dash(s.dislikeSubject)}</dd>
          <dt>장점</dt><dd>${dash(s.strength)}</dd><dt>단점</dt><dd>${dash(s.weakness)}</dd>
          <dt>좋아하는 것</dt><dd>${dash(s.favorite)}</dd><dt>싫어하는 것</dt><dd>${dash(s.dislike)}</dd>
        </dl>
      </div>
      <div class="card" id="hopeCard" data-item="희망대학·학과"></div>
      <div class="card" data-item="학기별 선택과목">
        <h3>학기별 선택과목</h3>
        <dl class="kv">
          <dt>1학년</dt><dd class="muted">공통과목</dd>
          <dt>2학년 1학기</dt><dd>${semSubj('2-1') || dash()}</dd>
          <dt>2학년 2학기</dt><dd>${semSubj('2-2-1차') || dash()}</dd>
        </dl>
      </div>
    </div>
    <div class="subtabs" id="stuTabs">${['내신', '모의고사', '생기부'].map(t => `<button data-sub="${t}" class="${t === sub ? 'active' : ''}">${t}</button>`).join('')}</div>
    <div id="stuSub"></div>`;
  if (!state.studentMode) $('#btnMemoAll', body).onclick = () => openMemoSummary(s);
  $('#stuTabs', body).onclick = e => {
    const b = e.target.closest('[data-sub]'); if (!b) return;
    sub = b.dataset.sub; $$('#stuTabs button', body).forEach(x => x.classList.toggle('active', x === b));
    setCtx({ tab: `학생검색 › ${sub}`, item: '' }); renderSub(s);
  };
  renderHopes(); renderSub(s);
}

function renderHopes() {
  const s = byId(ctx.sid); const card = $('#hopeCard', root); if (!s || !card) return;
  const st = state.studentMode ? state.studentStars : stars(s.id);
  const starList = state.studentMode
    ? (st.length ? `<table class="t"><tbody>${st.map(o => `<tr><td class="l">★ ${esc(o.univ)} ${esc(o.dept || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">아직 표시된 관심학과가 없습니다.</p>')
    : null;
  card.innerHTML = `
    <h3>희망대학·학과</h3>
    <table class="t"><thead><tr><th>지망</th><th class="l">대학</th><th class="l">학과</th><th>희망 전형</th></tr></thead><tbody>
      ${s.hopes.length ? s.hopes.map(h => `<tr><td>${h.rank}</td><td class="l">${dash(h.univ)}</td><td class="l">${dash(h.major)}</td><td>${dash(h.type)}</td></tr>`).join('') : '<tr><td colspan="4" class="muted">희망대학 미제출</td></tr>'}
    </tbody></table>
    ${s.wantSelf ? `<p class="src">인적사항 기재: ${esc(s.wantSelf)}</p>` : ''}
    <h3 style="margin-top:14px">☆ 관심학과 <span class="sub">${state.studentMode ? '선생님이 표시' : '바로가기 탭에서 표시'}</span></h3>
    ${starList ?? (st.length ? `<table class="t"><tbody>${st.map(o => `<tr><td class="l">★ ${esc(o['대학'])} ${esc(o['학과'])}</td><td class="muted">${esc(o['작성자이름'])} · ${esc(o['작성일시'].slice(0, 16))}${o._pending ? ' · <span class="tag warn">저장 대기</span>' : ''}</td><td><button class="btn small" data-unstar="${esc(o['대학'])}|${esc(o['학과'])}">해제</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">아직 표시된 관심학과가 없습니다.</p>')}`;
  $$('[data-unstar]', card).forEach(b => b.onclick = () => { const [u, d] = b.dataset.unstar.split('|'); toggleStar(s, u, d); });
}

function renderSub(s) {
  const el = $('#stuSub', root);
  if (sub === '내신') el.innerHTML = gradesHtml(s);
  else if (sub === '모의고사') el.innerHTML = mockHtml(s);
  else { el.innerHTML = '<div class="empty">학생부 정보를 불러오는 중…</div>'; renderRecord(s, el); }
  $$('table.t', el).forEach(makeSortable);
  // 과목별 성적: 학기 거르기
  $$('[data-semf]', el).forEach(b => b.onclick = () => {
    $$('[data-semf]', el).forEach(x => x.classList.toggle('active', x === b));
    $$('#subjTable tbody tr', el).forEach(tr => tr.classList.toggle('hidden', b.dataset.semf !== '전체' && tr.dataset.sem !== b.dataset.semf));
  });
}

// ---------------- 내신 ----------------
function gradesHtml(s) {
  const G = state.data.grades?.students?.[s.id]; const T = state.data.conversion_table;
  if (!G) return '<div class="empty">내신 자료가 없습니다.</div>';
  const conv = v => { const c = convert5to9(v, T); return c === null ? '<span class="muted">범위 밖</span>' : c.toFixed(2); };
  const semRows = [
    ['1학년 1학기', G.sem['1-1']], ['1학년 2학기', G.sem['1-2']],
    ['2학년 1학기 1차고사', G.sem['2-1-1차']], ['2학년 1학기 2차고사', G.sem['2-1-2차']], ['2학년 1학기 학기말', G.sem['2-1']],
    ['2학년 2학기 1차고사 (잠정)', G.sem['2-2-1차']],
  ];
  const SEM_SORT = { '1-1': 1, '1-2': 2, '2-1': 3, '2-2-1차': 4 };
  const semName = (k, short) => k === '2-2-1차' ? (short ? '2-2 1차*' : '2-2 1차(잠정)') : k;
  const semKeys = Object.keys(SEM_SORT).filter(k => G.subjects.some(x => x.sem === k));
  const subjRows = [...G.subjects].sort((a, b) => (SEM_SORT[a.sem] ?? 9) - (SEM_SORT[b.sem] ?? 9));
  const tLabel = T ? `${esc(T.label)}${T.teacherConfirmed ? '' : ' <span class="tag warn">교사 확인 전</span>'}` : '<span class="tag warn">환산표 없음</span>';
  // 교과별 추이 (학점 가중 평균 등급)
  const sems = [['1-1', '1-1'], ['1-2', '1-2'], ['2-1', '2-1'], ['2-2-1차', '2-2 1차(잠정)']].filter(([k]) => G.subjects.some(x => x.sem === k));
  const grp = {};
  for (const x of G.subjects) {
    if (typeof x.grade !== 'number') continue; const g = subjectGroup(x.name);
    const k = (grp[g] ??= {}); const a = (k[x.sem] ??= { w: 0, s: 0 }); a.w += x.credits; a.s += x.grade * x.credits;
  }
  const groups = GROUP_ORDER.filter(g => grp[g]);
  const avg = (g, sem) => grp[g]?.[sem] ? grp[g][sem].s / grp[g][sem].w : null;
  const chartSem = lineChart({
    labels: ['1-1', '1-2', '2-1', '2-2 1차'],
    series: [
      { name: '5등급 평균', values: [G.sem['1-1'], G.sem['1-2'], G.sem['2-1'], G.sem['2-2-1차']] },
      { name: '9등급 환산', values: [G.sem['1-1'], G.sem['1-2'], G.sem['2-1'], G.sem['2-2-1차']].map(v => convert5to9(v, T)), dash: true },
    ], min: 1, max: 9, invert: true, yLabel: '등급',
  });
  const chartGrp = lineChart({ labels: sems.map(x => x[1]), series: groups.map(g => ({ name: g, values: sems.map(([k]) => avg(g, k)) })), min: 1, max: 5, invert: true, yLabel: '등급(5)' });
  return `
    <div class="notice">적용 환산표: ${tLabel} · 표의 두 값 사이는 비례 계산 · 2학년 2학기는 1차 정기시험 결과(잠정)입니다.</div>
    <div class="grid2">
      <div class="card" data-item="내신 › 학기별 성적">
        <h3>학기별 성적 <span class="sub">전과목 등급 평균</span></h3>
        <table class="t"><thead><tr><th class="l">구분</th><th>5등급 평균</th><th>9등급 환산</th></tr></thead><tbody>
          ${semRows.map(([l, v]) => `<tr><td class="l">${l}</td><td>${dash(v)}</td><td>${v === null || v === undefined ? dash() : conv(v)}</td></tr>`).join('')}
          <tr style="font-weight:700"><td class="l">현재 누적 (${esc(G.cumulativeBasis || '')})</td><td>${dash(G.cumulative, 3)}</td><td>${G.cumulative === null || G.cumulative === undefined ? dash() : conv(G.cumulative)}</td></tr>
        </tbody></table>
        ${G.rank2_2_1 ? `<p class="src">2-2 1차고사 등수: ${G.rank2_2_1}</p>` : ''}
      </div>
      <div class="card" data-item="내신 › 성적 추이"><h3>성적 추이 <span class="sub">위로 갈수록 좋음</span></h3>${chartSem}</div>
    </div>
    <div class="grid2">
      <div class="card" data-item="내신 › 교과별 추이">
        <h3>교과별 추이 <span class="sub">학점 가중 평균 등급(5등급제)</span></h3>
        <table class="t"><thead><tr><th class="l">교과</th>${sems.map(x => `<th>${x[1]}</th>`).join('')}</tr></thead><tbody>
          ${groups.map(g => `<tr><td class="l">${g}</td>${sems.map(([k]) => `<td>${dash(avg(g, k), 2)}</td>`).join('')}</tr>`).join('')}
        </tbody></table>
        ${chartGrp}
      </div>
      <div class="card" data-item="내신 › 과목별 성적">
        <h3>과목별 성적 <span class="sub">${subjRows.length}과목 · 표 안에서 스크롤 · 머리글을 누르면 정렬 · 성취도에 마우스를 올리면 분포비율</span></h3>
        <div class="semfilter">${['전체', ...semKeys].map(k => `<button class="btn small${k === '전체' ? ' active' : ''}" data-semf="${k}">${k === '전체' ? '전체' : semName(k)}</button>`).join('')}</div>
        <div class="tablewrap subjwrap"><table class="t" id="subjTable"><thead><tr>
          <th class="sortable" data-col="0">학기</th><th class="sortable" data-col="1">교과</th><th class="sortable l" data-col="2">과목</th><th class="sortable" data-col="3">학점</th><th class="sortable" data-col="4">원점수</th><th class="sortable" data-col="5">과목평균</th><th class="sortable" data-col="6">성취도</th><th class="sortable" data-col="7">등급</th><th class="sortable" data-col="8">수강자</th><th class="l">비고</th>
        </tr></thead><tbody>
          ${subjRows.map(x => `<tr data-sem="${x.sem}"><td data-v="${SEM_SORT[x.sem] ?? 9}">${semName(x.sem, true)}</td><td>${subjectGroup(x.name)}</td><td class="l">${esc(x.name)}</td><td>${x.credits}</td><td>${dash(x.score)}</td><td>${dash(x.courseAvg)}</td><td${x.dist ? ` title="성취도별 분포비율: ${esc(x.dist)}" class="hasdist"` : ''}>${dash(x.ach)}</td><td><b>${dash(x.grade)}</b></td><td>${dash(x.n)}</td><td class="l small">${[x.kind === '체육예술' ? '성취도만 산출' : '', x.kind === '교양' ? '이수(P)' : '', x.note ? esc(x.note) : '', x.excelGrade != null ? `학생부 등급 적용(엑셀 ${x.excelGrade})` : ''].filter(Boolean).join(' · ')}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="src">1학년 과목과 2학년 체육·예술·교양은 학생부 성적표, 2학년 일반과목은 성적 엑셀(등급은 학생부 우선) · * 잠정(1차 정기시험)${G.semComputed ? ` · ${G.semComputed.join(', ')} 학기 평균은 학생부 과목 등급으로 계산` : ''}${G.excelValues ? ` · 학생부 등급 반영으로 다시 계산: ${Object.entries(G.excelValues).map(([k, v]) => `${k}(엑셀 ${v})`).join(', ')}` : ''}</p>
      </div>
    </div>`;
}

// ---------------- 모의고사 ----------------
const AREAS = [['kor', '국어'], ['math', '수학'], ['eng', '영어'], ['hist', '한국사'], ['inq1', '탐구1'], ['inq2', '탐구2']];
function mockHtml(s) {
  const M = state.data.mock; const mine = M?.students?.[s.id] || {};
  const exams = [...(M?.exams || [])].sort((a, b) => String(a.key).localeCompare(String(b.key)));
  if (!exams.some(e => mine[e.key])) return '<div class="empty">모의고사 기록이 없습니다.</div>';
  const when = e => (e.grade && e.month) ? `${e.grade}학년 ${e.month}월` : esc(e.label);
  const hasG1 = exams.some(e => e.grade === 1);
  const cell = (o, k) => o?.[k] ?? null;
  const rows = exams.map(e => {
    const r = mine[e.key];
    if (!r) return `<tr><td class="l"><b>${when(e)}</b></td><td colspan="13" class="muted">기록 없음(미응시 등)</td></tr>`;
    const sc = (a) => `<td>${dash(cell(r[a], 'raw'))}</td><td>${dash(cell(r[a], 'std'))}</td><td>${dash(cell(r[a], 'pct'))}</td><td><b>${dash(cell(r[a], 'grade'))}</b></td>`;
    return `<tr><td class="l"><b>${when(e)}</b></td>${sc('kor')}${sc('math')}<td>${dash(cell(r.eng, 'raw'))}</td><td><b>${dash(cell(r.eng, 'grade'))}</b></td><td><b>${dash(cell(r.hist, 'grade'))}</b></td>
      <td>${esc(r.inq1?.subj || '')} ${dash(cell(r.inq1, 'pct'))}/<b>${dash(cell(r.inq1, 'grade'))}</b></td><td>${esc(r.inq2?.subj || '')} ${dash(cell(r.inq2, 'pct'))}/<b>${dash(cell(r.inq2, 'grade'))}</b></td></tr>`;
  }).join('');
  const labels = exams.map(e => (e.grade && e.month) ? `${e.grade}학년 ${e.month}월` : e.label.replace(' 학력평가', ''));
  const gradeChart = lineChart({ labels, series: AREAS.map(([k, n]) => ({ name: n, values: exams.map(e => mine[e.key]?.[k]?.grade ?? null) })), min: 1, max: 9, invert: true, yLabel: '등급' });
  const pctChart = lineChart({ labels, series: [['kor', '국어'], ['math', '수학'], ['inq1', '탐구1'], ['inq2', '탐구2']].map(([k, n]) => ({ name: n, values: exams.map(e => mine[e.key]?.[k]?.pct ?? null) })), min: 0, max: 100, yLabel: '백분위' });
  return `
    <div class="card" data-item="모의고사 › 회차별 성적">
      <h3>회차별 성적 <span class="sub">전 회차 ${exams.length}회 · 원점수 / 표준점수 / 백분위 / 등급</span></h3>
      <div class="tablewrap"><table class="t"><thead>
        <tr><th rowspan="2" class="l">학년·월</th><th colspan="4">국어</th><th colspan="4">수학</th><th colspan="2">영어</th><th>한국사</th><th>탐구1</th><th>탐구2</th></tr>
        <tr><th>원</th><th>표</th><th>백</th><th>등</th><th>원</th><th>표</th><th>백</th><th>등</th><th>원</th><th>등</th><th>등</th><th>백/등</th><th>백/등</th></tr>
      </thead><tbody>${rows}</tbody></table></div>
      ${hasG1 ? '' : '<p class="src">1학년 모의고사 성적 파일은 아직 등록되지 않았습니다(총망라 폴더에 없음). 파일이 들어오면 같은 표에 1학년 회차가 앞쪽에 추가됩니다.</p>'}
    </div>
    <div class="grid2">
      <div class="card" data-item="모의고사 › 영역별 등급 추이"><h3>영역별 등급 추이 <span class="sub">위로 갈수록 좋음</span></h3>${gradeChart}</div>
      <div class="card" data-item="모의고사 › 영역별 백분위 추이"><h3>영역별 백분위 추이</h3>${pctChart}</div>
    </div>`;
}

// ---------------- 생기부 ----------------
let recSub = '원본 보기';
async function renderRecord(s, el) {
  const rec = await loadRecord(s.id);
  if (ctx.sid !== s.id || sub !== '생기부') return;
  if (!rec) {
    el.innerHTML = `<div class="notice">이 학생의 학생부 자료가 아직 준비되지 않았습니다. 학생부 PDF가 드라이브 '학생부' 폴더에 올라오면 원본 보기와 정리 버전이 표시됩니다.</div>`;
    return;
  }
  const tabs = ['원본 보기', '항목별 정리', '키워드', '탐구주제 정리','역량별 정리', '심화 탐구주제 추천', '학과 추천'];
  el.innerHTML = `<div class="subtabs small" id="recTabs">${tabs.map(t => `<button data-r="${t}" class="${t === recSub ? 'active' : ''}">${t}</button>`).join('')}</div><div id="recBody"></div>`;
  $('#recTabs', el).onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; recSub = b.dataset.r; $$('#recTabs button', el).forEach(x => x.classList.toggle('active', x === b)); setCtx({ tab: `학생검색 › 생기부 › ${recSub}`, item: '' }); drawRec(rec, $('#recBody', el)); };
  drawRec(rec, $('#recBody', el));
}

const loc = (x) => [x.grade ? `${x.grade}학년` : '', x.area, x.sub].filter(Boolean).join(' · ');
const quote = (x, word) => `<div class="quote"><span class="loc">${esc(loc(x))}</span>${highlight(x.quote ?? x.text ?? '', word)}</div>`;

function drawRec(rec, el) {
  const secs = rec.sections || [];
  const needs = '<div class="notice">정리 데이터가 아직 없습니다. (학생부 분석 후 채워집니다)</div>';
  const STALE_TABS = ['탐구주제 정리', '역량별 정리', '심화 탐구주제 추천', '학과 추천'];
  const stale = rec.notesStale && STALE_TABS.includes(recSub) ? `<div class="notice">${esc(rec.notesStale)}</div>` : '';
  if (recSub === '원본 보기' && rec.classPdf) {
    const c = rec.classPdf;
    el.innerHTML = `<p class="src">원본: ${esc(rec.pdf?.file || '반별 학생부')} 중 이 학생 부분(${c.from}~${c.to}쪽, ${c.to - c.from + 1}쪽)만 표시합니다. 드라이브 권한으로 불러옵니다.</p><div class="pdfpages"><div class="empty">원본을 불러오는 중… (처음 열 때는 반 파일 전체를 받느라 몇 초 걸립니다)</div></div>`;
    renderPages(c, $('.pdfpages', el));
    return;
  }
  if (recSub === '원본 보기') {
    el.innerHTML = rec.pdfFileId
      ? `<iframe class="pdf" src="https://drive.google.com/file/d/${encodeURIComponent(rec.pdfFileId)}/preview" title="학생부 원본"></iframe><p class="src">드라이브 권한으로 열립니다. 보이지 않으면 브라우저에서 같은 학교 계정으로 구글에 로그인되어 있는지 확인하세요.</p>`
      : '<div class="notice">원본 PDF가 드라이브에 없습니다.</div>';
  } else if (recSub === '항목별 정리') {
    drawAreas(secs, el);
  } else if (recSub === '키워드') {
    const kws = rec.keywords || [];
    el.innerHTML = `
      <div class="card" data-item="생기부 › 키워드 빈도"><h3>많이 나온 탐구 주제·소재 키워드</h3>${kws.length ? kws.slice(0, 50).map(k => `<span class="kw" data-w="${esc(k.word)}">${esc(k.word)} <span class="muted">${k.count}</span></span>`).join('') : needs}</div>
      <div class="card" data-item="생기부 › 키워드 검색"><h3>키워드 검색 <span class="sub">학년·과목 세특·창체·행특 중 어디에 나오는지</span></h3>
        <div class="filters"><input id="kwq" placeholder="찾을 단어"><span id="kwcount" class="muted"></span></div><div id="kwres"></div></div>`;
    const run = (w) => {
      $('#kwq', el).value = w; const hits = w ? secs.filter(x => (x.text || '').includes(w)) : [];
      $('#kwcount', el).textContent = w ? `${hits.length}개 항목` : '';
      $('#kwres', el).innerHTML = hits.map(x => quote(x, w)).join('') || (w ? '<div class="empty">찾는 단어가 없습니다.</div>' : '');
    };
    $('#kwq', el).addEventListener('input', e => run(e.target.value.trim()));
    $$('.kw', el).forEach(k => k.onclick = () => run(k.dataset.w));
  } else if (recSub === '탐구주제 정리') {
    const T = rec.topics || [];
    if (!T.length) { el.innerHTML = stale + needs; return; }
    const by = (f) => T.reduce((m, t) => ((m[f(t)] ??= []).push(t), m), {});
    const grades = by(t => t.grade);
    el.innerHTML = Object.keys(grades).sort().map(gr => `
      <div class="card" data-item="생기부 › 탐구주제 › ${gr}학년"><h3>${gr}학년</h3>
        <table class="t"><thead><tr><th>영역</th><th class="l">과목/항목</th><th class="l">탐구 주제</th></tr></thead><tbody>
        ${grades[gr].map(t => `<tr><td>${esc(t.area)}</td><td class="l"><a href="#" data-grp="${esc(t.area === '창체' ? t.sub : t.group)}" data-kind="${t.area === '창체' ? 'sub' : 'group'}">${esc(t.sub)}</a></td><td class="l">${esc(t.topic)}</td></tr>`).join('')}
        </tbody></table></div>`).join('') + '<p class="src">과목을 누르면 같은 교과군의 탐구 주제를, 창체 항목을 누르면 모든 학년의 같은 항목을 모아 보여줍니다.</p>';
    $$('[data-grp]', el).forEach(a => a.onclick = (e) => {
      e.preventDefault(); const key = a.dataset.grp, kind = a.dataset.kind;
      const list = T.filter(t => kind === 'sub' ? (t.area === '창체' && t.sub === key) : (t.area !== '창체' && t.group === key)).sort((a, b) => a.grade - b.grade);
      modal(kind === 'sub' ? `창체 › ${key} (전 학년)` : `${key} 교과군 탐구 주제`, list.map(t => `<div class="quote"><span class="loc">${esc(loc(t))}</span><b>${esc(t.topic)}</b>${t.evidence ? '<br>' + esc(t.evidence) : ''}</div>`).join(''));
    });
  } else if (recSub === '역량별 정리') {
    const C = rec.competencies || [];
    if (!C.length) { el.innerHTML = stale + needs; return; }
    const FRAME = [['학업역량', ['학업성취도', '학업태도', '탐구력']], ['진로역량', ['전공(계열) 관련 교과 이수 노력', '전공(계열) 관련 교과 성취도', '진로 탐색 활동과 경험']], ['공동체역량', ['협업과 소통능력', '나눔과 배려', '성실성과 규칙준수', '리더십']]];
    el.innerHTML = '<p class="src">분류 기준: 학생부종합전형 평가요소 역량별 평가문항</p>' + FRAME.map(([c, items]) => `<div class="card"><h3>${c}</h3>${items.map(it => {
      const qs = C.filter(x => x.item === it);
      return `<div data-item="생기부 › 역량 › ${it}"><h4 style="margin:8px 0 4px">${it} <span class="muted">${qs.length}</span></h4>${qs.map(x => quote(x)).join('') || '<p class="muted">해당 문구 없음</p>'}</div>`;
    }).join('')}</div>`).join('');
  } else if (recSub === '심화 탐구주제 추천') {
    const D = rec.deepTopics || [];
    el.innerHTML = D.length ? D.map((d, i) => `<div class="card" data-item="생기부 › 심화 추천 ${i + 1}"><h3>${i + 1}. ${esc(d.title)} <span class="sub">${esc(d.level || '')}</span></h3><p>${esc(d.description || '')}</p>${(d.refs || []).length ? `<p class="src">참고: ${d.refs.map(esc).join(' · ')}</p>` : ''}<h4 style="margin:6px 0 2px">근거가 된 생기부 내용</h4>${(d.evidence || []).map(x => quote(x)).join('')}</div>`).join('') : needs;
  } else if (recSub === '학과 추천') {
    const D = rec.majors || [];
    el.innerHTML = D.length ? D.map((d, i) => `<div class="card" data-item="생기부 › 학과 추천 ${esc(d.major)}"><h3>${i + 1}. ${esc(d.major)} <span class="sub">${esc(d.fit || '')}</span></h3><p>${esc(d.rationale || '')}</p>${(d.relatedCourses || []).length ? `<p class="src">관련 이수 과목: ${d.relatedCourses.map(esc).join(', ')}</p>` : ''}<h4 style="margin:6px 0 2px">근거가 된 생기부 내용</h4>${(d.evidence || []).map(x => quote(x)).join('')}</div>`).join('') : needs;
  }
  if (stale) el.insertAdjacentHTML('afterbegin', stale);
  $$('table.t', el).forEach(makeSortable);
}

// ---------------- 생기부 › 항목별 정리 ----------------
// 같은·비슷한 영역의 학생부 원문을 요약 없이 그대로 모아 보여줌 (예: 수학 → 1~3학년 수학 과목 세특 전부)
const AREA_ORDER = ['국어', '수학', '영어', '사회', '과학', '기술·가정/정보', '제2외국어/한문', '체육', '예술', '기타',
  '자율·자치활동', '동아리활동', '진로활동', '독서', '행동특성 및 종합의견'];
const AREA_LABEL = { '제2외국어/한문': '한문·제2외국어', '기술·가정/정보': '기술·가정·정보', '행동특성 및 종합의견': '행특(종합의견)' };
function areaOf(x) {
  if (x.area === '교과') return /한문|일본어|중국어|독일어|프랑스어|스페인어|러시아어|아랍어|베트남어/.test(x.sub) ? '제2외국어/한문' : (x.group || '기타');
  if (x.area === '창체') return x.sub === '자율활동' ? '자율·자치활동' : x.sub === '진로희망분야' ? '진로활동' : x.sub;
  if (x.area === '독서') return '독서';
  if (x.area === '행특') return '행동특성 및 종합의견';
  return x.area || '기타';
}
let areaPick = null;
function drawAreas(secs, el) {
  const by = {};
  secs.forEach((x, i) => { if ((x.text || '').trim()) (by[areaOf(x)] ??= []).push({ ...x, _i: i }); });
  const keys = [...AREA_ORDER.filter(k => by[k]), ...Object.keys(by).filter(k => !AREA_ORDER.includes(k))];
  if (!keys.length) { el.innerHTML = '<div class="notice">학생부 본문이 없습니다.</div>'; return; }
  if (!by[areaPick]) areaPick = keys[0];
  const isSubj = k => AREA_ORDER.indexOf(k) > -1 && AREA_ORDER.indexOf(k) < 10;
  el.innerHTML = `<div class="areas">
    <nav class="areanav">
      <div class="navhead">교과 세특</div>${keys.filter(isSubj).map(btn).join('')}
      <div class="navhead">창체·기타</div>${keys.filter(k => !isSubj(k)).map(btn).join('')}
    </nav>
    <div id="areaBody" class="areabody"></div></div>
    <p class="src">학생부 원문을 그대로 옮긴 것입니다(요약 아님). 학년 순으로 나열합니다.</p>`;
  function btn(k) { return `<button data-a="${esc(k)}" class="${k === areaPick ? 'active' : ''}">${esc(AREA_LABEL[k] || k)} <span class="n">${by[k].length}</span></button>`; }
  const show = () => {
    const list = by[areaPick].sort((a, b) => (a.grade || 9) - (b.grade || 9) || a._i - b._i);
    const name = AREA_LABEL[areaPick] || areaPick;
    $('#areaBody', el).innerHTML = `<div class="card" data-item="생기부 › 항목별 정리 › ${esc(name)}"><h3>${esc(name)} <span class="sub">${list.length}개 항목 · 원문 그대로</span></h3>
      ${list.map(x => `<div class="areaitem"><div class="ahead">${x.grade ? `<span class="gr">${x.grade}학년</span>` : ''}<b>${esc(x.sub === '공통' ? '독서활동' : x.sub)}</b>${x.hours ? ` <span class="muted">${x.hours}시간</span>` : ''}</div><div class="atext">${esc(x.text)}</div></div>`).join('')}</div>`;
  };
  $('.areanav', el).onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return; areaPick = b.dataset.a;
    $$('.areanav button', el).forEach(x => x.classList.toggle('active', x === b));
    setCtx({ item: `생기부 › 항목별 정리 › ${AREA_LABEL[areaPick] || areaPick}` }); show();
  };
  show();
}

// ---------------- 메모정리 ----------------
function openMemoSummary(s) {
  const list = memos(s.id);
  const teachers = [...new Set(list.map(m => m['작성자이름'] || m['작성자이메일']))];
  const body = modal(`${s.id} ${s.name} — 메모정리 (${list.length}건)`, `
    <div class="filters"><select id="mt"><option value="">모든 선생님</option>${teachers.map(t => `<option>${esc(t)}</option>`).join('')}</select>
    <select id="mtab"><option value="">모든 탭</option>${[...new Set(list.map(m => m['탭']))].map(t => `<option>${esc(t)}</option>`).join('')}</select></div>
    <div id="mlist"></div>`);
  const draw = () => {
    const t = $('#mt', body).value, tb = $('#mtab', body).value;
    const f = list.filter(m => (!t || (m['작성자이름'] || m['작성자이메일']) === t) && (!tb || m['탭'] === tb));
    $('#mlist', body).innerHTML = f.map(m => `<div class="memo-item"><div class="meta"><span>${esc(m['탭'])}${m['항목'] ? ' › ' + esc(m['항목']) : ''}</span><span>${esc(m['작성자이름'])} · ${esc(m['작성일시'])}${m.edited ? ' (수정됨)' : ''}</span></div><div class="txt">${esc(m.text)}</div></div>`).join('') || '<div class="empty">메모가 없습니다.</div>';
  };
  $('#mt', body).onchange = draw; $('#mtab', body).onchange = draw; draw();
}
