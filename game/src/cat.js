// Sabotase Dapur — cat: Si Kucing, the second threat. A small deterministic
// patroller, not a second Bram: it walks a fixed loop in the middle of the
// kitchen (table to crates), and when it sees the turkey it stops, stares
// for a beat, meows — and Bram hears it. The meow writes the turkey's
// position into Bram's Blackboard as heardAt and lifts his alertness, so
// Bram comes to investigate. Fully deterministic: fixed waypoints, A*
// paths, a sense timer driven by the fixed-step sim, no RNG. A hidden
// turkey is invisible to the cat, exactly like to Bram.

import { CAT, CAT_PATROL } from './config.js';
import { findPath, losClear } from './level.js';

export function createCat(x = 10.5, z = 4) {
  return {
    x, z, facing: 0,
    patrolIdx: 0,
    path: null,
    pathIdx: 0,
    mode: 'patrol', // patrol | alert
    alertT: 0,
    cooldown: 0,
    senseT: 0,
    speed: 0,
  };
}

function followPath(cat, dt, speed) {
  if (!cat.path || cat.pathIdx >= cat.path.length) return false;
  const wp = cat.path[cat.pathIdx];
  const dx = wp.x - cat.x, dz = wp.z - cat.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.25) {
    cat.pathIdx++;
    return cat.pathIdx < cat.path.length;
  }
  const want = Math.atan2(dx, dz);
  let diff = want - cat.facing;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  // Path-based movement: the cat turns along its path tangent with an
  // eased turn, never a snap.
  cat.facing += diff * (1 - Math.exp(-8 * dt));
  const step = Math.min(d, speed * dt);
  cat.x += (dx / d) * step;
  cat.z += (dz / d) * step;
  cat.speed = speed;
  return true;
}

function planPath(cat, grid, tx, tz) {
  const p = findPath(grid, cat.x, cat.z, tx, tz);
  cat.path = p;
  cat.pathIdx = 0;
  return p !== null;
}

export function updateCat(cat, turkey, grid, time, dt, events) {
  if (cat.cooldown > 0) cat.cooldown -= dt;
  if (cat.mode === 'alert') {
    // Stopped, staring at the turkey it just spotted.
    cat.alertT -= dt;
    cat.speed = 0;
    const want = Math.atan2(turkey.x - cat.x, turkey.z - cat.z);
    let diff = want - cat.facing;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    cat.facing += diff * (1 - Math.exp(-8 * dt));
    if (cat.alertT <= 0) cat.mode = 'patrol';
    return;
  }

  // --- sense on a 0.15 s timer (same cadence as Bram's sensor) ---
  cat.senseT -= dt;
  if (cat.senseT <= 0) {
    cat.senseT = 0.15;
    const dx = turkey.x - cat.x, dz = turkey.z - cat.z;
    const d2 = dx * dx + dz * dz;
    let seen = false;
    if (d2 < CAT.vision * CAT.vision && !turkey.hidden) {
      const ang = Math.atan2(dx, dz);
      let diff = ang - cat.facing;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      if (Math.abs(diff) < CAT.coneHalf) {
        seen = losClear(grid, cat.x, cat.z, turkey.x, turkey.z, true);
      }
    }
    if (seen && cat.cooldown <= 0) {
      cat.mode = 'alert';
      cat.alertT = CAT.alertTime;
      cat.cooldown = CAT.cooldown;
      cat.speed = 0;
      events.onMeow?.();
      events.onAlert?.({ x: turkey.x, z: turkey.z });
    }
  }

  // --- patrol the fixed loop ---
  if (!cat.path || cat.pathIdx >= cat.path.length) {
    const wp = CAT_PATROL[cat.patrolIdx % CAT_PATROL.length];
    cat.patrolIdx++;
    planPath(cat, grid, wp[0], wp[1]);
  }
  if (!followPath(cat, dt, CAT.speed)) cat.speed = 0;
}
