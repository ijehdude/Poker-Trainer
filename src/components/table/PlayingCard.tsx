'use client';

import type { CSSProperties } from 'react';
import { type Card, RANK_CHARS, rankOf, suitOf } from '@/engine/cards';
import { SuitIcon } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { useSettings } from '@/store/settings';

const RANK_WORDS = [
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'jack',
  'queen',
  'king',
  'ace',
];
const SUIT_WORDS = ['clubs', 'diamonds', 'hearts', 'spades'];
const FOUR_COLORS = ['text-[#0A7650]', 'text-[#1F55C4]', 'text-[#C81E3A]', 'text-ink'];
const TWO_COLORS = ['text-ink', 'text-[#C81E3A]', 'text-[#C81E3A]', 'text-ink'];

export const cardName = (card: Card): string =>
  `${RANK_WORDS[rankOf(card)]} of ${SUIT_WORDS[suitOf(card)]}`;

export function PlayingCard({
  card,
  width,
  delay = 0,
  dim = false,
  className,
}: {
  /** null is a face-down card, undefined an empty slot. */
  card: Card | null | undefined;
  /** Any CSS width; everything on the card scales with it. */
  width: string;
  delay?: number;
  dim?: boolean;
  className?: string;
}) {
  const fourColor = useSettings((s) => s.fourColorDeck);
  const style = { '--w': width, animationDelay: `${delay}ms` } as CSSProperties;
  if (card === undefined)
    return (
      <span className={cn('pcard pcard-slot shadow-none', className)} style={style} aria-hidden />
    );
  if (card === null)
    return (
      <span
        className={cn('pcard pcard-back animate-deal', className)}
        style={style}
        role="img"
        aria-label="face-down card"
      />
    );
  const suit = suitOf(card);
  const rank = RANK_CHARS[rankOf(card)]!;
  return (
    <span
      role="img"
      aria-label={cardName(card)}
      style={style}
      className={cn(
        'pcard animate-deal transition-opacity',
        (fourColor ? FOUR_COLORS : TWO_COLORS)[suit],
        dim && 'opacity-50',
        className,
      )}
    >
      <span className="pcard-rank" aria-hidden>
        {rank === 'T' ? '10' : rank}
      </span>
      <SuitIcon suit={suit} className="pcard-suit" />
    </span>
  );
}
