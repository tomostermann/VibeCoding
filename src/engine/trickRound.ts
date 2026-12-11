// One round of a trick game: from the deal to the last trick (or the early end).
import { type Card, cardId, HAND_SIZE, PLAYER_COUNT, type PlayerIndex, removeCard } from "./cards";
import { allPointsTaken, type TrickGame, trickPoints } from "./scoring";
import { assertLegalCard, legalCards, type PlayedCard, trickWinner } from "./trick";

export interface CompletedTrick {
  readonly leader: PlayerIndex;
  readonly cards: readonly PlayedCard[];
  readonly winner: PlayerIndex;
  readonly points: number;
}

/** What a player may see when choosing a card: never the other hands. */
export interface TrickView {
  readonly player: PlayerIndex;
  readonly game: TrickGame;
  readonly hand: readonly Card[];
  readonly trick: readonly PlayedCard[];
  readonly legal: readonly Card[];
  readonly completed: readonly CompletedTrick[];
  readonly roundScores: readonly number[];
}

export type TrickChooser = (view: TrickView) => Card;

export interface TrickRoundResult {
  readonly scores: number[];
  readonly tricks: CompletedTrick[];
}

export function nextPlayer(player: PlayerIndex): PlayerIndex {
  return (player + 1) % PLAYER_COUNT;
}

/** A trick round in progress. `current` is the player who must play next. */
export interface TrickRoundState {
  readonly game: TrickGame;
  readonly hands: readonly (readonly Card[])[];
  readonly trick: readonly PlayedCard[];
  readonly tricks: readonly CompletedTrick[];
  readonly scores: readonly number[];
  readonly current: PlayerIndex;
  readonly over: boolean;
}

export function startTrickRound(game: TrickGame, dealt: readonly (readonly Card[])[], leader: PlayerIndex): TrickRoundState {
  if (dealt.length !== PLAYER_COUNT) throw new Error(`Expected ${PLAYER_COUNT} hands, got ${dealt.length}`);
  if (!Number.isInteger(leader) || leader < 0 || leader >= PLAYER_COUNT) {
    throw new Error(`Invalid leader ${leader}: expected a player from 0 to ${PLAYER_COUNT - 1}`);
  }
  if (dealt.some((h) => h.length !== HAND_SIZE)) throw new Error(`Each hand must have ${HAND_SIZE} cards`);
  if (new Set(dealt.flat().map(cardId)).size !== PLAYER_COUNT * HAND_SIZE) {
    throw new Error("The hands must contain distinct cards");
  }
  return {
    game,
    hands: dealt.map((h) => [...h]),
    trick: [],
    tricks: [],
    scores: Array<number>(PLAYER_COUNT).fill(0),
    current: leader,
    over: false,
  };
}

/** What the player to move may see. */
export function trickView(state: TrickRoundState): TrickView {
  const hand = state.hands[state.current]!;
  return {
    player: state.current,
    game: state.game,
    hand: [...hand],
    trick: [...state.trick],
    legal: legalCards(hand, state.trick),
    completed: [...state.tricks],
    roundScores: [...state.scores],
  };
}

/** The current player plays `picked`. Throws if the round is over or the card is illegal. */
export function playTrickCard(state: TrickRoundState, picked: Card): TrickRoundState {
  if (state.over) throw new Error("The round is over: no more cards can be played");
  const player = state.current;
  const hand = state.hands[player]!;
  assertLegalCard(hand, state.trick, picked);
  const hands = state.hands.map((h, p) => (p === player ? removeCard(hand, picked) : h));
  const trick = [...state.trick, { player, card: picked }];
  if (trick.length < PLAYER_COUNT) {
    return { ...state, hands, trick, current: nextPlayer(player) };
  }
  const winner = trickWinner(trick);
  const points = trickPoints(state.game, trick.map((p) => p.card));
  const tricks = [...state.tricks, { leader: trick[0]!.player, cards: trick, winner, points }];
  const scores = state.scores.map((s, p) => (p === winner ? s + points : s));
  const taken = tricks.flatMap((t) => t.cards.map((p) => p.card));
  const over = tricks.length === HAND_SIZE || allPointsTaken(state.game, taken);
  return { ...state, hands, trick: [], tricks, scores, current: winner, over };
}

export function playTrickRound(
  game: TrickGame,
  dealt: readonly (readonly Card[])[],
  leader: PlayerIndex,
  choose: TrickChooser,
): TrickRoundResult {
  let state = startTrickRound(game, dealt, leader);
  while (!state.over) state = playTrickCard(state, choose(trickView(state)));
  return { scores: [...state.scores], tricks: [...state.tricks] };
}
