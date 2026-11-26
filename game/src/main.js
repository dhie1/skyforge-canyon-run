// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, mission complete and game over. Missions are picked on the
// title screen with keys 1, 2 or 3.
//
// ?seed=N fixes the canyon, the ring course and the storm cells.
// ?shot=start|play|storm|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, MISSIONS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_COMPLETE, EVENT_CRASH, EVENT_OVER, EVENT_RING, EVENT_STORM, STATUS_COMPLETE, STATUS_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_MISSION_1, ACTION_MISSION_2, ACTION_MISSION_3, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.state.time);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let selectedMission = 0;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each ring.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset(selectedMission);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing ${MISSIONS[selectedMission].name}.`);
  }

  function finishGame() {
    if (world.state.status === STATUS_COMPLETE) {
      screen = SCREEN_COMPLETE;
      audio.fanfare();
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
      announce(`Mission complete. Score ${world.state.score}. Best ${best}.`);
    } else if (world.state.status === STATUS_OVER) {
      screen = SCREEN_OVER;
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
      announce(`Game over. ${world.state.overReason}. Score ${world.state.score}. Best ${best}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MISSION_1 && screen === SCREEN_TITLE) {
      selectedMission = 0;
      announce(`Mission selected: ${MISSIONS[0].name}.`);
    } else if (actions & ACTION_MISSION_2 && screen === SCREEN_TITLE) {
      selectedMission = 1;
      announce(`Mission selected: ${MISSIONS[1].name}.`);
    } else if (actions & ACTION_MISSION_3 && screen === SCREEN_TITLE) {
      selectedMission = 2;
      announce(`Mission selected: ${MISSIONS[2].name}.`);
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_COMPLETE)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the canyon drifts by behind the title panel.
      world.state.demo = true;
      const ring = world.state.nextRing;
      const targetX = ring ? ring.x : world.state.terrain.centerX(world.state.z);
      const targetY = ring ? ring.y : 12;
      const steer = Math.max(-1, Math.min(1, (targetX - world.state.plane.x) * 0.12));
      const climb = Math.max(-1, Math.min(1, (targetY - world.state.plane.y) * 0.15));
      world.step(STEP, { steer, climb, throttleUp: world.state.plane.throttle < 0.6, throttleDown: false }, true);
      return;
    }
    const controls = {
      steer: input.steer(),
      climb: input.climb(),
      throttleUp: input.throttleUp(),
      throttleDown: input.throttleDown(),
    };
    const events = world.step(STEP, controls, false);
    if (events & EVENT_RING) {
      audio.chime();
      announce(`Ring ${world.state.ringsHit} of ${MISSIONS[world.state.mission].rings}. Score ${world.state.score}.`);
    } else if (events & EVENT_STORM) {
      audio.thud();
      announce(`Storm hit. Hull ${Math.round(world.state.hull)}.`);
    } else if (events & EVENT_CRASH) {
      audio.thud();
      announce(`${world.state.overReason || 'Crash'}. Hull ${Math.round(world.state.hull)}.`);
    }
    if (events & (EVENT_COMPLETE | EVENT_OVER)) finishGame();
    const speed01 = (world.state.plane.speed - 45) / 115;
    audio.setEngine(world.state.plane.throttle, Math.max(0, Math.min(1, speed01)));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    input.tick(dt);
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.state.time);
  }

  // Leaving the tab pauses a running game rather than letting the canyon fly by unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  // First gesture anywhere unlocks the synthesised audio.
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  announce('Skyforge Canyon Run. Press 1, 2 or 3 to pick a mission, then Space or click to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
