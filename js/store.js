// 데이터 불러오기 + 메모/관심학과 기록(추가 전용 로그)
import * as G from './google.js';

const CFG = window.APP_CONFIG || {};
export const LOG_RANGE = '메모기록!A:M';
export const LOG_HEADER = ['기록ID', '종류', '대상ID', '학번', '학생이름', '탭', '항목', '내용', '대학', '학과', '작성자이메일', '작성자이름', '작성일시'];
const PENDING_KEY = 'pendingRows_v1';
const DEMO_LOG_KEY = 'demoLog_v1';

export const state = {
  demo: G.isDemo(),
  me: null,                 // {email, name}
  data: {},                 // students, grades, mock, conversion_table, admissions, universities, criteria
  files: {},                // 드라이브 파일 이름 → id
  recordFolder: null,       // 학생부 하위 폴더 id
  log: [],                  // 시트 기록(파싱된 객체)
  studentMode: false,       // 학생 계정으로 로그인: 자기 정보만
  studentStars: [],         // 학생 화면의 ☆관심학과(학생 파일에 복사된 것)
  listeners: new Set(),
};
export const onChange = (fn) => state.listeners.add(fn);
const emit = (what) => state.listeners.forEach(fn => fn(what));

// ---------- 데이터 ----------
const DATA_FILES = ['students', 'grades', 'mock', 'conversion_table', 'admissions', 'universities', 'criteria'];
export async function loadData() {
  if (state.demo) {
    for (const n of DATA_FILES) {
      try { state.data[n] = await (await fetch(`demo/${n}.json`)).json(); } catch { state.data[n] = null; }
    }
    return;
  }
  const files = await G.listFolder(CFG.DATA_FOLDER_ID);
  for (const f of files) state.files[f.name] = f.id;
  const rec = files.find(f => f.name === '학생부' && f.mimeType === 'application/vnd.google-apps.folder');
  state.recordFolder = rec?.id || null;
  await Promise.all(DATA_FILES.map(async n => {
    const id = state.files[`${n}.json`];
    state.data[n] = id ? await G.readJsonFile(id) : null;
  }));
}

// ---------- 학생 화면 ----------
// 학생 폴더(드라이브 '학생용/<학번>', 그 학생 계정에만 공유)의 '학생자료.json' 하나에 그 학생 정보만 들어 있다.
export const STUDENT_FILE = '학생자료.json';
export const STUDENT_PDF = '학생부.pdf';
function applyStudentFile(j, sid) {
  state.studentMode = true;
  state.data.students = { meta: j.meta, students: [j.student] };
  state.data.grades = j.grades ? { meta: j.grades.meta, students: { [sid]: j.grades.data } } : null;
  state.data.mock = j.mock ? { meta: j.mock.meta, exams: j.mock.exams, students: { [sid]: j.mock.data } } : null;
  state.data.conversion_table = j.conversion_table || null;
  state.studentStars = j.stars || [];
  recordCache[sid] = j.record || null;
}
export async function loadStudentData(sid) {
  if (state.demo) {
    // 데모: 가짜 데이터에서 학생 파일과 같은 모양을 만들어 시험 (주소 끝에 ?student=학번)
    const get = async n => { try { return await (await fetch(`demo/${n}.json`)).json(); } catch { return null; } };
    const [ss, gr, mk, ct] = await Promise.all(['students', 'grades', 'mock', 'conversion_table'].map(get));
    const student = ss?.students?.find(s => s.id === sid);
    if (!student) throw Object.assign(new Error('no student'), { status: 404 });
    let record = null;
    try { const r = await fetch(`demo/records/${sid}.json`); record = r.ok ? await r.json() : null; } catch { /* 없음 */ }
    if (record?.pdf) record.classPdf = { url: `demo/${record.pdf.file}`, from: record.pdf.from, to: record.pdf.to };
    applyStudentFile({ meta: ss.meta, student, grades: gr?.students?.[sid] ? { meta: gr.meta, data: gr.students[sid] } : null,
      mock: mk ? { meta: mk.meta, exams: mk.exams, data: mk.students?.[sid] || {} } : null, conversion_table: ct, record, stars: [] }, sid);
    return;
  }
  const files = await G.findByName(STUDENT_FILE);
  for (const f of files) {
    const j = await G.readJsonFile(f.id);
    if (j?.student?.id !== sid) continue;
    if (j.record?.pdf && f.parents?.[0]) {
      const pdf = (await G.listFolder(f.parents[0])).find(x => x.name === STUDENT_PDF);
      if (pdf) j.record.classPdf = { id: pdf.id, from: j.record.pdf.from, to: j.record.pdf.to };
    }
    applyStudentFile(j, sid);
    return;
  }
  throw Object.assign(new Error('no student file'), { status: 404 });
}

// 학생별 생기부 정리 데이터 records/<학번>.json 과 원본 PDF
const recordCache = {};
export async function loadRecord(id) {
  if (id in recordCache) return recordCache[id];
  let rec = null;
  try {
    if (state.demo) {
      const r = await fetch(`demo/records/${id}.json`); rec = r.ok ? await r.json() : null;
      if (rec?.pdf) rec.classPdf = { url: `demo/${rec.pdf.file}`, from: rec.pdf.from, to: rec.pdf.to };
    } else if (state.recordFolder) {
      if (!state.recordFiles) state.recordFiles = await G.listFolder(state.recordFolder);
      const j = state.recordFiles.find(f => f.name === `${id}.json`);
      const pdf = state.recordFiles.find(f => f.name.startsWith(id) && f.name.toLowerCase().endsWith('.pdf'));
      rec = j ? await G.readJsonFile(j.id) : null;
      // 반별 PDF(예: '2-1 생기부 전체.pdf')가 있으면 그 파일의 이 학생 쪽만 보여줌. 없으면 예전 개인별 PDF
      const cls = rec?.pdf && state.recordFiles.find(f => f.name === rec.pdf.file);
      if (cls) rec.classPdf = { id: cls.id, from: rec.pdf.from, to: rec.pdf.to };
      if (rec && pdf) rec.pdfFileId = pdf.id;
      if (!rec && pdf) rec = { pdfFileId: pdf.id };
    }
  } catch (e) { console.warn('생기부 불러오기 실패', e); }
  return (recordCache[id] = rec);
}

