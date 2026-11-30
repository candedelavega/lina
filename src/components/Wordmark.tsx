import firma from '../assets/firma.png';

/* Firma manuscrita de Lina, reproducida desde el logo original. */
export const Wordmark = ({ className = '' }: { className?: string }) => (
  <img className={`wordmark ${className}`.trim()} src={firma} alt="Lina" width={613} height={249} />
);
