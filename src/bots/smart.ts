// Smart bot: written, readable rules (CLAUDE.md, "Bots"). It only sees its view: never another hand.
import { type Card, cardId, createDeck, type Rank, RANKS, rankStrength, type Suit } from "../engine/cards";
import type { Bot, ChooseGameView, Game } from "../engine/game";
import type { ReussiteView } from "../engine/reussite";
import { isHeart, isKingOfHearts, isQueen, ROUND_TOTAL, type TrickGame } from "../engine/scoring";
import type { TrickView } from "../engine/trickRound";

/** Points a single card brings to whoever takes it, in a given game. */
export function cardCost(game: TrickGame, c: Card): number {
  const king = isKingOfHearts(c) ? 32 : 0;
  const queen = isQueen(c) ? 8 : 0;
  const heart = isHeart(c) ? 4 : 0;
  switch (game) {
    case "barbu":
      return king;
    case "dames":
      return queen;
    case "coeurs":
      return heart;
    case "plis":
      return 0;
    case "salade":
      return king + queen + heart;
  }
}

const byRank = (a: Card, b: Card) => rankStrength(a.rank) - rankStrength(b.rank);
const highest = (cards: readonly Card[]) => [...cards].sort(byRank).at(-1)!;

/** Cards of the same suit, stronger than `c`, that the bot has not seen yet (still in other hands). */
function unseenHigher(c: Card, view: TrickView): number {
  const seen = new Set([
    ...view.hand.map(cardId),
    ...view.completed.flatMap((t) => t.cards.map((p) => cardId(p.card))),
    ...view.trick.map((p) => cardId(p.card)),
  ]);
  return createDeck().filter(
    (d) => d.suit === c.suit && rankStrength(d.rank) > rankStrength(c.rank) && !seen.has(cardId(d)),
  ).length;
}

function lead(view: TrickView): Card {
  // Prefer: a card that costs nothing, that someone can still beat, then the lowest one.
  const scored = view.legal.map((c) => {
    const cost = cardCost(view.game, c);
    const sureWinner = unseenHigher(c, view) === 0;
    return { c, key: [cost > 0 ? 1 : 0, sureWinner ? 1 : 0, cost, rankStrength(c.rank)] };
  });
  scored.sort((a, b) => {
    for (let i = 0; i < a.key.length; i++) if (a.key[i] !== b.key[i]) return a.key[i]! - b.key[i]!;
    return 0;
  });
  return scored[0]!.c;
}

function follow(view: TrickView): Card {
  const led = view.trick[0]!.card.suit;
  const best = highest(view.trick.filter((p) => p.card.suit === led).map((p) => p.card));
  const below = view.legal.filter((c) => rankStrength(c.rank) < rankStrength(best.rank));
  if (below.length > 0) {
    // Duck: give away the most costly card that still loses, then the highest one.
    return [...below].sort((a, b) => cardCost(view.game, a) - cardCost(view.game, b) || byRank(a, b)).at(-1)!;
  }
  // Must go above: take it with the strongest card that costs nothing, if any.
  const free = view.legal.filter((c) => cardCost(view.game, c) === 0);
  return highest(free.length > 0 ? free : view.legal);
}

function discard(view: TrickView): Card {
  // Cannot follow: get rid of the most costly card, else the strongest (most dangerous) one.
  return [...view.legal].sort((a, b) => cardCost(view.game, a) - cardCost(view.game, b) || byRank(a, b)).at(-1)!;
}

export function playTrick(view: TrickView): Card {
  if (view.trick.length === 0) return lead(view);
  const led = view.trick[0]!.card.suit;
  return view.hand.some((c) => c.suit === led) ? follow(view) : discard(view);
}

