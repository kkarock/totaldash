// ② 바로가기 탭
import { state, isStarred, toggleStar, onChange } from './store.js';
import { ctx, setCtx } from './ctx.js';
import { esc, $, $$, dash, fmt, makeSortable } from './ui.js';

let root, sub = '입결 자료', selUniv = null, selDept = null, criteriaSub = '수능최저가 센 순';
const A = () => state.data.admissions?.rows || [];
const U = () => state.data.universities?.universities || [];
const C = () => state.data.criteria?.items || [];
const students = () => state.data.students?.students || [];

export function mountShortcut(el) {
  root = el;
  onChange(w => { if (w === 'log' && !root.classList.contains('hidden') && sub === '대학별 정리') drawStarBtns(); });
  render();
}

export function render() {
  root.innerHTML = `
    <div class="rowflex" style="justify-content:space-between">
      <div class="subtabs" id="scTabs" style="flex:1">${['입결 자료', '대학별 정리', '특정 요소별 대학 분류'].map(t => `<button data-s="${t}" class="${t === sub ? 'active' : ''}">${t}</button>`).join('')}</div>
      <label class="rowflex" title="☆를 누르면 이 학생의 관심학과로 저장됩니다">기준 학생
        <select id="baseStu"><option value="">선택</option>${students().map(s => `<option value="${s.id}" ${s.id === ctx.sid ? 'selected' : ''}>${s.id} ${esc(s.name)}</option>`).join('')}</select></label>
    </div>
    <div id="scBody"></div>`;
  $('#scTabs', root).onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; sub = b.dataset.s; $$('#scTabs button', root).forEach(x => x.classList.toggle('active', x === b)); setCtx({ tab: `바로가기 › ${sub}`, item: '' }); draw(); };
  $('#baseStu', root).onchange = e => { setCtx({ sid: e.target.value || null }); drawStarBtns(); };
  draw();
}
export function syncStudent() { const sel = $('#baseStu', root); if (sel) { sel.value = ctx.sid || ''; drawStarBtns(); } }

function draw() {
  const el = $('#scBody', root);
  if (sub === '입결 자료') drawAdmissions(el);
  else if (sub === '대학별 정리') drawUniv(el);
  else drawCriteria(el);
  $$('table.t', el).forEach(makeSortable);
}

// ---------- 입결 표 ----------
const COLS = [['univ', '대학'], ['region', '지역'], ['year', '학년도'], ['round', '수시/정시'], ['category', '유형'], ['track', '전형'], ['dept', '모집단위'], ['quota', '모집'], ['applicants', '지원'], ['compRate', '경쟁률'], ['waitlist', '충원(최종예비)'],
  ['avg', '평균'], ['cut50', '50%'], ['cut70', '70%'], ['cut80', '80%'], ['cut85', '85%'], ['cut100', '100%'], ['cutBasis', '성적 기준'], ['minReq', '수능최저']];
const LEFT = ['dept', 'track', 'minReq', 'cutBasis'];
function admTable(rows, cols = COLS) {
  // 값이 하나도 없는 열은 숨긴다
  const used = cols.filter(([k]) => ['univ', 'dept'].includes(k) || rows.some(r => r[k] !== null && r[k] !== undefined && r[k] !== ''));
  return `<div class="tablewrap"><table class="t"><thead><tr>${used.map(([k, n], i) => `<th class="sortable ${LEFT.includes(k) ? 'l' : ''}" data-col="${i}">${n}</th>`).join('')}<th>출처</th></tr></thead><tbody>
    ${rows.map(r => `<tr>${used.map(([k]) => `<td class="${LEFT.includes(k) ? 'l' : ''}${k === 'cutBasis' ? ' src' : ''}">${dash(r[k])}</td>`).join('')}<td class="src"${r.source?.text ? ` title="원문 줄: ${esc(r.source.text)}"` : ''}>${esc(r.source?.file?.split('/').pop() || '')}${r.source?.page ? ' p.' + r.source.page : ''}${r.source?.sheet ? ' [' + esc(r.source.sheet) + ']' : ''}${r.source?.row ? ' ' + r.source.row + '행' : ''}</td></tr>`).join('')}
  </tbody></table></div>`;
}
function drawAdmissions(el) {
  const rows = A();
  if (!rows.length) { el.innerHTML = '<div class="empty">입결 자료가 아직 없습니다.</div>'; return; }
  const uniq = k => [...new Set(rows.map(r => r[k]).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'ko'));
  el.innerHTML = `
    <div class="filters">
      <input id="aq" placeholder="대학·모집단위·전형 검색" style="min-width:240px">
      <select id="ar"><option value="">전체 지역</option>${uniq('region').map(v => `<option>${esc(v)}</option>`).join('')}</select>
      <select id="ay"><option value="">전체 학년도</option>${uniq('year').map(v => `<option>${esc(v)}</option>`).join('')}</select>
      <select id="ac"><option value="">전체 유형</option>${uniq('category').map(v => `<option>${esc(v)}</option>`).join('')}</select>
      <span id="acount" class="muted"></span>
    </div><div id="atable" data-item="입결 자료"></div>
    <p class="src">${esc(state.data.admissions?.meta?.note || '')}</p>`;
  const run = () => {
    const q = $('#aq', el).value.trim(), r = $('#ar', el).value, y = $('#ay', el).value, c = $('#ac', el).value;
    const words = q.split(/\s+/).filter(Boolean);
    const f = rows.filter(x => (!r || x.region === r) && (!y || String(x.year) === y) && (!c || x.category === c) && words.every(w => `${x.univ} ${x.dept} ${x.track} ${x.category}`.includes(w)));
    $('#acount', el).textContent = `${f.length.toLocaleString()}건${f.length > 2000 ? ' (앞 2,000건 표시 — 검색어로 좁혀 보세요)' : ''}`;
    $('#atable', el).innerHTML = admTable(f.slice(0, 2000)); makeSortable($('#atable table', el));
  };
  ['aq', 'ar', 'ay', 'ac'].forEach(id => $('#' + id, el).addEventListener('input', run)); run();
}

