import * as db from './db.js';
import * as L from './logic.js';

const SLEEP = ['없음', '조금', '심함'];
const CARE = ['보습제', '스테로이드 연고', '비스테로이드 연고', '먹는 약', '주사'];
const FACTORS = ['땀', '스트레스', '건조함', '새 세제/화장품', '먼지/동물', '감기 등 아픔'];
const TAGS = ['유제품', '계란', '밀가루', '콩', '견과류', '해산물', '고기', '매운 음식', '술', '단 음식'];
const MEALS = ['아침', '점심', '저녁', '간식'];
const FOOD = '음식'; // 환부 사진과 구분하는 부위 값
const PARTS = ['얼굴', '목', '왼팔', '오른팔', '왼손', '오른손', '몸통', '왼다리', '오른다리'];

const view = document.getElementById('view');
const today = () => L.toKey(new Date());
const state = { tab: 'record', date: today(), seenToday: today(), part: PARTS[0], range: 30, month: null };

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

function s(tag, attrs, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
}

const fail = (what) => (e) => { console.error(e); toast(`${what} 실패: ${e?.message ?? e}`); };
const label = (key) => L.fromKey(key).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
const shortDate = (key) => { const [y, m, d] = key.split('-').map(Number); return `${String(y).slice(2)}.${m}.${d}`; };
const level = (v) => `lv${v === 0 ? 0 : Math.min(4, Math.ceil(v / 2.5))}`;

const urls = new Map();
function photoUrl(p) {
  if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.blob));
  return urls.get(p.id);
}

function chip(text, pressed, onclick) {
  return h('button', { type: 'button', className: 'chip', 'aria-pressed': String(pressed), onclick }, text);
}

// 여러 개 선택. arr를 직접 바꾼다.
function multi(options, arr, changed) {
  return h('div', { className: 'chips' }, options.map((o) => chip(o, arr.includes(o), (e) => {
    const i = arr.indexOf(o);
    if (i < 0) arr.push(o); else arr.splice(i, 1);
    e.currentTarget.setAttribute('aria-pressed', String(i < 0));
    changed?.();
  })));
}

// 하나 선택. 다시 누르면 해제된다.
function single(options, get, set, cls = 'chips', style = () => 'chip') {
  const box = h('div', { className: cls });
  const buttons = options.map((o) => h('button', {
    type: 'button', className: style(o), 'aria-pressed': String(get() === o),
    onclick: () => {
      set(get() === o ? null : o);
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(get() === options[i])));
    },
  }, String(o)));
  box.append(...buttons);
  return box;
}

