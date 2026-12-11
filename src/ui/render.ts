// Builds the page from the UI state. No game rule here: the moves come from the engine.
import { type Card, cardId, PLAYER_COUNT, type PlayerIndex, type Rank, RANKS, rankStrength, sameCard, SUITS } from "../engine/cards";
import { currentPlayer, type Game, type GameState, legalMoves, type PlacementDraw } from "../engine/game";
import type { ReussiteLayout } from "../engine/reussite";
import type { PlayedCard } from "../engine/trick";
import { cardLabel, GAME_HINTS, GAME_LABELS, isRed, playerName, RANK_LABELS, RANK_NAMES, SEAT_NAMES, SUIT_SYMBOLS } from "./labels";

export type Screen = { readonly kind: "placement"; readonly placement: PlacementDraw } | { readonly kind: "game"; readonly game: GameState };

/** What is shown for a moment while the page animates (never a game rule). */
export interface Effects {
  /** The deck is in the middle and the hands are not dealt yet. */
  readonly dealing?: boolean;
  /** A full trick kept on the table before it goes to its winner. */
  readonly showTrick?: readonly PlayedCard[];
  /** Big announcement of the game chosen by the contract player. */
  readonly announce?: { readonly title: string; readonly detail: string };
  /** A word next to a player, such as "Passe". */
  readonly bubble?: { readonly seat: PlayerIndex; readonly text: string };
}

export interface Ui {
  readonly humanSeat: PlayerIndex;
  readonly screen: Screen;
  readonly log: readonly string[];
  readonly error: string | null;
  /** True while the bots play and the page animates: the human cannot click. */
  readonly busy: boolean;
  readonly fx: Effects;
}

export interface Actions {
  /** null keeps the current seat. */
  swap(seat: PlayerIndex | null): void;
  chooseGame(game: Game): void;
  chooseRank(rank: Rank): void;
  play(card: Card): void;
  nextRound(): void;
  newGame(): void;
}

