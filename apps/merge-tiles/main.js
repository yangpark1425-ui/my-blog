// 윤슬 조약돌 — 초기화, 입력, 저장/불러오기, 로직과 화면 연결

import {
  move,
  addRandomTile,
  canMove,
  newGame,
  checkMilestones,
  isValidBoard,
  MILESTONES,
  GOAL,
} from './logic.js';
import { createView, formatNumber } from './view.js';

const KEY_BEST = 'yunseul-pebbles:best';
const KEY_STATE = 'yunseul-pebbles:state';

const MILESTONE_NAMES = { 64: '잔물결', 256: '물비늘', 1024: '진주' };

const rng = () => Math.random();

// ===== 저장소 (막혀 있어도 게임은 동작) =====
function storageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function storageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch (e) {
    /* 저장 불가 환경: 무시 */
  }
}

function storageRemove(key) {
  try {
    window.localStorage.removeItem(key);
  } catch (e) {
    /* 무시 */
  }
}

function loadBest() {
  const n = Number(storageGet(KEY_BEST));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** 저장된 진행 상태를 불러온다. 형식이 이상하면 null */
function loadState() {
  const raw = storageGet(KEY_STATE);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return null;
    if (!isValidBoard(s.board)) return null;
    if (!Number.isInteger(s.score) || s.score < 0) return null;
    const reached = Array.isArray(s.reachedMilestones)
      ? s.reachedMilestones.filter((m) => MILESTONES.includes(m))
      : [];
    const state = {
      board: s.board,
      score: s.score,
      reachedMilestones: reached,
      won: s.won === true,
      continued: s.continued === true,
      over: false,
    };
    // 이미 끝난 판이면 새 게임
    if (!canMove(state.board)) return null;
    return state;
  } catch (e) {
    return null;
  }
}

function saveState(state) {
  storageSet(
    KEY_STATE,
    JSON.stringify({
      board: state.board,
      score: state.score,
      reachedMilestones: state.reachedMilestones,
      won: state.won,
      continued: state.continued,
    })
  );
}

// ===== 화면 =====
const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const view = createView({
  board: boardEl,
  badge: $('badge'),
  overlay: $('overlay'),
  overlayTitle: $('overlay-title'),
  overlayText: $('overlay-text'),
  overlayBest: $('overlay-best'),
  overlayActions: $('overlay-actions'),
  score: $('score'),
  best: $('best'),
  gain: $('gain'),
  live: $('live'),
});

let best = loadBest();
let bestAtStart = best; // 이번 판 시작 시점의 최고 기록 (갱신 여부 판단용)
let state = null;

function freshState() {
  return {
    board: newGame(rng),
    score: 0,
    best,
    reachedMilestones: [],
    won: false,
    continued: false,
    over: false,
  };
}

function startNewGame() {
  view.hideOverlay();
  state = freshState();
  bestAtStart = best;
  view.reset(state.board, true);
  view.setScore(state.score, best);
  saveState(state);
  view.announce('새 게임을 시작했어요');
}

function updateBest() {
  if (state.score > best) {
    best = state.score;
    state.best = best;
    storageSet(KEY_BEST, String(best));
  }
}

function showGameOver() {
  state.over = true;
  storageRemove(KEY_STATE);
  const newBest = state.score > bestAtStart && state.score > 0;
  view.showOverlay({
    title: '물이 잔잔해졌어요',
    text: '이번 점수 ' + formatNumber(state.score),
    newBest,
    actions: [{ label: '다시 시작', onClick: startNewGame }],
  });
  view.announce('게임 종료, 최종 ' + formatNumber(state.score) + '점');
}

function showWin() {
  view.showOverlay({
    title: '진주를 만들었어요!',
    text: '이번 점수 ' + formatNumber(state.score),
    newBest: false,
    actions: [
      {
        label: '계속 놀기',
        onClick: () => {
          state.continued = true;
          saveState(state);
          view.hideOverlay();
        },
      },
      { label: '새 물결', onClick: startNewGame, ghost: true },
    ],
  });
}

