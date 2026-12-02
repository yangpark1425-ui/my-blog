// 마크다운 → HTML 변환기 (외부 라이브러리 없음)
//
// 지원: 제목, 문단, 줄바꿈, 굵게/기울임/취소선, 인라인 코드, 링크, 이미지,
//       목록(중첩), 인용문, 수평선, 코드 블록, 표
// 보안: 텍스트는 모두 이스케이프하고, 안전하지 않은 주소(javascript: 등)는 링크로 만들지 않습니다.

const RE = {
  fence: /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)/,
  heading: /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/,
  hr: /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/,
  quote: /^ {0,3}> ?(.*)$/,
  list: /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/,
  tableSep: /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/,
  // 문단 중간에서는 비순서 목록과 '1.'로 시작하는 목록만 새 블록으로 인정 (예: "2026. 12월" 같은 문장 보호)
  listInterrupt: /^\s{0,3}([-*+]|1[.)])\s+/,
};

// ===== 유틸 =====
function escapeHTML(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const isBlank = (line) => line === undefined || line.trim() === '';
const indentOf = (space) => space.replace(/\t/g, '    ').length;

/** http(s), mailto, 상대 경로, #앵커만 허용 */
function safeUrl(url) {
  const value = url.trim();
  if (/^(https?:|mailto:)/i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
  return value;
}

function isTableStart(lines, i) {
  const next = lines[i + 1];
  return lines[i].includes('|') && next !== undefined && next.includes('-') && RE.tableSep.test(next);
}

function startsBlock(lines, i) {
  const line = lines[i];
  return (
    RE.fence.test(line) ||
    RE.heading.test(line) ||
    RE.hr.test(line) ||
    RE.quote.test(line) ||
    RE.listInterrupt.test(line) ||
    isTableStart(lines, i)
  );
}

// ===== 인라인 =====
function inline(src) {
  // 코드·링크·이미지는 완성된 HTML로 바꿔 보관해 두고, 나머지만 이스케이프·강조 처리
  const saved = [];
  const keep = (html) => `\u0000${saved.push(html) - 1}\u0000`;

  let s = String(src).replace(/\u0000/g, '');

  s = s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, code) => keep(`<code>${escapeHTML(code.trim())}</code>`));

  s = s.replace(/!\[([^\]]*)\]\(\s*(\S+?)(?:\s+"([^"]*)")?\s*\)/g, (match, alt, url, title) => {
    const safe = safeUrl(url);
    if (!safe) return keep(escapeHTML(match));
    const t = title ? ` title="${escapeHTML(title)}"` : '';
    return keep(`<img src="${escapeHTML(safe)}" alt="${escapeHTML(alt)}"${t} loading="lazy">`);
  });

  s = s.replace(/\[([^\]]+)\]\(\s*(\S+?)(?:\s+"([^"]*)")?\s*\)/g, (match, text, url, title) => {
    const safe = safeUrl(url);
    if (!safe) return keep(escapeHTML(match));
    const t = title ? ` title="${escapeHTML(title)}"` : '';
    const ext = /^https?:/i.test(safe) ? ' target="_blank" rel="noopener noreferrer"' : '';
    return keep(`<a href="${escapeHTML(safe)}"${t}${ext}>${inline(text)}</a>`);
  });

  s = escapeHTML(s)
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w])__(?=\S)([\s\S]*?\S)__(?!\w)/g, '$1<strong>$2</strong>')
    .replace(/\*(?=\S)([\s\S]*?\S)\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_(?=\S)([\s\S]*?\S)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');

  return s.replace(/\u0000(\d+)\u0000/g, (_, n) => saved[Number(n)]);
}

/** 여러 줄: 줄 끝 공백 2칸 또는 \ 는 <br> */
function inlineLines(lines) {
  return lines
    .map((line, idx) => {
      const hard = idx < lines.length - 1 && /( {2,}|\\)$/.test(line);
      const html = inline(line.replace(/( {2,}|\\)$/, '').trim());
      return hard ? `${html}<br>` : html;
    })
    .join('\n');
}

// ===== 블록 =====
function fenceBlock(lines, i) {
  const [, fence, lang] = RE.fence.exec(lines[i]);
  const close = new RegExp(`^ {0,3}\\${fence[0]}{${fence.length},}\\s*$`);
  const code = [];
  for (i++; i < lines.length && !close.test(lines[i]); i++) code.push(lines[i]);
  const cls = lang ? ` class="language-${escapeHTML(lang)}"` : '';
  return { html: `<pre><code${cls}>${escapeHTML(code.join('\n'))}</code></pre>`, next: i + 1 };
}

