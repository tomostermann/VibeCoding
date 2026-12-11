// Cards of the 32-card deck used by the Barbu (CLAUDE.md, "Règles du jeu").

export const SUITS = ["spades", "hearts", "diamonds", "clubs"] as const;
/** Ranks from weakest to strongest: 7 < 8 < 9 < 10 < J < Q < K < A. */
export const RANKS = ["7", "8", "9", "10", "J", "Q", "K", "A"] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];

export interface Card {
  readonly suit: Suit;
  readonly rank: Rank;
}

export type PlayerIndex = number;
export const PLAYER_COUNT = 4;
export const HAND_SIZE = 8;

export function card(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

export function cardId(c: Card): string {
  return `${c.rank}-${c.suit}`;
}

export function sameCard(a: Card, b: Card): boolean {
  return a.rank === b.rank && a.suit === b.suit;
}

/** Higher is stronger. Used to win tricks; suits are never ranked in play. */
export function rankStrength(rank: Rank): number {
  return RANKS.indexOf(rank);
}

export function createDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => card(rank, suit)));
}

/** Returns a number in [0, 1). Injected everywhere randomness is needed. */
export type Rng = () => number;

/** Small seeded generator (mulberry32) so games and tests are reproducible. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(rng: Rng, max: number): number {
  // Clamped so that an rng returning exactly 1 cannot go out of range.
  return Math.min(max - 1, Math.floor(rng() * max));
}

/** Fisher-Yates shuffle on a copy. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function removeCard(hand: readonly Card[], c: Card): Card[] {
  const i = hand.findIndex((h) => sameCard(h, c));
  if (i < 0) throw new Error(`Card ${cardId(c)} is not in hand`);
  return [...hand.slice(0, i), ...hand.slice(i + 1)];
}
