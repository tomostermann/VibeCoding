import { describe, expect, it } from "vitest";
import { compareBots } from "../../src/bots/compare";
import { createRandomBot } from "../../src/bots/random";
import { createSmartBot } from "../../src/bots/smart";
import { type Card, card, createRng, type Rank, type Suit } from "../../src/engine/cards";
import { playGame } from "../../src/engine/game";
import { emptyLayout, type ReussiteView } from "../../src/engine/reussite";
import type { TrickGame } from "../../src/engine/scoring";
import { legalCards, type PlayedCard } from "../../src/engine/trick";
import type { TrickView } from "../../src/engine/trickRound";

const c = (rank: Rank, suit: Suit): Card => card(rank, suit);
const bot = createSmartBot();

function trickView(game: TrickGame, hand: Card[], trick: PlayedCard[], player = 1): TrickView {
  return { player, game, hand, trick, legal: legalCards(hand, trick), completed: [], roundScores: [0, 0, 0, 0] };
}

describe("smart bot, trick games", () => {
  it("Dames: without the led suit, gets rid of its queen", () => {
    const view = trickView("dames", [c("Q", "spades"), c("A", "clubs"), c("7", "diamonds")], [{ player: 0, card: c("9", "hearts") }]);
    expect(bot.playTrick(view)).toEqual(c("Q", "spades"));
  });

  it("Barbu: without the led suit, gets rid of the King of hearts", () => {
    const view = trickView("barbu", [c("A", "spades"), c("K", "hearts"), c("7", "clubs")], [{ player: 0, card: c("9", "diamonds") }]);
    expect(bot.playTrick(view)).toEqual(c("K", "hearts"));
  });

  it("Salade: without the led suit, the King of hearts goes before a queen", () => {
    const view = trickView("salade", [c("Q", "spades"), c("K", "hearts"), c("A", "clubs")], [{ player: 0, card: c("9", "diamonds") }]);
    expect(bot.playTrick(view)).toEqual(c("K", "hearts"));
  });

  it("Plis: without the led suit and nothing costly, throws its strongest card", () => {
    const view = trickView("plis", [c("8", "spades"), c("A", "clubs"), c("10", "hearts")], [{ player: 0, card: c("9", "diamonds") }]);
    expect(bot.playTrick(view)).toEqual(c("A", "clubs"));
  });

  it("does not take a trick it can avoid: plays its highest card below the winner", () => {
    const view = trickView("plis", [c("7", "spades"), c("9", "spades"), c("J", "spades")], [{ player: 0, card: c("10", "spades") }]);
    expect(bot.playTrick(view)).toEqual(c("9", "spades"));
  });

  it("when it must take the trick, takes it with a card that costs nothing", () => {
    const view = trickView("dames", [c("Q", "spades"), c("K", "spades")], [{ player: 0, card: c("10", "spades") }]);
    expect(bot.playTrick(view)).toEqual(c("K", "spades"));
  });

  it("leads a low card that others can beat, not a sure winner", () => {
    // The Ace of clubs would win for sure; the 8 of diamonds can be beaten.
    const view = trickView("plis", [c("A", "clubs"), c("8", "diamonds"), c("K", "diamonds")], []);
    expect(bot.playTrick(view)).toEqual(c("8", "diamonds"));
  });

  it("does not lead the King of hearts at the Barbu when it has another card", () => {
    const view = trickView("barbu", [c("K", "hearts"), c("A", "spades")], []);
    expect(bot.playTrick(view)).toEqual(c("A", "spades"));
  });

  it("always answers with a legal card", () => {
    for (let seed = 0; seed < 30; seed++) {
      expect(() => playGame([createSmartBot(), createSmartBot(), createSmartBot(), createSmartBot()], createRng(seed))).not.toThrow();
    }
  });
});

describe("smart bot, Reussite and choices", () => {
  const reussiteView = (hand: Card[], playable: Card[]): ReussiteView => ({
    player: 0, hand, layout: emptyLayout(), openingRank: "10", playable, handSizes: [hand.length, 8, 8, 8], finished: [],
  });

  it("plays an Ace when it can, for the extra turn", () => {
    const hand = [c("10", "spades"), c("A", "hearts"), c("9", "clubs")];
    expect(bot.playReussite(reussiteView(hand, [c("10", "spades"), c("A", "hearts")]))).toEqual(c("A", "hearts"));
  });

  it("prefers the card that unblocks its own cards", () => {
    // The 10 of spades opens a suit where it holds 3 more cards; the 10 of clubs helps only the others.
    const hand = [c("10", "spades"), c("J", "spades"), c("Q", "spades"), c("9", "spades"), c("10", "clubs")];
    expect(bot.playReussite(reussiteView(hand, [c("10", "spades"), c("10", "clubs")]))).toEqual(c("10", "spades"));
  });

  it("announces the rank it holds the most", () => {
    const hand = [c("8", "spades"), c("8", "hearts"), c("8", "clubs"), c("A", "spades"), c("K", "hearts"), c("9", "clubs"), c("7", "diamonds"), c("J", "clubs")];
    expect(bot.chooseOpeningRank({ player: 0, hand, totals: [0, 0, 0, 0] })).toBe("8");
  });

  it("only chooses among the remaining games", () => {
    const hand = [c("K", "hearts"), c("A", "hearts"), c("Q", "spades"), c("Q", "clubs"), c("A", "spades"), c("A", "clubs"), c("K", "clubs"), c("A", "diamonds")];
    expect(bot.chooseGame({ player: 0, hand, remaining: ["plis", "barbu"], totals: [0, 0, 0, 0] })).toMatch(/plis|barbu/);
  });

  const low = [c("7", "spades"), c("8", "spades"), c("7", "hearts"), c("8", "hearts"), c("7", "clubs"), c("8", "clubs"), c("7", "diamonds"), c("8", "diamonds")];

  it("with a hand of small cards, takes the Salade (where a safe hand saves the most)", () => {
    expect(bot.chooseGame({ player: 0, hand: low, remaining: ["salade", "plis", "barbu"], totals: [0, 0, 0, 0] })).toBe("salade");
  });

  it("with four cards of the same rank, takes the Reussite", () => {
    expect(bot.chooseGame({ player: 0, hand: low, remaining: ["reussite", "plis"], totals: [0, 0, 0, 0] })).toBe("reussite");
  });

  it("avoids the Barbu with a bare King of hearts", () => {
    const bare = [c("K", "hearts"), c("7", "spades"), c("8", "spades"), c("9", "spades"), c("7", "clubs"), c("8", "clubs"), c("7", "diamonds"), c("8", "diamonds")];
    expect(bot.chooseGame({ player: 0, hand: bare, remaining: ["barbu", "dames"], totals: [0, 0, 0, 0] })).toBe("dames");
  });
});

describe("smart bot strength", () => {
  it("scores lower on average than random bots over 200 seeded games (1 smart vs 3 random)", () => {
    const { smartAverage, randomAverage } = compareBots(
      () => createSmartBot(),
      (seed) => createRandomBot(createRng(seed)),
      200,
    );
    expect(smartAverage).toBeLessThan(randomAverage);
  });
});
