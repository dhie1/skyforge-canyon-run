// The HUD: lit instruments drawn on the canvas — speed, altitude, a heading
// compass strip, throttle, fuel and hull gauges, score, rings, mission timer
// and mission name. Numbers are rebuilt only when they change, so a frame
// allocates nothing.

import { FIELD, FONT, MISSIONS, PALETTE } from './config.js';

function cachedLabel(prefix, suffix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next + suffix;
    }
    return text;
  };
}

const COMPASS_POINTS = [
  ['N', 0],
  ['NE', 45],
  ['E', 90],
  ['SE', 135],
  ['S', 180],
  ['SW', 225],
  ['W', 270],
  ['NW', 315],
];

export function createHud() {
  const speedLabel = cachedLabel('', ' kt');
  const altLabel = cachedLabel('', ' ft');
  const scoreLabel = cachedLabel('SCORE ', '');
  const ringsLabel = cachedLabel('RINGS ', '');
  const timeLabel = cachedLabel('', '');

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function bar(ctx, x, y, w, h, frac, color, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  }

  function text(ctx, value, x, y, size, color, align, baseline) {
    ctx.font = `${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline || 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function drawCompass(ctx, heading, cx, y, width) {
    // Heading 0 is straight down the canyon; the strip slides with it.
    const degPerPx = 0.55;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - width / 2, y - 16, width, 34);
    ctx.clip();
    for (let d = -180; d <= 180; d += 15) {
      const rel = ((d - heading + 540) % 360) - 180;
      const px = cx + rel / degPerPx;
      if (px < cx - width / 2 - 10 || px > cx + width / 2 + 10) continue;
      const major = d % 45 === 0;
      ctx.strokeStyle = major ? PALETTE.text : PALETTE.muted;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(px, y + 14);
      ctx.lineTo(px, y + (major ? 2 : 8));
      ctx.stroke();
      if (major) {
        let name = '';
        for (const [label, deg] of COMPASS_POINTS) {
          if (((d % 360) + 360) % 360 === deg) name = label;
        }
        text(ctx, name || String(((d % 360) + 360) % 360), px, y - 2, 13, PALETTE.text, 'center', 'alphabetic');
      }
    }
    ctx.restore();
    // Centre caret.
    ctx.fillStyle = PALETTE.amber;
    ctx.beginPath();
    ctx.moveTo(cx - 6, y + 16);
    ctx.lineTo(cx + 6, y + 16);
    ctx.lineTo(cx, y + 22);
    ctx.closePath();
    ctx.fill();
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  /** Paint the HUD over the scene for the given world state. */
  function draw(ctx, state) {
    const mission = MISSIONS[state.mission];
    const knots = Math.round(state.plane.speed * 3.1);
    const feet = Math.round(state.plane.y * 320);

    // Top-left: speed and altitude.
    panel(ctx, 16, 14, 252, 92);
    text(ctx, 'SPEED', 30, 34, 12, PALETTE.muted, 'left');
    text(ctx, speedLabel(knots), 30, 66, 30, PALETTE.cyan, 'left');
    text(ctx, 'ALTITUDE', 152, 34, 12, PALETTE.muted, 'left');
    text(ctx, altLabel(feet), 152, 66, 26, PALETTE.text, 'left');
    text(ctx, 'FT', 152, 88, 12, PALETTE.muted, 'left');

    // Top-centre: mission name and heading compass.
    panel(ctx, FIELD.width / 2 - 190, 14, 380, 92);
    text(ctx, mission.name.toUpperCase(), FIELD.width / 2, 36, 15, PALETTE.amber, 'center');
    drawCompass(ctx, state.plane.heading, FIELD.width / 2, 52, 330);
    const headingDeg = ((Math.round(state.plane.heading) % 360) + 360) % 360;
    text(ctx, `HDG ${String(headingDeg).padStart(3, '0')}°`, FIELD.width / 2, 100, 12, PALETTE.muted, 'center');

    // Top-right: score, rings, timer.
    panel(ctx, FIELD.width - 234, 14, 218, 92);
    text(ctx, scoreLabel(state.score), FIELD.width - 30, 44, 22, PALETTE.text, 'right');
    text(ctx, ringsLabel(`${state.ringsHit}/${mission.rings}`), FIELD.width - 30, 72, 16, PALETTE.ringNext, 'right');
    const timerText = mission.timeLimit > 0 ? `TIME ${timeLabel(formatTime(state.timeLeft))}` : `TIME ${timeLabel(formatTime(state.time))}`;
    text(ctx, timerText, FIELD.width - 30, 96, 16, mission.timeLimit > 0 && state.timeLeft < 20 ? PALETTE.red : PALETTE.muted, 'right');

    // Bottom-left: fuel and hull gauges.
    panel(ctx, 16, FIELD.height - 96, 250, 82);
    text(ctx, 'FUEL', 30, FIELD.height - 72, 12, PALETTE.muted, 'left');
    bar(ctx, 30, FIELD.height - 64, 222, 12, state.fuel / 100, state.fuel < 25 ? PALETTE.red : PALETTE.amber, '#2a2118');
    text(ctx, `${Math.round(state.fuel)}%`, 30, FIELD.height - 30, 14, PALETTE.text, 'left');
    text(ctx, 'HULL', 150, FIELD.height - 72, 12, PALETTE.muted, 'left');
    bar(ctx, 150, FIELD.height - 64, 102, 12, state.hull / 100, state.hull < 30 ? PALETTE.red : PALETTE.green, '#18241c');
    text(ctx, `${Math.round(state.hull)}%`, 150, FIELD.height - 30, 14, PALETTE.text, 'left');

    // Bottom-right: throttle bar.
    panel(ctx, FIELD.width - 96, FIELD.height - 176, 80, 162);
    text(ctx, 'THR', FIELD.width - 56, FIELD.height - 156, 12, PALETTE.muted, 'center');
    const bx = FIELD.width - 66;
    const by = FIELD.height - 148;
    const bh = 104;
    ctx.fillStyle = '#18241c';
    ctx.fillRect(bx, by, 20, bh);
    const th = state.plane.throttle;
    ctx.fillStyle = th > 0.8 ? PALETTE.flame : PALETTE.cyan;
    ctx.fillRect(bx, by + bh * (1 - th), 20, bh * th);
    text(ctx, `${Math.round(th * 100)}%`, FIELD.width - 56, FIELD.height - 26, 14, PALETTE.text, 'center');

    // Next-ring hint, low centre.
    const next = state.nextRing;
    if (next) {
      const dz = Math.max(0, Math.round(next.z - state.z));
      text(ctx, `NEXT RING ${dz}m`, FIELD.width / 2, FIELD.height - 22, 15, PALETTE.ring, 'center');
    }
  }

  return { draw, formatTime };
}
