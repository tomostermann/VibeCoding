import { describe, expect, it } from "vitest";
import { type Card, card, createRng, PLAYER_COUNT, RANKS, type Rank, removeCard, sameCard } from "../../src/engine/cards";
import { deal } from "../../src/engine/deal";
import {
  emptyLayout,
  placeCard,
  playableCards,
  playReussite,
  type ReussiteChooser,
  type ReussiteLayout,
  type ReussiteView,
} from "../../src/engine/reussite";

const firstPlayable: ReussiteChooser = (view) => view.playable[0]!;

function layoutWith(runs: Partial<ReussiteLayout>): ReussiteLayout {
  return { ...emptyLayout(), ...runs };
}

describe("emptyLayout", () => {
  it("has no open suit", () => {
    expect(emptyLayout()).toEqual({ spades: null, hearts: null, diamonds: null, clubs: null });
  });
});

describe("playableCards", () => {
  it("opens a suit only with the announced rank", () => {
    const hand = [card("9", "spades"), card("10", "hearts"), card("J", "hearts"), card("10", "clubs")];
    expect(playableCards(hand, emptyLayout(), "10")).toEqual([card("10", "hearts"), card("10", "clubs")]);
  });

  it("extends an open suit one card up or one card down", () => {
    const layout = layoutWith({ hearts: { low: "10", high: "10" } });
    const hand = [card("9", "hearts"), card("J", "hearts"), card("Q", "hearts"), card("8", "hearts")];
    expect(playableCards(hand, layout, "10")).toEqual([card("9", "hearts"), card("J", "hearts")]);
  });

  it("returns nothing when no card fits", () => {
    const layout = layoutWith({ hearts: { low: "9", high: "J" } });
    expect(playableCards([card("7", "hearts"), card("K", "hearts"), card("J", "spades")], layout, "10")).toEqual([]);
  });

  it("only goes down in a reussite at Aces", () => {
    const layout = layoutWith({ spades: { low: "A", high: "A" } });
    const hand = [card("K", "spades"), card("A", "hearts"), card("Q", "spades")];
    expect(playableCards(hand, layout, "A")).toEqual([card("K", "spades"), card("A", "hearts")]);
  });

  it("only goes up in a reussite at 7s", () => {
    const layout = layoutWith({ spades: { low: "7", high: "7" } });
    const hand = [card("8", "spades"), card("7", "hearts"), card("9", "spades")];
    expect(playableCards(hand, layout, "7")).toEqual([card("8", "spades"), card("7", "hearts")]);
  });
});

describe("placeCard", () => {
  it("opens a suit with the announced rank", () => {
    expect(placeCard(emptyLayout(), card("10", "hearts"), "10").hearts).toEqual({ low: "10", high: "10" });
  });

  it("grows the run up and down without mutating the input", () => {
    const start = layoutWith({ hearts: { low: "10", high: "10" } });
    const up = placeCard(start, card("J", "hearts"), "10");
    const both = placeCard(up, card("9", "hearts"), "10");
    expect(up.hearts).toEqual({ low: "10", high: "J" });
    expect(both.hearts).toEqual({ low: "9", high: "J" });
    expect(start.hearts).toEqual({ low: "10", high: "10" });
  });

  it("runs a whole suit from the opening rank to the Ace and the 7", () => {
    let layout = emptyLayout();
    for (const rank of ["10", "J", "9", "Q", "8", "K", "7", "A"] as const) {
      layout = placeCard(layout, card(rank, "clubs"), "10");
    }
    expect(layout.clubs).toEqual({ low: "7", high: "A" });
  });

  it("throws on a card that is not playable", () => {
    expect(() => placeCard(emptyLayout(), card("9", "hearts"), "10")).toThrow(/not playable/i);
    const layout = layoutWith({ hearts: { low: "10", high: "10" } });
    expect(() => placeCard(layout, card("Q", "hearts"), "10")).toThrow(/not playable/i);
    expect(() => placeCard(layout, card("10", "hearts"), "10")).toThrow(/not playable/i);
  });
});

