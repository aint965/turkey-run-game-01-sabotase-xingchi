// Sabotase Dapur — ai: Bram the farmer. A behaviour-tree-style FSM over a
// Blackboard, written the way the game-AI discipline asks for it:
// ONE sensor per agent writes target / lastKnown / canSee / heardAt to the
// Blackboard on a 5-10 Hz timer; decisions read those facts and never
// raycast. Checks run cheap-to-expensive: squared distance, then the view
// cone, then a raycast to head AND chest (here: the grid line of sight).
// Chase follows the LAST-KNOWN position, never the live player position
// after sight is lost. Hysteresis (separate enter/exit thresholds, a
// minimum time in each state) stops the state from flickering.

import { BRAM, PATROL, COVER } from './config.js';
import { findPath, losClear, gridBlocked, cellOf, segmentHitsRect, insideRect, FURNITURE } from './level.js';

export function createBram(x, z, patrolStart = 0, patrolReversed = false) {
  return {
    x, z, facing: Math.PI,
    state: 'patrol',
    stateTime: 0,
    patrolIdx: patrolStart,
    patrolReversed,
    path: null,
    pathIdx: 0,
    pathTarget: null,
    repathTimer: 0,
    senseTimer: 0,
    reactionTimer: 0,
    lookTimer: 0,
    searchList: [],
    searchIdx: 0,
    searchTimer: 0,
    stuckTimer: 0,
    stuckRepaths: 0,
    lastX: x, lastZ: z,
    speed: 0,
    bb: {
      canSee: false,
      lastKnown: null,
      lastSeenTime: -99,
      heardAt: null,
      heardTime: -99,
      alertness: 0,
    },
    transitions: [],
    transitionLog: [],
  };
}

function logTransition(bram, from, to, time, why) {
  bram.transitions.push({ from, to, time: +time.toFixed(2), why });
  bram.transitionLog.push(`${time.toFixed(1)}s ${from}->${to} (${why})`);
}

function setState(bram, to, time, why) {
  if (bram.state === to) return;
  logTransition(bram, bram.state, to, time, why);
  bram.state = to;
  bram.stateTime = 0;
  bram.path = null;
  bram.pathIdx = 0;
  bram.lookTimer = 0;
}

function visionRange(state) {
  if (state === 'chase') return BRAM.visionChase;
  if (state === 'suspicious' || state === 'search') return BRAM.visionSuspicious;
  return BRAM.visionPatrol;
}

// The sensor: runs on a 0.15 s timer (about 7 Hz). Cheap-to-expensive.
function sense(bram, turkey, grid, time) {
  const bb = bram.bb;
  const dx = turkey.x - bram.x, dz = turkey.z - bram.z;
  const d2 = dx * dx + dz * dz;
  const range = visionRange(bram.state);
  let canSee = false;
  if (d2 < range * range) {
    const d = Math.sqrt(d2);
    // Point blank: he sees a turkey that is NOT hidden, even outside his
    // cone. A hidden turkey is invisible, full stop — hiding in cover is
    // the game's core defence, and Bram walking to the last-known spot
    // must not trip over the turkey crouched there (he searches the
    // covers from 2 m away instead).
    if (d < 1.2 && !turkey.hidden) {
      canSee = true;
    } else if (!turkey.hidden) {
      // View cone, then the line of sight (tall furniture blocks; the
      // table and cages are low — they only hide a crouching turkey, which
      // `turkey.hidden` already covers).
      const ang = Math.atan2(dx, dz);
      let diff = ang - bram.facing;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      if (Math.abs(diff) < BRAM.coneHalf) {
        canSee = losClear(grid, bram.x, bram.z, turkey.x, turkey.z, true);
      }
    }
  }
  bb.canSee = canSee;
  if (canSee) {
    bb.lastKnown = { x: turkey.x, z: turkey.z };
    bb.lastSeenTime = time;
  }
  return canSee;
}

