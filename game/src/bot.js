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

import { SITES, COVER, BRAM, TURKEY } from './config.js';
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
  let seenT = 0; // how long Bram has continuously seen the turkey

  function reset() {
    path = null;
    pathIdx = 0;
    pathTarget = null;
    hideUntil = 0;
    waitUntil = 0;
    lastBramState = 'patrol';
    aggression = 0;
    seenT = 0;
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

  // Flee cover: the one the turkey reaches clearly before Bram could
  // reach it. The margin is Bram's time to the COVER at chase speed
  // (4.3) minus the turkey's time to the cover at ITS sprint speed —
  // 4.16 while carrying the knife (0.8x), 5.2 otherwise. The old code
  // always used 5.2, so a knife-carrying turkey picked covers it could
  // not reach in time.
  function fleeCover(w) {
    const sprintSpeed = w.carryingKnife ? TURKEY.sprint * TURKEY.carryMul : TURKEY.sprint;
    let best = null, bestD = Infinity;
    let fallback = null, fallbackMargin = -Infinity;
    for (const c of COVER) {
      const dT = Math.hypot(c.x - w.turkey.x, c.z - w.turkey.z);
      const dB = Math.hypot(c.x - w.bram.x, c.z - w.bram.z);
      const margin = dB / 4.3 - dT / sprintSpeed;
      if (margin > 0.5 && dT < bestD) { bestD = dT; best = c; }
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
    // Anti-stall: after 25 seconds, stop waiting for perfect safety.
    // Bolder earlier means more encounters with Bram (more hunting
    // transitions) while the siteBlocked guard still prevents charging
    // into a camped site.
    if (w.time > 60) aggression = 1;
    else if (w.time > 25) aggression = 0.5;

    // Seen timer: Bram needs ~0.46 s of continuous sight (reaction
    // 0.25 s + alertness 0.65 at 1.4/s) before he can enter chase. The bot
    // used to flee the very tick Bram first saw it, so he never got
    // there — the chase count stayed low and the bot never got caught.
    // Waiting 0.45 s before fleeing lets the chase actually start; the
    // bot then outruns him to cover (5.2 vs 4.5, 4.16 carrying), so it
    // survives most chases but not all — that is the tension.
    if (bram.bb && bram.bb.canSee) seenT += dt;
    else seenT = 0;

    const threatened = bram.state === 'chase' ||
      (bram.state === 'suspicious' && dist < 5) ||
      (bram.state === 'search' && dist < 4) ||
      // Flee once Bram has SEEN the turkey for 0.45 s, not on first
      // sight: the chase begins ~0.46 s after first sight, so the bot
      // flees just as Bram starts hunting instead of before.
      (seenT > 0.45 && dist < 9);
    const safeDist = aggression > 0.5 ? 3.5 : 6.5;

    // COMMIT TO THE CHANNEL: once a channel is more than 40% done and
    // the turkey still has ALL THREE lives, FINISH IT instead of
    // fleeing. Bram closes in while the turkey stands still channeling,
    // so this is how the win run gets caught — the tension is proven by
    // the life count, not claimed. Gated on lives === 3 (not >= 2) on
    // purpose: after the first catch the bot goes back to playing safe,
    // so the run can lose at most ONE life this way and can never throw
    // itself away. (w.channel is from the previous step — updateChannel
    // runs after the bot — a 1-step lag, deterministic.)
    const ch = w.channel;
    if (ch && ch.active && w.lives === 3 && ch.progress / ch.duration > 0.4) {
      return { ax: 0, az: 0, sprint: false, interact: true, crouch: false };
    }

    // Flee to cover and hide while Bram hunts. Sprint while fleeing: his
    // chase (4.3) beats a walk (3.4), and while carrying the knife even a
    // sprint (4.16) loses — so reach cover, don't outrun him. If already
    // inside a cover, hide there instead of running to another one.
    if (threatened && dist < safeDist + 2) {
      const inside = inCover(w);
      if (inside) {
        hideUntil = Math.max(hideUntil, w.time + 0.6);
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
      hideUntil = Math.max(hideUntil, w.time + 0.6);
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
    // far from the SITE, and not looking at the turkey. The distance is
    // per-leg, not one global 10 m: the cages have cover 2.6 m away and a
    // 2 s channel, so a 4 m window is enough (the channel is done in
    // bursts — progress is kept when the bot breaks off to hide). The
    // oven (3 s, cover right beside it) takes 7 m, the knife stash 8 m.
    // The old single 10 m rule made the bot wait ~3 minutes for the oven:
    // Bram's patrol passes within 10 m of the oven on most of its loop.
    const dSite = Math.hypot(bram.x - goal.site.x, bram.z - goal.site.z);
    // Oven: 4 m, not 4.5 — Bram's patrol passes (4,10) and (12,4), both
    // 7+ m from the oven, so a 7 m window almost never opens. The channel
    // is done in bursts with progress kept, so 4 m is enough. Grab: 4 m —
    // it is instant, the turkey only has to touch the site once. Windows
    // are tighter than last round on purpose: the bot meets Bram more
    // often, so the hunt is busier.
    const waitDist = goal.kind === 'cage' ? 3 : goal.kind === 'oven' ? 4 : goal.kind === 'stash' ? 5 : 4;
    // The window only gates the START of a leg, and it does NOT demand
    // Bram be patrolling: after a chase he searches for a long time, and
    // waiting for a patrol window pins the bot in cover for a minute.
    // What matters is that he is not ON the site, not chasing, and not
    // looking at the turkey — AND not standing next to the turkey
    // itself. The turkey waits in the cover BESIDE the site, so Bram can
    // be far from the site and still point-blank from the turkey: without
    // the dist check the bot steps out of cover into his arms while he
    // searches that very cover (three identical catches at (20,11.5)).
    // 3.5 m is enough: Bram closes at 4.5 m/s, so from 3.5 m he needs
    // 0.78 s to reach the turkey, and the bot flees 0.45 s after first
    // sight — it escapes. 5 m was needlessly strict and pinned the bot
    // in cover for minutes at a time.
    const windowOk = bram.state !== 'chase' && dSite > waitDist && !inBramCone(w) && dist > 3.5;
    // The window only gates the START of a leg. Once the turkey is
    // committed (a path to the goal is already planned), it keeps going —
    // re-checking the window mid-transit makes the bot abandon every run
    // the moment Bram drifts within 10 m, and it ends up waiting in the
    // middle of the room forever.
    const enRoute = pathTarget && Math.hypot(pathTarget.x - goal.site.x, pathTarget.z - goal.site.z) < 0.5;
    // Aggression bypasses the window — EXCEPT when Bram is standing on
    // the site (dSite <= waitDist). Without that guard the bot charges
    // into Bram's camp every 10 s, gets seen, flees, and re-alerts him to
    // 1.0 — so Bram never returns to patrol and the window never opens:
    // a perfect infinite loop. Waiting while Bram camps the site lets his
    // alertness decay and his search end, and then the window opens.
    const siteBlocked = dSite <= waitDist;
    if (goal.kind !== 'door' && !windowOk && !enRoute && (aggression < 0.5 || siteBlocked)) {
      // Hiding in a cover: stay crouched ONLY while Bram is close, chasing,
      // looking this way, or standing on the site. If he is far away and
      // not looking here, LEAVE the cover and go for the goal — waiting for
      // a perfect window is what pinned the bot in cover for a minute at a
      // time. The flee logic above is the safety net, not the window.
      const inside = inCover(w);
      const pinned = inside && (dist < 5 || bram.state === 'chase' || inBramCone(w) || dSite <= waitDist);
      if (pinned) {
        return { ax: 0, az: 0, sprint: false, interact: false, crouch: true };
      }
      if (!inside) {
        // Wait in the cover NEXT TO the goal for the cage and oven legs
        // (oven cover, cages cover) and for the knife grab (table cover):
        // waiting beside the objective turns the window into a 2 m dash.
        // The STASH is the exception — its site sits on Bram's patrol
        // route, so waiting beside it keeps drawing him there; for the
        // stash the bot waits in the cover farthest from Bram and dashes
        // in only when the window is clean. If Bram is standing on the
        // goal cover, fall back to the farthest cover.
        let cover = null;
        if (goal.kind === 'stash') {
          cover = waitCover(w);
        } else {
          let coverD = Infinity;
          for (const c of COVER) {
            const d = Math.hypot(c.x - goal.site.x, c.z - goal.site.z);
            if (d < coverD) { coverD = d; cover = c; }
          }
          if (cover && Math.hypot(cover.x - bram.x, cover.z - bram.z) < 4) cover = waitCover(w);
        }
        if (cover && Math.hypot(cover.x - t.x, cover.z - t.z) > 0.6) {
          if (!pathTarget || Math.hypot(pathTarget.x - cover.x, pathTarget.z - cover.z) > 0.5) {
            planTo(w, cover.x, cover.z);
          }
          const mv = followPath(w);
          return { ax: mv.x, az: mv.z, sprint: true, interact: false, crouch: false };
        }
        return { ax: 0, az: 0, sprint: false, interact: false, crouch: true };
      }
      // Inside a cover but Bram is far and not looking: fall through to
      // the goal leg below.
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
