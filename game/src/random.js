// Sabotase Dapur — random: one seeded RNG, owned by the game.
// SplitMix64: the same seed gives the same numbers on every machine and
// every version, so bot runs and layout sweeps are reproducible. Child
// streams are derived per system (patrol, corn, decoration) so adding one
// decoration roll never reshuffles the layout.

export class SplitMix64 {
  constructor(seed) {
    this.state = BigInt(seed >>> 0) & 0xffffffffffffffffn;
  }
  nextU64() {
    this.state = (this.state + 0x9e3779b97f4a7c15n) & 0xffffffffffffffffn;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & 0xffffffffffffffffn;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & 0xffffffffffffffffn;
    return z ^ (z >> 31n);
  }
  // Uniform float in [0, 1).
  next() {
    return Number(this.nextU64() >> 11n) / 9007199254740992;
  }
  below(n) {
    return Math.floor(this.next() * n);
  }
  range(a, b) {
    return a + this.next() * (b - a);
  }
  // A child stream: same parent seed always gives the same child.
  child(salt) {
    const mix = (this.nextU64() ^ (BigInt(salt >>> 0) * 0x9e3779b97f4a7c15n)) & 0xffffffffffffffffn;
    return new SplitMix64(Number(mix & 0xffffffffn) ^ (salt >>> 0));
  }
}

export function makeRng(seed) {
  return new SplitMix64(seed >>> 0);
}

// Small pure helpers shared by the sim (no Math.random anywhere in the sim).
export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function distance(x1, z1, x2, z2) {
  return Math.hypot(x2 - x1, z2 - z1);
}

// Circle vs axis-aligned rect: the closest point of the rect to the centre.
export function circleHitsRect(x, z, r, rect) {
  const cx = clamp(x, rect.x - rect.hx, rect.x + rect.hx);
  const cz = clamp(z, rect.z - rect.hz, rect.z + rect.hz);
  const dx = x - cx, dz = z - cz;
  return dx * dx + dz * dz < r * r;
}

