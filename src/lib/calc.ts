import type { Account, Budget, Category, CatKind, Planned, Tx } from './types';

/** Un previsto está pagado solo si el movimiento con el que se pagó sigue existiendo. */
export const isPaid = (p: Planned, txIds: Set<string>) => !!p.paidTxId && txIds.has(p.paidTxId);

export function plannedSummary(items: Planned[], txs: Tx[], ym: string) {
  const ids = new Set(txs.map((t) => t.id));
  let total = 0, paid = 0, pendingCount = 0;
  for (const p of items) {
    if (p.month !== ym) continue;
    total += p.amount;
    if (isPaid(p, ids)) paid += p.amount;
    else pendingCount++;
  }
  return { total, paid, pending: total - paid, pendingCount, count: items.filter((p) => p.month === ym).length };
}

export function accountBalances(accounts: Account[], txs: Tx[]): Map<string, number> {
  const map = new Map<string, number>(accounts.map((a) => [a.id, a.initial]));
  const add = (id: string | undefined, v: number) => {
    if (id && map.has(id)) map.set(id, map.get(id)! + v);
  };
  for (const t of txs) {
    if (t.type === 'income') add(t.accountId, t.amount);
    else if (t.type === 'expense') add(t.accountId, -t.amount);
    else {
      add(t.accountId, -t.amount);
      add(t.toAccountId, t.amount);
    }
  }
  return map;
}

export const totalBalance = (accounts: Account[], txs: Tx[]) =>
  [...accountBalances(accounts, txs).values()].reduce((a, b) => a + b, 0);

export const inMonth = (t: Tx, ym: string) => t.date.slice(0, 7) === ym;

/** Ingresos y gastos del mes. Las transferencias y los saldos iniciales quedan afuera. */
export function monthSummary(txs: Tx[], ym: string) {
  let income = 0, expense = 0;
  for (const t of txs) {
    if (!inMonth(t, ym)) continue;
    if (t.type === 'income') income += t.amount;
    else if (t.type === 'expense') expense += t.amount;
  }
  return { income, expense };
}

export function spendByCategory(txs: Tx[], ym: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of txs)
    if (t.type === 'expense' && inMonth(t, ym) && t.categoryId) map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
  return map;
}

export interface Track { limit: number; spent: number; remaining: number; over: number; pct: number }
const track = (limit: number, spent: number): Track => ({
  limit,
  spent,
  remaining: limit - spent,
  over: Math.max(0, spent - limit),
  pct: limit > 0 ? spent / limit : spent > 0 ? 1 : 0,
});

/** Presupuesto general (sobre todos los gastos) y límites por categoría (seguimiento, no se suman). */
export function budgetStatus(budgets: Budget[], txs: Tx[], ym: string) {
  const { expense } = monthSummary(txs, ym);
  const byCat = spendByCategory(txs, ym);
  const g = budgets.find((b) => b.categoryId === null);
  return {
    general: g ? track(g.amount, expense) : null,
    categories: budgets
      .filter((b) => b.categoryId)
      .map((b) => ({ budget: b, ...track(b.amount, byCat.get(b.categoryId!) ?? 0) })),
  };
}

/** Categorías ordenadas por uso (más usadas primero), manteniendo el orden original como desempate. */
export function frequentCategories(categories: Category[], txs: Tx[], kind: CatKind): Category[] {
  const count = new Map<string, number>();
  for (const t of txs) if (t.categoryId) count.set(t.categoryId, (count.get(t.categoryId) ?? 0) + 1);
  return categories
    .filter((c) => c.kind === kind)
    .map((c, i) => ({ c, i, n: count.get(c.id) ?? 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.c);
}

export const sortTxs = (txs: Tx[]) =>
  [...txs].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
