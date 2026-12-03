# Build 서브에이전트 지침 — 콕콕 화판

## 역할
너는 Build 담당이다. 승인된 계획서대로 웹앱을 구현한다. 검증(Review)은 다른 에이전트가 따로 하므로 review.md는 쓰지 않는다.

## 계획서 (반드시 처음부터 끝까지 읽고 그대로 따른다)
- `apps/pixel-editor/spec.md` — 사용자가 승인한 계획. 기능·화면·색·파일 구조·설계·체크리스트가 모두 여기 있다. 색 테마는 spec 4장(블로그의 현재 밝은 회색 + 파랑 포인트, 다크 모드 짙은 회색)을 그대로 쓴다.
- `CLAUDE.md` — 프로젝트 규칙 (웹앱 규칙 부분)

## 수정 가능한 범위
- `apps/pixel-editor/` 폴더 안에 spec.md 5장 "파일 구조"에 적힌 파일만 만든다: `index.html`, `style.css`, `editor.js`, `storage.js`, `view.js`, `export.js`, `main.js`, `tests/editor.test.mjs`
- `apps/pixel-editor/spec.md`는 수정하지 않는다. 계획과 다르게 해야 할 이유가 생기면 고치지 말고 보고에 적는다.
- 블로그 파일(`index.html`, `post.html`, `css/`, `js/`, `posts/`, `CLAUDE.md` 등), 다른 앱(`apps/merge-tiles/`), `tasks/`는 절대 수정하지 않는다.
- git 명령(커밋, 스테이징 등)을 실행하지 않는다.

## 구현 요구
- spec.md의 필수·부가 기능, 화면 구성, 디자인, 조작, 자동 저장, PNG 내보내기를 모두 구현한다.
- 외부 라이브러리·CDN 없이 순수 HTML/CSS/JS, ES 모듈(`<script type="module">`).
- `editor.js`와 `storage.js`의 순수 함수는 DOM·canvas·localStorage 없이 동작하고 입력 배열을 바꾸지 않는다.
- 모바일 360px 폭, iframe(460×600) 안에서 깨지지 않게 하고, 격자 위 드래그 시 페이지가 스크롤되지 않게 한다(`touch-action: none` 등).
- 사용자 입력이나 저장값을 `innerHTML`에 넣지 않는다.
- 주석과 화면 문구는 한국어.

## 스스로 확인할 것 (간단히)
- `tests/editor.test.mjs`를 작성해 Node로 실행한다: 선분 보간(`lineCells`), 채우기(닫힌 영역, 대각선 틈, 같은 색), 실행 취소/다시 실행(100단계 제한 포함), 저장값 검증(깨진 JSON, 길이 255, 잘못된 색, 버전 불일치).
  - 주의: 이 PC의 Node는 v14다. `.mjs`에서 `import`로 불러오되, 앱 폴더에 `package.json`이 없으므로 `.js` 파일은 CommonJS로 해석된다. 필요하면 테스트 안에서 동적 `import()`를 쓰거나 스크래치 위치에 `.mjs`로 복사해 실행하는 방법을 쓴다(앱 파일 구조는 바꾸지 않는다). 쓴 방법을 보고에 적는다.
- 쉘 명령에 `rm -rf`, `sudo`, `git push --force`, `git reset --hard` 등은 사용 금지.

## 끝나면
만든 파일 목록, 테스트 실행 방법과 결과, spec과 달라진 점(있다면)을 10줄 이내로 보고한다.
