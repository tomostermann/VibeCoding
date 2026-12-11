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

  it("asks the player to the left (index + 1) after each card, in every trick", () => {
    const order: number[] = [];
    const result = playTrickRound("plis", deal(createRng(9)), 1, (view) => {
      order.push(view.player);
      return view.legal[0]!;
    });
    result.tricks.forEach((t, i) => {
      const expected = [0, 1, 2, 3].map((k) => (t.leader + k) % 4);
      expect(order.slice(i * 4, i * 4 + 4)).toEqual(expected);
      expect(t.cards.map((p) => p.player)).toEqual(expected);
    });
  });

  it("shows a player only their own hand and public information", () => {
    const hands = deal(createRng(4));
    playTrickRound("salade", hands, 0, (view) => {
      expect(Object.keys(view).sort()).toEqual(
        ["completed", "game", "hand", "legal", "player", "roundScores", "trick"].sort(),
      );
      expect(view.hand.every((h) => hands[view.player]!.some((x) => x.rank === h.rank && x.suit === h.suit))).toBe(true);
      return view.legal[0]!;
    });
  });

  it.each([
    ["a leader out of range", () => playTrickRound("plis", deal(createRng(1)), 4, firstLegal), /leader/],
    ["a hand of 7 cards", () => playTrickRound("plis", deal(createRng(1)).map((h, i) => (i === 0 ? h.slice(1) : h)), 0, firstLegal), /8 cards/],
    ["duplicated cards", () => {
      const hands = deal(createRng(1));
      hands[1]![0] = hands[0]![0]!;
      return playTrickRound("plis", hands, 0, firstLegal);
    }, /distinct/],
  ])("refuses %s with a clear message", (_, run, message) => {
    expect(run).toThrow(message);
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

  it("Dames ends before the 8th trick on this deal (the early end really happens)", () => {
    expect(playTrickRound("dames", deal(createRng(11)), 0, firstLegal).tricks.length).toBeLessThan(8);
  });

  it("Coeurs stops right after the trick with the 8th heart", () => {
    // Each player has 2 hearts; player 0 leads hearts twice: all 8 hearts fall in 2 tricks.
    const heartHands: Card[][] = [
      [c("A", "hearts"), c("K", "hearts"), c("7", "spades"), c("8", "spades"), c("9", "spades"), c("10", "spades"), c("J", "spades"), c("Q", "spades")],
      [c("Q", "hearts"), c("J", "hearts"), c("K", "spades"), c("A", "spades"), c("7", "diamonds"), c("8", "diamonds"), c("9", "diamonds"), c("10", "diamonds")],
      [c("10", "hearts"), c("9", "hearts"), c("J", "diamonds"), c("Q", "diamonds"), c("K", "diamonds"), c("A", "diamonds"), c("7", "clubs"), c("8", "clubs")],
      [c("8", "hearts"), c("7", "hearts"), c("9", "clubs"), c("10", "clubs"), c("J", "clubs"), c("Q", "clubs"), c("K", "clubs"), c("A", "clubs")],
    ];
    const heartsFirst: TrickChooser = (view) => view.legal.find((x) => x.suit === "hearts") ?? view.legal[0]!;
    const result = playTrickRound("coeurs", heartHands, 0, heartsFirst);
    expect(result.tricks).toHaveLength(2);
    expect(result.scores).toEqual([32, 0, 0, 0]);
    // Same deal at Plis: no early end.
    expect(playTrickRound("plis", heartHands, 0, heartsFirst).tricks).toHaveLength(8);
  });

  it.each(["plis", "salade"] as const)("%s always plays the 8 tricks", (game) => {
    expect(playTrickRound(game, hands, 0, leadKingFirst).tricks).toHaveLength(8);
  });
});
