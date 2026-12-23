import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

const map = (o) => new Map(Object.entries(o).map(([k, itch]) => [k, { itch }]));

test('날짜 이동은 월과 연도를 넘긴다', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('2028-03-01', -1), '2028-02-29');
  assert.deepEqual(L.rangeKeys('2026-01-01', 2), ['2025-12-31', '2026-01-01']);
});

test('평균은 미기록을 빼고 0점은 포함한다', () => {
  const r = L.averageItch(map({ '2026-01-01': 0, '2026-01-03': 6 }), ['2026-01-01', '2026-01-02', '2026-01-03']);
  assert.deepEqual(r, { avg: 3, n: 2 });
  assert.equal(L.averageItch(new Map(), ['2026-01-01']).avg, null);
});

test('기록이 빠진 날에서 선이 끊긴다', () => {
  const s = L.segments(map({ '2026-01-01': 1, '2026-01-02': 0, '2026-01-04': 5 }), L.rangeKeys('2026-01-04', 4));
  assert.deepEqual(s.map((x) => x.length), [2, 1]);
});

test('달력은 요일에 맞춰 시작한다', () => {
  const c = L.monthCells(2026, 11);
  assert.equal(c.indexOf('2026-12-01'), 2);
  assert.equal(c.at(-1), '2026-12-31');
});

test('자주 먹은 음식 순으로 정렬한다', () => {
  const f = (name) => ({ name, tags: [] });
  const r = L.frequentFoods([{ date: '2026-01-01', foods: [f('우유'), f('빵')] }, { date: '2026-01-02', foods: [f('빵')] }]);
  assert.deepEqual(r.map((x) => x.name), ['빵', '우유']);
});

test('이름 없는 음식 사진은 자주 먹은 음식에서 뺀다', () => {
  assert.deepEqual(L.frequentFoods([{ date: '2026-01-01', foods: [{ name: '', tags: [], photo: 'a' }] }]), []);
});

test('잘못된 백업을 거부한다', () => {
  const ok = { app: 'atopy-log', version: 1, days: [L.emptyDay('2026-01-01')], photos: [] };
  assert.equal(L.validateBackup(ok), ok);
  assert.throws(() => L.validateBackup(null));
  assert.throws(() => L.validateBackup({ ...ok, days: [L.emptyDay('2026-02-31')] }));
  assert.throws(() => L.validateBackup({ ...ok, days: [{ ...L.emptyDay('2026-01-01'), itch: 99 }] }));
});
