// Sabotase Dapur — main: the Game class. One fixed-step sim (1/60 s) shared
// by the rAF loop, the bot driver and the screenshot hooks, so a bot run and
// a human run are the same game. The sim owns every number; the renderer
// only draws what the sim says.
//
// Rules the sim enforces:
//  - ALL THREE missions gate the win; corn is score-only (the HUD says so).
//  - Mission progress is KEPT on catch — never reset.
//  - Bram's catch costs a life and respawns the turkey at the start corner.
//  - The door opens only after every mission; walking into the gap wins.
//
// Bram's brain lives in ai.js: one sensor writes to a Blackboard on a 7 Hz
// timer, the FSM reads those facts. This file feeds it a noise queue and
// reacts to its onSpotted / onCaught events.

import { ROOM, SITES, COVER, FURNITURE, BRAM, CHANNELS, OVEN_HEAT, TURKEY, CAMERA, WIN, DOOR_BLOCKER, START, DOOR, CAT } from './config.js';
import { layoutFor, buildGrid, insideRect } from './level.js';
import { createBram, updateBram, sightLineEnd } from './ai.js';
import { createCat, updateCat } from './cat.js';
import { createInput } from './input.js';
import { sfx } from './audio.js';
import { Feel, FEEL_SMALL, FEEL_MEDIUM, FEEL_LARGE } from './feel.js';
import { WorldRenderer } from './render.js';
import { createBot } from './bot.js';
import { makeRng, clamp, distance } from './random.js';

const DT = 1 / 60;

function wallRects() {
  return [
    { x: 9.8, z: 0.25, hx: 9.8, hz: 0.25 }, // north, west of the door gap
    { x: 22.7, z: 0.25, hx: 1.3, hz: 0.25 }, // north, east of the gap
    { x: 12, z: 15.75, hx: 12, hz: 0.25 }, // south
    { x: 0.25, z: 8, hx: 0.25, hz: 8 }, // west
    { x: 23.75, z: 8, hx: 0.25, hz: 8 }, // east
  ];
}

