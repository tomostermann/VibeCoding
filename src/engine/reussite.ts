// Reussite (CLAUDE.md, "Réussite"): runs built from the announced rank up to
// the Ace and down to the 7, one card at a time.

import {
  type Card,
  cardId,
  PLAYER_COUNT,
  type PlayerIndex,
  RANKS,
  type Rank,
  rankStrength,
  removeCard,
  sameCard,
  type Suit,
} from "./cards";

/** The cards of one suit on the table, from low to high (inclusive). */
export interface SuitRun {
  readonly low: Rank;
  readonly high: Rank;
}

/** null means the suit is not open yet. */
export type ReussiteLayout = Readonly<Record<Suit, SuitRun | null>>;

export interface ReussiteView {
  readonly player: PlayerIndex;
  readonly hand: readonly Card[];
  readonly layout: ReussiteLayout;
  readonly openingRank: Rank;
  readonly playable: readonly Card[];
  readonly handSizes: readonly number[];
  readonly finished: readonly PlayerIndex[];
}

/** Picks one card among view.playable. Only called when that list is not empty. */
export type ReussiteChooser = (view: ReussiteView) => Card;

export type ReussiteMove =
  | { readonly player: PlayerIndex; readonly card: Card }
  | { readonly player: PlayerIndex; readonly pass: true };

export interface ReussiteResult {
  readonly scores: number[];
  readonly finishOrder: PlayerIndex[];
  readonly moves: ReussiteMove[];
}

/** Points for the 1st and 2nd player to empty their hand; the others score 0. */
const FINISH_SCORES = [-32, -16] as const;

export function emptyLayout(): ReussiteLayout {
  return { spades: null, hearts: null, diamonds: null, clubs: null };
}

function isPlayable(c: Card, layout: ReussiteLayout, openingRank: Rank): boolean {
  const run = layout[c.suit];
  if (run === null) return c.rank === openingRank;
  const s = rankStrength(c.rank);
  return s === rankStrength(run.high) + 1 || s === rankStrength(run.low) - 1;
}

export function playableCards(hand: readonly Card[], layout: ReussiteLayout, openingRank: Rank): Card[] {
  return hand.filter((c) => isPlayable(c, layout, openingRank));
}

/** Returns a new layout with the card placed. Throws if the card is not playable. */
export function placeCard(layout: ReussiteLayout, c: Card, openingRank: Rank): ReussiteLayout {
  if (!isPlayable(c, layout, openingRank)) {
    throw new Error(`Card ${cardId(c)} is not playable in a reussite at ${openingRank}`);
  }
  const run = layout[c.suit];
  let next: SuitRun;
  if (run === null) next = { low: c.rank, high: c.rank };
  else if (rankStrength(c.rank) > rankStrength(run.high)) next = { low: run.low, high: c.rank };
  else next = { low: c.rank, high: run.high };
  return { ...layout, [c.suit]: next };
}

/**
 * Plays one reussite deal. The starter (the contract player) plays first, then
 * play turns to the left (index + 1), skipping players who have finished.
 * A player with no playable card passes automatically. Placing an Ace gives
 * one extra turn. The deal ends as soon as the 2nd player empties their hand.
 */
export function playReussite(
  hands: readonly (readonly Card[])[],
  openingRank: Rank,
  starter: PlayerIndex,
  choose: ReussiteChooser,
): ReussiteResult {
  if (hands.length !== PLAYER_COUNT) {
    throw new Error(`Expected ${PLAYER_COUNT} hands, got ${hands.length}`);
  }
  if (!RANKS.includes(openingRank)) throw new Error(`Unknown opening rank ${String(openingRank)}`);
  if (!Number.isInteger(starter) || starter < 0 || starter >= PLAYER_COUNT) {
    throw new Error(`Invalid starter ${starter}`);
  }
  if (hands.some((h) => h.length === 0)) throw new Error("Every player must start with at least one card");

  const current: Card[][] = hands.map((h) => [...h]);
  let layout = emptyLayout();
  const finishOrder: PlayerIndex[] = [];
  const moves: ReussiteMove[] = [];
  const isFinished = (p: PlayerIndex) => finishOrder.includes(p);

  let player = starter;
  // Consecutive passes by different active players; a full round of them means
  // nobody can ever play again (only reachable with hand-built hands).
  let passesInARow = 0;

  while (finishOrder.length < FINISH_SCORES.length) {
    const hand = current[player]!;
    const playable = playableCards(hand, layout, openingRank);
    let extraTurn = false;

    if (playable.length === 0) {
      moves.push({ player, pass: true });
      passesInARow++;
      if (passesInARow >= PLAYER_COUNT - finishOrder.length) {
        throw new Error("Reussite is blocked: no remaining player can place a card");
      }
    } else {
      const chosen = choose({
        player,
        hand: [...hand],
        layout,
        openingRank,
        playable: [...playable],
        handSizes: current.map((h) => h.length),
        finished: [...finishOrder],
      });
      if (!hand.some((c) => sameCard(c, chosen))) {
        throw new Error(`Player ${player} chose ${cardId(chosen)}, which is not in hand`);
      }
      if (!playable.some((c) => sameCard(c, chosen))) {
        throw new Error(`Player ${player} chose ${cardId(chosen)}, which is not playable in a reussite at ${openingRank}`);
      }
      layout = placeCard(layout, chosen, openingRank);
      current[player] = removeCard(hand, chosen);
      moves.push({ player, card: chosen });
      passesInARow = 0;

      if (current[player]!.length === 0) finishOrder.push(player);
      else extraTurn = chosen.rank === "A";
    }

    if (extraTurn) continue;
    if (finishOrder.length >= FINISH_SCORES.length) break;
    do {
      player = (player + 1) % PLAYER_COUNT;
    } while (isFinished(player));
  }

  const scores = Array.from({ length: PLAYER_COUNT }, () => 0);
  finishOrder.forEach((p, i) => {
    scores[p] = FINISH_SCORES[i]!;
  });
  return { scores, finishOrder, moves };
}
