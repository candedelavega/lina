import { useState } from 'react';
import { AmountInput } from '../components/forms';
import { Confirm, Empty, Money, MonthSwitcher, Progress, SpaceSwitcher } from '../components/ui';
import { budgetStatus } from '../lib/calc';
import { monthLabel } from '../lib/dates';
import { centsToInput, formatARS, parseAmount } from '../lib/money';
import type { Planned as PlannedItem } from '../lib/types';
import { useStore } from '../store';
import { Planned } from './Planned';

export type BudgetTab = 'presupuesto' | 'previstos';
interface Props {
  month: string; setMonth: (m: string) => void;
  tab: BudgetTab; setTab: (t: BudgetTab) => void;
  onPay: (p: PlannedItem) => void;
}

export function Budget({ month, setMonth, tab, setTab, onPay }: Props) {
  const { view, setBudget, notify } = useStore();
  const status = budgetStatus(view.budgets, view.transactions, month);
  const g = status.general;
  const [editing, setEditing] = useState(false);
  const [general, setGeneral] = useState('');
  const [newCat, setNewCat] = useState('');
  const [newAmt, setNewAmt] = useState('');
  const [editCat, setEditCat] = useState<string | null>(null);
  const [editAmt, setEditAmt] = useState('');
  const [askRemove, setAskRemove] = useState<string | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);

  const saveGeneral = async () => {
    const c = parseAmount(general);
    if (!c) return setErr('Ingresá un importe mayor a cero.');
    await setBudget(null, c);
    setEditing(false);
    setErr(null);
    notify('Presupuesto guardado');
  };
  const free = view.categories.filter((c) => c.kind === 'expense' && !view.budgets.some((b) => b.categoryId === c.id));

  return (
    <div className="page">
      <header className="page-head">
        <div className="brand-row"><h1 className="page-title">Presupuesto</h1><SpaceSwitcher /></div>
        <MonthSwitcher month={month} setMonth={setMonth} />
      </header>
      <div className="segmented budget-tabs" role="tablist" aria-label="Sección">
        <button role="tab" aria-selected={tab === 'presupuesto'} className={`seg ${tab === 'presupuesto' ? 'is-on' : ''}`} onClick={() => setTab('presupuesto')}>Presupuesto</button>
        <button role="tab" aria-selected={tab === 'previstos'} className={`seg ${tab === 'previstos' ? 'is-on' : ''}`} onClick={() => setTab('previstos')}>Gastos previstos</button>
      </div>

      {tab === 'previstos' ? <Planned month={month} setMonth={setMonth} onPay={onPay} /> : (
      <div className="budget-grid">
        <section className={`card budget-main ${g && g.remaining < 0 ? 'is-over' : ''}`}>
          <p className="eyebrow">Presupuesto mensual general</p>
          {!g || editing ? (
            <form className="inline-form" onSubmit={(e) => { e.preventDefault(); saveGeneral(); }}>
              {!g && <p className="muted">Definí cuánto querés gastar por mes en total. Se aplica a todos los meses de este espacio.</p>}
              <div className="row">
                <AmountInput aria-label="Presupuesto mensual" value={general} onChange={setGeneral} autoFocus={editing} />
                <button className="btn btn-primary" type="submit">Guardar</button>
                {editing && <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>Cancelar</button>}
              </div>
              {err && <p className="form-error">{err}</p>}
            </form>
          ) : (
            <>
              <p className="budget-big" data-testid="budget-remaining">
                {g.remaining < 0 ? <>Te pasaste por <Money cents={g.over} /></> : <><Money cents={g.remaining} /> <span className="budget-big-label">disponibles</span></>}
              </p>
              <Progress pct={g.pct} over={g.remaining < 0} />
              <p className="budget-line">Gastaste <strong>{formatARS(g.spent)}</strong> de {formatARS(g.limit)} en {monthLabel(month)}</p>
              <div className="row">
                <button className="link" onClick={() => { setGeneral(centsToInput(g.limit)); setEditing(true); }}>Cambiar</button>
                <button className="link link-danger" onClick={() => setAskRemove(null)}>Quitar</button>
              </div>
            </>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">Límites por categoría</h2>
          <p className="muted small">Te ayudan a seguir rubros puntuales. Son parte del seguimiento del mes y no se suman al presupuesto general.</p>
          {status.categories.length === 0 ? (
            <Empty title="Sin límites todavía">Por ejemplo: Comida y salidas hasta $ 60.000.</Empty>
          ) : (
            <ul className="limits">
              {status.categories.map((s) => {
                const c = view.categories.find((x) => x.id === s.budget.categoryId);
                const over = s.remaining < 0;
                return (
                  <li key={s.budget.id} className={over ? 'is-over' : ''}>
                    <div className="limit-head">
                      <span className="top-name"><span aria-hidden>{c?.icon}</span> {c?.name}</span>
                      {editCat === s.budget.id ? null : (
                        <span className={over ? 'amt-over' : 'amt-left'}>
                          {over ? <>Superado por <Money cents={s.over} /></> : <>Quedan <Money cents={s.remaining} /></>}
                        </span>
                      )}
                    </div>
                    <Progress pct={s.pct} over={over} />
                    {editCat === s.budget.id ? (
                      <form className="row" onSubmit={async (e) => { e.preventDefault(); const v = parseAmount(editAmt); if (v) { await setBudget(s.budget.categoryId, v); setEditCat(null); } }}>
                        <AmountInput aria-label="Nuevo límite" value={editAmt} onChange={setEditAmt} autoFocus />
                        <button className="btn btn-primary btn-sm" type="submit">Guardar</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditCat(null)}>Cancelar</button>
                      </form>
                    ) : (
                      <div className="limit-foot">
                        <span className="muted small">{formatARS(s.spent)} de {formatARS(s.limit)}</span>
                        <span>
                          <button className="link" onClick={() => { setEditCat(s.budget.id); setEditAmt(centsToInput(s.limit)); }}>Editar</button>
                          <button className="link link-danger" onClick={() => setAskRemove(s.budget.categoryId)}>Quitar</button>
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {free.length > 0 && (
            <form className="add-limit" onSubmit={async (e) => {
              e.preventDefault();
              const v = parseAmount(newAmt);
              if (!newCat || !v) return;
              await setBudget(newCat, v);
              setNewCat(''); setNewAmt('');
              notify('Límite agregado');
            }}>
              <select className="input" value={newCat} onChange={(e) => setNewCat(e.target.value)} aria-label="Categoría">
                <option value="">Elegí una categoría…</option>
                {free.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
              </select>
              <AmountInput aria-label="Límite mensual" value={newAmt} onChange={setNewAmt} />
              <button className="btn btn-soft" type="submit" disabled={!newCat || !parseAmount(newAmt)}>Agregar límite</button>
            </form>
          )}
        </section>
      </div>
      )}

      {askRemove !== undefined && (
        <Confirm title={askRemove === null ? '¿Quitar el presupuesto general?' : '¿Quitar este límite?'} body="Tus movimientos no cambian." confirmLabel="Quitar" danger
          onCancel={() => setAskRemove(undefined)} onConfirm={async () => { await setBudget(askRemove, null); setAskRemove(undefined); }} />
      )}
    </div>
  );
}
