// 마크다운 → HTML 변환기 (외부 라이브러리 없이 직접 구현)
//
// 지원: 제목, 문단, 줄바꿈, 굵게/기울임/취소선, 인라인 코드, 링크, 이미지,
//       순서/비순서 목록(중첩), 인용문, 수평선, 코드 블록, 표
//
// 보안: 모든 텍스트는 HTML 이스케이프 후 변환하며, 안전하지 않은 링크 주소
//       (javascript: 등)는 링크로 만들지 않습니다.

// ===== 정규식 =====
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)/;
const HEADING_RE = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const HR_RE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE_RE = /^ {0,3}> ?(.*)$/;
const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_SEP_RE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

// ===== 유틸 =====
function escapeHTML(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isBlank(line) {
  return line === undefined || line.trim() === '';
}

function indentOf(text) {
  return text.replace(/\t/g, '    ').length;
}

/** 링크·이미지 주소 검사: http(s), mailto, 상대 경로, #앵커만 허용 */
function safeUrl(url) {
  const value = url.trim();
  if (/^(https?:|mailto:)/i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null; // javascript:, data: 등 차단
  return value;
}

function isTableStart(lines, i) {
  return lines[i].includes('|') && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1]) && lines[i + 1].includes('-');
}

function isBlockStart(line) {
  return (
    FENCE_RE.test(line) ||
    HEADING_RE.test(line) ||
    HR_RE.test(line) ||
    QUOTE_RE.test(line) ||
    /^\s{0,3}([-*+]|1[.)])\s+/.test(line) // 문단 중간에서는 비순서 목록과 '1.'로 시작하는 목록만 인정
  );
}

// ===== 인라인 =====
function inline(src) {
  const tokens = [];
  const hold = (html) => `\u0000${tokens.push(html) - 1}\u0000`;

  let s = src.replace(/\u0000/g, '');

  // 1) 인라인 코드: 내부는 문법 해석 안 함
  s = s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, code) => hold(`<code>${escapeHTML(code.trim())}</code>`));

  // 2) 이미지 ![대체 텍스트](주소 "제목")
  s = s.replace(/!\[([^\]]*)\]\(\s*(\S+?)(?:\s+"([^"]*)")?\s*\)/g, (match, alt, url, title) => {
    const safe = safeUrl(url);
    if (!safe) return hold(escapeHTML(match));
    const titleAttr = title ? ` title="${escapeHTML(title)}"` : '';
    return hold(`<img src="${escapeHTML(safe)}" alt="${escapeHTML(alt)}"${titleAttr} loading="lazy">`);
  });

  // 3) 링크 [텍스트](주소 "제목")
  s = s.replace(/\[([^\]]+)\]\(\s*(\S+?)(?:\s+"([^"]*)")?\s*\)/g, (match, text, url, title) => {
    const safe = safeUrl(url);
    if (!safe) return hold(escapeHTML(match));
    const titleAttr = title ? ` title="${escapeHTML(title)}"` : '';
    const external = /^https?:/i.test(safe) ? ' target="_blank" rel="noopener noreferrer"' : '';
    return hold(`<a href="${escapeHTML(safe)}"${titleAttr}${external}>${inline(text)}</a>`);
  });

  // 4) 나머지 텍스트 이스케이프
  s = escapeHTML(s);

  // 5) 강조
  s = s
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w])__(?=\S)([\s\S]*?\S)__(?!\w)/g, '$1<strong>$2</strong>')
    .replace(/\*(?=\S)([\s\S]*?\S)\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_(?=\S)([\s\S]*?\S)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');

  // 6) 보관해 둔 조각 되돌리기
  return s.replace(/\u0000(\d+)\u0000/g, (_, index) => tokens[Number(index)]);
}

/** 여러 줄 텍스트: 줄 끝 공백 2개 또는 \ 는 <br> */
function inlineLines(lines) {
  return lines
    .map((line, index) => {
      const last = index === lines.length - 1;
      const hardBreak = !last && /( {2,}|\\)$/.test(line);
      const text = inline(line.replace(/( {2,}|\\)$/, '').trim());
      return hardBreak ? `${text}<br>` : text;
    })
    .join('\n');
}

// ===== 블록 =====
function parseFence(lines, i) {
  const [, fence, lang] = FENCE_RE.exec(lines[i]);
  const closeRe = new RegExp(`^ {0,3}${fence[0] === '`' ? '`' : '~'}{${fence.length},}\\s*$`);
  const code = [];
  i++;
  while (i < lines.length && !closeRe.test(lines[i])) {
    code.push(lines[i]);
    i++;
  }
  const langAttr = lang ? ` class="language-${escapeHTML(lang)}"` : '';
  return { html: `<pre><code${langAttr}>${escapeHTML(code.join('\n'))}</code></pre>`, next: i + 1 };
}

function splitRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

