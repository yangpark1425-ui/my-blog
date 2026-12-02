# CLAUDE.md

이 파일은 이 저장소에서 작업할 때 Claude Code가 따라야 할 지침입니다.

## 프로젝트 개요

마크다운(`.md`) 파일로 작성한 글을 읽어서 블로그 웹사이트로 보여주는 정적 사이트입니다.

- **기술 스택:** 순수 HTML, CSS, JavaScript(ES 모듈)만 사용
- **금지:** React, Vue, Svelte 등 프레임워크, 빌드 도구(Webpack, Vite 등), npm 의존성, CSS 프레임워크(Tailwind, Bootstrap 등)
- **목표:** 깔끔하고 읽기 좋은 디자인, 다크 모드 지원, 모바일 대응(반응형)

## 폴더 구조

```
my-blog/
├── CLAUDE.md
├── index.html          # 글 목록 페이지
├── post.html           # 글 상세 페이지 (?slug=파일명 으로 글 선택)
├── css/
│   └── style.css       # 전체 스타일 (CSS 변수로 라이트/다크 테마 정의)
├── js/
│   ├── main.js         # 페이지 초기화, 목록/상세 렌더링
│   ├── markdown.js     # 마크다운 → HTML 변환기 (직접 구현)
│   ├── frontmatter.js  # 글 상단 메타데이터 파싱
│   └── theme.js        # 다크 모드 토글
├── posts/
│   ├── posts.json      # 글 목록 (파일명 배열)
│   └── *.md            # 블로그 글
└── images/             # 글에 쓰는 이미지
```

새 파일을 추가하기 전에 위 구조 안에 넣을 수 있는지 먼저 확인하세요.

## 글 작성 규칙

각 마크다운 파일은 상단에 프런트매터(front matter)를 둡니다.

```markdown
---
title: 첫 번째 글
date: 2026-12-02
tags: [일상, 개발]
description: 목록에 보여줄 한 줄 요약
---

본문은 여기부터...
```

- 파일명은 영문 소문자와 하이픈으로 작성합니다(예: `my-first-post.md`). 파일명(확장자 제외)이 곧 `slug`입니다.
- 새 글을 추가하면 `posts/posts.json`에도 파일명을 추가해야 목록에 나타납니다.
- 목록은 `date` 기준 최신순으로 정렬합니다.

## 마크다운 변환

외부 라이브러리 없이 `js/markdown.js`에서 직접 변환합니다. 지원 범위:

- 제목(`#` ~ `######`), 문단, 줄바꿈
- 굵게, 기울임, 취소선, 인라인 코드
- 링크, 이미지
- 순서/비순서 목록 (한 단계 중첩까지)
- 인용문(`>`), 수평선(`---`)
- 코드 블록(```` ``` ````, 언어 이름은 `class="language-xxx"`로 붙임)
- 표(GFM 스타일)

구현 원칙:

- **보안:** 본문 텍스트는 반드시 HTML 이스케이프(`&`, `<`, `>`, `"`, `'`) 후 변환합니다. 코드 블록 내부는 마크다운 문법을 해석하지 않습니다. `javascript:` 링크는 막습니다.
- 블록 단위(코드 블록 → 표 → 목록 → 인용 → 제목 → 문단) 파싱 후 인라인 문법을 처리합니다.
- 변환기는 `toHTML(markdownString)` 하나를 export하는 순수 함수로 유지해 DOM 없이 테스트할 수 있게 합니다.

## 디자인 원칙

### 읽기 좋은 타이포그래피
- 본문 폭은 최대 `680px`~`720px` (`max-width: 70ch` 정도)로 제한하고 가운데 정렬
- 본문 글자 크기 `17px`~`18px`, 줄 간격 `1.7`~`1.8`
- 한글 가독성을 위해 시스템 폰트 우선: `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", "Malgun Gothic", sans-serif`
- 한글 줄바꿈: `word-break: keep-all; overflow-wrap: break-word;`
- 코드는 고정폭 폰트, 코드 블록은 가로 스크롤(`overflow-x: auto`)

### 깔끔한 레이아웃
- 장식은 최소화하고 여백으로 구분합니다. 그림자·그라데이션 남용 금지
- 강조색은 한 가지만 사용(링크, 태그, 포커스 표시)
- 이미지는 `max-width: 100%; height: auto;`

### 다크 모드
- 모든 색상은 `:root`의 CSS 변수로 정의합니다(`--bg`, `--text`, `--text-muted`, `--accent`, `--border`, `--code-bg` 등). 컴포넌트에 색상 값을 직접 쓰지 않습니다.
- 다크 테마는 `[data-theme="dark"]` 선택자로 변수만 덮어씁니다.
- 초기 테마 결정 순서: `localStorage`에 저장된 값 → 없으면 `prefers-color-scheme` 시스템 설정
- 페이지 깜빡임(FOUC)을 막기 위해 테마 설정 스크립트는 `<head>` 안에 인라인으로 최대한 먼저 실행합니다.
- 헤더에 테마 토글 버튼을 두고, `aria-label`을 붙입니다.
- 다크 모드 배경은 순수 검정(`#000`) 대신 약간 밝은 색(예: `#121212`~`#1a1a1a`), 글자는 순수 흰색 대신 `#e6e6e6` 정도로 눈부심을 줄입니다.

### 모바일 대응
- 모바일 우선(mobile-first)으로 작성하고 `min-width` 미디어 쿼리로 확장합니다.
- `<meta name="viewport" content="width=device-width, initial-scale=1">` 필수
- 화면 좌우 여백은 최소 `16px`~`20px`
- 터치 대상(버튼, 링크)은 최소 `44px × 44px`
- 표와 코드 블록은 화면을 넘치면 가로 스크롤되도록 감쌉니다.

### 접근성
- 시맨틱 태그 사용: `<header>`, `<main>`, `<article>`, `<nav>`, `<footer>`, `<time>`
- 텍스트 대비율은 라이트/다크 모두 WCAG AA(4.5:1) 이상
- 키보드 포커스 표시(`:focus-visible`)를 지우지 않습니다.
- `prefers-reduced-motion`을 존중해 전환 애니메이션을 끕니다.

## 코딩 규칙

- JavaScript는 ES 모듈(`<script type="module">`)과 `const`/`let`, `async/await`를 사용합니다. 전역 변수를 만들지 않습니다.
- 마크다운 파일은 `fetch()`로 읽습니다. 로딩 실패나 없는 글(잘못된 slug)은 사용자에게 안내 메시지를 보여줍니다.
- `innerHTML`에는 이스케이프를 거친 변환 결과만 넣습니다.
- CSS 클래스 이름은 소문자-하이픈(`post-list`, `post-meta`) 형식으로 씁니다.
- 주석과 사용자에게 보이는 문구는 한국어로 작성합니다.

## 로컬에서 실행하기

`fetch()`는 `file://`에서 동작하지 않으므로 반드시 로컬 서버로 엽니다.

```powershell
python -m http.server 8000
```

그다음 브라우저에서 `http://localhost:8000` 을 엽니다. (VS Code의 Live Server 확장을 써도 됩니다.)

## 확인 체크리스트

변경 후에는 다음을 확인합니다.

- [ ] 글 목록과 글 상세 페이지가 정상적으로 열린다
- [ ] 라이트/다크 모드 전환이 되고, 새로고침해도 유지된다
- [ ] 모바일 폭(375px)에서 가로 스크롤 없이 읽힌다 (코드 블록·표 제외)
- [ ] 브라우저 콘솔에 에러가 없다
