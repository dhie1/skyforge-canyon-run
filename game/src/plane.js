// The jet: its flight physics (steer, climb, throttle) and its chase-view
// drawing — a sleek delta jet seen from behind and above, banking into turns,
// pitching with climbs and dives, afterburners glowing at high throttle.

import { PALETTE, PLANE, SPEED } from './config.js';

/** Fresh flight state for the start of a mission. */
export function createPlane() {
  return {
    x: 0,
    y: 8,
    vx: 0,
    vy: 0,
    throttle: PLANE.cruiseThrottle,
    speed: SPEED.base + PLANE.cruiseThrottle * SPEED.perThrottle,
    heading: 0,
    bank: 0,
    invulnerable: 0,
  };
}

/**
 * Advance the jet one step. `controls` is {steer, climb, throttleUp,
 * throttleDown}; `bounds` is {centerX, halfWidth} at the jet's z. Returns
 * nothing; the world reads the jet's new position.
 */
export function stepPlane(plane, dt, controls, bounds) {
  if (controls.throttleUp) plane.throttle += PLANE.throttleUpRate * dt;
  if (controls.throttleDown) plane.throttle -= PLANE.throttleDownRate * dt;
  plane.throttle = Math.max(0, Math.min(1, plane.throttle));
  plane.speed = SPEED.base + plane.throttle * SPEED.perThrottle;

  const steer = Math.max(-1, Math.min(1, controls.steer));
  plane.vx += steer * PLANE.lateralAccel * dt;
  plane.vx *= Math.max(0, 1 - 2.4 * dt);
  plane.vx = Math.max(-PLANE.maxLateralSpeed, Math.min(PLANE.maxLateralSpeed, plane.vx));
  plane.x += plane.vx * dt;

  const climb = Math.max(-1, Math.min(1, controls.climb));
  plane.vy += climb * PLANE.climbAccel * dt;
  plane.vy *= Math.max(0, 1 - 2.2 * dt);
  plane.vy = Math.max(-PLANE.maxClimbSpeed, Math.min(PLANE.maxClimbSpeed, plane.vy));
  plane.y += plane.vy * dt;
  plane.y = Math.max(0.6, Math.min(PLANE.maxAlt + 6, plane.y));

  // Heading drifts with steering and eases back to the canyon's line.
  plane.heading += steer * 26 * dt - plane.heading * 0.55 * dt;
  plane.heading = Math.max(-32, Math.min(32, plane.heading));
  // Bank follows lateral velocity, for the lean you see on screen.
  const targetBank = Math.max(-0.62, Math.min(0.62, plane.vx * 0.011 + steer * 0.12));
  plane.bank += (targetBank - plane.bank) * Math.min(1, 7 * dt);

  if (plane.invulnerable > 0) plane.invulnerable = Math.max(0, plane.invulnerable - dt);
}

/** Draw the jet at screen position (cx, cy), nose pointing away (up-screen). */
export function drawJet(ctx, cx, cy, plane, time, scale) {
  const s = scale;
  const bank = plane.bank;
  const pitch = Math.max(-0.12, Math.min(0.12, -plane.vy * 0.004));
  const flicker = 0.82 + 0.18 * Math.sin(time * 47) * Math.sin(time * 31);
  const afterburner = plane.throttle > 0.68;

  ctx.save();
  ctx.translate(cx + bank * 26 * s, cy);
  ctx.rotate(bank);
  ctx.scale(s, s * (1 + pitch));

  // Blink while invulnerable after a crash: hidden on every other tenth of a second.
  if (plane.invulnerable === 0 || Math.floor(plane.invulnerable * 10) % 2 === 1) {
    // Afterburner flames, behind the engines.
    if (afterburner) {
      const flameLen = (26 + plane.throttle * 26) * flicker;
      for (const side of [-1, 1]) {
        const grad = ctx.createLinearGradient(0, 34, 0, 34 + flameLen);
        grad.addColorStop(0, PALETTE.flameCore);
        grad.addColorStop(0.45, PALETTE.flame);
        grad.addColorStop(1, 'rgba(255, 90, 42, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(side * 7 - 4.5, 32);
        ctx.lineTo(side * 7 + 4.5, 32);
        ctx.lineTo(side * 7, 34 + flameLen);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Swept wings.
    ctx.fillStyle = PALETTE.jetDark;
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(-50, 22);
    ctx.lineTo(-46, 30);
    ctx.lineTo(-8, 12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6, -8);
    ctx.lineTo(50, 22);
    ctx.lineTo(46, 30);
    ctx.lineTo(8, 12);
    ctx.closePath();
    ctx.fill();

    // Tail fins.
    ctx.fillStyle = PALETTE.jetAccent;
    ctx.beginPath();
    ctx.moveTo(-8, 18);
    ctx.lineTo(-16, -6);
    ctx.lineTo(-9, 16);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, 18);
    ctx.lineTo(16, -6);
    ctx.lineTo(9, 16);
    ctx.closePath();
    ctx.fill();

    // Fuselage: nose away from the viewer, tail towards it.
    const bodyGrad = ctx.createLinearGradient(-12, 0, 12, 0);
    bodyGrad.addColorStop(0, PALETTE.jetDark);
    bodyGrad.addColorStop(0.5, PALETTE.jetBody);
    bodyGrad.addColorStop(1, PALETTE.jetDark);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.quadraticCurveTo(7, -30, 9, -2);
    ctx.lineTo(11, 30);
    ctx.lineTo(-11, 30);
    ctx.lineTo(-9, -2);
    ctx.quadraticCurveTo(-7, -30, 0, -54);
    ctx.closePath();
    ctx.fill();

    // Spine stripe.
    ctx.strokeStyle = PALETTE.jetAccent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -50);
    ctx.lineTo(0, 28);
    ctx.stroke();

    // Canopy, catching the sunset.
    const canopyGrad = ctx.createLinearGradient(0, -40, 0, -18);
    canopyGrad.addColorStop(0, '#7fd4ff');
    canopyGrad.addColorStop(1, PALETTE.jetCanopy);
    ctx.fillStyle = canopyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -29, 4.6, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Engine nozzles.
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#20293a';
      ctx.beginPath();
      ctx.arc(side * 7, 30, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = afterburner ? PALETTE.flameCore : '#3a4a61';
      ctx.beginPath();
      ctx.arc(side * 7, 30, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
