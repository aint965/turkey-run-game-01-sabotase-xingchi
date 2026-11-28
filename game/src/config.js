// Sabotase Dapur — config: every tuning number and the authored kitchen layout.
// Units are metres; x runs west->east (0..24), z runs north->south (0..16).
// The room is one dense kitchen: the oven, the big table, the pantry, two
// cages, the drawer and the back door are all in reach of one camera.

export const ROOM = { w: 24, h: 16, wall: 0.5, wallH: 3.2 };

export const TURKEY = {
  r: 0.35,
  walk: 3.4,
  sprint: 5.2,
  crouchMul: 0.5,
  carryMul: 0.8,
  accelRate: 12,
  turnRate: 10,
};

export const BRAM = {
  patrol: 1.7,
  suspicious: 2.7,
  chase: 4.5,
  search: 2.4,
  catchDist: 0.95,
  visionPatrol: 8.0,
  visionSuspicious: 9.5,
  visionChase: 11.0,
  visionSearch: 9.5,
  // A lantern beam, not a radar dish: 0.72 rad half-angle (~82° total).
  // The turkey can cross behind him; the chase vision stays wide.
  coneHalf: 0.72,
  // Hearing: sprinting and channeling make noise; walking is quiet.
  // The radii are the game's tension dial: big enough that Bram is pulled
  // in when he is in the same area, small enough that a well-timed run
  // across the room does not summon him from the far side.
  hearSprint: 6.0,
  hearChannel: 8.0,
  hearOvenHeat: 4.0,
  // Reaction delay after first sighting, and the slowest state change.
  reactDelay: 0.25,
  minStateTime: 0.4,
  loseSightToSearch: 2.0,
  searchLookTime: 1.2,
  searchMaxTime: 12,
};

export const MISSIONS = {
  oven: { label: 'Padamkan oven', channel: 3.0, score: 500 },
  knife: { label: 'Sembunyikan pisau ukir', channel: 2.0, score: 500 },
  cage: { label: 'Bebaskan kalkun kandang', channel: 2.0, score: 500 },
};

export const SCORE = { corn: 50, mission: 500, lifeBonus: 200, timeBonusPerSec: 10 };

// Furniture: axis-aligned collision rectangles (centre + half extents).
// tall: blocks Bram's line of sight even when the turkey stands.
// low: blocks sight only when the turkey crouches behind it (a hiding spot).
export const FURNITURE = [
  { id: 'oven', kind: 'oven', x: 4.5, z: 0.95, hx: 1.15, hz: 0.8, tall: true },
  { id: 'table', kind: 'table', x: 8, z: 6, hx: 2.2, hz: 1.0, tall: false },
  { id: 'pantry', kind: 'pantry', x: 22.9, z: 5, hx: 0.6, hz: 1.3, tall: true },
  { id: 'cageA', kind: 'cage', x: 19.0, z: 12.6, hx: 0.75, hz: 0.75, tall: false },
  { id: 'cageB', kind: 'cage', x: 21.6, z: 12.6, hx: 0.75, hz: 0.75, tall: false },
  { id: 'drawer', kind: 'drawer', x: 13, z: 0.95, hx: 0.95, hz: 0.5, tall: true },
  { id: 'crate1', kind: 'crate', x: 12, z: 9, hx: 0.5, hz: 0.5, tall: true },
  { id: 'crate2', kind: 'crate', x: 13.2, z: 9.6, hx: 0.5, hz: 0.5, tall: true },
  { id: 'crate3', kind: 'crate', x: 5, z: 12, hx: 0.5, hz: 0.5, tall: true },
  { id: 'crate4', kind: 'crate', x: 16.5, z: 3.5, hx: 0.5, hz: 0.5, tall: true },
];

