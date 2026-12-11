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
import { playReussite, type ReussiteView } from "./reussite";
import { TRICK_GAMES, type TrickGame } from "./scoring";
import { nextPlayer, playTrickRound, type TrickView } from "./trickRound";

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

function isTrickGame(game: Game): game is TrickGame {
  return (TRICK_GAMES as readonly string[]).includes(game);
}

export function playGame(bots: readonly Bot[], rng: Rng): GameResult {
  if (bots.length !== PLAYER_COUNT) throw new Error(`Expected ${PLAYER_COUNT} bots, got ${bots.length}`);
  const placement = placementDraw(rng);
  const totals = Array<number>(PLAYER_COUNT).fill(0);
  const rounds: RoundRecord[] = [];

  let contractor = placement.firstContractor;
  for (let c = 0; c < PLAYER_COUNT; c++) {
    const remaining: Game[] = [...GAMES];
    while (remaining.length > 0) {
      const hands = deal(rng);
      const bot = bots[contractor]!;
      const game = bot.chooseGame({
        player: contractor,
        hand: [...hands[contractor]!],
        remaining: [...remaining],
        totals: [...totals],
      });
      const index = remaining.indexOf(game);
      if (index < 0) throw new Error(`Game ${String(game)} is not available: already played or unknown`);
      remaining.splice(index, 1);

      let record: RoundRecord;
      if (isTrickGame(game)) {
        const { scores } = playTrickRound(game, hands, contractor, (view) => bots[view.player]!.playTrick(view));
        record = { contractor, game, scores };
      } else {
        const openingRank = bot.chooseOpeningRank({ player: contractor, hand: [...hands[contractor]!], totals: [...totals] });
        if (!RANKS.includes(openingRank)) throw new Error(`Unknown opening rank ${String(openingRank)}`);
        const { scores } = playReussite(hands, openingRank, contractor, (view) => bots[view.player]!.playReussite(view));
        record = { contractor, game, openingRank, scores };
      }
      record.scores.forEach((s, p) => (totals[p] = totals[p]! + s));
      rounds.push(record);
    }
    contractor = nextPlayer(contractor);
  }

  return { placement, rounds, totals, winners: winnersOf(totals) };
}

/** The lowest total wins; every player tied on it is a joint winner. */
export function winnersOf(totals: readonly number[]): PlayerIndex[] {
  const best = Math.min(...totals);
  return totals.flatMap((t, p) => (t === best ? [p] : []));
}
