import { cn } from '@/lib/cn';

const colorOf = (amount: number) =>
  amount >= 100 ? '#101B30' : amount >= 25 ? '#0A7650' : amount >= 5 ? '#C81E3A' : '#8FA3C7';

/** One casino chip and the amount; the chip's color hints at the size. */
export function Chips({
  amount,
  label,
  className,
}: {
  amount: number;
  label?: string;
  className?: string;
}) {
  return (
    <span
      data-part="bet"
      className={cn(
        'inline-flex animate-rise items-center gap-1.5 whitespace-nowrap text-white',
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="h-[1.15rem] w-[1.15rem] shrink-0 drop-shadow" aria-hidden>
        <circle cx="12" cy="12" r="11.5" fill={colorOf(amount)} />
        <circle
          cx="12"
          cy="12"
          r="9.7"
          fill="none"
          stroke="#fff"
          strokeWidth="3.6"
          strokeDasharray="5.08 5.08"
        />
        <circle cx="12" cy="12" r="6.2" fill="#fff" fillOpacity=".92" />
      </svg>
      <span className="num text-lg leading-none">{amount}</span>
      {label && <span className="felt-word text-sm leading-none text-cloth-mist">{label}</span>}
    </span>
  );
}
