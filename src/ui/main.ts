// Web page entry point: one human against 3 smart bots.
import { createSmartBot } from "../bots/smart";
import { createRng, type PlayerIndex, type Rng } from "../engine/cards";
import {
  type Bot,
  botStep,
  chooseGameStep,
  chooseRankStep,
  currentPlayer,
  type GameState,
  nextRound,
  placementDraw,
  playCardStep,
  startGame,
  swapSeats,
} from "../engine/game";
import { cardLabel, GAME_LABELS, playerName, RANK_NAMES } from "./labels";
import { type Actions, render, type Ui } from "./render";
import "./style.css";

/** The human starts at Sud; the highest card of the draw may swap seats. */
const DEFAULT_SEAT: PlayerIndex = 2;
const bot: Bot = createSmartBot();

const root = document.getElementById("app");
if (!root) throw new Error("Missing #app element in index.html");
const app: HTMLElement = root;

let rng: Rng;
let ui: Ui = newUi();

function newUi(): Ui {
  rng = createRng(Date.now());
  return { humanSeat: DEFAULT_SEAT, screen: { kind: "placement", placement: placementDraw(rng) }, log: [], error: null };
}

/** Log lines describing what changed between two states. */
function describe(before: GameState, after: GameState, human: PlayerIndex): string[] {
  const name = (p: PlayerIndex) => playerName(p, human);
  const lines: string[] = [];
  const b = before.phase;
  const a = after.phase;
  if (b.kind === "chooseGame" && a.kind !== "chooseGame") {
    const game = a.kind === "trick" ? a.game : "reussite";
    lines.push(`${name(after.contractor)} choisit : ${GAME_LABELS[game]}`);
  }
  if (b.kind === "chooseRank" && a.kind === "reussite") {
    lines.push(`${name(after.contractor)} ouvre aux ${RANK_NAMES[a.round.openingRank]}`);
  }
  if (b.kind === "trick") {
    const round = a.kind === "trick" ? a.round : a.kind === "roundOver" && "tricks" in a.last ? a.last : null;
    if (round && round.tricks.length > b.round.tricks.length) {
      const t = round.tricks.at(-1)!;
      lines.push(`${name(t.winner)} prend le pli${t.points > 0 ? ` (+${t.points})` : ""}`);
    }
  }
  if (b.kind === "reussite") {
    const round = a.kind === "reussite" ? a.round : a.kind === "roundOver" && "moves" in a.last ? a.last : null;
    if (round) {
      for (const m of round.moves.slice(b.round.moves.length)) {
        lines.push("pass" in m ? `${name(m.player)} passe` : `${name(m.player)} pose ${cardLabel(m.card)}`);
      }
      for (const p of round.finishOrder.slice(b.round.finishOrder.length)) lines.push(`${name(p)} a vidé sa main`);
    }
  }
  return lines;
}

/** Applies a step to the game, records what happened, then lets the bots play until it is the human's turn. */
function advance(step: (game: GameState) => GameState): void {
  if (ui.screen.kind !== "game") throw new Error("No game in progress");
  const human = ui.humanSeat;
  const log = [...ui.log];
  let game = ui.screen.game;
  const apply = (next: GameState) => {
    log.push(...describe(game, next, human));
    game = next;
  };
  apply(step(game));
  for (let player = currentPlayer(game); player !== null && player !== human; player = currentPlayer(game)) {
    apply(botStep(game, bot));
  }
  ui = { ...ui, screen: { kind: "game", game }, log: log.slice(-40), error: null };
}

function run(action: () => void): void {
  try {
    action();
  } catch (e) {
    // Never a silent failure: the error is shown on the page and in the console.
    console.error(e);
    ui = { ...ui, error: `Erreur : ${e instanceof Error ? e.message : String(e)}` };
  }
  render(app, ui, actions);
}

const actions: Actions = {
  swap: (seat) =>
    run(() => {
      if (ui.screen.kind !== "placement") throw new Error("The seats are already chosen");
      let placement = ui.screen.placement;
      let humanSeat = ui.humanSeat;
      const log: string[] = [];
      if (seat !== null) {
        if (placement.seatChooser !== humanSeat) throw new Error("Only the highest card may swap seats");
        placement = swapSeats(placement, seat);
        log.push(`Vous prenez la place de ${playerName(seat, humanSeat)}`);
        humanSeat = seat;
      }
      ui = { humanSeat, screen: { kind: "game", game: startGame(placement, rng) }, log, error: null };
      advance((g) => g);
    }),
  chooseGame: (game) => run(() => advance((g) => chooseGameStep(g, game))),
  chooseRank: (rank) => run(() => advance((g) => chooseRankStep(g, rank))),
  play: (card) => run(() => advance((g) => playCardStep(g, card))),
  nextRound: () => run(() => advance(nextRound)),
  newGame: () =>
    run(() => {
      ui = newUi();
    }),
};

render(app, ui, actions);
