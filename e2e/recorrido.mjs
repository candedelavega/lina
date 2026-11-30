// Recorrido de verificación de Lina contra el build de producción (npm run build && npm run preview).
// Usa Microsoft Edge instalado en el sistema y la base de PRUEBA (?prueba), separada de los datos reales.
// Uso: node e2e/recorrido.mjs [url]   (por defecto http://localhost:4173)
import { chromium } from 'playwright-core';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = (process.argv[2] ?? 'http://localhost:4173') + '/?prueba';
const dir = mkdtempSync(join(tmpdir(), 'lina-e2e-'));
const profile = join(dir, 'perfil');
let ok = 0, fail = 0;
process.on('unhandledRejection', (e) => console.log(`(aviso del navegador: ${String(e?.message ?? e).split('\n')[0]})`));
const log = (pass, msg) => { pass ? ok++ : fail++; console.log(`${pass ? '✔' : '✘'} ${msg}`); };

async function launch() {
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: 'msedge', headless: true, acceptDownloads: true, viewport: { width: 390, height: 844 }, isMobile: false,
  });
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on('pageerror', (e) => log(false, `Error de JS: ${e.message}`));
  await page.goto(BASE);
  await page.waitForSelector('.bottom-nav');
  return { ctx, page };
}

async function text(page, testid, expected, label) {
  const loc = page.getByTestId(testid);
  let got = '';
  for (let i = 0; i < 25; i++) {
    got = ((await loc.textContent().catch(() => '')) ?? '').replace(/\u00a0/g, ' ').trim();
    if (got.includes(expected)) break;
    await page.waitForTimeout(200);
  }
  log(got.includes(expected), `${label}: esperado «${expected}», obtenido «${got}»`);
}

const db = (page) => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('lina-prueba');
  r.onsuccess = () => {
    const t = r.result.transaction(['transactions', 'spaces', 'recurrings']);
    const out = {};
    for (const s of ['transactions', 'spaces', 'recurrings']) { const q = t.objectStore(s).getAll(); q.onsuccess = () => (out[s] = q.result); }
    t.oncomplete = () => { r.result.close(); res(out); };
  };
}));

const nav = (page, name) => page.locator('.bottom-nav button', { hasText: name }).click();
const fab = (page) => page.getByRole('button', { name: 'Nuevo movimiento' }).click();
const chip = (page, name) => page.locator('.sheet .chip', { hasText: name }).first().click();
const saveSheet = (page) => page.evaluate(() => { const b = document.querySelector('button[form=tx-form]'); b.click(); b.click(); });

async function checkHome(page, { total, banco, efectivo, gastos, disponible }, label) {
  await nav(page, 'Inicio');
  await text(page, 'saldo-total', total, `${label} · saldo total`);
  if (banco) await text(page, 'cuenta-Banco', banco, `${label} · Banco`);
  if (efectivo) await text(page, 'cuenta-Efectivo', efectivo, `${label} · Efectivo`);
  await text(page, 'gastos-mes', gastos, `${label} · gastos del mes`);
  await text(page, 'presupuesto-disponible', disponible, `${label} · presupuesto disponible`);
}

