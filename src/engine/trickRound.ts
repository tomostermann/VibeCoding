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

export function playTrickRound(
  game: TrickGame,
  dealt: readonly (readonly Card[])[],
  leader: PlayerIndex,
  choose: TrickChooser,
): TrickRoundResult {
  if (dealt.length !== PLAYER_COUNT) throw new Error(`Expected ${PLAYER_COUNT} hands, got ${dealt.length}`);
  if (!Number.isInteger(leader) || leader < 0 || leader >= PLAYER_COUNT) {
    throw new Error(`Invalid leader ${leader}: expected a player from 0 to ${PLAYER_COUNT - 1}`);
  }
  if (dealt.some((h) => h.length !== HAND_SIZE)) throw new Error(`Each hand must have ${HAND_SIZE} cards`);
  if (new Set(dealt.flat().map(cardId)).size !== PLAYER_COUNT * HAND_SIZE) {
    throw new Error("The hands must contain distinct cards");
  }
  const hands = dealt.map((h) => [...h]);
  const scores = Array<number>(PLAYER_COUNT).fill(0);
  const tricks: CompletedTrick[] = [];
  const taken: Card[] = [];
  let current = leader;

  for (let t = 0; t < HAND_SIZE; t++) {
    const trick: PlayedCard[] = [];
    let player = current;
    for (let k = 0; k < PLAYER_COUNT; k++) {
      const hand = hands[player]!;
      const view: TrickView = {
        player,
        game,
        hand: [...hand],
        trick: [...trick],
        legal: legalCards(hand, trick),
        completed: [...tricks],
        roundScores: [...scores],
      };
      const picked = choose(view);
      assertLegalCard(hand, trick, picked);
      hands[player] = removeCard(hand, picked);
      trick.push({ player, card: picked });
      player = nextPlayer(player);
    }
    const winner = trickWinner(trick);
    const cards = trick.map((p) => p.card);
    const points = trickPoints(game, cards);
    scores[winner] = scores[winner]! + points;
    tricks.push({ leader: current, cards: trick, winner, points });
    taken.push(...cards);
    current = winner;
    if (allPointsTaken(game, taken)) break;
  }
  return { scores, tricks };
}
