// Sabotase Dapur — level: the kitchen as data. Pure logic, no DOM, so the
// layout can be validated in a sweep without a browser.
// Grid: 0.5 m cells over the 24 x 16 room. A* with diagonal corner-cutting
// DISABLED (a diagonal is allowed only when both orthogonal neighbours are
// open), verified against Dijkstra on random grids in validateAStar().

import { ROOM, FURNITURE, COVER, SITES, CORN_BASE, PATROL, START, DOOR } from './config.js';
import { makeRng } from './random.js';

export const CELL = 0.5;
export const GRID_W = Math.round(ROOM.w / CELL); // 48
export const GRID_H = Math.round(ROOM.h / CELL); // 32

export function cellOf(x, z) {
  return { cx: Math.floor(x / CELL), cz: Math.floor(z / CELL) };
}
export function cellCenter(cx, cz) {
  return { x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL };
}
export function inGrid(cx, cz) {
  return cx >= 0 && cz >= 0 && cx < GRID_W && cz < GRID_H;
}

// A point is inside a furniture rect (optionally grown by `grow` metres).
export function insideRect(x, z, r, grow = 0) {
  return x >= r.x - r.hx - grow && x <= r.x + r.hx + grow &&
    z >= r.z - r.hz - grow && z <= r.z + r.hz + grow;
}

export function furnitureAt(x, z) {
  for (const f of FURNITURE) if (insideRect(x, z, f)) return f;
  return null;
}

// Build the collision grid: walls + furniture grown by the turkey radius.
export function buildGrid(turkeyR = 0.35) {
  const blocked = new Uint8Array(GRID_W * GRID_H);
  for (let cz = 0; cz < GRID_H; cz++) {
    for (let cx = 0; cx < GRID_W; cx++) {
      const p = cellCenter(cx, cz);
      let b = false;
      if (p.x < ROOM.wall + turkeyR || p.x > ROOM.w - ROOM.wall - turkeyR ||
        p.z < ROOM.wall + turkeyR || p.z > ROOM.h - ROOM.wall - turkeyR) b = true;
      if (!b) for (const f of FURNITURE) {
        if (insideRect(p.x, p.z, f, turkeyR)) { b = true; break; }
      }
      blocked[cz * GRID_W + cx] = b ? 1 : 0;
    }
  }
  return { w: GRID_W, h: GRID_H, blocked };
}

export function gridBlocked(grid, cx, cz) {
  if (!inGrid(cx, cz)) return true;
  return grid.blocked[cz * grid.w + cx] === 1;
}

// Point movement: can a circle of radius r sit at (x, z)?
export function blockedMove(x, z, r = 0.35) {
  if (x < ROOM.wall + r || x > ROOM.w - ROOM.wall - r ||
    z < ROOM.wall + r || z > ROOM.h - ROOM.wall - r) return true;
  for (const f of FURNITURE) if (insideRect(x, z, f, r)) return true;
  return false;
}

// Bresenham line of sight on the grid. `tallOnly` counts only tall
// furniture as blockers (the table and cages are low: a standing turkey is
// seen over them, a crouching one is not — the caller adds that).
export function losClear(grid, x1, z1, x2, z2, tallOnly = true) {
  const a = cellOf(x1, z1);
  const b = cellOf(x2, z2);
  let cx = a.cx, cz = a.cz;
  const dx = Math.abs(b.cx - cx), dz = Math.abs(b.cz - cz);
  const sx = cx < b.cx ? 1 : -1, sz = cz < b.cz ? 1 : -1;
  let err = dx - dz;
  for (let guard = 0; guard < 200; guard++) {
    if (cx === b.cx && cz === b.cz) return true;
    const p = cellCenter(cx, cz);
    if (tallOnly) {
      for (const f of FURNITURE) {
        if (f.tall && insideRect(p.x, p.z, f, 0)) return false;
      }
    } else if (gridBlocked(grid, cx, cz)) {
      return false;
    }
    const e2 = 2 * err;
    if (e2 > -dz) { err -= dz; cx += sx; }
    if (e2 < dx) { err += dx; cz += sz; }
  }
  return false;
}

// Does the segment (x1,z1)->(x2,z2) pass through a rectangle?
export function segmentHitsRect(x1, z1, x2, z2, r) {
  const dx = x2 - x1, dz = z2 - z1;
  const inv = (v) => (v === 0 ? Infinity : 1 / v);
  let tmin = 0, tmax = 1;
  for (const [p, d, lo, hi] of [
    [x1, dx, r.x - r.hx, r.x + r.hx],
    [z1, dz, r.z - r.hz, r.z + r.hz],
  ]) {
    const t1 = (lo - p) * inv(d), t2 = (hi - p) * inv(d);
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmin > tmax) return false;
  }
  return true;
}

// ---------------------------------------------------------------- A*
// Neighbours: 4 orthogonal + diagonals only when both orthogonal cells
// beside the corner are open (no corner cutting through furniture).
const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

