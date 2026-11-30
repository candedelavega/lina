import { isISODate } from './dates';
import type { Account, Budget, Category, Data, Planned, Recurring, Space, Tx } from './types';
import { STORE_NAMES } from './types';

export interface Backup { app: 'lina'; version: 1; exportedAt: string; activeSpaceId?: string; data: Data }

export const makeBackup = (data: Data, activeSpaceId?: string): Backup => ({
  app: 'lina', version: 1, exportedAt: new Date().toISOString(), activeSpaceId, data,
});

type Result = { ok: true; data: Data; activeSpaceId?: string; counts: Record<string, number> } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const int = (v: unknown, min = 0): v is number => Number.isSafeInteger(v) && (v as number) >= min;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Date.now());

class Invalid extends Error {}
function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Invalid(msg);
}

/** Valida y normaliza una copia de seguridad. Nunca toca la base de datos. */
export function validateBackup(raw: unknown): Result {
  try {
    check(isObj(raw), 'El archivo no tiene el formato de una copia de Lina.');
    check(raw.app === 'lina', 'El archivo no es una copia de seguridad de Lina.');
    check(raw.version === 1, 'La versión de la copia no es compatible.');
    const d = raw.data;
    check(isObj(d), 'La copia no contiene datos.');
    // «planned» se agregó después: las copias anteriores no la traen y siguen siendo válidas.
    if (d.planned === undefined) d.planned = [];
    for (const s of STORE_NAMES) check(Array.isArray(d[s]), `Falta la sección «${s}».`);
    const arr = (k: string) => (d[k] as unknown[]).map((r, i) => {
      check(isObj(r) && str(r.id), `Registro ${i + 1} inválido en «${k}».`);
      return r;
    });
    const uniq = (k: string, rows: { id: unknown }[]) =>
      check(new Set(rows.map((r) => r.id)).size === rows.length, `Hay ids repetidos en «${k}».`);

    const spaces: Space[] = arr('spaces').map((r) => {
      check(str(r.name), 'Hay un espacio sin nombre.');
      return { id: r.id as string, name: r.name, createdAt: num(r.createdAt) };
    });
    check(spaces.length > 0, 'La copia no tiene espacios.');
    uniq('spaces', spaces);
    const spaceIds = new Set(spaces.map((s) => s.id));

    const accounts: Account[] = arr('accounts').map((r) => {
      check(spaceIds.has(r.spaceId as string), 'Una cuenta pertenece a un espacio inexistente.');
      check(str(r.name), 'Hay una cuenta sin nombre.');
      check(Number.isSafeInteger(r.initial), `El saldo inicial de «${r.name}» no es válido.`);
      return { id: r.id as string, spaceId: r.spaceId as string, name: r.name, initial: r.initial as number, createdAt: num(r.createdAt) };
    });
    uniq('accounts', accounts);
    const accSpace = new Map(accounts.map((a) => [a.id, a.spaceId]));

    const categories: Category[] = arr('categories').map((r) => {
      check(spaceIds.has(r.spaceId as string), 'Una categoría pertenece a un espacio inexistente.');
      check(str(r.name), 'Hay una categoría sin nombre.');
      check(r.kind === 'expense' || r.kind === 'income', `La categoría «${r.name}» tiene un tipo inválido.`);
      return { id: r.id as string, spaceId: r.spaceId as string, name: r.name, kind: r.kind, icon: typeof r.icon === 'string' ? r.icon : '•', createdAt: num(r.createdAt) };
    });
    uniq('categories', categories);
    const catSpace = new Map(categories.map((c) => [c.id, c.spaceId]));

    const transactions: Tx[] = arr('transactions').map((r, i) => {
      const where = `Movimiento ${i + 1}`;
      check(spaceIds.has(r.spaceId as string), `${where}: espacio inexistente.`);
      check(r.type === 'expense' || r.type === 'income' || r.type === 'transfer', `${where}: tipo inválido.`);
      check(int(r.amount, 1), `${where}: importe inválido.`);
      check(isISODate(r.date), `${where}: fecha inválida.`);
      check(accSpace.get(r.accountId as string) === r.spaceId, `${where}: cuenta inexistente.`);
      if (r.type === 'transfer') {
        check(accSpace.get(r.toAccountId as string) === r.spaceId && r.toAccountId !== r.accountId, `${where}: cuenta de destino inválida.`);
      } else if (r.categoryId !== undefined && r.categoryId !== null) {
        check(catSpace.get(r.categoryId as string) === r.spaceId, `${where}: categoría inexistente.`);
      }
      const t: Tx = {
        id: r.id as string, spaceId: r.spaceId as string, type: r.type, amount: r.amount as number,
        accountId: r.accountId as string, date: r.date as string, note: typeof r.note === 'string' ? r.note : '',
        createdAt: num(r.createdAt), updatedAt: num(r.updatedAt),
      };
      if (r.type === 'transfer') t.toAccountId = r.toAccountId as string;
      else if (r.categoryId) t.categoryId = r.categoryId as string;
      if (str(r.recurringId)) t.recurringId = r.recurringId;
      return t;
    });
    uniq('transactions', transactions);

    const budgets: Budget[] = arr('budgets').map((r) => {
      check(spaceIds.has(r.spaceId as string), 'Un presupuesto pertenece a un espacio inexistente.');
      check(r.categoryId === null || catSpace.get(r.categoryId as string) === r.spaceId, 'Un límite apunta a una categoría inexistente.');
      check(int(r.amount), 'Un presupuesto tiene un importe inválido.');
      return { id: r.id as string, spaceId: r.spaceId as string, categoryId: r.categoryId as string | null, amount: r.amount as number };
    });
    uniq('budgets', budgets);

    const recurrings: Recurring[] = arr('recurrings').map((r) => {
      check(spaceIds.has(r.spaceId as string), 'Una recurrencia pertenece a un espacio inexistente.');
      check(r.type === 'expense' || r.type === 'income', 'Una recurrencia tiene un tipo inválido.');
      check(int(r.amount, 1), 'Una recurrencia tiene un importe inválido.');
      check(accSpace.get(r.accountId as string) === r.spaceId, 'Una recurrencia usa una cuenta inexistente.');
      check(catSpace.get(r.categoryId as string) === r.spaceId, 'Una recurrencia usa una categoría inexistente.');
      check(r.frequency === 'weekly' || r.frequency === 'monthly', 'Una recurrencia tiene una frecuencia inválida.');
      check(isISODate(r.startDate), 'Una recurrencia tiene una fecha de inicio inválida.');
      check(r.lastDate === null || isISODate(r.lastDate), 'Una recurrencia tiene una fecha inválida.');
      return {
        id: r.id as string, spaceId: r.spaceId as string, type: r.type, amount: r.amount as number,
        accountId: r.accountId as string, categoryId: r.categoryId as string, note: typeof r.note === 'string' ? r.note : '',
        frequency: r.frequency, startDate: r.startDate as string, lastDate: (r.lastDate as string | null) ?? null,
        active: r.active !== false, createdAt: num(r.createdAt),
      };
    });
    uniq('recurrings', recurrings);

    const txIds = new Set(transactions.map((t) => t.id));
    const planned: Planned[] = arr('planned').map((r) => {
      check(spaceIds.has(r.spaceId as string), 'Un gasto previsto pertenece a un espacio inexistente.');
      check(str(r.name), 'Hay un gasto previsto sin nombre.');
      check(int(r.amount, 1), `El gasto previsto «${r.name}» tiene un importe inválido.`);
      check(typeof r.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(r.month), `El gasto previsto «${r.name}» tiene un mes inválido.`);
      check(r.dueDate === undefined || r.dueDate === null || isISODate(r.dueDate), `El gasto previsto «${r.name}» tiene un vencimiento inválido.`);
      const p: Planned = { id: r.id as string, spaceId: r.spaceId as string, month: r.month, name: r.name, amount: r.amount as number, createdAt: num(r.createdAt) };
      if (r.categoryId && catSpace.get(r.categoryId as string) === r.spaceId) p.categoryId = r.categoryId as string;
      if (r.dueDate) p.dueDate = r.dueDate as string;
      if (str(r.paidTxId) && txIds.has(r.paidTxId)) p.paidTxId = r.paidTxId;
      return p;
    });
    uniq('planned', planned);

    const data: Data = { spaces, accounts, categories, transactions, budgets, recurrings, planned };
    const activeSpaceId = typeof raw.activeSpaceId === 'string' && spaceIds.has(raw.activeSpaceId) ? raw.activeSpaceId : spaces[0].id;
    const counts = Object.fromEntries(STORE_NAMES.map((k) => [k, data[k].length]));
    return { ok: true, data, activeSpaceId, counts };
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: e.message };
    return { ok: false, error: 'No se pudo leer el archivo.' };
  }
}

const TYPE_LABEL = { expense: 'Gasto', income: 'Ingreso', transfer: 'Transferencia' } as const;
const csvCell = (v: string) => (/[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const csvAmount = (cents: number) => `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;

/** CSV con «;» y coma decimal, listo para Excel o Google Sheets en configuración argentina. */
export function transactionsToCSV(data: Data, txs: Tx[]): string {
  const acc = new Map(data.accounts.map((a) => [a.id, a.name]));
  const cat = new Map(data.categories.map((c) => [c.id, c.name]));
  const sp = new Map(data.spaces.map((s) => [s.id, s.name]));
  const head = ['Fecha', 'Tipo', 'Importe (ARS)', 'Cuenta', 'Cuenta destino', 'Categoría', 'Nota', 'Espacio'];
  const rows = [...txs]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt))
    .map((t) => [
      t.date, TYPE_LABEL[t.type], csvAmount(t.amount), acc.get(t.accountId) ?? '', t.toAccountId ? acc.get(t.toAccountId) ?? '' : '',
      t.categoryId ? cat.get(t.categoryId) ?? '' : '', t.note, sp.get(t.spaceId) ?? '',
    ]);
  return '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
}