/* 기록 */
async function recordView() {
  const date = state.date;
  const [saved, days, photos] = await Promise.all([db.getDay(date), db.allDays(), db.allPhotos()]);
  const day = saved ?? L.emptyDay(date);
  const save = () => (L.isEmptyDay(day) ? db.deleteDay(date) : db.putDay(structuredClone(day))).catch(fail('저장'));
  const go = (n) => { state.date = L.addDays(date, n); render(); };

  const foodPhotos = new Map(photos.filter((p) => p.part === FOOD).map((p) => [p.id, p]));
  const foodList = h('ul', { className: 'foods' });
  let editing = null;
  const removeFood = async (f) => {
    if (f.photo && !confirm('이 음식 기록과 사진을 삭제할까요? 되돌릴 수 없습니다.')) return;
    day.foods.splice(day.foods.indexOf(f), 1);
    drawFoods();
    await save();
    if (f.photo) await db.deletePhoto(f.photo).catch(fail('사진 삭제'));
  };
  const foodItem = (f) => {
    const photo = foodPhotos.get(f.photo);
    const title = f.name || '이름 없음';
    const open = editing === f;
    return h('li', {},
      h('div', { className: 'food' },
        photo ? h('img', { src: photoUrl(photo), alt: `${title} 사진` }) : null,
        h('span', { className: 'meal' }, f.meal),
        h('span', { className: 'name' }, title, f.tags.length ? h('span', { className: 'sub' }, ` ${f.tags.join(', ')}`) : null),
        h('button', { type: 'button', 'aria-label': `${title} ${open ? '수정 닫기' : '수정'}`, onclick: () => { editing = open ? null : f; drawFoods(); } }, open ? '닫기' : '수정'),
        h('button', { type: 'button', 'aria-label': `${title} 삭제`, onclick: () => removeFood(f) }, '삭제')),
      open ? h('div', { className: 'panel edit' },
        photo ? h('img', { src: photoUrl(photo), alt: '' }) : null,
        h('input', { type: 'text', value: f.name, placeholder: '음식 이름 (선택)', 'aria-label': '음식 이름', maxLength: 60, oninput: (e) => { f.name = e.target.value.trim(); save(); } }),
        multi(TAGS, f.tags, save)) : null);
  };
  const drawFoods = () => foodList.replaceChildren(...day.foods.map(foodItem));
  drawFoods();

  const meal = h('select', { 'aria-label': '끼니' }, MEALS.map((m) => h('option', {}, m)));
  meal.value = L.mealByHour(new Date().getHours());
  const name = h('input', { type: 'text', placeholder: '먹은 음식', 'aria-label': '먹은 음식', maxLength: 60, enterKeyHint: 'done' });
  const draftTags = [];
  let tagBox = multi(TAGS, draftTags);
  const addFood = (n, tags) => { day.foods.push({ meal: meal.value, name: n, tags: [...tags] }); drawFoods(); save(); };
  const resetTags = () => {
    draftTags.length = 0;
    const fresh = multi(TAGS, draftTags);
    tagBox.replaceWith(fresh);
    tagBox = fresh;
  };
  const submitFood = () => {
    const n = name.value.trim() || draftTags.join(', ');
    if (!n) { name.focus(); return; }
    addFood(n, draftTags);
    name.value = '';
    resetTags();
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submitFood(); } });
  // 찍는 즉시 기록한다. 이름과 태그는 나중에 '수정'에서 붙여도 된다.
  const addFoodPhoto = async (f) => {
    try {
      const food = { meal: meal.value, name: name.value.trim(), tags: [...draftTags], photo: newId() };
      const bmp = await createImageBitmap(f);
      const blob = await toJpeg(bmp, bmp.width, bmp.height, 1000);
      bmp.close();
      const photo = { id: food.photo, date, part: FOOD, blob, ts: Date.now() };
      await db.putPhoto(photo);
      if (foodList.isConnected) {
        foodPhotos.set(photo.id, photo);
        day.foods.push(food);
        await save();
        name.value = '';
        resetTags();
        drawFoods();
      } else { // 변환하는 사이 화면이 바뀌었으면 저장된 최신 기록에 더한다.
        const latest = (await db.getDay(date)) ?? L.emptyDay(date);
        latest.foods.push(food);
        await db.putDay(latest);
        render(true);
      }
      toast('음식 사진을 저장했습니다.');
    } catch (e) { fail('음식 사진 저장')(e); }
  };
  const photoInput = (extra) => {
    const el = h('input', { type: 'file', accept: 'image/*', hidden: true, ...extra, onchange: () => {
      if (el.files[0]) addFoodPhoto(el.files[0]);
      el.value = '';
    } });
    return el;
  };
  const foodCam = photoInput({ capture: 'environment' });
  const foodAlbum = photoInput({});
  const quick = L.frequentFoods(days.filter((d) => d.date >= L.addDays(today(), -60)));

  const part = h('select', { className: 'grow', 'aria-label': '촬영 부위', onchange: (e) => { state.part = e.target.value; } }, PARTS.map((p) => h('option', {}, p)));
  part.value = state.part;
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => {
    if (file.files[0]) storePhoto(file.files[0], date, state.part);
    file.value = '';
  } });
  const mine = photos.filter((p) => p.date === date && p.part !== FOOD).sort((a, b) => a.ts - b.ts);

  return [
    h('div', { className: 'datebar' },
      h('button', { type: 'button', 'aria-label': '전날', onclick: () => go(-1) }, '‹'),
      h('strong', {}, date === today() ? `오늘 ${label(date)}` : label(date)),
      h('button', { type: 'button', 'aria-label': '다음 날', disabled: date >= today(), onclick: () => go(1) }, '›')),
    h('h2', {}, '가려움'),
    single([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], () => day.itch, (v) => { day.itch = v; save(); }, 'scale', level),
    h('div', { className: 'ends' }, h('span', {}, '없음'), h('span', {}, '참기 힘듦')),
    h('h2', {}, '가려워서 잠을 설쳤나요'),
    single(SLEEP, () => day.sleep, (v) => { day.sleep = v; save(); }),
    h('h2', {}, '바르거나 먹은 약'),
    multi(CARE, day.care, save),
    h('h2', {}, '음식'),
    foodList,
    h('div', { className: 'panel' },
      h('div', { className: 'row' }, meal,
        h('button', { type: 'button', className: 'primary grow', onclick: () => foodCam.click() }, '음식 찍기'),
        h('button', { type: 'button', onclick: () => foodAlbum.click() }, '앨범'), foodCam, foodAlbum),
      h('details', {}, h('summary', {}, '사진 없이 적기'),
        name, tagBox,
        h('button', { type: 'button', className: 'wide', onclick: submitFood }, '음식 추가'))),
    quick.length ? [h('p', { className: 'sub' }, '자주 먹은 음식'), h('div', { className: 'chips' },
      quick.map((f) => h('button', { type: 'button', onclick: () => addFood(f.name, f.tags) }, f.name)))] : null,
    h('h2', {}, '환부 사진'),
    h('div', { className: 'row' }, part,
      h('button', { type: 'button', className: 'primary', onclick: () => openCamera(date, photos) }, '촬영'),
      h('button', { type: 'button', onclick: () => file.click() }, '불러오기'), file),
    mine.length ? h('p', {}) : null,
    thumbs(mine, (p) => p.part),
    h('h2', {}, '그 밖의 요인'),
    multi(FACTORS, day.factors, save),
    h('h2', {}, '메모'),
    h('textarea', { value: day.memo, 'aria-label': '메모', oninput: (e) => { day.memo = e.target.value; save(); } }),
    h('p', { className: 'sub' }, '입력하는 즉시 이 기기에 저장됩니다.'),
  ];
}