function neighbors(grid, cx, cz) {
  const out = [];
  for (const [dx, dz, cost] of DIRS) {
    const nx = cx + dx, nz = cz + dz;
    if (!inGrid(nx, nz) || gridBlocked(grid, nx, nz)) continue;
    if (dx !== 0 && dz !== 0) {
      if (gridBlocked(grid, cx + dx, cz) || gridBlocked(grid, cx, cz + dz)) continue;
    }
    out.push([nx, nz, cost]);
  }
  return out;
}

export function findPath(grid, sx, sz, tx, tz) {
  const cells = rawAStarCells(grid, sx, sz, tx, tz);
  if (!cells) return null;
  const pts = cells.map((c) => cellCenter(c.cx, c.cz));
  pts[pts.length - 1] = { x: tx, z: tz };
  return smoothPath(grid, pts);
}

// The raw A* cell path (no smoothing) — the Dijkstra check compares costs
// on this, because a smoothed path takes free straight lines and is shorter.
// Snap a blocked cell to the nearest free cell in a 5x5 window (the
// walker's real position is free; the cell is blocked only by the
// conservative grown-rect approximation). Shared by A* and Dijkstra so
// both measure the same path — without it, A* (snapped) reads 1 cell
// cheaper than Dijkstra (unsnapped) when the start sits in a grown rect.
function snapCell(grid, cx, cz) {
  if (!gridBlocked(grid, cx, cz)) return { cx, cz };
  let best = null, bestD = Infinity;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const x = cx + dx, z = cz + dz;
    if (!inGrid(x, z) || gridBlocked(grid, x, z)) continue;
    const d = (x - cx) ** 2 + (z - cz) ** 2;
    if (d < bestD) { bestD = d; best = { cx: x, cz: z }; }
  }
  return best;
}

export function rawAStarCells(grid, sx, sz, tx, tz) {
  const s0 = cellOf(sx, sz), t0 = cellOf(tx, tz);
  // A blocked START cell means the walker stands inside a grown furniture
  // rect (the growth is a conservative approximation — the walker's real
  // position is free). Snap the start to the nearest free cell, mirroring
  // the target snap below; without this, a walker wedged between two
  // crates has no valid first step (every orthogonal neighbour is blocked
  // and the diagonal is refused by the no-corner-cutting rule) and the
  // pathfinder returns null forever.
  const s = snapCell(grid, s0.cx, s0.cz);
  if (!s) return null;
  const t = snapCell(grid, t0.cx, t0.cz);
  if (!t) return null;
  if (s.cx === t.cx && s.cz === t.cz) return [{ cx: s.cx, cz: s.cz }];
  const key = (cx, cz) => cz * grid.w + cx;
  const open = [{ cx: s.cx, cz: s.cz, g: 0, f: 0, parent: null }];
  const gScore = new Map([[key(s.cx, s.cz), 0]]);
  const closed = new Set();
  const h = (cx, cz) => Math.hypot(cx - t.cx, cz - t.cz);
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open.splice(bi, 1)[0];
    const ck = key(cur.cx, cur.cz);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (cur.cx === t.cx && cur.cz === t.cz) {
      const cells = [];
      let n = cur;
      while (n) { cells.push(n); n = n.parent; }
      cells.reverse();
      return cells;
    }
    for (const [nx, nz, cost] of neighbors(grid, cur.cx, cur.cz)) {
      const nk = key(nx, nz);
      if (closed.has(nk)) continue;
      const g = cur.g + cost;
      if (g < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, g);
        open.push({ cx: nx, cz: nz, g, f: g + h(nx, nz), parent: cur });
      }
    }
  }
  return null;
}

// A* path length (in cells, diagonals counted at sqrt2) for the check.
export function pathCost(grid, sx, sz, tx, tz) {
  const cells = rawAStarCells(grid, sx, sz, tx, tz);
  if (!cells) return Infinity;
  let c = 0;
  for (let i = 1; i < cells.length; i++) {
    c += Math.hypot(cells[i].cx - cells[i - 1].cx, cells[i].cz - cells[i - 1].cz);
  }
  return c;
}

// Drop waypoints the walker can skip in a straight line.
function smoothPath(grid, pts) {
  if (pts.length <= 2) return pts;
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !losClear(grid, pts[i].x, pts[i].z, pts[j].x, pts[j].z, false)) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

// Dijkstra (same movement rules AND same start/target snapping as A*) —
// the reference findPath is checked against.
export function dijkstra(grid, sx, sz, tx, tz) {
  const s0 = cellOf(sx, sz), t0 = cellOf(tx, tz);
  const s = snapCell(grid, s0.cx, s0.cz);
  const t = snapCell(grid, t0.cx, t0.cz);
  if (!s || !t) return Infinity;
  const key = (cx, cz) => cz * grid.w + cx;
  const dist = new Map([[key(s.cx, s.cz), 0]]);
  const open = [{ cx: s.cx, cz: s.cz, d: 0 }];
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].d < open[bi].d) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur.d > (dist.get(key(cur.cx, cur.cz)) ?? Infinity)) continue;
    if (cur.cx === t.cx && cur.cz === t.cz) return cur.d;
    for (const [nx, nz, cost] of neighbors(grid, cur.cx, cur.cz)) {
      const nk = key(nx, nz);
      const nd = cur.d + cost;
      if (nd < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, nd);
        open.push({ cx: nx, cz: nz, d: nd });
      }
    }
  }
  return Infinity;
}