let ctx, page;
try {
  ({ ctx, page } = await launch());
  log((await db(page)).spaces.length === 1, 'Arranca con un único espacio «Personal» (sin duplicados por StrictMode)');

  // 1. Cuentas: Efectivo $0 y Banco $100.000 (primera experiencia)
  await page.getByText('Tu plata, en calma.').waitFor();
  log(true, 'Primera experiencia con cuentas vacías visible');
  await page.locator('.setup-list li', { hasText: 'Mercado Pago' }).locator('input[type=checkbox]').uncheck().catch(() => {});
  await page.getByLabel('Saldo inicial de Banco').fill('100.000');
  await page.getByRole('button', { name: 'Crear cuentas' }).click();
  await page.getByTestId('saldo-total').waitFor();

  // 2. Presupuesto mensual $50.000
  await nav(page, 'Presupuesto');
  await page.getByLabel('Presupuesto mensual').fill('50.000');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.getByTestId('budget-remaining').waitFor();

  // 3. Gasto supermercado $15.000 desde Banco, tocando Guardar dos veces
  await nav(page, 'Inicio');
  await fab(page);
  await page.waitForTimeout(150);
  const focus = await page.evaluate(() => document.activeElement?.id);
  log(focus === 'amount', 'Al abrir el formulario el cursor está en el importe');
  log(await page.locator('.seg-expense.is-on').count() === 1, '«Gasto» viene seleccionado por defecto');
  await page.keyboard.type('15.000');
  await chip(page, 'Supermercado');
  await chip(page, 'Banco');
  await saveSheet(page);
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
  log((await db(page)).transactions.length === 1, 'Doble toque en «Guardar» no duplica el gasto');

  // 4. Transferencia $20.000 Banco -> Efectivo
  await fab(page);
  await page.locator('.seg-transfer').click();
  await page.locator('#amount').fill('20.000');
  await chip(page, 'Banco');
  await page.locator('.sheet fieldset', { hasText: 'Hacia' }).locator('.chip', { hasText: 'Efectivo' }).click();
  await saveSheet(page);
  await page.locator('.sheet').waitFor({ state: 'detached' });

  // 5. Resultado esperado
  await checkHome(page, { total: '$ 85.000', banco: '$ 65.000', efectivo: '$ 20.000', gastos: '$ 15.000', disponible: '$ 35.000' }, 'Tras gasto y transferencia');
  await text(page, 'ingresos-mes', '$ 0', 'Saldo inicial y transferencia fuera de ingresos');

  // La última cuenta usada se recuerda
  await fab(page);
  log(await page.locator('.sheet .chip.is-on', { hasText: 'Banco' }).count() === 1, 'Recuerda la última cuenta utilizada (Banco)');
  await page.getByRole('button', { name: 'Cerrar' }).click();

  // 6. Editar el gasto a $12.000
  await page.locator('.tx-row', { hasText: 'Supermercado' }).click();
  await page.locator('#amount').fill('12.000');
  await saveSheet(page);
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await checkHome(page, { total: '$ 88.000', banco: '$ 68.000', efectivo: '$ 20.000', gastos: '$ 12.000', disponible: '$ 38.000' }, 'Tras editar el gasto');

  // 7. Cerrar y volver a abrir
  await ctx.close();
  ({ ctx, page } = await launch());
  await checkHome(page, { total: '$ 88.000', banco: '$ 68.000', efectivo: '$ 20.000', gastos: '$ 12.000', disponible: '$ 38.000' }, 'Tras cerrar y reabrir');

  // 8. Crear espacio LINA no altera Personal
  await nav(page, 'Más');
  await page.getByRole('button', { name: /Espacios/ }).click();
  await page.getByPlaceholder('Ej: LINA').fill('LINA');
  await page.getByRole('button', { name: 'Crear espacio' }).click();
  await nav(page, 'Inicio');
  await page.getByText('Tu plata, en calma.').waitFor();
  log(await page.locator('.space-switcher select').inputValue() !== '', 'Espacio LINA activo y vacío (cuentas propias)');
  await fab(page);
  const linaCats = await page.locator('.sheet .chip-cat').allTextContents();
  log(linaCats.some((c) => c.includes('Mercadería')) && linaCats.some((c) => c.includes('Envíos')) && linaCats.some((c) => c.includes('Embalaje')),
    `LINA ofrece categorías de emprendimiento (${linaCats.slice(0, 4).join(', ')}…)`);
  await page.getByRole('button', { name: 'Cerrar' }).click();
  await page.locator('.space-switcher select').selectOption({ label: 'Personal' });
  await checkHome(page, { total: '$ 88.000', banco: '$ 68.000', efectivo: '$ 20.000', gastos: '$ 12.000', disponible: '$ 38.000' }, 'Personal tras crear LINA');

  // 9. Copia de seguridad: descargar, probar archivo inválido, modificar y restaurar
  await nav(page, 'Más');
  await page.getByRole('button', { name: /Respaldo/ }).click();
  const [csvDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV de «Personal»' }).click()]);
  const csvPath = join(dir, 'mov.csv');
  await csvDl.saveAs(csvPath);
  const csv = (await import('node:fs')).readFileSync(csvPath, 'utf8');
  log(csv.includes('Gasto;12000,00;Banco;;Supermercado') && csv.includes('Transferencia;20000,00;Banco;Efectivo'), 'CSV exportado con los movimientos');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar copia de seguridad' }).click()]);
  const backupPath = join(dir, 'copia.json');
  await dl.saveAs(backupPath);
  const backup = JSON.parse((await import('node:fs')).readFileSync(backupPath, 'utf8'));
  log(['spaces', 'accounts', 'categories', 'budgets', 'transactions', 'recurrings'].every((k) => Array.isArray(backup.data[k])) && backup.data.spaces.length === 2,
    'La copia JSON incluye espacios, cuentas, categorías, presupuestos, movimientos y recurrencias');

  // agrego un gasto extra para que la restauración tenga algo que revertir
  await fab(page);
  await page.locator('#amount').fill('1.000');
  await chip(page, 'Supermercado');
  await saveSheet(page);
  await page.locator('.sheet').waitFor({ state: 'detached' });
  const before = (await db(page)).transactions.length;

  const badPath = join(dir, 'mala.json');
  writeFileSync(badPath, JSON.stringify({ app: 'lina', version: 1, data: { spaces: [] } }));
  await page.getByTestId('restore-input').setInputFiles(badPath);
  await page.getByRole('alert').waitFor();
  const alertText = await page.getByRole('alert').textContent();
  log(alertText.includes('no se modificaron') && (await db(page)).transactions.length === before, `Archivo inválido rechazado y datos conservados («${alertText.trim()}»)`);

  await page.getByTestId('restore-input').setInputFiles(backupPath);
  await page.getByRole('alertdialog').waitFor();
  log(true, 'Antes de restaurar se pide confirmación');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Restaurar' }).click();
  await page.getByRole('alertdialog').waitFor({ state: 'detached' });
  await checkHome(page, { total: '$ 88.000', banco: '$ 68.000', efectivo: '$ 20.000', gastos: '$ 12.000', disponible: '$ 38.000' }, 'Tras restaurar la copia');

  // 10. Recurrencias: mensual desde el 31/08 -> 31/08, 30/09, 31/10 (hoy 29/11), sin duplicados al reabrir
  await nav(page, 'Más');
  await page.getByRole('button', { name: /Movimientos recurrentes/ }).click();
  const form = page.locator('form', { hasText: 'Nueva recurrencia' });
  await form.getByLabel('Importe').fill('10.000');
  await form.locator('select').first().selectOption({ label: '🧘 Gimnasio' });
  await form.locator('input[type=date]').fill('2026-08-31');
  await form.getByPlaceholder('Ej: cuota del gimnasio').fill('Gimnasio');
  await form.getByRole('button', { name: 'Programar' }).click();
  await page.waitForTimeout(500);
  const recDates = () => db(page).then((d) => d.transactions.filter((t) => t.recurringId).map((t) => t.date).sort());
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const expected = ['2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', '2026-12-31'].filter((d) => d <= iso);
  const d1 = await recDates();
  log(JSON.stringify(d1) === JSON.stringify(expected), `Recurrencia mensual del 31 respeta fin de mes: ${d1.join(', ')}`);
  for (let i = 0; i < 3; i++) { await page.reload(); await page.waitForSelector('.bottom-nav'); }
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(800);
  await page.waitForLoadState('networkidle');
  await ctx.close().catch(() => {});
  ({ ctx, page } = await launch());
  const d2 = await recDates();
  log(JSON.stringify(d2) === JSON.stringify(expected), `Sin duplicados tras recargar 3 veces y reabrir (${d2.length} ocurrencias)`);

  // 10b. Gastos previstos del mes que viene (saldo actual: $ 58.000)
  await nav(page, 'Presupuesto');
  await page.getByRole('tab', { name: 'Gastos previstos' }).click();
  await page.locator('.plan-next').click();
  const pform = page.locator('form.plan-quick');
  // carga rápida con teclado: Detalle, Tab, Monto, Enter
  await pform.getByLabel('Detalle').click();
  await page.keyboard.type('Alquiler');
  await page.keyboard.press('Tab');
  await page.keyboard.type('25000');
  await page.keyboard.press('Enter');
  await page.getByTestId('previsto-Alquiler').waitFor();
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => ({
    d: document.querySelector('[aria-label=Detalle]').value, m: document.querySelector('[aria-label=Monto]').value,
    f: document.activeElement?.getAttribute('aria-label'),
  }));
  log(after.d === '' && after.m === '' && after.f === 'Detalle', 'Renglón Detalle + Monto agregado: casillas vacías y cursor listo para el siguiente');
  await text(page, 'previsto-total', '$ 25.000', 'Previstos · el renglón se suma al total');
  await pform.getByLabel('Detalle').fill('Internet');
  await pform.getByLabel('Monto').fill('8.000');
  await pform.getByRole('button', { name: /Más opciones/ }).click();
  await pform.locator('select').selectOption({ label: '🏠 Casa y servicios' });
  await pform.getByRole('button', { name: 'Agregar a la lista' }).click();
  await page.getByTestId('previsto-Internet').waitFor();
  await text(page, 'previsto-total', '$ 33.000', 'Previstos · total con dos renglones');
  log(((await page.locator('.plan-total-row').textContent()) ?? '').replace(/ /g, ' ').includes('$ 33.000'), 'Renglón «Total» al pie de la lista');
  await text(page, 'previsto-despues', '$ 25.000', 'Previstos · saldo después de pagar todo');
  await page.getByTestId('previsto-Internet').locator('.plan-row').click();
  await page.getByTestId('previsto-Internet').getByRole('button', { name: 'Pagar' }).click();
  const prefill = await page.locator('#amount').inputValue();
  log(prefill === '8.000' && await page.locator('.sheet .chip-cat.is-on', { hasText: 'Casa y servicios' }).count() === 1, '«Pagar» abre el gasto con importe y categoría precargados');
  await page.locator('.sheet .chip', { hasText: 'Banco' }).first().click();
  await saveSheet(page);
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await text(page, 'previsto-pendiente', '$ 25.000', 'Previstos · pendiente tras pagar Internet');
  log((await page.getByTestId('previsto-Internet').textContent()).includes('Pagado'), 'Internet queda marcado como pagado');
  const payTxs = (await db(page)).transactions.filter((t) => t.note === 'Internet');
  log(payTxs.length === 1 && payTxs[0].amount === 800000, 'El pago se registró una sola vez como gasto de $ 8.000');
  await page.getByRole('button', { name: /^Copiar a / }).click();
  await page.waitForTimeout(400);
  const plannedCount = await page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('lina-prueba');
    r.onsuccess = () => { const q = r.result.transaction('planned').objectStore('planned').getAll(); q.onsuccess = () => { res(q.result.length); r.result.close(); }; };
  }));
  log(plannedCount === 4, `«Copiar al mes siguiente» duplica la planificación (${plannedCount} previstos en total)`);
  await nav(page, 'Inicio');
  // el mes seleccionado quedó en el mes que viene: Inicio muestra cuánto falta pagar
  const homeCard = ((await page.getByTestId('home-previstos').textContent()) ?? '').replace(/\u00a0/g, ' ');
  log(homeCard.includes('$ 25.000 por pagar'), `Inicio muestra lo previsto pendiente («${homeCard.slice(0, 80)}»)`);
  await page.getByTestId('home-previstos').click();
  log(await page.getByRole('tab', { name: 'Gastos previstos', selected: true }).count() === 1, 'Inicio lleva directo a Gastos previstos');

  // 11. PWA: instalable y funciona sin conexión
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) { await page.reload(); await page.waitForSelector('.bottom-nav'); }
  log(await page.evaluate(() => !!navigator.serviceWorker.controller), 'Service worker activo y controlando la página');
  const cdp = await ctx.newCDPSession(page);
  const inst = await cdp.send('Page.getInstallabilityErrors');
  log(inst.installabilityErrors.length === 0, `Instalable como app (errores de instalabilidad: ${inst.installabilityErrors.map((e) => e.errorId).join(', ') || 'ninguno'})`);
  const manifest = await cdp.send('Page.getAppManifest');
  const mf = JSON.parse(manifest.data);
  log(manifest.errors.length === 0 && mf.short_name === 'Lina' && mf.display === 'standalone', `Manifest válido (${mf.name}, ${mf.display}, ${mf.icons.length} íconos)`);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.bottom-nav', { timeout: 8000 });
  const total = await page.getByTestId('saldo-total').textContent();
  log(total.includes('$'), `Abre sin conexión y muestra los datos (saldo ${total.trim()})`);
  await ctx.setOffline(false);
  await ctx.close();
} catch (e) {
  log(false, `Excepción: ${e.message.split('\n').slice(0, 3).join(' | ')}`);
  await page?.screenshot({ path: process.env.SHOT ?? join(dir, '..', 'lina-e2e-fallo.png') }).catch(() => {});
} finally {
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* Edge puede tardar en liberar el perfil */ }
  console.log(`\n${ok} comprobaciones OK, ${fail} fallidas`);
  process.exit(fail ? 1 : 0);
}