/** 한 방향 이동 처리 */
function handleMove(dir) {
  if (!state || state.over || view.isOverlayOpen()) return;
  const result = move(state.board, dir);
  if (!result.moved) return; // 변화가 없으면 새 돌도, 턴 소모도 없음

  const finalBoard = addRandomTile(result.board, rng);
  state.board = finalBoard;
  state.score += result.gained;
  updateBest();

  view.animateMove(result, finalBoard);
  view.setScore(state.score, best);

  const messages = [];
  if (result.gained > 0) {
    view.showGain(result.gained);
    messages.push(
      formatNumber(result.gained) + '점 획득, 현재 ' + formatNumber(state.score) + '점'
    );
  }

  // 물결 단계 (처음 도달할 때 한 번씩)
  const newly = checkMilestones(state.board, state.reachedMilestones);
  let reachedGoal = false;
  newly.forEach((m) => {
    state.reachedMilestones.push(m);
    if (m === GOAL) reachedGoal = true;
  });
  const badgeOnes = newly.filter((m) => m !== GOAL);
  if (badgeOnes.length) {
    const top = badgeOnes[badgeOnes.length - 1];
    const text = MILESTONE_NAMES[top] + ' 단계에 닿았어요!';
    view.showBadge(text);
    messages.push(text);
  }

  if (!canMove(state.board)) {
    showGameOver();
    return;
  }

  saveState(state);

  if (reachedGoal && !state.won) {
    state.won = true;
    saveState(state);
    messages.push('진주를 만들었어요!');
    showWin();
  }

  if (messages.length) view.announce(messages.join('. '));
}

// ===== 키보드 =====
const KEY_DIRS = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  d: 'right',
  w: 'up',
  s: 'down',
  A: 'left',
  D: 'right',
  W: 'up',
  S: 'down',
};

// 한글 입력 상태에서는 e.key가 'ㅈ'·'Process' 등이 되므로 물리 키(e.code)로도 받는다
const CODE_DIRS = {
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'up',
  KeyS: 'down',
};

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  const dir = KEY_DIRS[e.key] || CODE_DIRS[e.code];
  if (!dir) return;
  e.preventDefault(); // 방향키로 페이지가 스크롤되지 않게
  handleMove(dir);
});

// ===== 스와이프 (포인터) =====
let swipe = null;

boardEl.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return; // 두 번째 손가락은 무시 (첫 손가락 스와이프 유지)
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  try {
    boardEl.setPointerCapture(e.pointerId);
  } catch (err) {
    /* 무시 */
  }
});

boardEl.addEventListener('pointerup', (e) => {
  if (!swipe || swipe.id !== e.pointerId) return;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  const elapsed = performance.now() - swipe.t;
  swipe = null;
  if (elapsed > 600) return; // 너무 오래 끈 동작은 무시
  const minDist = Math.min(24, boardEl.clientWidth * 0.08);
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < minDist) return;
  if (ax > ay) handleMove(dx > 0 ? 'right' : 'left');
  else handleMove(dy > 0 ? 'down' : 'up');
});

boardEl.addEventListener('pointercancel', () => {
  swipe = null;
});

// 보드를 누르면 키보드 포커스를 받는다 (iframe 안에서도 키 입력 가능)
boardEl.addEventListener('click', () => {
  if (document.activeElement !== boardEl) boardEl.focus({ preventScroll: true });
});

// ===== 버튼 =====
$('new-game').addEventListener('click', () => {
  updateBest(); // 현재 점수는 최고 점수와 비교한 뒤 버린다
  startNewGame();
});

// ===== 시작 =====
function init() {
  const saved = loadState();
  if (saved) {
    state = { ...saved, best };
    bestAtStart = best;
    if (state.score > best) updateBest();
    view.reset(state.board, false);
    view.setScore(state.score, best);
  } else {
    startNewGame();
  }
}

init();
