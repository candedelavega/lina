import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AmountInput, download } from '../components/forms';
import { IconChevron, IconRepeat } from '../components/icons';
import { Confirm, Empty, Money, SpaceSwitcher } from '../components/ui';
import { accountBalances } from '../lib/calc';
import { makeBackup, transactionsToCSV, validateBackup } from '../lib/backup';
import { IS_TEST } from '../lib/db';
import { ACCOUNT_SUGGESTIONS, ICON_CHOICES } from '../lib/defaults';
import { addDays, dayLabel, todayISO } from '../lib/dates';
import { canInstall, isIOS, isStandalone, promptInstall, subscribeInstall } from '../lib/install';
import { centsToInput, formatARS, parseAmount } from '../lib/money';
import { nextOccurrence, occurrences } from '../lib/recurrence';
import type { Account, CatKind, Data, Recurring } from '../lib/types';
import { uid } from '../lib/types';
import { useStore } from '../store';

type Section = 'cuentas' | 'espacios' | 'categorias' | 'recurrentes' | 'respaldo' | 'instalar';
const SECTIONS: [Section, string, string][] = [
  ['cuentas', 'Cuentas', 'Efectivo, banco, billeteras y saldos iniciales'],
  ['espacios', 'Espacios', 'Personal, tu emprendimiento y más'],
  ['categorias', 'Categorías', 'Rubros de gastos e ingresos'],
  ['recurrentes', 'Movimientos recurrentes', 'Gimnasio, sueldo, alquiler…'],
  ['respaldo', 'Respaldo', 'Exportar CSV, copia completa y restaurar'],
  ['instalar', 'Instalar la app', 'Tenela en tu pantalla de inicio'],
];

