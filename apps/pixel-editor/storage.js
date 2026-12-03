// 콕콕 화판 — 자동 저장
// parseSaved / serialize 는 순수 함수, loadText / saveText 는 localStorage 접근(try/catch)

export const STORAGE_KEY = 'kokkok-hwapan:v1';
export const VERSION = 1;
export const SCALES = [1, 8, 16, 32];
export const DEFAULTS = Object.freeze({
  color: '#000000',
  grid: true,
  scale: 16,
  bg: 'transparent',
});

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function isHex(v) {
  return typeof v === 'string' && HEX_RE.test(v);
}

// 저장 문자열 → 상태 객체 | null
// pixels가 잘못되면 전체 무시(null), 나머지 항목은 항목별로 기본값 대체
export function parseSaved(text) {
  if (typeof text !== 'string' || !text) return null;
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.v !== VERSION) return null;
  const src = data.pixels;
  if (!Array.isArray(src) || src.length !== 256) return null;
  const pixels = new Array(256);
  for (let i = 0; i < 256; i++) {
    const v = src[i];
    if (v === null) pixels[i] = null;
    else if (isHex(v)) pixels[i] = v.toLowerCase();
    else return null;
  }
  return {
    pixels,
    color: isHex(data.color) ? data.color.toLowerCase() : DEFAULTS.color,
    grid: typeof data.grid === 'boolean' ? data.grid : DEFAULTS.grid,
    scale: SCALES.indexOf(data.scale) >= 0 ? data.scale : DEFAULTS.scale,
    bg: data.bg === 'transparent' || data.bg === 'white' ? data.bg : DEFAULTS.bg,
  };
}

// 상태 객체 → 저장 문자열
export function serialize(state) {
  return JSON.stringify({
    v: VERSION,
    pixels: state.pixels,
    color: state.color,
    grid: state.grid,
    scale: state.scale,
    bg: state.bg,
  });
}

// localStorage 읽기. 막혀 있으면 null.
export function loadText() {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return null;
  }
}

// localStorage 쓰기. 성공 여부 반환.
export function saveText(text) {
  try {
    window.localStorage.setItem(STORAGE_KEY, text);
    return true;
  } catch (e) {
    return false;
  }
}
