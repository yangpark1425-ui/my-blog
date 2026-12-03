// 콕콕 화판 — 초기화, 입력 처리, 상태 보관
import {
  SIZE,
  createBlank,
  setPixel,
  paintLine,
  floodFill,
  pickColor,
  isSame,
  createHistory,
  pushHistory,
  undo as undoHist,
  redo as redoHist,
} from './editor.js';
import { parseSaved, serialize, loadText, saveText, DEFAULTS, isHex } from './storage.js';
import { createGridView, buildSwatches, renderControls, setStatus, colorName } from './view.js';
import { downloadPng, isInIframe } from './export.js';

const $ = (id) => document.getElementById(id);

const canvas = $('grid');
const els = {
  toolButtons: Array.from(document.querySelectorAll('.tool[data-tool]')),
  gridToggle: $('grid-toggle'),
  undo: $('undo'),
  redo: $('redo'),
  clear: $('clear'),
  currentSwatch: $('current-swatch'),
  currentHex: $('current-hex'),
  customColor: $('custom-color'),
  swatches: buildSwatches($('swatches')),
  scale: $('scale'),
  bg: $('bg'),
  savePng: $('save-png'),
  openTab: $('open-tab'),
  openTabHint: $('open-tab-hint'),
  status: $('status'),
  statusLink: $('status-link'),
  blobLink: $('blob-link'),
  cursorLive: $('cursor-live'),
  dialog: $('confirm-dialog'),
};

const TOOL_NAMES = { pen: '펜', eraser: '지우개', fill: '채우기', picker: '스포이트' };

// ── 상태 ──
const state = {
  pixels: createBlank(),
  hist: createHistory(),
  color: DEFAULTS.color,
  tool: 'pen',
  grid: DEFAULTS.grid,
  scale: DEFAULTS.scale,
  bg: DEFAULTS.bg,
  hover: null,
  cursor: { x: 0, y: 0 },
  showCursor: false,
  stroke: null, // { id, before, last: {x, y} }
};

// ── 저장값 불러오기 ──
const savedText = loadText();
if (savedText) {
  const saved = parseSaved(savedText);
  if (saved) {
    state.pixels = saved.pixels;
    state.color = saved.color;
    state.grid = saved.grid;
    state.scale = saved.scale;
    state.bg = saved.bg;
  } else {
    // 손상된 값은 지우지 않고 다음 저장 때 덮어쓴다
    setStatus(els.status, '저장된 그림을 읽지 못해 새 화판으로 시작해요');
  }
}

const gridView = createGridView(canvas);

function render() {
  gridView.render({
    pixels: state.pixels,
    grid: state.grid,
    hover: state.hover,
    cursor: state.cursor,
    showCursor: state.showCursor,
  });
  renderControls(els, {
    tool: state.tool,
    grid: state.grid,
    canUndo: state.hist.past.length > 0,
    canRedo: state.hist.future.length > 0,
    color: state.color,
    scale: state.scale,
    bg: state.bg,
  });
}

// ── 자동 저장(300ms 디바운스) ──
let saveTimer = 0;
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  saveText(serialize(state));
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 300);
}
window.addEventListener('pagehide', saveNow);

// 동작 하나를 기록하고 반영(변화가 없으면 기록하지 않음)
function commit(before, after) {
  if (isSame(before, after)) return false;
  state.hist = pushHistory(state.hist, before);
  state.pixels = after;
  scheduleSave();
  return true;
}

// ── 도구·색 ──
function setTool(tool, announce = true) {
  if (!TOOL_NAMES[tool]) return;
  state.tool = tool;
  render();
  if (announce) setStatus(els.status, TOOL_NAMES[tool] + ' 도구');
}

function setColor(hex) {
  if (!isHex(hex)) return;
  state.color = hex.toLowerCase();
  render();
  scheduleSave();
}

function doUndo() {
  if (state.stroke) return;
  const r = undoHist(state.hist, state.pixels);
  if (!r) return;
  state.hist = r.hist;
  state.pixels = r.pixels;
  render();
  scheduleSave();
  setStatus(els.status, '실행 취소');
}

