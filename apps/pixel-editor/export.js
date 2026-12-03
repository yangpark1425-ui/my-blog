// 콕콕 화판 — PNG 내보내기
// 오프스크린 canvas에 칸마다 fillRect로 직접 그려 확대 보간 없이 선명하게 만든다.

import { SIZE } from './editor.js';

// iframe 안인지 확인(접근 오류가 나면 iframe으로 간주)
export function isInIframe() {
  try {
    return window.self !== window.top;
  } catch (e) {
    return true;
  }
}

// 그림 → canvas (격자선·체커보드는 넣지 않는다)
export function renderPng(pixels, scale, bg) {
  const s = scale;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE * s;
  canvas.height = SIZE * s;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (bg === 'white') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const c = pixels[y * SIZE + x];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  return canvas;
}

// kokkok-YYYYMMDD-HHMM-{크기}px.png (로컬 시각)
export function fileName(scale, date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const stamp =
    date.getFullYear() + p(date.getMonth() + 1) + p(date.getDate()) + '-' + p(date.getHours()) + p(date.getMinutes());
  return `kokkok-${stamp}-${SIZE * scale}px.png`;
}

// PNG 만들어 다운로드. 결과: Promise<{ ok, url, name }>
// iframe 안이면 대안 링크용으로 blob URL을 60초 유지, 아니면 10초 뒤 해제
export function downloadPng(pixels, scale, bg) {
  return new Promise((resolve) => {
    const canvas = renderPng(pixels, scale, bg);
    const name = fileName(scale);
    const done = (blob) => {
      if (!blob) {
        resolve({ ok: false, url: null, name });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      try {
        a.click();
      } finally {
        a.remove();
      }
      const keep = isInIframe() ? 60000 : 10000;
      setTimeout(() => URL.revokeObjectURL(url), keep);
      resolve({ ok: true, url, name });
    };
    try {
      canvas.toBlob(done, 'image/png');
    } catch (e) {
      resolve({ ok: false, url: null, name });
    }
  });
}
