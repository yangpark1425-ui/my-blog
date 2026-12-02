// 다크 모드 토글
// 첫 테마 적용은 깜빡임을 막기 위해 각 HTML의 <head> 인라인 스크립트가 담당하고,
// 이 파일은 토글 버튼을 처리합니다.
// 블로그 기본 디자인이 검은 배경 네온이므로, 저장된 값이 없으면 시스템 설정과 관계없이 다크로 시작합니다.

const STORAGE_KEY = 'theme';

function saveTheme(theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // 저장소를 쓸 수 없는 환경(사생활 보호 모드 등)에서는 저장하지 않음
  }
}

function currentTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function applyTheme(theme, button) {
  document.documentElement.dataset.theme = theme;
  if (!button) return;
  const isDark = theme === 'dark';
  button.textContent = isDark ? '☀' : '☾';
  button.setAttribute('aria-label', isDark ? '라이트 모드로 전환' : '다크 모드로 전환');
  button.title = button.getAttribute('aria-label');
}

export function initTheme() {
  const button = document.querySelector('.theme-toggle');
  applyTheme(currentTheme(), button);

  button?.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    saveTheme(next);
    applyTheme(next, button);
  });
}
