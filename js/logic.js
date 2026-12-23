// 화면과 무관한 계산. 날짜는 모두 현지 시간 기준 'YYYY-MM-DD' 문자열이다.
export function toKey(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export function rangeKeys(end, count) {
  return Array.from({ length: count }, (_, i) => addDays(end, i - count + 1));
}

export function emptyDay(date) {
  return { date, itch: null, sleep: null, care: [], factors: [], foods: [], memo: '' };
}

export function isEmptyDay(d) {
  return d.itch === null && d.sleep === null && !d.care.length &&
    !d.factors.length && !d.foods.length && !d.memo.trim();
}

// 기록하지 않은 날은 0점이 아니라 평균에서 제외한다.
export function averageItch(byDate, keys) {
  const v = keys.map((k) => byDate.get(k)?.itch).filter((x) => typeof x === 'number');
  return v.length ? { avg: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : { avg: null, n: 0 };
}

// 기록이 빠진 날에서 선을 끊기 위해 연속 구간으로 나눈다.
export function segments(byDate, keys) {
  const out = [];
  let cur = null;
  keys.forEach((k, i) => {
    const v = byDate.get(k)?.itch;
    if (typeof v !== 'number') { cur = null; return; }
    if (!cur) out.push(cur = []);
    cur.push({ i, v, date: k });
  });
  return out;
}

export function monthCells(year, month) {
  const lead = new Date(year, month, 1).getDay();
  const count = new Date(year, month + 1, 0).getDate();
  return [
    ...Array(lead).fill(null),
    ...Array.from({ length: count }, (_, i) => toKey(new Date(year, month, i + 1))),
  ];
}

// 자주 먹은 음식을 빠른 입력 버튼으로 쓴다.
export function frequentFoods(days, limit = 6) {
  const m = new Map();
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const f of d.foods) if (f.name) m.set(f.name, { name: f.name, tags: f.tags, n: (m.get(f.name)?.n ?? 0) + 1 });
  }
  return [...m.values()].sort((a, b) => b.n - a.n).slice(0, limit);
}

export function mealByHour(h) {
  if (h >= 5 && h < 11) return '아침';
  if (h >= 11 && h < 15) return '점심';
  if (h >= 17 && h < 21) return '저녁';
  return '간식';
}

const isKey = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toKey(fromKey(s)) === s;
const strings = (a) => Array.isArray(a) && a.every((x) => typeof x === 'string');

export function validateBackup(b) {
  if (b?.app !== 'atopy-log' || b.version !== 1) throw new Error('이 앱의 백업 파일이 아닙니다.');
  const dayOk = (d) => d && isKey(d.date) && strings(d.care) && strings(d.factors) &&
    (d.itch === null || (Number.isInteger(d.itch) && d.itch >= 0 && d.itch <= 10)) &&
    (d.sleep === null || typeof d.sleep === 'string') && typeof d.memo === 'string' &&
    Array.isArray(d.foods) && d.foods.every((f) => f && typeof f.name === 'string' && typeof f.meal === 'string' && strings(f.tags) &&
      (f.photo === undefined || typeof f.photo === 'string'));
  const photoOk = (p) => p && typeof p.id === 'string' && isKey(p.date) && typeof p.part === 'string' &&
    Number.isFinite(p.ts) && typeof p.data === 'string' && p.data.startsWith('data:image/');
  if (!Array.isArray(b.days) || !b.days.every(dayOk) || !Array.isArray(b.photos) || !b.photos.every(photoOk)) {
    throw new Error('백업 파일이 손상되었습니다. 기존 기록은 바뀌지 않았습니다.');
  }
  return b;
}
