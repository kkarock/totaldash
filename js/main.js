import * as G from './google.js';
import { state, loadData, loadStudentData, loadLog, onChange, addMemo, editMemo, deleteMemo, memos, flushPending, pendingCount } from './store.js';
import { ctx, setCtx, onCtx } from './ctx.js';
import { $, $$, esc, closeModal } from './ui.js';
import { mountStudent, render as renderStudent } from './student.js';
import { mountShortcut, render as renderShortcut, syncStudent } from './shortcut.js';

let mounted = false;
let editingId = null;

// ---------- 시작 ----------
async function boot() {
  wireStatic();
  if (state.demo) {
    $('#modeBadge').classList.remove('hidden');
    state.me = { email: 'demo@example.com', name: '데모 교사' };
    await afterLogin();
    return;
  }
  try {
    const has = await G.initAuth();
    if (has) await afterLogin(); else showLogin();
  } catch (e) { showLogin(e.message); }
}

function showLogin(msg = '') {
  $('#loginView').classList.remove('hidden');
  $('#studentView').classList.add('hidden'); $('#shortcutView').classList.add('hidden');
  $('#btnLogin').classList.remove('hidden'); $('#btnLogout').classList.add('hidden');
  $('#teacherName').textContent = ''; $('#loginMsg').textContent = msg;
}

async function doLogin() {
  try { await G.login('select_account'); await afterLogin(); }
  catch (e) { showLogin(e.message); }
}

// 학생 계정이면 학번, 아니면 null (데모: 주소 끝에 ?student=2101)
function studentIdOf(email) {
  if (state.demo) return new URLSearchParams(location.search).get('student');
  const re = window.APP_CONFIG?.STUDENT_EMAIL;
  const m = re && new RegExp(re, 'i').exec(email || '');
  return m ? m[1] : null;
}

async function afterLogin() {
  try {
    if (!state.demo) {
      const u = await G.userInfo();
      state.me = { email: u.email, name: u.name || u.email };
    }
    const sid = studentIdOf(state.me.email);
    if (sid) return await afterStudentLogin(sid);
    $('#teacherName').textContent = `${state.me.name} 선생님`;
    $('#btnLogin').classList.add('hidden'); if (!state.demo) $('#btnLogout').classList.remove('hidden');
    $('#loginView').classList.add('hidden');
    $('#main').insertAdjacentHTML('afterbegin', '<div id="loading" class="empty">자료를 불러오는 중…</div>');
    await loadData();
    if (!state.data.students) throw Object.assign(new Error('학생 자료를 찾을 수 없습니다.'), { status: 404 });
    await loadLog();
    $('#loading')?.remove();
    if (!mounted) { mountStudent($('#studentView')); mountShortcut($('#shortcutView')); mounted = true; }
    switchMain('student'); fillMemoStudents(); drawMemoPanel(); updateBanner();
  } catch (e) {
    $('#loading')?.remove();
    const denied = e.status === 403 || e.status === 404;
    showLogin(denied ? '이 계정은 대시보드 자료를 공유받지 않았습니다. 관리 선생님께 공유를 요청하세요.' : `자료를 불러오지 못했습니다: ${e.message}`);
  }
}

// 학생 화면: 자기 정보만. 검색·바로가기·메모·새로고침 없음
async function afterStudentLogin(sid) {
  try {
    document.body.classList.add('student-mode');
    $('#teacherName').textContent = `${state.demo ? '데모 학생' : state.me.name} (${sid})`;
    $('#btnLogin').classList.add('hidden'); if (!state.demo) $('#btnLogout').classList.remove('hidden');
    $('#loginView').classList.add('hidden');
    $('#main').insertAdjacentHTML('afterbegin', '<div id="loading" class="empty">자료를 불러오는 중…</div>');
    await loadStudentData(sid);
    $('#loading')?.remove();
    setCtx({ sid, tab: '학생검색', item: '' });
    if (!mounted) { mountStudent($('#studentView')); mounted = true; }
    $('#studentView').classList.remove('hidden'); $('#shortcutView').classList.add('hidden');
    renderStudent();
  } catch (e) {
    $('#loading')?.remove();
    const denied = e.status === 403 || e.status === 404;
    showLogin(denied ? '이 계정에 공유된 학생 자료가 아직 없습니다. 담임 선생님께 문의하세요.' : `자료를 불러오지 못했습니다: ${e.message}`);
  }
}

