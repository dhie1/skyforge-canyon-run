// The ring course and the storm cells. Rings are laid along the canyon on a
// clamped random walk, so each one is reachable from the last; storm cells
// are scattered clear of the rings. A ring is live until the jet passes its
// z: crossing inside its radius scores, crossing outside it misses it.

import { RING } from './config.js';

export const RING_STATE_PENDING = 0;
export const RING_STATE_HIT = 1;
export const RING_STATE_MISSED = 2;

/**
 * Build the course for a mission. `terrain` supplies centerX/halfWidth,
 * `random` is the seeded stream. Returns { rings, storms, finishZ }.
 */
export function buildCourse(mission, terrain, random) {
  const rings = [];
  let rx = terrain.centerX(RING.firstZ);
  let ry = 12;
  for (let i = 0; i < mission.rings; i += 1) {
    const z = RING.firstZ + i * RING.spacing;
    const centre = terrain.centerX(z);
    const half = terrain.halfWidth(z);
    // Random walk, clamped so the next ring is always reachable from this one.
    rx += (random() - 0.5) * 22;
    rx = Math.max(centre - half + 8, Math.min(centre + half - 8, rx));
    ry += (random() - 0.5) * 14;
    ry = Math.max(5, Math.min(30, ry));
    rings.push({ x: rx, y: ry, z, state: RING_STATE_PENDING });
  }

  const storms = [];
  for (let i = 0; i < mission.storms; i += 1) {
    // Keep cells away from rings so a ring is never hidden inside a storm.
    const z = 900 + random() * (mission.course - 1600);
    let nearRing = false;
    for (const ring of rings) {
      if (Math.abs(ring.z - z) < 90) {
        nearRing = true;
        break;
      }
    }
    if (nearRing) continue;
    const centre = terrain.centerX(z);
    const half = terrain.halfWidth(z);
    storms.push({
      x: centre + (random() - 0.5) * (half - 6) * 2,
      y: 6 + random() * 24,
      z,
      r: 5 + random() * 3.5,
      spin: random() * Math.PI * 2,
      active: true,
    });
  }

  return { rings, storms, finishZ: mission.course };
}

/** The next ring still to fly through, or null when the course is done. */
export function nextRing(rings) {
  for (let i = 0; i < rings.length; i += 1) {
    if (rings[i].state === RING_STATE_PENDING) return rings[i];
  }
  return null;
}

/** How many rings have been hit. */
export function ringsHit(rings) {
  let hit = 0;
  for (const ring of rings) if (ring.state === RING_STATE_HIT) hit += 1;
  return hit;
}
