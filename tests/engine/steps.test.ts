// Step-by-step engine: the web page applies one move at a time. It must play
// exactly like the all-in-one loops (playTrickRound, playReussite, playGame).
import { describe, expect, it } from "vitest";
import * as smart from "../../src/bots/smart";
import { createSmartBot } from "../../src/bots/smart";
import { createRandomBot } from "../../src/bots/random";
import { card, createRng, type Rank } from "../../src/engine/cards";
import { deal } from "../../src/engine/deal";
import {
  botStep,
  chooseGameStep,
  chooseRankStep,
  currentPlayer,
  drawValue,
  GAMES,
  type GameState,
  legalMoves,
  nextRound,
  placementDraw,
  playCardStep,
  playGame,
  startGame,
  swapSeats,
} from "../../src/engine/game";
import { playableCards, playReussite, playReussiteCard, reussiteView, startReussite } from "../../src/engine/reussite";
import { legalCards } from "../../src/engine/trick";
import { playTrickCard, playTrickRound, startTrickRound, trickView } from "../../src/engine/trickRound";

/** Hand-built deal: everyone has spades; player 0 has diamonds, 1 hearts, 2 clubs, 3 the Kings and Aces. */
const BUILT_HANDS = [
  [card("7", "spades"), card("8", "spades"), ...(["7", "8", "9", "10", "J", "Q"] as const).map((r) => card(r, "diamonds"))],
  [card("9", "spades"), card("10", "spades"), ...(["7", "8", "9", "10", "J", "Q"] as const).map((r) => card(r, "hearts"))],
  [card("J", "spades"), card("Q", "spades"), ...(["7", "8", "9", "10", "J", "Q"] as const).map((r) => card(r, "clubs"))],
  [card("K", "spades"), card("A", "spades"), card("K", "hearts"), card("A", "hearts"), card("K", "diamonds"), card("A", "diamonds"), card("K", "clubs"), card("A", "clubs")],
];

const smartBots = () => [createSmartBot(), createSmartBot(), createSmartBot(), createSmartBot()];

describe("trick round, step by step", () => {
  it("plays like playTrickRound", () => {
    for (let seed = 0; seed < 20; seed++) {
      for (const game of ["barbu", "dames", "coeurs", "plis", "salade"] as const) {
        const hands = deal(createRng(seed));
        const expected = playTrickRound(game, hands, seed % 4, smart.playTrick);
        let state = startTrickRound(game, hands, seed % 4);
        while (!state.over) state = playTrickCard(state, smart.playTrick(trickView(state)));
        expect(state.scores).toEqual(expected.scores);
        expect(state.tricks).toEqual(expected.tricks);
      }
    }
  });

  it("refuses a card of another player and a card that does not follow", () => {
    const state = startTrickRound("plis", BUILT_HANDS, 0);
    expect(() => playTrickCard(state, card("9", "spades"))).toThrow(/not in hand/i);
    const led = playTrickCard(state, card("7", "spades"));
    expect(led.current).toBe(1);
    expect(() => playTrickCard(led, card("7", "hearts"))).toThrow(/follow/i);
  });

  it("refuses a move once the round is over", () => {
    const hands = deal(createRng(4));
    let state = startTrickRound("plis", hands, 0);
    while (!state.over) state = playTrickCard(state, trickView(state).legal[0]!);
    expect(() => playTrickCard(state, card("7", "spades"))).toThrow(/over/i);
  });
});