// ---------- 화면 전환 ----------
function switchMain(which) {
  $$('#maintabs button').forEach(b => b.classList.toggle('active', b.dataset.main === which));
  $('#studentView').classList.toggle('hidden', which !== 'student');
  $('#shortcutView').classList.toggle('hidden', which !== 'shortcut');
  setCtx({ tab: which === 'student' ? '학생검색' : '바로가기', item: '' });
  if (which === 'shortcut') syncStudent(); else renderStudent();
}

function wireStatic() {
  $('#maintabs').onclick = e => { const b = e.target.closest('[data-main]'); if (b && mounted) switchMain(b.dataset.main); };
  $('#btnLogin').onclick = doLogin; $('#btnLogin2').onclick = doLogin;
  $('#btnLogout').onclick = () => { G.logout(); location.reload(); };
  $('#btnRefresh').onclick = async () => {
    if (!mounted) return;
    $('#btnRefresh').disabled = true;
    try { await flushPending(); await loadLog(); renderCurrent(); }
    catch (e) { alertBanner(`새로고침 실패: ${e.message}`); }
    finally { $('#btnRefresh').disabled = false; }
  };
  $('#modalClose').onclick = closeModal;
  $('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };
  // 메모창
  $('#memoToggle').onclick = () => openMemo(true);
  $('#memoClose').onclick = () => openMemo(false);
  $('#memoSave').onclick = saveMemo;
  $('#memoStudent').onchange = e => { setCtx({ sid: e.target.value || null }); };
  $('#memoItem').oninput = e => { ctx.item = e.target.value; };
  // 항목 고르기: data-item 이 있는 영역을 누르면 메모 '항목'으로 들어감
  document.addEventListener('click', e => {
    const it = e.target.closest('[data-item]'); if (!it || e.target.closest('#memoPanel')) return;
    $$('.item-picked').forEach(x => x.classList.remove('item-picked'));
    it.classList.add('item-picked'); setCtx({ item: it.dataset.item });
  }, true);
  onCtx(() => drawMemoPanel());
  onChange(w => {
    if (w === 'log') drawMemoPanel();
    if (w === 'saved' || w?.type === 'saveFailed') updateBanner(w);
  });
}

function renderCurrent() {
  if (!$('#studentView').classList.contains('hidden')) renderStudent(); else renderShortcut();
  drawMemoPanel();
}

// ---------- 메모창 ----------
function openMemo(open) {
  const p = $('#memoPanel'); p.classList.toggle('open', open); p.classList.toggle('collapsed', !open);
  if (open) $('#memoText').focus();
}
function fillMemoStudents() {
  const ss = state.data.students?.students || [];
  $('#memoStudent').innerHTML = '<option value="">학생 선택</option>' + ss.map(s => `<option value="${s.id}">${s.id} ${esc(s.name)}</option>`).join('');
}
function drawMemoPanel() {
  if (!mounted) return;
  $('#memoStudent').value = ctx.sid || '';
  $('#memoTab').value = ctx.tab || '';
  if (document.activeElement !== $('#memoItem')) $('#memoItem').value = ctx.item || '';
  const list = ctx.sid ? memos(ctx.sid) : [];
  $('#memoList').innerHTML = !ctx.sid ? '<p class="muted">학생을 고르면 메모가 보입니다.</p>' : (list.slice(0, 30).map(m => `
    <div class="memo-item ${m._pending ? 'pending' : ''}">
      <div class="meta"><span>${esc(m['탭'])}${m['항목'] ? ' › ' + esc(m['항목']) : ''}</span><span>${esc(m['작성자이름'])} · ${esc(m['작성일시'].slice(5, 16))}${m.edited ? ' · 수정됨' : ''}${m._pending ? ' · <b style="color:var(--warn)">저장 대기</b>' : ''}</span></div>
      <div class="txt">${esc(m.text)}</div>
      ${m['작성자이메일'] === state.me?.email ? `<div class="rowflex"><button class="btn small" data-edit="${esc(m['기록ID'])}">수정</button><button class="btn small" data-del="${esc(m['기록ID'])}">삭제</button></div>` : ''}
    </div>`).join('') || '<p class="muted">아직 메모가 없습니다.</p>') + (list.length > 30 ? `<p class="muted">… 외 ${list.length - 30}건 (학생검색 › 메모정리에서 전체 보기)</p>` : '');
  $$('[data-edit]', $('#memoList')).forEach(b => b.onclick = () => {
    const m = list.find(x => x['기록ID'] === b.dataset.edit); editingId = m['기록ID'];
    $('#memoText').value = m.text; $('#memoEditing').textContent = '메모 수정 중 (저장하면 수정 기록이 새 줄로 남습니다)'; openMemo(true);
  });
  $$('[data-del]', $('#memoList')).forEach(b => b.onclick = () => {
    if (confirm('이 메모를 삭제할까요? (원래 기록은 남고 "삭제됨" 기록이 추가됩니다)')) deleteMemo(b.dataset.del);
  });
}
async function saveMemo() {
  const text = $('#memoText').value.trim();
  if (!text) return;
  if (editingId) { await editMemo(editingId, text); editingId = null; $('#memoEditing').textContent = ''; }
  else {
    if (!ctx.sid) { alert('메모할 학생을 먼저 고르세요.'); return; }
    const s = state.data.students.students.find(x => x.id === ctx.sid);
    await addMemo({ sid: s.id, sname: s.name, tab: ctx.tab, item: $('#memoItem').value.trim(), text });
  }
  $('#memoText').value = '';
}

// ---------- 저장 실패 알림 ----------
function alertBanner(msg, ok = false) {
  const b = $('#saveBanner'); b.innerHTML = msg; b.classList.toggle('ok', ok); b.classList.remove('hidden');
}
function updateBanner(ev) {
  const n = pendingCount();
  if (ev?.type === 'saveFailed' || n) {
    alertBanner(`⚠ 구글 시트 저장 실패: ${n}건을 이 브라우저에 임시 보관 중입니다. 20초마다 자동으로 다시 시도합니다.${ev?.error ? ' (' + esc(ev.error.message) + ')' : ''} <button class="btn small" id="retryNow">지금 다시 시도</button>`);
    const r = $('#retryNow'); if (r) r.onclick = () => flushPending();
  } else if (!$('#saveBanner').classList.contains('hidden') && !$('#saveBanner').classList.contains('ok')) {
    alertBanner('✓ 임시 보관했던 내용을 모두 저장했습니다.', true);
    setTimeout(() => $('#saveBanner').classList.add('hidden'), 4000);
  }
}

// ---------- 네모(카드)마다 다른 색 ----------
// 화면에 보이는 순서대로 색을 돌려 붙여, 이웃한 네모끼리 색이 겹치지 않게 함
const PALETTE = [
  ['#2f6fde', '#f4f8ff', '#1c4fa8'], ['#e0682b', '#fff7f2', '#a6461a'], ['#1f9d74', '#f1faf6', '#136b4f'],
  ['#8a4fd8', '#f8f4ff', '#5f2fa8'], ['#c23b6b', '#fff4f8', '#8f2148'], ['#1592a8', '#f0fafc', '#0d6575'], ['#b08900', '#fffaeb', '#7a5f00'],
];
let colorQueued = false;
function colorCards() {
  colorQueued = false;
  for (const scope of document.querySelectorAll('#studentView, #shortcutView, #modalBody')) {
    scope.querySelectorAll('.card').forEach((c, i) => {
      const [cc, cs, ci] = PALETTE[i % PALETTE.length];
      if (c.style.getPropertyValue('--cc') !== cc) { c.style.setProperty('--cc', cc); c.style.setProperty('--cs', cs); c.style.setProperty('--ci', ci); }
    });
  }
}
new MutationObserver(() => { if (!colorQueued) { colorQueued = true; requestAnimationFrame(colorCards); } })
  .observe(document.body, { childList: true, subtree: true });

boot();
