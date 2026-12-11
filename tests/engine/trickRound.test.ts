import { describe, expect, it } from "vitest";
import { type Card, card, createRng, type Rank, type Suit } from "../../src/engine/cards";
import { deal } from "../../src/engine/deal";
import { ROUND_TOTAL, TRICK_GAMES, trickPoints } from "../../src/engine/scoring";
import { playTrickRound, type TrickChooser } from "../../src/engine/trickRound";
import { legalCards } from "../../src/engine/trick";

const firstLegal: TrickChooser = (view) => view.legal[0]!;
const c = (rank: Rank, suit: Suit): Card => card(rank, suit);

describe("trick points", () => {
  const kingHearts = [c("K", "hearts"), c("7", "clubs"), c("8", "clubs"), c("9", "clubs")];
  const twoQueens = [c("Q", "spades"), c("Q", "hearts"), c("8", "clubs"), c("9", "clubs")];

  it("Barbu: only the King of hearts counts, 32", () => {
    expect(trickPoints("barbu", kingHearts)).toBe(32);
    expect(trickPoints("barbu", twoQueens)).toBe(0);
  });

  it("Dames: 8 per queen", () => {
    expect(trickPoints("dames", twoQueens)).toBe(16);
    expect(trickPoints("dames", kingHearts)).toBe(0);
  });

  it("Coeurs: 4 per heart", () => {
    expect(trickPoints("coeurs", kingHearts)).toBe(4);
    expect(trickPoints("coeurs", twoQueens)).toBe(4);
  });

  it("Plis: 4 per trick, whatever its cards", () => {
    expect(trickPoints("plis", twoQueens)).toBe(4);
  });

  it("Salade: everything adds up, the Queen of hearts is worth 12", () => {
    expect(trickPoints("salade", [c("Q", "hearts"), c("7", "clubs"), c("8", "clubs"), c("9", "clubs")])).toBe(12 + 4);
    expect(trickPoints("salade", kingHearts)).toBe(32 + 4 + 4);
    expect(trickPoints("salade", twoQueens)).toBe(8 + 12 + 4);
  });

  it("totals 32 for each game and 128 for the Salade over the whole deck", () => {
    expect(ROUND_TOTAL).toEqual({ barbu: 32, dames: 32, coeurs: 32, plis: 32, salade: 128 });
  });
});

describe("playing a trick round", () => {
  it.each(TRICK_GAMES)("%s: the round always distributes exactly its total (200 deals)", (game) => {
    for (let seed = 0; seed < 200; seed++) {
      const result = playTrickRound(game, deal(createRng(seed)), seed % 4, firstLegal);
      expect(result.scores.reduce((a, b) => a + b, 0)).toBe(ROUND_TOTAL[game]);
      expect(result.scores.every((s) => s >= 0)).toBe(true);
    }
  });

  it("only ever plays legal cards, and the winner leads the next trick", () => {
    const hands = deal(createRng(3));
    const seen: { hand: readonly Card[]; card: Card; legal: readonly Card[] }[] = [];
    const result = playTrickRound("plis", hands, 2, (view) => {
      const pick = view.legal[view.legal.length - 1]!;
      expect(view.legal).toEqual(legalCards(view.hand, view.trick));
      seen.push({ hand: view.hand, card: pick, legal: view.legal });
      return pick;
    });
    expect(result.tricks).toHaveLength(8);
    expect(result.tricks[0]!.leader).toBe(2);
    for (let i = 1; i < result.tricks.length; i++) {
      expect(result.tricks[i]!.leader).toBe(result.tricks[i - 1]!.winner);
    }
    expect(seen).toHaveLength(32);
  });

  it("refuses an illegal card from a chooser", () => {
    const hands = deal(createRng(5));
    expect(() =>
      playTrickRound("plis", hands, 0, (view) => {
        if (view.trick.length === 0) return view.hand[0]!;
        const off = view.hand.find((h) => h.suit !== view.trick[0]!.card.suit);
        const canFollow = view.hand.some((h) => h.suit === view.trick[0]!.card.suit);
        return canFollow && off ? off : view.legal[0]!;
      }),
    ).toThrow(/follow/);
  });

  it("asks the player to the left (index + 1) after each card", () => {
    const order: number[] = [];
    playTrickRound("plis", deal(createRng(9)), 1, (view) => {
      order.push(view.player);
      return view.legal[0]!;
    });
    expect(order.slice(0, 4)).toEqual([1, 2, 3, 0]);
  });
});

describe("early end of a round", () => {
  // Player 0 leads the King of hearts, everyone follows, player 3 takes it with the Ace of hearts.
  const hands: Card[][] = [
    [c("K", "hearts"), c("7", "spades"), c("8", "spades"), c("9", "spades"), c("10", "spades"), c("J", "spades"), c("Q", "spades"), c("K", "spades")],
    [c("7", "hearts"), c("A", "spades"), c("7", "diamonds"), c("8", "diamonds"), c("9", "diamonds"), c("10", "diamonds"), c("J", "diamonds"), c("Q", "diamonds")],
    [c("8", "hearts"), c("K", "diamonds"), c("A", "diamonds"), c("7", "clubs"), c("8", "clubs"), c("9", "clubs"), c("10", "clubs"), c("J", "clubs")],
    [c("9", "hearts"), c("Q", "clubs"), c("K", "clubs"), c("A", "clubs"), c("10", "hearts"), c("J", "hearts"), c("Q", "hearts"), c("A", "hearts")],
  ];
  const leadKingFirst: TrickChooser = (view) =>
    view.legal.find((x) => x.rank === "K" && x.suit === "hearts") ?? view.legal[view.legal.length - 1]!;

  it("Barbu stops right after the trick with the King of hearts", () => {
    const result = playTrickRound("barbu", hands, 0, leadKingFirst);
    expect(result.tricks).toHaveLength(1);
    expect(result.scores).toEqual([0, 0, 0, 32]);
  });

  it("Dames stops as soon as the 4th queen is taken", () => {
    const result = playTrickRound("dames", deal(createRng(11)), 0, firstLegal);
    const queens = result.tricks.flatMap((t) => t.cards).filter((p) => p.card.rank === "Q");
    expect(queens).toHaveLength(4);
    const last = result.tricks[result.tricks.length - 1]!;
    expect(last.cards.some((p) => p.card.rank === "Q")).toBe(true);
  });

  it("Coeurs stops as soon as the 8th heart is taken", () => {
    const result = playTrickRound("coeurs", deal(createRng(12)), 0, firstLegal);
    const hearts = result.tricks.flatMap((t) => t.cards).filter((p) => p.card.suit === "hearts");
    expect(hearts).toHaveLength(8);
    const last = result.tricks[result.tricks.length - 1]!;
    expect(last.cards.some((p) => p.card.suit === "hearts")).toBe(true);
  });

  it.each(["plis", "salade"] as const)("%s always plays the 8 tricks", (game) => {
    expect(playTrickRound(game, hands, 0, leadKingFirst).tricks).toHaveLength(8);
  });
});
