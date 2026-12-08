// 반별 학생부 PDF에서 한 학생의 쪽(from~to)만 그려 보여준다 (pdf.js)
// 파일은 로그인한 교사 권한으로 드라이브에서 받아 브라우저 메모리에만 둔다
import * as G from './google.js';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38';
let lib = null;
const docs = new Map(); // 파일 → 열린 문서(최근 2개만 유지)

async function pdfjs() {
  if (!lib) {
    lib = await import(`${PDFJS}/build/pdf.min.mjs`);
    lib.GlobalWorkerOptions.workerSrc = `${PDFJS}/build/pdf.worker.min.mjs`;
  }
  return lib;
}

function getDoc(src) {
  const key = src.id || src.url;
  if (docs.has(key)) { const d = docs.get(key); docs.delete(key); docs.set(key, d); return d; }
  const p = (async () => {
    const data = src.id ? await G.readBinaryFile(src.id) : await (await fetch(src.url)).arrayBuffer();
    const L = await pdfjs();
    return L.getDocument({ data, cMapUrl: `${PDFJS}/cmaps/`, cMapPacked: true, standardFontDataUrl: `${PDFJS}/standard_fonts/` }).promise;
  })();
  p.catch(() => docs.delete(key));
  docs.set(key, p);
  while (docs.size > 2) { const [k, old] = docs.entries().next().value; docs.delete(k); old.then(d => d.destroy()).catch(() => {}); }
  return p;
}

// el 이 화면에서 사라지면(다른 학생·탭으로 이동) 그리기를 멈춘다
export async function renderPages(src, el) {
  try {
    const doc = await getDoc(src);
    if (!el.isConnected) return;
    el.innerHTML = '';
    const width = Math.min(el.clientWidth || 900, 900);
    for (let p = src.from; p <= src.to; p++) {
      if (!el.isConnected) return;
      const page = await doc.getPage(p);
      const scale = (width / page.getViewport({ scale: 1 }).width) * (window.devicePixelRatio || 1);
      const vp = page.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height); c.className = 'pdfpage';
      el.appendChild(c);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    }
  } catch (e) {
    if (el.isConnected) el.innerHTML = `<div class="notice">원본을 열지 못했습니다. (${String(e.message || e).replace(/[<>&]/g, '')}) 인터넷 연결을 확인하고 다시 눌러 주세요. 학교 방화벽이 cdn.jsdelivr.net을 막으면 열리지 않습니다.</div>`;
  }
}
