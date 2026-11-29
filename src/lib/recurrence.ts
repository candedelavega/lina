import { addDays, daysInMonth, pad, parseISO } from './dates';
import type { Recurring } from './types';

/**
 * Fechas de ocurrencia posteriores a `after` (exclusivo) y hasta `until` (inclusive).
 * Mensual: si el día original no existe en el mes, usa el último día de ese mes,
 * pero conserva el día original para los meses siguientes.
 */
export function occurrences(rec: Pick<Recurring, 'frequency' | 'startDate'>, after: string | null, until: string): string[] {
  const out: string[] = [];
  if (until < rec.startDate) return out;
  if (rec.frequency === 'weekly') {
    let d = rec.startDate;
    for (let i = 0; d <= until && i < 10000; i++, d = addDays(d, 7)) if (!after || d > after) out.push(d);
    return out;
  }
  const { y, m, d: day } = parseISO(rec.startDate);
  let yy = y, mm = m;
  for (let i = 0; i < 2400; i++) {
    const date = `${yy}-${pad(mm)}-${pad(Math.min(day, daysInMonth(yy, mm)))}`;
    if (date > until) break;
    if (!after || date > after) out.push(date);
    if (++mm > 12) { mm = 1; yy++; }
  }
  return out;
}

/** Próxima fecha a partir de hoy (para mostrar en la lista de recurrentes) */
export function nextOccurrence(rec: Pick<Recurring, 'frequency' | 'startDate' | 'lastDate'>): string {
  const far = `${Number((rec.lastDate ?? rec.startDate).slice(0, 4)) + 2}-12-31`;
  return occurrences(rec, rec.lastDate, far)[0] ?? rec.startDate;
}

/** Id determinista: registrar la misma ocurrencia dos veces sobrescribe en lugar de duplicar. */
export const occurrenceId = (recId: string, date: string) => `rec_${recId}_${date}`;
