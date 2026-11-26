// The canyon itself: a winding corridor carved by seeded sine noise, plus the
// pseudo-3D projection that turns world points into screen points. The canyon
// is a function of forward distance z only, so the same z always gives the
// same walls, rings and storm cells for a given seed.
//
// World axes: x is lateral (0 is the canyon centreline), y is altitude above
// the canyon floor, z is forward distance along the course. The camera sits a
// little behind and above the jet and follows its x and y smoothly.

import { FIELD, FOCAL, SEGMENT_LENGTH, VIEW_DISTANCE } from './config.js';

/** Build the canyon shape from one seeded random stream. */
export function createTerrain(random) {
  const p1 = random() * Math.PI * 2;
  const p2 = random() * Math.PI * 2;
  const p3 = random() * Math.PI * 2;
  const p4 = random() * Math.PI * 2;
  const p5 = random() * Math.PI * 2;
  const p6 = random() * Math.PI * 2;
  const p7 = random() * Math.PI * 2;

  /** Lateral offset of the canyon centreline at forward distance z. */
  function centerX(z) {
    return (
      15 * Math.sin(z * 0.00021 + p1) +
      9 * Math.sin(z * 0.00053 + p2) +
      4.5 * Math.sin(z * 0.0013 + p3)
    );
  }

  /** Half the canyon floor width at z (16 to 33 world units). */
  function halfWidth(z) {
    const w = 24 + 6 * Math.sin(z * 0.0004 + p4) + 3 * Math.sin(z * 0.0011 + p5);
    return Math.max(16, Math.min(33, w));
  }

  /** Height of the canyon walls at z (13 to 40 world units). */
  function wallHeight(z) {
    const h = 26 + 9 * Math.sin(z * 0.0003 + p6) + 5 * Math.sin(z * 0.0009 + p7);
    return Math.max(13, Math.min(40, h));
  }

  /** Slope of the centreline at z, for heading and banking the world feel. */
  function centerSlope(z) {
    return (centerX(z + 30) - centerX(z - 30)) / 60;
  }

  /** 0..1 shading variation along the course, for alternating floor segments. */
  function shade(z) {
    return 0.5 + 0.5 * Math.sin(z * 0.004 + p5);
  }

  return { centerX, halfWidth, wallHeight, centerSlope, shade };
}

/**
 * Project a world point into screen space. `cam` is {x, y, z}. Returns null
 * when the point is behind the camera or too close to draw. Screen y grows
 * downwards; world y grows upwards.
 */
export function project(x, y, z, cam) {
  const dz = z - cam.z;
  if (dz < 2) return null;
  const scale = FOCAL / dz;
  return {
    x: FIELD.width / 2 + (x - cam.x) * scale,
    y: FIELD.horizonY - (y - cam.y) * scale,
    scale,
    dz,
  };
}

/** The z values of the canyon segments to draw this frame, far to near. */
export function segmentRange(camZ) {
  const first = Math.floor(camZ / SEGMENT_LENGTH) * SEGMENT_LENGTH;
  const segments = [];
  for (let z = first + VIEW_DISTANCE; z > camZ + SEGMENT_LENGTH * 0.4; z -= SEGMENT_LENGTH) {
    segments.push(z);
  }
  return segments;
}
