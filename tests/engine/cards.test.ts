import { describe, expect, it } from "vitest";
import { cardId, createDeck, createRng, RANKS, rankStrength, shuffle, SUITS } from "../../src/engine/cards";
import { deal } from "../../src/engine/deal";

describe("deck", () => {
  it("has 32 distinct cards, 7 to Ace in 4 suits", () => {
    const deck = createDeck();
    expect(deck).toHaveLength(32);
    expect(new Set(deck.map(cardId)).size).toBe(32);
    expect(RANKS).toEqual(["7", "8", "9", "10", "J", "Q", "K", "A"]);
    expect(SUITS).toHaveLength(4);
  });

  it("orders strength Ace > King > Queen > Jack > 10 > 9 > 8 > 7", () => {
    const order = ["A", "K", "Q", "J", "10", "9", "8", "7"] as const;
    for (let i = 0; i + 1 < order.length; i++) {
      expect(rankStrength(order[i]!)).toBeGreaterThan(rankStrength(order[i + 1]!));
    }
  });
});

describe("rng and shuffle", () => {
  it("is deterministic for a given seed", () => {
    const a = shuffle(createDeck(), createRng(42)).map(cardId);
    const b = shuffle(createDeck(), createRng(42)).map(cardId);
    const c = shuffle(createDeck(), createRng(43)).map(cardId);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it("keeps every card exactly once and does not mutate its input", () => {
    const deck = createDeck();
    const before = deck.map(cardId);
    const shuffled = shuffle(deck, createRng(1));
    expect(deck.map(cardId)).toEqual(before);
    expect([...shuffled.map(cardId)].sort()).toEqual([...before].sort());
  });
});

describe("deal", () => {
  it("gives 8 cards to each of the 4 players, all distinct", () => {
    const hands = deal(createRng(7));
    expect(hands).toHaveLength(4);
    for (const hand of hands) expect(hand).toHaveLength(8);
    expect(new Set(hands.flat().map(cardId)).size).toBe(32);
  });

  it("deals one card at a time around the table", () => {
    const deck = createDeck();
    const hands = deal(createRng(7), deck);
    // Card i of the shuffled deck goes to player i % 4.
    const shuffled = shuffle(deck, createRng(7));
    expect(hands[0]![0]).toEqual(shuffled[0]);
    expect(hands[1]![0]).toEqual(shuffled[1]);
    expect(hands[0]![1]).toEqual(shuffled[4]);
  });
});
