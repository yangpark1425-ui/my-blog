// 다크 모드 토글
// 첫 테마는 각 HTML <head>의 인라인 스크립트가 적용하고, 여기서는 버튼과 시스템 설정 변경을 처리합니다.

const KEY = 'theme';
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function readSaved() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function save(theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // 저장소를 쓸 수 없는 환경이면 이번 방문에만 적용
  }
}

function current() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function apply(theme, button) {
  document.documentElement.dataset.theme = theme;
  if (!button) return;
  const dark = theme === 'dark';
  const label = dark ? '라이트 모드로 전환' : '다크 모드로 전환';
  button.textContent = dark ? '☀' : '☾';
  button.setAttribute('aria-label', label);
  button.title = label;
}

export function initTheme() {
  const button = document.querySelector('.theme-toggle');
  apply(current(), button);

  button?.addEventListener('click', () => {
    const next = current() === 'dark' ? 'light' : 'dark';
    save(next);
    apply(next, button);
  });

  // 직접 고른 적이 없으면 시스템 설정을 따라감
  systemDark.addEventListener('change', (event) => {
    if (!readSaved()) apply(event.matches ? 'dark' : 'light', button);
  });
}
