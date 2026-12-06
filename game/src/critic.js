// The critic: one voice that reads the nav computer's plan and says, in plain
// words, what to fly next and why — and what would make the plan wrong.
//
// The planner ranks the frontier by value of information; the critic turns the top
// of that ranking into a decision the pilot can act on without doing the arithmetic:
// the pick, the reason in one line, and the warning when the numbers are close to
// the edge (fuel that may not cover the worst case of the leg, a clock too short
// for the rich world far away). The critic never flies the ship itself — that is
// the autopilot's job — it only judges the plan, so a pilot who disagrees can
// ignore it and fly anywhere else. Its verdict is shown in the NAV panel and
// written to the survey log whenever the pick changes.

/**
 * Judge the plan and name the next world. Returns the pick (an index into
 * state.planets, or -1 when nothing is left), one line of reasoning, and a
 * warning when the pick is affordable only on a good day.
 */
export function criticReview(state, plan) {
  if (!plan || plan.length === 0) {
    return { pick: -1, verdict: 'Frontier clear — every world in the sector is charted.', warning: '' };
  }
  const best = plan[0];
  let verdict;
  if (best.special === 'pulse') {
    verdict = `${best.name} first — pulse charts the sector.`;
  } else if (best.beacon) {
    verdict = `${best.name} now — the beacon window is closing.`;
  } else if (best.special === 'cache') {
    verdict = `${best.name} first — its cache pays the next leg.`;
  } else if (best.special === 'beacon') {
    verdict = `${best.name} first — charting it lights a run.`;
  } else {
    verdict = `${best.name} first — ${best.data} data for ≈${best.cost.expected} fuel.`;
  }
  // The panel shows a warning only when the pick may strand the ship; the
  // belt and clock notes already read in the row and the HUD, so they stay
  // out of the panel and off the pilot's eyes.
  let warning = '';
  if (state.fuel < best.cost.high) {
    warning = `Fuel ${Math.round(state.fuel)} may not cover the worst case (${best.cost.high}) — scoop at Aurel first.`;
  }
  return { pick: best.index, verdict, warning };
}

/**
 * A second opinion on a single leg, for the pilot who wants the numbers: the
 * value of information, and whether the ship can afford the leg twice over.
 */
export function criticLeg(state, entry) {
  const affordable = state.fuel >= entry.cost.high;
  const margin = Math.round(state.fuel - entry.cost.expected);
  return {
    affordable,
    margin,
    line: affordable
      ? `VOI ${entry.voi.toFixed(2)} — fuel covers it with ${margin} to spare.`
      : `VOI ${entry.voi.toFixed(2)} — fuel falls ${-margin} short of the expected cost.`,
  };
}
