// logic.js 확인용 테스트 (Node 14: logic.js를 임시 .mjs로 복사해 import)
// 실행: node apps/merge-tiles/tests/logic.test.mjs
import { readFileSync, writeFileSync, unlinkSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';
import { tmpdir } from 'os';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '..', 'logic.js'), 'utf8');
const tmp = join(tmpdir(), 'yunseul-logic-' + process.pid + '.mjs');
writeFileSync(tmp, src);
const L = await import(pathToFileURL(tmp).href);
unlinkSync(tmp);

let fail = 0;
let pass = 0;
function eq(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) pass++;
  else {
    fail++;
    console.log('실패:', name, '\n  결과:', a, '\n  기대:', e);
  }
}

const row = (r) => [r, [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
const left = (r) => L.move(row(r), 'left');

eq('[2,2,2,2]', [left([2, 2, 2, 2]).board[0], left([2, 2, 2, 2]).gained], [[4, 4, 0, 0], 8]);
eq('[2,2,4,0]', [left([2, 2, 4, 0]).board[0], left([2, 2, 4, 0]).gained], [[4, 4, 0, 0], 4]);
eq('[4,0,4,4]', left([4, 0, 4, 4]).board[0], [8, 4, 0, 0]);
eq('[4,0,0,4]', left([4, 0, 0, 4]).board[0], [8, 0, 0, 0]);
eq('[2,4,2,4] 이동 없음', left([2, 4, 2, 4]).moved, false);
eq('[0,0,0,2]', left([0, 0, 0, 2]).board[0], [2, 0, 0, 0]);
eq('[2,2,2,0]', left([2, 2, 2, 0]).board[0], [4, 2, 0, 0]);
eq('[8,8,4,4]', [left([8, 8, 4, 4]).board[0], left([8, 8, 4, 4]).gained], [[16, 8, 0, 0], 24]);
eq('오른쪽 [2,2,2,2]', L.move(row([2, 2, 2, 2]), 'right').board[0], [0, 0, 4, 4]);

const col = [[2, 0, 0, 0], [2, 0, 0, 0], [4, 0, 0, 0], [0, 0, 0, 0]];
eq('위', L.move(col, 'up').board.map((r) => r[0]), [4, 4, 0, 0]);
eq('아래', L.move(col, 'down').board.map((r) => r[0]), [0, 0, 4, 4]);
eq('합치기 좌표(아래)', L.move(col, 'down').merges, [{ to: [2, 0], value: 4 }]);

const orig = row([2, 2, 2, 2]);
const copy = JSON.stringify(orig);
L.move(orig, 'left');
L.addRandomTile(orig, () => 0.5);
eq('입력 보드 불변', JSON.stringify(orig), copy);

// 이동이 없으면 새 돌이 생기지 않음 (main.js는 moved=false면 addRandomTile을 호출하지 않음)
const still = [[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [0, 0, 0, 0]];
eq('이동 없음 moved=false', L.move(still, 'left').moved, false);

// 새 돌 생성 (rng 주입)
const seq = (...vals) => { let i = 0; return () => vals[i++]; };
const empty = L.emptyBoard();
eq('rng 0.89 → 2', L.addRandomTile(empty, seq(0, 0.89))[0][0], 2);
eq('rng 0.9 → 4', L.addRandomTile(empty, seq(0, 0.9))[0][0], 4);
const oneEmpty = [[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 0]];
eq('빈 칸에만 생성', L.addRandomTile(oneEmpty, seq(0.99, 0))[3][3], 2);
const full = [[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]];
eq('꽉 찬 보드 그대로', L.addRandomTile(full, () => 0), full);
eq('newGame 돌 2개', L.newGame(Math.random).flat().filter((v) => v).length, 2);

// 게임 오버 판정
eq('꽉 차고 합칠 곳 없음 → 오버', L.canMove(full), false);
const fullMergeable = [[2, 2, 4, 8], [4, 8, 16, 32], [8, 16, 32, 64], [16, 32, 64, 128]];
eq('꽉 찼지만 합칠 수 있음', L.canMove(fullMergeable), true);
eq('빈 칸 있음', L.canMove(oneEmpty), true);

// 마일스톤
eq('마일스톤 64', L.checkMilestones(row([64, 0, 0, 0]), []), [64]);
eq('마일스톤 중복 없음', L.checkMilestones(row([256, 0, 0, 0]), [64]), [256]);
eq('마일스톤 1024', L.checkMilestones(row([1024, 0, 0, 0]), [64, 256]), [1024]);

// 저장 형식 검사
eq('유효 보드', L.isValidBoard(full), true);
eq('5×5 거부', L.isValidBoard(Array(5).fill([0, 0, 0, 0, 0])), false);
eq('3 거부', L.isValidBoard(row([3, 0, 0, 0])), false);
eq('1 거부', L.isValidBoard(row([1, 0, 0, 0])), false);
eq('문자 거부', L.isValidBoard(row(['2', 0, 0, 0])), false);

console.log(`통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
