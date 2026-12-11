// Measures a bot against the reference: 1 tested bot vs 3 random bots, over seeded games.
import { createRng, PLAYER_COUNT } from "../engine/cards";
import { type Bot, playGame } from "../engine/game";

export interface Comparison {
  readonly games: number;
  readonly smartAverage: number;
  readonly randomAverage: number;
  readonly smartWins: number;
}

export function compareBots(makeTested: (seed: number) => Bot, makeReference: (seed: number) => Bot, games: number): Comparison {
  let smartTotal = 0;
  let randomTotal = 0;
  let smartWins = 0;
  for (let seed = 0; seed < games; seed++) {
    // The tested bot changes seat every game so that no seat is favoured.
    const seat = seed % PLAYER_COUNT;
    const bots = Array.from({ length: PLAYER_COUNT }, (_, p) =>
      p === seat ? makeTested(seed) : makeReference(seed * 10 + p),
    );
    const { totals, winners } = playGame(bots, createRng(seed));
    totals.forEach((t, p) => (p === seat ? (smartTotal += t) : (randomTotal += t)));
    if (winners.includes(seat)) smartWins++;
  }
  return {
    games,
    smartAverage: smartTotal / games,
    randomAverage: randomTotal / (games * (PLAYER_COUNT - 1)),
    smartWins,
  };
}