describe("reussite, step by step", () => {
  it("plays like playReussite", () => {
    for (let seed = 0; seed < 40; seed++) {
      const hands = deal(createRng(seed));
      const rank = smart.chooseOpeningRank(hands[seed % 4]!);
      const expected = playReussite(hands, rank, seed % 4, smart.playReussite);
      let state = startReussite(hands, rank, seed % 4);
      while (!state.over) state = playReussiteCard(state, smart.playReussite(reussiteView(state)));
      expect(state.scores).toEqual(expected.scores);
      expect(state.finishOrder).toEqual(expected.finishOrder);
      expect(state.moves).toEqual(expected.moves);
    }
  });

  it("always waits on a player who can place a card", () => {
    const hands = deal(createRng(7));
    let state = startReussite(hands, "10", 0);
    while (!state.over) {
      const view = reussiteView(state);
      expect(view.playable.length).toBeGreaterThan(0);
      state = playReussiteCard(state, view.playable[0]!);
    }
  });

  it("refuses a card that cannot be placed", () => {
    const state = startReussite(BUILT_HANDS, "10", 0);
    expect(state.current).toBe(0);
    expect(() => playReussiteCard(state, card("7", "spades"))).toThrow(/not playable/i);
    expect(() => playReussiteCard(state, card("9", "spades"))).toThrow(/not in hand/i);
  });

  it("records a pass for every player who cannot open, starting with the contract player", () => {
    const state = startReussite(BUILT_HANDS, "K", 0);
    expect(state.moves).toEqual([
      { player: 0, pass: true },
      { player: 1, pass: true },
      { player: 2, pass: true },
    ]);
    expect(state.current).toBe(3);
  });

  it("gives one more turn after an Ace", () => {
    const state = startReussite(BUILT_HANDS, "A", 0);
    expect(state.current).toBe(3);
    const after = playReussiteCard(state, card("A", "spades"));
    expect(after.current).toBe(3);
    expect(after.moves.at(-1)).toEqual({ player: 3, card: card("A", "spades") });
  });
});

function playWithBots(state: GameState): GameState {
  const bots = smartBots();
  let s = state;
  while (s.phase.kind !== "over") {
    s = s.phase.kind === "roundOver" ? nextRound(s) : botStep(s, bots[currentPlayer(s)!]!);
  }
  return s;
}

describe("a game, step by step", () => {
  it("plays like playGame with the same seed", () => {
    for (let seed = 0; seed < 20; seed++) {
      const expected = playGame(smartBots(), createRng(seed));
      const rng = createRng(seed);
      const end = playWithBots(startGame(placementDraw(rng), rng));
      expect(end.rounds).toEqual(expected.rounds);
      expect(end.totals).toEqual(expected.totals);
      expect(end.phase).toEqual({ kind: "over", winners: expected.winners });
    }
  });

  it("gives the legal cards as moves, and none while choosing a game", () => {
    const rng = createRng(5);
    let state = startGame(placementDraw(rng), rng);
    expect(state.phase.kind).toBe("chooseGame");
    expect(legalMoves(state)).toEqual([]);

    state = chooseGameStep(state, "dames");
    if (state.phase.kind !== "trick") throw new Error("expected a trick phase");
    const round = state.phase.round;
    expect(legalMoves(state)).toEqual(legalCards(round.hands[round.current]!, round.trick));

    state = chooseGameStep(startGame(placementDraw(createRng(6)), createRng(6)), "reussite");
    expect(state.phase.kind).toBe("chooseRank");
    state = chooseRankStep(state, "10");
    if (state.phase.kind !== "reussite") throw new Error("expected a reussite phase");
    const r = state.phase.round;
    expect(legalMoves(state)).toEqual(playableCards(r.hands[r.current]!, r.layout, "10"));
  });

  it("refuses a game already played and a step outside its phase", () => {
    const rng = createRng(9);
    let state = startGame(placementDraw(rng), rng);
    expect(() => playCardStep(state, card("7", "spades"))).toThrow(/phase/i);
    expect(() => chooseRankStep(state, "7")).toThrow(/phase/i);
    expect(() => nextRound(state)).toThrow(/phase/i);

    state = chooseGameStep(state, "plis");
    expect(() => chooseGameStep(state, "dames")).toThrow(/phase/i);
    const bot = createSmartBot();
    while (state.phase.kind !== "roundOver") state = botStep(state, bot);
    state = nextRound(state);
    expect(() => chooseGameStep(state, "plis")).toThrow(/not available/i);
  });

  it("stops after 24 rounds", () => {
    const rng = createRng(11);
    const end = playWithBots(startGame(placementDraw(rng), rng));
    expect(end.rounds).toHaveLength(24);
    expect(currentPlayer(end)).toBeNull();
    expect(() => nextRound(end)).toThrow(/phase/i);
  });
});

