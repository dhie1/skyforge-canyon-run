// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. The scene is painted back to front: sky,
// sun and clouds, far mesas, the canyon in segments, the finish arch, rings
// and storm cells, the jet, then the HUD or a panel for the screen.

import { FIELD, FONT, MISSIONS, PALETTE, SEGMENT_LENGTH } from './config.js';
import { project, segmentRange } from './terrain.js';
import { drawJet } from './plane.js';
import { createHud } from './hud.js';
import { RING_STATE_HIT, RING_STATE_MISSED, RING_STATE_PENDING } from './rings.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const hud = createHud();
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    ctx.font = fonts.get(size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline || 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function drawSky(state, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.horizonY + 40);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.horizonY + 40);

    // Low sun, right of centre, with a soft glow.
    const sunX = 980;
    const sunY = 168;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
    glow.addColorStop(0, PALETTE.sunGlow);
    glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 150, sunY - 150, 300, 300);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();

    // Drifting clouds, projected like everything else in the world.
    const cam = { x: state.camX, y: state.camY, z: state.z };
    for (const cloud of state.clouds) {
      const p = project(cloud.x, cloud.y, cloud.z, cam);
      if (!p || p.y > FIELD.horizonY + 10) continue;
      const drift = Math.sin(time * 0.1 + cloud.z * 0.01) * 6;
      const r = Math.max(4, cloud.size * p.scale);
      ctx.fillStyle = PALETTE.cloudShadow;
      ctx.beginPath();
      ctx.ellipse(p.x + drift, p.y + r * 0.18, r, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.cloud;
      ctx.beginPath();
      ctx.ellipse(p.x + drift, p.y, r, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(p.x + drift - r * 0.5, p.y + r * 0.06, r * 0.55, r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(p.x + drift + r * 0.5, p.y + r * 0.06, r * 0.55, r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMesas(state) {
    // Far ridge silhouettes on the horizon, sampled from the canyon's own
    // centreline far ahead so the ridge follows the canyon's bends.
    ctx.fillStyle = PALETTE.mesaFar;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.horizonY + 2);
    for (let sx = 0; sx <= FIELD.width; sx += 32) {
      const worldX = state.camX + (sx - FIELD.width / 2) * 2.4;
      const farZ = state.z + 2600 + Math.sin(sx * 0.01) * 500;
      const h = 26 + 30 * Math.abs(Math.sin(farZ * 0.0011 + worldX * 0.004));
      ctx.lineTo(sx, FIELD.horizonY - h);
    }
    ctx.lineTo(FIELD.width, FIELD.horizonY + 2);
    ctx.closePath();
    ctx.fill();
  }

  function quad(a, b, c, d) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
  }

  function drawCanyon(state) {
    const terrain = state.terrain;
    const cam = { x: state.camX, y: state.camY, z: state.z };
    const segments = segmentRange(state.z);
    // Far to near, so nearer rock overdraws farther rock.
    for (let i = 0; i < segments.length; i += 1) {
      const zFar = segments[i];
      // Clamp the near edge in front of the camera so the closest floor strip
      // is drawn instead of leaving a gap under the jet.
      const zNear = Math.max(zFar - SEGMENT_LENGTH, state.z + 3);
      const cFar = terrain.centerX(zFar);
      const cNear = terrain.centerX(zNear);
      const wFar = terrain.halfWidth(zFar);
      const wNear = terrain.halfWidth(zNear);
      const hFar = terrain.wallHeight(zFar);
      const hNear = terrain.wallHeight(zNear);
      const fl = project(cFar - wFar, 0, zFar, cam);
      const fr = project(cFar + wFar, 0, zFar, cam);
      const nl = project(cNear - wNear, 0, zNear, cam);
      const nr = project(cNear + wNear, 0, zNear, cam);
      if (!fl || !fr || !nl || !nr) continue;
      const depth = Math.max(0, Math.min(1, 1 - (zFar - state.z) / 1400));
      const alt = i % 2 === 0;

      // Canyon floor.
      ctx.fillStyle = alt ? PALETTE.floorLight : PALETTE.floor;
      if (depth < 0.25) ctx.fillStyle = PALETTE.floorDark;
      quad(nl, nr, fr, fl);

      // Left wall, rising from the floor edge — near-vertical, so the canyon
      // reads as cliffs rather than ramps.
      const flTop = project(cFar - wFar - 3, hFar, zFar, cam);
      const nlTop = project(cNear - wNear - 3, hNear, zNear, cam);
      if (flTop && nlTop) {
        ctx.fillStyle = depth < 0.3 ? PALETTE.rockDark : PALETTE.rock;
        quad(nl, nlTop, flTop, fl);
        // A strata line across the wall.
        ctx.strokeStyle = PALETTE.rockStrata;
        ctx.lineWidth = Math.max(1, 2 * depth);
        ctx.beginPath();
        ctx.moveTo((nl.x + nlTop.x) / 2, (nl.y + nlTop.y) / 2);
        ctx.lineTo((fl.x + flTop.x) / 2, (fl.y + flTop.y) / 2);
        ctx.stroke();
      }

      // Right wall.
      const frTop = project(cFar + wFar + 3, hFar, zFar, cam);
      const nrTop = project(cNear + wNear + 3, hNear, zNear, cam);
      if (frTop && nrTop) {
        ctx.fillStyle = depth < 0.3 ? PALETTE.rockDark : PALETTE.rockLight;
        quad(nr, fr, frTop, nrTop);
        ctx.strokeStyle = PALETTE.rockStrata;
        ctx.lineWidth = Math.max(1, 2 * depth);
        ctx.beginPath();
        ctx.moveTo((nr.x + nrTop.x) / 2, (nr.y + nrTop.y) / 2);
        ctx.lineTo((fr.x + frTop.x) / 2, (fr.y + frTop.y) / 2);
        ctx.stroke();
      }
    }
  }

  function drawFinishArch(state) {
    const mission = MISSIONS[state.mission];
    if (mission.id !== 'sprint') return;
    const cam = { x: state.camX, y: state.camY, z: state.z };
    const centre = state.terrain.centerX(state.finishZ);
    const half = state.terrain.halfWidth(state.finishZ);
    const left = project(centre - half + 2, 0, state.finishZ, cam);
    const right = project(centre + half - 2, 0, state.finishZ, cam);
    const topL = project(centre - half + 2, 26, state.finishZ, cam);
    const topR = project(centre + half - 2, 26, state.finishZ, cam);
    if (!left || !right || !topL || !topR) return;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(left.x, topL.y, right.x - left.x, 10);
    ctx.fillStyle = '#f2f2f2';
    const checks = 10;
    for (let i = 0; i < checks; i += 1) {
      if (i % 2 === 0) continue;
      const x = left.x + ((right.x - left.x) * i) / checks;
      ctx.fillRect(x, topL.y, (right.x - left.x) / checks, 10);
    }
    ctx.strokeStyle = PALETTE.amber;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(topL.x, topL.y);
    ctx.moveTo(right.x, right.y);
    ctx.lineTo(topR.x, topR.y);
    ctx.stroke();
    text('FINISH', (left.x + right.x) / 2, topL.y - 12, 22, PALETTE.amber, 'center');
  }

  function drawRings(state, time) {
    const cam = { x: state.camX, y: state.camY, z: state.z };
    const rings = state.rings;
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const ring = rings[i];
      if (ring.state === RING_STATE_HIT) continue;
      const p = project(ring.x, ring.y, ring.z, cam);
      if (!p) continue;
      const isNext = state.nextRing === ring;
      const radius = Math.max(2, 6.5 * p.scale);
      const pulse = isNext ? 1 + 0.12 * Math.sin(time * 5) : 1;
      const r = radius * pulse;
      ctx.save();
      ctx.globalAlpha = ring.state === RING_STATE_MISSED ? 0.35 : isNext ? 1 : 0.8;
      // Glow.
      ctx.strokeStyle = isNext ? 'rgba(255, 211, 77, 0.35)' : 'rgba(55, 242, 255, 0.25)';
      ctx.lineWidth = Math.max(2, r * 0.28);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
      // Main ring.
      ctx.strokeStyle = ring.state === RING_STATE_MISSED ? PALETTE.ringMissed : isNext ? PALETTE.ringNext : PALETTE.ring;
      ctx.lineWidth = Math.max(1.5, r * 0.12);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
      // Rotating arc dashes on the next ring.
      if (isNext) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.5, r * 0.1);
        const a0 = time * 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, a0, a0 + Math.PI * 0.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, a0 + Math.PI, a0 + Math.PI * 1.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawStorms(state, time) {
    const cam = { x: state.camX, y: state.camY, z: state.z };
    for (const cell of state.storms) {
      if (!cell.active) continue;
      const p = project(cell.x, cell.y, cell.z, cam);
      if (!p) continue;
      const r = Math.max(3, cell.r * p.scale);
      const spin = cell.spin + time * 0.9;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = PALETTE.storm;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      // Swirling arms.
      ctx.strokeStyle = PALETTE.stormEdge;
      ctx.lineWidth = Math.max(1.5, r * 0.14);
      for (let arm = 0; arm < 3; arm += 1) {
        const a0 = spin + (arm * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.62, a0, a0 + Math.PI * 0.9);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.stormCore;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      // Occasional lightning fork inside the cell.
      if (Math.sin(time * 2.3 + cell.z) > 0.86) {
        ctx.strokeStyle = '#e8d8ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x - r * 0.4, p.y - r * 0.5);
        ctx.lineTo(p.x, p.y);
        ctx.lineTo(p.x + r * 0.35, p.y + r * 0.45);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawSpeedLines(state) {
    const speed01 = (state.plane.speed - 45) / 115;
    if (speed01 < 0.45) return;
    const alpha = (speed01 - 0.45) * 0.5;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 2;
    const cx = FIELD.width / 2;
    const cy = FIELD.horizonY + 120;
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2 + state.time * 0.4;
      const r0 = 260 + ((i * 53) % 120);
      const r1 = r0 + 60 + speed01 * 90;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0 * 0.6);
      ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1 * 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRunway(state) {
    // Title screen: the jet sits on a runway strip running away to the
    // horizon, drawn with the same camera as the scene so it lines up.
    const cam = { x: state.camX, y: state.camY, z: state.z };
    const centre = state.terrain.centerX(state.z + 400);
    const a = project(centre - 9, 0, state.z + 60, cam);
    const b = project(centre + 9, 0, state.z + 60, cam);
    const c = project(centre - 5, 0, state.z + 700, cam);
    const d = project(centre + 5, 0, state.z + 700, cam);
    if (!a || !b || !c || !d) return;
    ctx.fillStyle = '#232838';
    quad(a, b, d, c);
    ctx.strokeStyle = 'rgba(255, 211, 77, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(c.x, c.y);
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.amber;
    ctx.setLineDash([14, 18]);
    ctx.beginPath();
    const m1 = project(centre, 0, state.z + 60, cam);
    const m2 = project(centre, 0, state.z + 700, cam);
    if (m1 && m2) {
      ctx.moveTo(m1.x, m1.y);
      ctx.lineTo(m2.x, m2.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, PANEL.width, height);
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, PANEL.width - 1, height - 1);
    text(title, FIELD.width / 2, y + 74, 44, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 22, PALETTE.amber, 'center');
  }

  function drawTitle(state, best) {
    const lines = [
      'Pilot a jet down a procedurally carved canyon.',
      'Thread the glowing rings. Mind your fuel and hull.',
      '',
      '1  Ring Run — 12 rings, +100 pts each',
      '2  Canyon Sprint — race the clock to the finish arch',
      '3  Storm Ridge — dodge the storm cells and survive',
      '',
      best > 0 ? bestLabel(best) : 'No flights logged yet — make this one count.',
    ];
    drawPanel('SKYFORGE CANYON RUN', lines, 'Press 1, 2 or 3 to pick a mission — Space to fly');
  }

  function drawComplete(state, best) {
    const mission = MISSIONS[state.mission];
    const lines = [
      `${mission.name} complete.`,
      finalLabel(state.score),
      `Rings ${state.ringsHit} of ${mission.rings}`,
      `Time ${hud.formatTime(state.time)}   Hull ${Math.round(state.hull)}%`,
      bestLabel(best),
    ];
    drawPanel('MISSION COMPLETE', lines, 'Press Space or click to fly again');
  }

  function drawOver(state, best) {
    const lines = [
      state.overReason || 'The canyon wins this time.',
      finalLabel(state.score),
      `Rings ${state.ringsHit} of ${MISSIONS[state.mission].rings}`,
      bestLabel(best),
    ];
    drawPanel('GAME OVER', lines, 'Press Space or click to try again');
  }

  /** Paint one frame: the scene, then the HUD or a panel for the screen. */
  function draw(state, screen, best, time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawSky(state, time);
    // Base ground below the horizon, so any gap between the nearest canyon
    // segments reads as shadowed rock instead of empty backdrop.
    ctx.fillStyle = PALETTE.floorDark;
    ctx.fillRect(0, FIELD.horizonY, FIELD.width, FIELD.height - FIELD.horizonY);
    drawMesas(state);
    drawCanyon(state);
    drawFinishArch(state);
    drawRings(state, time);
    drawStorms(state, time);
    drawSpeedLines(state);

    const jetX = FIELD.width / 2;
    if (screen === SCREEN_TITLE) {
      // Title: runway, then the panel, then the jet in front of the panel's
      // foot so the jet on its runway is visible, not hidden behind the text.
      drawRunway(state);
      drawTitle(state, best);
      drawJet(ctx, jetX, 648, state.plane, time, 1.05);
      return;
    }
    drawJet(ctx, jetX, 545, state.plane, time, 1);
    hud.draw(ctx, state);
    if (state.crashFlash > 0) {
      ctx.fillStyle = `rgba(255, 60, 40, ${(state.crashFlash * 0.5).toFixed(3)})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The canyon will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_COMPLETE) {
      drawComplete(state, best);
    } else if (screen === SCREEN_OVER) {
      drawOver(state, best);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
