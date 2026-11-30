import { describe, expect, it } from 'vitest';
import { makeBackup, transactionsToCSV, validateBackup } from './backup';
import { accountBalances, budgetStatus, monthSummary, plannedSummary, totalBalance } from './calc';
import { addDays, addMonths, isISODate } from './dates';
import { formatARS, parseAmount } from './money';
import { occurrences } from './recurrence';
import type { Account, Budget, Data, Planned, Tx } from './types';

describe('montos', () => {
  it('acepta coma decimal y puntos de miles', () => {
    expect(parseAmount('15.000')).toBe(1_500_000);
    expect(parseAmount('15000')).toBe(1_500_000);
    expect(parseAmount('15.000,50')).toBe(1_500_050);
    expect(parseAmount('1250,5')).toBe(125_050);
    expect(parseAmount('$ 100.000')).toBe(10_000_000);
    expect(parseAmount('12.5')).toBe(1250);
    expect(parseAmount('0,1')).toBe(10);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('1,234')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
  it('formatea en estilo argentino', () => {
    expect(formatARS(8_500_000).replace(/\u00a0/g, ' ')).toBe('$ 85.000');
    expect(formatARS(1_500_050).replace(/\u00a0/g, ' ')).toBe('$ 15.000,50');
    expect(formatARS(-1_200_000).replace(/\u00a0/g, ' ')).toBe('−$ 12.000');
    expect(formatARS(100).replace(/\u00a0/g, ' ')).toBe('$ 1');
    expect(formatARS(123_456_789_00).replace(/\u00a0/g, ' ')).toBe('$ 123.456.789');
  });
});

describe('fechas locales', () => {
  it('suma días y meses sin corrimientos', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(isISODate('2026-02-30')).toBe(false);
  });
});

const S = 'sp';
const acc = (id: string, initial: number): Account => ({ id, spaceId: S, name: id, initial, createdAt: 0 });
let n = 0;
const tx = (p: Partial<Tx>): Tx => ({ id: `t${n++}`, spaceId: S, type: 'expense', amount: 0, accountId: 'banco', date: '2026-11-10', note: '', createdAt: n, updatedAt: n, ...p });

describe('recorrido de verificación', () => {
  const accounts = [acc('efectivo', 0), acc('banco', 10_000_000)];
  const budgets: Budget[] = [{ id: 'g', spaceId: S, categoryId: null, amount: 5_000_000 }];
  const gasto = tx({ type: 'expense', amount: 1_500_000, accountId: 'banco', categoryId: 'super' });
  const transf = tx({ type: 'transfer', amount: 2_000_000, accountId: 'banco', toAccountId: 'efectivo' });

  it('gasto + transferencia', () => {
    const txs = [gasto, transf];
    const b = accountBalances(accounts, txs);
    expect(b.get('banco')).toBe(6_500_000);
    expect(b.get('efectivo')).toBe(2_000_000);
    expect(totalBalance(accounts, txs)).toBe(8_500_000);
    expect(monthSummary(txs, '2026-11')).toEqual({ income: 0, expense: 1_500_000 });
    expect(budgetStatus(budgets, txs, '2026-11').general?.remaining).toBe(3_500_000);
  });
  it('editar el gasto a 12.000 recalcula todo', () => {
    const txs = [{ ...gasto, amount: 1_200_000 }, transf];
    expect(totalBalance(accounts, txs)).toBe(8_800_000);
    expect(budgetStatus(budgets, txs, '2026-11').general?.remaining).toBe(3_800_000);
  });
  it('el saldo inicial no es ingreso del mes', () => {
    expect(monthSummary([], '2026-11').income).toBe(0);
    expect(totalBalance(accounts, [])).toBe(10_000_000);
  });
  it('límites por categoría informan el exceso y no se suman al general', () => {
    const bs: Budget[] = [...budgets, { id: 'l', spaceId: S, categoryId: 'super', amount: 1_000_000 }];
    const st = budgetStatus(bs, [gasto], '2026-11');
    expect(st.categories[0].over).toBe(500_000);
    expect(st.general?.limit).toBe(5_000_000);
  });
});

describe('gastos previstos', () => {
  const base = { spaceId: S, createdAt: 0 };
  const items: Planned[] = [
    { ...base, id: 'a', month: '2026-12', name: 'Alquiler', amount: 25_000_000 },
    { ...base, id: 'b', month: '2026-12', name: 'Internet', amount: 1_800_000, paidTxId: 'pago' },
    { ...base, id: 'c', month: '2026-12', name: 'Luz', amount: 900_000, paidTxId: 'borrado' },
    { ...base, id: 'd', month: '2027-01', name: 'Seguro', amount: 1_000_000 },
  ];
  it('suma total, pagado y pendiente del mes', () => {
    const s = plannedSummary(items, [tx({ id: 'pago', amount: 1_800_000 })], '2026-12');
    expect(s).toEqual({ total: 27_700_000, paid: 1_800_000, pending: 25_900_000, pendingCount: 2, count: 3 });
  });
  it('si se elimina el movimiento del pago, vuelve a pendiente', () => {
    expect(plannedSummary(items, [], '2026-12').paid).toBe(0);
  });
});

describe('recurrencias', () => {
  it('mensual el 31 usa el último día y conserva el día original', () => {
    expect(occurrences({ frequency: 'monthly', startDate: '2026-01-31' }, null, '2026-05-31')).toEqual([
      '2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31',
    ]);
    expect(occurrences({ frequency: 'monthly', startDate: '2027-12-31' }, null, '2028-03-01')).toEqual(['2027-12-31', '2028-01-31', '2028-02-29']);
  });
  it('semanal y solo lo pendiente', () => {
    const r = { frequency: 'weekly' as const, startDate: '2026-11-02' };
    expect(occurrences(r, null, '2026-11-29')).toEqual(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23']);
    expect(occurrences(r, '2026-11-23', '2026-11-29')).toEqual([]);
    expect(occurrences(r, '2026-11-16', '2026-11-30')).toEqual(['2026-11-23', '2026-11-30']);
  });
  it('fecha futura no genera nada todavía', () => {
    expect(occurrences({ frequency: 'monthly', startDate: '2026-12-05' }, null, '2026-11-29')).toEqual([]);
  });
});

describe('respaldo', () => {
  const data: Data = {
    spaces: [{ id: S, name: 'Personal', createdAt: 1 }],
    accounts: [acc('banco', 100), acc('efectivo', 0)],
    categories: [{ id: 'super', spaceId: S, name: 'Supermercado', kind: 'expense', icon: '🛒', createdAt: 1 }],
    transactions: [tx({ id: 'a', amount: 500, categoryId: 'super', note: 'con; punto y coma' }), tx({ id: 'b', type: 'transfer', amount: 50, toAccountId: 'efectivo' })],
    budgets: [{ id: 'g', spaceId: S, categoryId: null, amount: 1000 }],
    recurrings: [{ id: 'r', spaceId: S, type: 'expense', amount: 100, accountId: 'banco', categoryId: 'super', note: '', frequency: 'monthly', startDate: '2026-01-31', lastDate: null, active: true, createdAt: 1 }],
    planned: [
      { id: 'p1', spaceId: S, month: '2026-12', name: 'Alquiler', amount: 30000, dueDate: '2026-12-10', createdAt: 1 },
      { id: 'p2', spaceId: S, month: '2026-12', name: 'Super', amount: 500, categoryId: 'super', paidTxId: 'a', createdAt: 2 },
    ],
  };
  it('una copia anterior sin «planned» sigue siendo válida', () => {
    const old = JSON.parse(JSON.stringify(makeBackup(data)));
    delete old.data.planned;
    const r = validateBackup(old);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.planned).toEqual([]);
  });
  it('una copia propia es válida y conserva todo', () => {
    const r = validateBackup(JSON.parse(JSON.stringify(makeBackup(data, S))));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toEqual(data);
  });
  it('rechaza archivos inválidos', () => {
    expect(validateBackup({ foo: 1 }).ok).toBe(false);
    expect(validateBackup(null).ok).toBe(false);
    const bad = JSON.parse(JSON.stringify(makeBackup(data)));
    bad.data.transactions[0].amount = 12.5;
    expect(validateBackup(bad).ok).toBe(false);
    const orphan = JSON.parse(JSON.stringify(makeBackup(data)));
    orphan.data.transactions[0].accountId = 'nope';
    expect(validateBackup(orphan).ok).toBe(false);
  });
  it('CSV con punto y coma y coma decimal', () => {
    const csv = transactionsToCSV(data, data.transactions);
    expect(csv).toContain('Gasto;5,00;banco;;Supermercado;"con; punto y coma";Personal');
    expect(csv).toContain('Transferencia;0,50;banco;efectivo');
  });
});
