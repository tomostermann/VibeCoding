import { type Card, cardId, createDeck, HAND_SIZE, PLAYER_COUNT, type Rng, shuffle } from "./cards";

/** Shuffles and deals one card at a time around the table: 8 cards each. */
export function deal(rng: Rng, deck: readonly Card[] = createDeck()): Card[][] {
  if (deck.length !== PLAYER_COUNT * HAND_SIZE) {
    throw new Error(`Expected a ${PLAYER_COUNT * HAND_SIZE}-card deck, got ${deck.length}`);
  }
  if (new Set(deck.map(cardId)).size !== deck.length) {
    throw new Error("The deck must contain distinct cards");
  }
  const shuffled = shuffle(deck, rng);
  const hands: Card[][] = Array.from({ length: PLAYER_COUNT }, () => []);
  shuffled.forEach((c, i) => hands[i % PLAYER_COUNT]!.push(c));
  return hands;
}
