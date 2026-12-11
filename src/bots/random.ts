// Reference bot: plays a legal card at random. Used to measure the smart bot.
import { randomInt, RANKS, type Rng } from "../engine/cards";
import type { Bot } from "../engine/game";

function pick<T>(items: readonly T[], rng: Rng): T {
  if (items.length === 0) throw new Error("Nothing to choose from");
  return items[randomInt(rng, items.length)]!;
}

export function createRandomBot(rng: Rng): Bot {
  return {
    name: "random",
    chooseGame: (view) => pick(view.remaining, rng),
    chooseOpeningRank: () => pick(RANKS, rng),
    playTrick: (view) => pick(view.legal, rng),
    playReussite: (view) => pick(view.playable, rng),
  };
}
