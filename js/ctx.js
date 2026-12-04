// 지금 보고 있는 학생·탭·항목 (메모창이 이 값을 함께 저장)
const listeners = new Set();
export const ctx = { sid: null, tab: '학생검색', item: '' };
export function setCtx(patch) { Object.assign(ctx, patch); listeners.forEach(fn => fn(ctx)); }
export const onCtx = (fn) => listeners.add(fn);