describe("playReussite", () => {
  it("lets the starter play first, passes automatically, scores -32 / -16 and stops at the 2nd finisher", () => {
    const hands = [
      [card("7", "spades"), card("8", "spades")],
      [card("9", "spades")],
      [card("10", "spades")],
      [card("J", "spades")],
    ];
    const views: ReussiteView[] = [];
    const result = playReussite(hands, "7", 0, (view) => {
      views.push(view);
      return view.playable[0]!;
    });
    expect(result.moves).toEqual([
      { player: 0, card: card("7", "spades") },
      { player: 1, pass: true },
      { player: 2, pass: true },
      { player: 3, pass: true },
      { player: 0, card: card("8", "spades") },
      { player: 1, card: card("9", "spades") },
    ]);
    expect(result.finishOrder).toEqual([0, 1]);
    expect(result.scores).toEqual([-32, -16, 0, 0]);
    // The chooser is only asked when there is something to play.
    expect(views.map((v) => v.player)).toEqual([0, 0, 1]);
    expect(views.every((v) => v.playable.length > 0)).toBe(true);
  });

  it("gives the chooser a coherent view", () => {
    const hands = [[card("7", "spades"), card("8", "spades")], [card("9", "spades")], [card("10", "spades")], [card("J", "spades")]];
    const views: ReussiteView[] = [];
    playReussite(hands, "7", 0, (view) => {
      views.push(view);
      return view.playable[0]!;
    });
    const second = views[1]!;
    expect(second.hand).toEqual([card("8", "spades")]);
    expect(second.layout.spades).toEqual({ low: "7", high: "7" });
    expect(second.openingRank).toBe("7");
    expect(second.playable).toEqual(playableCards(second.hand, second.layout, "7"));
    expect(second.handSizes).toEqual([1, 1, 1, 1]);
    expect(views[2]!.finished).toEqual([0]);
  });

  it("starts with the starter and turns to the left, skipping finished players", () => {
    const hands = [[card("J", "spades")], [card("9", "spades"), card("K", "spades")], [card("7", "spades")], [card("8", "spades"), card("10", "spades")]];
    const result = playReussite(hands, "7", 2, firstPlayable);
    expect(result.moves.map((m) => m.player)).toEqual([2, 3, 0, 1, 3]);
    expect(result.moves[2]).toEqual({ player: 0, pass: true });
    expect(result.finishOrder).toEqual([2, 3]);
    expect(result.scores).toEqual([0, 0, -32, -16]);
  });

  it("throws when the chooser returns a card that is not playable", () => {
    const hands = [[card("10", "spades"), card("7", "hearts")], [card("J", "spades")], [card("9", "spades")], [card("Q", "spades")]];
    expect(() => playReussite(hands, "10", 0, () => card("7", "hearts"))).toThrow(/not playable/i);
  });

  it("throws when the chooser returns a card that is not in the hand", () => {
    const hands = [[card("10", "spades"), card("7", "hearts")], [card("J", "spades")], [card("9", "spades")], [card("Q", "spades")]];
    expect(() => playReussite(hands, "10", 0, () => card("10", "hearts"))).toThrow(/not in hand/i);
  });

  it("gives an extra turn after an Ace that opens a suit in a reussite at Aces", () => {
    const hands = [[card("A", "spades"), card("K", "spades"), card("9", "clubs")], [card("Q", "spades"), card("8", "diamonds")], [card("J", "spades")], [card("10", "spades")]];
    const result = playReussite(hands, "A", 0, firstPlayable);
    expect(result.moves).toEqual([
      { player: 0, card: card("A", "spades") },
      { player: 0, card: card("K", "spades") },
      { player: 1, card: card("Q", "spades") },
      { player: 2, card: card("J", "spades") },
      { player: 3, card: card("10", "spades") },
    ]);
    expect(result.scores).toEqual([0, 0, -32, -16]);
  });

  it("gives an extra turn after an Ace that extends a run", () => {
    const hands = [[card("K", "spades"), card("9", "diamonds")], [card("A", "spades"), card("Q", "spades")], [card("J", "spades")], [card("10", "spades"), card("8", "hearts")]];
    const result = playReussite(hands, "K", 0, firstPlayable);
    expect(result.moves).toEqual([
      { player: 0, card: card("K", "spades") },
      { player: 1, card: card("A", "spades") },
      { player: 1, card: card("Q", "spades") },
      { player: 2, card: card("J", "spades") },
    ]);
    expect(result.finishOrder).toEqual([1, 2]);
  });

  it("passes after an Ace when nothing else is playable", () => {
    const hands = [[card("A", "spades"), card("7", "clubs")], [card("K", "spades")], [card("Q", "spades")], [card("J", "spades")]];
    const result = playReussite(hands, "A", 0, firstPlayable);
    expect(result.moves).toEqual([
      { player: 0, card: card("A", "spades") },
      { player: 0, pass: true },
      { player: 1, card: card("K", "spades") },
      { player: 2, card: card("Q", "spades") },
    ]);
  });

  it("moves on to the next player when the Ace empties the hand", () => {
    const hands = [[card("A", "spades")], [card("K", "spades"), card("9", "hearts")], [card("Q", "spades")], [card("7", "clubs")]];
    const result = playReussite(hands, "A", 0, firstPlayable);
    expect(result.moves).toEqual([
      { player: 0, card: card("A", "spades") },
      { player: 1, card: card("K", "spades") },
      { player: 2, card: card("Q", "spades") },
    ]);
    expect(result.scores).toEqual([-32, 0, -16, 0]);
  });

  it("never records a pass for a player who holds a playable card", () => {
    // Player 1 can play the 9 of spades on their first turn: they must not pass.
    const hands = [[card("8", "spades"), card("Q", "hearts")], [card("9", "spades"), card("K", "hearts")], [card("10", "spades")], [card("7", "spades")]];
    const asked: number[] = [];
    const result = playReussite(hands, "8", 0, (view) => {
      asked.push(view.player);
      return view.playable[0]!;
    });
    expect(result.moves[1]).toEqual({ player: 1, card: card("9", "spades") });
    expect(asked).toContain(1);
  });

  it("rejects invalid inputs", () => {
    const hands = [[card("7", "spades")], [card("8", "spades")], [card("9", "spades")], [card("10", "spades")]];
    expect(() => playReussite(hands.slice(0, 3), "7", 0, firstPlayable)).toThrow(/4 hands/);
    expect(() => playReussite(hands, "7", 4, firstPlayable)).toThrow(/starter/i);
    expect(() => playReussite(hands, "6" as Rank, 0, firstPlayable)).toThrow(/rank/i);
    expect(() => playReussite([[], ...hands.slice(1)], "7", 0, firstPlayable)).toThrow(/at least one card/i);
  });

  it("throws instead of looping when no remaining player can ever play", () => {
    // Hand-built: nobody holds the 10 of hearts, so the hearts can never open.
    const hands = [[card("10", "spades"), card("9", "hearts")], [card("J", "hearts")], [card("Q", "hearts")], [card("K", "hearts")]];
    expect(() => playReussite(hands, "10", 0, firstPlayable)).toThrow(/blocked/i);
  });

  it("plays random deals to the end with legal moves only", () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = createRng(seed);
      const hands = deal(rng);
      const openingRank: Rank = RANKS[seed % RANKS.length]!;
      const starter = seed % PLAYER_COUNT;
      const result = playReussite(hands, openingRank, starter, firstPlayable);

      expect(result.scores.reduce((a, b) => a + b, 0)).toBe(-48);
      expect(result.finishOrder).toHaveLength(2);
      expect(result.moves[0]!.player).toBe(starter);

      // Replay: every placed card was in hand and playable at that moment.
      const replay: Card[][] = hands.map((h) => [...h]);
      let layout = emptyLayout();
      for (const move of result.moves) {
        const hand = replay[move.player]!;
        const playable = playableCards(hand, layout, openingRank);
        if ("card" in move) {
          expect(playable.some((c) => sameCard(c, move.card))).toBe(true);
          layout = placeCard(layout, move.card, openingRank);
          replay[move.player] = removeCard(hand, move.card);
        } else {
          expect(playable).toEqual([]);
        }
      }
      for (const p of result.finishOrder) expect(replay[p]).toEqual([]);
    }
  });
});
