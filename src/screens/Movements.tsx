import { useMemo, useState } from 'react';
import { IconCalendar, IconList, IconPlus, IconSearch } from '../components/icons';
import { Empty, Money, MonthSwitcher, SpaceSwitcher, TxGroups, TxRow } from '../components/ui';
import { sortTxs } from '../lib/calc';
import { WEEKDAYS, currentMonth, dayLabel, daysInMonth, pad, todayISO, weekday } from '../lib/dates';
import type { Tx, TxType } from '../lib/types';
import { useStore } from '../store';

interface Props { month: string; setMonth: (m: string) => void; onNew: (date?: string) => void; onEdit: (t: Tx) => void }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Movements(p: Props) {
  const [mode, setMode] = useState<'list' | 'calendar'>('list');
  return (
    <div className="page">
      <header className="page-head">
        <div className="brand-row">
          <h1 className="page-title">Movimientos</h1>
          <SpaceSwitcher />
        </div>
        <div className="segmented segmented-sm" role="tablist" aria-label="Vista">
          <button role="tab" aria-selected={mode === 'list'} className={`seg ${mode === 'list' ? 'is-on' : ''}`} onClick={() => setMode('list')}><IconList width={18} /> Lista</button>
          <button role="tab" aria-selected={mode === 'calendar'} className={`seg ${mode === 'calendar' ? 'is-on' : ''}`} onClick={() => setMode('calendar')}><IconCalendar width={18} /> Calendario</button>
        </div>
      </header>
      {mode === 'list' ? <ListView {...p} /> : <CalendarView {...p} />}
    </div>
  );
}

