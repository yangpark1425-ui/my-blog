// 글 맨 위 --- 사이의 메타데이터(프런트매터)를 읽습니다.
//   title: 글 제목
//   tags: [일상, 개발]

const BLOCK = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;

function unquote(value) {
  const m = /^(['"])(.*)\1$/.exec(value);
  return m ? m[2] : value;
}

function parseValue(raw) {
  const value = raw.trim();
  if (value.startsWith('[') && value.endsWith(']')) {
    return value
      .slice(1, -1)
      .split(',')
      .map((item) => unquote(item.trim()))
      .filter(Boolean);
  }
  return unquote(value);
}

/**
 * @param {string} text 마크다운 파일 전체
 * @returns {{ data: Record<string, string | string[]>, body: string }}
 */
export function parseFrontmatter(text) {
  const source = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const match = BLOCK.exec(source);
  if (!match) return { data: {}, body: source };

  const data = {};
  for (const line of match[1].split('\n')) {
    const pair = /^([\w-]+)\s*:\s*(.*)$/.exec(line);
    if (pair) data[pair[1]] = parseValue(pair[2]);
  }
  return { data, body: source.slice(match[0].length) };
}