const POSITIONS = ["bottom", "left", "top", "right"] as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(text: string, onClick: () => void, className = "btn"): HTMLButtonElement {
  const b = el("button", className, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

/** Position of a seat on screen: the human at the bottom, the next player (to the left) on the left. */
function position(seat: PlayerIndex, humanSeat: PlayerIndex): (typeof POSITIONS)[number] {
  return POSITIONS[(seat - humanSeat + PLAYER_COUNT) % PLAYER_COUNT]!;
}

function cardFace(c: Card, tag: "div" | "button" = "div"): HTMLElement {
  const node = el(tag, `card${isRed(c) ? " red" : ""}`);
  node.dataset.card = cardId(c);
  node.setAttribute("aria-label", cardLabel(c));
  node.append(el("span", "corner", cardLabel(c)), el("span", "pip", SUIT_SYMBOLS[c.suit]));
  return node;
}

const SUIT_ORDER = ["spades", "hearts", "clubs", "diamonds"] as const;
function sortHand(hand: readonly Card[]): Card[] {
  return [...hand].sort((a, b) => SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit) || rankStrength(a.rank) - rankStrength(b.rank));
}

function handsOf(game: GameState): readonly (readonly Card[])[] | null {
  const p = game.phase;
  switch (p.kind) {
    case "chooseGame":
    case "chooseRank":
      return p.hands;
    case "trick":
    case "reussite":
      return p.round.hands;
    case "roundOver":
      return p.last.hands;
    case "over":
      return null;
  }
}

function roundScores(game: GameState): readonly number[] | null {
  const p = game.phase;
  if (p.kind === "trick" || p.kind === "reussite") return p.round.scores;
  if (p.kind === "roundOver") return p.last.scores;
  return null;
}

function currentGameLabel(game: GameState): string {
  const p = game.phase;
  if (p.kind === "trick") return GAME_LABELS[p.game];
  if (p.kind === "chooseRank") return GAME_LABELS.reussite;
  if (p.kind === "reussite") return `Réussite aux ${RANK_NAMES[p.round.openingRank]}`;
  if (p.kind === "roundOver") {
    const last = game.rounds.at(-1)!;
    return last.openingRank ? `Réussite aux ${RANK_NAMES[last.openingRank]}` : GAME_LABELS[last.game];
  }
  return "";
}

function header(ui: Ui): HTMLElement {
  const bar = el("header", "bar");
  bar.append(el("h1", "", "Barbu"));
  const info = el("div", "bar-info");
  if (ui.screen.kind === "placement") {
    info.textContent = "Tirage des places";
  } else {
    const g = ui.screen.game;
    if (g.phase.kind === "over") info.textContent = "Partie terminée";
    else {
      const roundNumber = g.rounds.length + (g.phase.kind === "roundOver" ? 0 : 1);
      const parts = [`Contrat de ${playerName(g.contractor, ui.humanSeat)}`, `Manche ${roundNumber} / 24`];
      const label = currentGameLabel(g);
      if (label) parts.splice(1, 0, label);
      info.textContent = parts.join("  ·  ");
    }
  }
  bar.append(info);
  return bar;
}

function plate(seat: PlayerIndex, ui: Ui, game: GameState | null): HTMLElement {
  const p = el("div", "plate");
  if (ui.fx.bubble?.seat === seat) p.append(el("div", "bubble", ui.fx.bubble.text));
  const turn = game !== null && currentPlayer(game) === seat;
  if (turn) p.classList.add("turn");
  p.append(el("strong", "", playerName(seat, ui.humanSeat)));
  if (game) {
    const details: string[] = [`total ${game.totals[seat]}`];
    const scores = roundScores(game);
    if (scores) details.push(`manche ${scores[seat]}`);
    if (game.phase.kind !== "over" && game.contractor === seat) details.push("contrat");
    p.append(el("span", "", details.join(" · ")));
  }
  return p;
}

function seatZone(seat: PlayerIndex, ui: Ui, game: GameState | null, actions: Actions): HTMLElement {
  const zone = el("div", `seat ${position(seat, ui.humanSeat)}`);
  zone.dataset.seat = String(seat);
  zone.append(plate(seat, ui, game));
  if (ui.screen.kind === "placement") {
    zone.append(cardFace(ui.screen.placement.draws[seat]!));
    return zone;
  }
  const hands = game ? handsOf(game) : null;
  const hand = ui.fx.dealing ? [] : (hands?.[seat] ?? []);
  if (seat !== ui.humanSeat) {
    const backs = el("div", "backs");
    for (let i = 0; i < hand.length; i++) backs.append(el("div", "back"));
    zone.append(backs);
    return zone;
  }
  const legal = game && !ui.busy && currentPlayer(game) === ui.humanSeat ? legalMoves(game) : [];
  const row = el("div", "hand");
  for (const c of sortHand(hand)) {
    const b = cardFace(c, "button") as HTMLButtonElement;
    b.type = "button";
    if (legal.some((l) => sameCard(l, c))) b.addEventListener("click", () => actions.play(c));
    else b.disabled = true;
    row.append(b);
  }
  zone.append(row);
  return zone;
}

function trickArea(cards: readonly PlayedCard[], humanSeat: PlayerIndex, faded: boolean): HTMLElement {
  const area = el("div", `trick${faded ? " faded" : ""}`);
  for (const played of cards) {
    const c = cardFace(played.card);
    c.classList.add(`from-${position(played.player, humanSeat)}`);
    area.append(c);
  }
  return area;
}

function reussiteArea(layout: ReussiteLayout): HTMLElement {
  const area = el("div", "reussite");
  for (const suit of SUITS) {
    const row = el("div", "run");
    const run = layout[suit];
    if (run === null) {
      row.append(el("span", "run-empty", `${SUIT_SYMBOLS[suit]} pas ouverte`));
    } else {
      for (const r of RANKS.slice(rankStrength(run.low), rankStrength(run.high) + 1)) row.append(cardFace({ suit, rank: r }));
    }
    area.append(row);
  }
  return area;
}

function panel(title: string, ...children: HTMLElement[]): HTMLElement {
  const p = el("div", "panel");
  p.append(el("h2", "", title), ...children);
  return p;
}

function placementCenter(placement: PlacementDraw, ui: Ui, actions: Actions): HTMLElement {
  const first = el("p", "", `Plus petite carte : ${playerName(placement.firstContractor, ui.humanSeat)} fait le premier contrat.`);
  const buttons = el("div", "choices");
  if (placement.seatChooser === ui.humanSeat) {
    const text = el("p", "", "Vous avez la plus grande carte : vous pouvez échanger votre place.");
    for (let seat = 0; seat < PLAYER_COUNT; seat++) {
      if (seat !== ui.humanSeat) buttons.append(button(`Échanger avec ${SEAT_NAMES[seat]}`, () => actions.swap(seat)));
    }
    buttons.append(button("Garder ma place", () => actions.swap(null), "btn primary"));
    return panel("Tirage", first, text, buttons);
  }
  const text = el("p", "", `Plus grande carte : ${playerName(placement.seatChooser, ui.humanSeat)}, qui garde sa place.`);
  buttons.append(button("Commencer", () => actions.swap(null), "btn primary"));
  return panel("Tirage", first, text, buttons);
}

function gameCenter(game: GameState, ui: Ui, actions: Actions): HTMLElement {
  const p = game.phase;
  const human = ui.humanSeat;
  switch (p.kind) {
    case "chooseGame": {
      if (game.contractor !== human) return el("p", "note", `${playerName(game.contractor, human)} choisit son jeu`);
      const choices = el("div", "choices");
      for (const g of game.remaining) {
        const b = button(GAME_LABELS[g], () => actions.chooseGame(g), "btn game");
        b.append(el("small", "", GAME_HINTS[g]));
        choices.append(b);
      }
      return panel("Votre contrat : choisissez le jeu", choices);
    }
    case "chooseRank": {
      if (game.contractor !== human) return el("p", "note", `${playerName(game.contractor, human)} choisit son rang`);
      const choices = el("div", "choices");
      for (const r of RANKS) choices.append(button(`aux ${RANK_NAMES[r]}`, () => actions.chooseRank(r)));
      return panel("Réussite : choisissez le rang d'ouverture", choices);
    }
    case "trick": {
      const round = p.round;
      const wrap = el("div", "center-stack");
      const last = round.tricks.at(-1);
      if (round.trick.length === 0 && last) {
        // The human leads: the trick just won is still shown in the middle.
        wrap.append(trickArea(last.cards, human, true), el("p", "note", `Pli pour ${playerName(last.winner, human)} (+${last.points})`));
        return wrap;
      }
      wrap.append(trickArea(round.trick, human, false));
      if (last) {
        // A bot won and led again: keep the previous trick visible, in small.
        const previous = el("div", "previous");
        previous.append(el("span", "", `Pli précédent : ${playerName(last.winner, human)} (+${last.points})`));
        const cards = el("div", "previous-cards");
        for (const played of last.cards) cards.append(cardFace(played.card));
        previous.append(cards);
        wrap.append(previous);
      }
      return wrap;
    }
    case "reussite":
      return reussiteArea(p.round.layout);
    case "roundOver": {
      const record = game.rounds.at(-1)!;
      const list = el("ul", "scores-list");
      for (let seat = 0; seat < PLAYER_COUNT; seat++) {
        list.append(el("li", "", `${playerName(seat, human)} : ${record.scores[seat]! > 0 ? "+" : ""}${record.scores[seat]}`));
      }
      const children: HTMLElement[] = [list];
      if ("tricks" in p.last && p.last.tricks.length > 0) {
        const last = p.last.tricks.at(-1)!;
        children.unshift(trickArea(last.cards, human, false), el("p", "note", `Dernier pli pour ${playerName(last.winner, human)}`));
      }
      const next = game.rounds.length === 24 ? "Voir le résultat" : "Manche suivante";
      children.push(button(next, () => actions.nextRound(), "btn primary"));
      return panel(`Manche terminée : ${currentGameLabel(game)}`, ...children);
    }
    case "over": {
      const names = p.winners.map((w) => playerName(w, human)).join(", ");
      const title = p.winners.length > 1 ? `Gagnants ex aequo : ${names}` : `Gagnant : ${names}`;
      const list = el("ul", "scores-list");
      const order = [...Array(PLAYER_COUNT).keys()].sort((a, b) => game.totals[a]! - game.totals[b]!);
      for (const seat of order) list.append(el("li", "", `${playerName(seat, human)} : ${game.totals[seat]}`));
      return panel(title, list, button("Nouvelle partie", () => actions.newGame(), "btn primary"));
    }
  }
}

function scoreBoard(ui: Ui): HTMLElement {
  const side = el("aside", "side");
  side.append(el("h2", "", "Scores"));
  if (ui.screen.kind === "game") {
    const game = ui.screen.game;
    const table = el("table", "scores");
    const head = el("tr");
    head.append(el("th", "", "Manche"));
    for (let seat = 0; seat < PLAYER_COUNT; seat++) head.append(el("th", seat === ui.humanSeat ? "me" : "", SEAT_NAMES[seat]));
    table.append(head);
    game.rounds.forEach((r, i) => {
      const row = el("tr");
      const label = r.openingRank ? `${GAME_LABELS[r.game]} ${RANK_LABELS[r.openingRank]}` : GAME_LABELS[r.game];
      row.append(el("td", "", `${i + 1}. ${label} (${SEAT_NAMES[r.contractor]![0]})`));
      for (const s of r.scores) row.append(el("td", "", String(s)));
      table.append(row);
    });
    const total = el("tr", "total");
    total.append(el("td", "", "Total"));
    for (const t of game.totals) total.append(el("td", "", String(t)));
    table.append(total);
    const scroll = el("div", "scores-scroll");
    scroll.append(table);
    side.append(scroll);
  } else {
    side.append(el("p", "note", "Le plus petit total gagne."));
  }
  side.append(el("h2", "", "Derniers coups"));
  const log = el("ol", "log");
  for (const line of ui.log) log.append(el("li", "", line));
  const logScroll = el("div", "log-scroll");
  logScroll.append(log);
  side.append(logScroll);
  return side;
}

/** Colour theme of each game, used by the badge and the announcement. */
const GAME_THEMES: Readonly<Record<Game, string>> = {
  barbu: "theme-barbu",
  dames: "theme-dames",
  coeurs: "theme-coeurs",
  plis: "theme-plis",
  salade: "theme-salade",
  reussite: "theme-reussite",
};

function playedGame(game: GameState): Game | null {
  const p = game.phase;
  if (p.kind === "trick") return p.game;
  if (p.kind === "chooseRank" || p.kind === "reussite") return "reussite";
  if (p.kind === "roundOver") return game.rounds.at(-1)!.game;
  return null;
}

/** Always visible on the table: the game being played, its points, and who chose it. */
function gameBadge(game: GameState, ui: Ui): HTMLElement | null {
  const g = playedGame(game);
  if (g === null || ui.fx.dealing) return null;
  const badge = el("div", `badge ${GAME_THEMES[g]}`);
  badge.append(
    el("strong", "", currentGameLabel(game)),
    el("span", "", GAME_HINTS[g]),
    el("small", "", `contrat de ${playerName(game.contractor, ui.humanSeat)}`),
  );
  return badge;
}

function announceBox(fx: Effects, game: GameState | null): HTMLElement | null {
  if (!fx.announce) return null;
  const g = game ? playedGame(game) : null;
  const box = el("div", `announce ${g ? GAME_THEMES[g] : ""}`);
  box.append(el("strong", "", fx.announce.title), el("span", "", fx.announce.detail));
  return box;
}

function deck(): HTMLElement {
  const stack = el("div", "deck");
  for (let i = 0; i < 6; i++) stack.append(el("div", "back"));
  return stack;
}

export function render(root: HTMLElement, ui: Ui, actions: Actions): void {
  const game = ui.screen.kind === "game" ? ui.screen.game : null;
  const table = el("section", "table");
  for (let seat = 0; seat < PLAYER_COUNT; seat++) table.append(seatZone(seat, ui, game, actions));
  const center = el("div", "center");
  if (ui.screen.kind === "placement") center.append(placementCenter(ui.screen.placement, ui, actions));
  else if (ui.fx.dealing) center.append(deck());
  else if (ui.fx.showTrick) center.append(trickArea(ui.fx.showTrick, ui.humanSeat, false));
  else center.append(gameCenter(ui.screen.game, ui, actions));
  table.append(center);
  if (game) {
    const badge = gameBadge(game, ui);
    if (badge) table.append(badge);
  }
  const announce = announceBox(ui.fx, game);
  if (announce) table.append(announce);

  const main = el("main", "layout");
  main.append(table, scoreBoard(ui));
  const children: HTMLElement[] = [header(ui)];
  if (ui.error) children.push(el("div", "error", ui.error));
  children.push(main);
  root.replaceChildren(...children);
}
