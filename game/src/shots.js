// The screenshot scenes behind ?shot=start|play|storm|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (chase the next ring, keep clear of the walls and
// steer around storm cells), so the frame is what a short game really looks
// like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { EVENT_COMPLETE, EVENT_OVER, STATUS_COMPLETE, STATUS_OVER } from './world.js';
import { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const STORM_SECONDS = 34;
const END_LIMIT_SECONDS = 600;

/**
 * Steer toward a point in world space: returns {steer, climb} in -1..1.
 * `away` is an optional {x, y, weight} to steer away from (a storm cell).
 */
function steerToward(state, targetX, targetY, away) {
  const plane = state.plane;
  let steer = Math.max(-1, Math.min(1, (targetX - plane.x) * 0.16));
  let climb = Math.max(-1, Math.min(1, (targetY - plane.y) * 0.22));
  const centre = state.terrain.centerX(state.z);
  const half = state.terrain.halfWidth(state.z);
  // Wall avoidance wins over the ring line when the jet nears a wall.
  if (plane.x < centre - half + 7) steer = Math.max(steer, 0.8);
  if (plane.x > centre + half - 7) steer = Math.min(steer, -0.8);
  if (plane.y < 4.5) climb = Math.max(climb, 0.7);
  if (away) {
    steer += away.weight * (plane.x < away.x ? -1 : 1);
    climb += away.weight * (plane.y < away.y ? -0.7 : 0.7);
    steer = Math.max(-1, Math.min(1, steer));
    climb = Math.max(-1, Math.min(1, climb));
  }
  return { steer, climb };
}

/** The autopilot's controls for one step: chase the next ring, dodge storms. */
function autopilot(state) {
  const ring = state.nextRing;
  const targetX = ring ? ring.x : state.terrain.centerX(state.z);
  const targetY = ring ? ring.y : 12;
  let away = null;
  for (const cell of state.storms) {
    if (!cell.active) continue;
    const dz = cell.z - state.z;
    if (dz > 0 && dz < 260) {
      const dx = Math.abs(state.plane.x - cell.x);
      const dy = Math.abs(state.plane.y - cell.y);
      if (dx < 14 && dy < 12) {
        away = { x: cell.x, y: cell.y, weight: 0.9 };
        break;
      }
    }
  }
  const { steer, climb } = steerToward(state, targetX, targetY, away);
  return {
    steer,
    climb,
    throttleUp: state.plane.throttle < 0.85,
    throttleDown: false,
  };
}

/**
 * Set `world` to the named scene (start, play, storm or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name === 'storm') {
    world.reset(2);
    for (let index = 0; index < STORM_SECONDS / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state), false) & (EVENT_COMPLETE | EVENT_OVER)) break;
    }
    const over = world.state.status === STATUS_OVER;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    world.reset(0);
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state), false) & (EVENT_COMPLETE | EVENT_OVER)) break;
    }
    const done = world.state.status === STATUS_COMPLETE;
    return { screen: done ? SCREEN_COMPLETE : SCREEN_OVER, best: world.state.score };
  }
  if (name === 'play') {
    world.reset(0);
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state), false) & (EVENT_COMPLETE | EVENT_OVER)) break;
    }
    const over = world.state.status === STATUS_OVER;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  // Start: the title screen over a slow attract flight down the canyon.
  world.reset(0);
  world.state.demo = true;
  for (let index = 0; index < START_SECONDS / STEP; index += 1) {
    world.step(STEP, autopilot(world.state), true);
  }
  // Raise the camera for the title frame so more sky shows above the walls.
  world.state.camY = 22;
  return { screen: SCREEN_TITLE, best: 0 };
}
