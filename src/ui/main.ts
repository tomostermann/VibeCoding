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
import type { CompletedTrick, TrickRoundState } from "../engine/trickRound";
import type { ReussiteState } from "../engine/reussite";
import { deal, DURATIONS, flyAway, flyFrom, wait } from "./animate";
import { cardLabel, GAME_HINTS, GAME_LABELS, playerName, RANK_NAMES } from "./labels";
import { type Actions, type Effects, render, type Ui } from "./render";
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
  return {
    humanSeat: DEFAULT_SEAT,
    screen: { kind: "placement", placement: placementDraw(rng) },
    log: [],
    error: null,
    busy: false,
    fx: {},
  };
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

function show(game: GameState, fx: Effects = {}, log?: readonly string[]): void {
  ui = { ...ui, screen: { kind: "game", game }, fx, log: (log ?? ui.log).slice(-40) };
  render(app, ui, actions);
}

const seatNode = (seat: PlayerIndex) => app.querySelector(`.seat[data-seat="${seat}"]`);
const cardNode = (scope: string, id: string) => app.querySelector<HTMLElement>(`${scope} [data-card="${id}"]`);

/** The trick round after a step, whether it goes on or just ended. */
function trickRoundOf(game: GameState): TrickRoundState | null {
  const p = game.phase;
  if (p.kind === "trick") return p.round;
  if (p.kind === "roundOver" && "tricks" in p.last) return p.last;
  return null;
}

function reussiteOf(game: GameState): ReussiteState | null {
  const p = game.phase;
  if (p.kind === "reussite") return p.round;
  if (p.kind === "roundOver" && "moves" in p.last) return p.last;
  return null;
}

/** The deck in the middle, then the 32 cards dealt one at a time. */
async function showDeal(game: GameState): Promise<void> {
  show(game, { dealing: true });
  await wait(DURATIONS.deckPause);
  const deckNode = app.querySelector(".deck");
  const seats = [0, 1, 2, 3].map(seatNode).filter((n): n is Element => n !== null);
  if (deckNode) await deal(deckNode, seats, 32);
}

async function showPasses(game: GameState, moves: ReussiteState["moves"], log: readonly string[]): Promise<void> {
  for (const m of moves) {
    if (!("pass" in m)) continue;
    show(game, { bubble: { seat: m.player, text: "Passe" } }, log);
    await wait(DURATIONS.bubble);
  }
}

async function showTrickEnd(game: GameState, last: CompletedTrick, log: readonly string[]): Promise<void> {
  await wait(DURATIONS.trickPause);
  const winner = seatNode(last.winner);
  const nodes = [...app.querySelectorAll<HTMLElement>(".center .trick .card")];
  if (winner) await flyAway(nodes, winner);
  show(game, {}, log);
}

/** Shows one step: what moved is animated, then the page shows the new state. */
async function animateStep(before: GameState, after: GameState): Promise<void> {
  const human = ui.humanSeat;
  const log = [...ui.log, ...describe(before, after, human)];
  const b = before.phase;
  const a = after.phase;

  if (b.kind === "chooseGame" && a.kind === "trick") {
    show(after, { announce: { title: GAME_LABELS[a.game], detail: `${playerName(after.contractor, human)} choisit · ${GAME_HINTS[a.game]}` } }, log);
    await wait(DURATIONS.announce);
    show(after, {}, log);
    return;
  }
  if (b.kind === "chooseRank" && a.kind === "reussite") {
    const title = `Réussite aux ${RANK_NAMES[a.round.openingRank]}`;
    show(after, { announce: { title, detail: `${playerName(after.contractor, human)} choisit · ${GAME_HINTS.reussite}` } }, log);
    await wait(DURATIONS.announce);
    show(after, {}, log);
    await showPasses(after, a.round.moves, log);
    show(after, {}, log);
    return;
  }
  if (b.kind === "trick") {
    const round = trickRoundOf(after);
    if (!round) throw new Error("A trick step must lead to a trick round");
    const completed = round.tricks.length > b.round.tricks.length ? (round.tricks.at(-1) ?? null) : null;
    const played = completed ? completed.cards.at(-1) : round.trick.at(-1);
    if (!played) throw new Error("A trick step must add a card to the table");
    show(after, completed ? { showTrick: completed.cards } : {}, log);
    const node = cardNode(".center .trick", `${played.card.rank}-${played.card.suit}`);
    const from = seatNode(played.player);
    if (node && from) await flyFrom(node, from);
    await wait(DURATIONS.afterCard);
    if (completed) await showTrickEnd(after, completed, log);
    return;
  }
  if (b.kind === "reussite") {
    const round = reussiteOf(after);
    if (!round) throw new Error("A reussite step must lead to a reussite round");
    const moves = round.moves.slice(b.round.moves.length);
    const placed = moves[0];
    show(after, {}, log);
    if (placed && !("pass" in placed)) {
      const node = cardNode(".center .reussite", `${placed.card.rank}-${placed.card.suit}`);
      const from = seatNode(placed.player);
      if (node && from) await flyFrom(node, from);
      await wait(DURATIONS.afterCard);
    }
    if (after.phase.kind === "reussite") {
      await showPasses(after, moves.slice(1), log);
      show(after, {}, log);
    }
    return;
  }
  if (b.kind === "roundOver" && a.kind === "chooseGame") {
    await showDeal(after);
    show(after, {}, log);
    return;
  }
  show(after, {}, log);
}

/** Applies the human's step, then lets the bots play one after the other until it is the human's turn. */
async function advance(step: (game: GameState) => GameState): Promise<void> {
  if (ui.screen.kind !== "game") throw new Error("No game in progress");
  const human = ui.humanSeat;
  let game = ui.screen.game;
  const next = step(game);
  await animateStep(game, next);
  game = next;
  for (let player = currentPlayer(game); player !== null && player !== human; player = currentPlayer(game)) {
    const after = botStep(game, bot);
    await animateStep(game, after);
    game = after;
  }
}

/** Runs one action of the human. Clicks during an animation are ignored. */
async function run(action: () => Promise<void> | void): Promise<void> {
  if (ui.busy) return;
  ui = { ...ui, busy: true, error: null };
  render(app, ui, actions);
  try {
    await action();
  } catch (e) {
    // Never a silent failure: the error is shown on the page and in the console.
    console.error(e);
    ui = { ...ui, error: `Erreur : ${e instanceof Error ? e.message : String(e)}` };
  }
  ui = { ...ui, busy: false, fx: {} };
  render(app, ui, actions);
}

const actions: Actions = {
  swap: (seat) =>
    void run(async () => {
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
      const game = startGame(placement, rng);
      ui = { ...ui, humanSeat, log };
      await showDeal(game);
      show(game, {}, log);
      await advance((g) => g);
    }),
  chooseGame: (game) => void run(() => advance((g) => chooseGameStep(g, game))),
  chooseRank: (rank) => void run(() => advance((g) => chooseRankStep(g, rank))),
  play: (card) => void run(() => advance((g) => playCardStep(g, card))),
  nextRound: () => void run(() => advance(nextRound)),
  newGame: () =>
    void run(() => {
      ui = { ...newUi(), busy: true };
    }),
};

render(app, ui, actions);
