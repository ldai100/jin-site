// =====================================================================
//  The game engine for Jin's Quest.
//  The world (maps, people, monsters) is in data.js, the pixel art in sprites.js,
//  and the music in audio.js.
// =====================================================================
(() => {
  const T = 16, VW = 20, VH = 12, LW = VW * T, LH = VH * T, SC = 4, STEP_MS = 180;
  const GROUND_Y = 152, FOE_X = 92, HERO_X = 240;
  const SAVE_KEY = "jin-rpg-save";
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };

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
    gr.addColorStop(1, "rgba(0,0,0,0.55)");
    g.fillStyle = gr;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  })();

  let S = null;            // everything that gets saved
  let mode = "title";      // title | walk | talk | battle | shop | menu | end | busy
  let moving = null, held = [], stepCount = 0, stepsSinceFight = 0;
  let B = null;            // the current battle
  let menu = null;         // the menu with the ▶ cursor
  let advanceDialog = null, backAction = null, locked = false;
  let transition = null, particles = [], pops = [], effects = [], tweens = [];
  let shake = 0, flashUntil = 0, now = 0, last = 0, spawnAcc = 0, fireworkAt = 0;
  const npcDir = {};
  const cam = { x: 0, y: 0 };

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, lo2, hi) => Math.max(lo2, Math.min(hi, v));

  // ================================================================ state
  function findChar(mapId, ch) {
    const rows = MAPS[mapId].rows;
    for (let y = 0; y < rows.length; y++) {
      const x = rows[y].indexOf(ch);
      if (x !== -1) return { x, y };
    }
    return { x: 1, y: 1 };
  }

  function newState() {
    const start = findChar("village", "@");
    return {
      map: "village", x: start.x, y: start.y, dir: "down",
      level: 1, xp: 0,
      hp: START_STATS.hp, maxHp: START_STATS.hp, qi: START_STATS.qi, maxQi: START_STATS.qi,
      atk: START_STATS.atk, def: START_STATS.def, gold: START_STATS.gold,
      items: { bun: 2, tea: 1, firecracker: 0 }, weapon: null, armor: null, flags: {},
    };
  }
  const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify(S));
  function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { return null; } }
  const attackPower = () => S.atk + (S.weapon ? GEAR[S.weapon].power : 0);
  const defensePower = () => S.def + (S.armor ? GEAR[S.armor].power : 0);

  // ================================================================ map helpers
  const map = () => MAPS[S.map];
  const charAt = (x, y) => (map().rows[y] || "")[x];
  function personAt(x, y) {
    const p = map().people[charAt(x, y)];
    return !p || (p.hideWhen && S.flags[p.hideWhen]) ? null : p;
  }
  function tileAt(x, y) {
    const ch = charAt(x, y);
    if (ch === undefined) return null;
    if (/[0-9]/.test(ch)) return TILES[":"];
    if (ch === "@" || map().people[ch]) return TILES["."];
    return TILES[ch] || TILES["."];
  }
  const blocked = (x, y) => { const t = tileAt(x, y); return !t || t.solid || !!personAt(x, y); };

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
    const under = (k) => (k === null ? null : "TBRHLX".includes(k) ? base : k);
    const ground = mk(W * T, H * T), g = ground.getContext("2d");
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      paintTile(g, under(kind(x, y)), x, y, m, (dx, dy) => under(kind(x + dx, y + dy)));
    }
    const objects = [], lights = [], people = [], wild = [], water = [];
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
      if (TILES[k] && TILES[k].wild) wild.push({ x, y, k });
      if (k === "~") water.push({ x, y });
      const ch = (m.rows[y] || "")[x];
      if (m.people[ch]) {
        people.push({ ch, x, y, p: m.people[ch], key: id + ":" + ch });
        if (m.people[ch].light) lights.push({ x: px + 8, y: py + 10, r: 60, color: "255,140,50", seed: v, person: m.people[ch] });
      }
    }
    return (worlds[id] = { W, H, ground, objects, lights, people, wild, water });
  }

  // ================================================================ drawing the world
  function drawWorld() {
    const m = map(), wc = world(S.map);
    let wx = S.x * T, wy = S.y * T, frame = 0;
    if (moving) {
      const t = Math.min(1, (now - moving.start) / STEP_MS);
      wx = (moving.fx + (S.x - moving.fx) * t) * T;
      wy = (moving.fy + (S.y - moving.fy) * t) * T;
      frame = t < 0.6 ? (stepCount % 2 ? 1 : 2) : 0;
    }
    wx = Math.round(wx); wy = Math.round(wy);
    cam.x = wc.W * T <= LW ? Math.round((wc.W * T - LW) / 2) : clamp(wx + 8 - LW / 2, 0, wc.W * T - LW);
    cam.y = wc.H * T <= LH ? Math.round((wc.H * T - LH) / 2) : clamp(wy + 8 - LH / 2, 0, wc.H * T - LH);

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

    const list = [];
    for (const o of wc.objects) if (inView(o.x, o.y)) list.push(o);
    for (const w of wc.wild) {
      if (!inView(w.x * T, w.y * T, 16)) continue;
      for (let i = 0; i < 3; i++) {
        const tx = w.x * T + 2 + Math.floor(hash(w.x, w.y, 90 + i) * 12), ty = w.y * T + 5 + Math.floor(hash(w.x, w.y, 95 + i) * 10);
        list.push({ sort: ty, draw: () => tuft(tx, ty, w.k) });
      }
    }
    for (const q of wc.people) {
      const p = q.p;
      if (p.hideWhen && S.flags[p.hideWhen]) continue;
      const px = q.x * T, py = q.y * T;
      if (!inView(px, py)) continue;
      list.push({
        sort: py + 15,
        draw: () => {
          if (p.sprite === "nian") {
            pixelShadow(lg, px + 8 - cam.x, py + 15 - cam.y, 16);
            lg.drawImage(monsterCanvas("nian"), px + 8 - 23 - cam.x, py + 16 - 42 - cam.y, 46, 42);
          } else if (p.sprite === "cat") {
            pixelShadow(lg, px + 8 - cam.x, py + 15 - cam.y, 5);
            lg.drawImage(cached("cat" + (Math.floor(now / 700) % 2), () => catPix(Math.floor(now / 700) % 2)), px - cam.x, py - cam.y);
          } else {
            pixelShadow(lg, px + 8 - cam.x, py + 15 - cam.y, 5);
            lg.drawImage(personCanvas(p.look, npcDir[q.key] || "down", 0, q.key), px - cam.x, py - 8 - cam.y);
          }
        },
      });
    }
    list.push({
      sort: wy + 15.5,
      draw: () => {
        pixelShadow(lg, wx + 8 - cam.x, wy + 15 - cam.y, 5);
        lg.drawImage(personCanvas(HERO.look, S.dir, frame, "hero"), wx - cam.x, wy - 8 - cam.y);
        const t = tileAt(S.x, S.y);
        if (t && t.wild) for (let i = 0; i < 4; i++) tuft(wx + 3 + i * 3, wy + 16, charAt(S.x, S.y));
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
    lights.push({ x: wx + 8 - cam.x, y: wy + 6 - cam.y, r: m.mood.playerLight, color: "255,235,200", glow: 0.06 });
    drawLighting(m.mood.ambient, lights);
  }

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
  const PARTICLE_RATE = { petals: 0.012, fireflies: 0.006, snow: 0.05, motes: 0.005 };
  function spawnParticle(kind) {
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
    particles = particles.filter((p) => p.life > 0 && p.y < LH + 10 && p.x > -60 && p.x < LW + 60);
  }
  function drawParticles() {
    for (const p of particles) {
      let a = Math.min(1, p.life / 500);
      if (p.pulse !== undefined) a *= 0.45 + 0.55 * Math.sin(now / 300 + p.pulse);
      if (a <= 0) continue;
      const x = Math.round(p.x) * SC, y = Math.round(p.y) * SC;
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
    for (const p of pops) {
      const t = (now - p.born) / 1100;
      const bounce = t < 0.15 ? Math.sin((t / 0.15) * Math.PI) * 10 : 0;
      ctx.globalAlpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      ctx.font = `bold ${p.size}px Georgia, serif`;
      ctx.lineWidth = p.size / 6;
      ctx.strokeStyle = "#140c1c";
      const x = p.x * SC, y = p.y * SC - t * 90 - bounce;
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
    for (const e of effects) {
      const t = (now - e.born) / 420;
      ctx.globalAlpha = 1 - t;
      if (e.kind === "slash") {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 10 * (1 - t) + 2;
        const L = 26 * SC, cx = e.x * SC, cy = e.y * SC, k = Math.min(1, t * 3);
        ctx.beginPath(); ctx.moveTo(cx - L / 2, cy - L / 2); ctx.lineTo(cx - L / 2 + L * k, cy - L / 2 + L * k); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + L / 2, cy - L / 2); ctx.lineTo(cx + L / 2 - L * k, cy - L / 2 + L * k); ctx.stroke();
      } else if (e.kind === "ring") {
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(e.x * SC, e.y * SC, (8 + t * 40) * SC, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function tween(obj, key, to, ms) {
    return new Promise((res) => tweens.push({ obj, key, from: obj[key], to, start: now, ms, res }));
  }
  function updateTweens() {
    tweens = tweens.filter((tw) => {
      const t = Math.min(1, (now - tw.start) / tw.ms);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      tw.obj[tw.key] = tw.from + (tw.to - tw.from) * e;
      if (t >= 1) { tw.res(); return false; }
      return true;
    });
  }

  // ================================================================ title, battle & ending scenes
  function drawScene(kind) {
    lg.imageSmoothingEnabled = false;
    lg.drawImage(battleBackground(kind), 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lo, 0, 0, view.width, view.height);
    drawLighting("rgba(20,10,40,0.35)", [{ x: 160, y: 120, r: 160 }]);
  }

  function battleLights() {
    const list = [{ x: HERO_X, y: GROUND_Y - 20, r: 70 }, { x: B.foeX, y: GROUND_Y - 30, r: 90 }];
    if (B.bg === "forest") list.push({ x: 250, y: 34, r: 70, color: "200,220,255", glow: 0.25 });
    if (B.bg === "village") for (let x = 14; x < 320; x += 26) list.push({ x: x + 2, y: 69 + Math.round(Math.sin(x / 50) * 6), r: 18, color: "255,120,60", glow: 0.3 });
    if (B.bg === "palace") for (let i = 0; i < 6; i++) list.push({ x: 14 + i * 58 + 9, y: 45, r: 36, color: "255,140,60", glow: 0.3 });
    return list;
  }

  function drawBattle() {
    lg.imageSmoothingEnabled = false;
    lg.drawImage(battleBackground(B.bg), 0, 0);
    const fimg = monsterCanvas(B.id);
    let bob = 0;
    if (B.id === "ghost" || B.id === "eagle" || B.id === "dragonling") bob = Math.round(Math.sin(now / 320) * 2.5);
    if (B.id === "jiangshi") bob = -Math.round(Math.abs(Math.sin(now / 260)) * 5);
    const fx = Math.round(B.foeX - fimg.width / 2), fy = GROUND_Y - fimg.height + bob;
    pixelShadow(lg, B.foeX, GROUND_Y - 1, fimg.width * 0.32);
    lg.globalAlpha = B.foeAlpha;
    lg.drawImage(fimg, fx, fy);
    if (now < B.foeFlash) { lg.globalAlpha = 0.85; lg.drawImage(whiteVersion(fimg), fx, fy); }
    lg.globalAlpha = 1;
    if (B.broken) {
      for (let i = 0; i < 3; i++) {
        const a = now / 300 + i * 2.1, sx = Math.round(B.foeX + Math.cos(a) * 16), sy = Math.round(fy - 4 + Math.sin(a) * 3);
        lg.fillStyle = "#ffe066";
        lg.fillRect(sx - 1, sy, 3, 1); lg.fillRect(sx, sy - 1, 1, 3);
      }
    }
    const himg = personCanvas(HERO.look, "left", B.heroFrame, "hero");
    const hx = Math.round(B.heroX - 16), hy = GROUND_Y - 48;
    pixelShadow(lg, B.heroX, GROUND_Y - 1, 11);
    lg.drawImage(himg, hx, hy, 32, 48);
    if (now < B.heroFlash) { lg.globalAlpha = 0.8; lg.drawImage(whiteVersion(himg), hx, hy, 32, 48); lg.globalAlpha = 1; }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lo, 0, 0, view.width, view.height);
    const mood = MAPS[B.mapId].mood;
    drawLighting(mood.ambient.replace(/[\d.]+\)$/, (a) => `${(parseFloat(a) * 0.6).toFixed(2)})`), battleLights());
  }
  const foeTop = () => GROUND_Y - monsterCanvas(B.id).height;
  const foeMid = () => GROUND_Y - monsterCanvas(B.id).height / 2;

  // ================================================================ main loop
  function loop(t) {
    const dt = Math.min(50, t - (last || t));
    last = t;
    now = t;
    updateTweens();
    if (moving && now - moving.start >= STEP_MS) { moving = null; arrived(); }
    if (mode === "walk" && !moving && held.length) tryStep(held[held.length - 1]);

    let moodKind = null;
    if (mode === "title" || mode === "end") {
      moodKind = "petals";
      if (now > fireworkAt) { firework(); fireworkAt = now + rand(500, 1300); }
    } else if (B) moodKind = MAPS[B.mapId].mood.particles;
    else if (S) moodKind = map().mood.particles;
    updateParticles(dt, moodKind);

    shake *= 0.88;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.translate(Math.round(rand(-1, 1) * shake) * SC, Math.round(rand(-1, 1) * shake) * SC);
    if (mode === "title") drawScene("village");
    else if (mode === "end") drawScene("palace");
    else if (B) drawBattle();
    else if (S) drawWorld();
    drawParticles();
    drawEffects();
    drawPops();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(vignette, 0, 0);
    if (now < flashUntil) {
      ctx.fillStyle = `rgba(255,255,255,${(flashUntil - now) / 200})`;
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

  // ================================================================ walking
  function tryStep(dir) {
    S.dir = dir;
    const [dx, dy] = DIRS[dir];
    if (blocked(S.x + dx, S.y + dy)) return;
    moving = { fx: S.x, fy: S.y, start: now };
    stepCount++;
    S.x += dx;
    S.y += dy;
  }

  function arrived() {
    const ch = charAt(S.x, S.y);
    const exitTo = map().exits[ch];
    if (exitTo) return changeMap(exitTo, ch);
    if (tileAt(S.x, S.y).wild && map().monsters.length) {
      stepsSinceFight++;
      if (stepsSinceFight > 3 && Math.random() < ENCOUNTER_CHANCE) {
        stepsSinceFight = 0;
        startBattle(pick(map().monsters));
      }
    }
  }

  async function changeMap(to, door) {
    mode = "busy";
    held = [];
    Sound.play("door");
    await wipe(false, 300);
    S.map = to;
    const p = findChar(to, door);
    S.x = p.x;
    S.y = p.y;
    stepsSinceFight = 0;
    particles = [];
    save();
    Sound.music(map().music);
    updateHud();
    await wipe(true, 300);
    mode = "walk";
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

  function updateHud() {
    if (!S) return;
    $("hud").innerHTML =
      `<b>${HERO.name}</b> <span class="lv">Lv ${S.level}</span>` +
      `<span class="stat hp">HP <b>${S.hp}</b>/${S.maxHp}</span>` +
      `<span class="stat qi">Qi <b>${S.qi}</b>/${S.maxQi}</span>` +
      `<span class="stat gold">${S.gold} G</span>`;
  }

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
    npcDir[key] = OPPOSITE[S.dir];
    const lines = p.after && S.flags[p.after.flag] ? p.after.lines : p.lines;
    if (p.action === "heal") {
      S.hp = S.maxHp;
      S.qi = S.maxQi;
      updateHud();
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
    if (p.battle) startBattle(p.battle);
  }

  function interact() {
    const [dx, dy] = DIRS[S.dir];
    const p = personAt(S.x + dx, S.y + dy);
    if (p) talk(p, S.map + ":" + charAt(S.x + dx, S.y + dy));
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
      const g = GEAR[id];
      const current = S[g.slot] ? GEAR[S[g.slot]].power : 0;
      const stat = g.slot === "weapon" ? "Attack" : "Defense";
      const owned = S[g.slot] === id, worse = !owned && current >= g.power;
      return {
        label: `${g.emoji} ${g.name}<span class="cost">${g.price} G</span><span class="about">+${g.power} ${stat}${owned ? " · equipped" : worse ? " · you have better" : ""}</span>`,
        disabled: owned || worse || S.gold < g.price,
        fn: () => {
          S.gold -= g.price;
          S[g.slot] = id;
          Sound.play("buy");
          $("shop-msg").textContent = `You equipped the ${g.name}! ${stat} is now ${g.slot === "weapon" ? attackPower() : defensePower()}.`;
          renderShop(p);
        },
      };
    });
    list.push({ label: "Leave", fn: closeShop });
    choices("shop-choices", list);
    if (!list[keep].disabled) { menu.index = keep; markSel(); }
    updateHud();
  }
  function closeShop() {
    $("shop").hidden = true;
    backAction = null;
    menu = null;
    mode = "walk";
    save();
  }

  // ================================================================ menu
  function openMenu() {
    mode = "menu";
    backAction = closeMenu;
    drawPortrait($("menu-portrait"), { name: "hero", look: HERO.look });
    const weapon = S.weapon ? `${GEAR[S.weapon].emoji} ${GEAR[S.weapon].name}` : "Bare fists";
    const armor = S.armor ? `${GEAR[S.armor].emoji} ${GEAR[S.armor].name}` : "Pajamas";
    const items = Object.entries(S.items).filter(([, n]) => n > 0)
      .map(([id, n]) => `<li>${ITEMS[id].emoji} ${ITEMS[id].name} × ${n}</li>`).join("") || "<li>Nothing yet</li>";
    const skills = SKILLS.filter((s) => S.level >= s.level)
      .map((s) => `<li>${s.type ? ATTACK_TYPES[s.type].icon : "🍃"} ${s.name} <span class="about">(${s.qi} Qi)</span></li>`).join("");
    $("menu-body").innerHTML = `
      <h2>${HERO.name} <span class="lv">Lv ${S.level}</span></h2>
      <div class="stats">
        <div><span>HP</span><b>${S.hp} / ${S.maxHp}</b></div>
        <div><span>Qi</span><b>${S.qi} / ${S.maxQi}</b></div>
        <div><span>Attack</span><b>${attackPower()}</b></div>
        <div><span>Defense</span><b>${defensePower()}</b></div>
        <div><span>XP</span><b>${S.xp} / ${xpToNextLevel(S.level)}</b></div>
        <div><span>Gold</span><b>${S.gold} G</b></div>
      </div>
      <p><b>Weapon:</b> ${weapon} &nbsp; <b>Armor:</b> ${armor}</p>
      <div class="cols"><div><b>Kung Fu</b><ul>${skills}</ul></div><div><b>Bag</b><ul>${items}</ul></div></div>
      <p class="about">Your game saves by itself.</p>`;
    choices("menu-choices", [
      { label: "Back to the game", fn: closeMenu },
      { label: "Start over", fn: () => { if (confirm("Start a brand new game? Your progress will be erased.")) { closeMenu(); newGame(); } } },
    ]);
    $("menu").hidden = false;
  }
  function closeMenu() {
    $("menu").hidden = true;
    backAction = null;
    menu = null;
    mode = "walk";
  }

  // ================================================================ battle
  function banner(msg) {
    $("banner").textContent = msg;
    $("banner").hidden = false;
  }

  function updateBattleUI() {
    const m = B.m;
    $("foe-name").textContent = m.name;
    $("foe-hp").style.width = `${Math.max(0, (B.hp / m.hp) * 100)}%`;
    $("foe-shield").textContent = B.broken ? "!" : B.shield;
    $("foe-shield").classList.toggle("broken", B.broken);
    $("foe-weak").innerHTML = m.weak.map((t) => (B.revealed[t]
      ? `<span class="weak" title="${ATTACK_TYPES[t].name}">${ATTACK_TYPES[t].icon}</span>`
      : `<span class="weak unknown">?</span>`)).join("");
    $("hero-name").innerHTML = `${HERO.name} <span class="lv">Lv ${S.level}</span>`;
    $("hero-hp").style.width = `${(S.hp / S.maxHp) * 100}%`;
    $("hero-hp-text").textContent = `${S.hp} / ${S.maxHp}`;
    $("hero-qi").style.width = `${(S.qi / S.maxQi) * 100}%`;
    $("hero-qi-text").textContent = `${S.qi} / ${S.maxQi}`;
    updateHud();
  }

  function showBattleUI(on) {
    ["foe-panel", "hero-panel", "banner"].forEach((id) => ($(id).hidden = !on));
    $("commands").hidden = true;
    $("hud").hidden = on;
  }

  async function startBattle(id) {
    const m = MONSTERS[id];
    mode = "busy";
    held = [];
    Sound.play("encounter");
    Sound.music(m.boss ? "boss" : "battle");
    await wipe(false, 450);
    B = {
      id, m, mapId: S.map, hp: m.hp, shield: m.shield, broken: false, stun: 0, revealed: {}, healed: false,
      bg: map().battleBg, foeX: FOE_X, heroX: HERO_X, heroFrame: 0, foeFlash: 0, heroFlash: 0, foeAlpha: 1,
    };
    particles = [];
    showBattleUI(true);
    updateBattleUI();
    banner(m.boss ? `${m.name} wants to fight!` : `A wild ${m.name} appears!`);
    mode = "battle";
    await wipe(true, 450);
    battleMenu();
  }

  function battleMenu() {
    locked = false;
    backAction = null;
    $("commands").hidden = false;
    choices("commands", [
      { label: `Attack <span class="tag">${ATTACK_TYPES.strike.icon}</span>`, fn: () => act(doAttack) },
      { label: "Kung Fu", fn: kungFuMenu },
      { label: "Items", fn: itemMenu },
      { label: "Run", fn: () => act(doRun), disabled: B.m.boss },
    ]);
  }

  function kungFuMenu() {
    backAction = battleMenu;
    const list = SKILLS.filter((s) => S.level >= s.level).map((s) => ({
      label: `${s.type ? ATTACK_TYPES[s.type].icon : "🍃"} ${s.name}<span class="cost">${s.qi} Qi</span><span class="about">${s.about}</span>`,
      disabled: S.qi < s.qi,
      fn: () => act(() => doSkill(s)),
    }));
    list.push({ label: "Back", fn: battleMenu });
    choices("commands", list);
  }

  function itemMenu() {
    backAction = battleMenu;
    const list = Object.entries(S.items).filter(([, n]) => n > 0).map(([id, n]) => ({
      label: `${ITEMS[id].emoji} ${ITEMS[id].name}<span class="cost">×${n}</span><span class="about">${ITEMS[id].about}</span>`,
      disabled: (ITEMS[id].heal && S.hp >= S.maxHp) || (ITEMS[id].qi && S.qi >= S.maxQi),
      fn: () => act(() => useItem(id)),
    }));
    if (!list.length) banner("Your bag is empty! Buy things at a shop.");
    list.push({ label: "Back", fn: battleMenu });
    choices("commands", list);
  }

  const damage = (atk, def, power = 1) => Math.max(1, Math.round(atk * power * rand(0.85, 1.15) - def * 0.5));

  function hitFoe(d, type) {
    const weak = B.m.weak.includes(type);
    if (B.broken) d *= 2;
    B.hp = Math.max(0, B.hp - d);
    B.foeFlash = now + 120;
    shake = Math.max(shake, weak ? 6 : 3);
    burst(B.foeX, foeMid(), weak ? ["#ffd34d", "#ffffff"] : ["#ffffff", "#ffe9c0"], 12, 0.1, 0.0003, 500);
    pop(B.foeX + rand(-12, 12), foeTop() + 14, String(d), weak ? "#ffd34d" : "#ffffff", weak ? 66 : 54);
    if (weak) {
      B.revealed[type] = true;
      if (!B.broken) {
        B.shield--;
        if (B.shield <= 0) {
          B.broken = true;
          B.stun = 1;
          B.shield = 0;
          Sound.play("break");
          flashUntil = now + 200;
          shake = 9;
          burst(B.foeX, foeMid(), ["#7fe3ff", "#ffffff", "#bff4ff"], 30, 0.16, 0.0004, 800, 2);
          pop(B.foeX, foeTop() - 2, "BREAK!", "#7fe3ff", 86);
          banner(`${B.m.name} is BROKEN! It can't move, and takes double damage!`);
        }
      }
    }
    updateBattleUI();
  }

  async function heroDash() { B.heroFrame = 1; await tween(B, "heroX", B.foeX + 56, 170); }
  async function heroBack() { B.heroFrame = 2; await tween(B, "heroX", HERO_X, 220); B.heroFrame = 0; }

  async function doAttack() {
    banner(`${HERO.name} attacks!`);
    await heroDash();
    let d = damage(attackPower(), B.m.def);
    const crit = Math.random() < 0.1;
    if (crit) { d = Math.round(d * 1.5); pop(B.foeX, foeTop() - 10, "CRITICAL!", "#ff9a3c", 40); }
    Sound.play("slash");
    slashEffect(B.foeX, foeMid());
    hitFoe(d, "strike");
    await wait(260);
    await heroBack();
  }

  async function doSkill(s) {
    S.qi -= s.qi;
    banner(`${s.name}!`);
    updateBattleUI();
    if (s.healPct) {
      const heal = Math.min(S.maxHp - S.hp, Math.round(S.maxHp * s.healPct));
      S.hp += heal;
      Sound.play("heal");
      burst(HERO_X, GROUND_Y - 24, ["#9dffb0", "#ffffff", "#5fe08a"], 24, 0.05, -0.00008, 1000, 1, "120,255,160");
      pop(HERO_X, GROUND_Y - 52, `+${heal}`, "#7dff9a");
      await wait(900);
      return;
    }
    B.heroFrame = 1;
    if (s.type === "wind") {
      Sound.play("wind");
      for (let i = 0; i < 3; i++) { ringEffect(B.foeX, foeMid(), "#9dffcf"); await wait(110); }
      burst(B.foeX, foeMid(), ["#c8ffe0", "#9dffcf", "#ffffff"], 26, 0.13, 0, 600);
    } else if (s.type === "fire") {
      Sound.play("fire");
      for (let i = 0; i < 4; i++) { burst(B.foeX + rand(-14, 14), foeMid() + rand(-14, 14), ["#ff5a1f", "#ffb02e", "#ffe066"], 16, 0.08, -0.0002, 700, 2, "255,140,40"); await wait(90); }
    }
    const hits = s.hits || 1;
    if (hits > 1) await heroDash();
    for (let i = 0; i < hits; i++) {
      if (hits > 1) { Sound.play("slash"); slashEffect(B.foeX + rand(-8, 8), foeMid() + rand(-8, 8)); }
      hitFoe(damage(attackPower(), B.m.def, s.power), s.type);
      await wait(hits > 1 ? 240 : 400);
    }
    if (hits > 1) await heroBack();
    B.heroFrame = 0;
  }

  async function useItem(id) {
    const it = ITEMS[id];
    S.items[id]--;
    banner(`${HERO.name} uses ${it.name}!`);
    if (it.heal) {
      const heal = Math.min(S.maxHp - S.hp, it.heal);
      S.hp += heal;
      Sound.play("heal");
      burst(HERO_X, GROUND_Y - 24, ["#9dffb0", "#ffffff"], 16, 0.05, -0.00008, 900);
      pop(HERO_X, GROUND_Y - 52, `+${heal}`, "#7dff9a");
    } else if (it.qi) {
      const qi = Math.min(S.maxQi - S.qi, it.qi);
      S.qi += qi;
      Sound.play("heal");
      burst(HERO_X, GROUND_Y - 24, ["#9ad0ff", "#ffffff"], 16, 0.05, -0.00008, 900);
      pop(HERO_X, GROUND_Y - 52, `+${qi} Qi`, "#9ad0ff");
    } else if (it.damage) {
      Sound.play("boom");
      for (let i = 0; i < 5; i++) {
        burst(B.foeX + rand(-20, 20), foeMid() + rand(-20, 20), ["#ff3b2f", "#ffd34d", "#ffffff"], 14, 0.12, 0.0003, 500, 2, "255,120,60");
        shake = 5;
        await wait(80);
      }
      flashUntil = now + 120;
      hitFoe(it.damage, it.type);
      if (B.m.weak.includes(it.type) && B.id === "nian") banner("BANG! POP! CRACKLE! The Nian HATES loud noises!");
    }
    updateBattleUI();
    await wait(700);
  }

  async function doRun() {
    if (Math.random() < 0.65) {
      banner("You got away safely!");
      await tween(B, "heroX", 360, 400);
      return "ran";
    }
    banner("You tried to run... but couldn't escape!");
    await wait(800);
  }

  async function act(action) {
    locked = true;
    menu = null;
    $("commands").hidden = true;
    const result = await action();
    updateBattleUI();
    if (result === "ran") return leaveBattle();
    if (B.hp <= 0) return winBattle();
    await wait(350);
    await enemyTurn();
    updateBattleUI();
    if (S.hp <= 0) return loseBattle();
    battleMenu();
  }

  async function enemyTurn() {
    const m = B.m;
    if (B.broken) {
      if (B.stun > 0) {
        B.stun--;
        banner(`${m.name} is stunned and can't move!`);
        await wait(1000);
        return;
      }
      B.broken = false;
      B.shield = m.shield;
      banner(`${m.name} recovers! Its shield is back up.`);
      updateBattleUI();
      await wait(900);
    }
    if (m.healOnce && !B.healed && B.hp < m.hp * m.healOnce.below) {
      B.healed = true;
      B.hp = Math.min(m.hp, B.hp + m.healOnce.amount);
      Sound.play("heal");
      banner(`${m.name} ${m.healOnce.text}`);
      burst(B.foeX, foeMid(), ["#9dffb0", "#ffffff"], 20, 0.05, -0.00008, 1000);
      pop(B.foeX, foeTop() + 10, `+${m.healOnce.amount}`, "#7dff9a");
      updateBattleUI();
      await wait(1800);
      return;
    }
    const mv = pick(m.moves);
    if (mv.joke) {
      banner(`${m.name} ${mv.text}`);
      await wait(1100);
      banner(pick(DAD_JOKES));
      await wait(2400);
    } else {
      banner(`${m.name} ${mv.text}!`);
      await wait(400);
    }
    await tween(B, "foeX", FOE_X + 34, 150);
    const d = Math.min(S.hp, damage(m.atk, defensePower(), mv.power || 1));
    S.hp -= d;
    Sound.play("hurt");
    B.heroFlash = now + 140;
    shake = Math.max(shake, 5);
    burst(B.heroX, GROUND_Y - 24, ["#ff6b6b", "#ffffff"], 10, 0.09, 0.0003, 450);
    pop(B.heroX, GROUND_Y - 50, String(d), "#ff7a7a");
    if (mv.joke) banner(`It's SO bad. You groan and lose ${d} HP.`);
    if (mv.drainQi) {
      const lost = Math.min(S.qi, mv.drainQi);
      S.qi -= lost;
      if (lost) pop(B.heroX + 14, GROUND_Y - 34, `-${lost} Qi`, "#9ad0ff", 40);
    }
    updateBattleUI();
    await tween(B, "foeX", FOE_X, 220);
    await wait(450);
  }

  async function leaveBattle() {
    mode = "busy";
    locked = true;
    await wipe(false, 380);
    showBattleUI(false);
    B = null;
    particles = [];
    menu = null;
    backAction = null;
    locked = false;
    stepsSinceFight = 0;
    Sound.music(map().music);
    updateHud();
    save();
    mode = "walk";
    await wipe(true, 380);
  }

  async function winBattle() {
    const m = B.m;
    Sound.music("victory");
    Sound.play("win");
    burst(B.foeX, foeMid(), ["#ffffff", "#ffe9c0", "#ffd34d"], 40, 0.12, -0.00005, 1200, 1, "255,230,160");
    tween(B, "foeAlpha", 0, 700);
    banner(`You defeated ${m.name}!`);
    await wait(1100);
    if (m.xp || m.gold) {
      S.xp += m.xp;
      S.gold += m.gold;
      banner(`+${m.xp} XP    +${m.gold} gold`);
      updateBattleUI();
      await wait(1200);
    }
    while (S.xp >= xpToNextLevel(S.level)) {
      S.xp -= xpToNextLevel(S.level);
      S.level++;
      S.maxHp += LEVEL_UP.hp;
      S.maxQi += LEVEL_UP.qi;
      S.atk += LEVEL_UP.atk;
      S.def += LEVEL_UP.def;
      S.hp = S.maxHp;
      S.qi = S.maxQi;
      Sound.play("level");
      burst(HERO_X, GROUND_Y - 24, ["#ffd34d", "#ffffff"], 30, 0.07, -0.0001, 1200, 1, "255,220,120");
      pop(HERO_X, GROUND_Y - 56, "LEVEL UP!", "#ffd34d", 50);
      banner(`LEVEL UP! ${HERO.name} is now level ${S.level}! HP and Qi are full.`);
      updateBattleUI();
      await wait(1600);
      for (const s of SKILLS.filter((sk) => sk.level === S.level)) {
        banner(`${HERO.name} learned a new Kung Fu move: ${s.name}!`);
        await wait(1800);
      }
    }
    if (m.flag) S.flags[m.flag] = true;
    await leaveBattle();
    if (m.winLines) await say(m.winLines);
    if (m.final) showEnding();
  }

  async function loseBattle() {
    const m = B.m, id = B.id;
    Sound.music(null);
    Sound.play("lose");
    banner(`Oh no... ${HERO.name} is knocked out!`);
    await tween(B, "heroX", HERO_X + 6, 200);
    await wait(1500);
    const lost = Math.floor(S.gold / 2);
    S.gold -= lost;
    S.hp = S.maxHp;
    S.qi = S.maxQi;
    S.map = "village";
    const home = findChar("village", "@");
    S.x = home.x;
    S.y = home.y;
    S.dir = "down";
    await leaveBattle();
    if (m.loseLines) await say(m.loseLines, { name: m.name, monster: id });
    await say([
      `${HERO.name} wakes up at Nǎinai's house...`,
      `"Aiyah, you poor thing! Rest up and try again." (You dropped ${lost} gold.)`,
      "Tip: hit monsters where they're weak to BREAK them, and buy better gear in the shop!",
    ], MAPS.village.people.g);
  }

  // ================================================================ start & end
  function showTitle() {
    mode = "title";
    const saved = loadSave();
    const list = [];
    if (saved) list.push({ label: "Continue", fn: () => { S = saved; startPlaying(); } });
    list.push({ label: "New Game", fn: () => { if (!saved || confirm("Start a brand new game? Your saved game will be erased.")) newGame(); } });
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
    $("hud").hidden = false;
    menu = null;
    particles = [];
    mode = "walk";
    updateHud();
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
    $("hud").hidden = true;
    $("ending-logo").hidden = false;
    $("ending-choices").hidden = false;
    Sound.music("title");
    choices("ending-choices", [
      { label: "Keep exploring", fn: () => { $("ending-logo").hidden = true; $("ending-choices").hidden = true; $("hud").hidden = false; menu = null; mode = "walk"; Sound.music(map().music); } },
      { label: "Play again", fn: newGame },
    ]);
  }

  // ================================================================ controls
  const KEY_DIRS = {
    ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
    w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
  };
  const isAction = (k) => k === " " || k === "Enter" || k === "z" || k === "Z";
  const isBack = (k) => k === "Escape" || k === "m" || k === "M" || k === "x" || k === "X";
  const menuMode = () => ["title", "battle", "shop", "menu", "end"].includes(mode) && menu;

  function press(dir) { if (!held.includes(dir)) held.push(dir); }
  function release(dir) { held = held.filter((d) => d !== dir); }
  function actionButton() {
    Sound.init();
    if (mode === "talk" && advanceDialog) advanceDialog();
    else if (mode === "walk" && !moving) interact();
    else if (menuMode()) pickChoice(menu.index);
  }
  function menuButton() {
    if (locked) return;
    if (backAction) { Sound.play("blip"); backAction(); } else if (mode === "walk") { Sound.play("select"); openMenu(); }
  }

  document.addEventListener("keydown", (e) => {
    const dir = KEY_DIRS[e.key];
    if (mode === "walk" || mode === "talk" || mode === "busy") {
      if (dir) { e.preventDefault(); if (mode !== "busy") press(dir); return; }
      if (isAction(e.key)) { e.preventDefault(); if (!e.repeat) actionButton(); return; }
      if (isBack(e.key)) menuButton();
      return;
    }
    if (menuMode()) {
      if (dir === "up" || dir === "left") { e.preventDefault(); moveSel(-1); return; }
      if (dir === "down" || dir === "right") { e.preventDefault(); moveSel(1); return; }
      if (isAction(e.key)) { e.preventDefault(); if (!e.repeat) pickChoice(menu.index); return; }
      if (/^[1-9]$/.test(e.key)) { pickChoice(Number(e.key) - 1); return; }
    }
    if (isBack(e.key)) menuButton();
  });
  document.addEventListener("keyup", (e) => { if (KEY_DIRS[e.key]) release(KEY_DIRS[e.key]); });
  window.addEventListener("blur", () => (held = []));

  document.querySelectorAll("[data-dir]").forEach((b) => {
    const dir = b.dataset.dir;
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (menuMode()) moveSel(dir === "up" || dir === "left" ? -1 : 1);
      else press(dir);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, () => release(dir)));
  });
  $("btn-a").addEventListener("click", actionButton);
  $("btn-menu").addEventListener("click", menuButton);
  $("dialog").addEventListener("click", actionButton);
  $("btn-mute").textContent = Sound.muted ? "🔇" : "🔊";
  $("btn-mute").addEventListener("click", () => { Sound.init(); $("btn-mute").textContent = Sound.toggleMute() ? "🔇" : "🔊"; });

  showTitle();
  requestAnimationFrame(loop);
})();
