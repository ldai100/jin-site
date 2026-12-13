// =====================================================================
//  The game engine for Jin's Quest: a real-time action adventure.
//  The world (maps, people, monsters) is in data.js, the pixel art in sprites.js,
//  and the music in audio.js.
// =====================================================================
(() => {
  const T = 16, VW = 20, VH = 12, LW = VW * T, LH = VH * T, SC = 4;
  const SAVE_KEY = "jin-quest-save-v2";
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };
  const WALK_SPEED = 76;          // pixels per second
  const SWING_MS = 230, SPIN_MS = 420, CHARGE_MS = 650;
  const HURT_MS = 1000;           // how long Jin blinks (can't be hurt) after a hit
  const FUSE_MS = 1300, BLAST_R = 34;

  const $ = (id) => document.getElementById(id);
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const view = $("view");
  view.width = LW * SC;
  view.height = LH * SC;
  const ctx = view.getContext("2d");
  const lo = mk(LW, LH), lg = lo.getContext("2d");
  const lightC = mk(LW, LH), lightG = lightC.getContext("2d");
  const vignette = (() => {
    const c = mk(view.width, view.height), g = c.getContext("2d");
    const gr = g.createRadialGradient(c.width / 2, c.height / 2, c.height * 0.35, c.width / 2, c.height / 2, c.width * 0.62);
    gr.addColorStop(0, "rgba(0,0,0,0)");
    gr.addColorStop(1, "rgba(0,0,0,0.5)");
    g.fillStyle = gr;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  })();

  let S = null;            // everything that gets saved
  let mode = "title";      // title | play | talk | shop | menu | busy | end
  let held = [];
  let menu = null;         // the menu with the ▶ cursor
  let advanceDialog = null, backAction = null, locked = false;
  let transition = null, particles = [], pops = [], effects = [];
  let shake = 0, flashUntil = 0, now = 0, last = 0, spawnAcc = 0, fireworkAt = 0;
  let enemies = [], shots = [], bombs = [], pickups = [], waves = [];
  let boss = null, bossKey = null, doorArmed = true, cut = new Set(), bannerUntil = 0;
  const P = { attack: null, chargeStart: 0, charged: false, attackHeld: false, inv: 0, kb: null, walk: 0, moving: false };
  const npcDir = {};
  const cam = { x: 0, y: 0 };

  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, lo2, hi) => Math.max(lo2, Math.min(hi, v));
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  // ================================================================ state
  function findChar(mapId, ch) {
    const rows = MAPS[mapId].rows;
    for (let y = 0; y < rows.length; y++) {
      const x = rows[y].indexOf(ch);
      if (x !== -1) return { x, y };
    }
    return { x: 1, y: 1 };
  }
  const tileCenter = (t) => ({ x: t.x * T + 8, y: t.y * T + 14 });

  function newState() {
    const start = tileCenter(findChar("village", "@"));
    return {
      map: "village", x: start.x, y: start.y, dir: "up",
      maxHp: START.hearts * 4, hp: START.hearts * 4, gold: START.gold,
      items: { ...START.items }, weapon: START.weapon, armor: START.armor, flags: {},
      entry: { map: "village", x: start.x, y: start.y },
    };
  }
  const save = () => { if (S) localStorage.setItem(SAVE_KEY, JSON.stringify(S)); };
  function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { return null; } }
  const swordPower = () => GEAR[S.weapon].power;
  const guard = () => (S.armor ? GEAR[S.armor].guard : 0);

  // ================================================================ map helpers
  const map = () => MAPS[S.map];
  const charAt = (x, y) => (map().rows[y] || "")[x];
  function personAt(x, y) {
    const ch = charAt(x, y), p = map().people[ch];
    if (!p || (p.hideWhen && S.flags[p.hideWhen])) return null;
    if (bossKey === S.map + ":" + ch) return null; // the boss left its spot to fight
    return p;
  }
  function tileAt(x, y) {
    const ch = charAt(x, y);
    if (ch === undefined) return null;
    if (/[0-9]/.test(ch)) return TILES[":"];
    if (ch === "@" || map().people[ch]) return TILES["."];
    if (TILES[ch] && TILES[ch].wild && cut.has(x + "," + y)) return TILES["."];
    return TILES[ch] || TILES["."];
  }
  // Can something stand on this tile? Monsters also stay off doors.
  function solidTile(tx, ty, monster) {
    const t = tileAt(tx, ty);
    if (!t || t.solid || personAt(tx, ty)) return true;
    return monster && /[0-9]/.test(charAt(tx, ty));
  }
  // A box with its bottom-middle at (x, y): hw = half width, hh = height
  function boxSolid(x, y, hw, hh, monster) {
    const xs = [], ys = [];
    for (let px = x - hw; px < x + hw; px += 8) xs.push(px);
    xs.push(x + hw - 0.01);
    for (let py = y - hh; py < y; py += 8) ys.push(py);
    ys.push(y - 0.01);
    for (const px of xs) for (const py of ys) if (solidTile(Math.floor(px / T), Math.floor(py / T), monster)) return true;
    return false;
  }
  // ================================================================ building a map's picture
  const PATH = "#c9a46c", PATH_D = "#a6824f", PATH_L = "#dcbb86";
  const worlds = {};

  function pixelShadow(g, cx, cy, rx) {
    g.fillStyle = "rgba(0,0,0,0.24)";
    g.fillRect(Math.round(cx - rx + 1), Math.round(cy - 1), Math.round(rx * 2 - 2), 1);
    g.fillRect(Math.round(cx - rx), Math.round(cy), Math.round(rx * 2), 1);
    g.fillRect(Math.round(cx - rx + 1), Math.round(cy + 1), Math.round(rx * 2 - 2), 1);
  }

  function groundColor(k, m) {
    if (k === ",") return shade(m.ground, -0.2);
    if (k === ";") return "#858c7a";
    if (k === ":") return PATH;
    return m.ground;
  }

  function paintTile(g, k, x, y, m, nb) {
    const px = x * T, py = y * T, r = (n) => hash(x, y, n);
    const R = (c, a, b, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(px + a, py + b, w, h); };
    const specks = (base, n, amt = 0.12) => {
      for (let i = 0; i < n; i++) R(r(i) < 0.5 ? shade(base, amt) : shade(base, -amt), Math.floor(r(i + 10) * 15), Math.floor(r(i + 20) * 14), 1, r(i + 30) < 0.5 ? 1 : 2);
    };
    const other = (dx, dy, ...same) => { const n = nb(dx, dy); return n !== null && !same.includes(n); };
    switch (k) {
      case ",": case ";": { const c = groundColor(k, m); R(c, 0, 0, 16, 16); specks(c, 8, 0.14); break; }
      case "F": {
        R(m.ground, 0, 0, 16, 16); specks(m.ground, 6);
        for (let i = 0; i < 3; i++) {
          const a = 3 + Math.floor(r(i + 40) * 10), b = 3 + Math.floor(r(i + 50) * 10), c = ["#ff8fb1", "#ffffff", "#ffb3c7"][Math.floor(r(i + 60) * 3)];
          R(c, a - 1, b); R(c, a + 1, b); R(c, a, b - 1); R(c, a, b + 1); R("#ffd84d", a, b);
        }
        break;
      }
      case ":": {
        R(PATH, 0, 0, 16, 16); specks(PATH, 6, 0.1); R(PATH_L, Math.floor(r(5) * 13), Math.floor(r(6) * 13), 2, 1);
        for (let i = 0; i < 16; i++) {
          const d = 1 + Math.floor(r(i + 70) * 2);
          if (other(0, -1, ":", "=")) { R(groundColor(nb(0, -1), m), i, 0, 1, d); R(PATH_D, i, d, 1, 1); }
          if (other(0, 1, ":", "=")) R(groundColor(nb(0, 1), m), i, 16 - d, 1, d);
          if (other(-1, 0, ":", "=")) { R(groundColor(nb(-1, 0), m), 0, i, d, 1); R(PATH_D, d, i, 1, 1); }
          if (other(1, 0, ":", "=")) R(groundColor(nb(1, 0), m), 16 - d, i, d, 1);
        }
        break;
      }
      case "~": case "=": {
        R("#2b6cb0", 0, 0, 16, 16);
        for (let i = 0; i < 3; i++) R("#3f86cc", Math.floor(r(i + 80) * 11), Math.floor(r(i + 90) * 15), 4, 1);
        if (k === "=") {
          R("#9c6b30", 1, 0, 14, 16);
          for (let b = 0; b < 16; b += 4) R("#7a5020", 1, b, 14, 1);
          R("#5e3a16", 0, 0, 2, 16); R("#5e3a16", 14, 0, 2, 16); R("#c08a4a", 2, 1, 1, 14);
        } else {
          if (other(0, -1, "~", "=")) { R("#1d4f85", 0, 0, 16, 2); R("#7fbfff", 0, 2, 16, 1); }
          if (other(0, 1, "~", "=")) R("#a8dcff", 0, 15, 16, 1);
          if (other(-1, 0, "~", "=")) R("#a8dcff", 0, 0, 1, 16);
          if (other(1, 0, "~", "=")) R("#a8dcff", 15, 0, 1, 16);
        }
        break;
      }
      case "_": {
        R((x + y) % 2 ? "#efe6d4" : "#e6dac2", 0, 0, 16, 16); R("#d2c3a3", 0, 0, 16, 1); R("#d2c3a3", 0, 0, 1, 16);
        if ((x + y) % 2 === 0) R("#d9b54a", 7, 7, 2, 2);
        break;
      }
      case "|": {
        R("#9e1b1b", 0, 0, 16, 16); R("#d4a017", 1, 0, 1, 16); R("#d4a017", 14, 0, 1, 16);
        R("#c43a2a", 6, 6, 4, 4); R("#d4a017", 7, 7, 2, 2);
        break;
      }
      case "^": {
        R("#7f8593", 0, 0, 16, 16);
        for (let i = 0; i < 3; i++) R("#6c717e", Math.floor(r(i + 100) * 12), Math.floor(r(i + 110) * 12), 3, 1);
        for (let i = 0; i < 3; i++) R("#e8eef8", Math.floor(r(i + 120) * 14), Math.floor(r(i + 130) * 7), 2, 1);
        if (other(0, -1, "^")) { R("#f4f7ff", 0, 0, 16, 3); for (let i = 0; i < 16; i++) if (r(i + 140) < 0.5) R("#f4f7ff", i, 3); }
        if (other(0, 1, "^")) {
          R("#585d6b", 0, 8, 16, 8); R("#9aa0ad", 0, 8, 16, 1); R("#3a3d48", 0, 15, 16, 1);
          for (let i = 1; i < 16; i += 3) R("#4a4e5a", i, 9 + Math.floor(r(i) * 2), 1, 6);
        }
        break;
      }
      case "#": {
        if (other(0, 1, "#")) {
          R("#9e1b1b", 0, 0, 16, 16); R("#2f6b5a", 0, 0, 16, 6);
          for (let i = 0; i < 16; i += 2) R("#235246", i, 0, 1, 6);
          R("#d4a017", 0, 6, 16, 1); R("#7f1414", 0, 7, 16, 1); R("#b52a22", 3, 9, 10, 4); R("#5a0f0f", 0, 15, 16, 1);
        } else {
          R("#2f6b5a", 0, 0, 16, 16);
          for (let i = 0; i < 16; i += 2) R("#235246", i, 0, 1, 16);
          for (let j = 3; j < 16; j += 5) R("#3f8a74", 0, j, 16, 1);
        }
        break;
      }
      default: R(m.ground, 0, 0, 16, 16); specks(m.ground, 8);
    }
  }

  function world(id) {
    if (worlds[id]) return worlds[id];
    const m = MAPS[id], W = m.rows[0].length, H = m.rows.length, base = m.base || ".";
    const kind = (x, y) => {
      const ch = (m.rows[y] || "")[x];
      if (ch === undefined) return null;
      if (/[0-9]/.test(ch)) return ":";
      if (ch === "@" || m.people[ch]) return base;
      return ch;
    };
    const under = (k) => (k === null ? null : "TBRHLX$".includes(k) ? base : k);
    const ground = mk(W * T, H * T), g = ground.getContext("2d");
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      paintTile(g, under(kind(x, y)), x, y, m, (dx, dy) => under(kind(x + dx, y + dy)));
    }
    const objects = [], lights = [], people = [], wild = [], water = [], chests = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = kind(x, y), px = x * T, py = y * T, v = hash(x, y, 5);
      if (k === "T") {
        const style = m.trees === "plum" && v > 0.25 ? "plum" : "pine", variant = v < 0.6 ? 0 : 1;
        pixelShadow(g, px + 8, py + 14, 7);
        objects.push({ img: cached(`tree:${style}:${variant}`, () => treePix(style, variant ? 0.8 : 0.2)), x: px - 4, y: py - 14, sort: py + 15 });
      } else if (k === "B") {
        objects.push({ img: cached(`bamboo:${v < 0.5 ? 0 : 1}`, () => bambooPix(v < 0.5 ? 0.1 : 0.7)), x: px, y: py - 20, sort: py + 15 });
      } else if (k === "R") {
        pixelShadow(g, px + 8, py + 14, 6);
        objects.push({ img: cached("rock", rockPix), x: px, y: py + 2, sort: py + 14 });
      } else if (k === "L") {
        pixelShadow(g, px + 8, py + 15, 4);
        objects.push({ img: cached("lantern", lanternPix), x: px + 2, y: py - 12, sort: py + 15 });
        lights.push({ x: px + 8, y: py + 1, r: 46, color: "255,150,60", seed: v * 10 });
      } else if (k === "X") {
        pixelShadow(g, px + 8, py + 15, 7);
        objects.push({ img: cached("pillar", pillarPix), x: px + 1, y: py - 20, sort: py + 15 });
      } else if (k === "H" && kind(x - 1, y) !== "H" && kind(x, y - 1) !== "H") {
        pixelShadow(g, px + 16, py + 31, 18);
        objects.push({ img: cached("house", housePix), x: px - 6, y: py - 14, sort: py + 31 });
        lights.push({ x: px + 4, y: py + 16, r: 20, color: "255,200,100", seed: v }, { x: px + 28, y: py + 16, r: 20, color: "255,200,100", seed: v + 3 });
      }
      if (k === "$") { pixelShadow(g, px + 8, py + 14, 7); chests.push({ x, y }); }
      if (TILES[k] && TILES[k].wild) wild.push({ x, y, k });
      if (k === "~") water.push({ x, y });
      const ch = (m.rows[y] || "")[x];
      if (m.people[ch]) {
        people.push({ ch, x, y, p: m.people[ch], key: id + ":" + ch });
        if (m.people[ch].light) lights.push({ x: px + 8, y: py + 10, r: 60, color: "255,140,50", seed: v, person: m.people[ch] });
      }
    }
    return (worlds[id] = { W, H, ground, objects, lights, people, wild, water, chests, base });
  }


  // ================================================================ grass, lights, particles & effects

  function tuft(tx, ty, k) {
    const sway = Math.round(Math.sin(now / 520 + tx * 0.21 + ty * 0.37) * 0.9);
    const dark = k === ";" ? "#77724a" : "#2f6a24", light = k === ";" ? "#c2b477" : "#7cc35a";
    const x = tx - cam.x, y = ty - cam.y;
    lg.fillStyle = dark;
    lg.fillRect(x - 1, y - 2, 1, 2); lg.fillRect(x, y - 3, 1, 3); lg.fillRect(x + 1, y - 2, 1, 2);
    lg.fillStyle = light;
    lg.fillRect(x + sway, y - 4, 1, 1); lg.fillRect(x - 2 + sway, y - 3, 1, 1); lg.fillRect(x + 2 + sway, y - 3, 1, 1);
  }

  function drawLighting(ambient, lights) {
    lightG.globalCompositeOperation = "source-over";
    lightG.clearRect(0, 0, LW, LH);
    lightG.fillStyle = ambient;
    lightG.fillRect(0, 0, LW, LH);
    lightG.globalCompositeOperation = "destination-out";
    for (const L of lights) {
      const gr = lightG.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r);
      gr.addColorStop(0, "rgba(0,0,0,1)");
      gr.addColorStop(0.45, "rgba(0,0,0,0.65)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      lightG.fillStyle = gr;
      lightG.fillRect(L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lightC, 0, 0, view.width, view.height);
    ctx.globalCompositeOperation = "lighter";
    for (const L of lights) {
      if (!L.color) continue;
      const x = L.x * SC, y = L.y * SC, r = L.r * SC * 0.75;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${L.color},${L.glow ?? 0.32})`);
      gr.addColorStop(1, `rgba(${L.color},0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  // ================================================================ particles & effects
  // Particles live in world pixels; on the title and ending screens the "camera" is at 0, 0.
  const off = () => (!S || mode === "title" || mode === "end" ? { x: 0, y: 0 } : cam);
  const PARTICLE_RATE = { petals: 0.012, fireflies: 0.006, snow: 0.05, motes: 0.005 };
  function spawnParticle(kind) {
    const o = off(), n = particles.length;
    spawnParticle0(kind);
    for (let i = n; i < particles.length; i++) { particles[i].x += o.x; particles[i].y += o.y; }
  }
  function spawnParticle0(kind) {
    if (kind === "petals") particles.push({ x: rand(0, LW + 60), y: -4, vx: rand(-0.025, -0.01), vy: rand(0.012, 0.025), life: 14000, color: pick(["#ffb3c7", "#ffd6e2", "#ff8fb1"]), size: 1, sway: true });
    else if (kind === "fireflies") particles.push({ x: rand(0, LW), y: rand(0, LH), vx: rand(-0.01, 0.01), vy: rand(-0.01, 0.01), life: rand(4000, 7000), color: "#e4ff8a", size: 1, glow: "200,255,120", pulse: rand(0, 6) });
    else if (kind === "snow") particles.push({ x: rand(-20, LW + 40), y: -4, vx: rand(-0.012, -0.004), vy: rand(0.02, 0.04), life: 10000, color: "#ffffff", size: Math.random() < 0.25 ? 2 : 1, sway: true });
    else if (kind === "motes") particles.push({ x: rand(0, LW), y: LH + 2, vx: rand(-0.004, 0.004), vy: rand(-0.015, -0.007), life: 16000, color: "#ffe7a0", size: 1, glow: "255,220,140", pulse: rand(0, 6) });
  }
  function burst(x, y, colors, n, speed = 0.09, gravity = 0.00025, life = 700, size = 1, glow = null) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(speed * 0.3, speed);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, ay: gravity, life: rand(life * 0.6, life), color: pick(colors), size, glow });
    }
  }
  function firework() {
    particles.push({ rocket: true, x: rand(40, LW - 40), y: LH, vx: rand(-0.01, 0.01), vy: rand(-0.17, -0.13), life: 5000, color: "#fff2c0", size: 1, burstAt: rand(25, 80) });
  }
  function updateParticles(dt, moodKind) {
    if (moodKind && PARTICLE_RATE[moodKind]) {
      spawnAcc += PARTICLE_RATE[moodKind] * dt;
      while (spawnAcc >= 1) { spawnAcc--; spawnParticle(moodKind); }
    }
    for (const p of particles) {
      p.x += p.vx * dt + (p.sway ? Math.sin((now + p.life) / 600) * 0.012 * dt : 0);
      p.y += p.vy * dt;
      if (p.ay) p.vy += p.ay * dt;
      p.life -= dt;
      if (p.rocket && p.y <= p.burstAt) {
        p.life = 0;
        const colors = pick([["#ff5a4a", "#ffd34d"], ["#ffd34d", "#fff2c0"], ["#ff8fb1", "#ffffff"], ["#7fe3ff", "#ffffff"]]);
        burst(p.x, p.y, colors, 40, 0.07, 0.00006, 1600, 1, "255,200,120");
        Sound.play("boom");
      }
    }
    const o = off();
    particles = particles.filter((p) => p.life > 0 && p.y - o.y < LH + 10 && p.x - o.x > -60 && p.x - o.x < LW + 60);
  }
  function drawParticles() {
    const o = off();
    for (const p of particles) {
      let a = Math.min(1, p.life / 500);
      if (p.pulse !== undefined) a *= 0.45 + 0.55 * Math.sin(now / 300 + p.pulse);
      if (a <= 0) continue;
      const x = Math.round(p.x - o.x) * SC, y = Math.round(p.y - o.y) * SC;
      if (p.glow) {
        ctx.globalCompositeOperation = "lighter";
        const r = 7 * SC;
        const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(${p.glow},${0.35 * a})`);
        gr.addColorStop(1, `rgba(${p.glow},0)`);
        ctx.fillStyle = gr;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(x, y, p.size * SC, p.size * SC);
      ctx.globalAlpha = 1;
    }
  }

  function pop(x, y, text, color = "#ffffff", size = 54) { pops.push({ x, y, text, color, size, born: now }); }
  function drawPops() {
    pops = pops.filter((p) => now - p.born < 1100);
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    const o = off();
    for (const p of pops) {
      const t = (now - p.born) / 1100;
      const bounce = t < 0.15 ? Math.sin((t / 0.15) * Math.PI) * 10 : 0;
      ctx.globalAlpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      ctx.font = `bold ${p.size}px Georgia, serif`;
      ctx.lineWidth = p.size / 6;
      ctx.strokeStyle = "#140c1c";
      const x = (p.x - o.x) * SC, y = (p.y - o.y) * SC - t * 90 - bounce;
      ctx.strokeText(p.text, x, y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  function slashEffect(x, y) { effects.push({ kind: "slash", x, y, born: now }); }
  function ringEffect(x, y, color) { effects.push({ kind: "ring", x, y, color, born: now }); }
  function drawEffects() {
    effects = effects.filter((e) => now - e.born < 420);
    const o = off();
    for (const e of effects) {
      const t = (now - e.born) / 420;
      ctx.globalAlpha = 1 - t;
      if (e.kind === "slash") {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 10 * (1 - t) + 2;
        const L = 26 * SC, cx = (e.x - o.x) * SC, cy = (e.y - o.y) * SC, k = Math.min(1, t * 3);
        ctx.beginPath(); ctx.moveTo(cx - L / 2, cy - L / 2); ctx.lineTo(cx - L / 2 + L * k, cy - L / 2 + L * k); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + L / 2, cy - L / 2); ctx.lineTo(cx + L / 2 - L * k, cy - L / 2 + L * k); ctx.stroke();
      } else if (e.kind === "ring") {
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc((e.x - o.x) * SC, (e.y - o.y) * SC, (8 + t * 40) * SC, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }


  // ================================================================ moving things around
  // Moves e by (dx, dy) unless a wall is in the way. Jin also slides around corners.
  function move(e, dx, dy, hw, hh, monster, assist) {
    let hitX = false, hitY = false;
    if (dx) {
      if (!boxSolid(e.x + dx, e.y, hw, hh, monster)) e.x += dx;
      else {
        hitX = true;
        if (assist && !dy) for (let off = 1; off <= 6; off++) {
          if (!boxSolid(e.x + dx, e.y - off, hw, hh, monster)) { e.y -= Math.min(Math.abs(dx), 1); break; }
          if (!boxSolid(e.x + dx, e.y + off, hw, hh, monster)) { e.y += Math.min(Math.abs(dx), 1); break; }
        }
      }
    }
    if (dy) {
      if (!boxSolid(e.x, e.y + dy, hw, hh, monster)) e.y += dy;
      else {
        hitY = true;
        if (assist && !dx) for (let off = 1; off <= 6; off++) {
          if (!boxSolid(e.x - off, e.y + dy, hw, hh, monster)) { e.x -= Math.min(Math.abs(dy), 1); break; }
          if (!boxSolid(e.x + off, e.y + dy, hw, hh, monster)) { e.x += Math.min(Math.abs(dy), 1); break; }
        }
      }
    }
    return hitX || hitY;
  }
  function keepInMap(e) {
    const wc = world(S.map);
    e.x = clamp(e.x, T + 4, wc.W * T - T - 4);
    e.y = clamp(e.y, T + 8, wc.H * T - T);
  }

  // ================================================================ cutting grass
  function cutGrass(tx, ty) {
    const ch = charAt(tx, ty), t = TILES[ch];
    if (!t || !t.wild || t.rocky || cut.has(tx + "," + ty)) return;
    cut.add(tx + "," + ty);
    const wc = world(S.map), m = map();
    paintTile(wc.ground.getContext("2d"), wc.base, tx, ty, m, () => null);
    burst(tx * T + 8, ty * T + 10, ["#2f6a24", "#7cc35a", "#5a9a3c"], 10, 0.06, 0.0003, 500);
    const r = Math.random();
    if (r < 0.1 && S.hp < S.maxHp) drop("heart", tx * T + 8, ty * T + 12);
    else if (r < 0.22) drop("coin", tx * T + 8, ty * T + 12, 1);
  }

  // ================================================================ pickups
  function drop(kind, x, y, value = 0) {
    pickups.push({ kind, x, y, value, born: now, z: 0, vz: 70 });
  }
  function updatePickups(dt) {
    for (const p of pickups) {
      if (p.vz) { p.z += p.vz * dt; p.vz -= 320 * dt; if (p.z <= 0) { p.z = 0; p.vz = 0; } }
      if (p.kind !== "peach" && now - p.born > 10000) p.gone = true;
      if (dist(p.x, p.y, S.x, S.y - 4) < 11) collect(p);
    }
    pickups = pickups.filter((p) => !p.gone);
  }
  function collect(p) {
    p.gone = true;
    if (p.kind === "coin") { S.gold += p.value; Sound.play("coin"); pop(p.x, p.y - 10, `+${p.value}`, "#ffd86b", 30); }
    else if (p.kind === "heart") { S.hp = Math.min(S.maxHp, S.hp + 4); Sound.play("heal"); }
    else if (p.kind === "firecracker") { S.items.firecracker = (S.items.firecracker || 0) + 1; Sound.play("coin"); pop(p.x, p.y - 10, "+1 🧨", "#ffb08a", 30); }
    else if (p.kind === "peach") {
      S.maxHp += 4; S.hp = S.maxHp;
      Sound.play("level");
      burst(S.x, S.y - 10, ["#ffb08a", "#ffffff", "#ffd34d"], 30, 0.07, -0.0001, 1200, 1, "255,200,150");
      pop(S.x, S.y - 26, "+1 ❤️", "#ff8a8a", 40);
      save();
    }
  }

  // ================================================================ hurting & healing Jin
  function hurtPlayer(dmg, fromX, fromY) {
    if (now < P.inv || S.hp <= 0) return;
    const d = Math.max(1, Math.round(dmg * (1 - guard())));
    S.hp = Math.max(0, S.hp - d);
    P.inv = now + HURT_MS;
    const a = Math.atan2(S.y - fromY, S.x - fromX);
    P.kb = { vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, until: now + 160 };
    P.attack = null; P.chargeStart = 0; P.charged = false;
    Sound.play("hurt");
    if (navigator.vibrate) navigator.vibrate(70); // a little buzz on phones that can
    shake = Math.max(shake, 4);
    burst(S.x, S.y - 8, ["#ff6b6b", "#ffffff"], 10, 0.08, 0.0003, 400);
    if (S.hp <= 0) faint();
  }

  function eatBun() {
    if (mode !== "play") return;
    if (!S.items.bun) return showBanner("No buns left! Uncle Wang sells them.");
    if (S.hp >= S.maxHp) return showBanner("You're not hungry. (Your hearts are full!)");
    S.items.bun--;
    S.hp = Math.min(S.maxHp, S.hp + ITEMS.bun.heal);
    Sound.play("heal");
    burst(S.x, S.y - 10, ["#9dffb0", "#ffffff"], 16, 0.05, -0.00008, 900);
  }

  function lightFirecracker() {
    if (mode !== "play" || P.attack) return;
    if (!S.items.firecracker) return showBanner("No firecrackers! Uncle Wang and the Monk sell them.");
    if (bombs.length >= 2) return;
    const [dx, dy] = DIRS[S.dir];
    let x = S.x + dx * 12, y = S.y + dy * 12;
    if (boxSolid(x, y, 3, 3)) { x = S.x; y = S.y; }
    S.items.firecracker--;
    bombs.push({ x, y, born: now });
    Sound.play("fuse");
  }
  function explode(b) {
    Sound.play("boom");
    shake = Math.max(shake, 7);
    flashUntil = now + 90;
    burst(b.x, b.y - 6, ["#ff3b2f", "#ffd34d", "#ffffff"], 40, 0.14, 0.0002, 600, 2, "255,140,60");
    effects.push({ kind: "ring", x: b.x, y: b.y - 6, color: "#ffd34d", born: now });
    for (const e of enemies) if (dist(e.x, e.y - e.r, b.x, b.y - 6) < BLAST_R + e.r) hitEnemy(e, FIRECRACKER_DAMAGE, b.x, b.y, "boom");
    for (let ty = -2; ty <= 2; ty++) for (let tx = -2; tx <= 2; tx++) {
      const cx = Math.floor(b.x / T) + tx, cy = Math.floor((b.y - 4) / T) + ty;
      if (dist(cx * T + 8, cy * T + 8, b.x, b.y - 4) < BLAST_R) cutGrass(cx, cy);
    }
  }
  function updateBombs() {
    for (const b of bombs) if (now - b.born > FUSE_MS) { b.done = true; explode(b); }
    bombs = bombs.filter((b) => !b.done);
  }

  // ================================================================ Jin's sword
  function attackDown() {
    if (mode !== "play") return;
    P.attackHeld = true;
    if (P.attack || P.kb) return;
    const [dx, dy] = DIRS[S.dir];
    const fx = S.x + dx * 12, fy = S.y - 4 + dy * 12;
    const tx = Math.floor(fx / T), ty = Math.floor(fy / T);
    const p = personAt(tx, ty);
    if (p) return talk(p, S.map + ":" + charAt(tx, ty));
    if (charAt(tx, ty) === "$") return openChest(tx, ty);
    P.attack = { kind: "swing", start: now, hits: new Set() };
    P.chargeStart = 0;
    P.charged = false;
    Sound.play("swing");
  }
  function attackUp() {
    P.attackHeld = false;
    if (mode !== "play") return;
    if (P.chargeStart && P.charged && !P.attack) {
      P.attack = { kind: "spin", start: now, hits: new Set() };
      Sound.play("spin");
    }
    P.chargeStart = 0;
    P.charged = false;
  }
  function swordReach() {
    const [dx, dy] = DIRS[S.dir];
    if (P.attack.kind === "spin") return { x: S.x, y: S.y - 7, r: 25 };
    return { x: S.x + dx * 11, y: S.y - 7 + dy * 11, r: 11 };
  }
  function updateAttack() {
    const a = P.attack;
    if (!a) {
      if (P.chargeStart && !P.charged && now - P.chargeStart > CHARGE_MS) { P.charged = true; Sound.play("charged"); }
      return;
    }
    const t = now - a.start, len = a.kind === "spin" ? SPIN_MS : SWING_MS;
    if (t >= len) {
      P.attack = null;
      if (P.attackHeld && a.kind === "swing") P.chargeStart = now;
      return;
    }
    if (a.kind === "swing" && (t < 30 || t > 190)) return;
    const reach = swordReach(), power = swordPower() * (a.kind === "spin" ? SPIN_POWER : 1);
    for (const e of enemies) {
      if (a.hits.has(e) || e.dead) continue;
      if (dist(reach.x, reach.y, e.x, e.y - e.r) < reach.r + e.r) { a.hits.add(e); hitEnemy(e, power, S.x, S.y, "sword"); }
    }
    for (const s of shots) if (!s.gone && dist(reach.x, reach.y, s.x, s.y) < reach.r + 4) {
      s.gone = true;
      Sound.play("clink");
      burst(s.x, s.y, ["#ffffff", "#ffe9c0"], 8, 0.08, 0, 300);
    }
    if (!a.cutDone) {
      a.cutDone = true;
      if (a.kind === "spin") {
        for (let ty = -1; ty <= 1; ty++) for (let tx = -1; tx <= 1; tx++) cutGrass(Math.floor(S.x / T) + tx, Math.floor((S.y - 4) / T) + ty);
      } else cutGrass(Math.floor(reach.x / T), Math.floor((reach.y + 3) / T));
    }
  }

  // ================================================================ the player
  function updatePlayer(dt) {
    if (P.kb) {
      move(S, P.kb.vx * dt, P.kb.vy * dt, 5, 6);
      if (now > P.kb.until) P.kb = null;
      return;
    }
    let vx = 0, vy = 0;
    for (const d of held) { vx += DIRS[d][0]; vy += DIRS[d][1]; }
    const swinging = P.attack && P.attack.kind === "swing";
    if (swinging || (!vx && !vy)) { P.moving = false; }
    else {
      const len = Math.hypot(vx, vy), speed = WALK_SPEED * (P.chargeStart ? 0.6 : P.attack ? 0.5 : 1);
      // Keep facing the same way while powering up (so you can sidestep)
      if (!P.chargeStart && !P.attack) {
        const last2 = held[held.length - 1];
        if (DIRS[last2][0] * vx + DIRS[last2][1] * vy > 0) S.dir = last2;
      }
      const bx = S.x, by = S.y;
      move(S, (vx / len) * speed * dt, (vy / len) * speed * dt, 5, 6, false, true);
      P.walk += Math.hypot(S.x - bx, S.y - by);
      P.moving = S.x !== bx || S.y !== by;
    }
    // doors
    const tx = Math.floor(S.x / T), ty = Math.floor((S.y - 2) / T), ch = charAt(tx, ty);
    const onDoor = /[0-9]/.test(ch || "");
    if (!onDoor) doorArmed = true;
    else if (doorArmed && map().exits[ch]) {
      if (boss) { if (now > bannerUntil) showBanner("You can't run from a boss fight!"); }
      else changeMap(map().exits[ch], ch);
    }
    // bosses wake up when you get close
    if (!boss) for (const q of world(S.map).people) {
      const p = q.p;
      if (!p.boss || (p.hideWhen && S.flags[p.hideWhen])) continue;
      if (dist(S.x, S.y, q.x * T + 8, q.y * T + 14) < 60) { startBoss(q); break; }
    }
  }

  // ================================================================ monsters
  function spawnMonsters() {
    enemies = []; shots = []; bombs = []; pickups = []; waves = [];
    const m = map();
    if (!m.spawn || !m.monsters.length) return;
    const spots = world(S.map).wild.filter((w) => dist(w.x * T + 8, w.y * T + 14, S.x, S.y) > 110 && !boxSolid(w.x * T + 8, w.y * T + 14, 7, 6, true));
    for (let i = 0; i < m.spawn && spots.length; i++) {
      const s = spots.splice(Math.floor(Math.random() * spots.length), 1)[0];
      addMonster(m.monsters[i % m.monsters.length], s.x * T + 8, s.y * T + 14);
    }
  }
  function addMonster(id, x, y) {
    const m = MONSTERS[id];
    const e = {
      id, m, x, y, hp: m.hp, r: Math.round((m.size || 24) * 0.36), st: "wander", until: now + rand(300, 1500),
      vx: 0, vy: 0, face: 1, flash: 0, kb: null, z: 0, seed: rand(0, 1000), next: now + rand(1500, 3000), inv: 0, dir: "down",
    };
    enemies.push(e);
    return e;
  }

  function hitEnemy(e, amount, fromX, fromY, kind) {
    if (e.dead || now < e.inv) return;
    const m = e.m;
    if (m.ai === "floater" && ghostFaded(e)) return;
    if (m.ai === "nian") {
      if (kind === "boom") {
        if (!e.dizzy) { e.st = "dizzy"; e.until = now + 2600; e.dizzy = true; showBanner("BOOM! The Nian is DIZZY! Hit it now!"); }
      } else if (!e.dizzy) {
        e.inv = now + 300;
        Sound.play("clink");
        pop(e.x, e.y - 50, "Too tough!", "#cfd6e6", 26);
        burst(fromX + (e.x - fromX) * 0.5, e.y - 20, ["#ffffff", "#cfd6e6"], 6, 0.06, 0, 300);
        amount = 1;
      } else amount *= 2;
      if (kind !== "boom") pushPlayerBack(e);
    }
    if (m.ai === "dad") {
      const open = ["dizzy", "joke", "tired", "eat"].includes(e.st);
      if (kind === "boom") {
        if (!open) { e.st = "dizzy"; e.until = now + 1600; say1("WHOA! A firecracker?!"); }
      } else if (!open) {
        if (now < e.inv) return;
        e.inv = now + 250;
        Sound.play("clink");
        pop(e.x, e.y - 30, "BLOCKED!", "#cfd6e6", 26);
        pushPlayerBack(e);
        return;
      }
      if (kind === "sword") pushPlayerBack(e);
    }
    if (m.tough && kind === "sword") amount = Math.max(1, Math.ceil(amount / 2));
    if (m.tough && kind === "boom") amount *= 2;
    e.hp -= amount;
    e.flash = now + 110;
    e.inv = now + (m.boss ? 350 : 180);
    Sound.play("hit");
    shake = Math.max(shake, m.boss ? 3 : 2);
    burst(e.x, e.y - e.r, ["#ffffff", "#ffe9c0", "#ffd34d"], 8, 0.09, 0.0003, 400);
    if (!m.boss) {
      const a = Math.atan2(e.y - fromY, e.x - fromX);
      e.kb = { vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, until: now + 150 };
    }
    if (e.hp <= 0) killEnemy(e);
  }
  function pushPlayerBack(e) {
    const a = Math.atan2(S.y - e.y, S.x - e.x);
    P.kb = { vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, until: now + 110 };
  }

  function killEnemy(e) {
    e.dead = true;
    const m = e.m;
    if (m.boss) return bossDefeated(e);
    Sound.play("poof");
    burst(e.x, e.y - e.r, ["#ffffff", "#d8d0ff", "#a89cd8"], 22, 0.08, -0.00005, 700, 1, "220,210,255");
    const g = randInt(m.gold[0], m.gold[1]);
    drop("coin", e.x, e.y - 2, g);
    const r = Math.random();
    if (r < 0.28 && S.hp < S.maxHp) drop("heart", e.x + 6, e.y);
    else if (r < 0.36) drop("firecracker", e.x + 6, e.y);
  }

  const ghostFaded = (e) => ((now + e.seed * 10) % 4200) > 2900;

  function shoot(kind, x, y, tx, ty, speed, dmg, spread = 0) {
    const a = Math.atan2(ty - y, tx - x) + spread;
    shots.push({ kind, x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, born: now });
    Sound.play("throw");
  }

  function chase(e, speed, dt, monster = true) {
    const a = Math.atan2(S.y - e.y, S.x - e.x);
    e.vx = Math.cos(a) * speed; e.vy = Math.sin(a) * speed;
    return walkMonster(e, dt);
  }
  function walkMonster(e, dt) {
    if (e.vx) e.face = e.vx < 0 ? -1 : 1;
    if (e.m.fly) { e.x += e.vx * dt; e.y += e.vy * dt; keepInMap(e); return false; }
    const hw = e.m.ai === "dad" ? 6 : e.m.boss ? 16 : Math.min(7, e.r), hh = e.m.boss ? 10 : 6;
    return move(e, e.vx * dt, e.vy * dt, hw, hh, true);
  }
  function wander(e, dt, speed) {
    if (now > e.until) {
      const a = rand(0, Math.PI * 2), go = Math.random() < 0.7;
      e.vx = go ? Math.cos(a) * speed : 0; e.vy = go ? Math.sin(a) * speed : 0;
      e.until = now + rand(700, 1800);
    }
    if (walkMonster(e, dt)) e.until = 0;
  }

  function updateMonster(e, dt) {
    const m = e.m, d = dist(e.x, e.y, S.x, S.y);
    if (e.kb) {
      e.vx = e.kb.vx; e.vy = e.kb.vy;
      walkMonster(e, dt);
      if (now > e.kb.until) { e.kb = null; e.vx = e.vy = 0; }
      return;
    }
    if (!m.boss && d > 230) return; // far away monsters wait
    const near = d < 120;
    switch (m.ai) {
      case "hopper": { // monkey: bouncy hops, throws bananas
        if (now > e.until) {
          const toward = near && Math.random() < 0.7, a = toward ? Math.atan2(S.y - e.y, S.x - e.x) + rand(-0.6, 0.6) : rand(0, Math.PI * 2);
          e.vx = Math.cos(a) * m.speed * 1.8; e.vy = Math.sin(a) * m.speed * 1.8;
          e.hopStart = now; e.until = now + rand(700, 1200);
        }
        const h = now - (e.hopStart || 0);
        if (h < 320) { walkMonster(e, dt); e.z = Math.sin((h / 320) * Math.PI) * 6; } else e.z = 0;
        if (m.throws && d < 110 && now > e.next) { shoot("banana", e.x, e.y - 8, S.x, S.y - 6, 85, m.dmg); e.next = now + rand(2600, 4200); }
        break;
      }
      case "dasher": { // fox: waits, then dashes at you
        if (e.st === "wander") { wander(e, dt, m.speed * 0.6); if (near && now > e.next) { e.st = "aim"; e.until = now + 450; } }
        else if (e.st === "aim") { e.face = S.x < e.x ? -1 : 1; if (now > e.until) { const a = Math.atan2(S.y - e.y, S.x - e.x); e.vx = Math.cos(a) * 150; e.vy = Math.sin(a) * 150; e.st = "dash"; e.until = now + 450; } }
        else if (e.st === "dash") { if (walkMonster(e, dt) || now > e.until) { e.st = "wander"; e.next = now + rand(900, 1700); e.until = 0; } }
        break;
      }
      case "floater": { // ghost: drifts through walls toward you, fades in and out
        if (d < 150) chase(e, m.speed, dt); else wander(e, dt, m.speed);
        e.z = 3 + Math.sin(now / 300 + e.seed) * 2;
        break;
      }
      case "jiangshi": { // stiff hops, straight lines only
        if (now > e.until) {
          let dx = 0, dy = 0;
          if (near) { if (Math.abs(S.x - e.x) > Math.abs(S.y - e.y)) dx = Math.sign(S.x - e.x); else dy = Math.sign(S.y - e.y); }
          else [dx, dy] = pick(Object.values(DIRS));
          e.vx = dx * m.speed; e.vy = dy * m.speed;
          e.hopStart = now; e.until = now + 650;
        }
        const h = now - (e.hopStart || 0);
        if (h < 330) { walkMonster(e, dt); e.z = Math.sin((h / 330) * Math.PI) * 7; } else e.z = 0;
        break;
      }
      case "swooper": { // eagle: circles, then dives
        if (e.st === "wander") {
          if (d < 150) {
            e.ang = (e.ang ?? Math.atan2(e.y - S.y, e.x - S.x)) + dt * 1.3;
            const gx = S.x + Math.cos(e.ang) * 55, gy = S.y + Math.sin(e.ang) * 40;
            e.vx = clamp((gx - e.x) * 2, -80, 80); e.vy = clamp((gy - e.y) * 2, -80, 80);
            walkMonster(e, dt);
            if (now > e.next) { e.st = "dive"; const a = Math.atan2(S.y - e.y, S.x - e.x); e.vx = Math.cos(a) * 150; e.vy = Math.sin(a) * 150; e.until = now + 600; }
          } else wander(e, dt, m.speed);
          e.z = 14;
        } else { walkMonster(e, dt); e.z = Math.max(2, e.z - dt * 40); if (now > e.until) { e.st = "wander"; e.next = now + rand(1800, 3000); } }
        break;
      }
      case "charger": { // panda: walks over, then charges in a straight line
        if (e.st === "wander") {
          if (near) chase(e, m.speed, dt); else wander(e, dt, m.speed);
          const lined = Math.abs(S.x - e.x) < 10 || Math.abs(S.y - e.y) < 10;
          if (near && lined && now > e.next) { e.st = "windup"; e.until = now + 550; }
        } else if (e.st === "windup") {
          if (now > e.until) {
            const horiz = Math.abs(S.x - e.x) > Math.abs(S.y - e.y);
            e.vx = horiz ? Math.sign(S.x - e.x) * 140 : 0; e.vy = horiz ? 0 : Math.sign(S.y - e.y) * 140;
            e.st = "charge"; e.until = now + 900;
          }
        } else if (e.st === "charge") {
          if (walkMonster(e, dt)) { e.st = "dizzy"; e.until = now + 1100; shake = 3; Sound.play("hit"); }
          else if (now > e.until) { e.st = "wander"; e.next = now + 1500; }
        } else if (e.st === "dizzy" && now > e.until) { e.st = "wander"; e.next = now + 1500; }
        break;
      }
      case "walker": { // stone guardian: slow and steady
        if (d < 140) chase(e, m.speed, dt); else wander(e, dt, m.speed);
        break;
      }
      case "shooter": { // little dragon: keeps away, spits fire
        if (d < 170) {
          const a = Math.atan2(S.y - e.y, S.x - e.x), want = d > 95 ? 1 : d < 60 ? -1 : 0, side = Math.sin(now / 900 + e.seed) > 0 ? 1 : -1;
          e.vx = Math.cos(a) * m.speed * want - Math.sin(a) * m.speed * 0.6 * side;
          e.vy = Math.sin(a) * m.speed * want + Math.cos(a) * m.speed * 0.6 * side;
          walkMonster(e, dt);
          e.face = S.x < e.x ? -1 : 1;
          if (now > e.next) { shoot("fire", e.x, e.y - 12, S.x, S.y - 6, 80, m.dmg); e.next = now + rand(2000, 2800); }
        } else wander(e, dt, m.speed);
        e.z = 8 + Math.sin(now / 250 + e.seed) * 2;
        break;
      }
      case "nian": updateNian(e, dt, d); break;
      case "dad": updateDad(e, dt, d); break;
    }
    // touching a monster hurts
    if (e.st !== "dizzy" && !(m.ai === "floater" && ghostFaded(e)) && !(m.ai === "dad" && e.st !== "dash")) {
      const reach = m.boss ? e.r * 0.8 : e.r * 0.75;
      if (dist(e.x, e.y - e.r, S.x, S.y - 7) < reach + 5) hurtPlayer(m.dmg, e.x, e.y);
    }
  }

  function updateShots(dt) {
    for (const s of shots) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (now - s.born > 3500) s.gone = true;
      if (s.kind !== "fire" && solidTile(Math.floor(s.x / T), Math.floor(s.y / T))) s.gone = true;
      if (!s.gone && dist(s.x, s.y, S.x, S.y - 7) < 7) { s.gone = true; hurtPlayer(s.dmg, s.x - s.vx, s.y - s.vy); }
    }
    shots = shots.filter((s) => !s.gone);
    for (const w of waves) {
      const t = (now - w.born) / w.ms, r = w.maxR * Math.min(1, t);
      const d = dist(S.x, S.y - 7, w.x, w.y);
      if (!w.hit && t <= 1 && Math.abs(d - r) < 9) { w.hit = true; hurtPlayer(w.dmg, w.x, w.y); }
      if (t > 1.2) w.gone = true;
    }
    waves = waves.filter((w) => !w.gone);
  }

  // ================================================================ bosses
  async function startBoss(q) {
    const p = q.p;
    mode = "busy";
    held = [];
    P.attack = null; P.chargeStart = 0; P.attackHeld = false;
    Sound.play("encounter");
    await say(p.lines, p);
    const m = MONSTERS[p.boss];
    bossKey = q.key;
    enemies = []; // the other monsters run off when a boss wakes up
    shots = [];
    boss = addMonster(p.boss, q.x * T + 8, q.y * T + 15);
    boss.st = "walk"; boss.until = now + 1200; boss.r = m.ai === "dad" ? 7 : 20;
    boss.home = { x: boss.x, y: boss.y };
    Sound.music("boss");
    mode = "play";
    if (m.ai === "nian") showBanner(S.items.firecracker ? "Light a firecracker (X) and let the Nian walk into it!" : "You need firecrackers! Watch for some on the ground...", 4500);
    else showBanner("Dad blocks your hits! Wait for him to be dizzy, tired, or laughing.", 4500);
  }

  function updateNian(e, dt, d) {
    e.dizzy = e.st === "dizzy";
    if (e.st === "walk") {
      chase(e, e.m.speed, dt);
      if (now > e.until) {
        if (Math.random() < 0.6 || d > 90) { e.st = "stomp"; e.until = now + 750; Sound.play("hit"); }
        else { e.st = "rear"; e.until = now + 850; }
      }
    } else if (e.st === "stomp") {
      e.face = S.x < e.x ? -1 : 1;
      if (Math.floor(now / 120) % 2) shake = Math.max(shake, 1.5);
      if (now > e.until) {
        const a = Math.atan2(S.y - e.y, S.x - e.x);
        e.vx = Math.cos(a) * 165; e.vy = Math.sin(a) * 165;
        e.st = "charge"; e.until = now + 1100;
        Sound.play("roar");
      }
    } else if (e.st === "charge") {
      if (walkMonster(e, dt)) { e.st = "rest"; e.until = now + 800; shake = 6; Sound.play("hit"); burst(e.x, e.y - 10, ["#c9a46c", "#ffffff"], 18, 0.08, 0.0003, 600); }
      else if (now > e.until) { e.st = "rest"; e.until = now + 500; }
    } else if (e.st === "rear") {
      e.z = Math.min(6, (1 - (e.until - now) / 850) * 8);
      if (now > e.until) {
        e.z = 0;
        Sound.play("roar");
        shake = 6;
        waves.push({ x: e.x, y: e.y - 14, born: now, ms: 650, maxR: 85, dmg: 4, color: "255,120,80" });
        e.st = "rest"; e.until = now + 700;
      }
    } else if (e.st === "rest") {
      if (now > e.until) { e.st = "walk"; e.until = now + rand(1400, 2400); }
    } else if (e.st === "dizzy") {
      if (now > e.until) { e.st = "walk"; e.dizzy = false; e.until = now + 1200; }
    }
    // Run out of firecrackers? Villagers toss more into the clearing.
    if (!S.items.firecracker && !bombs.length && !pickups.some((p) => p.kind === "firecracker") && now > (e.supply || 0)) {
      e.supply = now + 5000;
      const h = e.home;
      drop("firecracker", h.x + rand(-80, 80), h.y - rand(20, 50));
      showBanner("Someone tossed a firecracker into the clearing!");
    }
  }

  function updateDad(e, dt, d) {
    const angry = e.hp < e.m.hp * 0.5, quick = angry ? 0.75 : 1;
    const faceToPlayer = () => {
      const dx = S.x - e.x, dy = S.y - e.y;
      e.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
    };
    if (e.m.healOnce && !e.healed && angry && ["walk", "tired"].includes(e.st)) {
      e.healed = true;
      e.st = "eat"; e.until = now + 1600;
      showBanner(e.m.healOnce.text, 3500);
      Sound.play("heal");
      e.hp = Math.min(e.m.hp, e.hp + e.m.healOnce.amount);
      burst(e.x, e.y - 14, ["#9dffb0", "#ffffff"], 20, 0.05, -0.00008, 1000);
      return;
    }
    switch (e.st) {
      case "walk": {
        faceToPlayer();
        if (d > 46) chase(e, e.m.speed * (angry ? 1.3 : 1), dt); else { e.vx = e.vy = 0; }
        e.moving = d > 46;
        if (now > e.until) {
          const r = Math.random();
          if (now - (e.lastJoke || 0) > 12000 && r < 0.18) {
            e.st = "joke"; e.until = now + 3000; e.lastJoke = now;
            showBanner(pick(DAD_JOKES), 3000);
          } else if (r < 0.55) { e.st = "throw"; e.until = now + 450 * quick; }
          else if (r < 0.85) { e.st = "aim"; e.until = now + 650 * quick; say1("HIIII-YAH!"); }
          else { e.st = "lecture"; e.until = now + 700 * quick; showBanner("Dad begins... THE LECTURE OF DOOM 📢 about cleaning your room!", 2500); }
        }
        break;
      }
      case "throw": {
        faceToPlayer();
        if (now > e.until) {
          const n = angry ? 5 : 3;
          for (let i = 0; i < n; i++) shoot("slipper", e.x, e.y - 14, S.x, S.y - 6, 115, 3, (i - (n - 1) / 2) * 0.28);
          e.st = "tired"; e.until = now + 1200;
        }
        break;
      }
      case "aim": {
        faceToPlayer();
        if (now > e.until) {
          const a = Math.atan2(S.y - e.y, S.x - e.x);
          e.vx = Math.cos(a) * 210; e.vy = Math.sin(a) * 210;
          e.st = "dash"; e.until = now + 700;
        }
        break;
      }
      case "dash": {
        e.moving = true;
        if (walkMonster(e, dt)) { e.st = "dizzy"; e.until = now + 2200; shake = 6; Sound.play("hit"); pop(e.x, e.y - 30, "BONK!", "#ffd34d", 30); }
        else if (now > e.until) { e.st = "dizzy"; e.until = now + 1500; }
        break;
      }
      case "lecture": {
        if (now > e.until) {
          Sound.play("roar");
          for (let i = 0; i < 2; i++) waves.push({ x: e.x, y: e.y - 12, born: now + i * 450, ms: 800, maxR: 95, dmg: 3, color: "255,220,120" });
          e.st = "tired"; e.until = now + 1500;
        }
        break;
      }
      case "joke": {
        if (Math.floor(now / 400) % 2 && !e.laughPop) { e.laughPop = true; pop(e.x, e.y - 30, "HA HA HA!", "#ffd34d", 26); }
        if (Math.floor(now / 400) % 2 === 0) e.laughPop = false;
        if (now > e.until) { e.st = "walk"; e.until = now + rand(800, 1500); }
        break;
      }
      case "tired": case "dizzy": case "eat":
        e.moving = false;
        if (now > e.until) { e.st = "walk"; e.until = now + rand(900, 1700) * quick; }
        break;
    }
    e.dizzy = e.st === "dizzy";
  }

  async function bossDefeated(e) {
    const m = e.m;
    mode = "busy";
    held = [];
    P.attack = null; P.chargeStart = 0;
    shots = []; waves = []; bombs = [];
    Sound.music("victory");
    Sound.play("win");
    flashUntil = now + 300;
    for (let i = 0; i < 6; i++) setTimeout(() => burst(e.x + rand(-20, 20), e.y - rand(5, 40), ["#ffffff", "#ffe9c0", "#ffd34d", "#ff5a4a"], 24, 0.12, 0.0001, 900, 1, "255,200,120"), i * 160);
    await wait(1200);
    S.flags[m.flag] = true;
    enemies = enemies.filter((x) => x !== e);
    boss = null;
    bossKey = null;
    if (m.drop === "peach") { S.maxHp += 4; S.hp = S.maxHp; Sound.play("level"); }
    else S.hp = S.maxHp;
    save();
    if (m.winLines) await say(m.winLines);
    Sound.music(map().music);
    if (m.final) return showEnding();
    mode = "play";
  }

  // ================================================================ fainting
  async function faint() {
    const wasBoss = boss;
    mode = "busy";
    held = [];
    P.attack = null; P.chargeStart = 0; P.kb = null;
    Sound.music(null);
    Sound.play("lose");
    await wait(900);
    await wipe(false, 500);
    boss = null;
    bossKey = null;
    S.hp = S.maxHp;
    S.map = S.entry.map; S.x = S.entry.x; S.y = S.entry.y;
    enterMap();
    Sound.music(map().music);
    await wipe(true, 500);
    if (wasBoss && wasBoss.m.loseLines) await say(wasBoss.m.loseLines, { name: wasBoss.m.name, monster: wasBoss.id, look: wasBoss.m.ai === "dad" ? MAPS.palace.people.d.look : null });
    await say([`${HERO.name} fainted... and woke up back at the path. Your hearts are full again!`]);
    mode = "play";
  }

  // ================================================================ chests
  function openChest(tx, ty) {
    const flag = `chest:${S.map}:${tx},${ty}`;
    if (S.flags[flag]) return showBanner("It's empty.");
    const c = map().chest || { gold: 10 };
    S.flags[flag] = true;
    Sound.play("chest");
    burst(tx * T + 8, ty * T + 6, ["#ffd34d", "#ffffff"], 20, 0.06, -0.0001, 900, 1, "255,220,120");
    let msg;
    if (c.peach) { S.maxHp += 4; S.hp = S.maxHp; msg = "You found a Longevity Peach 寿桃 🍑! You got an extra heart ❤️!"; }
    else if (c.gold) { S.gold += c.gold; msg = `You found ${c.gold} gold coins! 💰`; }
    else if (c.item) { S.items[c.item] = (S.items[c.item] || 0) + c.count; msg = `You found ${c.count} × ${ITEMS[c.item].emoji} ${ITEMS[c.item].name}!`; }
    save();
    say([msg]);
  }

  // ================================================================ drawing the world
  function pixLine(x0, y0, x1, y1, color) {
    lg.fillStyle = color;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
    for (let i = 0; i <= n; i++) {
      const t = n ? i / n : 0;
      lg.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 1, 1);
    }
  }
  const BLADE = { stick: ["#8fbf5a", "#5a8a32"], sword: ["#eef2f8", "#9aa3b2"], jade: ["#8ff0c4", "#2e9e6a"] };
  const DIR_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

  function swordAngle() {
    const base = DIR_ANGLE[S.dir];
    if (P.attack) {
      const t = (now - P.attack.start) / (P.attack.kind === "spin" ? SPIN_MS : SWING_MS);
      return P.attack.kind === "spin" ? base + t * Math.PI * 2 : base - 1.2 + Math.min(1, t * 1.6) * 2.4;
    }
    if (P.chargeStart) return base;
    return null;
  }
  function drawSword(hx, hy) {
    const a = swordAngle();
    if (a === null) return;
    const [c1, c2] = BLADE[S.weapon] || BLADE.stick, L = S.weapon === "jade" ? 13 : 11;
    const ex = hx + Math.cos(a) * L, ey = hy + Math.sin(a) * L;
    pixLine(hx + Math.cos(a) * 2, hy + Math.sin(a) * 2 + 1, ex, ey + 1, c2);
    pixLine(hx + Math.cos(a) * 2, hy + Math.sin(a) * 2, ex, ey, c1);
    lg.fillStyle = "#6b4226";
    lg.fillRect(Math.round(hx) - 1, Math.round(hy) - 1, 2, 2);
    if (P.charged && Math.floor(now / 80) % 2) {
      lg.fillStyle = "#ffffff";
      lg.fillRect(Math.round(ex) - 1, Math.round(ey), 3, 1); lg.fillRect(Math.round(ex), Math.round(ey) - 1, 1, 3);
    }
  }

  function heroFrame() {
    if (P.attack) return 1;
    return P.moving ? (Math.floor(P.walk / 7) % 2 ? 1 : 2) : 0;
  }

  function drawMonster(e) {
    const m = e.m;
    let img, x, y;
    const blink = e.flash > now;
    let alpha = 1;
    if (m.ai === "dad") {
      const frame = e.moving ? (Math.floor(now / 140) % 2 ? 1 : 2) : 0;
      img = personCanvas(MAPS.palace.people.d.look, e.dir || "down", frame, "dadboss");
      x = Math.round(e.x - img.width / 2); y = Math.round(e.y - img.height);
      if (e.st === "aim" || e.st === "throw") x += Math.round(rand(-1, 1));
      pixelShadow(lg, e.x - cam.x, e.y - 1 - cam.y, 5);
    } else {
      img = smallMonster(e.id, m.size, e.face < 0);
      x = Math.round(e.x - img.width / 2); y = Math.round(e.y - img.height - (e.z || 0));
      if (["windup", "stomp", "aim"].includes(e.st)) x += Math.round(rand(-1, 1));
      pixelShadow(lg, e.x - cam.x, e.y - 1 - cam.y, Math.max(4, img.width * 0.3));
      if (m.ai === "floater") alpha = ghostFaded(e) ? 0.22 : 0.9;
    }
    lg.globalAlpha = alpha;
    lg.drawImage(img, x - cam.x, y - cam.y);
    if (blink) { lg.globalAlpha = 0.85; lg.drawImage(whiteVersion(img), x - cam.x, y - cam.y); }
    if ((m.boss && (e.st === "stomp" || e.st === "aim")) && Math.floor(now / 100) % 2) { lg.globalAlpha = 0.35; lg.drawImage(whiteVersion(img), x - cam.x, y - cam.y); }
    lg.globalAlpha = 1;
    if (e.st === "dizzy") {
      for (let i = 0; i < 3; i++) {
        const a = now / 250 + i * 2.1, sx = Math.round(e.x + Math.cos(a) * (e.r * 0.7)) - cam.x, sy = Math.round(y + 2 + Math.sin(a) * 2) - cam.y;
        lg.fillStyle = "#ffe066";
        lg.fillRect(sx - 1, sy, 3, 1); lg.fillRect(sx, sy - 1, 1, 3);
      }
    }
  }

  function drawShot(s) {
    const x = Math.round(s.x - cam.x), y = Math.round(s.y - cam.y);
    if (s.kind === "fire") {
      lg.fillStyle = "#ff5a1f"; lg.fillRect(x - 2, y - 2, 5, 5);
      lg.fillStyle = "#ffe066"; lg.fillRect(x - 1, y - 1, 3, 3);
      return;
    }
    const img = icon(s.kind === "banana" ? "banana" : "slipper");
    lg.save();
    lg.translate(x, y);
    lg.rotate(Math.floor(now / 70) * (Math.PI / 2));
    lg.drawImage(img, -Math.floor(img.width / 2), -Math.floor(img.height / 2));
    lg.restore();
  }

  function drawWorld() {
    const m = map(), wc = world(S.map);
    const wx = Math.round(S.x), wy = Math.round(S.y);
    const tcx = wc.W * T <= LW ? Math.round((wc.W * T - LW) / 2) : clamp(wx - LW / 2, 0, wc.W * T - LW);
    const tcy = wc.H * T <= LH ? Math.round((wc.H * T - LH) / 2) : clamp(wy - 8 - LH / 2, 0, wc.H * T - LH);
    cam.x = Math.round(tcx); cam.y = Math.round(tcy);

    lg.imageSmoothingEnabled = false;
    lg.fillStyle = "#08070d";
    lg.fillRect(0, 0, LW, LH);
    lg.drawImage(wc.ground, -cam.x, -cam.y);

    const inView = (x, y, pad = 48) => x > cam.x - pad && x < cam.x + LW + pad && y > cam.y - pad && y < cam.y + LH + pad;
    for (const w of wc.water) {
      const ph = Math.floor(now / 450 + hash(w.x, w.y, 3) * 10);
      if (hash(w.x, w.y, ph) < 0.35 && inView(w.x * T, w.y * T, 16)) {
        lg.fillStyle = "#cfeaff";
        lg.fillRect(w.x * T + Math.floor(hash(w.x, w.y, ph + 1) * 11) - cam.x, w.y * T + 3 + Math.floor(hash(w.x, w.y, ph + 2) * 10) - cam.y, 3, 1);
      }
    }
    // things lying on the ground go under everything
    for (const b of bombs) {
      const x = Math.round(b.x - cam.x), y = Math.round(b.y - cam.y), img = icon("firecracker");
      const left = FUSE_MS - (now - b.born);
      lg.drawImage(img, x - 4, y - 12);
      if (left < 400 && Math.floor(now / 60) % 2) { lg.globalAlpha = 0.7; lg.drawImage(whiteVersion(img), x - 4, y - 12); lg.globalAlpha = 1; }
      lg.fillStyle = Math.floor(now / 50) % 2 ? "#ffe066" : "#ff7a1f";
      lg.fillRect(x + 2 + Math.round(rand(-1, 1)), y - 13 + Math.round(rand(-1, 1)), 1, 1);
    }
    for (const p of pickups) {
      if (p.kind !== "peach" && now - p.born > 8000 && Math.floor(now / 90) % 2) continue;
      const img = p.kind === "coin" ? icon("coin", p.value >= 5) : p.kind === "heart" ? icon("heart", 4) : icon(p.kind);
      const bob = p.kind === "peach" ? Math.round(Math.sin(now / 300) * 1.5) : 0;
      pixelShadow(lg, p.x - cam.x, p.y - cam.y, 3);
      lg.drawImage(img, Math.round(p.x - img.width / 2 - cam.x), Math.round(p.y - img.height - p.z + bob - cam.y));
    }

    const list = [];
    for (const o of wc.objects) if (inView(o.x, o.y)) list.push(o);
    for (const w of wc.wild) {
      if (!inView(w.x * T, w.y * T, 16) || cut.has(w.x + "," + w.y)) continue;
      for (let i = 0; i < 3; i++) {
        const tx = w.x * T + 2 + Math.floor(hash(w.x, w.y, 90 + i) * 12), ty = w.y * T + 5 + Math.floor(hash(w.x, w.y, 95 + i) * 10);
        list.push({ sort: ty, draw: () => tuft(tx, ty, w.k) });
      }
    }
    for (const c of wc.chests) {
      const open = S.flags[`chest:${S.map}:${c.x},${c.y}`];
      list.push({ sort: c.y * T + 14, draw: () => lg.drawImage(icon("chest", !!open), c.x * T - cam.x, c.y * T + 1 - cam.y) });
    }
    for (const q of wc.people) {
      const p = q.p;
      if ((p.hideWhen && S.flags[p.hideWhen]) || bossKey === q.key) continue;
      const px = q.x * T, py = q.y * T;
      if (!inView(px, py)) continue;
      list.push({
        sort: py + 15,
        draw: () => {
          if (p.sprite === "nian") {
            const img = smallMonster("nian", 60, false), breathe = Math.round(Math.sin(now / 600));
            pixelShadow(lg, px + 8 - cam.x, py + 15 - cam.y, 18);
            lg.drawImage(img, Math.round(px + 8 - img.width / 2 - cam.x), py + 16 - img.height - cam.y + breathe);
            if (Math.floor(now / 900) % 3 === 0) { lg.fillStyle = "#ffffff"; lg.fillRect(px + 22 - cam.x, py - 30 - cam.y - (Math.floor(now / 300) % 3), 2, 1); }
          } else if (p.sprite === "cat") {
            pixelShadow(lg, px + 8 - cam.x, py + 15 - cam.y, 5);
            lg.drawImage(cached("cat" + (Math.floor(now / 700) % 2), () => catPix(Math.floor(now / 700) % 2)), px - cam.x, py - cam.y);
          } else if (p.boss === "dad") {
            pixelShadow(lg, px + 8 - cam.x, py + 15 - cam.y, 5);
            lg.drawImage(personCanvas(p.look, "down", 0, "dadboss"), px - cam.x, py - 8 - cam.y);
          } else {
            pixelShadow(lg, px + 8 - cam.x, py + 15 - cam.y, 5);
            lg.drawImage(personCanvas(p.look, npcDir[q.key] || "down", 0, q.key), px - cam.x, py - 8 - cam.y);
          }
        },
      });
    }
    for (const e of enemies) if (!e.dead && inView(e.x, e.y)) list.push({ sort: e.y, draw: () => drawMonster(e) });
    for (const s of shots) list.push({ sort: s.y + 6, draw: () => drawShot(s) });
    list.push({
      sort: wy + 0.5,
      draw: () => {
        const hx = wx - cam.x, hy = wy - cam.y;
        const behind = S.dir === "up" || (P.attack && P.attack.kind === "spin" && Math.sin(swordAngle()) < 0);
        if (behind) drawSword(hx + DIRS[S.dir][0] * 3, hy - 9);
        pixelShadow(lg, hx, hy - 1, 5);
        if (!(now < P.inv && Math.floor(now / 70) % 2)) lg.drawImage(personCanvas(HERO.look, S.dir, heroFrame(), "hero"), hx - 8, hy - 24);
        if (!behind) drawSword(hx + DIRS[S.dir][0] * 3, hy - 9);
        const t = tileAt(Math.floor(S.x / T), Math.floor((S.y - 2) / T));
        if (t && t.wild && !t.rocky) for (let i = 0; i < 4; i++) tuft(wx - 5 + i * 3, wy + 1, ",");
      },
    });
    list.sort((a, b) => a.sort - b.sort);
    for (const o of list) o.draw ? o.draw() : lg.drawImage(o.img, o.x - cam.x, o.y - cam.y);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lo, 0, 0, view.width, view.height);

    const lights = [];
    for (const L of wc.lights) {
      if (L.person && L.person.hideWhen && S.flags[L.person.hideWhen]) continue;
      const x = L.x - cam.x, y = L.y - cam.y;
      if (x < -80 || y < -80 || x > LW + 80 || y > LH + 80) continue;
      const flick = 1 + 0.06 * Math.sin(now / 130 + L.seed * 7) + 0.03 * Math.sin(now / 41 + L.seed);
      lights.push({ x, y, r: L.r * flick, color: L.color });
    }
    lights.push({ x: wx - cam.x, y: wy - 10 - cam.y, r: m.mood.playerLight, color: "255,235,200", glow: 0.06 });
    for (const s of shots) if (s.kind === "fire") lights.push({ x: s.x - cam.x, y: s.y - cam.y, r: 22, color: "255,120,40", glow: 0.4 });
    for (const b of bombs) lights.push({ x: b.x - cam.x, y: b.y - 12 - cam.y, r: 14, color: "255,180,80", glow: 0.3 });
    for (const e of enemies) if (e.id === "ghost") lights.push({ x: e.x - cam.x, y: e.y - 12 - cam.y, r: 18, color: "255,140,60", glow: ghostFaded(e) ? 0.05 : 0.2 });
    for (const fx of effects) if (fx.kind === "ring" && now - fx.born < 250) lights.push({ x: fx.x - cam.x, y: fx.y - cam.y, r: 70, color: "255,170,80", glow: 0.5 });
    drawLighting(m.mood.ambient, lights);

    // sword trails & shockwaves (bright, on top of the lighting)
    if (P.attack) {
      const t = (now - P.attack.start) / (P.attack.kind === "spin" ? SPIN_MS : SWING_MS), a = swordAngle();
      const cx = (wx - cam.x) * SC, cy = (wy - 9 - cam.y) * SC, R = (P.attack.kind === "spin" ? 16 : 14) * SC;
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * (1 - t)})`;
      ctx.lineWidth = 3 * SC;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a - (P.attack.kind === "spin" ? 2.6 : 1.1), a);
      ctx.stroke();
    }
    for (const w of waves) {
      const t = (now - w.born) / w.ms;
      if (t < 0 || t > 1) continue;
      ctx.strokeStyle = `rgba(${w.color},${0.8 * (1 - t)})`;
      ctx.lineWidth = 4 * SC;
      ctx.beginPath();
      ctx.arc((w.x - cam.x) * SC, (w.y - cam.y) * SC, w.maxR * t * SC, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // ================================================================ heads-up display (drawn on the canvas)
  function drawHud() {
    if (!S || mode === "title" || mode === "end") return;
    ctx.imageSmoothingEnabled = false;
    const k = 3, hearts = S.maxHp / 4;
    for (let i = 0; i < hearts; i++) {
      const left = clamp(S.hp - i * 4, 0, 4), kind = left >= 4 ? 4 : left >= 1 ? 2 : 0;
      ctx.drawImage(icon("heart", kind), 14 + i * 30, 14, 9 * k, 8 * k);
    }
    ctx.font = "bold 26px Georgia, serif";
    ctx.textAlign = "left";
    ctx.lineJoin = "round";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#140c1c";
    let x = 14;
    const y = 76;
    for (const [img, w, h, n] of [[icon("coin", false), 8, 8, S.gold], [icon("firecracker"), 8, 12, S.items.firecracker || 0], [icon("bun"), 10, 8, S.items.bun || 0]]) {
      ctx.drawImage(img, x, y - h * k + 6, w * k, h * k);
      const s = String(n);
      ctx.strokeText(s, x + w * k + 6, y);
      ctx.fillStyle = "#fff4d6";
      ctx.fillText(s, x + w * k + 6, y);
      x += w * k + 22 + ctx.measureText(s).width;
    }
    if (boss) {
      const W = 520, X = (view.width - W) / 2, Y = view.height - 44;
      ctx.textAlign = "center";
      ctx.font = "bold 24px Georgia, serif";
      ctx.strokeText(boss.m.name, view.width / 2, Y - 10);
      ctx.fillStyle = "#ffe7a6";
      ctx.fillText(boss.m.name, view.width / 2, Y - 10);
      ctx.fillStyle = "rgba(10,8,26,0.85)";
      ctx.fillRect(X - 4, Y - 4, W + 8, 26);
      ctx.fillStyle = "#3a2430";
      ctx.fillRect(X, Y, W, 18);
      ctx.fillStyle = boss.dizzy || ["dizzy", "joke", "tired", "eat"].includes(boss.st) ? "#ffd34d" : "#e8312a";
      ctx.fillRect(X, Y, W * Math.max(0, boss.hp / boss.m.hp), 18);
      ctx.strokeStyle = "#d9b45a"; ctx.lineWidth = 2;
      ctx.strokeRect(X - 4, Y - 4, W + 8, 26);
    }
  }

  // ================================================================ title & ending scenes
  function drawScene(kind) {
    lg.imageSmoothingEnabled = false;
    lg.drawImage(battleBackground(kind), 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lo, 0, 0, view.width, view.height);
    drawLighting("rgba(20,10,40,0.35)", [{ x: 160, y: 120, r: 160 }]);
  }

  // ================================================================ main loop
  function update(dt) {
    updatePlayer(dt);
    if (mode !== "play") return;
    updateAttack();
    for (const e of enemies) if (!e.dead) updateMonster(e, dt);
    enemies = enemies.filter((e) => !e.dead || e === boss);
    updateShots(dt);
    updateBombs();
    updatePickups(dt);
  }

  function loop(t) {
    const dtMs = Math.min(50, t - (last || t));
    last = t;
    now = t;
    if (mode === "play" && S) update(dtMs / 1000);
    if (bannerUntil && now > bannerUntil) { $("banner").hidden = true; bannerUntil = 0; }

    let moodKind = null;
    if (mode === "title" || mode === "end") {
      moodKind = "petals";
      if (now > fireworkAt) { firework(); fireworkAt = now + rand(500, 1300); }
    } else if (S) moodKind = map().mood.particles;
    updateParticles(dtMs, moodKind);

    shake *= 0.88;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.translate(Math.round(rand(-1, 1) * shake) * SC, Math.round(rand(-1, 1) * shake) * SC);
    if (mode === "title") drawScene("village");
    else if (mode === "end") drawScene("palace");
    else if (S) drawWorld();
    drawParticles();
    drawEffects();
    drawPops();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(vignette, 0, 0);
    drawHud();
    if (now < flashUntil) {
      ctx.fillStyle = `rgba(255,255,255,${(flashUntil - now) / 300})`;
      ctx.fillRect(0, 0, view.width, view.height);
    }
    if (transition) {
      const p = Math.min(1, (now - transition.start) / transition.ms);
      const f = transition.open ? 1 - p : p;
      ctx.fillStyle = "#000";
      const rows = 12, h = view.height / rows;
      for (let i = 0; i < rows; i++) {
        const w = view.width * clamp(f * 1.6 - (i % 2 ? 0.3 : 0) * (1 - f), 0, 1);
        ctx.fillRect(i % 2 ? view.width - w : 0, Math.floor(i * h), w, Math.ceil(h) + 1);
      }
      if (p >= 1 && transition.open) transition = null;
    }
    requestAnimationFrame(loop);
  }
  async function wipe(open, ms = 380) {
    transition = { start: now, ms, open };
    await wait(ms);
  }

  // ================================================================ changing maps
  function enterMap() {
    if (cut.size) delete worlds[S.map];
    cut = new Set();
    for (const k of Object.keys(worlds)) if (k !== S.map) delete worlds[k];
    doorArmed = false;
    particles = [];
    P.kb = null; P.attack = null; P.chargeStart = 0;
    spawnMonsters();
  }

  async function changeMap(to, door) {
    mode = "busy";
    held = [];
    Sound.play("door");
    await wipe(false, 300);
    const from = S.map;
    S.map = to;
    const t = findChar(to, door), wc = world(to);
    // step one tile in from the edge of the map
    let ix = 0, iy = 0;
    if (t.y === 0) iy = 1; else if (t.y === wc.H - 1) iy = -1; else if (t.x === 0) ix = 1; else if (t.x === wc.W - 1) ix = -1;
    const p = tileCenter({ x: t.x + ix, y: t.y + iy });
    S.x = p.x; S.y = p.y;
    S.dir = iy > 0 ? "down" : iy < 0 ? "up" : ix > 0 ? "right" : ix < 0 ? "left" : S.dir;
    S.entry = { map: to, x: S.x, y: S.y };
    if (from !== to) enterMap();
    save();
    Sound.music(map().music);
    await wipe(true, 300);
    mode = "play";
    toast(map().name);
  }

  // ================================================================ screen bits
  function toast(text) {
    const t = $("toast");
    $("toast-text").textContent = text;
    t.classList.remove("show");
    void t.offsetWidth;
    t.classList.add("show");
  }
  function showBanner(msg, ms = 2500) {
    $("banner").textContent = msg;
    $("banner").hidden = false;
    bannerUntil = now + ms;
  }
  function say1(text) { showBanner(text, 1600); }

  function choices(boxId, list) {
    const box = $(boxId);
    box.innerHTML = "";
    menu = { boxId, list, index: Math.max(0, list.findIndex((c) => !c.disabled)) };
    list.forEach((c, i) => {
      const b = document.createElement("button");
      b.className = "choice";
      b.tabIndex = -1;
      b.innerHTML = c.label;
      b.disabled = !!c.disabled;
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", () => pickChoice(i));
      b.addEventListener("pointerenter", () => { if (!c.disabled && menu && menu.list === list) { menu.index = i; markSel(); } });
      box.appendChild(b);
    });
    markSel();
  }
  function markSel() {
    if (!menu) return;
    $(menu.boxId).querySelectorAll(".choice").forEach((b, i) => b.classList.toggle("sel", i === menu.index));
  }
  function moveSel(d) {
    if (!menu) return;
    const n = menu.list.length;
    for (let k = 1; k <= n; k++) {
      const i = (menu.index + d * k + n * 10) % n;
      if (!menu.list[i].disabled) { menu.index = i; break; }
    }
    Sound.play("blip");
    markSel();
  }
  function pickChoice(i) {
    if (locked || !menu) return;
    const c = menu.list[i];
    if (!c || c.disabled) return;
    Sound.init();
    Sound.play("select");
    c.fn();
  }

  function drawPortrait(canvas, who) {
    const g = canvas.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (!who) { canvas.hidden = true; return; }
    canvas.hidden = false;
    let img;
    if (who.look) img = personCanvas(who.look, "down", 0, "portrait:" + who.name);
    else if (who.sprite === "cat") img = cached("cat0", () => catPix(0));
    else img = monsterCanvas(who.monster || who.sprite);
    const k = Math.min(canvas.width / img.width, canvas.height / img.height);
    const w = Math.floor(img.width * k), h = Math.floor(img.height * k);
    g.drawImage(img, (canvas.width - w) / 2, canvas.height - h, w, h);
  }

  function say(lines, who = null) {
    return new Promise((resolve) => {
      const prev = mode;
      mode = "talk";
      held = [];
      P.attackHeld = false;
      $("banner").hidden = true;
      bannerUntil = 0;
      let i = 0, shown = 0, full = "", typing = null;
      $("dialog").hidden = false;
      $("dialog-name").textContent = who ? who.name : "";
      $("dialog-name").hidden = !who;
      drawPortrait($("portrait"), who);
      const show = () => {
        full = lines[i];
        shown = 0;
        clearInterval(typing);
        typing = setInterval(() => {
          shown++;
          $("dialog-text").textContent = full.slice(0, shown);
          if (shown % 3 === 0) Sound.play("talk");
          if (shown >= full.length) { clearInterval(typing); typing = null; }
        }, 20);
      };
      show();
      advanceDialog = () => {
        if (typing) { clearInterval(typing); typing = null; $("dialog-text").textContent = full; return; }
        i++;
        if (i < lines.length) return show();
        $("dialog").hidden = true;
        advanceDialog = null;
        mode = prev;
        resolve();
      };
    });
  }

  // ================================================================ talking
  async function talk(p, key) {
    if (p.boss) {
      const q = world(S.map).people.find((x) => x.key === key);
      if (q) return startBoss(q);
    }
    npcDir[key] = OPPOSITE[S.dir];
    const lines = p.after && S.flags[p.after.flag] ? p.after.lines : p.lines;
    if (p.action === "heal") {
      S.hp = S.maxHp;
      Sound.play("heal");
    }
    await say(lines, p);
    if (p.give && !S.flags[p.give.flag]) {
      const item = ITEMS[p.give.item];
      S.items[p.give.item] = (S.items[p.give.item] || 0) + p.give.count;
      S.flags[p.give.flag] = true;
      Sound.play("buy");
      await say([`You got ${p.give.count} × ${item.emoji} ${item.name}!`]);
    }
    save();
    if (p.action === "shop") openShop(p);
  }

  // ================================================================ shop
  function openShop(p) {
    mode = "shop";
    $("shop-title").textContent = p.name;
    $("shop-msg").textContent = "What would you like?";
    $("shop").hidden = false;
    backAction = closeShop;
    renderShop(p);
  }
  function renderShop(p) {
    $("shop-gold").textContent = S.gold;
    const keep = menu && menu.boxId === "shop-choices" ? menu.index : 0;
    const list = p.shop.map((id) => {
      if (ITEMS[id]) {
        const it = ITEMS[id];
        return {
          label: `${it.emoji} ${it.name}<span class="cost">${it.price} G</span><span class="about">${it.about} · you have ${S.items[id] || 0}</span>`,
          disabled: S.gold < it.price,
          fn: () => {
            S.gold -= it.price;
            S.items[id] = (S.items[id] || 0) + 1;
            Sound.play("buy");
            $("shop-msg").textContent = `You bought ${it.name}. Thank you!`;
            renderShop(p);
          },
        };
      }
      const g = GEAR[id], weapon = g.slot === "weapon";
      const value = (x) => (x ? (weapon ? GEAR[x].power : GEAR[x].guard) : 0);
      const owned = S[g.slot] === id, worse = !owned && value(S[g.slot]) >= value(id);
      const what = weapon ? `Hits for ${g.power}` : `You get hurt ${Math.round(g.guard * 100)}% less`;
      return {
        label: `${g.emoji} ${g.name}<span class="cost">${g.price} G</span><span class="about">${what}${owned ? " · equipped" : worse ? " · you have better" : ""}</span>`,
        disabled: owned || worse || S.gold < g.price,
        fn: () => {
          S.gold -= g.price;
          S[g.slot] = id;
          Sound.play("buy");
          $("shop-msg").textContent = `You equipped the ${g.name}!`;
          renderShop(p);
        },
      };
    });
    list.push({ label: "Leave", fn: closeShop });
    choices("shop-choices", list);
    if (!list[keep].disabled) { menu.index = keep; markSel(); }
  }
  function closeShop() {
    $("shop").hidden = true;
    backAction = null;
    menu = null;
    mode = "play";
    save();
  }

  // ================================================================ menu
  function openMenu() {
    mode = "menu";
    held = [];
    backAction = closeMenu;
    drawPortrait($("menu-portrait"), { name: "hero", look: HERO.look });
    const w = GEAR[S.weapon], a = S.armor ? GEAR[S.armor] : null;
    const items = Object.entries(S.items).filter(([, n]) => n > 0)
      .map(([id, n]) => `<li>${ITEMS[id].emoji} ${ITEMS[id].name} × ${n}</li>`).join("") || "<li>Nothing yet</li>";
    $("menu-body").innerHTML = `
      <h2>${HERO.name}</h2>
      <div class="stats">
        <div><span>Hearts</span><b>${(S.hp / 4).toFixed(S.hp % 4 ? 2 : 0).replace(/0$/, "")} / ${S.maxHp / 4}</b></div>
        <div><span>Gold</span><b>${S.gold} G</b></div>
        <div><span>Weapon</span><b>${w.emoji} ${w.name}</b></div>
        <div><span>Armor</span><b>${a ? `${a.emoji} ${a.name}` : "Pajamas"}</b></div>
      </div>
      <div class="cols"><div><b>Bag</b><ul>${items}</ul></div>
      <div><b>Controls</b><ul class="keys">${document.body.classList.contains("touch") ? `
        <li>Drag the gold stick to walk</li>
        <li>⚔️ swing &amp; talk</li>
        <li>Hold ⚔️, let go: spin!</li>
        <li>🧨 firecracker</li>
        <li>🥟 eat a bun</li>` : `
        <li><kbd>Arrows</kbd> / <kbd>WASD</kbd> move</li>
        <li><kbd>Space</kbd> swing &amp; talk</li>
        <li>Hold <kbd>Space</kbd>, let go: spin!</li>
        <li><kbd>X</kbd> firecracker 🧨</li>
        <li><kbd>C</kbd> eat a bun 🥟</li>`}
      </ul></div></div>
      <p class="about">Your progress saves by itself whenever you change areas.</p>`;
    choices("menu-choices", [
      { label: "Back to the adventure", fn: closeMenu },
      { label: "Start over", fn: () => { if (confirm("Start a brand new adventure? Your progress will be erased.")) { closeMenu(); newGame(); } } },
    ]);
    $("menu").hidden = false;
  }
  function closeMenu() {
    $("menu").hidden = true;
    backAction = null;
    menu = null;
    mode = "play";
  }

  // ================================================================ start & end
  function showTitle() {
    mode = "title";
    const saved = loadSave();
    const list = [];
    if (saved) list.push({ label: "Continue", fn: () => { S = saved; startPlaying(); } });
    list.push({ label: "New Adventure", fn: () => { if (!saved || confirm("Start a brand new adventure? Your saved progress will be erased.")) newGame(); } });
    $("title-logo").hidden = false;
    $("title-choices").hidden = false;
    choices("title-choices", list);
  }

  function startPlaying() {
    Sound.init();
    $("title-logo").hidden = true;
    $("title-choices").hidden = true;
    $("ending-logo").hidden = true;
    $("ending-choices").hidden = true;
    menu = null;
    boss = null;
    bossKey = null;
    enterMap();
    doorArmed = true;
    mode = "play";
    Sound.music(map().music);
    toast(map().name);
  }

  async function newGame() {
    S = newState();
    save();
    startPlaying();
    await say(INTRO);
  }

  function showEnding() {
    mode = "end";
    particles = [];
    $("ending-logo").hidden = false;
    $("ending-choices").hidden = false;
    Sound.music("title");
    choices("ending-choices", [
      { label: "Keep exploring", fn: () => { $("ending-logo").hidden = true; $("ending-choices").hidden = true; menu = null; mode = "play"; Sound.music(map().music); } },
      { label: "Play again", fn: newGame },
    ]);
  }

  // ================================================================ controls
  const KEY_DIRS = {
    ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
    w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
  };
  const isAction = (k) => k === " " || k === "Enter" || k === "z" || k === "Z" || k === "j" || k === "J";
  const isBomb = (k) => k === "x" || k === "X" || k === "k" || k === "K";
  const isBun = (k) => k === "c" || k === "C" || k === "l" || k === "L";
  const isBack = (k) => k === "Escape" || k === "m" || k === "M";
  const menuMode = () => ["title", "shop", "menu", "end"].includes(mode) && menu;

  function press(dir) { if (!held.includes(dir)) held.push(dir); }
  function release(dir) { held = held.filter((d) => d !== dir); }
  function actionDown() {
    Sound.init();
    if (mode === "talk" && advanceDialog) advanceDialog();
    else if (mode === "play") attackDown();
    else if (menuMode()) pickChoice(menu.index);
  }
  function actionUp() { if (mode === "play") attackUp(); else P.attackHeld = false; }
  function menuButton() {
    if (locked) return;
    if (backAction) { Sound.play("blip"); backAction(); } else if (mode === "play") { Sound.play("select"); openMenu(); }
  }

  document.addEventListener("keydown", (e) => {
    const dir = KEY_DIRS[e.key];
    if (mode === "play" || mode === "talk" || mode === "busy") {
      if (dir) { e.preventDefault(); if (mode !== "busy") press(dir); return; }
      if (isAction(e.key)) { e.preventDefault(); if (!e.repeat) actionDown(); return; }
      if (isBomb(e.key)) { e.preventDefault(); if (!e.repeat) lightFirecracker(); return; }
      if (isBun(e.key)) { if (!e.repeat) eatBun(); return; }
      if (isBack(e.key)) menuButton();
      return;
    }
    if (menuMode()) {
      if (dir === "up" || dir === "left") { e.preventDefault(); moveSel(-1); return; }
      if (dir === "down" || dir === "right") { e.preventDefault(); moveSel(1); return; }
      if (isAction(e.key)) { e.preventDefault(); if (!e.repeat) pickChoice(menu.index); return; }
      if (/^[1-9]$/.test(e.key)) { pickChoice(Number(e.key) - 1); return; }
    }
    if (isBack(e.key) || e.key === "x" || e.key === "X") menuButton();
  });
  document.addEventListener("keyup", (e) => {
    if (KEY_DIRS[e.key]) release(KEY_DIRS[e.key]);
    if (isAction(e.key)) actionUp();
  });
  window.addEventListener("blur", () => { held = []; actionUp(); });

  // Touch joystick: drag the gold knob in any of 8 directions
  if (matchMedia("(pointer: coarse)").matches) document.body.classList.add("touch");
  const stick = $("stick"), knob = stick.querySelector(".knob");
  let stickId = null, stickDirs = [], stickMain = null;
  function setStick(dirs, main) {
    for (const d of stickDirs) if (!dirs.includes(d)) release(d);
    for (const d of dirs) if (!stickDirs.includes(d)) press(d);
    if (main && main !== stickMain && menuMode()) moveSel(main === "up" || main === "left" ? -1 : 1);
    stickDirs = dirs; stickMain = main;
  }
  function stickMove(e) {
    const r = stick.getBoundingClientRect(), R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const len = Math.hypot(dx, dy), max = R * 0.6;
    const k = len > max ? max / len : 1;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    if (len < R * 0.22) { setStick([], null); return; }
    const nx = dx / len, ny = dy / len, dirs = [];
    if (ny < -0.38) dirs.push("up"); if (ny > 0.38) dirs.push("down");
    if (nx < -0.38) dirs.push("left"); if (nx > 0.38) dirs.push("right");
    setStick(dirs, Math.abs(nx) > Math.abs(ny) ? (nx < 0 ? "left" : "right") : (ny < 0 ? "up" : "down"));
  }
  function stickEnd(e) {
    if (e.pointerId !== stickId) return;
    stickId = null; knob.style.transform = ""; setStick([], null);
  }
  stick.addEventListener("pointerdown", (e) => {
    e.preventDefault(); Sound.init();
    stickId = e.pointerId; stick.setPointerCapture(e.pointerId); stickMove(e);
  });
  stick.addEventListener("pointermove", (e) => { if (e.pointerId === stickId) stickMove(e); });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) => stick.addEventListener(ev, stickEnd));

  const flashBtn = (b) => { b.classList.add("on"); setTimeout(() => b.classList.remove("on"), 120); };
  $("btn-a").addEventListener("pointerdown", (e) => { e.preventDefault(); $("btn-a").setPointerCapture(e.pointerId); actionDown(); });
  ["pointerup", "pointercancel"].forEach((ev) => $("btn-a").addEventListener(ev, actionUp));
  $("btn-b").addEventListener("pointerdown", () => flashBtn($("btn-b")));
  $("btn-bun").addEventListener("pointerdown", () => flashBtn($("btn-bun")));
  document.addEventListener("contextmenu", (e) => { if (document.body.classList.contains("touch")) e.preventDefault(); });
  // iOS long-press starts text selection from touchstart, so stop it on the controls
  document.querySelector(".controls").addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  document.addEventListener("selectstart", (e) => { if (document.body.classList.contains("touch")) e.preventDefault(); });

  // Full screen. iPhones don't allow it for web pages, so there we explain Add to Home Screen instead.
  const docEl = document.documentElement;
  const canFull = document.fullscreenEnabled || document.webkitFullscreenEnabled;
  const fullEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const installed = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone;
  const showTip = (html) => { $("tip").innerHTML = html; $("tip").hidden = false; };
  $("tip").addEventListener("click", () => { $("tip").hidden = true; });
  if (canFull || (!installed && document.body.classList.contains("touch"))) $("btn-full").hidden = false;
  $("btn-full").addEventListener("click", async () => {
    Sound.init();
    if (!canFull) {
      showTip("<b>Full screen on iPhone</b><br>Tap the Share button <b>⬆︎</b> in Safari, then <b>Add to Home Screen</b>. Open Jin's Quest from the new icon and it plays with no browser bars.<br><small>(tap to close)</small>");
      return;
    }
    try {
      if (fullEl()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else {
        await (docEl.requestFullscreen || docEl.webkitRequestFullscreen).call(docEl);
        if (screen.orientation && screen.orientation.lock) await screen.orientation.lock("landscape").catch(() => {});
      }
    } catch (err) { /* some browsers say no */ }
  });
  const onFull = () => { document.body.classList.toggle("full", !!fullEl()); $("btn-full").textContent = fullEl() ? "✕" : "⛶"; };
  document.addEventListener("fullscreenchange", onFull);
  document.addEventListener("webkitfullscreenchange", onFull);
  $("btn-b").addEventListener("pointerdown", (e) => { e.preventDefault(); Sound.init(); lightFirecracker(); });
  $("btn-bun").addEventListener("pointerdown", (e) => { e.preventDefault(); Sound.init(); eatBun(); });
  $("btn-menu").addEventListener("click", menuButton);
  $("dialog").addEventListener("click", () => { if (mode === "talk" && advanceDialog) advanceDialog(); });
  $("btn-mute").textContent = Sound.muted ? "🔇" : "🔊";
  $("btn-mute").addEventListener("click", () => { Sound.init(); $("btn-mute").textContent = Sound.toggleMute() ? "🔇" : "🔊"; });

  // For testing only: open the page with ?debug to poke at the game from the console.
  if (location.search.includes("debug")) {
    window.JQ = {
      get S() { return S; }, get mode() { return mode; }, get enemies() { return enemies; }, get boss() { return boss; },
      get shots() { return shots; }, get pickups() { return pickups; }, get P() { return P; },
      press, release, attackDown, attackUp, lightFirecracker, eatBun,
      go(mapId, tx, ty) { S.map = mapId; const p = tileCenter({ x: tx, y: ty }); S.x = p.x; S.y = p.y; S.entry = { map: mapId, x: S.x, y: S.y }; enterMap(); doorArmed = true; Sound.music(map().music); },
    };
  }
  localStorage.removeItem("jin-rpg-save"); // the old turn-based save doesn't fit the new game
  showTitle();
  requestAnimationFrame(loop);
})();
