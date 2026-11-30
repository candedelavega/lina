import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { frequentCategories } from '../lib/calc';
import { ACCOUNT_SUGGESTIONS } from '../lib/defaults';
import { addDays, dayLabel, todayISO } from '../lib/dates';
import { centsToInput, formatARS, parseAmount } from '../lib/money';
import type { Recurring, Tx, TxType } from '../lib/types';
import { uid } from '../lib/types';
import { useStore } from '../store';
import { Confirm, Sheet } from './ui';

/** Datos de un gasto previsto que se está pagando */
export interface PayPrefill { plannedId: string; name: string; amount: number; categoryId?: string }
export type SheetState = { mode: 'new'; type?: TxType; date?: string; pay?: PayPrefill } | { mode: 'edit'; tx: Tx };

const TYPE_LABEL: Record<TxType, string> = { expense: 'Gasto', income: 'Ingreso', transfer: 'Transferencia' };
const TOP = 8;

export function MovementSheet({ state, onClose }: { state: SheetState; onClose: () => void }) {
  const { view, space, lastAccountId, saveTx, deleteTx, saveAccount, saveRecurring, notify } = useStore();
  const editing = state.mode === 'edit' ? state.tx : null;
  const pay = state.mode === 'new' ? state.pay : undefined;
  const accounts = view.accounts;

  const defaultAccount = editing?.accountId ?? (accounts.some((a) => a.id === lastAccountId) ? lastAccountId! : accounts[0]?.id ?? '');
  const [type, setType] = useState<TxType>(editing?.type ?? (state.mode === 'new' ? state.type ?? 'expense' : 'expense'));
  const [amountText, setAmountText] = useState(editing ? centsToInput(editing.amount) : pay ? centsToInput(pay.amount) : '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? pay?.categoryId ?? '');
  const [accountId, setAccountId] = useState(defaultAccount);
  const [toAccountId, setToAccountId] = useState(editing?.toAccountId ?? accounts.find((a) => a.id !== defaultAccount)?.id ?? '');
  const [date, setDate] = useState(editing?.date ?? ((state.mode === 'new' && state.date) || todayISO()));
  const [note, setNote] = useState(editing?.note ?? pay?.name ?? '');
  const [repeat, setRepeat] = useState<'none' | 'weekly' | 'monthly'>('none');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  // Ids fijados al abrir: si se toca "Guardar" dos veces, se sobrescribe el mismo registro, nunca se duplica.
  const txId = useRef(editing?.id ?? uid());
  const recId = useRef(uid());
  const savingRef = useRef(false);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => amountRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, []);

  const kind = type === 'income' ? 'income' : 'expense';
  const cats = useMemo(() => frequentCategories(view.categories, view.transactions, kind), [view, kind]);
  const [showAll, setShowAll] = useState(() => cats.findIndex((c) => c.id === categoryId) >= TOP);
  const visibleCats = showAll ? cats : cats.slice(0, TOP);

  const changeType = (t: TxType) => {
    setType(t);
    setError(null);
    if (t !== 'transfer' && !view.categories.some((c) => c.id === categoryId && c.kind === (t === 'income' ? 'income' : 'expense'))) setCategoryId('');
    if (t === 'transfer') setRepeat('none');
  };

  const quickAccount = async (name: string) => {
    const id = uid();
    await saveAccount({ id, spaceId: space.id, name, initial: 0, createdAt: Date.now() });
    if (!accountId) setAccountId(id);
    else if (type === 'transfer' && !toAccountId) setToAccountId(id);
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (savingRef.current) return;
    const amount = parseAmount(amountText);
    if (!amount || amount <= 0) return setError('Ingresá un importe mayor a cero (por ejemplo 15.000 o 1250,50).');
    if (!accountId) return setError('Elegí una cuenta.');
    if (type === 'transfer') {
      if (!toAccountId) return setError('Elegí la cuenta de destino.');
      if (toAccountId === accountId) return setError('La cuenta de origen y la de destino tienen que ser distintas.');
    } else if (!categoryId) return setError('Elegí una categoría.');

    savingRef.current = true;
    setSaving(true);
    try {
      if (!editing && repeat !== 'none' && type !== 'transfer') {
        const rec: Recurring = {
          id: recId.current, spaceId: space.id, type, amount, accountId, categoryId, note: note.trim(),
          frequency: repeat, startDate: date, lastDate: null, active: true, createdAt: Date.now(),
        };
        await saveRecurring(rec);
        notify(date > todayISO() ? `Programado desde el ${dayLabel(date)}` : `${TYPE_LABEL[type]} recurrente guardado`);
      } else {
        const now = Date.now();
        const tx: Tx = {
          id: txId.current, spaceId: space.id, type, amount, accountId, date, note: note.trim(),
          createdAt: editing?.createdAt ?? now, updatedAt: now,
        };
        if (type === 'transfer') tx.toAccountId = toAccountId;
        else tx.categoryId = categoryId;
        if (editing?.recurringId) tx.recurringId = editing.recurringId;
        await saveTx(tx, pay?.plannedId);
        notify(editing ? 'Cambios guardados' : pay ? `«${pay.name}» pagado` : `${TYPE_LABEL[type]} de ${formatARS(amount)} guardado`);
      }
      onClose();
    } catch (err) {
      savingRef.current = false;
      setSaving(false);
      setError('No se pudo guardar. Probá de nuevo.');
      console.error(err);
    }
  };

  const today = todayISO(), yesterday = addDays(today, -1);

  return (
    <>
      <Sheet
        title={editing ? 'Editar movimiento' : pay ? `Pagar «${pay.name}»` : 'Nuevo movimiento'}
        onClose={onClose}
        footer={
          <div className="foot-row">
            {editing && <button type="button" className="btn btn-ghost-danger" onClick={() => setAskDelete(true)}>Eliminar</button>}
            <button type="submit" form="tx-form" className="btn btn-primary btn-grow" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
          </div>
        }
      >
        <form id="tx-form" onSubmit={submit} className="tx-form" noValidate>
          <div className="segmented" role="tablist" aria-label="Tipo de movimiento">
            {(['expense', 'income', 'transfer'] as TxType[]).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={type === t} className={`seg seg-${t} ${type === t ? 'is-on' : ''}`} onClick={() => changeType(t)}>
                {TYPE_LABEL[t]}
              </button>
            ))}
          </div>

          <label className={`amount-field amt-field-${type}`}>
            <span className="sr-only">Importe</span>
            <span className="amount-currency">$</span>
            <input
              ref={amountRef} id="amount" autoFocus name="amount" inputMode="decimal" autoComplete="off" enterKeyHint="done"
              placeholder="0" value={amountText}
              onChange={(e) => { setAmountText(e.target.value.replace(/[^\d.,]/g, '')); setError(null); }}
              onBlur={() => { const c = parseAmount(amountText); if (c) setAmountText(centsToInput(c)); }}
            />
          </label>

          {type !== 'transfer' && (
            <fieldset className="field">
              <legend>Categoría</legend>
              <div className="chips">
                {visibleCats.map((c) => (
                  <button key={c.id} type="button" className={`chip chip-cat ${categoryId === c.id ? 'is-on' : ''}`} aria-pressed={categoryId === c.id}
                    onClick={() => { setCategoryId(c.id); setError(null); }}>
                    <span aria-hidden>{c.icon}</span>{c.name}
                  </button>
                ))}
                {cats.length > TOP && (
                  <button type="button" className="chip chip-more" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Menos' : `+${cats.length - TOP} más`}</button>
                )}
              </div>
            </fieldset>
          )}

          <fieldset className="field">
            <legend>{type === 'transfer' ? 'Desde' : 'Cuenta'}</legend>
            {accounts.length === 0 ? (
              <div className="chips">
                <span className="muted small">Todavía no tenés cuentas. Creá una con un toque:</span>
                {ACCOUNT_SUGGESTIONS.map((n) => <button key={n} type="button" className="chip" onClick={() => quickAccount(n)}>+ {n}</button>)}
              </div>
            ) : (
              <div className="chips">
                {accounts.map((a) => (
                  <button key={a.id} type="button" className={`chip ${accountId === a.id ? 'is-on' : ''}`} aria-pressed={accountId === a.id} onClick={() => setAccountId(a.id)}>{a.name}</button>
                ))}
              </div>
            )}
          </fieldset>

          {type === 'transfer' && (
            <fieldset className="field">
              <legend>Hacia</legend>
              <div className="chips">
                {accounts.filter((a) => a.id !== accountId).map((a) => (
                  <button key={a.id} type="button" className={`chip ${toAccountId === a.id ? 'is-on' : ''}`} aria-pressed={toAccountId === a.id} onClick={() => setToAccountId(a.id)}>{a.name}</button>
                ))}
                {accounts.length < 2 && ACCOUNT_SUGGESTIONS.filter((n) => !accounts.some((a) => a.name === n)).map((n) => (
                  <button key={n} type="button" className="chip" onClick={() => quickAccount(n)}>+ {n}</button>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="field">
            <legend>Fecha</legend>
            <div className="chips">
              <button type="button" className={`chip ${date === today ? 'is-on' : ''}`} onClick={() => setDate(today)}>Hoy</button>
              <button type="button" className={`chip ${date === yesterday ? 'is-on' : ''}`} onClick={() => setDate(yesterday)}>Ayer</button>
              <input type="date" className="input input-date" aria-label="Elegir fecha" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            </div>
          </fieldset>

          <label className="field">
            <span className="legend">Nota <span className="muted">(opcional)</span></span>
            <input className="input" value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} placeholder={type === 'transfer' ? 'Ej: retiro del cajero' : 'Ej: compra de la semana'} />
          </label>

          {!editing && !pay && type !== 'transfer' && (
            <fieldset className="field">
              <legend>Repetir</legend>
              <div className="chips">
                {([['none', 'No'], ['weekly', 'Cada semana'], ['monthly', 'Cada mes']] as const).map(([v, l]) => (
                  <button key={v} type="button" className={`chip ${repeat === v ? 'is-on' : ''}`} aria-pressed={repeat === v} onClick={() => setRepeat(v)}>{l}</button>
                ))}
              </div>
            </fieldset>
          )}
          {editing?.recurringId && <p className="muted small">Este movimiento viene de una recurrencia. Los cambios afectan solo a esta fecha.</p>}

          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" hidden aria-hidden tabIndex={-1} />
        </form>
      </Sheet>
      {askDelete && editing && (
        <Confirm
          title="¿Eliminar este movimiento?"
          body={<>Se va a eliminar <strong>{TYPE_LABEL[editing.type].toLowerCase()} de {formatARS(editing.amount)}</strong> del {dayLabel(editing.date, true)}. Los saldos y el presupuesto se recalculan.</>}
          confirmLabel="Eliminar" danger
          onCancel={() => setAskDelete(false)}
          onConfirm={async () => { await deleteTx(editing.id); notify('Movimiento eliminado'); onClose(); }}
        />
      )}
    </>
  );
}
