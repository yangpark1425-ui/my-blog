// 글 상단의 프런트매터(--- 사이의 메타데이터)를 읽습니다.
//
// ---
// title: 글 제목
// date: 2026-12-02
// tags: [일상, 개발]
// ---

const FRONTMATTER_RE = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;

function parseValue(raw) {
  const value = raw.trim();

  // [a, b, c] 형태의 배열
  if (value.startsWith('[') && value.endsWith(']')) {
    return value
      .slice(1, -1)
      .split(',')
      .map((item) => unquote(item.trim()))
      .filter(Boolean);
  }

  return unquote(value);
}

function unquote(value) {
  const quoted = /^(['"])(.*)\1$/.exec(value);
  return quoted ? quoted[2] : value;
}

/**
 * @param {string} text 마크다운 파일 전체 내용
 * @returns {{ data: Record<string, string | string[]>, body: string }}
 */
export function parseFrontmatter(text) {
  // BOM 제거, 줄바꿈 통일(Windows의 \r\n 대응)
  const source = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const match = FRONTMATTER_RE.exec(source);
  if (!match) return { data: {}, body: source };

  const data = {};
  for (const line of match[1].split('\n')) {
    const pair = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (pair) data[pair[1]] = parseValue(pair[2]);
  }

  return { data, body: source.slice(match[0].length) };
}
