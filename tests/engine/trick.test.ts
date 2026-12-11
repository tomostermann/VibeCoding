import { describe, expect, it } from "vitest";
import { card } from "../../src/engine/cards";
import { assertLegalCard, legalCards, trickWinner } from "../../src/engine/trick";

const hand = [card("7", "hearts"), card("K", "hearts"), card("A", "spades"), card("9", "clubs")];

describe("legal cards", () => {
  it("allows any card when leading (free lead, hearts included)", () => {
    expect(legalCards(hand, [])).toEqual(hand);
  });

  it("forces following the led suit when the player has it", () => {
    const trick = [{ player: 0, card: card("10", "hearts") }];
    expect(legalCards(hand, trick)).toEqual([card("7", "hearts"), card("K", "hearts")]);
  });

  it("allows any card when the player cannot follow", () => {
    const trick = [{ player: 0, card: card("10", "diamonds") }];
    expect(legalCards(hand, trick)).toEqual(hand);
  });

  it("refuses a card of another suit when the player can follow", () => {
    const trick = [{ player: 0, card: card("10", "hearts") }];
    expect(() => assertLegalCard(hand, trick, card("A", "spades"))).toThrow(/follow/i);
  });

  it("refuses a card that is not in the hand", () => {
    expect(() => assertLegalCard(hand, [], card("Q", "spades"))).toThrow(/not in hand/i);
  });
});

describe("trick winner", () => {
  it("is the highest card of the led suit, Ace wins", () => {
    const trick = [
      { player: 2, card: card("K", "spades") },
      { player: 3, card: card("A", "spades") },
      { player: 0, card: card("7", "spades") },
      { player: 1, card: card("Q", "spades") },
    ];
    expect(trickWinner(trick)).toBe(3);
  });

  it("ignores higher cards of other suits (no trump)", () => {
    const trick = [
      { player: 1, card: card("8", "clubs") },
      { player: 2, card: card("A", "hearts") },
      { player: 3, card: card("A", "spades") },
      { player: 0, card: card("7", "clubs") },
    ];
    expect(trickWinner(trick)).toBe(1);
  });

  it("keeps the highest card even when it is neither first nor last", () => {
    const trick = [
      { player: 0, card: card("9", "diamonds") },
      { player: 1, card: card("J", "diamonds") },
      { player: 2, card: card("8", "diamonds") },
      { player: 3, card: card("10", "diamonds") },
    ];
    expect(trickWinner(trick)).toBe(1);
  });

  it("refuses an empty trick", () => {
    expect(() => trickWinner([])).toThrow(/empty trick/i);
  });
});

describe("assertLegalCard accepts", () => {
  it("any card of the hand when leading", () => {
    expect(() => assertLegalCard(hand, [], card("A", "spades"))).not.toThrow();
  });

  it("a card of another suit when the player cannot follow", () => {
    const trick = [{ player: 0, card: card("10", "diamonds") }];
    expect(() => assertLegalCard(hand, trick, card("K", "hearts"))).not.toThrow();
  });
});