/** How many of its own cards a Reussite card brings closer to being played. */
function unblocks(c: Card, view: ReussiteView): number {
  const run = view.layout[c.suit];
  const same = view.hand.filter((h) => h.suit === c.suit && h.rank !== c.rank);
  if (run === null) return same.length;
  const up = rankStrength(c.rank) > rankStrength(run.high);
  return same.filter((h) => (up ? rankStrength(h.rank) > rankStrength(c.rank) : rankStrength(h.rank) < rankStrength(c.rank))).length;
}

/** Higher is better: unblock its own cards; opening a suit that helps only the others is a last resort. */
function reussiteScore(c: Card, view: ReussiteView): number {
  const freed = unblocks(c, view);
  const opensUselessSuit = view.layout[c.suit] === null && freed === 0;
  return freed * 2 - (opensUselessSuit ? 1 : 0);
}

export function playReussite(view: ReussiteView): Card {
  const ace = view.playable.find((c) => c.rank === "A");
  if (ace) return ace;
  return [...view.playable].sort((a, b) => reussiteScore(b, view) - reussiteScore(a, view))[0]!;
}

function countByRank(hand: readonly Card[]): Map<Rank, number> {
  const counts = new Map<Rank, number>();
  for (const c of hand) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
  return counts;
}

/** The rank it holds the most; on a tie, the lowest rank (first in RANKS). */
export function chooseOpeningRank(hand: readonly Card[]): Rank {
  const counts = countByRank(hand);
  return RANKS.reduce((best, r) => ((counts.get(r) ?? 0) > (counts.get(best) ?? 0) ? r : best), RANKS[0]);
}

/** Rough expected points of the hand for each game. Lower is better. */
export function estimateGame(game: Game, hand: readonly Card[]): number {
  const suitCards = (s: Suit) => hand.filter((c) => c.suit === s);
  const lowerInSuit = (c: Card) => suitCards(c.suit).filter((h) => rankStrength(h.rank) < rankStrength(c.rank)).length;
  const hearts = suitCards("hearts");
  const highCards = hand.filter((c) => c.rank === "A" || c.rank === "K").length;
  const barbu = () => {
    const king = hand.find(isKingOfHearts);
    if (king) return lowerInSuit(king) >= 2 ? 12 : 26;
    return hearts.some((c) => c.rank === "A") && hearts.length <= 2 ? 10 : 6;
  };
  const dames = () => {
    const queens = hand.filter(isQueen);
    return queens.reduce((sum, q) => sum + (lowerInSuit(q) >= 2 ? 3 : 9), 0) + (4 - queens.length) * 2;
  };
  const coeurs = () => 4 + hearts.filter((c) => rankStrength(c.rank) >= rankStrength("J")).length * 3;
  const plis = () => 2 + highCards * 3;
  switch (game) {
    case "barbu":
      return barbu();
    case "dames":
      return dames();
    case "coeurs":
      return coeurs();
    case "plis":
      return plis();
    case "salade":
      return barbu() + dames() + coeurs() + plis();
    case "reussite": {
      const best = Math.max(...countByRank(hand).values());
      return -best * 8 - hand.filter((c) => c.rank === "A").length * 2;
    }
  }
}

/** What an average hand gets in each game: the gain is measured against it. */
const BASELINE: Readonly<Record<Game, number>> = {
  barbu: ROUND_TOTAL.barbu / 4,
  dames: ROUND_TOTAL.dames / 4,
  coeurs: ROUND_TOTAL.coeurs / 4,
  plis: ROUND_TOTAL.plis / 4,
  salade: ROUND_TOTAL.salade / 4,
  reussite: (-32 - 16) / 4,
};

export function chooseGame(view: ChooseGameView): Game {
  // Pick the game where this hand does best compared to an average hand.
  const gain = (g: Game) => BASELINE[g] - estimateGame(g, view.hand);
  return [...view.remaining].sort((a, b) => gain(b) - gain(a))[0]!;
}

export function createSmartBot(): Bot {
  return {
    name: "smart",
    chooseGame,
    chooseOpeningRank: (view) => chooseOpeningRank(view.hand),
    playTrick,
    playReussite,
  };
}