function doRedo() {
  if (state.stroke) return;
  const r = redoHist(state.hist, state.pixels);
  if (!r) return;
  state.hist = r.hist;
  state.pixels = r.pixels;
  render();
  scheduleSave();
  setStatus(els.status, '다시 실행');
}

function toggleGrid() {
  state.grid = !state.grid;
  render();
  scheduleSave();
  setStatus(els.status, state.grid ? '격자선 표시' : '격자선 숨김');
}

// 한 칸에 한 번 적용하는 도구(채우기·스포이트, 키보드 펜·지우개)
function applyOnce(x, y) {
  const before = state.pixels;
  if (state.tool === 'pen') {
    commit(before, setPixel(before, x, y, state.color));
  } else if (state.tool === 'eraser') {
    commit(before, setPixel(before, x, y, null));
  } else if (state.tool === 'fill') {
    commit(before, floodFill(before, x, y, state.color));
  } else if (state.tool === 'picker') {
    const c = pickColor(before, x, y);
    if (c) {
      state.color = c;
      scheduleSave();
      setStatus(els.status, '색을 가져왔어요: ' + colorName(c));
    } else {
      setStatus(els.status, '투명 칸이라 색을 가져오지 않았어요');
    }
    state.tool = 'pen';
  }
  render();
}

// ── 포인터 입력 ──
function cellFromEvent(e, rect) {
  return {
    x: Math.floor(((e.clientX - rect.left) / rect.width) * SIZE),
    y: Math.floor(((e.clientY - rect.top) / rect.height) * SIZE),
  };
}
const inside = (c) => c.x >= 0 && c.y >= 0 && c.x < SIZE && c.y < SIZE;

canvas.addEventListener('pointerdown', (e) => {
  if (state.stroke) return; // 두 번째 손가락 등은 무시
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.pointerType !== 'mouse' && !e.isPrimary) return;
  const rect = canvas.getBoundingClientRect();
  const c = cellFromEvent(e, rect);
  if (!inside(c)) return;
  e.preventDefault();
  state.showCursor = false;
  state.cursor = c;

  if (state.tool === 'fill' || state.tool === 'picker') {
    applyOnce(c.x, c.y);
    return;
  }
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (err) {
    /* 캡처 실패해도 그리기는 계속 */
  }
  const color = state.tool === 'eraser' ? null : state.color;
  state.stroke = { id: e.pointerId, before: state.pixels, last: c, color };
  state.pixels = setPixel(state.pixels, c.x, c.y, color);
  render();
});

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const st = state.stroke;
  if (st && e.pointerId === st.id) {
    let list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (!list || !list.length) list = [e];
    let px = state.pixels;
    for (const ev of list) {
      const c = cellFromEvent(ev, rect);
      if (c.x === st.last.x && c.y === st.last.y) continue;
      px = paintLine(px, st.last.x, st.last.y, c.x, c.y, st.color);
      st.last = c;
    }
    state.pixels = px;
  }
  if (e.pointerType === 'mouse') {
    const c = cellFromEvent(e, rect);
    const hv = inside(c) ? c : null;
    if (!hv !== !state.hover || (hv && (hv.x !== state.hover.x || hv.y !== state.hover.y)) || st) {
      state.hover = hv;
      render();
    }
  } else if (st) {
    render();
  }
});

function endStroke(e) {
  const st = state.stroke;
  if (!st || (e && e.pointerId !== st.id)) return;
  state.stroke = null;
  commit(st.before, state.pixels);
  render();
}
canvas.addEventListener('pointerup', endStroke);
canvas.addEventListener('pointercancel', endStroke);
canvas.addEventListener('lostpointercapture', endStroke);
canvas.addEventListener('pointerleave', (e) => {
  if (e.pointerType === 'mouse' && state.hover) {
    state.hover = null;
    render();
  }
});

// ── 격자 키보드 조작 ──
let liveTimer = 0;
function announceCursor() {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => {
    const { x, y } = state.cursor;
    const c = state.pixels[y * SIZE + x];
    els.cursorLive.textContent = `${y + 1}행 ${x + 1}열, ${c ? colorName(c) : '투명'}`;
  }, 150);
}

