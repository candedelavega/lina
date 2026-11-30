import type { Data, StoreName } from './types';
import { STORE_NAMES } from './types';

/**
 * Con ?prueba en la URL se usa una base separada ("lina-prueba"),
 * así los datos de prueba nunca se mezclan con los reales.
 */
export const IS_TEST = typeof location !== 'undefined' && new URLSearchParams(location.search).has('prueba');
const DB_NAME = IS_TEST ? 'lina-prueba' : 'lina';
// v2: agrega «planned» (gastos previstos). onupgradeneeded crea solo los stores que faltan.
const VERSION = 2;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORE_NAMES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export type Op =
  | { store: StoreName; put: Data[StoreName][number] }
  | { store: StoreName; del: string }
  | { store: 'meta'; put: { key: string; value: unknown } }
  | { store: StoreName | 'meta'; clear: true };

/** Aplica todas las operaciones en UNA transacción: o se guardan todas o ninguna. */
export async function write(ops: Op[]): Promise<void> {
  if (!ops.length) return;
  const db = await open();
  const stores = [...new Set(ops.map((o) => o.store))];
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    for (const op of ops) {
      const st = tx.objectStore(op.store);
      if ('clear' in op) st.clear();
      else if ('del' in op) st.delete(op.del);
      else st.put(op.put);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Operación cancelada'));
  });
}

export async function readAll(): Promise<{ data: Data; meta: Record<string, unknown> }> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([...STORE_NAMES, 'meta'], 'readonly');
    const data = {} as Data;
    const meta: Record<string, unknown> = {};
    for (const s of STORE_NAMES) {
      const r = tx.objectStore(s).getAll();
      r.onsuccess = () => ((data as unknown as Record<string, unknown[]>)[s] = r.result);
    }
    const m = tx.objectStore('meta').getAll();
    m.onsuccess = () => m.result.forEach((x: { key: string; value: unknown }) => (meta[x.key] = x.value));
    tx.oncomplete = () => resolve({ data, meta });
    tx.onerror = () => reject(tx.error);
  });
}