export function More() {
  const [section, setSection] = useState<Section | null>(null);
  const current = SECTIONS.find((s) => s[0] === section);
  return (
    <div className="page">
      <header className="page-head">
        <div className="brand-row">
          {section ? (
            <button className="back" onClick={() => setSection(null)}><IconChevron dir="left" /> Más</button>
          ) : (
            <h1 className="page-title">Más</h1>
          )}
          <SpaceSwitcher />
        </div>
        {current && <h1 className="page-title">{current[1]}</h1>}
      </header>
      {!section && (
        <>
          <ul className="menu card">
            {SECTIONS.map(([id, title, sub]) => (
              <li key={id}>
                <button onClick={() => setSection(id)}>
                  <span><span className="menu-title">{title}</span><span className="menu-sub">{sub}</span></span>
                  <IconChevron />
                </button>
              </li>
            ))}
          </ul>
          <p className="muted small about">
            Lina guarda tus datos solo en este dispositivo, sin cuentas ni servidores. Hacé una copia de seguridad de vez en cuando.
            {IS_TEST && <><br /><strong>Modo prueba:</strong> estás usando una base de datos separada.</>}
          </p>
        </>
      )}
      {section === 'cuentas' && <Accounts />}
      {section === 'espacios' && <Spaces />}
      {section === 'categorias' && <Categories />}
      {section === 'recurrentes' && <Recurrings />}
      {section === 'respaldo' && <BackupSection />}
      {section === 'instalar' && <Install />}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="mini-field"><span>{label}</span>{children}</label>;
}

/* ---------- Cuentas ---------- */
function Accounts() {
  const { view, space, saveAccount, deleteAccount, notify } = useStore();
  const balances = useMemo(() => accountBalances(view.accounts, view.transactions), [view]);
  const [editing, setEditing] = useState<Account | null>(null);
  const [name, setName] = useState('');
  const [initial, setInitial] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [askDel, setAskDel] = useState<Account | null>(null);

  const start = (a: Account | null) => { setEditing(a); setName(a?.name ?? ''); setInitial(a ? centsToInput(Math.abs(a.initial)) : ''); setErr(null); };
  const submit = async () => {
    if (!name.trim()) return setErr('Poné un nombre.');
    if (view.accounts.some((a) => a.name.toLowerCase() === name.trim().toLowerCase() && a.id !== editing?.id)) return setErr('Ya tenés una cuenta con ese nombre.');
    const amt = initial.trim() ? parseAmount(initial) : 0;
    if (amt === null) return setErr('El saldo inicial no es válido.');
    await saveAccount({ id: editing?.id ?? uid(), spaceId: space.id, name: name.trim(), initial: amt, createdAt: editing?.createdAt ?? Date.now() });
    notify(editing ? 'Cuenta actualizada' : 'Cuenta creada');
    start(null);
  };
  const suggestions = ACCOUNT_SUGGESTIONS.filter((n) => !view.accounts.some((a) => a.name === n));

  return (
    <div className="stack">
      <ul className="card list">
        {view.accounts.length === 0 && <li className="muted">Todavía no hay cuentas en «{space.name}».</li>}
        {view.accounts.map((a) => (
          <li key={a.id} className="list-row">
            <span><span className="list-title">{a.name}</span><span className="list-sub">Saldo inicial {formatARS(a.initial)}</span></span>
            <Money cents={balances.get(a.id) ?? 0} className="list-amount" />
            <span className="list-actions">
              <button className="link" onClick={() => start(a)}>Editar</button>
              <button className="link link-danger" onClick={() => setAskDel(a)}>Eliminar</button>
            </span>
          </li>
        ))}
      </ul>
      <form className="card form-card" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <h2 className="card-title">{editing ? `Editar «${editing.name}»` : 'Nueva cuenta'}</h2>
        {!editing && suggestions.length > 0 && (
          <div className="chips">{suggestions.map((n) => <button type="button" key={n} className={`chip ${name === n ? 'is-on' : ''}`} onClick={() => setName(n)}>{n}</button>)}</div>
        )}
        <div className="form-grid">
          <Field label="Nombre"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Banco" maxLength={40} /></Field>
          <Field label="Saldo inicial"><AmountInput value={initial} onChange={setInitial} aria-label="Saldo inicial" /></Field>
        </div>
        <p className="muted small">El saldo inicial suma al saldo disponible y no cuenta como ingreso del mes.</p>
        {err && <p className="form-error">{err}</p>}
        <div className="row">
          <button className="btn btn-primary" type="submit">{editing ? 'Guardar cambios' : 'Crear cuenta'}</button>
          {editing && <button type="button" className="btn btn-ghost" onClick={() => start(null)}>Cancelar</button>}
        </div>
      </form>
      {askDel && (
        <Confirm title={`¿Eliminar «${askDel.name}»?`} body="Solo se pueden eliminar cuentas sin movimientos." confirmLabel="Eliminar" danger
          onCancel={() => setAskDel(null)}
          onConfirm={async () => { const e = await deleteAccount(askDel.id); setAskDel(null); notify(e ?? 'Cuenta eliminada'); }} />
      )}
    </div>
  );
}

/* ---------- Espacios ---------- */
function Spaces() {
  const { all, space, setActiveSpace, createSpace, renameSpace, deleteSpace, addBusinessCategories, notify } = useStore();
  const [name, setName] = useState('');
  const [business, setBusiness] = useState(true);
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null);
  const [askDel, setAskDel] = useState<string | null>(null);
  const counts = (id: string) => all.transactions.filter((t) => t.spaceId === id).length;

  return (
    <div className="stack">
      <p className="muted small">Cada espacio tiene sus propias cuentas, categorías, movimientos, presupuestos e informes.</p>
      <ul className="card list">
        {all.spaces.map((s) => (
          <li key={s.id} className="list-row">
            {rename?.id === s.id ? (
              <form className="row grow" onSubmit={async (e) => { e.preventDefault(); if (rename.name.trim()) { await renameSpace(s.id, rename.name.trim()); setRename(null); } }}>
                <input className="input" value={rename.name} onChange={(e) => setRename({ ...rename, name: e.target.value })} autoFocus maxLength={30} />
                <button className="btn btn-primary btn-sm">Guardar</button>
              </form>
            ) : (
              <>
                <span>
                  <span className="list-title">{s.name} {s.id === space.id && <span className="badge">activo</span>}</span>
                  <span className="list-sub">{counts(s.id)} movimientos</span>
                </span>
                <span className="list-actions">
                  {s.id !== space.id && <button className="link" onClick={() => setActiveSpace(s.id)}>Usar</button>}
                  <button className="link" onClick={() => setRename({ id: s.id, name: s.name })}>Renombrar</button>
                  {all.spaces.length > 1 && <button className="link link-danger" onClick={() => setAskDel(s.id)}>Eliminar</button>}
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="card form-card" onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        await createSpace(name.trim(), business);
        notify(`Espacio «${name.trim()}» creado`);
        setName('');
      }}>
        <h2 className="card-title">Nuevo espacio</h2>
        <Field label="Nombre"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: LINA" maxLength={30} /></Field>
        <label className="check">
          <input type="checkbox" checked={business} onChange={(e) => setBusiness(e.target.checked)} />
          <span>Usar categorías de emprendimiento: ventas, mercadería, envíos, embalaje, publicidad y comisiones</span>
        </label>
        <button className="btn btn-primary" type="submit" disabled={!name.trim()}>Crear espacio</button>
      </form>
      <button className="btn btn-ghost" onClick={async () => { const n = await addBusinessCategories(); notify(n ? `${n} categorías agregadas a «${space.name}»` : 'Ya tenés esas categorías'); }}>
        Agregar categorías de emprendimiento a «{space.name}»
      </button>
      {askDel && (
        <Confirm title={`¿Eliminar «${all.spaces.find((s) => s.id === askDel)?.name}»?`} danger confirmLabel="Eliminar todo"
          body={<>Se borran sus cuentas, categorías, {counts(askDel)} movimientos, presupuestos y recurrencias. <strong>No se puede deshacer.</strong> Si querés, hacé antes una copia de seguridad.</>}
          onCancel={() => setAskDel(null)}
          onConfirm={async () => { const e = await deleteSpace(askDel); setAskDel(null); notify(e ?? 'Espacio eliminado'); }} />
      )}
    </div>
  );
}

/* ---------- Categorías ---------- */
function Categories() {
  const { view, space, saveCategory, deleteCategory, notify } = useStore();
  const [kind, setKind] = useState<CatKind>('expense');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('✨');
  const list = view.categories.filter((c) => c.kind === kind);
  return (
    <div className="stack">
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={kind === 'expense'} className={`seg ${kind === 'expense' ? 'is-on' : ''}`} onClick={() => setKind('expense')}>Gastos</button>
        <button role="tab" aria-selected={kind === 'income'} className={`seg ${kind === 'income' ? 'is-on' : ''}`} onClick={() => setKind('income')}>Ingresos</button>
      </div>
      <ul className="card list">
        {list.map((c) => (
          <li key={c.id} className="list-row">
            <span className="list-title"><span aria-hidden>{c.icon}</span> {c.name}</span>
            <button className="link link-danger" onClick={async () => { const e = await deleteCategory(c.id); notify(e ?? 'Categoría eliminada'); }}>Eliminar</button>
          </li>
        ))}
      </ul>
      <form className="card form-card" onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        await saveCategory({ id: uid(), spaceId: space.id, name: name.trim(), icon, kind, createdAt: Date.now() });
        setName('');
        notify('Categoría creada');
      }}>
        <h2 className="card-title">Nueva categoría de {kind === 'expense' ? 'gasto' : 'ingreso'}</h2>
        <Field label="Nombre"><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Ej: Mascotas" /></Field>
        <div className="icon-grid" role="radiogroup" aria-label="Ícono">
          {ICON_CHOICES.map((i) => <button type="button" key={i} role="radio" aria-checked={icon === i} className={`icon-choice ${icon === i ? 'is-on' : ''}`} onClick={() => setIcon(i)}>{i}</button>)}
        </div>
        <button className="btn btn-primary" type="submit" disabled={!name.trim()}>Crear categoría</button>
      </form>
    </div>
  );
}

/* ---------- Recurrentes ---------- */
function Recurrings() {
  const { view, space, saveRecurring, deleteRecurring, notify } = useStore();
  const [type, setType] = useState<CatKind>('expense');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [frequency, setFrequency] = useState<'weekly' | 'monthly'>('monthly');
  const [startDate, setStartDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [askDel, setAskDel] = useState<Recurring | null>(null);
  const [busy, setBusy] = useState(false);
  const cats = view.categories.filter((c) => c.kind === type);
  const acc = accountId || view.accounts[0]?.id || '';

  const submit = async () => {
    const amt = parseAmount(amount);
    if (!amt) return setErr('Ingresá un importe.');
    if (!categoryId) return setErr('Elegí una categoría.');
    if (!acc) return setErr('Primero creá una cuenta.');
    setBusy(true);
    const n = await saveRecurring({ id: uid(), spaceId: space.id, type, amount: amt, categoryId, accountId: acc, frequency, startDate, note: note.trim(), lastDate: null, active: true, createdAt: Date.now() });
    setBusy(false);
    notify(n ? `Recurrencia creada · ${n} ${n === 1 ? 'movimiento registrado' : 'movimientos registrados'}` : 'Recurrencia creada');
    setAmount(''); setNote(''); setErr(null);
  };

  return (
    <div className="stack">
      <p className="muted small">Al abrir la app se registran una sola vez las ocurrencias pendientes hasta hoy. Si elegís el 31 y el mes es más corto, se usa el último día del mes.</p>
      <ul className="card list">
        {view.recurrings.length === 0 && <li><Empty title="Sin recurrencias">Programá el gimnasio, el alquiler o tu sueldo.</Empty></li>}
        {view.recurrings.map((r) => {
          const c = view.categories.find((x) => x.id === r.categoryId);
          const a = view.accounts.find((x) => x.id === r.accountId);
          return (
            <li key={r.id} className={`list-row ${r.active ? '' : 'is-paused'}`}>
              <span>
                <span className="list-title"><IconRepeat width={14} height={14} /> {c?.icon} {c?.name}{r.note ? ` · ${r.note}` : ''}</span>
                <span className="list-sub">
                  {r.frequency === 'monthly' ? `Cada mes, día ${Number(r.startDate.slice(8))}` : `Cada semana desde ${dayLabel(r.startDate)}`} · {a?.name}
                  {r.active ? ` · próxima: ${dayLabel(nextOccurrence(r), true)}` : ' · en pausa'}
                </span>
              </span>
              <Money cents={r.type === 'expense' ? -r.amount : r.amount} sign={r.type === 'income'} className={`list-amount amt-${r.type}`} />
              <span className="list-actions">
                <button className="link" onClick={() => saveRecurring(r.active
                  ? { ...r, active: false }
                  // al reanudar se saltean las ocurrencias que cayeron durante la pausa
                  : { ...r, active: true, lastDate: occurrences(r, r.lastDate, addDays(todayISO(), -1)).pop() ?? r.lastDate })}>{r.active ? 'Pausar' : 'Reanudar'}</button>
                <button className="link link-danger" onClick={() => setAskDel(r)}>Eliminar</button>
              </span>
            </li>
          );
        })}
      </ul>
      <form className="card form-card" onSubmit={(e) => { e.preventDefault(); if (!busy) submit(); }}>
        <h2 className="card-title">Nueva recurrencia</h2>
        <div className="segmented">
          <button type="button" className={`seg ${type === 'expense' ? 'is-on' : ''}`} onClick={() => { setType('expense'); setCategoryId(''); }}>Gasto</button>
          <button type="button" className={`seg ${type === 'income' ? 'is-on' : ''}`} onClick={() => { setType('income'); setCategoryId(''); }}>Ingreso</button>
        </div>
        <div className="form-grid">
          <Field label="Importe"><AmountInput value={amount} onChange={setAmount} aria-label="Importe" /></Field>
          <Field label="Categoría">
            <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Elegí…</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
          </Field>
          <Field label="Cuenta">
            <select className="input" value={acc} onChange={(e) => setAccountId(e.target.value)}>
              {view.accounts.length === 0 && <option value="">Sin cuentas</option>}
              {view.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label="Frecuencia">
            <select className="input" value={frequency} onChange={(e) => setFrequency(e.target.value as 'weekly' | 'monthly')}>
              <option value="monthly">Mensual</option>
              <option value="weekly">Semanal</option>
            </select>
          </Field>
          <Field label="Primera fecha"><input className="input" type="date" value={startDate} onChange={(e) => e.target.value && setStartDate(e.target.value)} /></Field>
          <Field label="Nota (opcional)"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: cuota del gimnasio" maxLength={140} /></Field>
        </div>
        {err && <p className="form-error">{err}</p>}
        <button className="btn btn-primary" type="submit" disabled={busy}>Programar</button>
      </form>
      {askDel && (
        <Confirm title="¿Eliminar esta recurrencia?" body="Los movimientos ya registrados se conservan; solo se dejan de crear los próximos." confirmLabel="Eliminar" danger
          onCancel={() => setAskDel(null)} onConfirm={async () => { await deleteRecurring(askDel.id); setAskDel(null); notify('Recurrencia eliminada'); }} />
      )}
    </div>
  );
}

/* ---------- Respaldo ---------- */
function BackupSection() {
  const { all, view, space, restore, notify } = useStore();
  const [pending, setPending] = useState<{ data: Data; activeSpaceId?: string; counts: Record<string, number>; file: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const stamp = todayISO();

  const onFile = async (f: File | undefined) => {
    setErr(null);
    if (!f) return;
    let raw: unknown;
    try {
      raw = JSON.parse(await f.text());
    } catch {
      return setErr('El archivo no es un JSON válido. Tus datos actuales no se modificaron.');
    }
    const r = validateBackup(raw);
    if (!r.ok) return setErr(`${r.error} Tus datos actuales no se modificaron.`);
    setPending({ data: r.data, activeSpaceId: r.activeSpaceId, counts: r.counts, file: f.name });
  };

  return (
    <div className="stack">
      <section className="card form-card">
        <h2 className="card-title">Exportar movimientos (CSV)</h2>
        <p className="muted small">Para abrir en Excel o Google Sheets. Separado por punto y coma, con coma decimal.</p>
        <div className="row wrap">
          <button className="btn btn-soft" onClick={() => download(`lina-${space.name.toLowerCase().replace(/\s+/g, '-')}-${stamp}.csv`, transactionsToCSV(all, view.transactions), 'text/csv;charset=utf-8')}>
            CSV de «{space.name}»
          </button>
          <button className="btn btn-ghost" onClick={() => download(`lina-todos-${stamp}.csv`, transactionsToCSV(all, all.transactions), 'text/csv;charset=utf-8')}>CSV de todos los espacios</button>
        </div>
      </section>
      <section className="card form-card">
        <h2 className="card-title">Copia completa (JSON)</h2>
        <p className="muted small">Incluye espacios, cuentas, categorías, presupuestos, movimientos y recurrencias. Guardala en un lugar seguro.</p>
        <button className="btn btn-primary" onClick={() => { download(`lina-copia-${stamp}.json`, JSON.stringify(makeBackup(all, space.id), null, 2), 'application/json'); notify('Copia descargada'); }}>
          Descargar copia de seguridad
        </button>
      </section>
      <section className="card form-card">
        <h2 className="card-title">Restaurar una copia</h2>
        <p className="muted small">Reemplaza todos los datos de este dispositivo por los de la copia. Antes de aplicar, Lina valida el archivo y te pide confirmación.</p>
        <label className="btn btn-ghost file-btn">
          Elegir archivo .json
          <input type="file" accept="application/json,.json" data-testid="restore-input" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {err && <p className="form-error" role="alert">{err}</p>}
      </section>
      {pending && (
        <Confirm title="¿Restaurar esta copia?" confirmLabel="Restaurar" danger
          body={<>
            <p>«{pending.file}» contiene {pending.counts.spaces} espacios, {pending.counts.accounts} cuentas, {pending.counts.transactions} movimientos,{' '}
              {pending.counts.budgets} presupuestos y {pending.counts.recurrings} recurrencias.</p>
            <p><strong>Se reemplazarán todos los datos actuales</strong> ({all.transactions.length} movimientos). Esta acción no se puede deshacer.</p>
          </>}
          onCancel={() => setPending(null)}
          onConfirm={async () => {
            try {
              await restore(pending.data, pending.activeSpaceId);
              notify('Copia restaurada');
            } catch {
              setErr('No se pudo restaurar. Tus datos actuales se conservaron.');
            }
            setPending(null);
          }} />
      )}
    </div>
  );
}

/* ---------- Instalar ---------- */
function Install() {
  const available = useSyncExternalStore(subscribeInstall, canInstall, () => false);
  if (isStandalone()) return <section className="card form-card"><p>Lina ya está instalada en este dispositivo. ✿</p></section>;
  return (
    <section className="card form-card">
      {available ? (
        <>
          <p>Instalá Lina para abrirla desde tu pantalla de inicio, como cualquier app, incluso sin conexión.</p>
          <button className="btn btn-primary" onClick={promptInstall}>Instalar Lina</button>
        </>
      ) : isIOS() ? (
        <ol className="steps">
          <li>Abrí Lina en <strong>Safari</strong>.</li>
          <li>Tocá el botón <strong>Compartir</strong> (el cuadrado con la flecha).</li>
          <li>Elegí <strong>Agregar a inicio</strong> y confirmá.</li>
        </ol>
      ) : (
        <ol className="steps">
          <li>En Chrome o Edge, abrí el menú <strong>⋮</strong>.</li>
          <li>Elegí <strong>Instalar app</strong> o <strong>Agregar a la pantalla principal</strong>.</li>
          <li>Después de la primera carga, Lina funciona sin conexión.</li>
        </ol>
      )}
    </section>
  );
}
