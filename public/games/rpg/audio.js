// =====================================================================
//  Sound effects and music, made from scratch with the Web Audio API.
//  The songs use the Chinese pentatonic (five-note) scale.
// =====================================================================
const Sound = (() => {
  let ac = null, master, musicBus, sfxBus, noiseBuf;
  let muted = localStorage.getItem("jin-rpg-muted") === "1";
  let song = null, songName = null, step = 0, nextTime = 0, timer = null;

  function init() {
    if (ac) { if (ac.state === "suspended") ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = 0.13; musicBus.connect(master);
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.32; sfxBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    timer = setInterval(schedule, 40);
  }

  function tone(freq, t, dur, { type = "triangle", gain = 1, bus = sfxBus, slide = 0, attack = 0.005 } = {}) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise(t, dur, { gain = 1, freq = 1500, type = "lowpass", bus = sfxBus } = {}) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur);
  }

  const SFX = {
    blip: (t) => tone(990, t, 0.05, { type: "square", gain: 0.12 }),
    select: (t) => { tone(660, t, 0.06, { type: "square", gain: 0.12 }); tone(990, t + 0.05, 0.08, { type: "square", gain: 0.12 }); },
    talk: (t) => tone(520 + Math.random() * 80, t, 0.03, { type: "square", gain: 0.05 }),
    slash: (t) => { noise(t, 0.14, { gain: 0.7, freq: 3500, type: "highpass" }); tone(180, t + 0.03, 0.12, { type: "square", gain: 0.25, slide: 0.5 }); },
    hurt: (t) => { noise(t, 0.12, { gain: 0.6, freq: 900 }); tone(240, t, 0.25, { type: "sawtooth", gain: 0.22, slide: 0.45 }); },
    wind: (t) => { noise(t, 0.55, { gain: 0.6, freq: 1200, type: "bandpass" }); tone(300, t, 0.45, { type: "sine", gain: 0.18, slide: 2.5 }); },
    fire: (t) => { noise(t, 0.7, { gain: 0.8, freq: 600 }); tone(160, t, 0.6, { type: "sawtooth", gain: 0.12, slide: 0.6 }); },
    boom: (t) => { for (let i = 0; i < 6; i++) noise(t + i * 0.08, 0.16, { gain: 0.9, freq: 2500 + Math.random() * 2000 }); tone(70, t, 0.6, { type: "square", gain: 0.3, slide: 0.5 }); },
    heal: (t) => [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.07, 0.35, { type: "sine", gain: 0.22 })),
    break: (t) => { tone(1400, t, 0.6, { type: "square", gain: 0.16, slide: 0.4 }); noise(t, 0.35, { gain: 0.7, freq: 5000, type: "highpass" }); },
    level: (t) => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.09, 0.4, { gain: 0.28 })),
    win: (t) => [392, 523, 659, 784, 659, 784].forEach((f, i) => tone(f, t + i * 0.11, 0.45, { gain: 0.26 })),
    lose: (t) => [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * 0.22, 0.5, { gain: 0.26 })),
    encounter: (t) => { for (let i = 0; i < 8; i++) tone(260 + i * 110, t + i * 0.035, 0.12, { type: "square", gain: 0.12 }); },
    buy: (t) => { tone(1318, t, 0.08, { type: "square", gain: 0.1 }); tone(1760, t + 0.07, 0.2, { type: "square", gain: 0.1 }); },
    door: (t) => noise(t, 0.3, { gain: 0.4, freq: 400 }),
    swing: (t) => noise(t, 0.09, { gain: 0.45, freq: 2500, type: "bandpass" }),
    spin: (t) => { noise(t, 0.35, { gain: 0.6, freq: 1800, type: "bandpass" }); tone(400, t, 0.3, { type: "sine", gain: 0.15, slide: 2 }); },
    charged: (t) => { tone(1568, t, 0.08, { type: "square", gain: 0.08 }); tone(2093, t + 0.06, 0.12, { type: "square", gain: 0.08 }); },
    hit: (t) => { noise(t, 0.08, { gain: 0.6, freq: 1500 }); tone(320, t, 0.1, { type: "square", gain: 0.15, slide: 0.5 }); },
    clink: (t) => { tone(1800, t, 0.12, { type: "square", gain: 0.1 }); tone(2400, t + 0.02, 0.1, { type: "square", gain: 0.07 }); },
    poof: (t) => { noise(t, 0.3, { gain: 0.5, freq: 800 }); tone(600, t, 0.25, { type: "triangle", gain: 0.15, slide: 0.3 }); },
    coin: (t) => { tone(1976, t, 0.06, { type: "square", gain: 0.08 }); tone(2637, t + 0.05, 0.16, { type: "square", gain: 0.08 }); },
    fuse: (t) => noise(t, 0.25, { gain: 0.25, freq: 6000, type: "highpass" }),
    throw: (t) => tone(500, t, 0.12, { type: "triangle", gain: 0.12, slide: 1.6 }),
    roar: (t) => { noise(t, 0.9, { gain: 0.8, freq: 300 }); tone(90, t, 0.9, { type: "sawtooth", gain: 0.25, slide: 0.6 }); },
    chest: (t) => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, t + i * 0.08, 0.3, { type: "square", gain: 0.1 })),
  };

  // Songs: numbers are steps on the pentatonic scale (0 = root). null = rest.
  const SONGS = {
    title:    { root: 293.66, beat: 0.3,  bass: 0, notes: [7, null, 9, 7, 5, null, 4, 5, 7, null, null, 4, 2, 4, 5, null, 4, null, 2, 0, 2, null, 4, 2, 0, null, null, null, null, null, null, null] },
    village:  { root: 293.66, beat: 0.27, bass: 0, notes: [0, 2, 4, null, 4, 7, 5, 4, 2, null, 4, 2, 0, null, null, null, 4, 5, 7, null, 9, 7, 5, 4, 5, null, 4, 2, 4, null, null, null] },
    forest:   { root: 220.0,  beat: 0.32, bass: 0, notes: [0, null, 2, null, 4, null, 2, 0, -1, null, null, 0, 2, null, null, null, 4, null, 5, 4, 2, null, 0, null, -1, null, 0, null, null, null, null, null] },
    mountain: { root: 246.94, beat: 0.3,  bass: 0, notes: [4, null, 7, null, 9, 7, 4, null, 5, null, 4, 2, 4, null, null, null, 2, 4, 5, null, 7, null, 5, 4, 2, null, 0, null, null, null, null, null] },
    palace:   { root: 329.63, beat: 0.25, bass: 0, notes: [0, 4, 7, 4, 9, 7, 4, null, 5, 7, 9, 10, 9, null, 7, null, 7, 5, 4, 2, 4, null, 0, null, 2, 4, 5, 4, 2, null, 0, null] },
    battle:   { root: 220.0,  beat: 0.16, bass: 1, drums: true, notes: [0, 0, 4, 0, 5, 4, 2, 0, 0, 0, 4, 5, 7, 5, 4, 2, 0, 0, 4, 0, 5, 4, 2, 4, 5, null, 4, null, 2, null, -1, null] },
    boss:     { root: 196.0,  beat: 0.14, bass: 1, drums: true, notes: [0, null, 0, 1, 2, null, 0, -1, 0, null, 0, 1, 4, null, 2, null, 5, null, 4, 2, 1, null, 0, null, 2, 1, 0, -1, -2, null, -1, null] },
    victory:  { root: 293.66, beat: 0.2,  bass: 0, once: true, notes: [0, 2, 4, 7, null, 4, 7, 9, null, null, 10, null, null, null, null, null] },
  };
  const PENTA = [0, 2, 4, 7, 9];
  const freqOf = (root, n) => root * Math.pow(2, (PENTA[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);

  function schedule() {
    if (!ac || !song) return;
    while (nextTime < ac.currentTime + 0.25) {
      const n = song.notes[step % song.notes.length];
      if (song.once && step >= song.notes.length) { song = null; return; }
      if (n !== null && n !== undefined) {
        const f = freqOf(song.root, n);
        tone(f, nextTime, song.beat * 2.5, { gain: 0.5, bus: musicBus, attack: 0.004 });
        tone(f * 2, nextTime, song.beat * 0.8, { type: "sine", gain: 0.12, bus: musicBus });
      }
      if (step % 8 === 0) tone(song.root / 2, nextTime, song.beat * 7, { type: "sine", gain: 0.45, bus: musicBus, attack: 0.05 });
      if (song.bass && step % 2 === 0) tone(freqOf(song.root / 2, step % 16 < 8 ? 0 : -2), nextTime, song.beat * 0.9, { type: "square", gain: 0.08, bus: musicBus });
      if (song.drums) {
        if (step % 4 === 0) tone(110, nextTime, 0.15, { type: "sine", gain: 0.6, bus: musicBus, slide: 0.4 });
        if (step % 4 === 2) noise(nextTime, 0.07, { gain: 0.35, freq: 6000, type: "highpass", bus: musicBus });
      }
      nextTime += song.beat;
      step++;
    }
  }

  return {
    init,
    play(name) { if (ac && !muted && SFX[name]) SFX[name](ac.currentTime + 0.01); },
    music(name) {
      if (name === songName && song) return;
      songName = name;
      song = SONGS[name] || null;
      step = 0;
      if (ac) nextTime = ac.currentTime + 0.1;
    },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      localStorage.setItem("jin-rpg-muted", muted ? "1" : "0");
      if (master) master.gain.value = muted ? 0 : 1;
      return muted;
    },
  };
})();