// Follow the current path at `speed`; returns true while a waypoint remains.
function followPath(bram, dt, speed) {
  if (!bram.path || bram.pathIdx >= bram.path.length) return false;
  const wp = bram.path[bram.pathIdx];
  const dx = wp.x - bram.x, dz = wp.z - bram.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.25) {
    bram.pathIdx++;
    return bram.pathIdx < bram.path.length;
  }
  const want = Math.atan2(dx, dz);
  let diff = want - bram.facing;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  bram.facing += diff * (1 - Math.exp(-8 * dt));
  const step = Math.min(d, speed * dt);
  bram.x += (dx / d) * step;
  bram.z += (dz / d) * step;
  bram.speed = speed;
  return true;
}

function planPath(bram, grid, tx, tz) {
  const p = findPath(grid, bram.x, bram.z, tx, tz);
  bram.path = p;
  bram.pathIdx = 0;
  bram.pathTarget = { x: tx, z: tz };
  bram.repathTimer = 0;
  return p !== null;
}

function nearestCoverSpots(x, z) {
  return COVER
    .map((c) => ({ c, d: Math.hypot(c.x - x, c.z - z) }))
    .sort((a, b) => a.d - b.d)
    .map((e) => e.c);
}

// The look point for a hiding spot: 2 m out from its centre, toward the
// room's middle, so Bram stands where he can see behind the furniture —
// but not so close that his point-blank sense (1.2 m) catches a turkey
// that is properly hidden in the cover.
function lookPoint(cover) {
  const cx = 12, cz = 8;
  const dx = cx - cover.x, dz = cz - cover.z;
  const d = Math.hypot(dx, dz) || 1;
  return { x: cover.x + (dx / d) * 2.0, z: cover.z + (dz / d) * 2.0 };
}