// ---------- 대학별 정리 ----------
function drawUniv(el) {
  const list = U();
  if (!list.length) { el.innerHTML = '<div class="empty">대학 정보가 아직 없습니다.</div>'; return; }
  const regions = [...new Set(list.map(u => u.group || u.region))];
  el.innerHTML = regions.map(g => `<h3 style="margin:10px 0 6px">${esc(g)}</h3><div class="tiles">${list.filter(u => (u.group || u.region) === g).map(u => `<button class="tile ${u.name === selUniv ? 'sel' : ''}" data-u="${esc(u.name)}"><div class="nm">${esc(u.name)}</div><div class="rg">${esc(u.region || '')} · 학과 ${u.depts?.length || 0}</div></button>`).join('')}</div>`).join('') + '<div id="uDetail" style="margin-top:16px"></div>';
  $$('.tile', el).forEach(t => t.onclick = () => { selUniv = t.dataset.u; selDept = null; $$('.tile', el).forEach(x => x.classList.toggle('sel', x === t)); drawUnivDetail(); });
  if (selUniv) drawUnivDetail();
}
let uTab = '대학 특성';
function drawUnivDetail() {
  const u = U().find(x => x.name === selUniv); const el = $('#uDetail', root); if (!u || !el) return;
  setCtx({ item: `${u.name}${selDept ? ' ' + selDept : ''}` });
  const tabs = ['대학 특성', '2024~2026 입결', '학과선택'];
  el.innerHTML = `
    <div class="card">
      <div class="rowflex" style="justify-content:space-between">
        <h2 style="margin:0">${esc(u.name)}</h2>
        <div class="rowflex">
          ${u.admissionGuideUrl ? `<a class="btn" href="${esc(u.admissionGuideUrl)}" target="_blank" rel="noopener">입시요강 바로가기</a>` : `<span class="muted" title="입학처 홈페이지의 모집요강 메뉴에서 확인">입시요강 링크 확인 필요</span>`}
          ${u.homepageUrl ? `<a class="btn" href="${esc(u.homepageUrl)}" target="_blank" rel="noopener">입학처 홈페이지</a>` : '<span class="muted">입학처 주소 확인 필요</span>'}
          ${u.mainUrl ? `<a class="btn" href="${esc(u.mainUrl)}" target="_blank" rel="noopener">대학 홈페이지</a>` : ''}
          <span id="starU"></span>
        </div>
      </div>
      <div class="subtabs small" id="uTabs">${tabs.map(t => `<button data-t="${t}" class="${t === uTab ? 'active' : ''}">${t}</button>`).join('')}</div>
      <div id="uBody"></div>
    </div>`;
  $('#uTabs', el).onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; uTab = b.dataset.t; $$('#uTabs button', el).forEach(x => x.classList.toggle('active', x === b)); drawUnivBody(u); };
  drawUnivBody(u); drawStarBtns();
}
const srcLine = (srcs) => (srcs || []).length ? `<p class="src">출처: ${srcs.map(s => (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || s.url)}</a>` : `${esc(s.title || '')}`) + (s.checked ? ` (${esc(s.checked)})` : '')).join(' · ')}</p>` : '';
const list = (v) => Array.isArray(v) ? (v.length ? `<ul>${v.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<span class="muted">확인 필요</span>') : (v ? esc(v) : '<span class="muted">확인 필요</span>');
function drawUnivBody(u) {
  const el = $('#uBody', root);
  if (uTab === '대학 특성') {
    const info = [['설립 유형', u.type], ['설립', u.founded], ['본교 위치', u.location], ['캠퍼스', (u.campuses || []).join(', ')], ['단과대학', (u.colleges || []).join(', ')]];
    const cr = C().filter(x => x.univ === u.name);
    el.innerHTML = `<div data-item="${esc(u.name)} › 대학 특성"><p style="white-space:pre-wrap">${u.summary ? esc(u.summary) : '<span class="muted">확인 필요</span>'}</p>
      <table class="t" style="margin:6px 0"><tbody>${info.map(([k, v]) => `<tr><th class="l" style="width:110px">${k}</th><td class="l">${v ? esc(v) : '<span class="muted">확인 필요</span>'}</td></tr>`).join('')}</tbody></table>
      ${(u.features || []).length ? list(u.features) : ''}${srcLine(u.sources)}
      ${cr.length ? `<h4 style="margin-top:14px">2028 전형 요약 (폴더의 2028 시행계획)</h4>` + critTable(cr, [['round', '모집'], ['interview', '면접'], ['minReq', '수능최저']]) : ''}</div>`;
    $$('table.t', el).forEach(t => t.querySelector('thead') && makeSortable(t));
  } else if (uTab === '2024~2026 입결') {
    const rows = A().filter(r => r.univ === u.name || (u.aliases || []).includes(r.univ));
    el.innerHTML = rows.length ? `<div data-item="${esc(u.name)} › 입결">${admTable(rows)}</div>` : '<div class="empty">폴더 안 입결 자료에 이 대학 자료가 없습니다.</div>';
    $$('table.t', el).forEach(makeSortable);
  } else {
    const depts = u.depts || [];
    el.innerHTML = `<div class="filters"><input id="dq" placeholder="학과 검색"></div><div class="tiles" id="dTiles"></div><div id="dDetail" style="margin-top:12px"></div>`;
    const tiles = (q) => { $('#dTiles', el).innerHTML = depts.filter(d => !q || d.name.includes(q) || (d.college || '').includes(q)).map(d => `<button class="tile ${d.name === selDept ? 'sel' : ''}" data-d="${esc(d.name)}"><div class="nm">${esc(d.name)}</div><div class="rg">${esc(d.college || '')}</div></button>`).join('') || '<div class="muted">학과 정보 없음 (조사 예정)</div>'; $$('[data-d]', el).forEach(t => t.onclick = () => { selDept = t.dataset.d; tiles($('#dq', el).value.trim()); drawDept(u); }); };
    $('#dq', el).oninput = e => tiles(e.target.value.trim()); tiles('');
    if (selDept) drawDept(u);
  }
}
function drawDept(u) {
  const d = (u.depts || []).find(x => x.name === selDept); const el = $('#dDetail', root); if (!d) return;
  setCtx({ item: `${u.name} ${d.name}` });
  const key = d.name.replace(/(학과|학부|전공|과)$/, '');
  const rows = A().filter(r => (r.univ === u.name || (u.aliases || []).includes(r.univ)) && (r.dept || '').includes(key));
  el.innerHTML = `<div class="card" data-item="${esc(u.name)} ${esc(d.name)}">
    <div class="rowflex" style="justify-content:space-between"><h3 style="margin:0">${esc(d.name)} <span class="sub">${esc(d.college || '')}</span></h3><span class="rowflex">${d.homepage ? `<a class="btn" href="${esc(d.homepage)}" target="_blank" rel="noopener">학과 홈페이지</a>` : ''}<span id="starD"></span></span></div>
    ${d.intro ? `<p style="margin:8px 0 0">${esc(d.intro)}</p>` : ''}
    <div class="grid2" style="margin-top:8px">
      <div><h4>커리큘럼</h4>${list(d.curriculum)}<h4>인재상</h4>${list(d.talent)}</div>
      <div><h4>특성</h4>${list(d.features)}${d.certs?.length ? `<h4>취득 가능 자격</h4>${list(d.certs)}` : ''}<h4>졸업 후 진로</h4>${list(d.careers)}</div>
    </div>
    <h4>입결·경쟁률 (폴더 자료)</h4>${rows.length ? admTable(rows, COLS.filter(([k]) => !['univ', 'region'].includes(k))) : '<p class="muted">폴더 안 입결 자료에 해당 모집단위 없음</p>'}
    ${d.webAdmissions ? `<h4>웹 조사 입결 (폴더 자료와 다를 수 있음)</h4><p>${esc(d.webAdmissions)}</p>` : ''}
    ${srcLine(d.sources)}</div>`;
  $$('table.t', el).forEach(makeSortable); drawStarBtns();
}
function drawStarBtns() {
  const s = students().find(x => x.id === ctx.sid);
  const btn = (univ, dept) => {
    if (!s) return '<span class="muted" title="위쪽 기준 학생을 고르세요">☆ (기준 학생 선택)</span>';
    const on = isStarred(s.id, univ, dept);
    return `<button class="star ${on ? 'on' : ''}" data-su="${esc(univ)}" data-sd="${esc(dept || '')}">${on ? '★' : '☆'} ${esc(s.name)} 관심${dept ? '학과' : '대학'}</button>`;
  };
  const su = $('#starU', root), sd = $('#starD', root);
  if (su && selUniv) su.innerHTML = btn(selUniv, '');
  if (sd && selUniv && selDept) sd.innerHTML = btn(selUniv, selDept);
  $$('[data-su]', root).forEach(b => b.onclick = () => toggleStar(s, b.dataset.su, b.dataset.sd));
}

// ---------- 특정 요소별 분류 ----------
function drawCriteria(el) {
  const tabs = ['수능최저가 센 순', '기회균형 전형 모음', '수능 전 면접형', '수능 후 면접형', '교과 정성평가 반영 대학', '학과별 대학 분류'];
  el.innerHTML = `<div class="subtabs small" id="crTabs">${tabs.map(t => `<button data-c="${t}" class="${t === criteriaSub ? 'active' : ''}">${t}</button>`).join('')}</div><div id="crBody"></div>
    <p class="src">${esc(state.data.criteria?.meta?.note || '')}</p>`;
  $('#crTabs', el).onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; criteriaSub = b.dataset.c; $$('#crTabs button', el).forEach(x => x.classList.toggle('active', x === b)); setCtx({ item: criteriaSub }); drawCriteriaBody(); };
  drawCriteriaBody();
}
function critTable(items, extra = []) {
  if (!items.length) return '<div class="empty">해당 자료가 아직 없습니다.</div>';
  const cols = [['univ', '대학'], ['year', '학년도'], ['category', '유형'], ['track', '전형'], ...extra, ['note', '비고']];
  return `<div class="tablewrap"><table class="t"><thead><tr>${cols.map(([, n], i) => `<th class="sortable ${i > 2 ? 'l' : ''}" data-col="${i}">${n}</th>`).join('')}<th>출처</th></tr></thead><tbody>
    ${items.map(x => `<tr>${cols.map(([k], i) => `<td class="${i > 2 ? 'l' : ''}" ${typeof x[k] === 'number' ? `data-v="${x[k]}"` : ''}>${dash(x[k])}</td>`).join('')}<td class="src">${esc((x.source?.file || '').split('/').pop())}${srcPages(x.source)}</td></tr>`).join('')}</tbody></table></div>`;
}
const srcPages = s => { const p = s?.pages || (s?.page ? [s.page] : []); return p.length ? ' p.' + p.join(', ') : ''; };
function scannedNote() {
  const sc = state.data.criteria?.meta?.scanned || [];
  return sc.length ? `<p class="src">글자를 읽을 수 없는 스캔본이라 빠진 대학(확인 필요): ${sc.map(s => esc(s.univ)).join(', ')}</p>` : '';
}
function drawCriteriaBody() {
  const el = $('#crBody', root); const items = C();
  // 시기가 정해진 면접(interviewTiming)이 들어오면 그대로 쓰고, 없으면 '면접 있음 · 시기 확인 필요'로 모아 보여준다
  const timed = t => items.filter(x => x.interviewTiming === t);
  const ivUnknown = () => items.filter(x => x.interview === '있음' && !x.interviewTiming);
  const ivBlock = t => {
    const a = timed(t);
    return (a.length ? critTable(a, [['interviewDate', '면접 일정'], ['minReq', '수능최저']]) : `<div class="empty">2028 시행계획에는 면접 날짜가 없어 '${t}' 구분을 아직 할 수 없습니다. 모집요강이 나오면 채웁니다.</div>`)
      + `<h4 style="margin:14px 0 6px">면접 실시 전형 — 시기 확인 필요 (${ivUnknown().length}건)</h4>` + critTable(ivUnknown(), [['minReq', '수능최저']]);
  };
  if (criteriaSub === '수능최저가 센 순') {
    const f = items.filter(x => x.hasMin && x.minStrengthLoose != null).sort((a, b) => a.minStrengthLoose - b.minStrengthLoose || a.minStrength - b.minStrength);
    const unk = items.filter(x => x.hasMin && x.minStrengthLoose == null);
    el.innerHTML = `<p class="src">세기 = 영역 1개당 평균 등급 (예: 3개 영역 합 7 → 2.33). 작을수록 센 기준. '일반 학과 기준'은 그 전형 안의 가장 느슨한 기준(대개 일반 학과), '가장 센 기준'은 의약학 등 가장 엄격한 기준입니다. 정렬은 일반 학과 기준.</p>`
      + critTable(f, [['minReq', '수능최저 (원문)'], ['minStrengthLoose', '일반 학과 기준'], ['minStrength', '가장 센 기준']])
      + (unk.length ? `<h4 style="margin:14px 0 6px">최저는 있으나 세기를 계산하지 못한 전형 (원문 확인)</h4>` + critTable(unk, [['minReq', '수능최저']]) : '') + scannedNote();
  } else if (criteriaSub === '기회균형 전형 모음') el.innerHTML = critTable(items.filter(x => x.opportunity), [['round', '모집'], ['interview', '면접'], ['minReq', '수능최저']]) + scannedNote();
  else if (criteriaSub === '수능 전 면접형') el.innerHTML = ivBlock('수능 전') + scannedNote();
  else if (criteriaSub === '수능 후 면접형') el.innerHTML = ivBlock('수능 후') + scannedNote();
  else if (criteriaSub === '교과 정성평가 반영 대학') el.innerHTML = critTable(items.filter(x => x.qualitative), [['round', '모집'], ['qualitativeDesc', '정성평가 방식'], ['minReq', '수능최저']]) + scannedNote();
  else drawByDept(el);
  $$('table.t', el).forEach(makeSortable);
}
function drawByDept(el) {
  const names = [...new Set([...A().map(r => r.dept), ...U().flatMap(u => (u.depts || []).map(d => d.name))].filter(Boolean))];
  el.innerHTML = `<div class="filters"><input id="bd" list="bdl" placeholder="학과 이름 (예: 컴퓨터, 간호, 경영)" style="min-width:280px"><datalist id="bdl">${names.slice(0, 3000).map(n => `<option value="${esc(n)}">`).join('')}</datalist><span class="muted" id="bdc"></span></div><div id="bdRes"></div>`;
  const run = () => {
    const q = $('#bd', el).value.trim(); if (!q) { $('#bdRes', el).innerHTML = '<div class="empty">학과 이름을 입력하세요.</div>'; return; }
    const rows = A().filter(r => (r.dept || '').includes(q));
    const byU = rows.reduce((m, r) => ((m[r.univ] ??= []).push(r), m), {});
    for (const u of U()) if ((u.depts || []).some(d => d.name.includes(q)) && !byU[u.name]) byU[u.name] = [];
    $('#bdc', el).textContent = `${Object.keys(byU).length}개 대학`;
    $('#bdRes', el).innerHTML = `<div class="tiles" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">${Object.entries(byU).sort((a, b) => a[0].localeCompare(b[0], 'ko')).map(([u, rs]) => `<div class="tile" data-item="학과별 › ${esc(u)} ${esc(q)}"><div class="nm">${esc(u)}</div>${rs.length ? `<table class="t" style="font-size:12px"><thead><tr><th class="l">모집단위·전형</th><th>연도</th><th>50%</th><th>70%</th><th>경쟁률</th><th class="l">최저</th></tr></thead><tbody>${rs.map(r => `<tr><td class="l">${esc(r.dept)} · ${esc(r.track || r.category || '')}</td><td>${dash(r.year)}</td><td>${dash(r.cut50)}</td><td>${dash(r.cut70)}</td><td>${dash(r.compRate)}</td><td class="l">${dash(r.minReq)}</td></tr>`).join('')}</tbody></table>` : '<div class="rg">학과 있음 · 폴더 입결 자료 없음</div>'}</div>`).join('')}</div>`;
  };
  $('#bd', el).addEventListener('input', run); run();
}
