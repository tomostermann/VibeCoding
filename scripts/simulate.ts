// Plays a full game between 4 bots and prints the scores.
// Usage: npm run simulate [-- --seed 42]   or   npm run simulate -- --compare [--games 200]
import { compareBots } from "../src/bots/compare";
import { createRandomBot } from "../src/bots/random";
import { createSmartBot } from "../src/bots/smart";
import { createRng } from "../src/engine/cards";
import { type Game, playGame } from "../src/engine/game";

const NAMES = ["Nord", "Est", "Sud", "Ouest"];
const GAME_LABELS: Record<Game, string> = {
  barbu: "Barbu",
  dames: "Dames",
  coeurs: "Cœurs",
  plis: "Plis",
  salade: "Salade",
  reussite: "Réussite",
};

function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i < 0) return undefined;
  const value = process.argv[i + 1];
  if (value === undefined || value.startsWith("--")) throw new Error(`Valeur manquante après ${name}`);
  return value;
}

function parseSeed(): number {
  const raw = argValue("--seed") ?? "1";
  const seed = Number(raw);
  if (!Number.isInteger(seed)) throw new Error(`Graine invalide : ${raw}`);
  return seed;
}

const pad = (s: string | number, n: number) => String(s).padStart(n);

function compare() {
  const games = Number(argValue("--games") ?? "200");
  if (!Number.isInteger(games) || games <= 0) throw new Error(`Nombre de parties invalide : ${games}`);
  const r = compareBots(() => createSmartBot(), (seed) => createRandomBot(createRng(seed)), games);
  console.log(`${r.games} parties à graine fixe, 1 bot "smart" contre 3 bots "random" (place tournante)`);
  console.log(`Score moyen "smart"  : ${r.smartAverage.toFixed(1)}`);
  console.log(`Score moyen "random" : ${r.randomAverage.toFixed(1)}`);
  console.log(`Victoires "smart"    : ${r.smartWins} / ${r.games} (${((100 * r.smartWins) / r.games).toFixed(0)} %)`);
}

function main() {
  if (process.argv.includes("--compare")) return compare();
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
  console.log(`${result.rounds.length} manches jouées.`);
  const winners = result.winners.map((p) => NAMES[p]).join(", ");
  console.log(result.winners.length > 1 ? `Gagnants ex aequo : ${winners}` : `Gagnant : ${winners}`);
}

main();
