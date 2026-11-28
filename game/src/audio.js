// Sabotase Dapur — audio: everything is synthesized with WebAudio, no
// assets. One master gain (mute toggles it), a small SFX kit, and a light
// sequencer: an A-minor pentatonic pluck over a soft bass, with a tension
// layer (faster pulse + dissonant pad) while Bram chases.

export const sfx = (() => {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;
  let tension = 0; // 0 calm .. 1 chase

  function ensure() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol = 0.2, freq = 1200, when = 0, q = 1) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
  }

  const PENTA = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
  // D minor, for the tense track: darker, with a tritone stab.
  const TENSE_NOTES = [146.83, 174.61, 220, 261.63, 293.66];

  function musicTick() {
    if (!ctx || muted) return;
    const bar = musicStep % 16;
    if (tension > 0.5) {
      // TENSE TRACK — Bram is hunting: driving bass pulse, dissonant
      // minor-second stabs, heartbeat thump under the pluck.
      if (bar % 2 === 0) tone(98, 0.16, 'triangle', 0.11);
      if (bar % 4 === 2) {
        tone(233.08, 0.14, 'sawtooth', 0.035);
        tone(246.94, 0.14, 'sawtooth', 0.035);
      }
      if ([0, 2, 5, 7, 10, 12, 14].includes(bar)) {
        const n = TENSE_NOTES[(musicStep * 5 + 1) % TENSE_NOTES.length];
        tone(n, 0.22, 'sine', 0.07);
      }
      if (bar === 0 || bar === 8) tone(55, 0.14, 'sine', 0.18);
      if (bar % 4 === 0) noise(0.06, 0.04, 3000, 0, 2);
    } else {
      // CALM TRACK — sneaking: sparse A-minor pentatonic pluck, soft bass.
      if (bar === 0 || bar === 8) tone(110, 0.5, 'triangle', 0.12);
      if (bar === 4 || bar === 12) tone(164.81, 0.4, 'triangle', 0.08);
      if ([0, 3, 6, 10, 13].includes(bar)) {
        const n = PENTA[(musicStep * 7 + 3) % PENTA.length];
        tone(n, 0.35, 'sine', 0.07);
      }
    }
    musicStep++;
  }

  // Self-scheduling loop: the step length follows the track — the tense
  // track runs faster (160 ms) than the calm one (250 ms).
  function scheduleMusic() {
    musicTimer = setTimeout(() => {
      musicTick();
      scheduleMusic();
    }, tension > 0.5 ? 160 : 250);
  }

  // Stop the music loop cleanly so a win/lose jingle plays on its own.
  function stopMusic() {
    if (musicTimer) {
      clearTimeout(musicTimer);
      musicTimer = null;
    }
  }

  // Win jingle: a bright C-major fanfare, twice over with a harmony
  // third, landing on a held tonic chord — the escape theme.
  function winJingle() {
    stopMusic();
    const line = [523.25, 659.25, 783.99, 1046.5];
    line.forEach((f, i) => {
      tone(f, 0.35, 'triangle', 0.16, i * 0.13);
      tone(f * 1.5, 0.3, 'sine', 0.06, i * 0.13);
    });
    line.forEach((f, i) => {
      tone(f, 0.35, 'triangle', 0.16, 0.55 + i * 0.13);
      tone(f * 1.5, 0.3, 'sine', 0.06, 0.55 + i * 0.13);
    });
    [523.25, 659.25, 783.99].forEach((f) => tone(f, 1.1, 'triangle', 0.12, 1.15));
    tone(1046.5, 1.1, 'sine', 0.08, 1.15);
  }

  // Lose jingle: a low descending minor line under a slow drone —
  // Thanksgiving is still happening, and it is you.
  function loseJingle() {
    stopMusic();
    [392, 329.63, 261.63, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.14, i * 0.22));
    tone(98, 1.4, 'sine', 0.14, 0);
    tone(196, 1.2, 'triangle', 0.08, 0.9);
  }

  return {
    unlock() {
      ensure();
      if (!musicTimer) scheduleMusic();
    },
    setTension(v) { tension = v; },
    toggleMute() {
      ensure();
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    step() { noise(0.05, 0.05, 900, 0, 2); },
    pickup() { tone(660, 0.12, 'sine', 0.15); tone(990, 0.15, 'sine', 0.12, 0.06); },
    channelTick() { tone(520, 0.06, 'sine', 0.06); },
    mission() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.25, 'sine', 0.14, i * 0.09));
    },
    spotted() {
      tone(220, 0.5, 'sawtooth', 0.16, 0, 110);
      tone(233.08, 0.5, 'sawtooth', 0.16, 0, 116);
      noise(0.3, 0.10, 2500, 0, 1);
    },
    chasePulse() { tone(196, 0.12, 'square', 0.05); },
    caught() {
      tone(160, 0.5, 'sawtooth', 0.2, 0, 60);
      noise(0.25, 0.18, 300, 0, 1);
    },
    lose() { loseJingle(); },
    win() { winJingle(); },
    stopMusic() { stopMusic(); },
    door() { tone(90, 0.7, 'sawtooth', 0.10, 0, 180); noise(0.4, 0.05, 800, 0.1, 1); },
    hiss() { noise(0.35, 0.08, 5000, 0, 3); },
    clatter() { noise(0.15, 0.16, 3500, 0, 4); tone(1200, 0.08, 'square', 0.05); },
    cage() { noise(0.2, 0.12, 1800, 0, 2); tone(440, 0.1, 'square', 0.06, 0.05); },
    meow() {
      // Two-note slide, cat-like: up, then down.
      tone(700, 0.22, 'sine', 0.12, 0, 950);
      tone(950, 0.18, 'sine', 0.09, 0.22, 620);
    },
    click() { tone(700, 0.05, 'sine', 0.08); },
    alert() { tone(880, 0.15, 'square', 0.08); tone(660, 0.15, 'square', 0.08, 0.12); },
  };
})();
