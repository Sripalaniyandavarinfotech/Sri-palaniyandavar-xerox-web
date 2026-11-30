// "Print again": the customer's last order (the exact print file and their
// choices) kept on their own phone, in the browser's storage, for 30 days.
// Nothing here is sent anywhere; "Forget" removes it.

const DB = "sp-print";
const STORE = "orders";
const KEY = "last";
const KEEP_DAYS = 30;

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req?.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

// order = { files: [{ name, type, bytes }], options: {…}, summary }
export async function saveLastOrder(order) {
  try { await run("readwrite", (s) => s.put({ ...order, savedAt: Date.now() }, KEY)); } catch { /* storage blocked: no "Print again" */ }
}

export async function loadLastOrder() {
  try {
    const o = await run("readonly", (s) => s.get(KEY));
    if (!o) return null;
    if (Date.now() - o.savedAt > KEEP_DAYS * 864e5) { await forgetLastOrder(); return null; }
    return o;
  } catch { return null; }
}

export async function forgetLastOrder() {
  try { await run("readwrite", (s) => s.delete(KEY)); } catch { /* nothing to forget */ }
}
