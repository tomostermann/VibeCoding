// Card movements on the table, with the browser's Web Animations API (no library).
// The page is rendered first, then the moved element is animated from where it came from.

/** Speed factor: 1 normally, 0 with "?rapide" in the URL or when the system asks for reduced motion. */
const SPEED =
  new URLSearchParams(window.location.search).has("rapide") || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1;

export const DURATIONS = {
  deckPause: 300,
  card: 380,
  afterCard: 120,
  trickPause: 750,
  trickAway: 450,
  dealStep: 32,
  dealFlight: 280,
  announce: 1400,
  bubble: 550,
} as const;

export function wait(ms: number): Promise<void> {
  if (SPEED === 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms * SPEED));
}

function centerOf(node: Element): { x: number; y: number } {
  const r = node.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

async function run(animation: Animation): Promise<void> {
  try {
    await animation.finished;
  } catch (e) {
    // Only a cancelled animation is expected here: nothing left to wait for.
    if (e instanceof DOMException && e.name === "AbortError") return;
    throw e;
  }
}

/** Moves `node` (already at its final place) from the centre of `from` to where it is. */
export async function flyFrom(node: HTMLElement, from: Element, ms: number = DURATIONS.card): Promise<void> {
  if (SPEED === 0) return;
  const start = centerOf(from);
  const end = centerOf(node);
  await run(
    node.animate(
      [
        { transform: `translate(${start.x - end.x}px, ${start.y - end.y}px) scale(0.85)` },
        { transform: "translate(0, 0) scale(1)" },
      ],
      { duration: ms * SPEED, easing: "ease-out" },
    ),
  );
}

/** Moves every node towards the centre of `to`, shrinking and fading (a trick going to its winner). */
export async function flyAway(nodes: readonly HTMLElement[], to: Element, ms: number = DURATIONS.trickAway): Promise<void> {
  if (SPEED === 0 || nodes.length === 0) return;
  const end = centerOf(to);
  await Promise.all(
    nodes.map((node) => {
      const start = centerOf(node);
      return run(
        node.animate(
          [
            { transform: "translate(0, 0) scale(1)", opacity: 1 },
            { transform: `translate(${end.x - start.x}px, ${end.y - start.y}px) scale(0.45)`, opacity: 0.2 },
          ],
          { duration: ms * SPEED, easing: "ease-in", fill: "forwards" },
        ),
      );
    }),
  );
}

/** Deals face-down cards one at a time from the deck to the seats, in turn. */
export async function deal(deckNode: Element, seats: readonly Element[], count: number): Promise<void> {
  if (SPEED === 0 || seats.length === 0) return;
  const start = centerOf(deckNode);
  const flights: Promise<void>[] = [];
  for (let i = 0; i < count; i++) {
    const end = centerOf(seats[i % seats.length]!);
    const card = document.createElement("div");
    card.className = "back flying";
    card.style.left = `${start.x - 15}px`;
    card.style.top = `${start.y - 22}px`;
    document.body.append(card);
    const animation = card.animate(
      [{ transform: "translate(0, 0)" }, { transform: `translate(${end.x - start.x}px, ${end.y - start.y}px)` }],
      { duration: DURATIONS.dealFlight * SPEED, easing: "ease-out", fill: "forwards" },
    );
    flights.push(run(animation).then(() => card.remove()));
    await wait(DURATIONS.dealStep);
  }
  await Promise.all(flights);
}
