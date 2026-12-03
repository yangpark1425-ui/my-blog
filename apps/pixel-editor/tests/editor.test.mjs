// editor.js · storage.js 순수 함수 테스트
// 실행: node apps/pixel-editor/tests/editor.test.mjs
// Node 14에서는 package.json이 없어 .js가 CommonJS로 해석되므로,
// 두 파일을 임시 폴더에 .mjs로 복사한 뒤 동적 import 한다.
import { readFileSync, writeFileSync, unlinkSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';
import { tmpdir } from 'os';

const here = dirname(fileURLToPath(import.meta.url));
async function load(name) {
  const src = readFileSync(join(here, '..', name), 'utf8');
  const tmp = join(tmpdir(), 'kokkok-' + name.replace('.js', '') + '-' + process.pid + '.mjs');
  writeFileSync(tmp, src);
  try {
    return await import(pathToFileURL(tmp).href);
  } finally {
    unlinkSync(tmp);
  }
}
const E = await load('editor.js');
const S = await load('storage.js');

let pass = 0;
let fail = 0;
function eq(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) pass++;
  else {
    fail++;
    console.log('실패:', name, '\n  결과:', a, '\n  기대:', e);
  }
}
function ok(name, cond) {
  eq(name, !!cond, true);
}
const idx = (x, y) => y * 16 + x;
// 이웃 칸끼리 8방향으로 이어지는지(빈 칸 없음)
function connected(cells) {
  for (let i = 1; i < cells.length; i++) {
    const [ax, ay] = cells[i - 1];
    const [bx, by] = cells[i];
    if (Math.max(Math.abs(ax - bx), Math.abs(ay - by)) !== 1) return false;
  }
  return true;
}

// ── lineCells ──
{
  const d = E.lineCells(0, 0, 15, 15);
  eq('대각선 16칸', d.length, 16);
  eq('대각선 양 끝', [d[0], d[15]], [[0, 0], [15, 15]]);
  ok('대각선 연결', connected(d));
  const g = E.lineCells(0, 0, 15, 3);
  eq('완만한 선 칸 수', g.length, 16);
  eq('완만한 선 양 끝', [g[0], g[g.length - 1]], [[0, 0], [15, 3]]);
  ok('완만한 선 연결', connected(g));
  const r = E.lineCells(10, 12, 2, 1);
  eq('역방향 양 끝', [r[0], r[r.length - 1]], [[10, 12], [2, 1]]);
  ok('역방향 연결', connected(r));
  eq('한 점', E.lineCells(5, 5, 5, 5), [[5, 5]]);
  eq('세로선', E.lineCells(3, 0, 3, 3), [[3, 0], [3, 1], [3, 2], [3, 3]]);
}

// ── setPixel / paintLine ──
{
  const blank = E.createBlank();
  eq('빈 화판 길이', blank.length, 256);
  const p = E.setPixel(blank, 2, 3, '#ff0000');
  eq('setPixel 칠함', p[idx(2, 3)], '#ff0000');
  eq('setPixel 원본 유지', blank[idx(2, 3)], null);
  ok('setPixel 같은 값 → 원본', E.setPixel(p, 2, 3, '#ff0000') === p);
  ok('setPixel 범위 밖 → 원본', E.setPixel(p, 16, 0, '#ff0000') === p);
  const line = E.paintLine(blank, -3, 0, 18, 0, '#00ff00');
  eq('paintLine 범위 밖 무시, 0행 전부', line.slice(0, 16).every((v) => v === '#00ff00'), true);
  eq('paintLine 다른 행 그대로', line.slice(16).every((v) => v === null), true);
  eq('paintLine 원본 유지', blank.every((v) => v === null), true);
  ok('paintLine 완전히 밖 → 원본', E.paintLine(blank, -5, -5, -1, -9, '#00ff00') === blank);
  const erased = E.paintLine(line, 0, 0, 3, 0, null);
  eq('지우개(null)', erased.slice(0, 5), [null, null, null, null, '#00ff00']);
  eq('pickColor', [E.pickColor(line, 4, 0), E.pickColor(line, 4, 1), E.pickColor(line, -1, 0)], ['#00ff00', null, null]);
}

