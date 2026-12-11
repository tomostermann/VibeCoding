// Texts shown to the player (in French).
import type { Card, PlayerIndex, Rank, Suit } from "../engine/cards";
import type { Game } from "../engine/game";

export const SEAT_NAMES = ["Nord", "Est", "Sud", "Ouest"] as const;

export const GAME_LABELS: Readonly<Record<Game, string>> = {
  barbu: "Barbu",
  dames: "Dames",
  coeurs: "Cœurs",
  plis: "Plis",
  salade: "Salade",
  reussite: "Réussite",
};

export const GAME_HINTS: Readonly<Record<Game, string>> = {
  barbu: "Roi de cœur = 32",
  dames: "8 par dame",
  coeurs: "4 par cœur",
  plis: "4 par pli",
  salade: "tout se cumule",
  reussite: "1er -32, 2e -16",
};

export const RANK_LABELS: Readonly<Record<Rank, string>> = {
  "7": "7",
  "8": "8",
  "9": "9",
  "10": "10",
  J: "V",
  Q: "D",
  K: "R",
  A: "A",
};

export const RANK_NAMES: Readonly<Record<Rank, string>> = {
  "7": "7",
  "8": "8",
  "9": "9",
  "10": "10",
  J: "valets",
  Q: "dames",
  K: "rois",
  A: "As",
};

export const SUIT_SYMBOLS: Readonly<Record<Suit, string>> = {
  spades: "♠",
  hearts: "♥",
  diamonds: "♦",
  clubs: "♣",
};

export const isRed = (c: Card): boolean => c.suit === "hearts" || c.suit === "diamonds";

export function cardLabel(c: Card): string {
  return `${RANK_LABELS[c.rank]}${SUIT_SYMBOLS[c.suit]}`;
}

export function playerName(seat: PlayerIndex, humanSeat: PlayerIndex): string {
  return seat === humanSeat ? `${SEAT_NAMES[seat]} (vous)` : SEAT_NAMES[seat]!;
}
