import { useCallback, useState } from 'react';
import { MovementSheet, type SheetState } from './components/MovementSheet';
import { Purse, IconBudget, IconHome, IconList, IconMore, IconPlus } from './components/icons';
import { Wordmark } from './components/Wordmark';
import { IS_TEST } from './lib/db';
import { currentMonth } from './lib/dates';
import type { Planned, Tx } from './lib/types';
import { Budget, type BudgetTab } from './screens/Budget';
import { Home } from './screens/Home';
import { More } from './screens/More';
import { Movements } from './screens/Movements';
import { useStore } from './store';

export type Tab = 'inicio' | 'movimientos' | 'presupuesto' | 'mas';
const TABS: [Tab, string, typeof IconHome][] = [
  ['inicio', 'Inicio', IconHome],
  ['movimientos', 'Movimientos', IconList],
  ['presupuesto', 'Presupuesto', IconBudget],
  ['mas', 'Más', IconMore],
];

export default function App() {
  const store = useStore();
  const [tab, setTab] = useState<Tab>('inicio');
  const [month, setMonth] = useState(currentMonth());
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [sheetKey, setSheetKey] = useState(0);

  const openNew = useCallback((date?: string) => { setSheetKey((k) => k + 1); setSheet({ mode: 'new', date }); }, []);
  const openEdit = useCallback((tx: Tx) => { setSheetKey((k) => k + 1); setSheet({ mode: 'edit', tx }); }, []);
  const openPay = useCallback((p: Planned) => {
    setSheetKey((k) => k + 1);
    setSheet({ mode: 'new', pay: { plannedId: p.id, name: p.name, amount: p.amount, categoryId: p.categoryId } });
  }, []);
  const closeSheet = useCallback(() => setSheet(null), []);
  const [budgetTab, setBudgetTab] = useState<BudgetTab>('presupuesto');
  const go = (t: Tab) => { setTab(t); window.scrollTo({ top: 0 }); };
  const goPlanned = (m?: string) => { if (m) setMonth(m); setBudgetTab('previstos'); go('presupuesto'); };

  if (store.error) return <div className="boot"><Purse tile className="boot-mark" /><p>No se pudo abrir la base de datos de Lina.</p><p className="muted small">{store.error}</p></div>;
  if (!store.ready) return <div className="boot"><Purse tile className="boot-mark pulse" /></div>;

  return (
    <div className="app">
      {IS_TEST && <div className="test-banner">Modo prueba · datos separados de los reales</div>}
      <aside className="sidebar">
        <div className="side-brand"><Purse tile className="side-mark" /><Wordmark /></div>
        <button className="btn btn-primary btn-new" onClick={() => openNew()}><IconPlus width={20} /> Movimiento</button>
        <nav aria-label="Secciones">
          {TABS.map(([id, label, Icon]) => (
            <button key={id} className={`side-link ${tab === id ? 'is-on' : ''}`} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
              <Icon /> {label}
            </button>
          ))}
        </nav>
        <p className="side-foot">Tus datos viven en este dispositivo.</p>
      </aside>

      <main className="main" key={store.space.id}>
        {tab === 'inicio' && <Home month={month} setMonth={setMonth} onNew={() => openNew()} onEdit={openEdit} go={go} goPlanned={goPlanned} />}
        {tab === 'movimientos' && <Movements month={month} setMonth={setMonth} onNew={openNew} onEdit={openEdit} />}
        {tab === 'presupuesto' && <Budget month={month} setMonth={setMonth} tab={budgetTab} setTab={setBudgetTab} onPay={openPay} />}
        {tab === 'mas' && <More />}
      </main>

      <button className="fab" onClick={() => openNew()} aria-label="Nuevo movimiento"><IconPlus width={22} /> <span>Movimiento</span></button>

      <nav className="bottom-nav" aria-label="Secciones">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} className={tab === id ? 'is-on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
            <Icon /><span>{label}</span>
          </button>
        ))}
      </nav>

      {sheet && <MovementSheet key={sheetKey} state={sheet} onClose={closeSheet} />}
      {store.toast && <div className="toast" role="status">{store.toast}</div>}
    </div>
  );
}