function ListView({ onEdit, onNew }: Props) {
  const { view } = useStore();
  const [q, setQ] = useState('');
  const [type, setType] = useState<'all' | TxType>('all');
  const [account, setAccount] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const cat = useMemo(() => new Map(view.categories.map((c) => [c.id, c.name])), [view]);
  const results = useMemo(() => {
    const nq = norm(q.trim());
    return sortTxs(view.transactions.filter((t) => {
      if (type !== 'all' && t.type !== type) return false;
      if (account && t.accountId !== account && t.toAccountId !== account) return false;
      if (from && t.date < from) return false;
      if (to && t.date > to) return false;
      if (nq) {
        const hay = norm(`${t.note} ${t.categoryId ? cat.get(t.categoryId) ?? '' : ''} ${t.type === 'transfer' ? 'transferencia' : ''}`);
        if (!hay.includes(nq)) return false;
      }
      return true;
    }));
  }, [view, q, type, account, from, to, cat]);
  const totals = results.reduce((s, t) => (t.type === 'income' ? { ...s, inc: s.inc + t.amount } : t.type === 'expense' ? { ...s, exp: s.exp + t.amount } : s), { inc: 0, exp: 0 });
  const filtered = q || type !== 'all' || account || from || to;
  const thisMonth = () => { const m = currentMonth(); const [y, mm] = m.split('-').map(Number); setFrom(`${m}-01`); setTo(`${m}-${pad(daysInMonth(y, mm))}`); };

  return (
    <div className="movements">
      <div className="filters card">
        <label className="search">
          <IconSearch width={18} />
          <input className="input" type="search" placeholder="Buscar por nota o categoría" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar movimientos" />
        </label>
        <div className="chips" role="group" aria-label="Tipo">
          {([['all', 'Todos'], ['expense', 'Gastos'], ['income', 'Ingresos'], ['transfer', 'Transferencias']] as const).map(([v, l]) => (
            <button key={v} className={`chip ${type === v ? 'is-on' : ''}`} aria-pressed={type === v} onClick={() => setType(v)}>{l}</button>
          ))}
        </div>
        <div className="filter-row">
          <label className="mini-field"><span>Cuenta</span>
            <select className="input" value={account} onChange={(e) => setAccount(e.target.value)}>
              <option value="">Todas</option>
              {view.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="mini-field"><span>Desde</span><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="mini-field"><span>Hasta</span><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <div className="filter-actions">
          <button className="link" onClick={thisMonth}>Este mes</button>
          {filtered && <button className="link" onClick={() => { setQ(''); setType('all'); setAccount(''); setFrom(''); setTo(''); }}>Limpiar filtros</button>}
        </div>
      </div>

      <div className="result-bar">
        <span>{results.length} {results.length === 1 ? 'movimiento' : 'movimientos'}</span>
        <span className="result-totals"><span className="amt-income">+{' '}<Money cents={totals.inc} /></span><span className="amt-expense">−{' '}<Money cents={totals.exp} /></span></span>
      </div>

      {results.length === 0 ? (
        <Empty title={filtered ? 'Sin resultados' : 'Todavía no hay movimientos'}
          action={!filtered && <button className="btn btn-soft" onClick={() => onNew()}><IconPlus width={18} /> Movimiento</button>}>
          {filtered ? 'Probá con otra búsqueda o limpiá los filtros.' : 'Tu historial va a aparecer acá.'}
        </Empty>
      ) : (
        <div className="card"><TxGroups txs={results} data={view} onEdit={onEdit} /></div>
      )}
    </div>
  );
}

const compact = (cents: number) => {
  const v = cents / 100;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')}M`;
  if (v >= 1000) return `${Math.round(v / 1000)}k`;
  return String(Math.round(v));
};

function CalendarView({ month, setMonth, onEdit, onNew }: Props) {
  const { view } = useStore();
  const today = todayISO();
  const [sel, setSel] = useState<string>(() => (today.startsWith(month) ? today : `${month}-01`));
  const [y, m] = month.split('-').map(Number);
  const dim = daysInMonth(y, m);
  const lead = (weekday(`${month}-01`) + 6) % 7; // semana arranca el lunes
  const byDay = useMemo(() => {
    const map = new Map<string, { inc: number; exp: number; txs: Tx[] }>();
    for (const t of view.transactions) {
      if (!t.date.startsWith(month)) continue;
      const d = map.get(t.date) ?? { inc: 0, exp: 0, txs: [] };
      if (t.type === 'income') d.inc += t.amount;
      if (t.type === 'expense') d.exp += t.amount;
      d.txs.push(t);
      map.set(t.date, d);
    }
    return map;
  }, [view, month]);
  const selected = sel.startsWith(month) ? sel : `${month}-01`;
  const day = byDay.get(selected);

  return (
    <div className="calendar-wrap">
      <MonthSwitcher month={month} setMonth={(mm) => { setMonth(mm); setSel(today.startsWith(mm) ? today : `${mm}-01`); }} />
      <div className="calendar card" role="grid" aria-label="Calendario">
        {[1, 2, 3, 4, 5, 6, 0].map((w) => <span key={w} className="cal-wd">{WEEKDAYS[w]}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`e${i}`} />)}
        {Array.from({ length: dim }, (_, i) => {
          const iso = `${month}-${pad(i + 1)}`;
          const d = byDay.get(iso);
          return (
            <button key={iso} role="gridcell" aria-selected={iso === selected} aria-label={dayLabel(iso, true)}
              className={`cal-day ${iso === selected ? 'is-sel' : ''} ${iso === today ? 'is-today' : ''}`} onClick={() => setSel(iso)}>
              <span className="cal-num">{i + 1}</span>
              {d && d.exp > 0 && <span className="cal-exp">−{compact(d.exp)}</span>}
              {d && d.inc > 0 && <span className="cal-inc">+{compact(d.inc)}</span>}
              {d && !d.inc && !d.exp && <span className="cal-dot" aria-hidden />}
            </button>
          );
        })}
      </div>
      <section className="card day-panel" aria-live="polite">
        <div className="card-title-row">
          <h2 className="card-title">{dayLabel(selected, true)}</h2>
          <button className="link" onClick={() => onNew(selected)}>+ Agregar</button>
        </div>
        <div className="day-totals">
          <div><span className="eyebrow">Ingresos</span><Money cents={day?.inc ?? 0} className="amt-income" /></div>
          <div><span className="eyebrow">Gastos</span><Money cents={day?.exp ?? 0} className="amt-expense" /></div>
        </div>
        {day ? (
          <ul className="tx-list">{sortTxs(day.txs).map((t) => <TxRow key={t.id} tx={t} data={view} onClick={() => onEdit(t)} />)}</ul>
        ) : <p className="muted">Sin movimientos este día.</p>}
      </section>
    </div>
  );
}