function cells(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, '|'));
}

function tableBlock(lines, i) {
  const head = cells(lines[i]);
  const align = cells(lines[i + 1]).map((c) =>
    c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : '',
  );
  const cell = (tag, text, col) => {
    const style = align[col] ? ` style="text-align: ${align[col]}"` : '';
    return `<${tag}${style}>${inline(text ?? '')}</${tag}>`;
  };

  const rows = [];
  for (i += 2; i < lines.length && !isBlank(lines[i]) && lines[i].includes('|'); i++) {
    const row = cells(lines[i]);
    rows.push(`<tr>${head.map((_, col) => cell('td', row[col], col)).join('')}</tr>`);
  }

  const thead = `<thead><tr>${head.map((t, col) => cell('th', t, col)).join('')}</tr></thead>`;
  const tbody = rows.length ? `<tbody>${rows.join('')}</tbody>` : '';
  return { html: `<div class="table-wrap"><table>${thead}${tbody}</table></div>`, next: i };
}

function quoteBlock(lines, i) {
  const inner = [];
  for (; i < lines.length && !isBlank(lines[i]); i++) {
    const m = RE.quote.exec(lines[i]);
    // '>'만 있는 줄은 빈 줄이 되어 인용문 안 문단을 나누고, '>' 없이 이어지는 줄은 같은 인용문으로 취급
    inner.push(m ? m[1] : lines[i]);
  }
  return { html: `<blockquote>\n${toHTML(inner.join('\n'))}\n</blockquote>`, next: i };
}

function listBlock(lines, i) {
  const first = RE.list.exec(lines[i]);
  const base = indentOf(first[1]);
  const ordered = /\d/.test(first[2]);
  const start = ordered ? parseInt(first[2], 10) : 1;
  const items = [];

  while (i < lines.length) {
    const line = lines[i];

    if (isBlank(line)) {
      let j = i + 1;
      while (j < lines.length && isBlank(lines[j])) j++;
      const m = j < lines.length && RE.list.exec(lines[j]);
      if (m && indentOf(m[1]) >= base) {
        i = j;
        continue;
      }
      break;
    }

    const m = RE.list.exec(line);
    if (m) {
      const indent = indentOf(m[1]);
      if (indent >= base + 2 && items.length) {
        const nested = listBlock(lines, i);
        items[items.length - 1].children.push(nested.html);
        i = nested.next;
        continue;
      }
      if (indent < base || /\d/.test(m[2]) !== ordered) break;
      items.push({ lines: [m[3]], children: [] });
      i++;
      continue;
    }

    if (items.length && indentOf(/^\s*/.exec(line)[0]) > base) {
      items[items.length - 1].lines.push(line.trim()); // 들여쓴 줄은 앞 항목에 이어짐
      i++;
      continue;
    }
    break;
  }

  const tag = ordered ? 'ol' : 'ul';
  const startAttr = ordered && start !== 1 ? ` start="${start}"` : '';
  const body = items
    .map((it) => `<li>${inlineLines(it.lines)}${it.children.length ? `\n${it.children.join('\n')}\n` : ''}</li>`)
    .join('\n');
  return { html: `<${tag}${startAttr}>\n${body}\n</${tag}>`, next: i };
}

function paragraph(lines, i) {
  const para = [lines[i]];
  for (i++; i < lines.length && !isBlank(lines[i]) && !startsBlock(lines, i); i++) para.push(lines[i]);
  return { html: `<p>${inlineLines(para)}</p>`, next: i };
}

/**
 * 마크다운 문자열을 HTML 문자열로 바꿉니다. (DOM을 쓰지 않는 순수 함수)
 * @param {string} markdown
 * @returns {string}
 */
export function toHTML(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      i++;
      continue;
    }

    let block;
    let h;
    if (RE.fence.test(line)) block = fenceBlock(lines, i);
    else if ((h = RE.heading.exec(line))) block = { html: `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`, next: i + 1 };
    else if (RE.hr.test(line)) block = { html: '<hr>', next: i + 1 };
    else if (RE.quote.test(line)) block = quoteBlock(lines, i);
    else if (isTableStart(lines, i)) block = tableBlock(lines, i);
    else if (RE.list.test(line)) block = listBlock(lines, i);
    else block = paragraph(lines, i);

    out.push(block.html);
    i = block.next;
  }
  return out.join('\n');
}
