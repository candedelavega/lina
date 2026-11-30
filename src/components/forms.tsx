import { useEffect, useState, type InputHTMLAttributes } from 'react';
import { centsToInput, parseAmount } from '../lib/money';

/** Input de importe: acepta coma decimal y puntos de miles; formatea al salir. */
export function AmountInput({ value, onChange, ...rest }: { value: string; onChange: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <span className="amount-input">
      <span aria-hidden>$</span>
      <input
        className="input" inputMode="decimal" autoComplete="off" placeholder="0" {...rest}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
        // se lee el valor actual del campo (no el de la última renderización) para no revivir un monto ya borrado
        onBlur={(e) => { const c = parseAmount(e.target.value); if (c !== null) onChange(centsToInput(c)); }}
      />
    </span>
  );
}

export function useMediaQuery(q: string) {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}
export const useIsDesktop = () => useMediaQuery('(min-width: 960px)');

export function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
