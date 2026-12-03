// 콕콕 화판 — 화면 표시
// 격자 canvas 그리기, 도구·팔레트 상태 표시, 상태 메시지

import { SIZE } from './editor.js';

// 기본 팔레트 16색 (2줄 × 8)
export const PALETTE = [
  ['#000000', '검정'], ['#3b3f46', '먹색'], ['#7f8790', '회색'], ['#ffffff', '흰색'],
  ['#8a5a3c', '갈색'], ['#f3c9a0', '살구'], ['#f28fb6', '분홍'], ['#9b5de5', '보라'],
  ['#e53b44', '빨강'], ['#f2894b', '주황'], ['#f7d14c', '노랑'], ['#8ed35a', '연두'],
  ['#2f9e5b', '초록'], ['#43c6d9', '하늘'], ['#2f6fd6', '파랑'], ['#2b2f7a', '남색'],
];

export function colorName(hex) {
  if (!hex) return '투명';
  const hit = PALETTE.find((p) => p[0] === hex);
  return hit ? hit[1] + ' ' + hex.toUpperCase() : hex.toUpperCase();
}

// 상대 휘도로 밝은 색인지 판단(✓ 표시 색 결정)
export function isLight(hex) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return L > 0.179;
}

// ── 격자 canvas ──
export function createGridView(canvas) {
  const ctx = canvas.getContext('2d');
  let cell = 1;
  let theme = readTheme();
  let latest = null;
  let frame = 0;

  function readTheme() {
    const cs = getComputedStyle(document.documentElement);
    const v = (name) => cs.getPropertyValue(name).trim();
    return {
      checkA: v('--check-a'),
      checkB: v('--check-b'),
      line: v('--gridline'),
      lineStrong: v('--gridline-strong'),
      accent: v('--accent'),
    };
  }

  // 표시 크기 × devicePixelRatio 기준으로 정수 칸 크기를 맞춘다
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const next = Math.max(1, Math.floor((rect.width * dpr) / SIZE));
    if (next !== cell || canvas.width !== next * SIZE) {
      cell = next;
      canvas.width = cell * SIZE;
      canvas.height = cell * SIZE;
    }
    schedule();
  }

  function draw(s) {
    const n = cell * SIZE;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, n, n);
    const half = cell / 2;
    // 체커보드 + 칠한 칸
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const c = s.pixels[y * SIZE + x];
        const px = x * cell;
        const py = y * cell;
        if (c) {
          ctx.fillStyle = c;
          ctx.fillRect(px, py, cell, cell);
        } else {
          const h1 = Math.floor(half);
          ctx.fillStyle = theme.checkA;
          ctx.fillRect(px, py, cell, cell);
          ctx.fillStyle = theme.checkB;
          ctx.fillRect(px + h1, py, cell - h1, h1);
          ctx.fillRect(px, py + h1, h1, cell - h1);
        }
      }
    }
    // 격자선(1 디바이스 픽셀), 4칸마다 진하게
    if (s.grid) {
      for (let i = 1; i < SIZE; i++) {
        ctx.fillStyle = i % 4 === 0 ? theme.lineStrong : theme.line;
        ctx.fillRect(i * cell, 0, 1, n);
        ctx.fillRect(0, i * cell, n, 1);
      }
    }
    // 마우스 위치 미리보기
    const lw = Math.max(2, Math.round(2 * (window.devicePixelRatio || 1)));
    ctx.lineWidth = lw;
    ctx.strokeStyle = theme.accent;
    if (s.hover) {
      ctx.setLineDash([]);
      ctx.strokeRect(s.hover.x * cell + lw / 2, s.hover.y * cell + lw / 2, cell - lw, cell - lw);
    }
    // 키보드 커서(점선)
    if (s.cursor && s.showCursor) {
      ctx.setLineDash([Math.max(2, lw), Math.max(2, lw)]);
      ctx.strokeRect(s.cursor.x * cell + lw / 2, s.cursor.y * cell + lw / 2, cell - lw, cell - lw);
      ctx.setLineDash([]);
    }
  }

  // 한 프레임에 한 번만 다시 그린다
  function schedule() {
    if (frame || !latest) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw(latest);
    });
  }

  function render(s) {
    latest = s;
    schedule();
  }

  if (window.ResizeObserver) {
    new ResizeObserver(resize).observe(canvas);
  }
  window.addEventListener('resize', resize);
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  if (mq) {
    const onTheme = () => {
      theme = readTheme();
      schedule();
    };
    if (mq.addEventListener) mq.addEventListener('change', onTheme);
    else if (mq.addListener) mq.addListener(onTheme);
  }
  resize();

  return { render, resize };
}

// ── 팔레트 견본 만들기 ── (문자열은 textContent / setAttribute 로만 넣는다)
export function buildSwatches(container) {
  const buttons = [];
  for (const [hex, name] of PALETTE) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch' + (hex === '#ffffff' ? ' is-white' : '');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', 'false');
    b.setAttribute('aria-label', name + ' ' + hex.toUpperCase());
    b.title = name + ' ' + hex.toUpperCase();
    b.dataset.color = hex;
    b.tabIndex = -1;
    b.style.background = hex;
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '✓';
    mark.style.color = isLight(hex) ? '#000000' : '#ffffff';
    b.appendChild(mark);
    container.appendChild(b);
    buttons.push(b);
  }
  return buttons;
}

// 도구·팔레트·버튼 상태 표시
export function renderControls(els, s) {
  for (const b of els.toolButtons) {
    b.setAttribute('aria-pressed', String(b.dataset.tool === s.tool));
  }
  els.gridToggle.setAttribute('aria-pressed', String(s.grid));
  els.undo.disabled = !s.canUndo;
  els.redo.disabled = !s.canRedo;

  els.currentSwatch.style.background = s.color;
  els.currentHex.textContent = s.color.toUpperCase();
  if (els.customColor.value !== s.color) els.customColor.value = s.color;

  // 선택 견본(없으면 첫 견본이 tab 대상)
  let anyChecked = false;
  for (const b of els.swatches) {
    const on = b.dataset.color === s.color;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on) anyChecked = true;
  }
  if (!anyChecked && els.swatches[0]) els.swatches[0].tabIndex = 0;

  if (els.scale.value !== String(s.scale)) els.scale.value = String(s.scale);
  if (els.bg.value !== s.bg) els.bg.value = s.bg;
}

// 상태 메시지
let statusTimer = 0;
export function setStatus(el, text) {
  clearTimeout(statusTimer);
  el.textContent = text;
  if (text) {
    statusTimer = setTimeout(() => {
      el.textContent = '';
    }, 4000);
  }
}
