// The screenshot scenes behind ?shot=chart|scan|scoop|complete. Each stages the real world
// state — charted worlds, fuel, the log, the ship mid-flight — exactly as a played survey
// leaves it, so the frame is the game itself, never a mock-up. Same seed, same frame.

import { PLANET_ROSTER, STAR, WORLD } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';
import { planFrontier } from './planner.js';
import { criticReview } from './critic.js';

function stamp(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

/** Write a charted world's log line and bank its data, as the world's own charting does. */
function chartByHand(state, planet, atSeconds) {
  planet.charted = true;
  planet.known = true;
  planet.scan = 1;
  state.chartedCount += 1;
  state.data += planet.data;
  state.log.unshift({ label: stamp(atSeconds), text: `${planet.name} charted (+${planet.data} data). ${planet.discovery}` });
}

function trailBehind(state, count) {
  for (let index = 0; index < count; index += 1) {
    state.particles.push({
      x: state.ship.x - Math.cos(state.ship.angle) * (16 + index * 9),
      y: state.ship.y - Math.sin(state.ship.angle) * (16 + index * 9),
      vx: 0, vy: 0,
      life: 1, age: index * 0.09, size: 2.6, kind: 'trail',
    });
  }
}

/** The nav computer's live work, staged for a screenshot: the ranked frontier and
 *  the critic's verdict on it, exactly as the game shows them while playing. */
function stageNav(state) {
  state.plan = planFrontier(state);
  state.critic = criticReview(state, state.plan);
  if (state.critic.pick >= 0) {
    state.log.unshift({ label: stamp(state.time), text: `NAV: ${state.critic.verdict}` });
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * chart: two worlds charted, the ship burning toward a third — the cover.
 * scan: a scan ring two-thirds full over an ice world.
 * scoop: the ship drinking fuel from Aurel's corona, heat climbing.
 * route: the autopilot flying the critic's pick, nav plan on show — the v3 cover.
 * complete: the survey finished, every world charted, the tally shown.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  const planets = state.planets;

  if (name === 'scan') {
    state.time = 96;
    state.clockLeft = 264;
    state.fuel = 64;
    chartByHand(state, planets[0], 71);
    const target = planets[3];
    target.scan = 0.62;
    state.ship.x = target.x + target.radius + 34;
    state.ship.y = target.y - 20;
    state.ship.vx = 12;
    state.ship.vy = 6;
    state.ship.angle = Math.atan2(state.ship.vy, state.ship.vx);
    state.target = 3;
    state.hint = `Scanning ${target.name} — hold position…`;
    stageNav(state);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'route') {
    // Auto-route mid-leg: two worlds charted, the autopilot burning toward the
    // critic's pick with the nav plan on show. The ship sits a good way off the
    // target so the route line reads across the frame.
    state.time = 139;
    state.clockLeft = 221;
    state.fuel = 71;
    chartByHand(state, planets[5], 64);
    chartByHand(state, planets[0], 103);
    stageNav(state);
    const pick = state.critic.pick >= 0 ? state.critic.pick : 6;
    const target = planets[pick];
    // Approach from a fixed offset, so the frame reads at a glance: the ship
    // centre-frame, the target clear of the log panel at right-centre, the
    // route line between them — never behind a panel or inside the corona.
    const legX = 380;
    const legY = 120;
    state.ship.x = Math.max(60, Math.min(WORLD.width - 60, target.x - legX));
    state.ship.y = Math.max(60, Math.min(WORLD.height - 60, target.y - legY));
    state.ship.vx = (target.x - state.ship.x) * 0.24;
    state.ship.vy = (target.y - state.ship.y) * 0.24;
    state.ship.angle = Math.atan2(state.ship.vy, state.ship.vx);
    state.ship.thrusting = true;
    state.target = pick;
    state.autopilot = { active: true, targetIndex: pick, status: 'transit' };
    state.log.unshift({ label: stamp(139), text: `Auto-route engaged — flying to ${target.name}, then the next world the critic picks.` });
    trailBehind(state, 9);
    state.hint = 'Auto-route flying — G or any thrust key takes over.';
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'scoop') {
    state.time = 154;
    state.clockLeft = 206;
    state.fuel = 41;
    state.heat = 0.62;
    state.scooping = true;
    chartByHand(state, planets[5], 88);
    chartByHand(state, planets[0], 130);
    const angle = -0.7;
    state.ship.x = WORLD.width / 2 + Math.cos(angle) * (STAR.scoopRadius - 26);
    state.ship.y = WORLD.height / 2 + Math.sin(angle) * (STAR.scoopRadius - 26);
    state.ship.vx = -Math.sin(angle) * 42;
    state.ship.vy = Math.cos(angle) * 42;
    state.ship.angle = Math.atan2(state.ship.vy, state.ship.vx);
    state.hint = 'Scooping fuel — heat rising, be ready to leave.';
    trailBehind(state, 7);
    stageNav(state);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'complete') {
    state.time = 342;
    state.clockLeft = 18;
    state.fuel = 23;
    let at = 40;
    for (const planet of planets) {
      chartByHand(state, planet, at);
      at += 37;
    }
    state.data += 40;
    state.won = true;
    state.over = true;
    state.overReason = 'Every world in the sector is charted.';
    state.ship.x = WORLD.width / 2 + 420;
    state.ship.y = WORLD.height / 2 - 300;
    return { screen: SCREEN_OVER, best: 0 };
  }

  // chart (and any other name): the cover scene. The ship flies in the same frame as a
  // charted world it has already banked, course laid to the critic's pick.
  state.time = 121;
  state.clockLeft = 239;
  state.fuel = 76;
  chartByHand(state, planets[5], 64);
  chartByHand(state, planets[0], 103);
  const home = planets[0];
  stageNav(state);
  const next = state.critic.pick >= 0 ? planets[state.critic.pick] : planets[1];
  state.target = planets.indexOf(next);
  state.ship.x = home.x + 330;
  state.ship.y = home.y + 175;
  state.ship.vx = (next.x - state.ship.x) * 0.22;
  state.ship.vy = (next.y - state.ship.y) * 0.22;
  state.ship.angle = Math.atan2(state.ship.vy, state.ship.vx);
  state.ship.thrusting = true;
  trailBehind(state, 9);
  state.hint = 'Fly to a pale world and slow down inside its ring to scan it.';
  void PLANET_ROSTER;
  return { screen: SCREEN_PLAY, best: 0 };
}
