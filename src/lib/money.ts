/** Convierte texto escrito en formato argentino ("15.000,50", "1500", "12,5") a centavos enteros. */
export function parseAmount(input: string): number | null {
  let s = input.replace(/[\s$]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [int, frac = ''] = s.split('.');
  const cents = Number(int) * 100 + Number((frac + '00').slice(0, 2));
  return Number.isSafeInteger(cents) ? cents : null;
}

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Formato argentino: $ 15.000 o $ 15.000,50 */
export function formatARS(cents: number, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(Math.round(cents));
  const int = group(String(Math.floor(abs / 100)));
  const frac = abs % 100;
  const body = frac ? `${int},${String(frac).padStart(2, '0')}` : int;
  const sign = cents < 0 ? '−' : opts.sign && cents > 0 ? '+' : '';
  // espacio duro: el «$» nunca queda separado del número al cortar línea
  return `${sign}$\u00a0${body}`;
}

/** Valor para precargar un input de importe al editar */
export function centsToInput(cents: number): string {
  const int = Math.floor(cents / 100), frac = cents % 100;
  return frac ? `${group(String(int))},${String(frac).padStart(2, '0')}` : group(String(int));
}
