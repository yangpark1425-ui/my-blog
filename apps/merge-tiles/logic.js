// 윤슬 조약돌 — 순수 게임 로직
// DOM, localStorage, Math.random을 직접 쓰지 않는다. 난수는 rng 함수로 주입받는다.
// 모든 함수는 입력 배열을 바꾸지 않고 새 배열을 돌려준다.

export const SIZE = 4;
export const MILESTONES = [64, 256, 1024];
export const GOAL = 1024;

/** 빈 4×4 보드 */
export function emptyBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

/** 보드 복사 */
export function cloneBoard(board) {
  return board.map((row) => row.slice());
}

/**
 * 한 줄을 왼쪽(인덱스 0 쪽)으로 민다.
 * 반환: { line, gained, moves: [{from, to}], merges: [{to, value}] } (인덱스 기준)
 * moves에는 움직이지 않은 돌(from === to)도 포함된다.
 */
export function slideRowLeft(row) {
  const tiles = [];
  row.forEach((v, idx) => {
    if (v !== 0) tiles.push({ v, idx });
  });
  const line = [];
  const moves = [];
  const merges = [];
  let gained = 0;
  let i = 0;
  while (i < tiles.length) {
    const to = line.length;
    if (i + 1 < tiles.length && tiles[i].v === tiles[i + 1].v) {
      // 한 번의 이동에서 한 번만 합친다
      const value = tiles[i].v * 2;
      line.push(value);
      gained += value;
      moves.push({ from: tiles[i].idx, to }, { from: tiles[i + 1].idx, to });
      merges.push({ to, value });
      i += 2;
    } else {
      line.push(tiles[i].v);
      moves.push({ from: tiles[i].idx, to });
      i += 1;
    }
  }
  while (line.length < row.length) line.push(0);
  return { line, gained, moves, merges };
}

/** 방향별로 i번째 줄의 좌표 목록(이동 방향 쪽 칸이 먼저) */
function lineCoords(dir, i) {
  const out = [];
  for (let k = 0; k < SIZE; k++) {
    if (dir === 'left') out.push([i, k]);
    else if (dir === 'right') out.push([i, SIZE - 1 - k]);
    else if (dir === 'up') out.push([k, i]);
    else if (dir === 'down') out.push([SIZE - 1 - k, i]);
  }
  return out;
}

/**
 * 보드를 한 방향으로 민다.
 * dir: 'left' | 'right' | 'up' | 'down'
 * 반환: { board, moved, gained, merges: [{to:[r,c], value}], moves: [{from:[r,c], to:[r,c]}] }
 */
export function move(board, dir) {
  if (!['left', 'right', 'up', 'down'].includes(dir)) {
    throw new Error('알 수 없는 방향: ' + dir);
  }
  const next = emptyBoard();
  const moves = [];
  const merges = [];
  let gained = 0;
  for (let i = 0; i < SIZE; i++) {
    const coords = lineCoords(dir, i);
    const row = coords.map(([r, c]) => board[r][c]);
    const res = slideRowLeft(row);
    res.line.forEach((v, k) => {
      const [r, c] = coords[k];
      next[r][c] = v;
    });
    res.moves.forEach((m) => moves.push({ from: coords[m.from].slice(), to: coords[m.to].slice() }));
    res.merges.forEach((m) => merges.push({ to: coords[m.to].slice(), value: m.value }));
    gained += res.gained;
  }
  let moved = false;
  for (let r = 0; r < SIZE && !moved; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (next[r][c] !== board[r][c]) {
        moved = true;
        break;
      }
    }
  }
  return { board: next, moved, gained, merges, moves };
}

/** 빈 칸 좌표 목록 */
export function emptyCells(board) {
  const cells = [];
  board.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v === 0) cells.push([r, c]);
    })
  );
  return cells;
}

/**
 * 빈 칸 하나에 새 돌을 놓는다. 2(90%) / 4(10%).
 * rng: 0 이상 1 미만 난수를 돌려주는 함수. 빈 칸이 없으면 보드를 그대로(복사본) 돌려준다.
 */
export function addRandomTile(board, rng) {
  const next = cloneBoard(board);
  const cells = emptyCells(board);
  if (cells.length === 0) return next;
  const pick = Math.min(cells.length - 1, Math.floor(rng() * cells.length));
  const [r, c] = cells[pick];
  next[r][c] = rng() < 0.9 ? 2 : 4;
  return next;
}

/** 움직일 수 있는지: 빈 칸이 있거나 가로/세로로 인접한 같은 값이 있으면 true */
export function canMove(board) {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = board[r][c];
      if (v === 0) return true;
      if (c + 1 < SIZE && board[r][c + 1] === v) return true;
      if (r + 1 < SIZE && board[r + 1][c] === v) return true;
    }
  }
  return false;
}

/** 새 게임 보드: 빈 보드 + 돌 2개 */
export function newGame(rng) {
  return addRandomTile(addRandomTile(emptyBoard(), rng), rng);
}

/** 보드의 가장 큰 값 */
export function maxTile(board) {
  return Math.max(0, ...board.map((row) => Math.max(...row)));
}

/** 새로 도달한 단계 값 목록 (reached에 없는 것만) */
export function checkMilestones(board, reached) {
  const top = maxTile(board);
  return MILESTONES.filter((m) => top >= m && !reached.includes(m));
}

/** 저장된 보드 형식 검사: 4×4, 0 또는 2 이상의 2의 거듭제곱 정수 */
export function isValidBoard(board) {
  if (!Array.isArray(board) || board.length !== SIZE) return false;
  return board.every(
    (row) =>
      Array.isArray(row) &&
      row.length === SIZE &&
      row.every(
        (v) =>
          Number.isInteger(v) && (v === 0 || (v >= 2 && v <= 2 ** 30 && (v & (v - 1)) === 0))
      )
  );
}