// ── floodFill ──
{
  // 2..6 사각 테두리
  let box = E.createBlank();
  for (let i = 2; i <= 6; i++) {
    box = E.setPixel(box, i, 2, '#000000');
    box = E.setPixel(box, i, 6, '#000000');
    box = E.setPixel(box, 2, i, '#000000');
    box = E.setPixel(box, 6, i, '#000000');
  }
  const snapshot = box.slice();
  const inner = E.floodFill(box, 4, 4, '#ff0000');
  let innerCount = 0;
  for (let i = 0; i < 256; i++) if (inner[i] === '#ff0000') innerCount++;
  eq('닫힌 영역 안쪽만 9칸', innerCount, 9);
  eq('바깥은 투명 유지', inner[idx(0, 0)], null);
  eq('floodFill 원본 유지', box, snapshot);
  const outer = E.floodFill(box, 0, 0, '#0000ff');
  eq('바깥 투명 영역 채우기', [outer[idx(0, 0)], outer[idx(15, 15)], outer[idx(4, 4)]], ['#0000ff', '#0000ff', null]);
  ok('같은 색 채우기 → 원본', E.floodFill(box, 2, 2, '#000000') === box);
  ok('범위 밖 채우기 → 원본', E.floodFill(box, 20, 2, '#123456') === box);

  // 대각선 벽: (i, i) 대각선만 칠함 → 왼쪽 아래 영역에서 채워도 오른쪽 위로 새지 않음
  let diag = E.createBlank();
  for (let i = 0; i < 16; i++) diag = E.setPixel(diag, i, i, '#000000');
  const filled = E.floodFill(diag, 0, 15, '#ff0000');
  eq('대각선 틈으로 새지 않음', [filled[idx(0, 15)], filled[idx(2, 1)], filled[idx(15, 0)], filled[idx(1, 2)]], ["#ff0000", null, null, "#ff0000"]);
  let lower = 0;
  for (let i = 0; i < 256; i++) if (filled[i] === '#ff0000') lower++;
  eq('대각선 아래쪽만 120칸', lower, 120);

  const colored = E.floodFill(outer, 0, 0, null);
  eq('칠한 영역을 투명으로', colored[idx(0, 0)], null);
}

// ── 실행 취소 / 다시 실행 ──
{
  const a = E.createBlank();
  const b = E.setPixel(a, 0, 0, '#111111');
  const c = E.setPixel(b, 1, 0, '#222222');
  let h = E.createHistory();
  h = E.pushHistory(h, a);
  h = E.pushHistory(h, b);
  eq('past 2단계', h.past.length, 2);
  const u1 = E.undo(h, c);
  ok('undo → b', E.isSame(u1.pixels, b));
  const u2 = E.undo(u1.hist, u1.pixels);
  ok('undo → a', E.isSame(u2.pixels, a));
  eq('더 이상 undo 없음', E.undo(u2.hist, u2.pixels), null);
  const r1 = E.redo(u2.hist, u2.pixels);
  ok('redo → b', E.isSame(r1.pixels, b));
  const r2 = E.redo(r1.hist, r1.pixels);
  ok('redo → c', E.isSame(r2.pixels, c));
  eq('더 이상 redo 없음', E.redo(r2.hist, r2.pixels), null);
  // 새 동작 후 future 비움
  const h2 = E.pushHistory(u1.hist, u1.pixels);
  eq('새 동작 후 future 비움', h2.future.length, 0);
  eq('pushHistory 원본 hist 유지', u1.hist.future.length, 1);

  // 100단계 제한
  let big = E.createHistory();
  let cur = E.createBlank();
  for (let i = 0; i < 120; i++) {
    big = E.pushHistory(big, cur);
    cur = E.setPixel(cur, i % 16, Math.floor(i / 16), '#abcdef');
  }
  eq('100단계로 제한', big.past.length, 100);
  // 가장 오래 남은 스냅샷 = 20번째 동작 전 상태(칠한 칸 20개)
  eq('오래된 것부터 버림', big.past[0].filter((v) => v !== null).length, 20);
  let undos = 0;
  let st = { hist: big, pixels: cur };
  for (;;) {
    const n = E.undo(st.hist, st.pixels);
    if (!n) break;
    st = n;
    undos++;
  }
  eq('실행 취소 100번 가능', undos, 100);
  eq('isSame 다름', E.isSame(E.createBlank(), cur), false);
}

