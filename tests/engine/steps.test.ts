// Step-by-step engine: the web page applies one move at a time. It must play
// exactly like the all-in-one loops (playTrickRound, playReussite, playGame).
import { describe, expect, it } from "vitest";
import * as smart from "../../src/bots/smart";
import { createSmartBot } from "../../src/bots/smart";
import { card, createRng, sameCard } from "../../src/engine/cards";
import { deal } from "../../src/engine/deal";
import {
  botStep,
  chooseGameStep,
  chooseRankStep,
  currentPlayer,
  drawValue,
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
    const hands = deal(createRng(3));
    const state = startTrickRound("plis", hands, 0);
    expect(() => playTrickCard(state, hands[1]![0]!)).toThrow(/not in hand/i);
    const led = playTrickCard(state, hands[0]![0]!);
    const suit = hands[0]![0]!.suit;
    const offSuit = hands[1]!.find((c) => c.suit !== suit);
    if (hands[1]!.some((c) => c.suit === suit) && offSuit) {
      expect(() => playTrickCard(led, offSuit)).toThrow(/follow/i);
    }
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
    const hands = deal(createRng(8));
    const state = startReussite(hands, "10", 0);
    const view = reussiteView(state);
    const blocked = view.hand.find((c) => !view.playable.some((p) => sameCard(p, c)));
    if (blocked) expect(() => playReussiteCard(state, blocked)).toThrow(/not playable/i);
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
  it("swaps the drawn cards and recomputes who plays first and who chose", () => {
    for (let seed = 0; seed < 20; seed++) {
      const placement = placementDraw(createRng(seed));
      const other = (placement.seatChooser + 1 + (seed % 3)) % 4;
      const swapped = swapSeats(placement, placement.seatChooser, other);
      expect(swapped.draws[other]).toEqual(placement.draws[placement.seatChooser]);
      expect(swapped.draws[placement.seatChooser]).toEqual(placement.draws[other]);
      expect(swapped.seatChooser).toBe(other);
      const values = swapped.draws.map(drawValue);
      expect(values[swapped.firstContractor]).toBe(Math.min(...values));
    }
  });

  it("refuses an unknown seat", () => {
    const placement = placementDraw(createRng(1));
    expect(() => swapSeats(placement, 0, 4)).toThrow(/invalid seat/i);
    expect(() => swapSeats(placement, -1, 2)).toThrow(/invalid seat/i);
  });
});
