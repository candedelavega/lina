import type { SVGProps } from 'react';

const base = (p: SVGProps<SVGSVGElement>) => ({
  width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, ...p,
});

export const IconHome = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" /></svg>
);
export const IconList = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r=".9" fill="currentColor" /><circle cx="4.5" cy="12" r=".9" fill="currentColor" /><circle cx="4.5" cy="18" r=".9" fill="currentColor" /></svg>
);
export const IconBudget = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M12 3a9 9 0 1 0 9 9h-9z" /><path d="M15 3.5A9 9 0 0 1 20.5 9H15z" /></svg>
);
export const IconMore = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="5" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="19" cy="12" r="1.3" fill="currentColor" /></svg>
);
export const IconPlus = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base({ strokeWidth: 2, ...p })}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconChevron = ({ dir = 'right', ...p }: SVGProps<SVGSVGElement> & { dir?: 'left' | 'right' | 'down' }) => (
  <svg {...base(p)}>{dir === 'left' ? <path d="m14.5 6-6 6 6 6" /> : dir === 'down' ? <path d="m6 9.5 6 6 6-6" /> : <path d="m9.5 6 6 6-6 6" />}</svg>
);
export const IconClose = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconSearch = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
);
export const IconCalendar = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
);
export const IconTransfer = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M5 8h13l-3.5-3.5M19 16H6l3.5 3.5" /></svg>
);
export const IconRepeat = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3" /></svg>
);

/** Ramita botánica de línea fina, decorativa */
export const Sprig = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 120 120" fill="none" aria-hidden {...p}>
    <path d="M20 112C42 82 60 58 98 14" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    {[
      [38, 86, -35], [50, 70, -40], [62, 55, -45], [74, 41, -50], [86, 28, -52],
    ].map(([x, y, r], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
        <path d="M0 0c6-10 18-12 24-8C18-2 8 2 0 0z" stroke="currentColor" strokeWidth="1.1" />
        <path d="M0 0c-4 10 0 22 6 26C8 18 6 8 0 0z" stroke="currentColor" strokeWidth="1.1" />
      </g>
    ))}
    <circle cx="99" cy="12" r="4" stroke="currentColor" strokeWidth="1.1" />
  </svg>
);

/* Monedero con cierre de corazón: ícono de marca (ver portfolio). */
export const Purse = ({ tile, ...p }: SVGProps<SVGSVGElement> & { tile?: boolean }) => (
  <svg viewBox={tile ? '0 0 100 100' : '12 16 76 64'} aria-hidden {...p}>
    {tile && <rect width="100" height="100" rx="30" fill="var(--petal)" />}
    <g fill="none" stroke="var(--rose-ink)" strokeWidth="5.4" strokeLinejoin="round" strokeLinecap="round">
      <path d="M50 38.6H30.5C25 38.6 21.8 42.4 21.3 47.5C21 50.5 19.6 53.5 18 57.2L16.2 61.8C13 69.5 18.2 77.4 26.5 77.4H73.5C81.8 77.4 87 69.5 83.8 61.8L82 57.2C80.4 53.5 79 50.5 78.7 47.5C78.2 42.4 75 38.6 69.5 38.6Z" />
      <path d="M50 35.2L42.6 28C39 24.5 40.3 19.6 44.6 19.4C47.2 19.3 48.8 21.2 50 23C51.2 21.2 52.8 19.3 55.4 19.4C59.7 19.6 61 24.5 57.4 28Z" />
    </g>
  </svg>
);
