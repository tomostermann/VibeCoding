// Points of the five trick games (CLAUDE.md, "Jeux à plis"). Lower is better.
import type { Card } from "./cards";

export const TRICK_GAMES = ["barbu", "dames", "coeurs", "plis", "salade"] as const;
export type TrickGame = (typeof TRICK_GAMES)[number];

export const ROUND_TOTAL: Readonly<Record<TrickGame, number>> = {
  barbu: 32,
  dames: 32,
  coeurs: 32,
  plis: 32,
  salade: 128,
};

const KING_OF_HEARTS_POINTS = 32;
const QUEEN_POINTS = 8;
const HEART_POINTS = 4;
const TRICK_POINTS = 4;

export const isKingOfHearts = (c: Card): boolean => c.rank === "K" && c.suit === "hearts";
export const isQueen = (c: Card): boolean => c.rank === "Q";
export const isHeart = (c: Card): boolean => c.suit === "hearts";

function barbuPoints(cards: readonly Card[]): number {
  return cards.some(isKingOfHearts) ? KING_OF_HEARTS_POINTS : 0;
}
function damesPoints(cards: readonly Card[]): number {
  return cards.filter(isQueen).length * QUEEN_POINTS;
}
function coeursPoints(cards: readonly Card[]): number {
  return cards.filter(isHeart).length * HEART_POINTS;
}

/** Points taken by the winner of a trick made of `cards`, for the given game. */
export function trickPoints(game: TrickGame, cards: readonly Card[]): number {
  switch (game) {
    case "barbu":
      return barbuPoints(cards);
    case "dames":
      return damesPoints(cards);
    case "coeurs":
      return coeursPoints(cards);
    case "plis":
      return TRICK_POINTS;
    case "salade":
      return barbuPoints(cards) + damesPoints(cards) + coeursPoints(cards) + TRICK_POINTS;
  }
}

/**
 * The round stops as soon as every card that counts has been taken:
 * the King of hearts (Barbu), the 4 queens (Dames), the 8 hearts (Coeurs).
 * Plis and Salade count tricks, so they always go to the 8th trick.
 */
export function allPointsTaken(game: TrickGame, takenCards: readonly Card[]): boolean {
  switch (game) {
    case "barbu":
      return takenCards.some(isKingOfHearts);
    case "dames":
      return takenCards.filter(isQueen).length === 4;
    case "coeurs":
      return takenCards.filter(isHeart).length === 8;
    case "plis":
    case "salade":
      return false;
  }
}