function parseTable(lines, i) {
  const header = splitRow(lines[i]);
  const aligns = splitRow(lines[i + 1]).map((cell) => {
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    if (left) return 'left';
    return '';
  });
  const cellTag = (tag, text, col) => {
    const align = aligns[col] ? ` style="text-align: ${aligns[col]}"` : '';
    return `<${tag}${align}>${inline(text ?? '')}</${tag}>`;
  };

  const rows = [];
  i += 2;
  while (i < lines.length && !isBlank(lines[i]) && lines[i].includes('|')) {
    const cells = splitRow(lines[i]);
    rows.push(`<tr>${header.map((_, col) => cellTag('td', cells[col], col)).join('')}</tr>`);
    i++;
  }

  const thead = `<thead><tr>${header.map((text, col) => cellTag('th', text, col)).join('')}</tr></thead>`;
  const tbody = rows.length ? `<tbody>${rows.join('')}</tbody>` : '';
  return { html: `<div class="table-wrap"><table>${thead}${tbody}</table></div>`, next: i };
}

function parseQuote(lines, i) {
  const inner = [];
  while (i < lines.length && !isBlank(lines[i])) {
    const m = QUOTE_RE.exec(lines[i]);
    // '>' 없이 이어지는 줄은 같은 인용문 문단으로 취급
    inner.push(m ? m[1] : lines[i]);
    i++;
  }
  return { html: `<blockquote>\n${toHTML(inner.join('\n'))}\n</blockquote>`, next: i };
}

function parseList(lines, i) {
  const first = LIST_RE.exec(lines[i]);
  const baseIndent = indentOf(first[1]);
  const ordered = /\d/.test(first[2]);
  const startNumber = ordered ? parseInt(first[2], 10) : 1;
  const items = [];

  while (i < lines.length) {
    const line = lines[i];

    if (isBlank(line)) {
      // 빈 줄 다음에도 목록이 이어지면 계속
      let j = i + 1;
      while (j < lines.length && isBlank(lines[j])) j++;
      const nextItem = j < lines.length && LIST_RE.exec(lines[j]);
      if (nextItem && indentOf(nextItem[1]) >= baseIndent) {
        i = j;
        continue;
      }
      break;
    }

    const m = LIST_RE.exec(line);
    if (m) {
      const indent = indentOf(m[1]);
      if (indent >= baseIndent + 2 && items.length) {
        // 중첩 목록
        const nested = parseList(lines, i);
        items[items.length - 1].children.push(nested.html);
        i = nested.next;
        continue;
      }
      if (indent < baseIndent) break;
      if (/\d/.test(m[2]) !== ordered) break; // 목록 종류가 바뀌면 새 목록
      items.push({ lines: [m[3]], children: [] });
      i++;
      continue;
    }

    // 들여쓴 줄은 직전 항목의 이어지는 내용
    if (items.length && indentOf(/^\s*/.exec(line)[0]) > baseIndent) {
      items[items.length - 1].lines.push(line.trim());
      i++;
      continue;
    }

    break;
  }

  const tag = ordered ? 'ol' : 'ul';
  const startAttr = ordered && startNumber !== 1 ? ` start="${startNumber}"` : '';
  const body = items
    .map((item) => {
      const children = item.children.length ? `\n${item.children.join('\n')}\n` : '';
      return `<li>${inlineLines(item.lines)}${children}</li>`;
    })
    .join('\n');

  return { html: `<${tag}${startAttr}>\n${body}\n</${tag}>`, next: i };
}

function parseParagraph(lines, i) {
  const para = [lines[i]];
  i++;
  while (i < lines.length && !isBlank(lines[i]) && !isBlockStart(lines[i]) && !isTableStart(lines, i)) {
    para.push(lines[i]);
    i++;
  }
  return { html: `<p>${inlineLines(para)}</p>`, next: i };
}

/**
 * 마크다운 문자열을 HTML 문자열로 변환합니다. (DOM을 쓰지 않는 순수 함수)
 * @param {string} markdown
 * @returns {string}
 */
export function toHTML(markdown) {
  const lines = String(markdown ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (isBlank(line)) {
      i++;
      continue;
    }

    let block;
    let heading;

    if (FENCE_RE.test(line)) {
      block = parseFence(lines, i);
    } else if ((heading = HEADING_RE.exec(line))) {
      const level = heading[1].length;
      block = { html: `<h${level}>${inline(heading[2])}</h${level}>`, next: i + 1 };
    } else if (HR_RE.test(line)) {
      block = { html: '<hr>', next: i + 1 };
    } else if (QUOTE_RE.test(line)) {
      block = parseQuote(lines, i);
    } else if (isTableStart(lines, i)) {
      block = parseTable(lines, i);
    } else if (LIST_RE.test(line)) {
      block = parseList(lines, i);
    } else {
      block = parseParagraph(lines, i);
    }

    out.push(block.html);
    i = block.next;
  }

  return out.join('\n');
}
