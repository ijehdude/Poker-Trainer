'use client';

import { describeScore, scoreHand } from '@/engine/evaluator';
import { type Hand, isLive, potSize, type Seat } from '@/engine/hand';
import { STYLES, type StyleId } from '@/engine/policy';
import { cn } from '@/lib/cn';
import { Chips } from './Chips';
import { PlayingCard } from './PlayingCard';

/** Higher card on the left, the way most players hold them. */
const highFirst = (cards: readonly number[]): number[] => [...cards].sort((a, b) => b - a);

/** Spelled out so Tailwind can see the names. Clockwise from the hero's left. */
const SPOTS = ['felt-s1', 'felt-s2', 'felt-s3', 'felt-s4'];

/** The whole table for one moment of a hand. Used by Play, Drills, and replays. */
export function Table({ hand, showAll = false }: { hand: Hand; showAll?: boolean }) {
  return (
    <div className="felt">
      <div className="felt-grid">
        {hand.seats.slice(1).map((seat, i) => (
          <div key={seat.id} className={cn('felt-seat flex gap-1.5', SPOTS[i])}>
            <Plate hand={hand} seat={seat} showCards={showAll || hand.shown.includes(seat.id)} />
            <Bet hand={hand} seat={seat} />
          </div>
        ))}
        <Board hand={hand} />
        <Hero hand={hand} seat={hand.seats[0]!} />
      </div>
    </div>
  );
}

const ACTION_WORDS = {
  fold: 'Fold',
  check: 'Check',
  call: 'Call',
  bet: 'Bet',
  raise: 'Raise',
} as const;

function Bet({ hand, seat }: { hand: Hand; seat: Seat }) {
  const last = seat.last && !hand.done ? ACTION_WORDS[seat.last.type] : undefined;
  return (
    <div className="flex h-5 items-center px-1">
      {!hand.done && seat.street > 0 && seat.status !== 'folded' ? (
        <Chips
          key={seat.street}
          amount={seat.street}
          label={seat.status === 'allin' ? 'All in' : last}
        />
      ) : last === 'Check' ? (
        <span data-part="bet" className="animate-rise text-sm leading-none text-cloth-mist">
          Check
        </span>
      ) : null}
    </div>
  );
}

function PositionTag({ seat, active }: { seat: Seat; active: boolean }) {
  const button = seat.position === 'BTN';
  return (
    <span
      title={button ? 'Dealer button' : undefined}
      className={cn(
        'rounded px-1 py-0.5 font-sign text-xs font-bold leading-none',
        button
          ? 'bg-chip text-ink'
          : active
            ? 'bg-ink/10 text-ink-soft'
            : 'bg-white/15 text-cloth-mist',
      )}
    >
      {seat.position}
    </span>
  );
}