function thumbs(list, caption) {
  return h('div', { className: 'thumbs' }, list.map((p) => h('figure', {},
    h('img', { src: photoUrl(p), alt: `${p.date} ${p.part}`, loading: 'lazy' }),
    h('figcaption', {}, caption(p), h('button', { type: 'button', className: 'danger', 'aria-label': `${p.date} ${p.part} 사진 삭제`, onclick: async () => {
      if (!confirm('이 사진을 삭제할까요? 되돌릴 수 없습니다.')) return;
      try {
        await db.deletePhoto(p.id);
        URL.revokeObjectURL(urls.get(p.id));
        urls.delete(p.id);
        render();
      } catch (e) { fail('삭제')(e); }
    } }, '삭제')))));
}

/* 촬영 */
function toJpeg(source, w, hgt, max = 1600) {
  const k = Math.min(1, max / Math.max(w, hgt));
  const c = h('canvas', { width: Math.round(w * k), height: Math.round(hgt * k) });
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('이미지 변환 오류'))), 'image/jpeg', 0.88));
}

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

async function savePhoto(blob, date, part) {
  await db.putPhoto({ id: newId(), date, part, blob, ts: Date.now() });
  toast(`${part} 사진을 저장했습니다.`);
  render();
}

async function storePhoto(f, date, part) {
  try {
    const bmp = await createImageBitmap(f);
    await savePhoto(await toJpeg(bmp, bmp.width, bmp.height), date, part);
    bmp.close();
  } catch (e) { fail('사진 저장')(e); }
}