describe("seat swap after the placement draw", () => {
  it("lets the highest card swap with another seat, then recomputes who plays first", () => {
    for (let seed = 0; seed < 20; seed++) {
      const placement = placementDraw(createRng(seed));
      const target = (placement.seatChooser + 1 + (seed % 3)) % 4;
      const swapped = swapSeats(placement, target);
      expect(swapped.draws[target]).toEqual(placement.draws[placement.seatChooser]);
      expect(swapped.draws[placement.seatChooser]).toEqual(placement.draws[target]);
      expect(swapped.seatChooser).toBe(target);
      const values = swapped.draws.map(drawValue);
      expect(values[swapped.firstContractor]).toBe(Math.min(...values));
    }
  });

  it("keeps the seats when the highest card picks its own seat", () => {
    const placement = placementDraw(createRng(1));
    expect(swapSeats(placement, placement.seatChooser)).toEqual(placement);
  });

  it("refuses an unknown seat", () => {
    const placement = placementDraw(createRng(1));
    expect(() => swapSeats(placement, 4)).toThrow(/invalid seat/i);
    expect(() => swapSeats(placement, -1)).toThrow(/invalid seat/i);
  });
});

describe("game steps: contracts and wrong phases", () => {
  it("passes the contract to the left after the 6 games", () => {
    const rng = createRng(12);
    let state = startGame(placementDraw(rng), rng);
    const first = state.contractor;
    const bot = createSmartBot();
    while (state.rounds.length < 6) state = state.phase.kind === "roundOver" ? nextRound(state) : botStep(state, bot);
    expect(state.phase.kind).toBe("roundOver");
    expect(() => botStep(state, bot)).toThrow(/phase/i);
    expect(() => playCardStep(state, card("7", "spades"))).toThrow(/phase/i);
    state = nextRound(state);
    expect(state.contractor).toBe((first + 1) % 4);
    expect(state.contractsDone).toBe(1);
    expect(state.remaining).toEqual(GAMES);
  });

  it("refuses an unknown opening rank and a bot move after the end", () => {
    const rng = createRng(13);
    const state = chooseGameStep(startGame(placementDraw(rng), rng), "reussite");
    expect(() => chooseRankStep(state, "6" as Rank)).toThrow(/rank/i);
    const end = playWithBots(startGame(placementDraw(createRng(14)), createRng(14)));
    expect(() => botStep(end, createSmartBot())).toThrow(/phase/i);
  });
});

describe("fixed games (results of the all-in-one engine before the step-by-step rewrite)", () => {
  const expected = {
    1: {
      first: 1,
      totals: [124, 244, 92, 372],
      games: "plis coeurs dames reussite9 salade barbu reussite7 plis coeurs salade dames barbu barbu salade coeurs dames reussite7 plis salade reussite8 coeurs plis barbu dames",
    },
    2: {
      first: 0,
      totals: [124, 248, 84, 376],
      games: "reussite9 coeurs salade plis dames barbu reussiteA plis coeurs barbu salade dames reussite9 plis coeurs barbu dames salade plis coeurs reussiteJ salade dames barbu",
    },
  } as const;
  for (const seed of [1, 2] as const) {
    it(`gives the same game as before with seed ${seed}`, () => {
      const bots = [createSmartBot(), createRandomBot(createRng(seed * 10 + 1)), createSmartBot(), createRandomBot(createRng(seed * 10 + 3))];
      const result = playGame(bots, createRng(seed));
      expect(result.placement.firstContractor).toBe(expected[seed].first);
      expect(result.totals).toEqual(expected[seed].totals);
      expect(result.rounds.map((r) => r.game + (r.openingRank ?? "")).join(" ")).toBe(expected[seed].games);
    });
  }
});
