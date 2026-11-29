import { useEffect, useRef, useState, type ReactNode } from 'react';
import { addMonths, currentMonth, dayLabel, monthLabel } from '../lib/dates';
import { formatARS } from '../lib/money';
import type { Data, Tx } from '../lib/types';
import { useStore } from '../store';
import { IconChevron, IconClose, IconRepeat, IconTransfer } from './icons';

export function Money({ cents, sign, className = '' }: { cents: number; sign?: boolean; className?: string }) {
  return <span className={`money ${className}`}>{formatARS(cents, { sign })}</span>;
}

export function MonthSwitcher({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  const isCurrent = month === currentMonth();
  return (
    <div className="month-switcher">
      <button className="icon-btn" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))}><IconChevron dir="left" /></button>
      <span className="month-label" aria-live="polite">{monthLabel(month)}</span>
      <button className="icon-btn" aria-label="Mes siguiente" onClick={() => setMonth(addMonths(month, 1))}><IconChevron /></button>
      {!isCurrent && <button className="chip chip-today" onClick={() => setMonth(currentMonth())}>Volver a hoy</button>}
    </div>
  );
}

export function SpaceSwitcher() {
  const { all, space, setActiveSpace } = useStore();
  return (
    <label className="space-switcher">
      <span className="sr-only">Espacio</span>
      <select value={space.id} onChange={(e) => setActiveSpace(e.target.value)} aria-label="Espacio activo">
        {all.spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <IconChevron dir="down" width={16} height={16} />
    </label>
  );
}

export function Sheet({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
    };
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet ${wide ? 'sheet-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Cerrar" onClick={onClose}><IconClose /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Confirm({ title, body, confirmLabel, danger, onConfirm, onCancel }: {
  title: string; body: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => void | Promise<void>; onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="overlay overlay-center" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        <div className="dialog-body">{body}</div>
        <div className="dialog-actions">
          <button className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancelar</button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy} autoFocus
            onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Progress({ pct, over }: { pct: number; over?: boolean }) {
  const w = Math.min(100, Math.max(0, pct * 100));
  return (
    <div className={`progress ${over ? 'is-over' : pct >= 0.85 ? 'is-warn' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}>
      <span style={{ width: `${w}%` }} />
    </div>
  );
}

export function TxRow({ tx, data, onClick, showDate }: { tx: Tx; data: Data; onClick: () => void; showDate?: boolean }) {
  const cat = data.categories.find((c) => c.id === tx.categoryId);
  const acc = data.accounts.find((a) => a.id === tx.accountId);
  const to = data.accounts.find((a) => a.id === tx.toAccountId);
  const title = tx.type === 'transfer' ? 'Transferencia' : cat?.name ?? (tx.type === 'income' ? 'Ingreso' : 'Gasto');
  const sub = tx.type === 'transfer' ? `${acc?.name ?? '—'} → ${to?.name ?? '—'}` : acc?.name ?? '—';
  return (
    <li>
      <button className="tx-row" onClick={onClick}>
        <span className={`tx-icon tx-icon-${tx.type}`}>{tx.type === 'transfer' ? <IconTransfer width={18} height={18} /> : cat?.icon ?? '•'}</span>
        <span className="tx-main">
          <span className="tx-title">{title}{tx.recurringId && <IconRepeat className="tx-rec" width={13} height={13} aria-label="recurrente" />}</span>
          <span className="tx-sub">{showDate ? `${dayLabel(tx.date)} · ` : ''}{tx.note ? `${tx.note} · ` : ''}{sub}</span>
        </span>
        <Money cents={tx.type === 'expense' ? -tx.amount : tx.amount} sign={tx.type === 'income'} className={`tx-amount amt-${tx.type}`} />
      </button>
    </li>
  );
}

/** Lista agrupada por día con el neto de cada día */
export function TxGroups({ txs, data, onEdit }: { txs: Tx[]; data: Data; onEdit: (t: Tx) => void }) {
  const groups: { date: string; items: Tx[] }[] = [];
  for (const t of txs) {
    const g = groups[groups.length - 1];
    if (g && g.date === t.date) g.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }
  return (
    <div className="tx-groups">
      {groups.map((g) => {
        const net = g.items.reduce((s, t) => s + (t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0), 0);
        return (
          <section key={g.date}>
            <h3 className="group-head"><span>{dayLabel(g.date, true)}</span>{net !== 0 && <Money cents={net} sign />}</h3>
            <ul className="tx-list">{g.items.map((t) => <TxRow key={t.id} tx={t} data={data} onClick={() => onEdit(t)} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}
