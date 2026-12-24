// 구글 로그인(Google Identity Services) + Drive/Sheets API 호출
// 로그인한 교사 계정의 권한으로만 읽고 쓴다. 공유받지 않은 계정은 403/404로 실패한다.
const CFG = window.APP_CONFIG || {};
const SCOPES = [
  'openid', 'email', 'profile',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
].join(' ');

let tokenClient = null;
let accessToken = null;
let tokenExpiry = 0;
let pendingResolve = null;

export const isDemo = () => !CFG.CLIENT_ID || !CFG.DATA_FOLDER_ID || !CFG.MEMO_SHEET_ID;

function waitForGis() {
  return new Promise((res, rej) => {
    let n = 0;
    const t = setInterval(() => {
      if (window.google?.accounts?.oauth2) { clearInterval(t); res(); }
      else if (++n > 100) { clearInterval(t); rej(new Error('구글 로그인 스크립트를 불러오지 못했습니다. 인터넷 연결이나 학교 방화벽을 확인하세요.')); }
    }, 100);
  });
}

export async function initAuth() {
  await waitForGis();
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CFG.CLIENT_ID,
    scope: SCOPES,
    hd: CFG.SCHOOL_DOMAIN || undefined,
    callback: (resp) => {
      const r = pendingResolve; pendingResolve = null;
      if (resp.error) { r?.reject(new Error(resp.error_description || resp.error)); return; }
      accessToken = resp.access_token;
      tokenExpiry = Date.now() + (resp.expires_in - 60) * 1000;
      sessionStorage.setItem('gtok', JSON.stringify({ accessToken, tokenExpiry }));
      r?.resolve(accessToken);
    },
    error_callback: (err) => { const r = pendingResolve; pendingResolve = null; r?.reject(new Error(err?.message || '로그인 창이 닫혔습니다.')); },
  });
  try {
    const saved = JSON.parse(sessionStorage.getItem('gtok') || 'null');
    if (saved && saved.tokenExpiry > Date.now()) { accessToken = saved.accessToken; tokenExpiry = saved.tokenExpiry; }
  } catch { /* 저장된 토큰 없음 */ }
  return !!accessToken;
}

export function login(prompt = 'select_account') {
  return new Promise((resolve, reject) => {
    pendingResolve = { resolve, reject };
    tokenClient.requestAccessToken({ prompt });
  });
}

export function logout() {
  if (accessToken && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(accessToken, () => {});
  accessToken = null; tokenExpiry = 0; sessionStorage.removeItem('gtok');
}

async function token() {
  if (accessToken && Date.now() < tokenExpiry) return accessToken;
  return login('');   // 조용히 갱신 시도
}

async function gfetch(url, opts = {}) {
  const t = await token();
  const res = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${t}` } });
  if (res.status === 401) { accessToken = null; sessionStorage.removeItem('gtok'); throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.'); }
  if (!res.ok) {
    let msg = `${res.status}`;
    try { const j = await res.json(); msg += ' ' + (j.error?.message || ''); } catch { /* 본문 없음 */ }
    const e = new Error(msg); e.status = res.status; throw e;
  }
  return res;
}

export async function userInfo() {
  const r = await gfetch('https://www.googleapis.com/oauth2/v3/userinfo');
  return r.json();   // {email, name, hd, ...}
}

// ---------- Drive ----------
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
export async function listFolder(folderId) {
  const out = []; let pageToken = '';
  do {
    const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
    const r = await gfetch(`${DRIVE}?q=${q}&fields=nextPageToken,files(id,name,mimeType,modifiedTime)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${pageToken ? '&pageToken=' + pageToken : ''}`);
    const j = await r.json(); out.push(...j.files); pageToken = j.nextPageToken || '';
  } while (pageToken);
  return out;
}
// 이 계정이 볼 수 있는 파일 중 이름이 같은 것 (학생 화면: 자기 폴더의 파일만 보임)
export async function findByName(name) {
  const q = encodeURIComponent(`name='${name.replace(/'/g, "\\'")}' and trashed=false`);
  const r = await gfetch(`${DRIVE}?q=${q}&fields=files(id,name,parents,modifiedTime)&pageSize=50&supportsAllDrives=true&includeItemsFromAllDrives=true`);
  return (await r.json()).files || [];
}
export async function readJsonFile(fileId) {
  const r = await gfetch(`${DRIVE}/${fileId}?alt=media&supportsAllDrives=true`);
  return r.json();
}
export async function readBinaryFile(fileId) {
  const r = await gfetch(`${DRIVE}/${fileId}?alt=media&supportsAllDrives=true`);
  return r.arrayBuffer();
}

// ---------- Sheets ----------
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
// 시트에 해당 이름의 탭이 없으면 만든다 (처음 한 번)
export async function ensureSheetTab(title) {
  const r = await gfetch(`${SHEETS}/${CFG.MEMO_SHEET_ID}?fields=sheets.properties.title`);
  const tabs = ((await r.json()).sheets || []).map(s => s.properties.title);
  if (tabs.includes(title)) return;
  await gfetch(`${SHEETS}/${CFG.MEMO_SHEET_ID}:batchUpdate`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [{ addSheet: { properties: { title } } }] }),
  });
}
export async function sheetRead(range) {
  const r = await gfetch(`${SHEETS}/${CFG.MEMO_SHEET_ID}/values/${encodeURIComponent(range)}`);
  return (await r.json()).values || [];
}
export async function sheetAppend(range, rows) {
  const r = await gfetch(`${SHEETS}/${CFG.MEMO_SHEET_ID}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ values: rows }),
  });
  return r.json();
}
