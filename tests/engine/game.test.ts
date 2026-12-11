import { describe, expect, it } from "vitest";
import { createRandomBot } from "../../src/bots/random";
import { card, createRng } from "../../src/engine/cards";
import { type Bot, drawValue, GAMES, placementDraw, playGame, winnersOf } from "../../src/engine/game";

const randomBots = (seed: number): Bot[] => [0, 1, 2, 3].map((i) => createRandomBot(createRng(seed * 10 + i)));

describe("placement draw", () => {
  it("ranks cards by value, then Pique > Coeur > Carreau > Trefle on equal value", () => {
    expect(drawValue(card("A", "clubs"))).toBeGreaterThan(drawValue(card("K", "spades")));
    expect(drawValue(card("Q", "spades"))).toBeGreaterThan(drawValue(card("Q", "hearts")));
    expect(drawValue(card("Q", "hearts"))).toBeGreaterThan(drawValue(card("Q", "diamonds")));
    expect(drawValue(card("Q", "diamonds"))).toBeGreaterThan(drawValue(card("Q", "clubs")));
  });

  it("gives the first contract to the lowest card and the seat choice to the highest", () => {
    for (let seed = 0; seed < 50; seed++) {
      const { draws, firstContractor, seatChooser } = placementDraw(createRng(seed));
      expect(draws).toHaveLength(4);
      const values = draws.map(drawValue);
      expect(values[firstContractor]).toBe(Math.min(...values));
      expect(values[seatChooser]).toBe(Math.max(...values));
      expect(new Set(values).size).toBe(4);
    }
  });
});

describe("a full game", () => {
  it("plays 4 contracts of 6 rounds, each contractor playing each game once, turning left", () => {
    const result = playGame(randomBots(1), createRng(1));
    expect(result.rounds).toHaveLength(24);
    for (let c = 0; c < 4; c++) {
      const contract = result.rounds.slice(c * 6, c * 6 + 6);
      const contractor = (result.placement.firstContractor + c) % 4;
      expect(contract.every((r) => r.contractor === contractor)).toBe(true);
      expect([...contract.map((r) => r.game)].sort()).toEqual([...GAMES].sort());
    }
  });

  it("adds up to the expected totals: 4 x (4 x 32 + 128) - 4 x 48", () => {
    for (let seed = 0; seed < 20; seed++) {
      const result = playGame(randomBots(seed), createRng(seed));
      const sum = result.totals.reduce((a, b) => a + b, 0);
      expect(sum).toBe(4 * (4 * 32 + 128) - 4 * 48);
      result.rounds.forEach((r, i) => {
        expect(r.scores).toHaveLength(4);
        if (r.game === "reussite") {
          expect(r.openingRank).toBeDefined();
          expect([...r.scores].sort((a, b) => a - b)).toEqual([-32, -16, 0, 0]);
        } else {
          expect(r.openingRank, `round ${i}`).toBeUndefined();
        }
      });
    }
  });

  it("declares joint winners on a tie for the lowest total", () => {
    expect(winnersOf([10, 5, 5, 20])).toEqual([1, 2]);
    expect(winnersOf([-30, 5, 5, 20])).toEqual([0]);
    expect(winnersOf([7, 7, 7, 7])).toEqual([0, 1, 2, 3]);
  });

  it("declares the lowest total the winner in real games", () => {
    for (let seed = 0; seed < 20; seed++) {
      const { totals, winners } = playGame(randomBots(seed), createRng(seed));
      const best = Math.min(...totals);
      expect(winners).toEqual(totals.flatMap((t, i) => (t === best ? [i] : [])));
    }
  });

  it("finishes without error for 100 seeds", () => {
    for (let seed = 0; seed < 100; seed++) {
      expect(() => playGame(randomBots(seed), createRng(seed))).not.toThrow();
    }
  });

  it("is reproducible with the same seed", () => {
    expect(playGame(randomBots(5), createRng(5)).totals).toEqual(playGame(randomBots(5), createRng(5)).totals);
  });

  it("refuses a bot that picks a game it already played", () => {
    const cheater: Bot = { ...createRandomBot(createRng(0)), chooseGame: () => "barbu" };
    expect(() => playGame([cheater, cheater, cheater, cheater], createRng(0))).toThrow(/already played|not available/);
  });

  it("never shows a bot the hand of another player", () => {
    const spy: Bot = {
      ...createRandomBot(createRng(3)),
      playTrick: (view) => {
        expect(Object.keys(view).sort()).toEqual(
          ["completed", "game", "hand", "legal", "player", "roundScores", "trick"].sort(),
        );
        return view.legal[0]!;
      },
    };
    playGame([spy, ...randomBots(3).slice(1)], createRng(3));
  });
});