canvas.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (moves[e.key]) {
    e.preventDefault();
    const [dx, dy] = moves[e.key];
    state.cursor = {
      x: Math.min(SIZE - 1, Math.max(0, state.cursor.x + dx)),
      y: Math.min(SIZE - 1, Math.max(0, state.cursor.y + dy)),
    };
    state.showCursor = true;
    render();
    announceCursor();
  } else if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (state.stroke) return;
    state.showCursor = true;
    applyOnce(state.cursor.x, state.cursor.y);
    announceCursor();
  }
});
canvas.addEventListener('focus', () => {
  state.showCursor = true;
  render();
});
canvas.addEventListener('blur', () => {
  state.showCursor = false;
  render();
});

// ── 전역 단축키 ──
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.defaultPrevented) return;
  const t = e.target;
  if (t && t.closest && t.closest('input, select, textarea, dialog')) return;
  if (els.dialog.open) return;
  const key = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (key === 'z' && !e.shiftKey) {
      e.preventDefault();
      doUndo();
    } else if ((key === 'z' && e.shiftKey) || key === 'y') {
      e.preventDefault();
      doRedo();
    }
    return;
  }
  if (e.shiftKey) return;
  const map = { b: 'pen', e: 'eraser', f: 'fill', i: 'picker' };
  if (map[key]) setTool(map[key]);
  else if (key === 'g') toggleGrid();
});

// ── 버튼 ──
for (const b of els.toolButtons) {
  b.addEventListener('click', () => setTool(b.dataset.tool));
}
els.undo.addEventListener('click', doUndo);
els.redo.addEventListener('click', doRedo);
els.gridToggle.addEventListener('click', toggleGrid);

// ── 팔레트 ──
els.swatches.forEach((b, i) => {
  b.addEventListener('click', () => {
    setColor(b.dataset.color);
    setStatus(els.status, '색: ' + colorName(state.color));
  });
  b.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
    if (!step) return;
    e.preventDefault();
    const n = els.swatches.length;
    const next = els.swatches[(i + step + n) % n];
    setColor(next.dataset.color);
    next.focus();
  });
});
els.customColor.addEventListener('input', () => setColor(els.customColor.value));
els.customColor.addEventListener('change', () => {
  setColor(els.customColor.value);
  setStatus(els.status, '색: ' + colorName(state.color));
});

// ── 전체 지우기(확인 대화상자) ──
function clearAll() {
  const before = state.pixels;
  if (commit(before, createBlank())) setStatus(els.status, '모두 지웠어요. 실행 취소로 되돌릴 수 있어요');
  else setStatus(els.status, '이미 빈 화판이에요');
  render();
}
els.clear.addEventListener('click', () => {
  if (typeof els.dialog.showModal === 'function') {
    els.dialog.returnValue = '';
    els.dialog.showModal();
  } else {
    clearAll(); // 대화상자를 지원하지 않으면 바로 지우고 실행 취소로 복구 가능
  }
});
els.dialog.addEventListener('close', () => {
  if (els.dialog.returnValue === 'ok') clearAll();
  els.clear.focus();
});

// ── PNG 저장 설정 ──
els.scale.addEventListener('change', () => {
  const v = Number(els.scale.value);
  if ([1, 8, 16, 32].indexOf(v) >= 0) state.scale = v;
  render();
  scheduleSave();
});
els.bg.addEventListener('change', () => {
  state.bg = els.bg.value === 'white' ? 'white' : 'transparent';
  render();
  scheduleSave();
});

const inFrame = isInIframe();
if (inFrame) {
  els.openTab.hidden = false;
  els.openTabHint.hidden = false;
}

let linkTimer = 0;
els.savePng.addEventListener('click', async () => {
  saveNow(); // 새 탭으로 옮겨 갈 때를 대비해 바로 저장
  const r = await downloadPng(state.pixels, state.scale, state.bg);
  if (!r.ok) {
    setStatus(els.status, 'PNG를 만들지 못했어요. 다시 시도해 주세요');
    return;
  }
  setStatus(els.status, 'PNG 저장: ' + r.name);
  if (inFrame) {
    els.blobLink.href = r.url;
    els.statusLink.hidden = false;
    clearTimeout(linkTimer);
    linkTimer = setTimeout(() => {
      els.statusLink.hidden = true;
      els.blobLink.href = '#';
    }, 60000);
  }
});

render();
