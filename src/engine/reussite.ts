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

/** A reussite deal in progress. Unless the deal is over, `current` has a card to place. */
export interface ReussiteState {
  readonly hands: readonly (readonly Card[])[];
  readonly layout: ReussiteLayout;
  readonly openingRank: Rank;
  readonly finishOrder: readonly PlayerIndex[];
  readonly moves: readonly ReussiteMove[];
  readonly current: PlayerIndex;
  readonly over: boolean;
  readonly scores: readonly number[];
}

function scoresOf(finishOrder: readonly PlayerIndex[]): number[] {
  const scores = Array.from({ length: PLAYER_COUNT }, () => 0);
  finishOrder.forEach((p, i) => {
    scores[p] = FINISH_SCORES[i]!;
  });
  return scores;
}

/**
 * From `player` on, records a pass for every player with no playable card,
 * until one can place a card. A full round of passes means the deal is blocked
 * (only reachable with hand-built hands).
 */
function settle(state: ReussiteState, player: PlayerIndex): ReussiteState {
  const moves = [...state.moves];
  const active = PLAYER_COUNT - state.finishOrder.length;
  let p = player;
  let passes = 0;
  while (playableCards(state.hands[p]!, state.layout, state.openingRank).length === 0) {
    moves.push({ player: p, pass: true });
    passes++;
    if (passes >= active) throw new Error("Reussite is blocked: no remaining player can place a card");
    p = nextActive(p, state.finishOrder);
  }
  return { ...state, moves, current: p };
}

function nextActive(player: PlayerIndex, finishOrder: readonly PlayerIndex[]): PlayerIndex {
  let p = player;
  do {
    p = (p + 1) % PLAYER_COUNT;
  } while (finishOrder.includes(p));
  return p;
}

/** Starts a deal: the starter (the contract player) plays first. */
export function startReussite(hands: readonly (readonly Card[])[], openingRank: Rank, starter: PlayerIndex): ReussiteState {
  if (hands.length !== PLAYER_COUNT) {
    throw new Error(`Expected ${PLAYER_COUNT} hands, got ${hands.length}`);
  }
  if (!RANKS.includes(openingRank)) throw new Error(`Unknown opening rank ${String(openingRank)}`);
  if (!Number.isInteger(starter) || starter < 0 || starter >= PLAYER_COUNT) {
    throw new Error(`Invalid starter ${starter}`);
  }
  if (hands.some((h) => h.length === 0)) throw new Error("Every player must start with at least one card");
  const state: ReussiteState = {
    hands: hands.map((h) => [...h]),
    layout: emptyLayout(),
    openingRank,
    finishOrder: [],
    moves: [],
    current: starter,
    over: false,
    scores: scoresOf([]),
  };
  return settle(state, starter);
}

/** What the player to move may see. */
export function reussiteView(state: ReussiteState): ReussiteView {
  const hand = state.hands[state.current]!;
  return {
    player: state.current,
    hand: [...hand],
    layout: state.layout,
    openingRank: state.openingRank,
    playable: playableCards(hand, state.layout, state.openingRank),
    handSizes: state.hands.map((h) => h.length),
    finished: [...state.finishOrder],
  };
}

/**
 * The current player places `chosen`. Placing an Ace gives one extra turn.
 * The deal ends as soon as the 2nd player empties their hand.
 */
export function playReussiteCard(state: ReussiteState, chosen: Card): ReussiteState {
  if (state.over) throw new Error("The reussite is over: no more cards can be placed");
  const player = state.current;
  const hand = state.hands[player]!;
  if (!hand.some((c) => sameCard(c, chosen))) {
    throw new Error(`Player ${player} chose ${cardId(chosen)}, which is not in hand`);
  }
  if (!playableCards(hand, state.layout, state.openingRank).some((c) => sameCard(c, chosen))) {
    throw new Error(`Player ${player} chose ${cardId(chosen)}, which is not playable in a reussite at ${state.openingRank}`);
  }
  const rest = removeCard(hand, chosen);
  const finishOrder = rest.length === 0 ? [...state.finishOrder, player] : state.finishOrder;
  const next: ReussiteState = {
    ...state,
    hands: state.hands.map((h, p) => (p === player ? rest : h)),
    layout: placeCard(state.layout, chosen, state.openingRank),
    finishOrder,
    moves: [...state.moves, { player, card: chosen }],
    scores: scoresOf(finishOrder),
  };
  if (finishOrder.length >= FINISH_SCORES.length) return { ...next, over: true };
  const extraTurn = rest.length > 0 && chosen.rank === "A";
  return settle(next, extraTurn ? player : nextActive(player, finishOrder));
}

/** Plays one reussite deal with the same chooser for every player. */
export function playReussite(
  hands: readonly (readonly Card[])[],
  openingRank: Rank,
  starter: PlayerIndex,
  choose: ReussiteChooser,
): ReussiteResult {
  let state = startReussite(hands, openingRank, starter);
  while (!state.over) state = playReussiteCard(state, choose(reussiteView(state)));
  return { scores: [...state.scores], finishOrder: [...state.finishOrder], moves: [...state.moves] };
}
