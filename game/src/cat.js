// Sabotase Dapur — cat: Si Kucing, the second threat. A small deterministic
// patroller, not a second Bram. It walks TWO fixed loops that ALTERNATE
// (loop A in the middle of the kitchen, table to crates; loop B along the
// north side, oven to pantry), and every 22 seconds of sim time it
// STALKS: it crouches low and creeps toward the turkey, and if it gets
// within 2.5 m it DASHES at the turkey — a touch is a meow, and Bram
// hears it. When it sees the turkey it stops, stares for a beat, meows —
// and Bram hears it. The meow writes the turkey's position into Bram's
// Blackboard as heardAt and lifts his alertness, so Bram comes to
// investigate. Fully deterministic: fixed waypoints, timers driven by the
// fixed-step sim, no RNG. A hidden turkey is invisible to the cat,
// exactly like to Bram.

import { CAT, CAT_PATROL_A, CAT_PATROL_B } from './config.js';
import { findPath, losClear } from './level.js';

const LOOPS = [CAT_PATROL_A, CAT_PATROL_B];

export function createCat(x = 10.5, z = 4) {
  return {
    x, z, facing: 0,
    patrolIdx: 0,
    loop: 0, // 0 = loop A, 1 = loop B; toggles each completed loop
    path: null,
    pathIdx: 0,
    mode: 'patrol', // patrol | alert | stalk | dash
    alertT: 0,
    cooldown: 0,
    senseT: 0,
    stalkT: CAT.stalkInterval, // countdown to the next stalk
    stalkTime: 0, // time spent in the current stalk
    stalkTarget: null,
    dashT: 0,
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

function canSeeTurkey(cat, turkey, grid) {
  const dx = turkey.x - cat.x, dz = turkey.z - cat.z;
  const d2 = dx * dx + dz * dz;
  if (d2 >= CAT.vision * CAT.vision || turkey.hidden) return false;
  const ang = Math.atan2(dx, dz);
  let diff = ang - cat.facing;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  if (Math.abs(diff) >= CAT.coneHalf) return false;
  return losClear(grid, cat.x, cat.z, turkey.x, turkey.z, true);
}

function startAlert(cat, turkey, events) {
  cat.mode = 'alert';
  cat.alertT = CAT.alertTime;
  cat.cooldown = CAT.cooldown;
  cat.speed = 0;
  events.onMeow?.();
  events.onAlert?.({ x: turkey.x, z: turkey.z });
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

  if (cat.mode === 'dash') {
    // A fast pounce at the turkey's live position. A touch is a meow.
    cat.dashT -= dt;
    const dx = turkey.x - cat.x, dz = turkey.z - cat.z;
    const d = Math.hypot(dx, dz) || 1;
    const want = Math.atan2(dx, dz);
    let diff = want - cat.facing;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    cat.facing += diff * (1 - Math.exp(-10 * dt));
    const step = Math.min(d, CAT.dashSpeed * dt);
    cat.x += (dx / d) * step;
    cat.z += (dz / d) * step;
    cat.speed = CAT.dashSpeed;
    if (d < CAT.touchDist && cat.cooldown <= 0) {
      // Got it — meow, and Bram comes running.
      startAlert(cat, turkey, events);
      cat.stalkT = CAT.stalkInterval;
      return;
    }
    if (cat.dashT <= 0) {
      cat.mode = 'patrol';
      cat.stalkT = CAT.stalkInterval;
      cat.path = null;
    }
    return;
  }

  if (cat.mode === 'stalk') {
    // Crouched low, creeping toward the spot where the turkey was when
    // the stalk began. If the turkey comes close enough, pounce.
    cat.stalkTime += dt;
    const dx = turkey.x - cat.x, dz = turkey.z - cat.z;
    const d = Math.hypot(dx, dz);
    const want = Math.atan2(dx, dz);
    let diff = want - cat.facing;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    cat.facing += diff * (1 - Math.exp(-6 * dt));
    if (d < CAT.dashRange && !turkey.hidden) {
      cat.mode = 'dash';
      cat.dashT = CAT.dashTime;
      cat.speed = 0;
      events.onDash?.();
      return;
    }
    // Creep toward the turkey's LIVE position: it moves, so a frozen
    // target would never be reached. A channeling or hiding turkey
    // stands still long enough for the cat to close in.
    const tx = turkey.x, tz = turkey.z;
    const tdx = tx - cat.x, tdz = tz - cat.z;
    const td = Math.hypot(tdx, tdz);
    if (td > 0.3) {
      const step = Math.min(td, CAT.stalkSpeed * dt);
      cat.x += (tdx / td) * step;
      cat.z += (tdz / td) * step;
      cat.speed = CAT.stalkSpeed;
    } else {
      cat.speed = 0;
    }
    // Still watching while it creeps: a clear sighting is a meow.
    cat.senseT -= dt;
    if (cat.senseT <= 0) {
      cat.senseT = 0.15;
      if (canSeeTurkey(cat, turkey, grid) && cat.cooldown <= 0) {
        startAlert(cat, turkey, events);
        cat.stalkT = CAT.stalkInterval;
        return;
      }
    }
    if (cat.stalkTime >= CAT.stalkDuration) {
      cat.mode = 'patrol';
      cat.stalkT = CAT.stalkInterval;
      cat.path = null;
    }
    return;
  }

  // --- patrol: the stalk timer ticks down while patrolling ---
  cat.stalkT -= dt;
  if (cat.stalkT <= 0) {
    cat.mode = 'stalk';
    cat.stalkTime = 0;
    cat.stalkTarget = { x: turkey.x, z: turkey.z };
    cat.speed = 0;
    cat.path = null;
    events.onStalk?.();
    return;
  }

  // --- sense on a 0.15 s timer (same cadence as Bram's sensor) ---
  cat.senseT -= dt;
  if (cat.senseT <= 0) {
    cat.senseT = 0.15;
    if (canSeeTurkey(cat, turkey, grid) && cat.cooldown <= 0) {
      startAlert(cat, turkey, events);
      return;
    }
  }

  // --- patrol the current loop; a finished loop switches to the other ---
  if (!cat.path || cat.pathIdx >= cat.path.length) {
    let loop = LOOPS[cat.loop % LOOPS.length];
    if (cat.patrolIdx >= loop.length) {
      cat.patrolIdx = 0;
      cat.loop = (cat.loop + 1) % LOOPS.length;
      loop = LOOPS[cat.loop % LOOPS.length];
    }
    const wp = loop[cat.patrolIdx];
    cat.patrolIdx++;
    planPath(cat, grid, wp[0], wp[1]);
  }
  if (!followPath(cat, dt, CAT.speed)) cat.speed = 0;
}