export function updateBram(bram, turkey, ctx, dt, events) {
  const { grid, time } = ctx;
  const bb = bram.bb;
  bram.stateTime += dt;

  // --- sense on a timer (about 7 Hz) ---
  bram.senseTimer -= dt;
  if (bram.senseTimer <= 0) {
    bram.senseTimer = 0.15;
    sense(bram, turkey, grid, time);
  }

  // --- hearing: queued noise events from the main sim ---
  if (ctx.noise) {
    for (const n of ctx.noise) {
      const d = Math.hypot(n.x - bram.x, n.z - bram.z);
      if (d < n.radius) {
        bb.heardAt = { x: n.x, z: n.z };
        bb.heardTime = time;
        bb.alertness = Math.min(1, bb.alertness + n.strength);
      }
    }
    ctx.noise.length = 0;
  }

  // --- alertness: rises on sight, decays whenever he cannot see ---
  // (in every state, not just patrol — otherwise he ping-pongs between
  // patrol and suspicious forever after one glimpse, because the
  // suspicious entry needs only alertness >= 0.35 and it never falls).
  if (bb.canSee) bb.alertness = Math.min(1, bb.alertness + 1.4 * dt);
  else bb.alertness = Math.max(0, bb.alertness - 0.20 * dt);

  // --- reaction delay: he needs a beat to believe his eyes ---
  if (bb.canSee && bram.reactionTimer <= 0 && bram.state !== 'chase') {
    bram.reactionTimer = BRAM.reactDelay;
  }
  if (bram.reactionTimer > 0) bram.reactionTimer -= dt;

  const canChange = bram.stateTime >= BRAM.minStateTime;

  // A fresh loud noise (channeling, sprinting) while SEARCHING pulls
  // Bram out of his search list to investigate it: otherwise the oven
  // channel — 3 s of noise — is ignored while he searches elsewhere,
  // and he never arrives during the channel.
  if (bram.state === 'search' && bb.heardAt && bb.alertness >= 0.5 && time - bb.heardTime < 1.5) {
    setState(bram, 'suspicious', time, 'heard-while-searching');
  }

  // --- stuck guard: no progress toward the waypoint for ~2 s ---
  const moved = Math.hypot(bram.x - bram.lastX, bram.z - bram.lastZ);
  if (bram.path && bram.pathIdx < bram.path.length) {
    if (moved < 0.02) {
      bram.stuckTimer += dt;
      if (bram.stuckTimer > 2) {
        bram.stuckTimer = 0;
        bram.stuckRepaths++;
        if (bram.stuckRepaths >= 2) {
          bram.stuckRepaths = 0;
          bram.path = null;
          if (bram.state === 'chase') setState(bram, 'search', time, 'stuck-twice');
          else if (bram.state !== 'patrol') setState(bram, 'patrol', time, 'stuck-twice');
        } else {
          planPath(bram, grid, bram.pathTarget.x, bram.pathTarget.z);
        }
      }
    } else {
      bram.stuckTimer = 0;
      bram.stuckRepaths = 0;
    }
  }
  bram.lastX = bram.x;
  bram.lastZ = bram.z;

  // --- the FSM ---
  if (bram.state === 'patrol') {
    bram.speed = BRAM.patrol;
    if (canChange && bb.canSee && bram.reactionTimer <= 0 && bb.alertness >= 0.68) {
      setState(bram, 'chase', time, 'spotted');
      events.onSpotted?.();
    } else if (canChange && (bb.alertness >= 0.35 || (bb.heardAt && time - bb.heardTime < 3))) {
      setState(bram, 'suspicious', time, bb.heardAt ? 'heard' : 'glimpse');
    } else {
      if (!bram.path || bram.pathIdx >= bram.path.length) {
        const dir = bram.patrolReversed ? -1 : 1;
        bram.patrolIdx = (bram.patrolIdx + dir + PATROL.length) % PATROL.length;
        const wp = PATROL[bram.patrolIdx];
        planPath(bram, grid, wp[0], wp[1]);
      }
      followPath(bram, dt, BRAM.patrol);
    }
  } else if (bram.state === 'suspicious') {
    bram.speed = BRAM.suspicious;
    if (canChange && bb.canSee && bram.reactionTimer <= 0 && bb.alertness >= 0.68) {
      setState(bram, 'chase', time, 'spotted');
      events.onSpotted?.();
    } else {
      const target = bb.heardAt && time - bb.heardTime < 3
        ? bb.heardAt
        : bb.lastKnown;
      if (target) {
        // Plan once per target (or when the target moved): re-planning
        // every step after arrival makes Bram oscillate between the last
        // path point and the target forever, and the look-around timer
        // never accumulates.
        if (!bram.path || (bram.pathTarget &&
          Math.hypot(target.x - bram.pathTarget.x, target.z - bram.pathTarget.z) > 1)) {
          planPath(bram, grid, target.x, target.z);
        }
        if (!followPath(bram, dt, BRAM.suspicious)) {
          // Arrived: look around, then give up.
          bram.lookTimer += dt;
          bram.facing += dt * 1.5;
          if (bram.lookTimer > 2) {
            bb.heardAt = null;
            setState(bram, 'patrol', time, 'nothing-there');
          }
        }
      } else {
        setState(bram, 'patrol', time, 'no-lead');
      }
    }
  } else if (bram.state === 'chase') {
    bram.speed = BRAM.chase;
    // Repath when the last-known spot moved or the timer fires.
    bram.repathTimer -= dt;
    const lk = bb.lastKnown;
    if (lk && (!bram.pathTarget ||
      Math.hypot(lk.x - bram.pathTarget.x, lk.z - bram.pathTarget.z) > 1.5 ||
      bram.repathTimer <= 0)) {
      planPath(bram, grid, lk.x, lk.z);
      bram.repathTimer = 0.3;
    }
    followPath(bram, dt, BRAM.chase);
    // Caught? Only a turkey Bram can actually see — a hidden turkey
    // crouched in cover is not grabbed even if he walks right past it.
    if (!turkey.hidden && Math.hypot(turkey.x - bram.x, turkey.z - bram.z) < BRAM.catchDist) {
      events.onCaught?.();
    }
    // Arrived at the last-known spot and nobody is there: stop chasing
    // and start searching the hiding spots (don't stand on the spot and
    // don't wait out the full lose-sight timer).
    const lkArrive = bb.lastKnown;
    if (lkArrive && !bb.canSee && canChange &&
      Math.hypot(bram.x - lkArrive.x, bram.z - lkArrive.z) < 0.5) {
      bram.searchList = nearestCoverSpots(lkArrive.x, lkArrive.z);
      bram.searchIdx = 0;
      bram.searchTimer = 0;
      setState(bram, 'search', time, 'arrived-empty');
    }
    // Lost sight for a while -> search the hiding spots, in order.
    if (!bb.canSee && time - bb.lastSeenTime > BRAM.loseSightToSearch && canChange) {
      bram.searchList = nearestCoverSpots(bb.lastKnown?.x ?? turkey.x, bb.lastKnown?.z ?? turkey.z);
      bram.searchIdx = 0;
      bram.searchTimer = 0;
      setState(bram, 'search', time, 'lost-sight');
    }
  } else if (bram.state === 'search') {
    bram.speed = BRAM.search;
    bram.searchTimer += dt;
    if (canChange && bb.canSee && bram.reactionTimer <= 0 && bb.alertness >= 0.68) {
      setState(bram, 'chase', time, 'spotted-again');
      events.onSpotted?.();
    } else if (bram.searchTimer > BRAM.searchMaxTime || bram.searchIdx >= bram.searchList.length) {
      setState(bram, 'patrol', time, 'search-done');
    } else {
      const spot = bram.searchList[bram.searchIdx];
      const lp = lookPoint(spot);
      // Plan once per look point (same re-plan trap as suspicious: a
      // finished path re-planned every step makes Bram oscillate and the
      // look timer never accumulates).
      if (!bram.path || (bram.pathTarget &&
        Math.hypot(lp.x - bram.pathTarget.x, lp.z - bram.pathTarget.z) > 1)) {
        planPath(bram, grid, lp.x, lp.z);
      }
      if (!followPath(bram, dt, BRAM.search)) {
        // At the spot: stare at the furniture for a beat.
        bram.lookTimer += dt;
        const want = Math.atan2(spot.x - bram.x, spot.z - bram.z);
        let diff = want - bram.facing;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        bram.facing += diff * (1 - Math.exp(-6 * dt));
        if (bram.lookTimer > BRAM.searchLookTime) {
          bram.lookTimer = 0;
          bram.searchIdx++;
        }
      }
    }
  }

  if (!bram.path || bram.pathIdx >= bram.path.length) bram.speed = 0;
}

export function alertLevel(bram) {
  return bram.bb.alertness;
}

export function stateName(bram) {
  return { patrol: 'Patroli', suspicious: 'Curiga', chase: 'MENGEJAR!', search: 'Geledah' }[bram.state];
}

// Where Bram's sight-line ends: the turkey, or the occluder in between
// when the turkey hides (the dotted line visibly stops at the furniture).
export function sightLineEnd(bram, turkey, grid) {
  if (turkey.hidden) {
    for (const f of FURNITURE) {
      if (segmentHitsRect(bram.x, bram.z, turkey.x, turkey.z, f)) {
        // Walk the segment; return the first point inside the occluder.
        for (let t = 0.05; t < 1; t += 0.05) {
          const x = bram.x + (turkey.x - bram.x) * t;
          const z = bram.z + (turkey.z - bram.z) * t;
          if (insideRect(x, z, f)) return { x, z, blocked: true };
        }
      }
    }
  }
  return { x: turkey.x, z: turkey.z, blocked: false };
}

export { losClear, gridBlocked, cellOf };
