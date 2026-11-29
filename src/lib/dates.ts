export const pad = (n: number) => String(n).padStart(2, '0');
export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => toISO(new Date());
export const currentMonth = () => todayISO().slice(0, 7);
export function parseISO(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}
export const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();
export const isISODate = (s: unknown): s is string => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const { y, m, d } = parseISO(s);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
};
export function addDays(iso: string, n: number): string {
  const { y, m, d } = parseISO(iso);
  return toISO(new Date(y, m - 1, d + n, 12));
}
export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
}
export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export function monthLabel(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}
export function weekday(iso: string) {
  const { y, m, d } = parseISO(iso);
  return new Date(y, m - 1, d, 12).getDay();
}
export function dayLabel(iso: string, long = false) {
  const today = todayISO();
  if (iso === today) return 'Hoy';
  if (iso === addDays(today, -1)) return 'Ayer';
  const { y, m, d } = parseISO(iso);
  const wd = WEEKDAYS[weekday(iso)];
  const base = long ? `${wd} ${d} de ${MONTHS[m - 1]}` : `${wd} ${d} ${MONTHS[m - 1].slice(0, 3)}`;
  return y === Number(today.slice(0, 4)) ? base : `${base} ${y}`;
}
export const shortDate = (iso: string) => {
  const { y, m, d } = parseISO(iso);
  return `${pad(d)}/${pad(m)}/${y}`;
};
