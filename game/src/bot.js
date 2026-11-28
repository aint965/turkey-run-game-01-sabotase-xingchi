// Sabotase Dapur — bot: a deterministic autopilot that plays the same sim
// as the rAF loop (fixed 1/60 s steps, seeded RNG). Two modes:
//   win  — completes all three missions and escapes through the back door.
//          It flees to cover when Bram chases, waits him out, and only
//          channels when it is safe. A winning run with zero chases is a
//          FAILED verification, so the bot sprints between missions (noise)
//          and channels the oven where Bram can hear it.
//   lose — walks straight at Bram, never hides, never channels: proves the
//          game over is reachable.
//
// The bot plans with the same A* the game uses and re-plans when Bram's
// state changes or the target moves. It never reads the renderer's state.

import { SITES, COVER, BRAM } from './config.js';
import { findPath } from './level.js';

export function createBot(getWorld) {
  let mode = null;
  let path = null;
  let pathIdx = 0;
  let pathTarget = null;
  let hideUntil = 0;
  let waitUntil = 0;
  let lastBramState = 'patrol';
  let aggression = 0; // grows if the run stalls: the bot stops being polite

  function reset() {
    path = null;
    pathIdx = 0;
    pathTarget = null;
    hideUntil = 0;
    waitUntil = 0;
    lastBramState = 'patrol';
    aggression = 0;
  }

  function planTo(w, tx, tz) {
    const p = findPath(w.grid, w.turkey.x, w.turkey.z, tx, tz);
    if (p) {
      path = p;
      pathIdx = 0;
      pathTarget = { x: tx, z: tz };
      return true;
    }
    // No path (the turkey may be wedged between furniture): clear the
    // target so the next step retries the plan instead of standing still
    // forever with a stale target.
    path = null;
    pathTarget = null;
    return false;
  }

  function followPath(w) {
    if (!path || pathIdx >= path.length) return { x: 0, z: 0, arrived: true };
    const wp = path[pathIdx];
    const dx = wp.x - w.turkey.x, dz = wp.z - w.turkey.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.35) {
      pathIdx++;
      return followPath(w);
    }
    return { x: dx / d, z: dz / d, arrived: false };
  }

  function nearestCover(w) {
    let best = null, bestD = Infinity;
    for (const c of COVER) {
      const d = Math.hypot(c.x - w.turkey.x, c.z - w.turkey.z);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  // The cover the turkey is already standing in, if any.
  function inCover(w) {
    for (const c of COVER) {
      if (Math.abs(w.turkey.x - c.x) <= c.hx && Math.abs(w.turkey.z - c.z) <= c.hz) return c;
    }
    return null;
  }

  // Wait cover: the one Bram is FARTHEST from right now. The nearest
  // cover is often the worst place to wait — the crates cover sits in the
  // middle of the room, where Bram's patrol never gets 10 m away, so the
  // safe window never opens and the bot waits forever.
  function waitCover(w) {
    let best = null, bestD = -Infinity;
    for (const c of COVER) {
      const d = Math.hypot(c.x - w.bram.x, c.z - w.bram.z);
      if (d > bestD) { bestD = d; best = c; }
    }
    return best;
  }

  // Flee cover: the one the turkey can reach BEFORE Bram reaches the
  // turkey. Time-to-cover (sprint 5.2) vs Bram's time-to-turkey (chase
  // 4.3). A far cover Bram is far from is useless if he catches the turkey
  // on the way there — the nearest reachable cover wins.
  function fleeCover(w) {
    const dist = Math.hypot(w.bram.x - w.turkey.x, w.bram.z - w.turkey.z);
    const bramTime = dist / 4.3;
    let best = null, bestD = Infinity;
    let fallback = null, fallbackMargin = -Infinity;
    for (const c of COVER) {
      const dT = Math.hypot(c.x - w.turkey.x, c.z - w.turkey.z);
      const margin = bramTime - dT / 5.2;
      if (margin > 0 && dT < bestD) { bestD = dT; best = c; }
      if (margin > fallbackMargin) { fallbackMargin = margin; fallback = c; }
    }
    return best || fallback;
  }

  function bramDist(w) {
    return Math.hypot(w.bram.x - w.turkey.x, w.bram.z - w.turkey.z);
  }

  // Is the turkey inside Bram's current vision cone? (Predictive: the
  // angle, not just whether he sees it this tick — he turns.)
  function inBramCone(w) {
    const bram = w.bram, t = w.turkey;
    const d = Math.hypot(t.x - bram.x, t.z - bram.z);
    if (d > BRAM.visionPatrol) return false;
    const ang = Math.atan2(t.x - bram.x, t.z - bram.z);
    let diff = ang - bram.facing;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return Math.abs(diff) < BRAM.coneHalf + 0.2;
  }

  function step(win_dt, w) {
    const dt = win_dt;
    if (!mode || !w.playing) return { ax: 0, az: 0, sprint: false, interact: false, crouch: false };
    const t = w.turkey;
    const bram = w.bram;
    const dist = bramDist(w);

    if (mode === 'lose') {
      // Walk straight at Bram, always. Never hide, never channel.
      const dx = bram.x - t.x, dz = bram.z - t.z;
      const d = Math.hypot(dx, dz) || 1;
      return { ax: dx / d, az: dz / d, sprint: dist > 4, interact: false, crouch: false };
    }

    // --- win mode ---
    if (bram.state !== lastBramState) {
      lastBramState = bram.state;
      // Clear BOTH path and pathTarget: the movement branch only replans
      // when pathTarget is stale, so clearing path alone leaves the bot
      // standing still forever with a stale target and a null path.
      path = null;
      pathTarget = null;
    }
    // Anti-stall: after 3 minutes, stop waiting for perfect safety.
    if (w.time > 180) aggression = 1;
    else if (w.time > 120) aggression = 0.5;

    const threatened = bram.state === 'chase' ||
      (bram.state === 'suspicious' && dist < 5) ||
      (bram.state === 'search' && dist < 4) ||
      // Flee as soon as Bram SEES the turkey, not when the chase starts:
      // the chase begins ~0.9 s after first sight, and by then he is
      // already too close to outrun to cover.
      (bram.bb && bram.bb.canSee && dist < 9);
    const safeDist = aggression > 0.5 ? 3.5 : 6.5;

    // Flee to cover and hide while Bram hunts. Sprint while fleeing: his
    // chase (4.3) beats a walk (3.4), and while carrying the knife even a
    // sprint (4.16) loses — so reach cover, don't outrun him. If already
    // inside a cover, hide there instead of running to another one.
    if (threatened && dist < safeDist + 2) {
      const inside = inCover(w);
      if (inside) {
        hideUntil = Math.max(hideUntil, w.time + 1.0);
        return { ax: 0, az: 0, sprint: false, interact: false, crouch: true };
      }
      const cover = fleeCover(w);
      if (cover && Math.hypot(cover.x - t.x, cover.z - t.z) > 0.6) {
        if (!pathTarget || Math.hypot(pathTarget.x - cover.x, pathTarget.z - cover.z) > 0.5) {
          planTo(w, cover.x, cover.z);
        }
        const mv = followPath(w);
        return { ax: mv.x, az: mv.z, sprint: true, interact: false, crouch: false };
      }
      // Inside cover: freeze. Hiding needs stillness.
      hideUntil = Math.max(hideUntil, w.time + 1.0);
      return { ax: 0, az: 0, sprint: false, interact: false, crouch: true };
    }
    if (w.time < hideUntil) {
      return { ax: 0, az: 0, sprint: false, interact: false, crouch: true };
    }

    // --- pick the next mission (any order; cages first, knife last) ---
    // Goals use the site's interact point (where the turkey stands), never
    // the prop centre — the knife lies ON the table, the turkey stands
    // beside it.
    const goalSite = (s) => ({ x: s.interact.x, z: s.interact.z, r: s.r });
    let goal = null;
    if (!w.missions.cageA) goal = { kind: 'cage', site: goalSite(SITES.cageA), id: 'cageA' };
    else if (!w.missions.cageB) goal = { kind: 'cage', site: goalSite(SITES.cageB), id: 'cageB' };
    else if (!w.missions.oven) goal = { kind: 'oven', site: goalSite(SITES.oven), id: 'oven' };
    else if (!w.missions.knife) {
      goal = w.carryingKnife
        ? { kind: 'stash', site: goalSite(SITES.knifeStash), id: 'stash' }
        : { kind: 'grab', site: goalSite(SITES.knifeGrab), id: 'grab' };
    } else if (!w.doorLocked) {
      // The win tile is the door gap itself (20.5, 0.75), not the approach
      // site in front of it.
      goal = { kind: 'door', site: { x: 20.5, z: 0.75, r: 0.6 }, id: 'door' };
    }
    if (!goal) return { ax: 0, az: 0, sprint: false, interact: false, crouch: false };

    // Safe window: before starting a mission leg, Bram must be patrolling,
    // far from the SITE, and not looking at the turkey. The old rule also
    // demanded Bram be 10 m from the turkey — unachievable from the middle
    // of the room, so the bot waited in the centre forever. What matters is
    // his cone and his distance to the site, not his distance to the turkey.
    const dSite = Math.hypot(bram.x - goal.site.x, bram.z - goal.site.z);
    const waitDist = goal.kind === 'stash' ? 12 : 10;
    const windowOk = bram.state === 'patrol' && dSite > waitDist && !inBramCone(w);
    // The window only gates the START of a leg. Once the turkey is
    // committed (a path to the goal is already planned), it keeps going —
    // re-checking the window mid-transit makes the bot abandon every run
    // the moment Bram drifts within 10 m, and it ends up waiting in the
    // middle of the room forever.
    const enRoute = pathTarget && Math.hypot(pathTarget.x - goal.site.x, pathTarget.z - goal.site.z) < 0.5;
    if (goal.kind !== 'door' && !windowOk && aggression < 0.5 && !enRoute) {
      // Already inside a cover? Stay there, crouched — do NOT walk to the
      // cover's centre (that standing shuffle is what Bram keeps seeing).
      if (inCover(w)) {
        return { ax: 0, az: 0, sprint: false, interact: false, crouch: true };
      }
      // Wait in the cover Bram is farthest from, not the nearest one.
      const cover = waitCover(w);
      if (cover && Math.hypot(cover.x - t.x, cover.z - t.z) > 0.6) {
        if (!pathTarget || Math.hypot(pathTarget.x - cover.x, pathTarget.z - cover.z) > 0.5) {
          planTo(w, cover.x, cover.z);
        }
        const mv = followPath(w);
        return { ax: mv.x, az: mv.z, sprint: false, interact: false, crouch: false };
      }
      return { ax: 0, az: 0, sprint: false, interact: false, crouch: true };
    }

    // At the site: hold interact to channel.
    const dGoal = Math.hypot(goal.site.x - t.x, goal.site.z - t.z);
    if (dGoal < goal.site.r * 0.9) {
      // The grab is instant; channels need the hold. If Bram closes in
      // while channeling, the threatened check at the top of the next step
      // flees — there is no standing-still break-off here.
      if (goal.kind === 'grab') return { ax: 0, az: 0, sprint: false, interact: true, crouch: false };
      if (goal.kind === 'door') return { ax: 0, az: 0, sprint: false, interact: false, crouch: false };
      return { ax: 0, az: 0, sprint: false, interact: true, crouch: false };
    }

    // Transit to the site: sprint the whole way when not carrying. The
    // safe window already put Bram far away, so speed beats silence here —
    // a slow walk is what lets him close the gap and spot the turkey in
    // the open. Never sprint while carrying the knife: the carry sprint
    // (4.16) is slower than Bram's chase (4.3) and only makes noise.
    if (!path || !pathTarget || Math.hypot(pathTarget.x - goal.site.x, pathTarget.z - goal.site.z) > 0.5) {
      planTo(w, goal.site.x, goal.site.z);
    }
    const mv = followPath(w);
    const sprint = !w.carryingKnife;
    return { ax: mv.x, az: mv.z, sprint, interact: false, crouch: false };
  }

  return {
    setMode(m) { mode = m; reset(); },
    get mode() { return mode; },
    reset,
    step,
    debug() {
      return {
        mode, pathTarget, pathIdx,
        pathLen: path ? path.length : null,
        hideUntil, waitUntil, aggression, lastBramState,
      };
    },
  };
}
