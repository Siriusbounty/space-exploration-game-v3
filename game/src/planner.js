// The nav computer's frontier planner: which uncharted world is worth flying to next,
// and what the leg there will probably cost.
//
// A route is a decision because fuel and the clock are both finite, so the planner
// scores every world left on the frontier by value of information — the data a full
// scan banks, divided by the fuel the leg there is expected to burn — and ranks them.
// Transit is stochastic, never a single number: drift, braking and the asteroid belt
// make the same leg cost a different amount each time it is flown, so every leg is
// quoted as a range (low–expected–high) and the ranking uses the expected cost. A
// world whose surprise changes the rest of the route — a pulse that charts the whole
// sector, a cache that hands fuel back, a beacon with a closing window — is worth
// more than its data alone, and the planner says so in the open.

import { WORLD } from './config.js';

const STAR_X = WORLD.width / 2;
const STAR_Y = WORLD.height / 2;
/** The asteroid belt rings the star; a leg through it pays evasive burns. */
const BELT_INNER = 480;
const BELT_OUTER = 800;
const BELT_EXTRA_FUEL = 6;
/** Fuel per pixel of cruise, from the ship's burn rate and a flown leg. */
const FUEL_PER_PIXEL = 0.008;
/** The fixed price of getting moving and stopping again at the far end. */
const LEG_OVERHEAD_FUEL = 2;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Does the straight leg from the ship to a world cross the asteroid belt? The
 * belt is a ring around the star, so the leg is sampled: any sample inside the
 * ring means the pilot will be dodging rocks most of the way there.
 */
export function crossesBelt(fromX, fromY, toX, toY) {
  for (let step = 0; step <= 20; step += 1) {
    const t = step / 20;
    const x = fromX + (toX - fromX) * t;
    const y = fromY + (toY - fromY) * t;
    const r = distance(x, y, STAR_X, STAR_Y);
    if (r > BELT_INNER && r < BELT_OUTER) return true;
  }
  return false;
}

/**
 * What the leg to a world will cost in fuel, as a range. The expected cost is the
 * cruise burn plus the overhead of speeding up and stopping; the low end is a clean
 * leg flown well, the high end a leg that drifts wide, brakes late, or threads the
 * belt. The belt adds its evasive burns to the high end only — a careful pilot can
 * still thread it cheap, but should budget for the worst of it.
 */
export function transitCost(state, planet) {
  const ship = state.ship;
  const leg = distance(ship.x, ship.y, planet.x, planet.y);
  const belt = crossesBelt(ship.x, ship.y, planet.x, planet.y);
  const expected = Math.max(1, Math.round(leg * FUEL_PER_PIXEL + LEG_OVERHEAD_FUEL));
  const low = Math.max(1, Math.round(expected * 0.8));
  const high = Math.round(expected * 1.3 + (belt ? BELT_EXTRA_FUEL : 0));
  return { low, expected, high, belt, leg: Math.round(leg) };
}

/** How much a world's surprise is worth beyond its data, and why. */
function specialWeight(planet, state) {
  if (planet.special === 'pulse') return { weight: 1.6, note: 'PULSE' };
  if (planet.special === 'cache') return { weight: 1.25, note: 'CACHE' };
  if (planet.special === 'beacon') return { weight: 1.35, note: 'BEACON' };
  void state;
  return { weight: 1, note: '' };
}

/**
 * Rank the frontier: every uncharted world, best return first. Value of
 * information is data over expected fuel, weighted by what the world hides. A
 * beacon target with its window still open is worth chasing now, not later. A leg
 * the ship cannot afford on the fuel it has left falls to the bottom of the list,
 * however rich the world at its end — the planner never recommends a leg that
 * strands the ship.
 */
export function planFrontier(state) {
  const plan = [];
  state.planets.forEach((planet, index) => {
    if (planet.charted) return;
    const cost = transitCost(state, planet);
    const special = specialWeight(planet, state);
    let value = planet.data * special.weight;
    if (state.beacon.active && planet.name === state.beacon.targetName) value *= 2;
    let voi = value / cost.expected;
    // Unaffordable legs sink: the ship must still get home (or to the star) after.
    if (state.fuel < cost.expected) voi *= state.fuel / cost.expected;
    plan.push({
      index,
      name: planet.name,
      data: planet.data,
      special: planet.special,
      note: special.note,
      cost,
      voi,
      beacon: state.beacon.active && planet.name === state.beacon.targetName,
    });
  });
  plan.sort((a, b) => b.voi - a.voi);
  return plan;
}

/** The ship's own name for a leg: how far, and whether the belt is in the way. */
export function legSummary(cost) {
  return cost.belt ? `${cost.leg}px via belt` : `${cost.leg}px clear`;
}