// ---------- 기록(메모·관심학과) ----------
function rowToObj(r) {
  const o = {}; LOG_HEADER.forEach((h, i) => { o[h] = r[i] ?? ''; }); return o;
}
const objToRow = (o) => LOG_HEADER.map(h => o[h] ?? '');
const pending = () => { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]'); } catch { return []; } };
const setPending = (rows) => { try { localStorage.setItem(PENDING_KEY, JSON.stringify(rows)); } catch { /* 저장 불가 */ } };

export async function loadLog() {
  let rows = [];
  if (state.demo) {
    try { rows = JSON.parse(localStorage.getItem(DEMO_LOG_KEY) || '[]'); } catch { rows = []; }
  } else {
    if (!state.tabChecked) { await G.ensureSheetTab(LOG_RANGE.split('!')[0]); state.tabChecked = true; }
    rows = await G.sheetRead(LOG_RANGE);
    if (!rows.length) { await G.sheetAppend(LOG_RANGE, [LOG_HEADER]); rows = [LOG_HEADER]; }
    if (rows[0]?.[0] === LOG_HEADER[0]) rows = rows.slice(1);
  }
  const saved = rows.map(rowToObj);
  const ids = new Set(saved.map(o => o['기록ID']));
  const pend = pending().map(rowToObj).filter(o => !ids.has(o['기록ID'])).map(o => ({ ...o, _pending: true }));
  state.log = [...saved, ...pend];
  emit('log');
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const nowStr = () => {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

async function appendRecord(fields) {
  const o = { '기록ID': newId(), '작성자이메일': state.me?.email || '', '작성자이름': state.me?.name || '', '작성일시': nowStr(), ...fields };
  const row = objToRow(o);
  state.log.push({ ...o, _pending: true }); emit('log');
  setPending([...pending(), row]);
  await flushPending();
  return o;
}

let flushing = false;
export async function flushPending() {
  if (flushing) return; flushing = true;
  try {
    const rows = pending();
    if (!rows.length) { emit('saved'); return; }
    if (state.demo) {
      const all = JSON.parse(localStorage.getItem(DEMO_LOG_KEY) || '[]');
      localStorage.setItem(DEMO_LOG_KEY, JSON.stringify([...all, ...rows]));
    } else {
      await G.sheetAppend(LOG_RANGE, rows);
    }
    const done = new Set(rows.map(r => r[0]));
    setPending(pending().filter(r => !done.has(r[0])));
    state.log.forEach(o => { if (done.has(o['기록ID'])) delete o._pending; });
    emit('log'); emit('saved');
  } catch (e) {
    emit({ type: 'saveFailed', count: pending().length, error: e });
  } finally { flushing = false; }
}
export const pendingCount = () => pending().length;
setInterval(() => { if (pending().length) flushPending(); }, 20000);
window.addEventListener('online', () => flushPending());

// 메모
export const addMemo = (m) => appendRecord({ '종류': 'memo', ...pick(m) });
export const editMemo = (targetId, text) => appendRecord({ '종류': 'edit', '대상ID': targetId, '내용': text });
export const deleteMemo = (targetId) => appendRecord({ '종류': 'delete', '대상ID': targetId });
const pick = (m) => ({ '학번': m.sid, '학생이름': m.sname, '탭': m.tab, '항목': m.item, '내용': m.text });

// 현재 유효한 메모 목록 (수정·삭제 기록을 반영)
export function memos(sid) {
  const base = state.log.filter(o => o['종류'] === 'memo' && (!sid || o['학번'] === sid));
  const edits = state.log.filter(o => o['종류'] === 'edit' || o['종류'] === 'delete');
  return base.map(m => {
    const ch = edits.filter(e => e['대상ID'] === m['기록ID']);
    const del = ch.find(e => e['종류'] === 'delete');
    const lastEdit = ch.filter(e => e['종류'] === 'edit').at(-1);
    return { ...m, text: lastEdit ? lastEdit['내용'] : m['내용'], edited: lastEdit || null, deleted: del || null };
  }).filter(m => !m.deleted).sort((a, b) => b['작성일시'].localeCompare(a['작성일시']));
}

// 관심학과 ☆ (star/unstar 기록 중 마지막 것이 유효)
export const starKey = (sid, univ, dept) => `${sid}|${univ}|${dept || ''}`;
export function stars(sid) {
  const map = new Map();
  for (const o of state.log) {
    if (o['종류'] !== 'star' && o['종류'] !== 'unstar') continue;
    if (sid && o['학번'] !== sid) continue;
    map.set(starKey(o['학번'], o['대학'], o['학과']), o);
  }
  return [...map.values()].filter(o => o['종류'] === 'star');
}
export const isStarred = (sid, univ, dept) => stars(sid).some(o => o['대학'] === univ && (o['학과'] || '') === (dept || ''));
export const toggleStar = (s, univ, dept) => appendRecord({
  '종류': isStarred(s.id, univ, dept) ? 'unstar' : 'star', '학번': s.id, '학생이름': s.name, '탭': '바로가기', '항목': '관심학과', '대학': univ, '학과': dept || '',
});