function Plate({ hand, seat, showCards }: { hand: Hand; seat: Seat; showCards: boolean }) {
  if (seat.status === 'out') {
    return (
      <div className="rounded-xl border border-dashed border-white/20 px-3 py-2 text-sm text-cloth-mist/70">
        {seat.name} is out
      </div>
    );
  }
  const active = hand.toAct === seat.id;
  const folded = seat.status === 'folded';
  const won = hand.payouts.find((p) => p.seat === seat.id)?.amount;
  const cards = showCards && seat.cards ? highFirst(seat.cards) : null;
  return (
    <div
      data-part="seat"
      className={cn(
        'felt-plate flex min-w-[6.5rem] items-center gap-2 rounded-xl py-1.5 pr-3 transition-colors duration-200',
        folded && !cards ? 'pl-3' : 'pl-1.5',
        active ? 'bg-paper text-ink shadow-lift' : 'bg-cloth-deep text-white',
        won && 'ring-2 ring-chip',
        folded && !cards && 'opacity-50',
      )}
    >
      {(cards || !folded) && (
        <div className={cn('flex', !cards && 'felt-backs')}>
          <PlayingCard card={cards ? cards[0] : null} width="var(--seat-card)" dim={folded} />
          <PlayingCard
            card={cards ? cards[1] : null}
            width="var(--seat-card)"
            dim={folded}
            className="-ml-[calc(var(--seat-card)*0.3)]"
          />
        </div>
      )}
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="felt-name truncate font-sign text-base font-bold leading-tight">
            {seat.name}
          </span>
          <PositionTag seat={seat} active={active} />
        </div>
        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="num text-lg leading-tight">{seat.stack}</span>
          {won ? (
            <span className="num text-sm text-chip">+{won}</span>
          ) : (
            <span
              className={cn(
                'felt-style text-[0.8125rem] leading-tight',
                active ? 'text-ink-soft' : 'text-cloth-mist',
              )}
            >
              {STYLES[seat.style as StyleId]?.name}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function resultLine(hand: Hand): string {
  const names = hand.payouts.map((p) => hand.seats[p.seat]!);
  if (names.length === 0) return '';
  const best = names[0]!;
  const verb = (seat: Seat) => (seat.isHero ? 'You win' : `${seat.name} wins`);
  if (hand.shown.length === 0) return `${verb(best)} ${hand.payouts[0]!.amount}`;
  const made = (seat: Seat) => describeScore(scoreHand([...seat.cards!, ...hand.board]));
  if (names.length === 1) return `${verb(best)} ${hand.payouts[0]!.amount} with ${made(best)}`;
  const scores = names.map((s) => scoreHand([...s.cards!, ...hand.board]));
  const joined = names.map((s) => s.name).join(' and ');
  return scores.every((s) => s === scores[0])
    ? `${joined} split the pot`
    : `${joined} each win a pot`;
}

function Board({ hand }: { hand: Hand }) {
  return (
    <div className="felt-board flex min-h-0 flex-col items-center justify-center gap-[clamp(0.3rem,2cqh,0.9rem)]">
      <p
        aria-live="polite"
        data-part="pot"
        className="felt-result text-center font-sign text-[clamp(1.15rem,3.6cqh,1.75rem)] font-bold leading-tight text-white"
      >
        {hand.done ? (
          resultLine(hand)
        ) : (
          <>
            Pot <span className="num">{potSize(hand)}</span>
          </>
        )}
      </p>
      <div data-part="board" className="flex gap-[clamp(0.25rem,1cqw,0.6rem)]">
        {Array.from({ length: 5 }, (_, i) => (
          <PlayingCard
            key={`${i}-${hand.board[i] ?? 'x'}`}
            card={hand.board[i]}
            width="var(--board-card)"
            delay={i < 3 ? i * 90 : 0}
          />
        ))}
      </div>
    </div>
  );
}

function Hero({ hand, seat }: { hand: Hand; seat: Seat }) {
  const active = hand.toAct === seat.id;
  const folded = !isLive(seat);
  const won = hand.payouts.find((p) => p.seat === seat.id)?.amount;
  return (
    <div className="felt-hero flex flex-col items-center gap-1.5">
      <div className={hand.done ? 'felt-spare' : undefined}>
        <Bet hand={hand} seat={seat} />
      </div>
      <div data-part="hero" className="flex items-end gap-3">
        <div className="flex gap-1.5">
          {(seat.cards ? highFirst(seat.cards) : []).map((c, i) => (
            <PlayingCard key={c} card={c} width="var(--hero-card)" delay={i * 90} dim={folded} />
          ))}
        </div>
        <div
          className={cn(
            'mb-1 rounded-xl px-3 py-2 transition-colors duration-200',
            active ? 'bg-paper text-ink' : 'bg-cloth-deep text-white',
            won && 'ring-2 ring-chip',
          )}
        >
          <div className="flex items-center gap-1.5">
            <span className="font-sign text-base font-bold leading-tight">You</span>
            <PositionTag seat={seat} active={active} />
          </div>
          <div className="num text-xl leading-tight">
            {seat.stack} {won && <span className="text-base text-chip">+{won}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