// Circle vs a list of rects, grown-rect test (same approximation the grid
// uses, so the sim and the pathfinder agree about what is blocked).
function circleHitsRects(x, z, r, rects) {
  for (const rect of rects) if (insideRect(x, z, rect, r)) return true;
  return false;
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.input = createInput();
    this.feel = new Feel();
    this.renderer = new WorldRenderer(canvas);
    this.bot = createBot(() => this);
    this.state = 'title';
    this.seed = 7;
    this.time = 0;
    this.score = 0;
    this.cornCount = 0;
    this.lives = 3;
    this.missions = { oven: false, knife: false, cageA: false, cageB: false };
    this.channelProgress = { oven: 0, stash: 0, cageA: 0, cageB: 0 };
    this.channel = null;
    this.carryingKnife = false;
    this.knifeState = 'table';
    this.cageOpen = [false, false];
    this.doorLocked = true;
    this.turkey = {
      x: START.x, z: START.z, vx: 0, vz: 0, facing: 0,
      speed: 0, sprinting: false, moving: false, crouching: false,
      hidden: false, invuln: 0,
    };
    this.bram = null;
    this.cat = null;
    this.grid = null;
    this.layout = null;
    this.corn = [];
    this.noiseQueue = [];
    this.runTransitions = [];
    this.trace = [];
    this._trLen = 0;
    this._noiseT = 0;
    this._heatT = 0;
    this._tickT = 0;
    this._hudT = 0;
    this._caught = false;
    this._acc = 0;
    this._last = 0;
    this._msg = '';
    this._msgT = 0;
    this.rng = null;
    this.colliders = [];
    this.ready = false;
  }

  get playing() {
    return this.state === 'playing';
  }

  async init(seed = 7) {
    this.seed = seed;
    this.layout = layoutFor(seed);
    this.grid = buildGrid();
    this.rng = makeRng(seed);
    this.corn = this.layout.corn.map((c) => ({ ...c, got: false }));
    this.updateColliders();
    this.resetBram();
    this.cat = createCat();
    await this.renderer.loadAssets();
    this.renderer.build(this.layout);
    this.resetRun();
    this.bindUI();
    this.ready = true;
    window.__game = this;
    return this;
  }

  // The door gap is blocked while the door is locked; it opens with it.
  updateColliders() {
    this.colliders = [...wallRects(), ...FURNITURE];
    if (this.doorLocked) this.colliders.push(DOOR_BLOCKER);
  }

  // Bram starts in the south-east, one step from the cages: his opening
  // sweep passes the cages in the first seconds, so the two cage missions
  // are never free. His first patrol target is the cage-side waypoint.
  resetBram() {
    this.bram = createBram(18, 9, 1, false);
    this._trLen = 0;
  }

  resetCat() {
    this.cat = createCat();
  }

  resetRun() {
    this.time = 0;
    this.score = 0;
    this.cornCount = 0;
    this.lives = 3;
    this.missions = { oven: false, knife: false, cageA: false, cageB: false };
    this.channelProgress = { oven: 0, stash: 0, cageA: 0, cageB: 0 };
    this.channel = null;
    this.carryingKnife = false;
    this.knifeState = 'table';
    this.cageOpen = [false, false];
    this.doorLocked = true;
    this.noiseQueue.length = 0;
    this.runTransitions = [];
    this.trace = [];
    this._trLen = 0;
    this.turkey.x = START.x; this.turkey.z = START.z;
    this.turkey.vx = 0; this.turkey.vz = 0;
    this.turkey.facing = 0; this.turkey.invuln = 0;
    this.turkey.crouching = false; this.turkey.sprinting = false;
    this.turkey.hidden = false;
    for (const c of this.corn) c.got = false;
    this.resetBram();
    this.resetCat();
    this.updateColliders();
    this.renderer.resetKnife();
    this.renderer.camTarget = { x: START.x, z: START.z };
    this.renderer.freedTurkeys.forEach((ft) => {
      ft.state = 'hidden';
      ft.group.visible = false;
    });
    this.feel = new Feel();
    this.input.clear();
    this._msg = '';
    this._caught = false;
    this.catMeows = 0; // how many times the cat's meow alerted Bram
    this.catStalks = 0; // how many times the cat entered stalk mode
    this.catDashes = 0; // how many times the cat dashed at the turkey
  }

  start() {
    this.resetRun();
    this.state = 'playing';
    sfx.unlock();
    this.showScreen(null);
    this.setMessage('Sabotase semua persiapan, lalu kabur lewat pintu belakang!');
  }

  // --- UI ---
  bindUI() {
    const $ = (id) => document.getElementById(id);
    $('btn-start')?.addEventListener('click', () => this.start());
    $('btn-resume')?.addEventListener('click', () => this.togglePause());
    $('btn-restart')?.addEventListener('click', () => this.start());
    $('btn-restart-win')?.addEventListener('click', () => this.start());
    $('btn-restart-over')?.addEventListener('click', () => this.start());
    $('btn-mute')?.addEventListener('click', () => this.toggleMute());
    $('btn-mute-pause')?.addEventListener('click', () => this.toggleMute());
    // Touch controls: joystick + action buttons route through the same actions.
    const joy = $('touch-joy');
    if (joy && 'ontouchstart' in window) {
      $('touch').style.display = 'block';
      let joyId = null;
      const setJoy = (t) => {
        const r = joy.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const dx = clamp((t.clientX - cx) / (r.width / 2), -1, 1);
        const dy = clamp((t.clientY - cy) / (r.height / 2), -1, 1);
        this.input.setTouchMove(dx, dy, Math.hypot(dx, dy) > 0.2);
      };
      joy.addEventListener('touchstart', (e) => { joyId = e.changedTouches[0].identifier; setJoy(e.changedTouches[0]); e.preventDefault(); }, { passive: false });
      joy.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === joyId) setJoy(t); e.preventDefault(); }, { passive: false });
      joy.addEventListener('touchend', () => { joyId = null; this.input.setTouchMove(0, 0, false); });
      const bindBtn = (id, action) => {
        const el = $(id);
        if (!el) return;
        el.addEventListener('touchstart', (e) => { this.input.setTouchButton(action, true); e.preventDefault(); }, { passive: false });
        el.addEventListener('touchend', () => this.input.setTouchButton(action, false));
      };
      bindBtn('touch-sprint', 'sprint');
      bindBtn('touch-interact', 'interact');
      bindBtn('touch-crouch', 'crouch');
    }
  }

  showScreen(name) {
    for (const id of ['screen-title', 'screen-pause', 'screen-win', 'screen-over']) {
      const el = document.getElementById(id);
      if (el) el.style.display = id === `screen-${name}` ? 'flex' : 'none';
    }
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.showScreen('pause');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.showScreen(null);
    }
  }

  toggleMute() {
    const m = sfx.toggleMute();
    const el = document.getElementById('mute-state');
    if (el) el.textContent = m ? 'Suara: MATI (M)' : 'Suara: NYALA (M)';
    return m;
  }

  setMessage(msg, dur = 4) {
    this._msg = msg;
    this._msgT = dur;
    const el = document.getElementById('hud-msg');
    if (el) el.textContent = msg;
  }

  // --- one fixed sim step (the driver calls this directly) ---
  stepSim(dt = DT) {
    if (this.state !== 'playing') return;
    this.time += dt;
    this.input.update(dt);
    this.updateTurkey(dt);
    this.updateChannel(dt);
    // Hiding is a sim fact the sensor reads: crouched, still, in cover.
    this.turkey.hidden = this.isHidden();
    const prevState = this.bram.state;
    updateBram(this.bram, this.turkey, { grid: this.grid, time: this.time, noise: this.noiseQueue }, dt, {
      onSpotted: () => {
        sfx.spotted();
        this.feel.feedback(FEEL_LARGE, { x: this.bram.x, z: this.bram.z });
        this.setMessage('BRAM MENDEKAT! Sembunyi atau lari!', 2.5);
      },
      onCaught: () => { this._caught = true; },
    });
    // Drain Bram's transition log into the run-level log (resetBram on
    // catch replaces the object, so the run log must outlive it).
    if (this.bram.transitions.length > this._trLen) {
      this.runTransitions.push(...this.bram.transitions.slice(this._trLen));
      this._trLen = this.bram.transitions.length;
    }
    // Si Kucing patrols and reports: its meow writes the turkey's
    // position into Bram's Blackboard, so Bram comes to investigate.
    updateCat(this.cat, this.turkey, this.grid, this.time, dt, {
      onMeow: () => sfx.meow(),
      onAlert: (pos) => {
        this.catMeows++;
        this.bram.bb.alertness = Math.min(1, this.bram.bb.alertness + CAT.alertBoost);
        this.bram.bb.heardAt = pos;
        this.bram.bb.heardTime = this.time;
        this.setMessage('Si Kucing melihatmu! Dia mengeong — Bram dengar!', 2.5);
      },
      onStalk: () => { this.catStalks++; },
      onDash: () => { this.catDashes++; },
    });
    if (this.bram.state !== prevState && this.bram.state === 'suspicious') sfx.alert();
    sfx.setTension(this.bram.state === 'chase' ? 1 : this.bram.state === 'suspicious' || this.bram.state === 'search' ? 0.6 : 0);
    if (this._caught) {
      this._caught = false;
      this.onCaught();
      if (this.state !== 'playing') return;
    }
    this.updatePickups(dt);
    this.updateDoor(dt);
    if (this._msgT > 0) this._msgT -= dt;
    this._hudT -= dt;
    if (this._hudT <= 0) {
      this._hudT = 0.1;
      this.updateHUD();
    }
  }

  updateTurkey(dt) {
    const t = this.turkey;
    let ax = 0, az = 0, sprint = false, interact = false, crouch = false;
    if (this.bot.mode) {
      const b = this.bot.step(dt, this);
      ax = b.ax; az = b.az; sprint = b.sprint; interact = b.interact; crouch = b.crouch;
    } else {
      const a = this.input.axis();
      ax = a.x; az = a.z;
      sprint = this.input.sprinting();
      interact = this.input.interacting();
      crouch = this.input.crouching();
    }
    this._botInteract = interact;
    const carrying = this.carryingKnife ? TURKEY.carryMul : 1;
    let target = TURKEY.walk * carrying;
    if (sprint && !crouch) target = TURKEY.sprint * carrying;
    if (crouch) target = TURKEY.walk * TURKEY.crouchMul;
    const len = Math.hypot(ax, az);
    t.moving = len > 0.05;
    t.sprinting = sprint && t.moving && !crouch;
    t.crouching = crouch;
    if (t.moving) {
      t.facing = Math.atan2(ax, az);
      const rate = TURKEY.accelRate;
      t.vx += ((ax / len) * target - t.vx) * (1 - Math.exp(-rate * dt));
      t.vz += ((az / len) * target - t.vz) * (1 - Math.exp(-rate * dt));
    } else {
      const rate = 10;
      t.vx *= Math.exp(-rate * dt);
      t.vz *= Math.exp(-rate * dt);
    }
    t.speed = Math.hypot(t.vx, t.vz);
    // Move with collision: try x, then z, so the turkey slides along walls.
    const r = TURKEY.r;
    const nx = t.x + t.vx * dt;
    if (!circleHitsRects(nx, t.z, r, this.colliders)) t.x = nx;
    const nz = t.z + t.vz * dt;
    if (!circleHitsRects(t.x, nz, r, this.colliders)) t.z = nz;
    t.x = clamp(t.x, 0.6, ROOM.w - 0.6);
    t.z = clamp(t.z, 0.6, ROOM.h - 0.6);
    if (t.invuln > 0) t.invuln -= dt;
    // Noise: sprinting is loud, channeling is loud, walking is quiet.
    this._noiseT -= dt;
    if (this._noiseT <= 0) {
      this._noiseT = 0.5;
      if (t.sprinting) this.noiseAt(t.x, t.z, BRAM.hearSprint, 0.5);
      if (this.channel && this.channel.active) this.noiseAt(t.x, t.z, BRAM.hearChannel, 0.7);
    }
    // The oven's heat zone hisses even when nobody channels — but a
    // HIDDEN turkey is still and silent, so it makes no hiss. Without
    // this, a turkey hiding in the oven cover broadcasts its own position
    // every 0.5 s and Bram camps on top of it forever: a deadlock where
    // the turkey cannot leave (Bram is within 5 m) and Bram never leaves
    // (he keeps hearing the hiss).
    this._heatT -= dt;
    if (!this.missions.oven && !t.hidden && this._heatT <= 0) {
      this._heatT = 0.5;
      if (distance(t.x, t.z, OVEN_HEAT.x, OVEN_HEAT.z) < OVEN_HEAT.r) {
        this.noiseAt(t.x, t.z, BRAM.hearOvenHeat, 0.3);
      }
    }
  }

  noiseAt(x, z, radius, strength = 0.5) {
    this.noiseQueue.push({ x, z, radius, strength });
  }

  updateChannel(dt) {
    const t = this.turkey;
    const near = (site) => distance(t.x, t.z, site.interact.x, site.interact.z) < site.r;
    let active = null;
    const interacting = this._botInteract ?? this.input.interacting();
    if (interacting) {
      if (!this.missions.oven && near(SITES.oven)) active = { kind: 'oven', site: SITES.oven, progress: this.channelProgress.oven, duration: CHANNELS.oven };
      else if (this.carryingKnife && near(SITES.knifeStash)) active = { kind: 'stash', site: SITES.knifeStash, progress: this.channelProgress.stash, duration: CHANNELS.stash };
      else if (!this.missions.cageA && near(SITES.cageA)) active = { kind: 'cageA', site: SITES.cageA, progress: this.channelProgress.cageA, duration: CHANNELS.cage };
      else if (!this.missions.cageB && near(SITES.cageB)) active = { kind: 'cageB', site: SITES.cageB, progress: this.channelProgress.cageB, duration: CHANNELS.cage };
    }
    if (active) {
      active.progress += dt;
      this.channelProgress[active.kind] = active.progress;
      this.channel = { ...active, active: true, x: active.site.interact.x, z: active.site.interact.z };
      this._tickT -= dt;
      if (this._tickT <= 0) {
        this._tickT = 0.25;
        sfx.channelTick();
      }
      if (active.progress >= active.duration) this.completeMission(active.kind);
    } else {
      this.channel = null;
      // The knife grab is instant: touch it while standing beside the table.
      if (interacting && !this.carryingKnife && !this.missions.knife && near(SITES.knifeGrab)) {
        this.carryingKnife = true;
        this.knifeState = 'carried';
        sfx.clatter();
        this.feel.feedback(FEEL_MEDIUM, { x: t.x, z: t.z });
        this.setMessage('Pisau di tanganmu! Bawa ke laci dan sembunyikan. Kamu lebih lambat dan lebih terlihat sekarang.');
      }
    }
  }

  completeMission(kind) {
    const t = this.turkey;
    this.channel = null;
    this.trace.push({ t: +this.time.toFixed(1), event: `mission:${kind}`, turkey: [+t.x.toFixed(1), +t.z.toFixed(1)], bram: [+this.bram.x.toFixed(1), +this.bram.z.toFixed(1)], bramState: this.bram.state });
    if (kind === 'oven') {
      this.missions.oven = true;
      this.score += 500;
      sfx.mission();
      sfx.hiss();
      this.feel.feedback(FEEL_LARGE, { x: SITES.oven.x, z: SITES.oven.z });
      this.setMessage('Oven padam! Uap mendesis — Bram pasti dengar itu.');
    } else if (kind === 'stash') {
      this.missions.knife = true;
      this.carryingKnife = false;
      this.knifeState = 'stashed';
      this.score += 500;
      sfx.mission();
      sfx.clatter();
      this.feel.feedback(FEEL_LARGE, { x: SITES.knifeStash.x, z: SITES.knifeStash.z });
      this.setMessage('Pisau tersembunyi di laci!');
    } else if (kind === 'cageA' || kind === 'cageB') {
      this.missions[kind] = true;
      this.score += 500;
      sfx.mission();
      sfx.cage();
      const i = kind === 'cageA' ? 0 : 1;
      this.cageOpen[i] = true;
      const cage = kind === 'cageA' ? SITES.cageA : SITES.cageB;
      this.feel.feedback(FEEL_LARGE, { x: cage.x, z: cage.z });
      this.renderer.freeTurkey(i, { x: cage.x, z: cage.z + 0.5 }, { x: 19 + i * 2.5, z: 3.2 });
      this.setMessage('Kalkun bebas! Dia lari ke pintu belakang!');
    }
    this.checkDoorUnlock();
  }

  checkDoorUnlock() {
    if (!this.doorLocked) return;
    if (this.missions.oven && this.missions.knife && this.missions.cageA && this.missions.cageB) {
      this.doorLocked = false;
      this.updateColliders();
      // Opening the door is LOUD: Bram hears it and comes to look.
      this.noiseAt(DOOR.x, DOOR.z, 99, 1);
      sfx.door();
      this.feel.feedback(FEEL_LARGE, { x: DOOR.x, z: DOOR.z });
      this.setMessage('PINTU BELAKANG TERBUKA! Lari ke sana — Bram sedang menuju ke situ!');
    }
  }

  onCaught() {
    const t = this.turkey;
    this.trace.push({ t: +this.time.toFixed(1), event: 'caught', turkey: [+t.x.toFixed(1), +t.z.toFixed(1)], bram: [+this.bram.x.toFixed(1), +this.bram.z.toFixed(1)], bramState: this.bram.state, missions: { ...this.missions }, carryingKnife: this.carryingKnife });
    this.lives--;
    sfx.caught();
    this.feel.feedback(FEEL_LARGE, { x: t.x, z: t.z });
    this.feel.flash = 0.6;
    this.feel.flashColor = 0xff3b2e;
    if (this.lives <= 0) {
      this.state = 'over';
      sfx.lose();
      this.bot.setMode(null);
      this.showScreen('over');
      const el = document.getElementById('over-score');
      if (el) el.textContent = `Skor ${this.score} · ${this.missionsDone()}/3 misi · ${this.fmtTime(this.time)}`;
      return;
    }
    // Respawn: turkey back at the start corner, Bram back to patrol far
    // away. Mission progress is KEPT — the catch costs a life, not the run.
    t.x = START.x; t.z = START.z;
    t.vx = 0; t.vz = 0;
    t.invuln = 3;
    this.resetBram();
    this.renderer.camTarget = { x: START.x, z: START.z };
    this.setMessage(`Ketangkap! Sisa ${this.lives} nyawa. Misi tetap tersimpan — coba lagi!`);
  }

  missionsDone() {
    return (this.missions.oven ? 1 : 0) + (this.missions.knife ? 1 : 0) +
      (this.missions.cageA ? 1 : 0) + (this.missions.cageB ? 1 : 0);
  }

  updatePickups(dt) {
    const t = this.turkey;
    for (let i = 0; i < this.corn.length; i++) {
      const c = this.corn[i];
      if (c.got) continue;
      if (distance(t.x, t.z, c.x, c.z) < 0.7) {
        c.got = true;
        this.cornCount++;
        this.score += 50;
        sfx.pickup();
        this.feel.feedback(FEEL_SMALL, { x: c.x, z: c.z });
        this.renderer.cornMeshes[i].visible = false;
      }
    }
  }

  updateDoor(dt) {
    if (this.doorLocked) return;
    const t = this.turkey;
    if (distance(t.x, t.z, DOOR.x, DOOR.z) < 0.9) {
      const bonus = Math.max(0, Math.round((WIN.timeBonusSeconds - this.time)) * 10);
      this.score += bonus;
      this.state = 'won';
      sfx.win();
      this.bot.setMode(null);
      this.feel.feedback(FEEL_LARGE, { x: DOOR.x, z: DOOR.z });
      this.showScreen('win');
      const el = document.getElementById('win-score');
      if (el) el.textContent = `Skor ${this.score} (bonus waktu +${bonus}) · ${this.fmtTime(this.time)} · ${this.lives} nyawa tersisa`;
    }
  }

  fmtTime(s) {
    const m = Math.floor(s / 60);
    const ss = Math.floor(s % 60);
    return `${m}:${String(ss).padStart(2, '0')}`;
  }

  updateHUD() {
    const $ = (id) => document.getElementById(id);
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    set('hud-score', this.score);
    set('hud-corn', `${this.cornCount} (skor saja)`);
    set('hud-lives', '♥'.repeat(Math.max(0, this.lives)) || '—');
    set('hud-timer', this.fmtTime(this.time));
    const b = this.bram;
    const d = distance(b.x, b.z, this.turkey.x, this.turkey.z);
    const stateId = { patrol: 'Patroli', suspicious: 'Curiga', chase: 'MENGEJAR', search: 'Menggeledah' }[b.state];
    set('hud-bram', `Bram: ${stateId} · ${d.toFixed(1)} m`);
    set('hud-missions', [
      this.missions.oven ? '✓' : '☐', ' Padamkan oven',
      '  ·  ', this.missions.knife ? '✓' : '☐', ' Sembunyikan pisau',
      '  ·  ', (this.missions.cageA && this.missions.cageB) ? '✓' : '☐',
      ` Bebaskan kalkun (${(this.missions.cageA ? 1 : 0) + (this.missions.cageB ? 1 : 0)}/2)`,
    ].join(''));
    const warn = $('hud-warn');
    if (warn) {
      const show = b.state === 'chase' || (b.state === 'suspicious' && d < 6);
      warn.style.display = show ? 'block' : 'none';
    }
    const hidden = $('hud-hidden');
    if (hidden) hidden.style.display = this.turkey.hidden ? 'block' : 'none';
    if (this._msgT > 0) {
      const el = $('hud-msg');
      if (el && el.textContent !== this._msg) el.textContent = this._msg;
    }
  }

  // Hiding reads in stills: crouched, still, inside a cover rect, and Bram
  // cannot see the turkey.
  isHidden() {
    const t = this.turkey;
    if (!t.crouching || t.speed > 0.3) return false;
    for (const c of COVER) {
      if (Math.abs(t.x - c.x) <= c.hx && Math.abs(t.z - c.z) <= c.hz) return true;
    }
    return false;
  }

  // --- render loop ---
  startLoop() {
    const loop = (now) => {
      requestAnimationFrame(loop);
      if (!this.ready) return;
      const realDt = Math.min(0.1, (now - this._last) / 1000 || 0.016);
      this._last = now;
      this.feel.update(realDt);
      if (this.state === 'playing') {
        this._acc += realDt * this.feel.timeScale;
        let n = 0;
        while (this._acc >= DT && n < 5) {
          this.stepSim(DT);
          this._acc -= DT;
          n++;
        }
        if (n === 5) this._acc = 0;
      }
      const st = this.renderState();
      this.renderer.update(realDt, st);
      this.renderer.updateCamera(realDt, this.turkey, this.feel, this.bram.state === 'chase');
      this.renderer.render();
      // Edge keys (pause / mute / restart) are checked once per frame.
      if (this.input.takeEdge('pause')) this.togglePause();
      if (this.input.takeEdge('mute')) this.toggleMute();
      if (this.input.takeEdge('restart') && (this.state === 'won' || this.state === 'over')) this.start();
      if (this.input.takeEdge('confirm') && this.state === 'title') this.start();
    };
    requestAnimationFrame(loop);
  }

  renderState() {
    const b = this.bram;
    const line = (b.state === 'chase' || b.state === 'suspicious' || b.state === 'search')
      ? sightLineEnd(b, this.turkey, this.grid)
      : null;
    return {
      turkey: this.turkey,
      bram: b,
      cat: this.cat,
      ovenOn: !this.missions.oven,
      time: this.time,
      feel: this.feel,
      channel: this.channel,
      doorUnlocked: !this.doorLocked,
      knifeState: this.knifeState,
      cageOpen: this.cageOpen,
      sightLine: line,
      won: this.state === 'won',
    };
  }

  // One frame, used by the screenshot hooks (no rAF needed).
  renderOnce() {
    const st = this.renderState();
    this.renderer.update(0.016, st);
    this.renderer.updateCamera(0.016, this.turkey, this.feel, false);
    this.renderer.render();
  }

  // --- driver hooks ---
  runBot(mode, maxSeconds = 600) {
    this.start();
    this.bot.setMode(mode);
    const steps = Math.floor(maxSeconds / DT);
    const samples = [];
    let i = 0;
    for (; i < steps; i++) {
      this.stepSim(DT);
      if (i % 300 === 0) {
        samples.push({
          t: +this.time.toFixed(1),
          turkey: [+this.turkey.x.toFixed(1), +this.turkey.z.toFixed(1)],
          hidden: this.turkey.hidden,
          bram: [+this.bram.x.toFixed(1), +this.bram.z.toFixed(1)],
          bramState: this.bram.state,
          bramPath: this.bram.path ? this.bram.path.length : null,
          bramPathIdx: this.bram.pathIdx,
          bramStuck: +this.bram.stuckTimer.toFixed(2),
          bramFacing: +this.bram.facing.toFixed(2),
          alert: +this.bram.bb.alertness.toFixed(2),
          canSee: this.bram.bb.canSee,
          missions: this.missionsDone(),
          cat: [+this.cat.x.toFixed(1), +this.cat.z.toFixed(1)],
          catMode: this.cat.mode,
        });
      }
      if (this.state !== 'playing') break;
    }
    const result = this.botResult();
    result.steps = i;
    result.samples = samples;
    return result;
  }

  bramStateCounts() {
    const counts = { patrol: 0, suspicious: 0, chase: 0, search: 0 };
    for (const tr of this.runTransitions) counts[tr.to] = (counts[tr.to] || 0) + 1;
    return counts;
  }

  botResult() {
    const counts = this.bramStateCounts();
    return {
      mode: this.bot.mode,
      state: this.state,
      time: +this.time.toFixed(2),
      score: this.score,
      corn: this.cornCount,
      lives: this.lives,
      missions: { ...this.missions },
      carryingKnife: this.carryingKnife,
      doorLocked: this.doorLocked,
      bramStates: counts,
      transitions: this.runTransitions.length,
      transitionsPerSecond: +(this.runTransitions.length / Math.max(1, this.time)).toFixed(3),
      catMeows: this.catMeows,
      catStalks: this.catStalks,
      catDashes: this.catDashes,
      trace: this.trace,
    };
  }

  getStats() {
    return {
      seed: this.seed,
      time: +this.time.toFixed(2),
      score: this.score,
      corn: this.cornCount,
      lives: this.lives,
      missions: { ...this.missions },
      state: this.state,
      bramStates: this.bramStateCounts(),
      transitions: this.runTransitions,
    };
  }
}
