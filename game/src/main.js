// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps, and the renderer paints what is there. Four screens: title, play, paused, ended.
//
// ?seed=N fixes the sector. ?shot=chart|scan|scoop|complete (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.

import { BEST_KEY, STEP } from './config.js';
import { createWorld, dangerWarning, EVENT_CHARTED, EVENT_HIT, EVENT_OVER, EVENT_SCAN } from './world.js';
import { ACTION_AUTO, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, uiRects } from './render.js';
import { stageShot } from './shots.js';
import { planFrontier } from './planner.js';
import { criticReview } from './critic.js';
import { autopilotControl, nextAutopilotTarget } from './autopilot.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** World point of a canvas click, undoing the camera the renderer used last frame. */
function clickToWorld(click, cam) {
  return { x: click.x + cam.x, y: click.y + cam.y };
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let cam = { x: 0, y: 0 };
  // Proximity-warning beeps: only on a fresh danger (or a new kind), at most one
  // beep every 2 s of game time, so a lingering danger never nags.
  let lastWarning = null;
  let lastWarnAt = -10;
  // The critic's verdict is logged only when its pick changes (and at most once
  // every 10 s of game time), so a plan that wavers between two close worlds
  // never spams the survey log.
  let lastCriticPick = -2;
  let lastCriticLogAt = -100;

  function announce(message) {
    status.textContent = message;
  }

  /** Hand the ship one macro-action: fly the leg, scan the world, move on. */
  function engageAutopilot(index) {
    const planet = world.state.planets[index];
    if (!planet || planet.charted) return;
    world.state.autopilot = { active: true, targetIndex: index, status: 'transit' };
    world.state.target = index;
    world.note(`Auto-route engaged — flying to ${planet.name}, then the next world the critic picks.`);
    announce(`Auto-route to ${planet.name}. G or any thrust key takes over.`);
    audio.click();
  }

  /** Give the ship back to the pilot, saying why the macro-action ended. */
  function disengageAutopilot(reason) {
    if (!world.state.autopilot.active) return;
    world.state.autopilot = { active: false, targetIndex: -1, status: '' };
    if (reason) {
      world.note(reason);
      announce(reason);
    }
  }

  /** The macro-action's chain advances: the next world the critic picks. */
  function advanceAutopilot() {
    const next = nextAutopilotTarget(world.state);
    if (next < 0) disengageAutopilot('Auto-route complete — frontier charted.');
    else {
      world.state.autopilot.targetIndex = next;
      world.state.target = next;
      announce(`Auto-route: now flying to ${world.state.planets[next].name}.`);
    }
  }

  /** The nav computer re-ranks the frontier every frame; the critic's pick is
   *  logged when it changes, so the pilot sees the reasoning, not just the rank. */
  function refreshNavComputer() {
    world.state.plan = planFrontier(world.state);
    world.state.critic = criticReview(world.state, world.state.plan);
    const pick = world.state.critic.pick;
    if (pick !== lastCriticPick && world.state.time - lastCriticLogAt > 10) {
      lastCriticPick = pick;
      lastCriticLogAt = world.state.time;
      if (pick >= 0) world.note(`NAV: ${world.state.critic.verdict}`);
    }
  }

  function startSurvey() {
    world.reset();
    accumulator = 0;
    lastWarning = null;
    lastWarnAt = -10;
    lastCriticPick = -2;
    lastCriticLogAt = -100;
    screen = SCREEN_PLAY;
    audio.click();
    announce('Survey begun. Eight worlds to chart.');
  }

  function endSurvey() {
    screen = SCREEN_OVER;
    if (world.state.data > best) {
      best = world.state.data;
      saveBest(best);
    }
    if (!world.state.won) audio.alarm();
    announce(`Survey ended. ${world.state.data} data, ${world.state.chartedCount} worlds charted.`);
  }

  function inside(rect, click) {
    return rect && click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h;
  }

  function handleClicks() {
    for (const click of input.takeClicks()) {
      audio.wake();
      if (screen === SCREEN_TITLE && inside(uiRects.begin, click)) { startSurvey(); continue; }
      if (screen === SCREEN_OVER && inside(uiRects.again, click)) { startSurvey(); continue; }
      if (screen !== SCREEN_PLAY) continue;
      // A click on a NAV plan row engages auto-route to that world.
      let navClicked = false;
      for (const row of uiRects.navRows) {
        if (row && inside(row, click)) { engageAutopilot(row.index); navClicked = true; break; }
      }
      if (navClicked) continue;
      // A click on a world lays a course to it; a click on empty space clears the course.
      const point = clickToWorld(click, cam);
      let found = -1;
      world.state.planets.forEach((planet, index) => {
        if (Math.hypot(point.x - planet.x, point.y - planet.y) < planet.radius + 46) found = index;
      });
      world.state.target = found;
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.wake();
      announce(audio.toggleMute() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_AUTO && screen === SCREEN_PLAY) {
      const auto = world.state.autopilot;
      if (auto.active) disengageAutopilot('Auto-route off — manual control.');
      else {
        const pick = world.state.critic ? world.state.critic.pick : -1;
        if (pick >= 0) engageAutopilot(pick);
        else announce('Frontier clear — nothing left to auto-route to.');
      }
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startSurvey();
    else if (actions & ACTION_RESTART && screen === SCREEN_OVER) startSurvey();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Flying again.');
    }
  }

  function step() {
    const auto = world.state.autopilot;
    let control = { tx: 0, ty: 0, brake: false };
    if (auto.active) {
      // Any thrust key takes the ship back at once: the macro-action never
      // fights the pilot.
      const manual = input.thrust();
      if (manual.tx !== 0 || manual.ty !== 0) {
        disengageAutopilot('Manual control — auto-route off.');
        control = { tx: manual.tx, ty: manual.ty, brake: input.braking() };
      } else {
        const ctrl = autopilotControl(world.state);
        auto.status = ctrl.status;
        control = { tx: ctrl.tx, ty: ctrl.ty, brake: ctrl.brake };
        // The target may already be charted (the ship can scan a world it
        // merely passes): advance the chain instead of idling on it.
        if (ctrl.arrived) advanceAutopilot();
      }
    } else {
      const thrust = input.thrust();
      control = { tx: thrust.tx, ty: thrust.ty, brake: input.braking() };
    }
    const events = world.step(STEP, control);
    // Proximity warning: a beep when a danger first appears (or changes kind).
    const warning = dangerWarning(world.state);
    if (warning && (lastWarning === null || warning.kind !== lastWarning.kind)
      && world.state.time - lastWarnAt > 2) {
      audio.warning();
      lastWarnAt = world.state.time;
    }
    lastWarning = warning;
    if (events & EVENT_SCAN) audio.scanDone();
    if (events & EVENT_CHARTED) {
      audio.discovery();
      const latest = world.state.log[0];
      if (latest) announce(latest.text);
      // The macro-action's chain advances: the next world the critic picks.
      if (world.state.autopilot.active) advanceAutopilot();
    }
    if (events & EVENT_HIT) {
      audio.thud();
      if (world.state.autopilot.active) disengageAutopilot('Rock strike — auto-route off, manual control.');
    }
    if (world.state.autopilot.active && world.state.fuel < 10) {
      disengageAutopilot('Auto-route off — fuel too low to finish the leg.');
    }
    if (events & EVENT_OVER) endSurvey();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleClicks();
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      if (screen === SCREEN_TITLE) {
        // The title idles over a slow drift of the sector, alive behind the panel.
        world.state.time += 1 / 60;
        world.state.ship.x += Math.sin(world.state.time * 0.11) * 0.3;
      }
    }
    // Remember the camera the renderer is about to use, so clicks map back to the world.
    cam = {
      x: Math.max(0, Math.min(3200 - 1280, world.state.ship.x - 640)),
      y: Math.max(0, Math.min(2400 - 800, world.state.ship.y - 400)),
    };
    if (screen === SCREEN_PLAY) refreshNavComputer();
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  canvas.addEventListener('pointerdown', () => audio.wake());
  window.addEventListener('keydown', () => audio.wake());

  announce('Driftline Survey. Press Enter or choose Begin Survey to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