const cam = document.getElementById('camera');
const video = cam.querySelector('video');
const ghost = cam.querySelector('.ghost');
const ghostRange = cam.querySelector('input');
let stream = null;
let shot = null;

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
}

async function openCamera(date, photos) {
  const part = state.part;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
  } catch (e) {
    console.warn(e);
    toast('카메라를 열 수 없습니다. 권한을 확인하거나 불러오기를 쓰세요.');
    return;
  }
  const prev = photos.filter((p) => p.part === part).sort((a, b) => b.ts - a.ts)[0];
  ghost.hidden = !prev;
  cam.querySelector('.ghost-control').hidden = !prev;
  if (prev) ghost.src = photoUrl(prev);
  ghost.style.opacity = ghostRange.value / 100;
  shot = { date, part };
  video.srcObject = stream;
  cam.showModal();
  video.play().catch(fail('카메라'));
}

ghostRange.addEventListener('input', () => { ghost.style.opacity = ghostRange.value / 100; });
cam.addEventListener('close', stopCamera);
cam.querySelector('[data-cam=close]').addEventListener('click', () => cam.close());
cam.querySelector('[data-cam=shoot]').addEventListener('click', async () => {
  if (!video.videoWidth || !shot) return;
  const target = shot;
  shot = null; // 두 번 눌러도 한 장만 저장
  try {
    const blob = await toJpeg(video, video.videoWidth, video.videoHeight);
    cam.close();
    await savePhoto(blob, target.date, target.part);
  } catch (e) { shot = target; fail('촬영')(e); }
});

/* 추이 */
function chart(byDate, keys) {
  const W = 340, H = 190, x0 = 22, x1 = 332, y0 = 10, y1 = 150;
  const x = (i) => x0 + (i / (keys.length - 1)) * (x1 - x0);
  const y = (v) => y1 - (v / 10) * (y1 - y0);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `최근 ${keys.length}일 가려움 그래프` });
  const text = (tx, ty, anchor, str) => s('text', { x: tx, y: ty, 'text-anchor': anchor }, str);
  for (const v of [0, 5, 10]) svg.append(s('line', { class: 'grid', x1: x0, x2: x1, y1: y(v), y2: y(v) }), text(x0 - 6, y(v) + 4, 'end', String(v)));
  for (const seg of L.segments(byDate, keys)) {
    if (seg.length > 1) svg.append(s('polyline', { class: 'line', points: seg.map((p) => `${x(p.i)},${y(p.v)}`).join(' ') }));
    if (keys.length <= 30 || seg.length === 1) seg.forEach((p) => svg.append(s('circle', { class: 'dot', cx: x(p.i), cy: y(p.v), r: 3 })));
  }
  keys.forEach((k, i) => {
    if (byDate.get(k)?.care.includes('스테로이드 연고')) svg.append(s('rect', { class: 'med', x: x(i) - 1.5, y: 158, width: 3, height: 8 }));
  });
  svg.append(text(x0, 184, 'start', shortDate(keys[0])), text(x1, 184, 'end', shortDate(keys.at(-1))));
  return svg;
}

