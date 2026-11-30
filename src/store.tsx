import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { readAll, write, type Op } from './lib/db';
import { BASIC_CATEGORIES, BUSINESS_CATEGORIES, PERSONAL_CATEGORIES, makeCategories } from './lib/defaults';
import { daysInMonth, pad, todayISO } from './lib/dates';
import { occurrenceId, occurrences } from './lib/recurrence';
import type { Account, Budget, Category, Data, Planned, Recurring, Space, Tx } from './lib/types';
import { STORE_NAMES, uid } from './lib/types';

const EMPTY: Data = { spaces: [], accounts: [], categories: [], transactions: [], budgets: [], recurrings: [], planned: [] };

/** Serializa tareas de arranque para que nunca corran en paralelo (p. ej. con StrictMode). */
let chain: Promise<unknown> = Promise.resolve();
const serial = <T,>(fn: () => Promise<T>): Promise<T> => {
  const p = chain.then(fn, fn);
  chain = p.catch(() => undefined);
  return p;
};

async function ensureInitialized() {
  const { data, meta } = await readAll();
  if (data.spaces.length) {
    if (!meta.activeSpaceId || !data.spaces.some((s) => s.id === meta.activeSpaceId))
      await write([{ store: 'meta', put: { key: 'activeSpaceId', value: data.spaces[0].id } }]);
    return;
  }
  const space: Space = { id: uid(), name: 'Personal', createdAt: Date.now() };
  await write([
    { store: 'spaces', put: space },
    ...makeCategories(space.id, PERSONAL_CATEGORIES).map((c): Op => ({ store: 'categories', put: c })),
    { store: 'meta', put: { key: 'activeSpaceId', value: space.id } },
  ]);
}

/** Registra las ocurrencias pendientes hasta hoy. Ids deterministas + lastDate => nunca duplica. */
export async function runRecurrences(today = todayISO()): Promise<number> {
  const { data } = await readAll();
  const ops: Op[] = [];
  let n = 0;
  for (const r of data.recurrings) {
    if (!r.active) continue;
    const dates = occurrences(r, r.lastDate, today);
    if (!dates.length) continue;
    const now = Date.now();
    for (const date of dates) {
      const id = occurrenceId(r.id, date);
      if (data.transactions.some((t) => t.id === id)) continue;
      const tx: Tx = {
        id, spaceId: r.spaceId, type: r.type, amount: r.amount, accountId: r.accountId, categoryId: r.categoryId,
        date, note: r.note, createdAt: now + n, updatedAt: now + n, recurringId: r.id,
      };
      ops.push({ store: 'transactions', put: tx });
      n++;
    }
    ops.push({ store: 'recurrings', put: { ...r, lastDate: dates[dates.length - 1] } });
  }
  await write(ops);
  return n;
}

export interface Store {
  ready: boolean;
  error: string | null;
  all: Data;
  /** datos del espacio activo */
  view: Data;
  space: Space;
  lastAccountId: string | undefined;
  toast: string | null;
  notify: (msg: string) => void;
  /** con plannedId, el movimiento queda vinculado como pago de ese gasto previsto (misma transacción) */
  saveTx: (tx: Tx, plannedId?: string) => Promise<void>;
  deleteTx: (id: string) => Promise<void>;
  saveAccount: (a: Account) => Promise<void>;
  deleteAccount: (id: string) => Promise<string | null>;
  saveCategory: (c: Category) => Promise<void>;
  deleteCategory: (id: string) => Promise<string | null>;
  setBudget: (categoryId: string | null, amount: number | null) => Promise<void>;
  saveRecurring: (r: Recurring) => Promise<number>;
  deleteRecurring: (id: string) => Promise<void>;
  createSpace: (name: string, business: boolean) => Promise<void>;
  renameSpace: (id: string, name: string) => Promise<void>;
  deleteSpace: (id: string) => Promise<string | null>;
  setActiveSpace: (id: string) => Promise<void>;
  addBusinessCategories: () => Promise<number>;
  savePlanned: (p: Planned) => Promise<void>;
  deletePlanned: (id: string) => Promise<void>;
  unpayPlanned: (id: string) => Promise<void>;
  /** copia al mes `to` los previstos de `from` que no estén ya (mismo nombre) */
  copyPlanned: (from: string, to: string) => Promise<number>;
  restore: (data: Data, activeSpaceId?: string) => Promise<void>;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider faltante');
  return s;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [all, setAll] = useState<Data>(EMPTY);
  const [meta, setMeta] = useState<Record<string, unknown>>({});
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number>();