// ── 저장값 검증 ──
{
  const px = E.createBlank();
  px[0] = '#E53B44';
  const good = { v: 1, pixels: px, color: '#2F6FD6', grid: false, scale: 32, bg: 'white' };
  const parsed = S.parseSaved(JSON.stringify(good));
  eq('정상 값 + 소문자 정규화', [parsed.pixels[0], parsed.color, parsed.grid, parsed.scale, parsed.bg], ['#e53b44', '#2f6fd6', false, 32, 'white']);
  eq('깨진 JSON', S.parseSaved('{"v":1,"pixels":['), null);
  eq('빈 값', S.parseSaved(null), null);
  eq('길이 255', S.parseSaved(JSON.stringify({ ...good, pixels: px.slice(0, 255) })), null);
  const bad = px.slice();
  bad[5] = 'red';
  eq('잘못된 색 "red"', S.parseSaved(JSON.stringify({ ...good, pixels: bad })), null);
  const bad2 = px.slice();
  bad2[5] = '#12345';
  eq('잘못된 색 "#12345"', S.parseSaved(JSON.stringify({ ...good, pixels: bad2 })), null);
  eq('버전 불일치 v:2', S.parseSaved(JSON.stringify({ ...good, v: 2 })), null);
  eq('배열 최상위', S.parseSaved('[]'), null);
  const loose = S.parseSaved(JSON.stringify({ v: 1, pixels: px, color: 'blue', grid: 'yes', scale: 7, bg: 'black' }));
  eq('항목별 기본값 대체', [loose.color, loose.grid, loose.scale, loose.bg], ['#000000', true, 16, 'transparent']);
  const round = S.parseSaved(S.serialize({ pixels: parsed.pixels, color: '#2f6fd6', grid: true, scale: 8, bg: 'transparent' }));
  eq('serialize 왕복', [round.pixels[0], round.scale, round.grid], ['#e53b44', 8, true]);
}

// ── Review 추가 경계 사례 ──
{
  // 가운데에서 테두리 모든 칸으로 그은 선: 양 끝 포함, 끊김 없음, 칸 수 = max(|dx|,|dy|)+1
  let allOk = true;
  for (let t = 0; t < 16; t++) {
    for (const [x1, y1] of [[t, 0], [t, 15], [0, t], [15, t]]) {
      const cs = E.lineCells(7, 8, x1, y1);
      const n = Math.max(Math.abs(x1 - 7), Math.abs(y1 - 8)) + 1;
      const first = cs[0];
      const last = cs[cs.length - 1];
      if (cs.length !== n || !connected(cs) || first[0] !== 7 || first[1] !== 8 || last[0] !== x1 || last[1] !== y1) allOk = false;
    }
  }
  ok('모든 방향 선분 연결·양 끝 포함', allOk);
  const steep = E.lineCells(2, 0, 4, 15);
  eq('가파른 선 칸 수', steep.length, 16);
  ok('가파른 선 연결', connected(steep));

  // 대각선 틈이 있는 마름모 테두리: 안쪽 채우기가 밖으로 새지 않음
  let dia = E.createBlank();
  const ring = [[7, 3], [8, 4], [9, 5], [10, 6], [9, 7], [8, 8], [7, 9], [6, 8], [5, 7], [4, 6], [5, 5], [6, 4]];
  for (const [x, y] of ring) dia = E.setPixel(dia, x, y, '#000000');
  const df = E.floodFill(dia, 7, 6, '#ff0000');
  let cnt = 0;
  for (let i = 0; i < 256; i++) if (df[i] === '#ff0000') cnt++;
  eq('마름모 안쪽만 채움(대각선 틈 차단)', [cnt, df[idx(0, 0)]], [13, null]);

  // undo/redo가 입력 hist를 바꾸지 않음
  const a = E.createBlank();
  const b = E.setPixel(a, 3, 3, '#123456');
  const h = E.pushHistory(E.createHistory(), a);
  const hs = JSON.stringify(h);
  const u = E.undo(h, b);
  eq('undo 입력 hist 불변', JSON.stringify(h), hs);
  const us = JSON.stringify(u.hist);
  E.redo(u.hist, u.pixels);
  eq('redo 입력 hist 불변', JSON.stringify(u.hist), us);
  eq('pushHistory 입력 불변', h.past.length, 1);

  // 같은 색 채우기는 기록 대상이 아님(isSame으로 판정)
  ok('같은 색 채우기 → isSame', E.isSame(b, E.floodFill(b, 3, 3, '#123456')));
  // 투명 영역을 투명으로 채우기 → 원본
  ok('투명→투명 채우기 → 원본', E.floodFill(a, 0, 0, null) === a);

  // 저장값 추가
  eq('v 문자열 "1"', S.parseSaved(JSON.stringify({ v: '1', pixels: a })), null);
  eq('pixels 없음', S.parseSaved(JSON.stringify({ v: 1 })), null);
  eq('JSON null', S.parseSaved('null'), null);
  const withNum = a.slice();
  withNum[0] = 0;
  eq('칸 값 숫자 0', S.parseSaved(JSON.stringify({ v: 1, pixels: withNum })), null);
  eq('길이 257', S.parseSaved(JSON.stringify({ v: 1, pixels: a.concat([null]) })), null);
}

console.log(`통과 ${pass}개, 실패 ${fail}개`);
if (fail) process.exit(1);
