// The game's rules and state, with no drawing and no browser in it: the jet,
// the ring course, the storm cells, fuel, hull, score, missions and crashes.
// step() advances one fixed step and returns what happened as bit flags, so
// the caller can react (sounds, announcements) without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.

import { COURSE, FUEL, HULL, MISSIONS, PLANE, RING } from './config.js';
import { createRandom } from './random.js';
import { createTerrain } from './terrain.js';
import { createPlane, stepPlane } from './plane.js';
import { buildCourse, nextRing, ringsHit, RING_STATE_HIT, RING_STATE_MISSED } from './rings.js';

export const EVENT_RING = 1;
export const EVENT_CRASH = 2;
export const EVENT_OVER = 4;
export const EVENT_COMPLETE = 8;
export const EVENT_STORM = 16;

export const STATUS_FLYING = 'flying';
export const STATUS_COMPLETE = 'complete';
export const STATUS_OVER = 'over';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createWorld(random) {
  const terrain = createTerrain(random);
  const plane = createPlane();
  // Clouds are placed once per world, along the whole course.
  const clouds = [];
  for (let i = 0; i < 26; i += 1) {
    clouds.push({
      x: (random() - 0.5) * 420,
      y: 34 + random() * 42,
      z: random() * 11000,
      size: 34 + random() * 60,
    });
  }

  const state = {
    mission: 0,
    status: STATUS_FLYING,
    overReason: '',
    z: 0,
    prevZ: 0,
    time: 0,
    timeLeft: 0,
    score: 0,
    fuel: FUEL.start,
    hull: HULL.start,
    ringsHit: 0,
    rings: [],
    storms: [],
    finishZ: COURSE.rings,
    nextRing: null,
    plane,
    terrain,
    clouds,
    camX: 0,
    camY: 10,
    demo: false,
    crashFlash: 0,
  };

  function reset(missionIndex) {
    const mission = MISSIONS[missionIndex] || MISSIONS[0];
    // Fresh course from a new seeded stream: the same seed always rebuilds
    // the same canyon, rings and storms.
    const courseRandom = createRandom(0x5eed + missionIndex * 7919);
    const course = buildCourse(mission, terrain, courseRandom);
    state.mission = missionIndex;
    state.status = STATUS_FLYING;
    state.overReason = '';
    state.z = 0;
    state.prevZ = 0;
    state.time = 0;
    state.timeLeft = mission.timeLimit;
    state.score = 0;
    state.fuel = FUEL.start;
    state.hull = HULL.start;
    state.ringsHit = 0;
    state.rings = course.rings;
    state.storms = course.storms;
    state.finishZ = course.finishZ;
    state.nextRing = nextRing(course.rings);
    state.crashFlash = 0;
    state.demo = false;
    plane.x = terrain.centerX(0);
    plane.y = 8;
    plane.vx = 0;
    plane.vy = 0;
    plane.throttle = PLANE.cruiseThrottle;
    plane.speed = 45 + PLANE.cruiseThrottle * 115;
    plane.heading = 0;
    plane.bank = 0;
    plane.invulnerable = 0;
    state.camX = plane.x;
    state.camY = plane.y + 4;
  }

  function crash(message) {
    state.hull -= HULL.wallDamage;
    state.crashFlash = 0.5;
    // Respawn at the last ring passed (or a little behind the crash point).
    let backZ = Math.max(0, state.z - 260);
    let backX = terrain.centerX(backZ);
    let backY = 10;
    for (let i = state.rings.length - 1; i >= 0; i -= 1) {
      const ring = state.rings[i];
      if (ring.state === RING_STATE_HIT) {
        backZ = ring.z;
        backX = ring.x;
        backY = ring.y;
        break;
      }
    }
    state.z = backZ;
    state.prevZ = backZ;
    plane.x = backX;
    plane.y = backY;
    plane.vx = 0;
    plane.vy = 0;
    plane.speed = 45 + plane.throttle * 115;
    plane.invulnerable = PLANE.invulnerable;
    state.camX = plane.x;
    state.camY = plane.y + 4;
    if (state.hull <= 0) {
      state.hull = 0;
      state.status = STATUS_OVER;
      state.overReason = message;
      return EVENT_CRASH | EVENT_OVER;
    }
    return EVENT_CRASH;
  }

  function complete() {
    state.status = STATUS_COMPLETE;
    const mission = MISSIONS[state.mission];
    if (mission.id === 'sprint') state.score += Math.round(state.timeLeft) * 10;
    if (mission.id === 'storm') state.score += Math.round(state.hull) * 5;
    return EVENT_COMPLETE;
  }

  function gameOver(reason) {
    state.status = STATUS_OVER;
    state.overReason = reason;
    return EVENT_OVER;
  }

  /**
   * One fixed step. `controls` is {steer, climb, throttleUp, throttleDown}.
   * With `harmless` set (the title screen's backdrop) the jet flies but
   * nothing scores, nothing damages it and fuel never runs out.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    if (state.status !== STATUS_FLYING) return events;
    state.time += dt;
    state.prevZ = state.z;

    const bounds = { centerX: terrain.centerX(state.z), halfWidth: terrain.halfWidth(state.z) };
    stepPlane(plane, dt, controls, bounds);
    state.z += plane.speed * dt;

    if (!harmless) {
      state.fuel -= (FUEL.drainBase + plane.throttle * FUEL.drainPerThrottle) * dt;
      if (state.fuel <= 0) {
        state.fuel = 0;
        return gameOver('Out of fuel');
      }
    }

    // Rings: crossing a ring's z inside its radius scores; outside it misses.
    const mission = MISSIONS[state.mission];
    for (let i = 0; i < state.rings.length; i += 1) {
      const ring = state.rings[i];
      if (ring.state !== 0) continue;
      if (state.prevZ < ring.z && state.z >= ring.z) {
        const dx = plane.x - ring.x;
        const dy = plane.y - ring.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= RING.radius + 1.5) {
          ring.state = RING_STATE_HIT;
          state.ringsHit = ringsHit(state.rings);
          if (!harmless) {
            state.score += mission.id === 'sprint' ? RING.sprintPoints : RING.points;
            state.fuel = Math.min(100, state.fuel + FUEL.ringBonus);
            if (mission.id === 'sprint') state.timeLeft += RING.sprintTimeBonus;
            events |= EVENT_RING;
          }
          state.nextRing = nextRing(state.rings);
        } else {
          ring.state = RING_STATE_MISSED;
          state.nextRing = nextRing(state.rings);
        }
      }
    }

    // Storm cells: flying into one costs hull and destroys the cell.
    if (plane.invulnerable === 0) {
      for (let i = 0; i < state.storms.length; i += 1) {
        const cell = state.storms[i];
        if (!cell.active) continue;
        const dz = cell.z - state.z;
        if (dz < -8 || dz > 8) continue;
        const dx = plane.x - cell.x;
        const dy = plane.y - cell.y;
        if (Math.sqrt(dx * dx + dy * dy) < cell.r + 2) {
          cell.active = false;
          if (!harmless) {
            state.hull -= HULL.stormDamage;
            plane.invulnerable = 1.2;
            state.crashFlash = 0.4;
            events |= EVENT_STORM;
            if (state.hull <= 0) {
              state.hull = 0;
              state.status = STATUS_OVER;
              state.overReason = 'Torn apart by the storm';
              return events | EVENT_OVER;
            }
          }
        }
      }
    }

    // Ground and canyon walls.
    if (plane.invulnerable === 0 && !harmless) {
      const centre = terrain.centerX(state.z);
      const half = terrain.halfWidth(state.z);
      if (plane.y <= PLANE.minAlt) {
        events |= crash('Clipped the canyon floor');
      } else if (Math.abs(plane.x - centre) > half - 1.2) {
        events |= crash('Slammed into the canyon wall');
      }
      if (events & EVENT_OVER) return events;
    }

    // Mission end conditions.
    if (!harmless) {
      if (mission.id === 'rings' && state.ringsHit >= mission.rings) {
        return events | complete();
      }
      if (mission.id === 'sprint') {
        state.timeLeft -= dt;
        if (state.timeLeft <= 0) {
          state.timeLeft = 0;
          return events | gameOver('Time ran out');
        }
        if (state.z >= state.finishZ) return events | complete();
      }
      if (mission.id === 'storm' && state.z >= state.finishZ) {
        return events | complete();
      }
    }

    // In the title backdrop the course loops so the canyon never ends.
    if (harmless && state.z >= state.finishZ) {
      reset(state.mission);
      state.demo = true;
    }

    // Camera follows the jet, smoothed.
    state.camX += (plane.x - state.camX) * Math.min(1, 4.5 * dt);
    state.camY += (plane.y + 4 - state.camY) * Math.min(1, 3.5 * dt);
    if (state.crashFlash > 0) state.crashFlash = Math.max(0, state.crashFlash - dt);
    return events;
  }

  reset(0);
  return { state, reset, step, terrain };
}
