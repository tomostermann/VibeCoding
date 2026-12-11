import { describe, expect, it } from "vitest";
import { cardId, createDeck, createRng, RANKS, rankStrength, removeCard, shuffle, SUITS } from "../../src/engine/cards";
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
    // An rng that always returns ~1 makes Fisher-Yates keep the deck order.
    const keepOrder = () => 0.9999999;
    const deck = createDeck();
    expect(shuffle(deck, keepOrder)).toEqual(deck);
    const hands = deal(keepOrder, deck);
    deck.forEach((c, i) => expect(hands[i % 4]![Math.floor(i / 4)]).toEqual(c));
  });

  it("refuses a deck with duplicates", () => {
    const deck = createDeck();
    deck[1] = deck[0]!;
    expect(() => deal(createRng(1), deck)).toThrow(/distinct/);
  });
});

describe("removeCard", () => {
  it("removes the card without touching the original hand", () => {
    const hand = createDeck().slice(0, 3);
    const after = removeCard(hand, hand[1]!);
    expect(after.map(cardId)).toEqual([cardId(hand[0]!), cardId(hand[2]!)]);
    expect(hand).toHaveLength(3);
  });

  it("refuses a card that is not in the hand", () => {
    const deck = createDeck();
    expect(() => removeCard(deck.slice(0, 3), deck[10]!)).toThrow(/not in hand/);
  });
});
