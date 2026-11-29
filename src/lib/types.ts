export type TxType = 'expense' | 'income' | 'transfer';
export type CatKind = 'expense' | 'income';

export interface Space { id: string; name: string; createdAt: number }
export interface Account { id: string; spaceId: string; name: string; initial: number; createdAt: number }
export interface Category { id: string; spaceId: string; name: string; kind: CatKind; icon: string; createdAt: number }
export interface Tx {
  id: string; spaceId: string; type: TxType;
  /** centavos enteros, siempre positivo */
  amount: number;
  accountId: string;
  /** solo transferencias */
  toAccountId?: string;
  /** solo ingresos y gastos */
  categoryId?: string;
  /** fecha local YYYY-MM-DD */
  date: string;
  note: string;
  createdAt: number; updatedAt: number;
  recurringId?: string;
}
/** categoryId null = presupuesto mensual general */
export interface Budget { id: string; spaceId: string; categoryId: string | null; amount: number }
export interface Recurring {
  id: string; spaceId: string; type: CatKind; amount: number;
  accountId: string; categoryId: string; note: string;
  frequency: 'weekly' | 'monthly';
  startDate: string;
  /** última ocurrencia ya registrada */
  lastDate: string | null;
  active: boolean; createdAt: number;
}
export interface Data {
  spaces: Space[]; accounts: Account[]; categories: Category[];
  transactions: Tx[]; budgets: Budget[]; recurrings: Recurring[];
}
export const STORE_NAMES = ['spaces', 'accounts', 'categories', 'transactions', 'budgets', 'recurrings'] as const;
export type StoreName = (typeof STORE_NAMES)[number];

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
