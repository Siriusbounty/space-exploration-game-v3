// The sector itself: where the worlds hang, how the ship flies, and what a scan finds.
// The world advances in fixed steps and answers with event bits, so the boot loop can play
// sounds and announcements without the rules knowing anything about either.

import { FUEL, HULL, MISSION_SECONDS, PLANET_ROSTER, SCAN_SECONDS, SHIP, STAR, SURVEY_BONUS, WORLD } from './config.js';
import { createRandom } from './random.js';

export const EVENT_CHARTED = 1;
export const EVENT_OVER = 2;
export const EVENT_HIT = 4;
export const EVENT_SPECIAL = 8;
export const EVENT_SCAN = 16;

/** How long a beacon run allows, and what it pays. */
const BEACON_SECONDS = 75;
const BEACON_BONUS = 25;
const CACHE_FUEL = 35;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * The two things the pilot must be warned about before they cost hull: a rock close
 * enough to hit, and the star's corona heat zone closing in. A pure read of state —
 * it never changes physics, fuel, scanning, or scoring; the renderer and the audio
 * cue both read it, the world never acts on it.
 */
const ROCK_DANGER_MARGIN = 90;
const CORONA_DANGER_MARGIN = 50;
export function dangerWarning(state) {
  const ship = state.ship;
  let nearest = null;
  let nearestGap = Infinity;
  for (const rock of state.asteroids) {
    const gap = distance(ship.x, ship.y, rock.x, rock.y) - rock.radius - SHIP.radius;
    if (gap < nearestGap) { nearestGap = gap; nearest = rock; }
  }
  if (nearest && nearestGap < ROCK_DANGER_MARGIN) {
    return { kind: 'rock', x: nearest.x, y: nearest.y, radius: nearest.radius, gap: nearestGap };
  }
  const starDistance = distance(ship.x, ship.y, WORLD.width / 2, WORLD.height / 2);
  if (starDistance < STAR.coronaRadius + CORONA_DANGER_MARGIN) {
    return { kind: 'corona', gap: starDistance - STAR.coronaRadius };
  }
  return null;
}

/** Lay the roster out in the sector: apart from each other, clear of the star and the edges. */
function placePlanets(random) {
  const planets = [];
  for (const spec of PLANET_ROSTER) {
    let x = 0;
    let y = 0;
    let placed = false;
    for (let attempt = 0; attempt < 400 && !placed; attempt += 1) {
      x = random.range(220, WORLD.width - 220);
      y = random.range(220, WORLD.height - 220);
      if (distance(x, y, WORLD.width / 2, WORLD.height / 2) < 430) continue;
      placed = planets.every((p) => distance(x, y, p.x, p.y) > 430);
    }
    planets.push({
      name: spec.name,
      type: spec.type,
      x,
      y,
      radius: spec.radius,
      data: spec.data,
      discovery: spec.discovery,
      special: spec.special,
      beaconTarget: spec.beaconTarget || null,
      featureSeed: random.int(1, 1000000),
      charted: false,
      known: false,
      scan: 0,
    });
  }
  return planets;
}

/** A belt of slow rocks rings the star, with a few strays beyond it. */
function placeAsteroids(random) {
  const rocks = [];
  for (let index = 0; index < 30; index += 1) {
    const angle = random.range(0, Math.PI * 2);
    const ring = random.range(500, 780);
    rocks.push({
      x: WORLD.width / 2 + Math.cos(angle) * ring,
      y: WORLD.height / 2 + Math.sin(angle) * ring,
      vx: -Math.sin(angle) * random.range(4, 11),
      vy: Math.cos(angle) * random.range(4, 11),
      radius: random.range(9, 22),
      spin: random.range(-0.5, 0.5),
      angle: random.range(0, Math.PI * 2),
      seed: random.int(1, 1000000),
    });
  }
  return rocks;
}

