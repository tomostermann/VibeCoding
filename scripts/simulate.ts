// Plays a full game between 4 bots and prints the scores.
// Usage: npm run simulate [-- --seed 42]
import { createRandomBot } from "../src/bots/random";
import { createRng } from "../src/engine/cards";
import { type Game, playGame } from "../src/engine/game";

const NAMES = ["Nord", "Est", "Sud", "Ouest"];
const GAME_LABELS: Record<Game, string> = {
  barbu: "Barbu",
  dames: "Dames",
  coeurs: "Coeurs",
  plis: "Plis",
  salade: "Salade",
  reussite: "Reussite",
};

function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function parseSeed(): number {
  const raw = argValue("--seed") ?? "1";
  const seed = Number(raw);
  if (!Number.isInteger(seed)) throw new Error(`Graine invalide : ${raw}`);
  return seed;
}

const pad = (s: string | number, n: number) => String(s).padStart(n);

function main() {
  const seed = parseSeed();
  const bots = NAMES.map((_, i) => createRandomBot(createRng(seed * 10 + i)));
  const result = playGame(bots, createRng(seed));

  console.log(`Partie du Barbu, graine ${seed}, 4 bots "random"`);
  console.log(`Premier contrat : ${NAMES[result.placement.firstContractor]}\n`);
  console.log(`${"Contrat".padEnd(8)}${"Jeu".padEnd(14)}${NAMES.map((n) => pad(n, 7)).join("")}`);
  for (const round of result.rounds) {
    const label = GAME_LABELS[round.game] + (round.openingRank ? ` (${round.openingRank})` : "");
    console.log(
      `${NAMES[round.contractor]!.padEnd(8)}${label.padEnd(14)}${round.scores.map((s) => pad(s, 7)).join("")}`,
    );
  }
  console.log(`\n${"Total".padEnd(22)}${result.totals.map((t) => pad(t, 7)).join("")}`);
  console.log(`${result.rounds.length} manches jouees.`);
  const winners = result.winners.map((p) => NAMES[p]).join(", ");
  console.log(result.winners.length > 1 ? `Gagnants ex aequo : ${winners}` : `Gagnant : ${winners}`);
}

main();