async function trendView() {
  const byDate = new Map((await db.allDays()).map((d) => [d.date, d]));
  const now = today();
  const stat = (title, keys) => {
    const { avg, n } = L.averageItch(byDate, keys);
    return h('div', { className: 'panel' }, h('span', { className: 'sub' }, title), h('b', {}, avg === null ? '-' : avg.toFixed(1)), h('span', { className: 'sub' }, `${n}일 기록`));
  };
  const m = state.month ?? (state.month = now.slice(0, 7));
  const [yy, mm] = m.split('-').map(Number);
  const move = (n) => { state.month = L.toKey(new Date(yy, mm - 1 + n, 1)).slice(0, 7); render(true); };
  return [
    h('h1', {}, '가려움 추이'),
    h('div', { className: 'stats' }, stat('최근 7일 평균', L.rangeKeys(now, 7)), stat('그 전 7일 평균', L.rangeKeys(L.addDays(now, -7), 7))),
    h('div', { className: 'chips' }, [30, 90].map((n) => chip(`${n}일`, state.range === n, () => { state.range = n; render(true); }))),
    chart(byDate, L.rangeKeys(now, state.range)),
    h('p', { className: 'sub' }, '아래쪽 초록 막대는 스테로이드 연고를 쓴 날입니다. 기록이 없는 날은 선이 끊깁니다.'),
    h('div', { className: 'datebar' },
      h('button', { type: 'button', 'aria-label': '이전 달', onclick: () => move(-1) }, '‹'),
      h('strong', {}, `${yy}년 ${mm}월`),
      h('button', { type: 'button', 'aria-label': '다음 달', disabled: m >= now.slice(0, 7), onclick: () => move(1) }, '›')),
    h('div', { className: 'calendar' }, [...'일월화수목금토'].map((d) => h('span', {}, d)),
      L.monthCells(yy, mm - 1).map((k) => {
        if (!k) return h('i');
        const v = byDate.get(k)?.itch;
        const has = typeof v === 'number';
        return h('button', {
          type: 'button', disabled: k > now, className: `${has ? level(v) : 'none'}${k === now ? ' today' : ''}`,
          'aria-label': `${label(k)}${has ? ` 가려움 ${v}` : ' 가려움 기록 없음'}`,
          onclick: () => { state.date = k; state.tab = 'record'; render(); },
        }, String(Number(k.slice(8))));
      })),
    h('p', { className: 'sub' }, '색이 진할수록 가려움이 심한 날입니다. 날짜를 누르면 그날 기록이 열립니다.'),
  ];
}

/* 사진 */
async function photosView() {
  const photos = (await db.allPhotos()).sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);
  const list = photos.filter((p) => p.part === state.part);
  const part = h('select', { className: 'wide', 'aria-label': '부위', onchange: (e) => { state.part = e.target.value; render(true); } },
    PARTS.map((p) => h('option', { value: p }, `${p} (${photos.filter((x) => x.part === p).length}장)`)));
  part.value = state.part;
  const side = (start, title) => {
    const img = h('img', { alt: title });
    const pick = h('select', { 'aria-label': title, onchange: () => show() }, list.map((p, i) => h('option', { value: String(i) }, shortDate(p.date))));
    const show = () => { img.src = photoUrl(list[Number(pick.value)]); };
    pick.value = String(start);
    show();
    return h('figure', {}, pick, img);
  };
  return [
    h('h1', {}, '사진 비교'), part,
    list.length >= 2
      ? [h('h2', {}, '나란히 보기'), h('div', { className: 'compare' }, side(0, '이전 사진'), side(list.length - 1, '이후 사진'))]
      : h('p', { className: 'sub' }, `${state.part} 사진이 두 장 이상 쌓이면 나란히 비교할 수 있습니다. 사진은 기록 화면에서 추가합니다.`),
    list.length ? [h('h2', {}, '전체'), thumbs([...list].reverse(), (p) => shortDate(p.date))] : null,
  ];
}

/* 백업 */
const readAsDataUrl = (blob) => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.onerror = () => no(r.error);
  r.readAsDataURL(blob);
});

async function makeBackup() {
  const [days, photos] = await Promise.all([db.allDays(), db.allPhotos()]);
  const parts = [`{"app":"atopy-log","version":1,"exportedAt":${JSON.stringify(new Date().toISOString())},"days":${JSON.stringify(days)},"photos":[`];
  for (const [i, p] of photos.entries()) {
    const { blob, ...meta } = p;
    parts.push((i ? ',' : '') + JSON.stringify({ ...meta, data: await readAsDataUrl(blob) }));
  }
  parts.push(']}');
  return new File(parts, `atopy-backup-${today()}.json`, { type: 'application/json' });
}

