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

  it("when it must take the trick, takes it with a card that costs nothing (keeps the King of hearts)", () => {
    const view = trickView("barbu", [c("K", "hearts"), c("J", "hearts")], [{ player: 0, card: c("10", "hearts") }]);
    expect(bot.playTrick(view)).toEqual(c("J", "hearts"));
  });

  it("when it can stay under the winner, gives away the costly card (decision to validate)", () => {
    const view = trickView("dames", [c("Q", "spades"), c("K", "spades")], [{ player: 0, card: c("A", "spades") }]);
    expect(bot.playTrick(view)).toEqual(c("Q", "spades"));
  });

  it("leads a low card that others can beat, not a sure winner", () => {
    // The Ace of clubs would win for sure; the 8 of diamonds can be beaten.
    const view = trickView("plis", [c("A", "clubs"), c("8", "diamonds"), c("K", "diamonds")], []);
    expect(bot.playTrick(view)).toEqual(c("8", "diamonds"));
  });

  it("uses the fallen cards: a small card that became a sure winner is not led", () => {
    // 10, J, Q, K, A of clubs have fallen: the 9 of clubs would win for sure, the Jack of diamonds can be beaten.
    const fallen = (["10", "J", "Q", "K"] as const).map((r, i) => ({ player: i, card: c(r, "clubs") }));
    const view: TrickView = {
      ...trickView("plis", [c("9", "clubs"), c("J", "diamonds")], []),
      completed: [
        { leader: 0, cards: fallen, winner: 3, points: 4 },
        { leader: 3, cards: [{ player: 3, card: c("A", "clubs") }, { player: 0, card: c("7", "spades") }, { player: 1, card: c("8", "spades") }, { player: 2, card: c("9", "spades") }], winner: 3, points: 4 },
      ],
    };
    expect(bot.playTrick(view)).toEqual(c("J", "diamonds"));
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
    expect(bot.playReussite(reussiteView(hand, [c("10", "clubs"), c("10", "spades")]))).toEqual(c("10", "spades"));
  });

  it("avoids opening a suit that only helps the others", () => {
    // Clubs are already open (10); the Jack of clubs extends it, the 10 of hearts would open hearts for nobody but the others.
    const view: ReussiteView = {
      ...reussiteView([c("10", "hearts"), c("J", "clubs")], [c("10", "hearts"), c("J", "clubs")]),
      layout: { ...emptyLayout(), clubs: { low: "10", high: "10" } },
    };
    expect(bot.playReussite(view)).toEqual(c("J", "clubs"));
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
