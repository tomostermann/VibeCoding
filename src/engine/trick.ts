import { type Card, cardId, type PlayerIndex, rankStrength, sameCard } from "./cards";

export interface PlayedCard {
  readonly player: PlayerIndex;
  readonly card: Card;
}

/** Cards the player may play: any card when leading or when unable to follow, else the led suit. */
export function legalCards(hand: readonly Card[], trick: readonly PlayedCard[]): Card[] {
  const led = trick[0]?.card.suit;
  if (led === undefined) return [...hand];
  const following = hand.filter((c) => c.suit === led);
  return following.length > 0 ? following : [...hand];
}

export function assertLegalCard(hand: readonly Card[], trick: readonly PlayedCard[], c: Card): void {
  if (!hand.some((h) => sameCard(h, c))) {
    throw new Error(`Card ${cardId(c)} is not in hand`);
  }
  if (!legalCards(hand, trick).some((h) => sameCard(h, c))) {
    throw new Error(`Card ${cardId(c)} is illegal: the player must follow ${trick[0]!.card.suit}`);
  }
}

/** The highest card of the led suit wins. There is no trump. */
export function trickWinner(trick: readonly PlayedCard[]): PlayerIndex {
  const first = trick[0];
  if (first === undefined) throw new Error("Cannot find the winner of an empty trick");
  let best = first;
  for (const played of trick) {
    if (played.card.suit === first.card.suit && rankStrength(played.card.rank) > rankStrength(best.card.rank)) {
      best = played;
    }
  }
  return best.player;
}