function download(file) {
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

async function importBackup(file) {
  try {
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error('읽을 수 없는 파일입니다.'); }
    L.validateBackup(data);
    if (!confirm(`기록 ${data.days.length}일, 사진 ${data.photos.length}장을 가져옵니다. 같은 날짜의 기록은 백업 내용으로 바뀝니다. 계속할까요?`)) return;
    const photos = [];
    for (const { data: d, ...meta } of data.photos) photos.push({ ...meta, blob: await (await fetch(d)).blob() });
    await db.restore(data.days, photos);
    toast('백업을 가져왔습니다.');
    render();
  } catch (e) { fail('가져오기')(e); }
}

async function backupView() {
  const [days, photos] = await Promise.all([db.allDays(), db.allPhotos()]);
  const last = localStorage.getItem('lastBackup');
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => {
    if (input.files[0]) importBackup(input.files[0]);
    input.value = '';
  } });
  const box = h('div');
  // 파일 준비와 저장을 나눈다. 준비가 길어지면 브라우저가 공유 창을 막기 때문이다.
  const prepare = h('button', { type: 'button', className: 'primary wide', onclick: async () => {
    prepare.disabled = true;
    prepare.textContent = '백업 파일 만드는 중';
    try {
      const file = await makeBackup();
      const done = () => { localStorage.setItem('lastBackup', today()); render(); toast('백업 파일을 내보냈습니다.'); };
      const canShare = navigator.canShare?.({ files: [file] });
      box.replaceChildren(
        h('p', {}, `준비됐습니다. ${(file.size / 1048576).toFixed(1)}MB`),
        h('div', { className: 'chips' },
          h('button', { type: 'button', className: 'primary', onclick: () => { download(file); done(); } }, '파일로 저장'),
          canShare ? h('button', { type: 'button', onclick: () => navigator.share({ files: [file] }).then(done, (e) => { if (e.name !== 'AbortError') fail('공유')(e); }) }, '공유로 보내기') : null));
    } catch (e) { prepare.disabled = false; prepare.textContent = '백업 만들기'; fail('백업')(e); }
  } }, '백업 만들기');
  box.append(prepare);
  return [
    h('h1', {}, '백업'),
    h('p', {}, `기록 ${days.length}일, 사진 ${photos.length}장이 이 기기에만 저장되어 있습니다.`),
    h('p', { className: 'sub' }, '브라우저 데이터를 지우거나 앱을 삭제하면 기록도 사라집니다. 가끔 백업해 두세요.'),
    h('p', { className: 'sub' }, `마지막 백업: ${last ? label(last) : '없음'}`),
    box,
    h('p', { className: 'sub' }, '백업 파일은 암호화되지 않으며 환부 사진이 들어 있습니다. 보관 위치에 주의하세요.'),
    h('h2', {}, '가져오기'),
    h('button', { type: 'button', className: 'wide', onclick: () => input.click() }, '백업 파일 선택'), input,
  ];
}

/* 화면 전환 */
const views = { record: recordView, trend: trendView, photos: photosView, backup: backupView };
let turn = 0;
let shown = '';
async function render(keepScroll = false) {
  const mine = ++turn;
  try {
    const nodes = (await views[state.tab]()).flat().filter(Boolean);
    if (mine !== turn) return; // 그사이 다른 화면으로 이동함
    const id = `${state.tab}/${state.tab === 'record' ? state.date : ''}`;
    const top = keepScroll || shown === id ? scrollY : 0;
    shown = id;
    view.replaceChildren(...nodes);
    scrollTo(0, top);
    document.querySelectorAll('#tabs button').forEach((b) => {
      if (b.dataset.tab === state.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  } catch (e) { fail('화면 열기')(e); }
}

document.getElementById('tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('button')?.dataset.tab;
  if (tab) { state.tab = tab; render(); }
});

// 앱을 켜 둔 채 자정이 지나면 오늘 날짜로 옮긴다.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (cam.open) cam.close(); return; }
  const now = today();
  if (now === state.seenToday) return;
  if (state.date === state.seenToday) state.date = now;
  state.seenToday = now;
  render();
});

navigator.storage?.persist?.().catch(() => {});
navigator.serviceWorker?.register('sw.js').catch(console.warn);
render();