// Mission sites: where the turkey stands to channel, and the interaction point.
export const SITES = {
  oven: { x: 4.5, z: 2.6, r: 1.1, interact: { x: 4.5, z: 1.8 } },
  knifeGrab: { x: 8, z: 6, r: 1.5, interact: { x: 8, z: 7.6 } },
  knifeStash: { x: 13, z: 2.3, r: 1.1, interact: { x: 13, z: 1.5 } },
  cageA: { x: 19.0, z: 13.9, r: 1.0, interact: { x: 19.0, z: 13.35 } },
  cageB: { x: 21.6, z: 13.9, r: 1.0, interact: { x: 21.6, z: 13.35 } },
  door: { x: 20.5, z: 2.0, r: 1.2, interact: { x: 20.5, z: 1.2 } },
};

// Channel durations per mission kind (seconds of holding E).
export const CHANNELS = { oven: 3.0, stash: 2.0, cage: 2.0 };

// The oven's heat zone: standing here makes Bram notice the hiss.
export const OVEN_HEAT = { x: 4.5, z: 1.8, r: 2.6 };

export const WIN = {
  timeBonusSeconds: 300, // win bonus: +10 points per second under 5 minutes
};

// The back door's gap in the north wall, blocked while the door is locked.
export const DOOR_BLOCKER = { x: 20.5, z: 0.25, hx: 0.95, hz: 0.3 };


// Hiding spots: crouch inside one, stay still, and Bram cannot see you.
// occluder is the furniture rect that blocks his sight-line while you hide.
export const COVER = [
  { id: 'table', x: 8, z: 7.75, hx: 2.0, hz: 0.45, occluder: 'table' },
  { id: 'pantry', x: 22.0, z: 5, hx: 0.6, hz: 1.2, occluder: 'pantry' },
  { id: 'crates', x: 12.6, z: 9.3, hx: 1.7, hz: 1.1, occluder: 'crate1' },
  { id: 'cages', x: 20.3, z: 11.3, hx: 2.3, hz: 0.55, occluder: 'cageA' },
  { id: 'oven', x: 2.9, z: 1.0, hx: 0.7, hz: 0.9, occluder: 'oven' },
  { id: 'drawer', x: 11.6, z: 1.0, hx: 0.7, hz: 0.8, occluder: 'drawer' },
];

export const PATROL = [
  [12, 4],
  [17, 7],
  [19, 9],
  [12, 11],
  [4, 10],
  [5, 5],
  [6, 3],
  [16, 2],
];

// Si Kucing — ancaman kedua. Dua loop patroli yang BERGANTIAN (loop A di
// tengah dapur meja→peti, loop B di sisi utara oven→pantry), plus pola
// kedua: mengintai — dia menunduk dan merayap ke arah kalkun, lalu
// menerkam cepat kalau cukup dekat. Deterministik: waypoint tetap, timer
// berbasis waktu sim, tanpa RNG.
export const CAT_PATROL_A = [
  [10.5, 4],
  [15, 4],
  [15, 8.5],
  [10.5, 8.5],
];

export const CAT_PATROL_B = [
  [3.5, 5],
  [8, 3],
  [14, 3],
  [18, 5],
];

export const CAT = {
  speed: 1.3,
  vision: 4.5,
  coneHalf: 0.55,
  alertTime: 1.0,
  cooldown: 3.0,
  alertBoost: 0.45,
  // Stalk: every 22 s of sim time the cat crouches and creeps toward the
  // turkey for up to 4 s; within 2.5 m it dashes at 3.4 m/s for up to
  // 1.2 s, and a touch (0.7 m) is a meow that alerts Bram.
  stalkInterval: 22,
  stalkDuration: 5,
  stalkSpeed: 0.9,
  dashSpeed: 3.4,
  dashTime: 1.2,
  dashRange: 3.0,
  touchDist: 0.7,
};

export const START = { x: 2, z: 13.5 };
export const DOOR = { x: 20.5, z: 0.75 };

// Corn is score only — the HUD says so. Ten pickups, jittered per seed.
export const CORN_BASE = [
  [2, 3], [6, 10], [10, 13], [14, 6], [17, 10],
  [11, 2.5], [20, 8], [3, 14], [15, 13.5], [22, 14],
];

export const CAMERA = { height: 11.5, back: 8.0, fov: 50, followRate: 6, lookAhead: 0.35 };
