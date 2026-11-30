import { useMemo, useState } from 'react';
import { AmountInput, useIsDesktop } from '../components/forms';
import { Flower, IconChevron, IconPlus, Sprig } from '../components/icons';
import { Empty, Money, MonthSwitcher, Progress, SpaceSwitcher, TxGroups, TxRow } from '../components/ui';
import { accountBalances, budgetStatus, inMonth, monthSummary, plannedSummary, sortTxs, spendByCategory } from '../lib/calc';
import { ACCOUNT_SUGGESTIONS } from '../lib/defaults';
import { addMonths, currentMonth, monthLabel } from '../lib/dates';
import { formatARS, parseAmount } from '../lib/money';
import type { Tx } from '../lib/types';
import { uid } from '../lib/types';
import { useStore } from '../store';
import type { Tab } from '../App';

interface Props { month: string; setMonth: (m: string) => void; onNew: () => void; onEdit: (t: Tx) => void; go: (t: Tab) => void; goPlanned: (month?: string) => void }

export function Home({ month, setMonth, onNew, onEdit, go, goPlanned }: Props) {
  const { view, space } = useStore();
  const desktop = useIsDesktop();
  const balances = useMemo(() => accountBalances(view.accounts, view.transactions), [view]);
  const total = [...balances.values()].reduce((a, b) => a + b, 0);
  const { income, expense } = monthSummary(view.transactions, month);
  const budget = budgetStatus(view.budgets, view.transactions, month).general;
  // si el mes actual no tiene previstos pero el que viene sí, se muestra el que viene
  const nextMonth = addMonths(month, 1);
  const planMonth = plannedSummary(view.planned, view.transactions, month).count === 0 && month === currentMonth() ? nextMonth : month;
  const planned = plannedSummary(view.planned, view.transactions, planMonth);
  const monthTxs = useMemo(() => sortTxs(view.transactions.filter((t) => inMonth(t, month))), [view, month]);
  const top = useMemo(() => {
    const m = spendByCategory(view.transactions, month);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, v]) => ({ cat: view.categories.find((c) => c.id === id), v }));
  }, [view, month]);

  if (view.accounts.length === 0 && view.transactions.length === 0) return <Welcome onNew={onNew} spaceName={space.name} />;

  return (
    <div className="page home">
      <header className="page-head">
        <div className="brand-row">
          <span className="wordmark">Lina</span>
          <SpaceSwitcher />
        </div>
        <MonthSwitcher month={month} setMonth={setMonth} />
      </header>

      <div className="home-grid">
        <div className="home-summary">
          <section className="hero" aria-label="Saldo total">
            <Sprig className="hero-sprig" />
            <p className="eyebrow">Saldo total · {space.name}</p>
            <p className="hero-amount" data-testid="saldo-total"><Money cents={total} /></p>
            <ul className="acc-strip">
              {view.accounts.map((a) => (
                <li key={a.id} data-testid={`cuenta-${a.name}`}><span>{a.name}</span><Money cents={balances.get(a.id) ?? 0} /></li>
              ))}
            </ul>
          </section>

          <section className="stats" aria-label={`Resumen de ${monthLabel(month)}`}>
            <div className="stat stat-income">
              <p className="eyebrow">Ingresos</p>
              <p className="stat-amount" data-testid="ingresos-mes"><Money cents={income} /></p>
            </div>
            <div className="stat stat-expense">
              <p className="eyebrow">Gastos</p>
              <p className="stat-amount" data-testid="gastos-mes"><Money cents={expense} /></p>
            </div>
            <button className={`stat stat-budget ${budget && budget.remaining < 0 ? 'is-over' : ''}`} onClick={() => go('presupuesto')}>
              <p className="eyebrow">{budget && budget.remaining < 0 ? 'Presupuesto superado' : 'Disponible del presupuesto'}</p>
              {budget ? (
                <>
                  <p className="stat-amount" data-testid="presupuesto-disponible">
                    {budget.remaining < 0 ? <>por <Money cents={budget.over} /></> : <Money cents={budget.remaining} />}
                  </p>
                  <Progress pct={budget.pct} over={budget.remaining < 0} />
                  <p className="stat-foot">de {formatARS(budget.limit)}</p>
                </>
              ) : (
                <p className="stat-cta">Definir presupuesto →</p>
              )}
            </button>
          </section>

          {planned.count > 0 ? (
            <button className="card plan-home" onClick={() => goPlanned(planMonth)} data-testid="home-previstos">
              <span>
                <span className="eyebrow">Gastos previstos · {monthLabel(planMonth)}</span>
                <span className="plan-home-amount">{planned.pending > 0 ? <><Money cents={planned.pending} /> por pagar</> : 'Todo pagado ✓'}</span>
                <span className="muted small">
                  {planned.pendingCount > 0 ? `${planned.pendingCount} pendiente${planned.pendingCount === 1 ? '' : 's'} de ${planned.count} · ` : ''}
                  después te quedarían {formatARS(total - planned.pending)}
                </span>
              </span>
              <IconChevron />
            </button>
          ) : (
            <button className="plan-next" onClick={() => goPlanned()}>
              <span>Anotá lo que tenés que pagar</span><strong>Planificar gastos →</strong>
            </button>
          )}

          <section className="card">
            <h2 className="card-title">Donde más gastaste</h2>
            {top.length === 0 ? (
              <p className="muted">Sin gastos en {monthLabel(month)}.</p>
            ) : (
              <ul className="top-cats">
                {top.map(({ cat, v }) => (
                  <li key={cat?.id ?? 'x'}>
                    <span className="top-name"><span aria-hidden>{cat?.icon}</span> {cat?.name ?? 'Sin categoría'}</span>
                    <Money cents={v} />
                    <span className="bar"><span style={{ width: `${(v / top[0].v) * 100}%` }} /></span>
                    <span className="top-pct">{expense ? Math.round((v / expense) * 100) : 0}%</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="home-history card">
          <div className="card-title-row">
            <h2 className="card-title">{desktop ? `Movimientos de ${monthLabel(month)}` : 'Últimos movimientos'}</h2>
            <button className="link" onClick={() => go('movimientos')}>Ver todos</button>
          </div>
          {monthTxs.length === 0 ? (
            <Empty title="Nada por acá todavía" action={<button className="btn btn-soft" onClick={onNew}><IconPlus width={18} /> Movimiento</button>}>
              No hay movimientos en {monthLabel(month)}.
            </Empty>
          ) : desktop ? (
            <TxGroups txs={monthTxs} data={view} onEdit={onEdit} />
          ) : (
            <ul className="tx-list">{monthTxs.slice(0, 6).map((t) => <TxRow key={t.id} tx={t} data={view} onClick={() => onEdit(t)} showDate />)}</ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Welcome({ onNew, spaceName }: { onNew: () => void; spaceName: string }) {
  const { saveAccount, space, notify } = useStore();
  const [rows, setRows] = useState(ACCOUNT_SUGGESTIONS.map((name, i) => ({ name, on: i < 2, amount: '' })));
  const [busy, setBusy] = useState(false);
  const create = async () => {
    const chosen = rows.filter((r) => r.on && r.name.trim());
    if (!chosen.length) return;
    setBusy(true);
    for (const [i, r] of chosen.entries())
      await saveAccount({ id: uid(), spaceId: space.id, name: r.name.trim(), initial: parseAmount(r.amount) ?? 0, createdAt: Date.now() + i });
    notify(chosen.length === 1 ? 'Cuenta creada' : `${chosen.length} cuentas creadas`);
  };
  return (
    <div className="page welcome">
      <header className="page-head">
        <div className="brand-row"><span className="wordmark">Lina</span><SpaceSwitcher /></div>
      </header>
      <section className="welcome-hero">
        <Flower className="welcome-flower" />
        <h1>Tu plata, en calma.</h1>
        <p className="lead">Anotá cada gasto en segundos y mirá cuánto te queda del mes. Todo se guarda en este dispositivo, sin registrarte.</p>
        <button className="btn btn-primary btn-lg" onClick={onNew}><IconPlus width={20} /> Registrar mi primer movimiento</button>
      </section>
      <section className="card welcome-accounts">
        <h2 className="card-title">¿Dónde tenés tu dinero en «{spaceName}»?</h2>
        <p className="muted small">Elegí tus cuentas y cargá cuánto tienen hoy. El saldo inicial suma al total, pero no cuenta como ingreso del mes.</p>
        <ul className="setup-list">
          {rows.map((r, i) => (
            <li key={r.name} className={r.on ? 'is-on' : ''}>
              <label className="check">
                <input type="checkbox" checked={r.on} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} />
                <span>{r.name}</span>
              </label>
              <AmountInput aria-label={`Saldo inicial de ${r.name}`} value={r.amount} disabled={!r.on}
                onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: v } : x)))} />
            </li>
          ))}
        </ul>
        <button className="btn btn-soft" disabled={busy || !rows.some((r) => r.on)} onClick={create}>Crear cuentas</button>
      </section>
    </div>
  );
}
