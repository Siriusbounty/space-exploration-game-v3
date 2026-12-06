// The macro-action: AUTO-ROUTE. One key (G) or one click on a NAV row hands the
// ship a whole job — fly to a world, brake into its scan ring, hold still while
// the scan fills, then move on to the next world the critic picks — instead of
// making the pilot steer every leg by hand.
//
// The autopilot is a plain controller over the same thrust and brake the pilot
// uses: it aims for a cruise speed that shrinks as the target closes, so the ship
// arrives slow enough to scan instead of flashing past. It never touches the
// world's rules — fuel still burns, rocks still hurt, the clock still runs — and
// it gives the ship back the moment the pilot touches a thrust key, a rock hits,
// the fuel runs low, or the job is done. Each leg it flies is one macro-action;
// the chain of legs is the route the frontier planner ranked.

import { SHIP } from './config.js';

/**
 * Steer toward the autopilot's target. Returns the control for this step
 * ({tx, ty, brake}) plus a status word for the NAV panel: 'transit',
 * 'braking', 'scanning', 'charted' (the target is done — advance the chain)
 * or 'idle' (no target set).
 */
export function autopilotControl(state) {
  const auto = state.autopilot;
  const target = state.planets[auto.targetIndex];
  const ship = state.ship;
  if (!target) return { tx: 0, ty: 0, brake: false, status: 'idle', arrived: false };
  if (target.charted) return { tx: 0, ty: 0, brake: false, status: 'charted', arrived: true };

  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const scanRing = target.radius + 78;

  // Inside the ring and slow enough: hold position and let the scan fill.
  if (dist < scanRing && speed < SHIP.scanMaxSpeed) {
    return { tx: 0, ty: 0, brake: true, status: 'scanning', arrived: false };
  }

  // Cruise speed shrinks as the target closes, so the ship arrives slow.
  const desiredSpeed = Math.min(SHIP.maxSpeed * 0.85, 30 + dist * 0.4);
  const ux = dx / dist;
  const uy = dy / dist;
  const dvx = ux * desiredSpeed - ship.vx;
  const dvy = uy * desiredSpeed - ship.vy;
  const dv = Math.hypot(dvx, dvy);
  if (dv > 20) {
    return { tx: dvx / dv, ty: dvy / dv, brake: false, status: 'transit', arrived: false };
  }
  if (speed > desiredSpeed) {
    return { tx: 0, ty: 0, brake: true, status: 'braking', arrived: false };
  }
  return { tx: 0, ty: 0, brake: false, status: 'transit', arrived: false };
}

/**
 * Advance the chain: pick the next world on the plan after the current target
 * was charted. Skips worlds already charted — the ship can scan a world it
 * merely passes, so the next pick must be checked, not just different.
 * Returns the new target index, or -1 when the frontier is clear.
 */
export function nextAutopilotTarget(state) {
  const plan = state.plan || [];
  for (const entry of plan) {
    if (entry.index === state.autopilot.targetIndex) continue;
    const planet = state.planets[entry.index];
    if (planet && !planet.charted) return entry.index;
  }
  // Fallback: any uncharted world, whatever the plan says.
  for (let index = 0; index < state.planets.length; index += 1) {
    if (index !== state.autopilot.targetIndex && !state.planets[index].charted) return index;
  }
  return -1;
}
