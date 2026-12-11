// A full game: placement draw, then 4 contracts of 6 rounds each (CLAUDE.md, "Règles du jeu").
import {
  type Card,
  createDeck,
  PLAYER_COUNT,
  type PlayerIndex,
  type Rank,
  RANKS,
  rankStrength,
  type Rng,
  shuffle,
  type Suit,
} from "./cards";
import { deal } from "./deal";
import { playableCards, playReussiteCard, type ReussiteState, type ReussiteView, reussiteView, startReussite } from "./reussite";
import { TRICK_GAMES, type TrickGame } from "./scoring";
import { legalCards } from "./trick";
import { nextPlayer, playTrickCard, startTrickRound, type TrickRoundState, type TrickView, trickView } from "./trickRound";

export const GAMES = [...TRICK_GAMES, "reussite"] as const;
export type Game = (typeof GAMES)[number];

export interface ChooseGameView {
  readonly player: PlayerIndex;
  readonly hand: readonly Card[];
  readonly remaining: readonly Game[];
  readonly totals: readonly number[];
}

export interface ChooseRankView {
  readonly player: PlayerIndex;
  readonly hand: readonly Card[];
  readonly totals: readonly number[];
}

/** A player driven by code. It only receives views: never the other hands. */
export interface Bot {
  readonly name: string;
  chooseGame(view: ChooseGameView): Game;
  chooseOpeningRank(view: ChooseRankView): Rank;
  playTrick(view: TrickView): Card;
  playReussite(view: ReussiteView): Card;
}

export interface PlacementDraw {
  readonly draws: readonly Card[];
  readonly firstContractor: PlayerIndex;
  /** The highest card chooses their seat. Seats are symmetric for bots, so it is only recorded. */
  readonly seatChooser: PlayerIndex;
}

export interface RoundRecord {
  readonly contractor: PlayerIndex;
  readonly game: Game;
  readonly openingRank?: Rank;
  readonly scores: readonly number[];
}

export interface GameResult {
  readonly placement: PlacementDraw;
  readonly rounds: readonly RoundRecord[];
  readonly totals: readonly number[];
  readonly winners: readonly PlayerIndex[];
}

/** Only for the placement draw: Pique > Coeur > Carreau > Trefle. Never used in play. */
const DRAW_SUIT_ORDER: Readonly<Record<Suit, number>> = { clubs: 0, diamonds: 1, hearts: 2, spades: 3 };

export function drawValue(c: Card): number {
  return rankStrength(c.rank) * 4 + DRAW_SUIT_ORDER[c.suit];
}

export function placementDraw(rng: Rng): PlacementDraw {
  const draws = shuffle(createDeck(), rng).slice(0, PLAYER_COUNT);
  const values = draws.map(drawValue);
  return {
    draws,
    firstContractor: values.indexOf(Math.min(...values)),
    seatChooser: values.indexOf(Math.max(...values)),
  };
}

/**
 * The highest card may swap seats with any player: the two players (and their
 * drawn cards) exchange seats, then the draw is recomputed. Picking its own
 * seat keeps everything as it is.
 */
export function swapSeats(placement: PlacementDraw, target: PlayerIndex): PlacementDraw {
  if (!Number.isInteger(target) || target < 0 || target >= PLAYER_COUNT) {
    throw new Error(`Invalid seat ${target}: expected a seat from 0 to ${PLAYER_COUNT - 1}`);
  }
  const chooser = placement.seatChooser;
  if (target === chooser) return placement;
  const draws = [...placement.draws];
  [draws[chooser], draws[target]] = [draws[target]!, draws[chooser]!];
  const values = draws.map(drawValue);
  return {
    draws,
    firstContractor: values.indexOf(Math.min(...values)),
    seatChooser: values.indexOf(Math.max(...values)),
  };
}

function isTrickGame(game: Game): game is TrickGame {
  return (TRICK_GAMES as readonly string[]).includes(game);
}

type Hands = readonly (readonly Card[])[];

/** Where the game stands, and who must act. */
export type Phase =
  | { readonly kind: "chooseGame"; readonly hands: Hands }
  | { readonly kind: "chooseRank"; readonly hands: Hands }
  | { readonly kind: "trick"; readonly game: TrickGame; readonly round: TrickRoundState }
  | { readonly kind: "reussite"; readonly round: ReussiteState }
  | { readonly kind: "roundOver"; readonly last: TrickRoundState | ReussiteState }
  | { readonly kind: "over"; readonly winners: readonly PlayerIndex[] };

/**
 * A game in progress, played one step at a time (used by the web page).
 * Not a pure value: `rng` advances at each deal, so calling nextRound twice
 * on the same state gives two different deals.
 */
export interface GameState {
  readonly placement: PlacementDraw;
  readonly rng: Rng;
  readonly contractor: PlayerIndex;
  /** Contracts fully played so far (0 to 4). */
  readonly contractsDone: number;
  /** Games the contractor has not played yet. */
  readonly remaining: readonly Game[];
  readonly totals: readonly number[];
  readonly rounds: readonly RoundRecord[];
  readonly phase: Phase;
}

function wrongPhase(state: GameState, step: string): Error {
  return new Error(`Cannot ${step} during the ${state.phase.kind} phase`);
}

/** Starts the first contract: deals and waits for the first contractor to choose a game. */
export function startGame(placement: PlacementDraw, rng: Rng): GameState {
  return {
    placement,
    rng,
    contractor: placement.firstContractor,
    contractsDone: 0,
    remaining: [...GAMES],
    totals: Array<number>(PLAYER_COUNT).fill(0),
    rounds: [],
    phase: { kind: "chooseGame", hands: deal(rng) },
  };
}

