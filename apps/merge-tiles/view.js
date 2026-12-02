// 윤슬 조약돌 — 화면 렌더링
// DOM 조작, 애니메이션 클래스, 점수판, 오버레이, aria-live 안내를 담당한다.

const SIZE = 4;
const MOVE_MS = 110;

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 숫자를 1,240 형식으로 */
export function formatNumber(n) {
  return Number(n).toLocaleString('ko-KR');
}

function emptyGrid() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}

/**
 * 화면 객체를 만든다.
 * els: { board, badge, overlay, overlayTitle, overlayText, overlayBest, overlayActions, score, best, gain, live }
 */
export function createView(els) {
  // 보드 안 구조: 빈 칸 자국(접근성용 grid 칸) + 조약돌 레이어
  const slots = document.createElement('div');
  slots.className = 'slots';
  const slotCells = [];
  for (let r = 0; r < SIZE; r++) {
    const row = document.createElement('div');
    row.className = 'slot-row';
    row.setAttribute('role', 'row');
    const cells = [];
    for (let c = 0; c < SIZE; c++) {
      const cell = document.createElement('div');
      cell.className = 'slot';
      cell.setAttribute('role', 'gridcell');
      const label = document.createElement('span');
      label.className = 'sr-only';
      cell.appendChild(label);
      row.appendChild(cell);
      cells.push(label);
    }
    slots.appendChild(row);
    slotCells.push(cells);
  }
  const layer = document.createElement('div');
  layer.className = 'tiles';
  layer.setAttribute('aria-hidden', 'true');
  els.board.replaceChildren(slots, layer);

  let grid = emptyGrid(); // 칸마다 현재 조약돌 요소
  let pending = null; // 이동 애니메이션이 끝난 뒤 실행할 마무리 작업
  let pendingTimer = 0;
  let badgeTimer = 0;

  function setPos(el, r, c) {
    el.style.setProperty('--r', r);
    el.style.setProperty('--c', c);
  }

  function createTile(value, r, c, anim) {
    const tile = document.createElement('div');
    tile.className = 'tile';
    tile.dataset.v = String(value);
    setPos(tile, r, c);
    const pebble = document.createElement('div');
    const digits = String(value).length;
    const colorClass = value >= 2048 ? 'vmax' : 'v' + value;
    pebble.className = 'pebble ' + colorClass +
      (digits >= 4 ? ' d4' : digits === 3 ? ' d3' : '') +
      (anim ? ' ' + anim : '');
    const num = document.createElement('span');
    num.textContent = String(value);
    pebble.appendChild(num);
    if (value === 1024) {
      const cap = document.createElement('span');
      cap.className = 'pebble-caption';
      cap.textContent = '진주';
      pebble.appendChild(cap);
    }
    tile.appendChild(pebble);
    layer.appendChild(tile);
    return tile;
  }

  /** 접근성용 칸 텍스트 갱신 */
  function updateCells(board) {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const v = board[r][c];
        slotCells[r][c].textContent = v ? String(v) : '빈 칸';
      }
    }
  }

  /** 화면의 조약돌을 보드 값과 맞춘다(안전장치) */
  function sync(board) {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const v = board[r][c];
        const el = grid[r][c];
        if (v === 0) {
          if (el) el.remove();
          grid[r][c] = null;
        } else if (!el || el.dataset.v !== String(v)) {
          if (el) el.remove();
          grid[r][c] = createTile(v, r, c, null);
        }
      }
    }
    updateCells(board);
  }

  /** 진행 중인 이동 애니메이션을 즉시 끝낸다 */
  function finishAnimations() {
    if (pending) {
      clearTimeout(pendingTimer);
      const fn = pending;
      pending = null;
      fn();
    }
  }

  /** 보드를 처음부터 다시 그린다 (새 게임·불러오기) */
  function reset(board, animateSpawn) {
    finishAnimations();
    layer.replaceChildren();
    grid = emptyGrid();
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const v = board[r][c];
        if (v) grid[r][c] = createTile(v, r, c, animateSpawn ? 'spawn' : null);
      }
    }
    updateCells(board);
  }

  /**
   * 이동 결과를 애니메이션으로 보여준다.
   * result: logic.move()의 반환값, finalBoard: 새 돌까지 놓인 보드
   */
  function animateMove(result, finalBoard) {
    finishAnimations();
    const next = emptyGrid();
    const dying = [];
    result.moves.forEach(({ from, to }) => {
      const el = grid[from[0]][from[1]];
      if (!el) return;
      setPos(el, to[0], to[1]);
      const existing = next[to[0]][to[1]];
      if (existing) {
        // 두 돌이 같은 칸으로 모이면 합쳐질 돌이다
        existing.classList.add('merged-away');
        el.classList.add('merged-away');
        dying.push(existing, el);
      }
      next[to[0]][to[1]] = el;
    });

    pending = () => {
      dying.forEach((el) => el.remove());
      result.merges.forEach(({ to, value }) => {
        next[to[0]][to[1]] = createTile(value, to[0], to[1], 'pop');
      });
      // 새로 생긴 돌: 이동 결과에는 없고 최종 보드에는 있는 칸
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (result.board[r][c] === 0 && finalBoard[r][c] !== 0) {
            next[r][c] = createTile(finalBoard[r][c], r, c, 'spawn');
          }
        }
      }
      grid = next;
      sync(finalBoard);
    };

    const ms = prefersReducedMotion() ? 0 : MOVE_MS;
    if (ms === 0) finishAnimations();
    else pendingTimer = setTimeout(finishAnimations, ms);
  }

  function setScore(score, best) {
    els.score.textContent = formatNumber(score);
    els.best.textContent = formatNumber(best);
  }

  /** "+N" 떠오름 표시 */
  function showGain(n) {
    if (!n) return;
    const g = els.gain;
    g.textContent = '+' + formatNumber(n);
    g.classList.remove('show');
    void g.offsetWidth; // 애니메이션 재시작
    g.classList.add('show');
  }

  /** 마일스톤 배지 */
  function showBadge(text) {
    const b = els.badge;
    b.textContent = text;
    b.classList.add('show');
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(() => b.classList.remove('show'), 1800);
  }

  /**
   * 오버레이 표시
   * opts: { title, text, newBest, actions: [{ label, onClick, ghost }] }
   */
  function showOverlay(opts) {
    els.overlayTitle.textContent = opts.title;
    els.overlayText.textContent = opts.text || '';
    els.overlayBest.hidden = !opts.newBest;
    els.overlayActions.replaceChildren();
    let first = null;
    opts.actions.forEach((a) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn' + (a.ghost ? ' btn-ghost' : '');
      btn.textContent = a.label;
      btn.addEventListener('click', a.onClick);
      els.overlayActions.appendChild(btn);
      if (!first) first = btn;
    });
    els.overlay.hidden = false;
    if (first) first.focus();
  }

  function hideOverlay() {
    const hadFocus = els.overlay.contains(document.activeElement);
    els.overlay.hidden = true;
    els.overlayActions.replaceChildren();
    if (hadFocus) els.board.focus();
  }

  function isOverlayOpen() {
    return !els.overlay.hidden;
  }

  /** 스크린 리더 안내 */
  function announce(text) {
    els.live.textContent = text;
  }

  return {
    reset,
    animateMove,
    finishAnimations,
    setScore,
    showGain,
    showBadge,
    showOverlay,
    hideOverlay,
    isOverlayOpen,
    announce,
  };
}
