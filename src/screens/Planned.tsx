import { useMemo, useRef, useState } from 'react';
import { AmountInput } from '../components/forms';
import { IconPlus } from '../components/icons';
import { Confirm, Money, Progress } from '../components/ui';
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
  const [moreOpts, setMoreOpts] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [askDel, setAskDel] = useState<PlannedItem | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const txIds = useMemo(() => new Set(view.transactions.map((t) => t.id)), [view]);
  // orden de carga: la lista se lee como una planilla, renglón por renglón
  const items = useMemo(() => view.planned.filter((p) => p.month === month).sort((a, b) => a.createdAt - b.createdAt), [view, month]);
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
    setMoreOpts(!!(p?.categoryId || p?.dueDate));
    setErr(null);
  };

  const submit = async () => {
    const amt = parseAmount(amount);
    if (!name.trim()) { setErr('Escribí el detalle (por ejemplo: Gym).'); nameRef.current?.focus(); return; }
    if (!amt) return setErr('Ingresá el monto (por ejemplo: 85.000).');
    if (dueDate && dueDate.slice(0, 7) !== month) return setErr(`El vencimiento tiene que ser en ${monthLabel(month)}.`);
    const p: PlannedItem = { id: editing?.id ?? uid(), spaceId: space.id, month, name: name.trim(), amount: amt, createdAt: editing?.createdAt ?? Date.now() };
    if (categoryId) p.categoryId = categoryId;
    if (dueDate) p.dueDate = dueDate;
    if (editing?.paidTxId) p.paidTxId = editing.paidTxId;
    await savePlanned(p);
    if (editing) notify('Renglón actualizado');
    reset(null);
    // listo para cargar el siguiente renglón; se enfoca después de que se vacíen los campos
    requestAnimationFrame(() => nameRef.current?.focus());
  };

  return (
    <div className="stack">
      {month === currentMonth() && (
        <button className="plan-next" onClick={() => setMonth(next)}>
          <span>¿Planificás el mes que viene?</span><strong>Ir a {monthLabel(next)} →</strong>
        </button>
      )}

      <section className="card plan-sheet" aria-label={`Previstos de ${monthLabel(month)}`}>
        <div className="plan-head">
          <span className="eyebrow">Previsto · {monthLabel(month)}</span>
          <span className="plan-total" data-testid="previsto-total"><Money cents={sum.total} /></span>
        </div>

        <form className="plan-quick" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label className="plan-quick-name">
            <span className="sr-only">Detalle</span>
            <input ref={nameRef} className="input" value={name} onChange={(e) => { setName(e.target.value); setErr(null); }}
              placeholder="Detalle" maxLength={60} enterKeyHint="next" aria-label="Detalle" />
          </label>
          <AmountInput value={amount} onChange={(v) => { setAmount(v); setErr(null); }} aria-label="Monto" placeholder="Monto" enterKeyHint="done" />
          <button className="btn btn-primary plan-add" type="submit" aria-label={editing ? 'Guardar renglón' : 'Agregar a la lista'}>
            {editing ? 'Guardar' : <IconPlus width={22} />}
          </button>
          {moreOpts && (
            <div className="plan-opts">
              <label className="mini-field"><span>Categoría</span>
                <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Sin categoría</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
                </select>
              </label>
              <label className="mini-field"><span>Vence</span>
                <input className="input" type="date" value={dueDate} min={`${month}-01`} max={`${month}-31`} onChange={(e) => setDueDate(e.target.value)} />
              </label>
            </div>
          )}
          <div className="plan-quick-foot">
            <button type="button" className="link" onClick={() => setMoreOpts((v) => !v)}>{moreOpts ? 'Menos opciones' : 'Más opciones (categoría, vencimiento)'}</button>
            {editing && <button type="button" className="link" onClick={() => reset(null)}>Cancelar edición</button>}
          </div>
          {err && <p className="form-error" role="alert">{err}</p>}
        </form>

        {items.length === 0 ? (
          <p className="muted plan-empty">Escribí el detalle y el monto, y tocá <strong>+</strong>. Cada renglón se suma al total.</p>
        ) : (
          <ul className="plan-rows">
            {items.map((p) => {
              const paid = isPaid(p, txIds);
              const cat = view.categories.find((c) => c.id === p.categoryId);
              const overdue = !paid && p.dueDate && p.dueDate < todayISO();
              const extra = [paid ? 'Pagado' : p.dueDate ? `${overdue ? 'Venció' : 'Vence'} ${dayLabel(p.dueDate)}` : '', cat ? `${cat.icon} ${cat.name}` : ''].filter(Boolean).join(' · ');
              return (
                <li key={p.id} className={`${paid ? 'is-paid' : ''} ${open === p.id ? 'is-open' : ''} ${editing?.id === p.id ? 'is-editing' : ''}`} data-testid={`previsto-${p.name}`}>
                  <button className="plan-row" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
                    <span className="plan-mark" aria-hidden>{paid ? '✓' : ''}</span>
                    <span className="plan-detail">
                      <span className="plan-name">{p.name}</span>
                      {extra && <span className={`plan-sub ${overdue ? 'amt-over' : ''}`}>{extra}</span>}
                    </span>
                    <span className="plan-dots" aria-hidden />
                    <Money cents={p.amount} className="plan-amount" />
                  </button>
                  {open === p.id && (
                    <div className="plan-actions">
                      {paid
                        ? <button className="link" onClick={() => unpayPlanned(p.id)}>Marcar pendiente</button>
                        : <button className="btn btn-soft btn-sm" onClick={() => onPay(p)}>Pagar</button>}
                      <button className="link" onClick={() => { reset(p); setOpen(null); nameRef.current?.focus(); }}>Editar</button>
                      <button className="link link-danger" onClick={() => setAskDel(p)}>Eliminar</button>
                    </div>
                  )}
                </li>
              );
            })}
            <li className="plan-total-row">
              <span>Total</span>
              <span className="plan-dots" aria-hidden />
              <Money cents={sum.total} />
            </li>
          </ul>
        )}

        {items.length > 0 && (
          <div className="plan-sheet-foot">
            <span className="muted small">Tocá un renglón para pagarlo, editarlo o borrarlo.</span>
            <button className="link" onClick={async () => { const n = await copyPlanned(month, next); notify(n ? `${n} copiados a ${monthLabel(next)}` : `Ya estaban en ${monthLabel(next)}`); }}>
              Copiar a {monthLabel(next).split(' ')[0]}
            </button>
          </div>
        )}
      </section>

      {sum.total > 0 && (
        <section className="card plan-summary">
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
          {budget && (
            <p className="plan-note">
              {sum.total > budget.limit
                ? <>Lo previsto supera tu presupuesto de {formatARS(budget.limit)} por <strong className="amt-over">{formatARS(sum.total - budget.limit)}</strong>.</>
                : <>Lo previsto ocupa el {Math.round((sum.total / budget.limit) * 100)}% de tu presupuesto: te quedan {formatARS(budget.limit - sum.total)} para el resto.</>}
            </p>
          )}
        </section>
      )}

      {askDel && (
        <Confirm title={`¿Eliminar «${askDel.name}»?`} body="Se quita de la lista. Si ya lo pagaste, el gasto registrado se conserva." confirmLabel="Eliminar" danger
          onCancel={() => setAskDel(null)} onConfirm={async () => { await deletePlanned(askDel.id); setAskDel(null); setOpen(null); notify('Renglón eliminado'); }} />
      )}
    </div>
  );
}