/** The player who must act now, or null between rounds and at the end. */
export function currentPlayer(state: GameState): PlayerIndex | null {
  switch (state.phase.kind) {
    case "chooseGame":
    case "chooseRank":
      return state.contractor;
    case "trick":
    case "reussite":
      return state.phase.round.current;
    case "roundOver":
    case "over":
      return null;
  }
}

/** The cards the current player may play (empty when no card is expected). */
export function legalMoves(state: GameState): Card[] {
  const phase = state.phase;
  if (phase.kind === "trick") return legalCards(phase.round.hands[phase.round.current]!, phase.round.trick);
  if (phase.kind === "reussite") {
    const r = phase.round;
    return playableCards(r.hands[r.current]!, r.layout, r.openingRank);
  }
  return [];
}

export function chooseGameStep(state: GameState, game: Game): GameState {
  if (state.phase.kind !== "chooseGame") throw wrongPhase(state, "choose a game");
  if (!state.remaining.includes(game)) {
    throw new Error(`Game ${String(game)} is not available: already played or unknown`);
  }
  const remaining = state.remaining.filter((g) => g !== game);
  const hands = state.phase.hands;
  if (!isTrickGame(game)) return { ...state, remaining, phase: { kind: "chooseRank", hands } };
  return { ...state, remaining, phase: { kind: "trick", game, round: startTrickRound(game, hands, state.contractor) } };
}

export function chooseRankStep(state: GameState, rank: Rank): GameState {
  if (state.phase.kind !== "chooseRank") throw wrongPhase(state, "choose an opening rank");
  if (!RANKS.includes(rank)) throw new Error(`Unknown opening rank ${String(rank)}`);
  return { ...state, phase: { kind: "reussite", round: startReussite(state.phase.hands, rank, state.contractor) } };
}

function endRound(state: GameState, record: RoundRecord, last: TrickRoundState | ReussiteState): GameState {
  return {
    ...state,
    totals: state.totals.map((t, p) => t + record.scores[p]!),
    rounds: [...state.rounds, record],
    phase: { kind: "roundOver", last },
  };
}

/** The current player plays `c` (a trick card or a reussite card). */
export function playCardStep(state: GameState, c: Card): GameState {
  const phase = state.phase;
  if (phase.kind === "trick") {
    const round = playTrickCard(phase.round, c);
    if (!round.over) return { ...state, phase: { ...phase, round } };
    return endRound(state, { contractor: state.contractor, game: phase.game, scores: [...round.scores] }, round);
  }
  if (phase.kind === "reussite") {
    const round = playReussiteCard(phase.round, c);
    if (!round.over) return { ...state, phase: { kind: "reussite", round } };
    const record = { contractor: state.contractor, game: "reussite" as const, openingRank: round.openingRank, scores: [...round.scores] };
    return endRound(state, record, round);
  }
  throw wrongPhase(state, "play a card");
}

/** After a round: deals the next one, passes the contract to the left, or ends the game. */
export function nextRound(state: GameState): GameState {
  if (state.phase.kind !== "roundOver") throw wrongPhase(state, "start the next round");
  if (state.remaining.length > 0) return { ...state, phase: { kind: "chooseGame", hands: deal(state.rng) } };
  const contractsDone = state.contractsDone + 1;
  if (contractsDone === PLAYER_COUNT) return { ...state, contractsDone, phase: { kind: "over", winners: winnersOf(state.totals) } };
  return {
    ...state,
    contractsDone,
    contractor: nextPlayer(state.contractor),
    remaining: [...GAMES],
    phase: { kind: "chooseGame", hands: deal(state.rng) },
  };
}

/** Lets `bot` take the decision expected from the current player. */
export function botStep(state: GameState, bot: Bot): GameState {
  const phase = state.phase;
  switch (phase.kind) {
    case "chooseGame":
      return chooseGameStep(
        state,
        bot.chooseGame({ player: state.contractor, hand: [...phase.hands[state.contractor]!], remaining: [...state.remaining], totals: [...state.totals] }),
      );
    case "chooseRank":
      return chooseRankStep(state, bot.chooseOpeningRank({ player: state.contractor, hand: [...phase.hands[state.contractor]!], totals: [...state.totals] }));
    case "trick":
      return playCardStep(state, bot.playTrick(trickView(phase.round)));
    case "reussite":
      return playCardStep(state, bot.playReussite(reussiteView(phase.round)));
    default:
      throw wrongPhase(state, "ask a bot to play");
  }
}

export function playGame(bots: readonly Bot[], rng: Rng): GameResult {
  if (bots.length !== PLAYER_COUNT) throw new Error(`Expected ${PLAYER_COUNT} bots, got ${bots.length}`);
  let state = startGame(placementDraw(rng), rng);
  while (state.phase.kind !== "over") {
    const player = currentPlayer(state);
    state = player === null ? nextRound(state) : botStep(state, bots[player]!);
  }
  return { placement: state.placement, rounds: [...state.rounds], totals: [...state.totals], winners: [...state.phase.winners] };
}

/** The lowest total wins; every player tied on it is a joint winner. */
export function winnersOf(totals: readonly number[]): PlayerIndex[] {
  const best = Math.min(...totals);
  return totals.flatMap((t, p) => (t === best ? [p] : []));
}
