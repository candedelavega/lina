import { useMemo, useState } from 'react';
import { AmountInput } from '../components/forms';
import { Confirm, Empty, Money, Progress } from '../components/ui';
import { budgetStatus, isPaid, plannedSummary, totalBalance } from '../lib/calc';
import { addMonths, currentMonth, dayLabel, monthLabel, todayISO } from '../lib/dates';
import { centsToInput, formatARS, parseAmount } from '../lib/money';
import type { Planned as PlannedItem } from '../lib/types';
import { uid } from '../lib/types';
import { useStore } from '../store';

interface Props { month: string; setMonth: (m: string) => void; onPay: (p: PlannedItem) => void }

export function Planned({ month, setMonth, onPay }: Props) {
  const { view, space, savePlanned, deletePlanned, unpayPlanned, copyPlanned, notify } = useStore();
  const [editing, setEditing] = useState<PlannedItem | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [askDel, setAskDel] = useState<PlannedItem | null>(null);

  const txIds = useMemo(() => new Set(view.transactions.map((t) => t.id)), [view]);
  const items = useMemo(
    () => view.planned
      .filter((p) => p.month === month)
      .sort((a, b) => Number(isPaid(a, txIds)) - Number(isPaid(b, txIds)) || (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9') || a.createdAt - b.createdAt),
    [view, month, txIds],
  );
  const sum = plannedSummary(view.planned, view.transactions, month);
  const balance = totalBalance(view.accounts, view.transactions);
  const budget = budgetStatus(view.budgets, view.transactions, month).general;
  const next = addMonths(month, 1);
  const isPast = month < currentMonth();
  const cats = view.categories.filter((c) => c.kind === 'expense');

  const reset = (p: PlannedItem | null) => {
    setEditing(p);
    setName(p?.name ?? '');
    setAmount(p ? centsToInput(p.amount) : '');
    setCategoryId(p?.categoryId ?? '');
    setDueDate(p?.dueDate ?? '');
    setErr(null);
  };

  const submit = async () => {
    const amt = parseAmount(amount);
    if (!name.trim()) return setErr('Poné qué tenés que pagar (por ejemplo: Alquiler).');
    if (!amt) return setErr('Ingresá un importe mayor a cero.');
    if (dueDate && dueDate.slice(0, 7) !== month) return setErr(`El vencimiento tiene que ser en ${monthLabel(month)}.`);
    const p: PlannedItem = { id: editing?.id ?? uid(), spaceId: space.id, month, name: name.trim(), amount: amt, createdAt: editing?.createdAt ?? Date.now() };
    if (categoryId) p.categoryId = categoryId;
    if (dueDate) p.dueDate = dueDate;
    if (editing?.paidTxId) p.paidTxId = editing.paidTxId;
    await savePlanned(p);
    notify(editing ? 'Gasto previsto actualizado' : `«${p.name}» agregado a ${monthLabel(month)}`);
    reset(null);
  };

  return (
    <div className="stack">
      {month === currentMonth() && (
        <button className="plan-next" onClick={() => setMonth(next)}>
          <span>¿Planificás el mes que viene?</span><strong>Ir a {monthLabel(next)} →</strong>
        </button>
      )}

      <section className="card plan-summary" aria-label={`Previstos de ${monthLabel(month)}`}>
        <p className="eyebrow">Previsto para {monthLabel(month)}</p>
        <p className="plan-total" data-testid="previsto-total"><Money cents={sum.total} /></p>
        <Progress pct={sum.total ? sum.paid / sum.total : 0} />
        <div className="plan-split">
          <div><span className="eyebrow">Pagado</span><Money cents={sum.paid} className="amt-income" /></div>
          <div><span className="eyebrow">Falta pagar</span><span data-testid="previsto-pendiente"><Money cents={sum.pending} /></span></div>
        </div>
        {sum.pending > 0 && !isPast && (
          <p className="plan-note">
            Hoy tenés <strong>{formatARS(balance)}</strong>. Si pagás todo lo pendiente te quedarían{' '}
            <strong className={balance - sum.pending < 0 ? 'amt-over' : ''} data-testid="previsto-despues">{formatARS(balance - sum.pending)}</strong>.
          </p>
        )}
        {budget && sum.total > 0 && (
          <p className="plan-note">
            {sum.total > budget.limit
              ? <>Lo previsto supera tu presupuesto de {formatARS(budget.limit)} por <strong className="amt-over">{formatARS(sum.total - budget.limit)}</strong>.</>
              : <>Lo previsto ocupa el {Math.round((sum.total / budget.limit) * 100)}% de tu presupuesto: te quedan {formatARS(budget.limit - sum.total)} para el resto.</>}
          </p>
        )}
      </section>

      <section className="card">
        <div className="card-title-row">
          <h2 className="card-title">Por pagar</h2>
          {items.length > 0 && (
            <button className="link" onClick={async () => { const n = await copyPlanned(month, next); notify(n ? `${n} copiados a ${monthLabel(next)}` : `Ya estaban en ${monthLabel(next)}`); }}>
              Copiar a {monthLabel(next).split(' ')[0]}
            </button>
          )}
        </div>
        {items.length === 0 ? (
          <Empty title="Nada planificado todavía">Anotá alquiler, tarjeta, servicios, cuotas… y marcalos a medida que los pagás.</Empty>
        ) : (
          <ul className="plan-list">
            {items.map((p) => {
              const paid = isPaid(p, txIds);
              const cat = view.categories.find((c) => c.id === p.categoryId);
              const overdue = !paid && p.dueDate && p.dueDate < todayISO();
              return (
                <li key={p.id} className={paid ? 'is-paid' : ''} data-testid={`previsto-${p.name}`}>
                  <span className="plan-check" aria-hidden>{paid ? '✓' : cat?.icon ?? '○'}</span>
                  <span className="plan-main">
                    <span className="plan-name">{p.name}</span>
                    <span className={`plan-sub ${overdue ? 'amt-over' : ''}`}>
                      {paid ? 'Pagado' : p.dueDate ? `${overdue ? 'Venció' : 'Vence'} ${dayLabel(p.dueDate)}` : 'Sin vencimiento'}
                      {cat ? ` · ${cat.name}` : ''}
                    </span>
                  </span>
                  <Money cents={p.amount} className="plan-amount" />
                  <span className="plan-actions">
                    {paid
                      ? <button className="link" onClick={() => unpayPlanned(p.id)}>Marcar pendiente</button>
                      : <button className="btn btn-soft btn-sm" onClick={() => onPay(p)}>Pagar</button>}
                    <button className="link" onClick={() => reset(p)}>Editar</button>
                    <button className="link link-danger" onClick={() => setAskDel(p)}>Eliminar</button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <form className="card form-card" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <h2 className="card-title">{editing ? `Editar «${editing.name}»` : `Agregar a ${monthLabel(month)}`}</h2>
        <div className="form-grid">
          <label className="mini-field"><span>Qué tengo que pagar</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Alquiler" maxLength={60} />
          </label>
          <label className="mini-field"><span>Importe</span><AmountInput value={amount} onChange={setAmount} aria-label="Importe previsto" /></label>
          <label className="mini-field"><span>Categoría (opcional)</span>
            <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Sin categoría</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
          </label>
          <label className="mini-field"><span>Vence (opcional)</span>
            <input className="input" type="date" value={dueDate} min={`${month}-01`} max={`${month}-31`} onChange={(e) => setDueDate(e.target.value)} />
          </label>
        </div>
        {err && <p className="form-error" role="alert">{err}</p>}
        <div className="row">
          <button className="btn btn-primary" type="submit">{editing ? 'Guardar cambios' : 'Agregar'}</button>
          {editing && <button type="button" className="btn btn-ghost" onClick={() => reset(null)}>Cancelar</button>}
        </div>
        <p className="muted small">Al tocar «Pagar» se registra el gasto con estos datos y queda marcado como pagado. Si después eliminás ese movimiento, vuelve a pendiente.</p>
      </form>

      {askDel && (
        <Confirm title={`¿Eliminar «${askDel.name}»?`} body="Se quita de la planificación. Si ya lo pagaste, el movimiento registrado se conserva." confirmLabel="Eliminar" danger
          onCancel={() => setAskDel(null)} onConfirm={async () => { await deletePlanned(askDel.id); setAskDel(null); notify('Gasto previsto eliminado'); }} />
      )}
    </div>
  );
}
