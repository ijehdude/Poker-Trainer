/**
 * Cards are plain integers 0–51 everywhere in the engine: `rank * 4 + suit`,
 * where rank 0 is a deuce and rank 12 is an ace. Integers keep the hot loops
 * fast and make every spot trivially serializable to the worker and storage.
 */

export type Card = number;

export const RANK_CHARS = '23456789TJQKA';
export const SUIT_CHARS = 'cdhs';
export const SUIT_SYMBOLS = ['♣', '♦', '♥', '♠'] as const;

export const rankOf = (card: Card): number => card >> 2;
export const suitOf = (card: Card): number => card & 3;
export const makeCard = (rank: number, suit: number): Card => rank * 4 + suit;

export function parseCard(token: string): Card {
  const rank = RANK_CHARS.indexOf(token[0]?.toUpperCase() ?? '');
  const suit = SUIT_CHARS.indexOf(token[1]?.toLowerCase() ?? '');
  if (token.length !== 2 || rank < 0 || suit < 0) throw new Error(`Not a card: "${token}"`);
  return makeCard(rank, suit);
}

/** Parse "As Kd" or "AsKd" into cards. */
export function parseCards(text: string): Card[] {
  return (text.replace(/\s+/g, '').match(/.{1,2}/g) ?? []).map(parseCard);
}

export const formatCard = (card: Card): string =>
  RANK_CHARS[rankOf(card)]! + SUIT_CHARS[suitOf(card)]!;

/** "A♠" — for prose. Tens read as "10", the way people say them. */
export const prettyCard = (card: Card): string => {
  const rank = RANK_CHARS[rankOf(card)]!;
  return (rank === 'T' ? '10' : rank) + SUIT_SYMBOLS[suitOf(card)]!;
};

export const prettyCards = (cards: readonly Card[]): string => cards.map(prettyCard).join(' ');

export function shuffledDeck(rng: () => number): Card[] {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}
