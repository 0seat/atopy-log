let conn;
function open() {
  conn ??= new Promise((ok, no) => {
    const r = indexedDB.open('atopy-log', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('days', { keyPath: 'date' });
      r.result.createObjectStore('photos', { keyPath: 'id' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  return conn;
}

async function run(stores, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction(stores, mode);
    const req = fn(tx);
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}

export const getDay = (date) => run('days', 'readonly', (t) => t.objectStore('days').get(date));
export const allDays = () => run('days', 'readonly', (t) => t.objectStore('days').getAll());
export const putDay = (d) => run('days', 'readwrite', (t) => t.objectStore('days').put(d));
export const deleteDay = (date) => run('days', 'readwrite', (t) => t.objectStore('days').delete(date));
export const allPhotos = () => run('photos', 'readonly', (t) => t.objectStore('photos').getAll());
export const putPhoto = (p) => run('photos', 'readwrite', (t) => t.objectStore('photos').put(p));
export const deletePhoto = (id) => run('photos', 'readwrite', (t) => t.objectStore('photos').delete(id));

// 한 트랜잭션이라 중간에 실패하면 전부 취소된다.
export const restore = (days, photos) => run(['days', 'photos'], 'readwrite', (t) => {
  days.forEach((d) => t.objectStore('days').put(d));
  photos.forEach((p) => t.objectStore('photos').put(p));
});