  const reload = useCallback(async () => {
    const r = await readAll();
    // IndexedDB devuelve por id (aleatorio): se ordena por fecha de creación para un orden estable.
    const byCreated = <T extends { createdAt: number }>(xs: T[]) => xs.sort((a, b) => a.createdAt - b.createdAt);
    byCreated(r.data.spaces);
    byCreated(r.data.accounts);
    byCreated(r.data.categories);
    byCreated(r.data.recurrings);
    byCreated(r.data.planned);
    setAll(r.data);
    setMeta(r.meta);
  }, []);

  useEffect(() => {
    const boot = () =>
      serial(async () => {
        await ensureInitialized();
        await runRecurrences();
        await reload();
        setReady(true);
      }).catch((e) => setError(String(e?.message ?? e)));
    boot();
    navigator.storage?.persist?.().catch(() => undefined);
    // Si la app queda abierta de un día para otro, al volver se registran las recurrencias pendientes.
    const onVis = () => document.visibilityState === 'visible' && boot();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [reload]);

  const activeSpaceId = meta.activeSpaceId as string | undefined;
  const space = all.spaces.find((s) => s.id === activeSpaceId) ?? all.spaces[0] ?? { id: '', name: '', createdAt: 0 };
  const view = useMemo<Data>(() => {
    const f = <T extends { spaceId: string }>(xs: T[]) => xs.filter((x) => x.spaceId === space.id);
    return {
      spaces: all.spaces, accounts: f(all.accounts), categories: f(all.categories),
      transactions: f(all.transactions), budgets: f(all.budgets), recurrings: f(all.recurrings), planned: f(all.planned),
    };
  }, [all, space.id]);
  const lastAccountId = meta[`lastAccount:${space.id}`] as string | undefined;

  const run = useCallback(async (ops: Op[]) => {
    await write(ops);
    await reload();
  }, [reload]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const store: Store = {
    ready, error, all, view, space, lastAccountId, toast, notify,

    saveTx: (tx, plannedId) => {
      const p = plannedId ? all.planned.find((x) => x.id === plannedId) : undefined;
      return run([
        { store: 'transactions', put: tx },
        { store: 'meta', put: { key: `lastAccount:${tx.spaceId}`, value: tx.accountId } },
        ...(p ? [{ store: 'planned', put: { ...p, paidTxId: tx.id } } as Op] : []),
      ]);
    },
    deleteTx: (id) => run([{ store: 'transactions', del: id }]),

    saveAccount: (a) => run([{ store: 'accounts', put: a }]),
    deleteAccount: async (id) => {
      if (all.transactions.some((t) => t.accountId === id || t.toAccountId === id))
        return 'La cuenta tiene movimientos. Eliminá o mové esos movimientos primero.';
      if (all.recurrings.some((r) => r.accountId === id)) return 'La cuenta se usa en un movimiento recurrente.';
      await run([{ store: 'accounts', del: id }]);
      return null;
    },

    saveCategory: (c) => run([{ store: 'categories', put: c }]),
    deleteCategory: async (id) => {
      if (all.transactions.some((t) => t.categoryId === id)) return 'La categoría tiene movimientos, no se puede eliminar.';
      if (all.recurrings.some((r) => r.categoryId === id)) return 'La categoría se usa en un movimiento recurrente.';
      await run([
        { store: 'categories', del: id },
        ...all.budgets.filter((b) => b.categoryId === id).map((b): Op => ({ store: 'budgets', del: b.id })),
        ...all.planned.filter((p) => p.categoryId === id).map((p): Op => {
          const { categoryId: _drop, ...rest } = p;
          return { store: 'planned', put: rest };
        }),
      ]);
      return null;
    },

    setBudget: (categoryId, amount) => {
      const id = categoryId ? `limit_${categoryId}` : `general_${space.id}`;
      const b: Budget = { id, spaceId: space.id, categoryId, amount: amount ?? 0 };
      return run([amount === null ? { store: 'budgets', del: id } : { store: 'budgets', put: b }]);
    },

    saveRecurring: async (r) => {
      await write([{ store: 'recurrings', put: r }]);
      const n = await serial(() => runRecurrences());
      await reload();
      return n;
    },
    deleteRecurring: (id) => run([{ store: 'recurrings', del: id }]),

    createSpace: async (name, business) => {
      const s: Space = { id: uid(), name, createdAt: Date.now() };
      const cats = makeCategories(s.id, business ? [...BUSINESS_CATEGORIES, ...BASIC_CATEGORIES] : PERSONAL_CATEGORIES);
      await run([
        { store: 'spaces', put: s },
        ...cats.map((c): Op => ({ store: 'categories', put: c })),
        { store: 'meta', put: { key: 'activeSpaceId', value: s.id } },
      ]);
    },
    renameSpace: (id, name) => {
      const s = all.spaces.find((x) => x.id === id);
      return s ? run([{ store: 'spaces', put: { ...s, name } }]) : Promise.resolve();
    },
    deleteSpace: async (id) => {
      if (all.spaces.length < 2) return 'Tiene que quedar al menos un espacio.';
      const ops: Op[] = [{ store: 'spaces', del: id }];
      for (const k of STORE_NAMES) {
        if (k === 'spaces') continue;
        for (const x of all[k] as { id: string; spaceId: string }[]) if (x.spaceId === id) ops.push({ store: k, del: x.id });
      }
      if (activeSpaceId === id) ops.push({ store: 'meta', put: { key: 'activeSpaceId', value: all.spaces.find((s) => s.id !== id)!.id } });
      await run(ops);
      return null;
    },
    setActiveSpace: (id) => run([{ store: 'meta', put: { key: 'activeSpaceId', value: id } }]),
    addBusinessCategories: async () => {
      const existing = new Set(view.categories.map((c) => c.name.toLowerCase()));
      const missing = BUSINESS_CATEGORIES.filter(([n]) => !existing.has(n.toLowerCase()));
      await run(makeCategories(space.id, missing).map((c): Op => ({ store: 'categories', put: c })));
      return missing.length;
    },

    savePlanned: (p) => run([{ store: 'planned', put: p }]),
    deletePlanned: (id) => run([{ store: 'planned', del: id }]),
    unpayPlanned: (id) => {
      const p = all.planned.find((x) => x.id === id);
      if (!p) return Promise.resolve();
      const { paidTxId: _drop, ...rest } = p;
      return run([{ store: 'planned', put: rest }]);
    },
    copyPlanned: async (from, to) => {
      const existing = new Set(view.planned.filter((p) => p.month === to).map((p) => p.name.toLowerCase()));
      const [ty, tm] = to.split('-').map(Number);
      const now = Date.now();
      const copies = view.planned
        .filter((p) => p.month === from && !existing.has(p.name.toLowerCase()))
        .map((p, i): Planned => {
          const c: Planned = { id: uid(), spaceId: p.spaceId, month: to, name: p.name, amount: p.amount, createdAt: now + i };
          if (p.categoryId) c.categoryId = p.categoryId;
          // mismo día de vencimiento; si el mes es más corto, el último día
          if (p.dueDate) c.dueDate = `${to}-${pad(Math.min(Number(p.dueDate.slice(8)), daysInMonth(ty, tm)))}`;
          return c;
        });
      await run(copies.map((c): Op => ({ store: 'planned', put: c })));
      return copies.length;
    },
    restore: async (data, active) => {
      const ops: Op[] = [];
      for (const k of STORE_NAMES) {
        ops.push({ store: k, clear: true });
        for (const x of data[k]) ops.push({ store: k, put: x });
      }
      ops.push({ store: 'meta', clear: true });
      ops.push({ store: 'meta', put: { key: 'activeSpaceId', value: active ?? data.spaces[0].id } });
      await write(ops); // una sola transacción: si algo falla, quedan los datos anteriores
      await serial(() => runRecurrences());
      await reload();
    },
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
