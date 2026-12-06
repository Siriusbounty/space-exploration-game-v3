// Everything the player sees: the star map, the worlds, the ship, and the survey's
// instruments — fuel, data, clock, hull and the log of what was found. All of it is drawn
// on the one canvas, so a screenshot of the game shows the whole game.

import { FUEL, HULL, PLANET_PAINT, RANKS, STAR, WORLD } from './config.js';
import { dangerWarning } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Screen-space rectangles of the clickable panels, refreshed on every draw. */
export const uiRects = { begin: null, again: null, navRows: [] };

const VIEW = { width: 1280, height: 800 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, share, fill, back) {
  ctx.fillStyle = back;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (share > 0.003) {
    ctx.fillStyle = fill;
    roundRect(ctx, x, y, Math.max(h, w * Math.min(1, share)), h, h / 2);
    ctx.fill();
  }
}

function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function rankFor(data) {
  for (const rank of RANKS) if (data >= rank.min) return rank.title;
  return RANKS[RANKS.length - 1].title;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  /**
   * Text that stays readable over bright planet and star backgrounds: a dark stroke
   * under the bright fill, so the letters never wash out against a lit sphere.
   * Call with font and fillStyle already set; textAlign is the caller's.
   */
  function legibleText(text, x, y) {
    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.8)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // A fixed starfield and two nebulae, laid out once from a house seed: the backdrop never
  // changes between runs, only the camera's window over it does.
  const backdrop = (() => {
    const random = createRandom(20261204);
    const stars = [];
    for (let index = 0; index < 340; index += 1) {
      stars.push({
        x: random.range(0, WORLD.width),
        y: random.range(0, WORLD.height),
        r: random.range(0.6, 2.1),
        layer: random.pick([0.25, 0.55, 1]),
        tw: random.range(0, Math.PI * 2),
      });
    }
    return {
      stars,
      nebulae: [
        { x: 620, y: 480, r: 560, hue: 'rgba(64, 48, 120,' },
        { x: 2540, y: 1650, r: 640, hue: 'rgba(16, 84, 96,' },
        { x: 2350, y: 420, r: 430, hue: 'rgba(110, 52, 84,' },
      ],
    };
  })();

  function camera(state) {
    const half = { x: VIEW.width / 2, y: VIEW.height / 2 };
    return {
      x: Math.max(0, Math.min(WORLD.width - VIEW.width, state.ship.x - half.x)),
      y: Math.max(0, Math.min(WORLD.height - VIEW.height, state.ship.y - half.y)),
    };
  }

  function drawBackdrop(state, cam) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, '#060913');
    grad.addColorStop(0.55, '#0a1024');
    grad.addColorStop(1, '#0d0a1e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const neb of backdrop.nebulae) {
      const nx = neb.x - cam.x;
      const ny = neb.y - cam.y;
      if (nx < -neb.r || ny < -neb.r || nx > VIEW.width + neb.r || ny > VIEW.height + neb.r) continue;
      const rg = ctx.createRadialGradient(nx, ny, 0, nx, ny, neb.r);
      rg.addColorStop(0, `${neb.hue}0.20)`);
      rg.addColorStop(1, `${neb.hue}0)`);
      ctx.fillStyle = rg;
      ctx.fillRect(nx - neb.r, ny - neb.r, neb.r * 2, neb.r * 2);
    }
    for (const star of backdrop.stars) {
      const sx = star.x - cam.x * star.layer;
      const sy = star.y - cam.y * star.layer;
      if (sx < -4 || sy < -4 || sx > VIEW.width + 4 || sy > VIEW.height + 4) continue;
      const twinkle = 0.65 + 0.35 * Math.sin(state.time * 1.7 + star.tw);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#dfe9ff';
      ctx.beginPath();
      ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(state, cam) {
    const x = WORLD.width / 2 - cam.x;
    const y = WORLD.height / 2 - cam.y;
    // The scoop ring: the working edge of the corona, drawn dashed and patient.
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 190, 90, 0.35)';
    ctx.setLineDash([10, 12]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, STAR.scoopRadius, state.time * 0.05, state.time * 0.05 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const flicker = 1 + 0.03 * Math.sin(state.time * 3.1) + 0.02 * Math.sin(state.time * 7.7);
    const glow = ctx.createRadialGradient(x, y, STAR.radius * 0.4, x, y, STAR.coronaRadius * flicker);
    glow.addColorStop(0, 'rgba(255, 214, 130, 0.85)');
    glow.addColorStop(0.45, 'rgba(255, 160, 60, 0.35)');
    glow.addColorStop(1, 'rgba(255, 130, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, STAR.coronaRadius * flicker, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(x - 26, y - 26, 10, x, y, STAR.radius);
    body.addColorStop(0, '#fff3c4');
    body.addColorStop(0.6, '#ffd35e');
    body.addColorStop(1, '#f39c2c');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, STAR.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    legibleText(STAR.name.toUpperCase(), x, y + STAR.radius + 24);
    ctx.restore();
  }

  function drawPlanet(planet, state, cam) {
    const x = planet.x - cam.x;
    const y = planet.y - cam.y;
    if (x < -160 || y < -160 || x > VIEW.width + 160 || y > VIEW.height + 160) return;
    const paint = PLANET_PAINT[planet.type];
    const r = planet.radius;
    const random = createRandom(planet.featureSeed);

    // The scan ring every uncharted world wears, filling as the ship works.
    if (!planet.charted) {
      ctx.save();
      ctx.strokeStyle = 'rgba(170, 210, 255, 0.4)';
      ctx.setLineDash([6, 9]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r + 40, -state.time * 0.15, -state.time * 0.15 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (planet.scan > 0) {
        ctx.strokeStyle = '#7ce7a8';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(x, y, r + 40, -Math.PI / 2, -Math.PI / 2 + planet.scan * Math.PI * 2);
        ctx.stroke();
        // Dark pill behind the label so it reads over a bright sphere.
        const scanText = `SCANNING ${Math.round(planet.scan * 100)}%`;
        ctx.font = '700 15px system-ui, sans-serif';
        const tw = ctx.measureText(scanText).width;
        ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
        roundRect(ctx, x - tw / 2 - 10, y - r - 73, tw + 20, 24, 8);
        ctx.fill();
        ctx.fillStyle = '#b9ffd2';
        ctx.textAlign = 'center';
        ctx.fillText(scanText, x, y - r - 56);
      }
      ctx.restore();
    }

    // The sphere, lit from the star's side of the sector.
    const light = Math.atan2(WORLD.height / 2 - planet.y, WORLD.width / 2 - planet.x);
    const lx = x + Math.cos(light) * r * 0.45;
    const ly = y + Math.sin(light) * r * 0.45;
    const sphere = ctx.createRadialGradient(lx, ly, r * 0.15, x, y, r * 1.05);
    sphere.addColorStop(0, planet.charted ? paint.accent : '#8d99a8');
    sphere.addColorStop(0.45, planet.charted ? paint.base : '#5b6675');
    sphere.addColorStop(1, planet.charted ? paint.shade : '#2c333e');
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Kind features, clipped to the disc so each world reads as a place in one frame.
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = planet.charted ? 0.85 : 0.4;
    if (planet.type === 'gas') {
      for (let band = 0; band < 6; band += 1) {
        ctx.fillStyle = band % 2 ? paint.feature : paint.accent;
        ctx.globalAlpha = planet.charted ? 0.35 : 0.2;
        ctx.fillRect(x - r, y - r + (band * 2 * r) / 6, 2 * r, r / 7);
      }
      ctx.globalAlpha = planet.charted ? 0.85 : 0.4;
    } else if (planet.type === 'ocean') {
      ctx.fillStyle = paint.feature;
      for (let i = 0; i < 5; i += 1) {
        ctx.beginPath();
        ctx.ellipse(x + random.range(-r, r) * 0.6, y + random.range(-r, r) * 0.6, random.range(6, 16), random.range(3, 7), random.range(0, 3), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (planet.type === 'lava') {
      ctx.strokeStyle = paint.accent;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        let px = x + random.range(-r, r) * 0.8;
        let py = y - r + (i * 2 * r) / 6;
        ctx.moveTo(px, py);
        for (let s = 0; s < 3; s += 1) { px += random.range(-14, 20); py += r / 5; ctx.lineTo(px, py); }
        ctx.stroke();
      }
    } else if (planet.type === 'crystal') {
      ctx.strokeStyle = paint.feature;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 7; i += 1) {
        const a = random.range(0, Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        ctx.stroke();
      }
    } else if (planet.type === 'ice' || planet.type === 'desert' || planet.type === 'jungle' || planet.type === 'ruin') {
      ctx.fillStyle = planet.type === 'ruin' ? paint.feature : paint.accent;
      for (let i = 0; i < 8; i += 1) {
        ctx.beginPath();
        ctx.arc(x + random.range(-r, r) * 0.7, y + random.range(-r, r) * 0.7, random.range(3, 10), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Ombrelle's one thin ring.
    if (planet.type === 'gas') {
      ctx.save();
      ctx.strokeStyle = planet.charted ? 'rgba(240, 224, 184, 0.8)' : 'rgba(160, 168, 180, 0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.55, r * 0.42, -0.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // The name plate: charted worlds get their name and kind; the rest stay a question.
    ctx.textAlign = 'center';
    if (planet.charted) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 16px system-ui, sans-serif';
      legibleText(planet.name, x, y + r + 24);
      ctx.fillStyle = '#d5e6ff';
      ctx.font = '12px system-ui, sans-serif';
      legibleText(`${planet.type} world — charted`, x, y + r + 42);
    } else if (planet.known) {
      ctx.fillStyle = '#eaf4ff';
      ctx.font = '700 15px system-ui, sans-serif';
      legibleText(planet.name, x, y + r + 24);
      ctx.fillStyle = '#cfe2ff';
      ctx.font = '12px system-ui, sans-serif';
      legibleText('uncharted — scan it', x, y + r + 42);
    } else {
      ctx.fillStyle = '#eaf4ff';
      ctx.font = '700 17px system-ui, sans-serif';
      legibleText('?', x, y + 6);
      ctx.font = '12px system-ui, sans-serif';
      legibleText('unknown contact', x, y + r + 24);
    }
  }

  function drawAsteroids(state, cam) {
    for (const rock of state.asteroids) {
      const x = rock.x - cam.x;
      const y = rock.y - cam.y;
      if (x < -40 || y < -40 || x > VIEW.width + 40 || y > VIEW.height + 40) continue;
      const random = createRandom(rock.seed);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock.angle);
      ctx.fillStyle = '#6d6156';
      ctx.strokeStyle = '#96887a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const rr = rock.radius * (0.72 + random.next() * 0.45);
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawShip(state, cam) {
    const ship = state.ship;
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    // Particles first, under the hull.
    for (const p of state.particles) {
      const share = 1 - p.age / p.life;
      ctx.globalAlpha = share * 0.9;
      ctx.fillStyle = p.kind === 'spark' ? '#ffe9a8' : '#8fd0ff';
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, p.size * share + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flame = 16 + Math.sin(state.time * 41) * 4;
      const fg = ctx.createLinearGradient(-12, 0, -12 - flame, 0);
      fg.addColorStop(0, 'rgba(160, 220, 255, 0.95)');
      fg.addColorStop(0.4, 'rgba(80, 150, 255, 0.7)');
      fg.addColorStop(1, 'rgba(60, 80, 255, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-11, -5);
      ctx.lineTo(-12 - flame, 0);
      ctx.lineTo(-11, 5);
      ctx.closePath();
      ctx.fill();
    }
    // The Driftline's dart silhouette: long nose, twin tail fins, a lit cockpit.
    const blink = state.invulnerable > 0 && Math.sin(state.time * 26) > 0;
    ctx.globalAlpha = blink ? 0.35 : 1;
    ctx.fillStyle = '#e8eef7';
    ctx.strokeStyle = '#5a6c85';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.lineTo(4, -6);
    ctx.lineTo(-8, -15);
    ctx.lineTo(-11, -15);
    ctx.lineTo(-7, -4);
    ctx.lineTo(-13, 0);
    ctx.lineTo(-7, 4);
    ctx.lineTo(-11, 15);
    ctx.lineTo(-8, 15);
    ctx.lineTo(4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#57c8ff';
    ctx.beginPath();
    ctx.arc(7, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCourseLine(state, cam) {
    if (state.target >= 0 && state.planets[state.target]) {
      const target = state.planets[state.target];
      const sx = state.ship.x - cam.x;
      const sy = state.ship.y - cam.y;
      const tx = target.x - cam.x;
      const ty = target.y - cam.y;
      ctx.save();
      ctx.strokeStyle = 'rgba(124, 231, 168, 0.55)';
      ctx.setLineDash([4, 10]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(124, 231, 168, 0.9)';
      ctx.beginPath();
      ctx.arc(tx, ty, target.radius + 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // The critic's pick gets its own line: faint cyan while the pilot flies by
    // hand and no course is laid, bright while the autopilot flies the leg.
    const auto = state.autopilot;
    if (auto && auto.active && auto.targetIndex >= 0 && state.planets[auto.targetIndex]) {
      const target = state.planets[auto.targetIndex];
      const sx = state.ship.x - cam.x;
      const sy = state.ship.y - cam.y;
      ctx.save();
      ctx.strokeStyle = 'rgba(86, 214, 255, 0.95)';
      ctx.setLineDash([12, 8]);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(target.x - cam.x, target.y - cam.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(86, 214, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(target.x - cam.x, target.y - cam.y, target.radius + 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#56d6ff';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      legibleText(`AUTO ▸ ${target.name}`, sx + 24, sy - 18);
      ctx.restore();
    } else if (state.critic && state.critic.pick >= 0 && state.target !== state.critic.pick
      && state.planets[state.critic.pick] && !state.planets[state.critic.pick].charted) {
      const target = state.planets[state.critic.pick];
      ctx.save();
      ctx.strokeStyle = 'rgba(86, 214, 255, 0.35)';
      ctx.setLineDash([2, 9]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(state.ship.x - cam.x, state.ship.y - cam.y);
      ctx.lineTo(target.x - cam.x, target.y - cam.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Small arrows at the screen's edge for uncharted worlds off camera, so none is lost. */
  function drawEdgeMarkers(state, cam) {
    ctx.save();
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const placedMarkers = [];
    for (const planet of state.planets) {
      if (planet.charted) continue;
      const x = planet.x - cam.x;
      const y = planet.y - cam.y;
      if (x > 30 && x < VIEW.width - 30 && y > 30 && y < VIEW.height - 30) continue;
      const cx = VIEW.width / 2;
      const cy = VIEW.height / 2;
      const angle = Math.atan2(y - cy, x - cx);
      const ex = Math.max(26, Math.min(VIEW.width - 26, x));
      let ey = Math.max(70, Math.min(VIEW.height - 40, y));
      // Keep markers clear of the instruments and the NAV panel (top left) and
      // the log (top right): the NAV panel runs to about y=390.
      if (ex < 384 && ey < 400) ey = 400;
      if (ex > 880 && ey < 344) ey = 344;
      // Two worlds in nearly the same direction would stack their markers on
      // one spot and their distances on one line: nudge this one down until
      // it clears the markers already drawn.
      for (const placed of placedMarkers) {
        if (Math.abs(ex - placed.x) < 28 && Math.abs(ey - placed.y) < 26) {
          ey = Math.min(VIEW.height - 40, placed.y + 26);
        }
      }
      placedMarkers.push({ x: ex, y: ey });
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(angle);
      ctx.fillStyle = planet.known ? 'rgba(150, 200, 255, 0.9)' : 'rgba(160, 175, 200, 0.65)';
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      const dist = Math.round(Math.hypot(planet.x - state.ship.x, planet.y - state.ship.y));
      ctx.fillStyle = '#eaf4ff';
      legibleText(planet.known ? `${planet.name} ${dist}` : `${dist}`, ex, ey + 20);
    }
    ctx.restore();
  }

  /** The instruments: fuel, hull, heat, data and the mission clock, top left. */
  function drawInstruments(state) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 13, 26, 0.88)';
    roundRect(ctx, 16, 14, 348, 118, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 160, 220, 0.55)';
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#eaf4ff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('FUEL', 32, 42);
    ctx.fillText('HULL', 32, 72);
    ctx.fillText('DATA', 32, 102);
    bar(ctx, 84, 30, 170, 13, state.fuel / FUEL.max, state.fuel < 18 ? '#ff7a5e' : '#57c8ff', 'rgba(255,255,255,0.12)');
    bar(ctx, 84, 60, 170, 13, state.hull / HULL.max, state.hull < 30 ? '#ff7a5e' : '#7ce7a8', 'rgba(255,255,255,0.12)');
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(`${state.data}`, 84, 104);
    ctx.fillStyle = '#eaf4ff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`fuel ${Math.round(state.fuel)}`, 264, 42);
    ctx.fillText(`hull ${Math.max(0, Math.round(state.hull))}%`, 264, 72);
    if (state.heat > 0.02) {
      ctx.fillStyle = '#ffc46b';
      ctx.fillText(`heat ${Math.round(state.heat * 100)}%`, 264, 102);
    }
    // The clock and the charted count ride the top centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 13, 26, 0.88)';
    roundRect(ctx, 512, 14, 256, 52, 12);
    ctx.fill();
    ctx.fillStyle = state.clockLeft < 45 ? '#ff9a7a' : '#eaf4ff';
    ctx.font = '700 21px system-ui, sans-serif';
    ctx.fillText(`⏱ ${clockText(state.clockLeft)}`, 586, 49);
    ctx.fillStyle = '#eaf4ff';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(`CHARTED ${state.chartedCount}/${state.planets.length}`, 692, 48);
    ctx.restore();
  }

  /** The proximity warning: a pulsing banner under the clock, plus a ring on the rock. */
  function drawWarning(state, cam) {
    const warning = dangerWarning(state);
    if (!warning) return;
    const pulse = 0.72 + 0.28 * Math.sin(state.time * 6);
    ctx.save();
    ctx.textAlign = 'center';
    const text = warning.kind === 'rock'
      ? '⚠ ASTEROID CLOSE — BRAKE OR VEER OFF'
      : '⚠ CORONA HEAT RISING — PULL AWAY';
    ctx.font = '700 15px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 40;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = warning.kind === 'rock' ? 'rgba(120, 16, 10, 0.9)' : 'rgba(120, 58, 6, 0.9)';
    roundRect(ctx, (VIEW.width - w) / 2, 76, w, 34, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 190, 120, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(text, VIEW.width / 2, 99);
    ctx.restore();
    // The threatening rock gets a pulsing ring, so the eye finds it at once.
    if (warning.kind === 'rock') {
      const rx = warning.x - cam.x;
      const ry = warning.y - cam.y;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#ff7a5e';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(rx, ry, warning.radius + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** The survey log: what was found, newest first, top right — the game's memory. */
  function drawLog(state) {
    ctx.save();
    const w = 372;
    const x = VIEW.width - w - 16;
    ctx.fillStyle = 'rgba(8, 13, 26, 0.88)';
    roundRect(ctx, x, 80, w, 246, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 160, 220, 0.55)';
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('SURVEY LOG', x + 16, 106);
    ctx.font = '12.5px system-ui, sans-serif';
    let ly = 128;
    for (const entry of state.log.slice(0, 5)) {
      ctx.fillStyle = '#a8c8f0';
      ctx.fillText(entry.label, x + 16, ly);
      ctx.fillStyle = '#ffffff';
      const words = entry.text.split(' ');
      let line = '';
      for (const word of words) {
        if (ctx.measureText(`${line} ${word}`).width > w - 92 && line) {
          ctx.fillText(line, x + 58, ly);
          ly += 16;
          line = word;
          if (ly > 312) break;
        } else {
          line = line ? `${line} ${word}` : word;
        }
      }
      if (ly <= 312 && line) ctx.fillText(line, x + 58, ly);
      ly += 24;
      if (ly > 312) break;
    }
    ctx.restore();
  }

  /** The nav computer: the frontier ranked by value of information, the critic's
   *  verdict on it, and the macro-action that flies it. Below the instruments,
   *  top left; each row is clickable — one click hands that leg to auto-route. */
  function drawNavPlan(state) {
    const plan = state.plan || [];
    const critic = state.critic;
    const x = 16;
    const y = 144;
    const w = 348;
    const rows = plan.slice(0, 3);
    const h = 32 + rows.length * 40 + 56;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 13, 26, 0.88)';
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 160, 220, 0.55)';
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8fd0ff';
    ctx.font = '700 12.5px system-ui, sans-serif';
    ctx.fillText('NAV COMPUTER · FRONTIER PLAN', x + 16, y + 21);
    uiRects.navRows = [];
    let ry = y + 32;
    rows.forEach((entry, rank) => {
      const isPick = critic && entry.index === critic.pick;
      const auto = state.autopilot && state.autopilot.active && state.autopilot.targetIndex === entry.index;
      if (isPick) {
        ctx.fillStyle = auto ? 'rgba(86, 214, 255, 0.22)' : 'rgba(124, 231, 168, 0.14)';
        roundRect(ctx, x + 8, ry, w - 16, 36, 8);
        ctx.fill();
        ctx.strokeStyle = auto ? 'rgba(86, 214, 255, 0.8)' : 'rgba(124, 231, 168, 0.6)';
        ctx.stroke();
      }
      uiRects.navRows.push({ x: x + 8, y: ry, w: w - 16, h: 36, index: entry.index });
      ctx.fillStyle = isPick ? '#7ce7a8' : '#eaf4ff';
      ctx.font = '700 13px system-ui, sans-serif';
      const tag = entry.note ? ` ★${entry.note}` : '';
      ctx.fillText(`${rank + 1}. ${entry.name}${tag}`, x + 16, ry + 15);
      ctx.fillStyle = '#ffe9a8';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`+${entry.data}◆`, x + w - 16, ry + 15);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#a8c8f0';
      ctx.font = '12px system-ui, sans-serif';
      const belt = entry.cost.belt ? ' · via belt' : '';
      ctx.fillText(`VOI ${entry.voi.toFixed(2)}  ·  ≈${entry.cost.low}–${entry.cost.high} fuel${belt}`, x + 16, ry + 32);
      ry += 40;
    });
    // The critic's verdict, one line, cut with an ellipsis if it runs long —
    // the panel stays slim so the play view breathes.
    if (critic && critic.pick >= 0) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '12.5px system-ui, sans-serif';
      let line = `CRITIC: ${critic.verdict}`;
      const full = line;
      while (line.length > 4 && ctx.measureText(line).width > w - 32) line = line.slice(0, -1);
      if (line.length < full.length) line += '…';
      ctx.fillText(line, x + 16, ry + 10);
      if (critic.warning) {
        ctx.fillStyle = '#ffc46b';
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillText(`⚠ ${critic.warning}`, x + 16, ry + 28);
      }
    }
    ctx.fillStyle = 'rgba(200, 220, 250, 0.9)';
    ctx.font = '12px system-ui, sans-serif';
    const auto = state.autopilot && state.autopilot.active;
    ctx.fillText(
      auto ? 'AUTO-ROUTE flying — G or any thrust key takes over' : 'G auto-route · click a row to fly that leg',
      x + 16, y + h - 12,
    );
    ctx.restore();
  }

  function drawHint(state) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 13, 26, 0.85)';
    const text = state.beacon.active
      ? `⚑ Beacon run: chart ${state.beacon.targetName} within ${Math.ceil(state.beacon.left)}s for the bonus.`
      : state.hint;
    const w = ctx.measureText(text).width + 44;
    ctx.font = '14.5px system-ui, sans-serif';
    roundRect(ctx, (VIEW.width - w) / 2, VIEW.height - 52, w, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, VIEW.width / 2, VIEW.height - 30);
    ctx.fillStyle = 'rgba(200, 220, 250, 0.9)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('WASD / arrows thrust · Shift brake · click a world to lay a course · G auto-route · P pause · M sound', VIEW.width / 2, VIEW.height - 66);
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(7, 11, 22, 0.88)';
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 170, 230, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawTitle(state, best) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 6, 14, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(340, 148, 600, 470);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8fd0ff';
    ctx.font = '700 21px system-ui, sans-serif';
    ctx.fillText('D S V   D R I F T L I N E', 640, 216);
    ctx.fillStyle = '#f4f9ff';
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillText('DRIFTLINE SURVEY', 640, 282);
    ctx.fillStyle = '#cfe2ff';
    ctx.font = '16.5px system-ui, sans-serif';
    ctx.fillText('Chart all eight worlds of the Aurel sector before the clock dies.', 640, 330);
    ctx.fillText('Fuel is spent on every burn — scoop it back from the star’s corona,', 640, 356);
    ctx.fillText('mind the rocks, and let every discovery change your route.', 640, 380);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('Fly to a world · slow down inside its ring · hold still to scan', 640, 428);
    ctx.fillStyle = '#8fd0ff';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('The nav computer ranks every world by value — press G to auto-route it', 640, 404);
    ctx.fillStyle = '#9fc2ee';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('WASD / arrows thrust · Shift brake · click lays a course · G auto-route · P pause · M sound', 640, 458);
    if (best > 0) {
      ctx.fillStyle = '#7ce7a8';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(`Best survey so far: ${best} data`, 640, 492);
    }
    ctx.fillStyle = '#1d5f9e';
    roundRect(ctx, 520, 516, 240, 54, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText('BEGIN SURVEY', 640, 551);
    uiRects.begin = { x: 520, y: 516, w: 240, h: 54 };
    ctx.restore();
  }

  function drawOver(state, best) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 6, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(340, 120, 600, 540);
    ctx.textAlign = 'center';
    ctx.fillStyle = state.won ? '#7ce7a8' : '#ff9a7a';
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText(state.won ? 'SECTOR CHARTED' : 'SURVEY ENDED', 640, 182);
    ctx.fillStyle = '#cfe2ff';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(state.overReason, 640, 216);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText(`${state.data} DATA`, 640, 268);
    ctx.fillStyle = '#eaf4ff';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(`Rank: ${rankFor(state.data)}`, 640, 300);
    ctx.font = '14.5px system-ui, sans-serif';
    ctx.fillStyle = '#cfe2ff';
    ctx.fillText(`Worlds charted: ${state.chartedCount} of ${state.planets.length} · Best: ${Math.max(best, state.data)} data`, 640, 330);
    ctx.textAlign = 'left';
    let ly = 372;
    for (const planet of state.planets) {
      ctx.fillStyle = planet.charted ? '#7ce7a8' : 'rgba(160, 180, 210, 0.6)';
      ctx.fillText(planet.charted ? '✓' : '·', 420, ly);
      ctx.fillStyle = planet.charted ? '#eaf4ff' : 'rgba(190, 205, 230, 0.65)';
      ctx.fillText(planet.charted ? `${planet.name} — ${planet.type} (+${planet.data})` : `${planet.known ? planet.name : 'Unknown contact'} — uncharted`, 448, ly);
      ly += 26;
    }
    ctx.fillStyle = '#1d5f9e';
    roundRect(ctx, 520, 592, 240, 54, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FLY AGAIN', 640, 627);
    uiRects.again = { x: 520, y: 592, w: 240, h: 54 };
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 6, 14, 0.5)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4f9ff';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText('PAUSED', 640, 396);
    ctx.fillStyle = '#cfe2ff';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press P or Enter to fly on.', 640, 432);
    ctx.restore();
  }

  return {
    /** Paint the whole frame for `screen` over the world as it stands. */
    draw(state, screen, best) {
      const cam = camera(state);
      drawBackdrop(state, cam);
      drawStar(state, cam);
      drawCourseLine(state, cam);
      for (const planet of state.planets) drawPlanet(planet, state, cam);
      drawAsteroids(state, cam);
      drawShip(state, cam);
      if (screen !== SCREEN_TITLE) {
        drawInstruments(state);
        drawLog(state);
        if (screen === SCREEN_PLAY) drawNavPlan(state);
        drawEdgeMarkers(state, cam);
        if (screen === SCREEN_PLAY) drawWarning(state, cam);
      }
      if (screen === SCREEN_PLAY) drawHint(state);
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      if (screen === SCREEN_PAUSED) drawPaused();
      if (screen === SCREEN_OVER) drawOver(state, best);
    },
  };
}