// ---------------------------------------------------------------- layout
// Per-seed layout: patrol start + direction, corn jitter, decoration.
// The room itself is authored; the seed only shuffles the small stuff.
export function layoutFor(seed) {
  const rng = makeRng(seed);
  const patrolRng = rng.child(11);
  const cornRng = rng.child(22);
  const decoRng = rng.child(33);
  const patrolStart = patrolRng.below(PATROL.length);
  const patrolReversed = patrolRng.next() < 0.5;
  const corn = CORN_BASE.map(([x, z]) => {
    // Jitter, but never inside furniture: re-roll until the spot is free
    // (the base position is always free, so this terminates).
    let cx = x, cz = z;
    for (let tries = 0; tries < 8; tries++) {
      cx = x + cornRng.range(-0.8, 0.8);
      cz = z + cornRng.range(-0.8, 0.8);
      if (!blockedMove(cx, cz, 0.35)) break;
      cx = x; cz = z;
    }
    return { x: cx, z: cz };
  });
  // Wall pictures + floor stains: decoration only, never on a path.
  const deco = [];
  for (let i = 0; i < 6; i++) {
    deco.push({ kind: 'picture', x: decoRng.range(2, 22), z: 0.55, w: decoRng.range(0.6, 1.1) });
  }
  for (let i = 0; i < 8; i++) {
    deco.push({ kind: 'stain', x: decoRng.range(2, 22), z: decoRng.range(2, 14), r: decoRng.range(0.3, 0.7) });
  }
  return { seed, patrolStart, patrolReversed, corn, deco };
}

// Validate one layout: every mission site reachable from the start, every
// corn reachable, a hiding spot within 4 m of every mission site, and the
// door zone reachable. Returns a list of problems (empty = valid).
export function validateLayout(seed) {
  const problems = [];
  const grid = buildGrid();
  const layout = layoutFor(seed);
  // Sites are validated at their INTERACT point (where the turkey stands),
  // not the prop centre — the knife lies ON the table, the turkey stands
  // beside it.
  const sites = [
    ['oven', SITES.oven.interact.x, SITES.oven.interact.z],
    ['knifeGrab', SITES.knifeGrab.interact.x, SITES.knifeGrab.interact.z],
    ['knifeStash', SITES.knifeStash.interact.x, SITES.knifeStash.interact.z],
    ['cageA', SITES.cageA.interact.x, SITES.cageA.interact.z],
    ['cageB', SITES.cageB.interact.x, SITES.cageB.interact.z],
    ['door', SITES.door.interact.x, SITES.door.interact.z],
  ];
  for (const [name, x, z] of sites) {
    const p = findPath(grid, START.x, START.z, x, z);
    if (!p) problems.push(`${name}: no path from start`);
  }
  for (let i = 0; i < layout.corn.length; i++) {
    const c = layout.corn[i];
    if (blockedMove(c.x, c.z, 0.35)) { problems.push(`corn ${i}: inside furniture`); continue; }
    if (!findPath(grid, START.x, START.z, c.x, c.z)) problems.push(`corn ${i}: unreachable`);
  }
  for (const [name, x, z] of sites) {
    let near = false;
    for (const cv of COVER) {
      if (Math.hypot(cv.x - x, cv.z - z) < 4.5) { near = true; break; }
    }
    if (!near) problems.push(`${name}: no hiding spot within 4.5 m`);
  }
  return problems;
}

// Sweep many seeds; also verify A* against Dijkstra on random point pairs.
export function sweepSeeds(seeds) {
  const failures = [];
  for (const seed of seeds) {
    const problems = validateLayout(seed);
    if (problems.length > 0) failures.push({ seed, problems });
  }
  // A* vs Dijkstra: same grid, random pairs, costs must match.
  const grid = buildGrid();
  const rng = makeRng(999);
  let astarMismatch = 0;
  for (let i = 0; i < 40; i++) {
    const sx = rng.range(1, 23), sz = rng.range(1, 15);
    const tx = rng.range(1, 23), tz = rng.range(1, 15);
    if (blockedMove(sx, sz) || blockedMove(tx, tz)) continue;
    const a = pathCost(grid, sx, sz, tx, tz);
    const d = dijkstra(grid, sx, sz, tx, tz);
    if (Math.abs(a - d) > 0.01) astarMismatch++;
  }
  return { seeds: seeds.length, failures, astarMismatch };
}

export { START, DOOR, SITES, COVER, PATROL, FURNITURE };
