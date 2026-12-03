// 콕콕 화판 — 순수 편집 로직
// DOM·canvas·localStorage를 쓰지 않는다. 모든 함수는 입력 배열을 바꾸지 않는다.

export const SIZE = 16;
export const CELLS = SIZE * SIZE;
export const HISTORY_LIMIT = 100;

// 빈 화판(모든 칸 투명)
export function createBlank() {
  return new Array(CELLS).fill(null);
}

export function inBounds(x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < SIZE && y < SIZE;
}

// 한 칸 칠하기. 범위 밖이거나 같은 값이면 원본을 그대로 반환한다.
export function setPixel(pixels, x, y, color) {
  if (!inBounds(x, y)) return pixels;
  const i = y * SIZE + x;
  if (pixels[i] === color) return pixels;
  const next = pixels.slice();
  next[i] = color;
  return next;
}

// 브레젠험 선분. 양 끝을 포함한 칸 좌표 목록을 반환한다.
export function lineCells(x0, y0, x1, y1) {
  const cells = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    cells.push([x, y]);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return cells;
}

// 선분 위의 칸을 칠한다(범위 밖 칸은 건너뜀). 변화가 없으면 원본 반환.
export function paintLine(pixels, x0, y0, x1, y1, color) {
  let next = null;
  for (const [x, y] of lineCells(x0, y0, x1, y1)) {
    if (!inBounds(x, y)) continue;
    const i = y * SIZE + x;
    const cur = next ? next[i] : pixels[i];
    if (cur === color) continue;
    if (!next) next = pixels.slice();
    next[i] = color;
  }
  return next || pixels;
}

// 4방향 연결 영역 채우기. 시작 칸과 같은 값만 바꾼다. 대각선은 연결로 보지 않는다.
export function floodFill(pixels, x, y, color) {
  if (!inBounds(x, y)) return pixels;
  const target = pixels[y * SIZE + x];
  if (target === color) return pixels;
  const next = pixels.slice();
  const stack = [[x, y]];
  while (stack.length) {
    const [cx, cy] = stack.pop();
    if (!inBounds(cx, cy)) continue;
    const i = cy * SIZE + cx;
    if (next[i] !== target) continue;
    next[i] = color;
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return next;
}

// 칸의 색을 읽는다(범위 밖이면 null)
export function pickColor(pixels, x, y) {
  if (!inBounds(x, y)) return null;
  return pixels[y * SIZE + x];
}

// 두 화판이 같은지 비교
export function isSame(a, b) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

// ── 실행 취소 기록 ── hist = { past: [], future: [] }

export function createHistory() {
  return { past: [], future: [] };
}

// 동작 전 스냅샷을 past에 넣는다. future는 비운다. 최대 100단계.
export function pushHistory(hist, before) {
  const past = hist.past.concat([before]);
  if (past.length > HISTORY_LIMIT) past.splice(0, past.length - HISTORY_LIMIT);
  return { past, future: [] };
}

// 실행 취소: { hist, pixels } 반환. 기록이 없으면 null.
export function undo(hist, current) {
  if (!hist.past.length) return null;
  const past = hist.past.slice(0, -1);
  const pixels = hist.past[hist.past.length - 1];
  const future = hist.future.concat([current]);
  return { hist: { past, future }, pixels };
}

// 다시 실행: { hist, pixels } 반환. 기록이 없으면 null.
export function redo(hist, current) {
  if (!hist.future.length) return null;
  const future = hist.future.slice(0, -1);
  const pixels = hist.future[hist.future.length - 1];
  let past = hist.past.concat([current]);
  if (past.length > HISTORY_LIMIT) past = past.slice(past.length - HISTORY_LIMIT);
  return { hist: { past, future }, pixels };
}