export function createWorld(seed) {
  const state = {
    seed,
    time: 0,
    clockLeft: MISSION_SECONDS,
    fuel: FUEL.start,
    hull: HULL.start,
    heat: 0,
    data: 0,
    chartedCount: 0,
    ship: { x: WORLD.width / 2, y: WORLD.height / 2 + 330, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false, braking: false },
    planets: [],
    asteroids: [],
    particles: [],
    log: [],
    target: -1,
    beacon: { active: false, targetName: '', left: 0 },
    scanning: -1,
    scooping: false,
    invulnerable: 0,
    over: false,
    won: false,
    overReason: '',
    hint: '',
    // The nav computer's live work: the ranked frontier, the critic's verdict on
    // it, and the autopilot's macro-action chain (see planner.js, critic.js,
    // autopilot.js). The renderer reads these; the world never acts on them.
    plan: [],
    critic: null,
    autopilot: { active: false, targetIndex: -1, status: '' },
  };

  function log(text) {
    const stamp = Math.floor(state.time);
    const label = `${String(Math.floor(stamp / 60)).padStart(2, '0')}:${String(stamp % 60).padStart(2, '0')}`;
    state.log.unshift({ label, text });
    if (state.log.length > 40) state.log.pop();
  }

  function reset() {
    const random = createRandom(seed);
    state.time = 0;
    state.clockLeft = MISSION_SECONDS;
    state.fuel = FUEL.start;
    state.hull = HULL.start;
    state.heat = 0;
    state.data = 0;
    state.chartedCount = 0;
    state.ship = { x: WORLD.width / 2, y: WORLD.height / 2 + 330, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false, braking: false };
    state.planets = placePlanets(random);
    state.asteroids = placeAsteroids(random);
    state.particles = [];
    state.log = [];
    state.target = -1;
    state.beacon = { active: false, targetName: '', left: 0 };
    state.scanning = -1;
    state.scooping = false;
    state.invulnerable = 0;
    state.over = false;
    state.won = false;
    state.overReason = '';
    state.hint = '';
    state.plan = [];
    state.critic = null;
    state.autopilot = { active: false, targetIndex: -1, status: '' };
    log('Survey begun. Eight worlds wait in the Aurel sector.');
  }

  function endSurvey(won, reason) {
    state.over = true;
    state.won = won;
    state.overReason = reason;
    if (won) state.data += SURVEY_BONUS;
  }

  /** Chart one world: bank its data, write the log, fire whatever surprise it held. */
  function chartPlanet(planet, events) {
    planet.charted = true;
    planet.known = true;
    planet.scan = 1;
    state.chartedCount += 1;
    state.data += planet.data;
    log(`${planet.name} charted (+${planet.data} data). ${planet.discovery}`);
    burst(planet.x, planet.y, planet.radius);
    if (planet.special === 'cache') {
      state.fuel = Math.min(FUEL.max, state.fuel + CACHE_FUEL);
      log(`Ombrelle's skimmer cache taken aboard: +${CACHE_FUEL} fuel.`);
    }
    if (planet.special === 'pulse') {
      for (const other of state.planets) other.known = true;
      log('The listening post pulse fades; every world in the sector now shows on the chart.');
    }
    if (planet.special === 'beacon' && planet.beaconTarget) {
      state.beacon = { active: true, targetName: planet.beaconTarget, left: BEACON_SECONDS };
      log(`A beacon is calling from ${planet.beaconTarget}. Chart it within ${BEACON_SECONDS}s for +${BEACON_BONUS} data.`);
    }
    if (state.beacon.active && planet.name === state.beacon.targetName) {
      state.data += BEACON_BONUS;
      state.beacon.active = false;
      log(`Beacon answered in time: +${BEACON_BONUS} data bonus.`);
    }
    if (state.chartedCount >= state.planets.length) endSurvey(true, 'Every world in the sector is charted.');
    return events | EVENT_CHARTED | EVENT_SPECIAL;
  }

  function burst(x, y, radius) {
    const random = createRandom(Math.floor(x * 7 + y * 13));
    for (let index = 0; index < 26; index += 1) {
      const angle = random.range(0, Math.PI * 2);
      const speed = random.range(30, 130);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: random.range(0.5, 1.1),
        age: 0,
        size: random.range(1.5, 3.5),
        kind: 'spark',
      });
    }
    void radius;
  }

  function step(dt, control) {
    if (state.over) return 0;
    let events = 0;
    const ship = state.ship;
    state.time += dt;
    state.clockLeft -= dt;
    if (state.invulnerable > 0) state.invulnerable -= dt;

    // Thrust: the keys name a direction in the world; the ship drifts on what it has.
    const thrusting = (control.tx !== 0 || control.ty !== 0) && state.fuel > 0;
    ship.thrusting = thrusting;
    ship.braking = control.brake && state.fuel > 0;
    if (thrusting) {
      const length = Math.hypot(control.tx, control.ty);
      ship.vx += (control.tx / length) * SHIP.thrust * dt;
      ship.vy += (control.ty / length) * SHIP.thrust * dt;
      state.fuel = Math.max(0, state.fuel - FUEL.burnPerSecond * dt);
      if (Math.random() < 0.7) {
        state.particles.push({
          x: ship.x - Math.cos(ship.angle) * 14,
          y: ship.y - Math.sin(ship.angle) * 14,
          vx: -ship.vx * 0.25 + (Math.random() - 0.5) * 22,
          vy: -ship.vy * 0.25 + (Math.random() - 0.5) * 22,
          life: 0.5, age: 0, size: 2.4, kind: 'trail',
        });
      }
    }
    const drag = ship.braking ? SHIP.brakeDrag : SHIP.coastDrag;
    if (ship.braking) state.fuel = Math.max(0, state.fuel - FUEL.brakePerSecond * dt);
    const keep = Math.exp(-drag * dt);
    ship.vx *= keep;
    ship.vy *= keep;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    if (speed > 4) ship.angle = Math.atan2(ship.vy, ship.vx);
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 30) { ship.x = 30; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.y < 30) { ship.y = 30; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.x > WORLD.width - 30) { ship.x = WORLD.width - 30; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y > WORLD.height - 30) { ship.y = WORLD.height - 30; ship.vy = -Math.abs(ship.vy) * 0.5; }

    // The star: scoop fuel in the corona, but heat soaks the hull while you linger.
    const starDistance = distance(ship.x, ship.y, WORLD.width / 2, WORLD.height / 2);
    state.scooping = starDistance < STAR.scoopRadius && starDistance > STAR.radius + 6;
    if (state.scooping && state.fuel < FUEL.max) {
      state.fuel = Math.min(FUEL.max, state.fuel + FUEL.scoopPerSecond * dt);
    }
    if (starDistance < STAR.coronaRadius) {
      state.heat = Math.min(1, state.heat + dt / 6);
      if (state.heat >= 1) {
        state.hull -= HULL.heatPerSecond * dt;
        state.hint = 'Hull is cooking in the corona — break away!';
      }
    } else {
      state.heat = Math.max(0, state.heat - dt / 3.5);
    }

    // Rocks drift on; one met at speed costs hull and a bounce.
    for (const rock of state.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (distance(ship.x, ship.y, rock.x, rock.y) < rock.radius + SHIP.radius && state.invulnerable <= 0 && speed > 25) {
        state.hull -= HULL.rockHit;
        state.invulnerable = 1.2;
        const away = Math.atan2(ship.y - rock.y, ship.x - rock.x);
        ship.vx = Math.cos(away) * speed * 0.7;
        ship.vy = Math.sin(away) * speed * 0.7;
        log(`Rock strike. Hull at ${Math.max(0, Math.round(state.hull))}%.`);
        events |= EVENT_HIT;
      }
    }

    // Scanning: close and slow over an uncharted world fills its scan ring.
    state.scanning = -1;
    state.planets.forEach((planet, index) => {
      if (planet.charted) return;
      const near = distance(ship.x, ship.y, planet.x, planet.y) < planet.radius + 78;
      if (near && speed < SHIP.scanMaxSpeed) {
        state.scanning = index;
        planet.scan = Math.min(1, planet.scan + dt / SCAN_SECONDS);
        if (planet.scan >= 1) events = chartPlanet(planet, events) | EVENT_SCAN;
      } else if (planet.scan > 0) {
        planet.scan = Math.max(0, planet.scan - dt / (SCAN_SECONDS * 3));
      }
    });

    // The beacon run counts down whether or not it is answered.
    if (state.beacon.active) {
      state.beacon.left -= dt;
      if (state.beacon.left <= 0) {
        state.beacon.active = false;
        log('The beacon on route fell silent. Its bonus is gone.');
      }
    }

    // Particles age out.
    for (const particle of state.particles) {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }
    state.particles = state.particles.filter((p) => p.age < p.life);

    // The hint line always names the most useful thing the pilot could do next.
    if (!state.over) {
      if (state.hull <= 0) { endSurvey(false, 'The Driftline broke up under the damage.'); events |= EVENT_OVER; }
      else if (state.clockLeft <= 0) { endSurvey(state.chartedCount >= state.planets.length, 'The mission clock ran out.'); events |= EVENT_OVER; }
      else if (state.fuel <= 0 && speed < 3) { endSurvey(false, 'Out of fuel and adrift in the dark.'); events |= EVENT_OVER; }
      else if (state.scooping) state.hint = state.heat > 0.55 ? 'Scooping fuel — heat rising, be ready to leave.' : 'Scooping fuel from the corona of Aurel.';
      else if (state.scanning >= 0) state.hint = `Scanning ${state.planets[state.scanning].name} — hold position…`;
      else if (state.fuel < 18) state.hint = 'Fuel low. Aurel scoops fuel; Ombrelle may still hide its cache.';
      else state.hint = 'Fly to a pale world and slow down inside its ring to scan it.';
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    /** Write one line to the survey log from outside the world (nav computer, autopilot). */
    note(text) { log(text); },
  };
}
