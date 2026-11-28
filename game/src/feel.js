// Sabotase Dapur — feel: the juice layer. It never moves bodies: shake
// writes a camera offset, hit-stop scales time, particles are visual only.
// Trauma-based shake (shake = trauma^2, summed sines, never per-frame
// random), hit-stop that only the newest call restores, squash & stretch
// with a back-ease overshoot that always ends exactly at rest scale, and a
// preallocated particle pool (no allocation in the hot loop).

export const FEEL_SMALL = { trauma: 0.15, stop: 0, particles: 4 };
export const FEEL_MEDIUM = { trauma: 0.4, stop: 0.05, particles: 10 };
export const FEEL_LARGE = { trauma: 0.85, stop: 0.12, particles: 28 };

const MAX_PARTICLES = 240;

export class Feel {
  constructor() {
    this.trauma = 0;
    this.decay = 1.4;
    this.t = 0;
    this.strength = 1.0; // player setting 0..1
    this.flash = 0;
    this.flashColor = 0xffffff;
    this.timeScale = 1;
    this.frozen = false;
    this._stopId = 0;
    this._squash = { x: 1, y: 1, z: 1, t: 0 };
    this.zoomKick = 0;
    this.zoom = 1;
    this.particles = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.1, color: 0xffffff });
    }
    this._pCursor = 0;
  }

  addTrauma(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  feedback(tier, pos) {
    this.addTrauma(tier.trauma);
    if (tier.stop > 0) this.hitStop(tier.stop);
    if (pos) this.burst(pos, tier.particles);
  }

  hitStop(duration, slow = 0.05) {
    this._stopId++;
    const id = this._stopId;
    this.timeScale = slow;
    this.frozen = true;
    const ms = duration * 1000;
    setTimeout(() => {
      if (id === this._stopId) {
        this.timeScale = 1;
        this.frozen = false;
      }
    }, ms);
  }

  // Squash & stretch: stretch one axis, squash the other, spring back with
  // a back-ease overshoot; ends exactly at (1,1,1).
  squashStretch() {
    this._squash = { x: 1.25, y: 0.75, z: 1.25, t: 0 };
  }

  squashScale(dt) {
    const s = this._squash;
    if (s.t >= 0.18) return { x: 1, y: 1, z: 1 };
    s.t += dt;
    const k = Math.min(1, s.t / 0.18);
    // back-out: overshoot past 1, then settle exactly at 1.
    const c1 = 1.70158;
    const e = 1 + (c1 + 1) * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
    const x = s.x + (1 - s.x) * e;
    const y = s.y + (1 - s.y) * e;
    return { x, y, z: x };
  }

  burst(pos, n, color = 0xffd23e) {
    for (let i = 0; i < n; i++) {
      const p = this.particles[this._pCursor];
      this._pCursor = (this._pCursor + 1) % MAX_PARTICLES;
      p.alive = true;
      p.x = pos.x; p.y = 0.3; p.z = pos.z;
      const a = Math.random() * Math.PI * 2;
      const sp = 1 + Math.random() * 2.5;
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = 1 + Math.random() * 2;
      p.life = 0;
      p.max = 0.4 + Math.random() * 0.5;
      p.size = 0.06 + Math.random() * 0.1;
      p.color = color;
    }
  }

  // Camera shake offset (visual only). Decays in REAL time so it never
  // freezes off-centre during hit-stop.
  shakeOffset() {
    if (this.trauma <= 0) return { x: 0, z: 0 };
    const s = this.trauma * this.trauma * this.strength;
    return {
      x: 0.35 * s * Math.sin(this.t * 1.7) + 0.2 * s * Math.sin(this.t * 3.1),
      z: 0.3 * s * Math.sin(this.t * 2.3) + 0.15 * s * Math.sin(this.t * 2.9),
    };
  }

  update(realDt) {
    this.t += realDt * 30;
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - this.decay * realDt);
    }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - realDt * 3);
    if (this.zoomKick > 0) this.zoomKick = Math.max(0, this.zoomKick - realDt * 2);
    this.zoom = 1 + this.zoomKick * 0.12;
    for (const p of this.particles) {
      if (!p.alive) continue;
      p.life += realDt;
      if (p.life >= p.max) { p.alive = false; continue; }
      p.x += p.vx * realDt;
      p.z += p.vz * realDt;
      p.y += p.vy * realDt;
      p.vy -= 6 * realDt;
      if (p.y < 0.05) { p.y = 0.05; p.vy = 0; }
    }
  }
}
