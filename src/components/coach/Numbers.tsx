import { bigBlinds, optionLabel, percent } from '@/coach/explain';
import type { Analysis } from '@/engine/analyze';
import { HOLDING_KINDS, type HoldingKind, type Mix } from '@/engine/board';
import { cn } from '@/lib/cn';

/** Chance of winning, with the price of a call marked on the same scale. */
export function EquityMeter({ analysis: a }: { analysis: Analysis }) {
  const facing = a.toCall > 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p>
          You win <span className="num text-3xl leading-none">{percent(a.equity)}</span>
        </p>
        {facing && (
          <p className="text-ink-soft">
            need <span className="num text-xl text-ink">{percent(a.need)}</span> to call
          </p>
        )}
      </div>
      <div
        className="relative mt-2 h-3 rounded-full bg-[#CFDCF5]"
        role="img"
        aria-label={`You win ${percent(a.equity)}${facing ? `, a call needs ${percent(a.need)}` : ''}`}
      >
        <div className="h-full rounded-full bg-move-raise" style={{ width: percent(a.equity) }} />
        {facing && (
          <div
            className="absolute -inset-y-1 w-[3px] -translate-x-1/2 rounded bg-ink ring-2 ring-paper"
            style={{ left: percent(a.need) }}
          />
        )}
      </div>
    </div>
  );
}

/** What each option is worth, on one shared scale around zero (folding). */
export function OptionBars({ analysis: a, chosen }: { analysis: Analysis; chosen?: number }) {
  const high = Math.max(0.01, ...a.options.map((o) => o.ev));
  const low = Math.min(0, ...a.options.map((o) => Math.max(o.ev, -2 * high - 2)));
  const span = high - low;
  const zero = (-low / span) * 100;
  return (
    <table className="w-full border-separate border-spacing-y-1">
      <caption className="mb-1 text-left text-[0.9375rem] text-ink-soft">
        Value of each option in big blinds
      </caption>
      <tbody>
        {a.options.map((o, i) => {
          const best = i === a.best;
          const size = (Math.min(Math.abs(o.ev), 2 * high + 2) / span) * 100;
          return (
            <tr key={`${o.type}${o.to}`}>
              <th
                scope="row"
                className="w-px whitespace-nowrap pr-3 text-left font-sign text-lg font-bold leading-none"
              >
                {optionLabel(o, a)}
              </th>
              <td>
                <div className="relative h-5">
                  <div className="absolute inset-y-0 w-px bg-ink/30" style={{ left: `${zero}%` }} />
                  <div
                    className={cn(
                      'absolute inset-y-[3px]',
                      best ? 'bg-move-raise' : 'bg-[#9DB4E0]',
                      o.ev >= 0 ? 'rounded-r' : 'rounded-l',
                    )}
                    style={
                      o.ev >= 0
                        ? { left: `${zero}%`, width: `${size}%` }
                        : { right: `${100 - zero}%`, width: `${size}%` }
                    }
                  />
                </div>
              </td>
              <td className="num w-px whitespace-nowrap pl-3 text-right text-lg leading-none">
                {bigBlinds(o.ev).replace('-', '−')}
              </td>
              <td className="w-px whitespace-nowrap pl-2 text-sm font-semibold leading-none text-ink-soft">
                {best && chosen === i ? 'Best, yours' : best ? 'Best' : chosen === i ? 'Yours' : ''}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const KIND_NAMES: Record<HoldingKind, string> = {
  strong: 'Two pair or better',
  topPair: 'Top pair, overpair',
  pair: 'Smaller pair',
  draw: 'Draw',
  air: 'Nothing yet',
};

export function MixBars({ mix }: { mix: Mix }) {
  const top = Math.max(...Object.values(mix));
  return (
    <table className="w-full border-separate border-spacing-y-0.5">
      <tbody>
        {HOLDING_KINDS.map((kind) => (
          <tr key={kind}>
            <th scope="row" className="w-px whitespace-nowrap pr-3 text-left text-base font-normal">
              {KIND_NAMES[kind]}
            </th>
            <td>
              <div
                className="h-2.5 rounded-r bg-move-raise"
                style={{ width: `${(mix[kind] / top) * 100}%`, minWidth: mix[kind] > 0 ? 2 : 0 }}
              />
            </td>
            <td className="num w-px pl-3 text-right text-base">{percent(mix[kind])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
