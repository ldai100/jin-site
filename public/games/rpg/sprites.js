// =====================================================================
//  PIXEL ART! Every picture in the game is drawn here, one pixel at a time.
//  Characters get their colors from "look" in data.js.
// =====================================================================

const OUTLINE = "#1b1424";

// Make a color lighter (amt > 0) or darker (amt < 0)
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt);
  return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("");
}
const sh = (c) => [shade(c, 0.22), shade(c, -0.28)];

// The same x, y always gives the same "random" number (so maps look the same every time)
function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.p = new Array(w * h).fill(null); }
  set(x, y, c) {
    x = Math.floor(x); y = Math.floor(y);
    if (c && x >= 0 && y >= 0 && x < this.w && y < this.h) this.p[y * this.w + x] = c;
    return this;
  }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.p[y * this.w + x]; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  ellipse(cx, cy, rx, ry, c, shadeArr) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        let col = c;
        if (shadeArr) {
          const d = -nx * 0.6 - ny * 0.8;
          if (d > 0.5) col = shadeArr[0]; else if (d < -0.45) col = shadeArr[1];
        }
        this.set(x, y, col);
      }
    }
    return this;
  }
  poly(pts, c) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        const px = x + 0.5, py = y + 0.5;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.set(x, y, c);
      }
    }
    return this;
  }
  line(x0, y0, x1, y1, c, t = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 || 1;
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      this.rect(Math.round(x - (t - 1) / 2), Math.round(y - (t - 1) / 2), t, t, c);
    }
    return this;
  }
  // A thick wiggly shape along a path (tails, dragon bodies...)
  chain(pts, r0, r1, c, shadeArr) {
    const segs = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      segs.push(len);
      total += len;
    }
    let walked = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      for (let s = 0; s <= segs[i - 1]; s += 0.5) {
        const t = (walked + s) / total;
        const r = r0 + (r1 - r0) * t;
        const k = s / segs[i - 1];
        this.ellipse(ax + (bx - ax) * k, ay + (by - ay) * k, r, r, c, shadeArr);
      }
      walked += segs[i - 1];
    }
    return this;
  }
  outline(c = OUTLINE) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!this.get(x, y) && (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1))) add.push([x, y]);
    }
    add.forEach(([x, y]) => this.set(x, y, c));
    return this;
  }
  flipped() {
    const P = new Pix(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) P.p[y * this.w + (this.w - 1 - x)] = this.p[y * this.w + x];
    return P;
  }
  scaled(k) {
    const P = new Pix(this.w * k, this.h * k);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) P.rect(x * k, y * k, k, k, this.p[y * this.w + x]);
    return P;
  }
  toCanvas() {
    const c = document.createElement("canvas");
    c.width = this.w; c.height = this.h;
    const g = c.getContext("2d");
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const col = this.p[y * this.w + x];
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
    return c;
  }
}

const SPRITE_CACHE = {};
function cached(key, make) { return SPRITE_CACHE[key] || (SPRITE_CACHE[key] = make().toCanvas()); }

// White silhouette of a sprite (for the "got hit" flash)
const WHITE_CACHE = new Map();
function whiteVersion(canvas) {
  if (!WHITE_CACHE.has(canvas)) {
    const c = document.createElement("canvas");
    c.width = canvas.width; c.height = canvas.height;
    const g = c.getContext("2d");
    g.drawImage(canvas, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    WHITE_CACHE.set(canvas, c);
  }
  return WHITE_CACHE.get(canvas);
}

// ---------------------------------------------------------------- people
// A chibi person, 16 x 24 pixels. dir: down/up/left/right. frame: 0 standing, 1 & 2 walking.
function personPix(L, dir, frame) {
  if (dir === "right") return personPix(L, "left", frame).flipped();
  const P = new Pix(16, 24);
  const skin = L.skin || "#f3c9a1";
  const hair = L.hair || "#2b1d1a";
  const shirt = L.shirt || "#c0392b";
  const pants = L.pants || shade(shirt, -0.45);
  const shoes = L.shoes || "#3a2a22";
  const trim = L.trim || shade(shirt, 0.35);
  const eye = "#2a1a2e";
  const side = dir === "left";
  const dark = shade(shirt, -0.25);

  // legs or robe
  if (L.robe) {
    P.rect(4, 14, 8, 4, shirt).rect(3, 18, 10, 4, shirt).rect(3, 21, 10, 1, dark);
    if (!side) P.rect(11, 14, 1, 4, dark).rect(12, 18, 1, 4, dark);
    const f = frame === 1 ? [4, 10] : frame === 2 ? [5, 9] : [5, 9];
    P.rect(f[0], 22, 2, 1, shoes).rect(f[1], 22, 2, 1, shoes);
  } else if (!side) {
    const lUp = frame === 1 ? 1 : 0, rUp = frame === 2 ? 1 : 0;
    P.rect(5, 19, 2, 3 - lUp, pants).rect(5, 22 - lUp, 2, 1, shoes);
    P.rect(9, 19, 2, 3 - rUp, pants).rect(9, 22 - rUp, 2, 1, shoes);
  } else if (frame === 0) {
    P.rect(7, 19, 2, 3, pants).rect(6, 22, 3, 1, shoes);
  } else {
    const a = frame === 1;
    P.rect(a ? 9 : 8, 19, 2, 3, shade(pants, -0.2)).rect(a ? 9 : 8, 22, 3, 1, shoes);
    P.rect(a ? 5 : 6, 19, 2, 3, pants).rect(a ? 4 : 5, 22, 3, 1, shoes);
  }

  // body & arms
  if (!side) {
    if (!L.robe) P.rect(4, 14, 8, 5, shirt).rect(11, 14, 1, 5, dark).rect(4, 18, 8, 1, dark);
    if (dir === "down") P.rect(6, 14, 4, 1, trim).rect(7, 15, 2, 3, trim);
    if (L.belt) P.rect(4, 17, 8, 1, L.belt);
    if (L.apron && dir === "down") P.rect(5, 16, 6, 5, L.apron).rect(5, 20, 6, 1, shade(L.apron, -0.15));
    const lA = frame === 1 ? -1 : 0, rA = frame === 2 ? -1 : 0;
    P.rect(3, 14, 1, 4 + lA, shade(shirt, -0.1)).set(3, 18 + lA, skin);
    P.rect(12, 14, 1, 4 + rA, dark).set(12, 18 + rA, skin);
  } else {
    if (!L.robe) P.rect(5, 14, 6, 5, shirt).rect(5, 18, 6, 1, dark);
    P.rect(4, 14, 2, 1, trim);
    if (L.belt) P.rect(5, 17, 6, 1, L.belt);
    if (L.apron) P.rect(4, 16, 2, 4, L.apron);
    const ax = frame === 1 ? 5 : frame === 2 ? 9 : 7;
    P.rect(ax, 14, 2, 4, dark).rect(ax, 18, 2, 1, skin);
  }

  // head
  P.ellipse(8, 8, 5.5, 5.3, skin, [shade(skin, 0.12), shade(skin, -0.12)]);
  const inHair = (x, y) => {
    const nx = (x + 0.5 - 8) / 5.9, ny = (y + 0.5 - 7.8) / 5.7;
    return nx * nx + ny * ny <= 1;
  };
  if (L.hairStyle !== "bald") {
    for (let y = 1; y < 14; y++) for (let x = 1; x < 15; x++) {
      if (!inHair(x, y)) continue;
      let on = false;
      if (dir === "down") on = y <= 5 || (y === 6 && ![5, 6, 8, 9, 10].includes(x)) || (y >= 7 && y <= 9 && (x <= 3 || x >= 12));
      else if (dir === "up") on = y <= 12;
      else on = y <= 5 || (y === 6 && x >= 5) || (x >= 8 && y <= 11);
      if (on) P.set(x, y, (y === 3 || y === 4) && x >= 5 && x <= 7 ? shade(hair, 0.3) : hair);
    }
  } else if (L.hair) {
    if (dir !== "left") P.rect(2, 8, 1, 3, L.hair).rect(13, 8, 1, 3, L.hair);
    else P.rect(11, 8, 2, 3, L.hair);
  }
  if (L.hairStyle === "spiky") {
    const spikes = side ? [[6, 1], [8, 1], [10, 2], [12, 3], [13, 4]] : [[4, 2], [6, 1], [7, 1], [9, 1], [11, 2]];
    spikes.forEach(([x, y]) => P.set(x, y, hair));
  }
  if (L.hairStyle === "bun") P.ellipse(8, 2.2, 2.3, 1.8, hair, sh(hair)).set(10, 2, "#d4a017");
  if (L.hairStyle === "pigtails") {
    if (dir !== "left") P.ellipse(2.5, 11, 1.5, 2.5, hair).ellipse(13.5, 11, 1.5, 2.5, hair);
    else P.ellipse(12.5, 11, 1.5, 2.5, hair);
  }
  if (L.hairStyle === "long") {
    if (dir === "down") P.rect(2, 8, 2, 8, hair).rect(12, 8, 2, 8, hair);
    else if (dir === "up") P.rect(3, 8, 10, 8, hair);
    else P.rect(9, 8, 4, 8, hair);
  }
  if (L.headband) {
    for (let x = 2; x < 14; x++) if (P.get(x, 5) === hair || P.get(x, 5) === shade(hair, 0.3)) P.set(x, 5, L.headband);
    if (dir !== "down") P.set(side ? 13 : 12, 6, L.headband).set(side ? 14 : 13, 7, L.headband);
  }

  // face
  if (dir === "down") {
    P.rect(5, 9, 1, 2, eye).rect(10, 9, 1, 2, eye);
    if (L.blush) P.set(4, 11, "#f19a9a").set(11, 11, "#f19a9a");
  } else if (side) {
    P.rect(4, 9, 1, 2, eye);
    if (L.blush) P.set(4, 11, "#f19a9a");
  }
  if (L.stubble && dir !== "up") {
    if (dir === "down") P.rect(5, 12, 6, 2, shade(skin, -0.22));
    else P.rect(3, 12, 4, 2, shade(skin, -0.22));
  }
  if (L.beard && dir !== "up") {
    if (dir === "down") {
      P.rect(4, 11, 8, 3, L.beard).set(7, 11, skin).set(8, 11, skin);
      if (L.longBeard) P.rect(5, 14, 6, 2, L.beard).rect(6, 16, 4, 2, L.beard).rect(7, 18, 2, 1, L.beard);
    } else {
      P.rect(2, 11, 5, 3, L.beard);
      if (L.longBeard) P.rect(3, 14, 3, 3, L.beard).set(3, 17, L.beard);
    }
  }
  if (L.glasses && dir !== "up") {
    const fr = "#1f1f2a", lens = "#a9d8ff";
    if (dir === "down") P.rect(4, 9, 3, 2, fr).set(5, 9, lens).rect(9, 9, 3, 2, fr).set(10, 9, lens).rect(7, 9, 2, 1, fr);
    else P.rect(3, 9, 3, 2, fr).set(4, 9, lens).rect(6, 9, 4, 1, fr);
  }

  // hats & extras
  if (L.hat === "straw") {
    P.poly([[8, 0.5], [-0.5, 6.5], [16.5, 6.5]], "#d8b36a");
    P.rect(0, 6, 16, 1, "#a8843f").set(5, 3, "#b8924b").set(10, 3, "#b8924b").set(8, 1, "#b8924b");
  }
  if (L.hat === "chef") P.ellipse(8, 2.4, 4.6, 2.4, "#ffffff").rect(4, 3, 8, 3, "#ffffff").rect(4, 5, 8, 1, "#d8d8e0");
  if (L.staff && dir !== "up") P.rect(side ? 2 : 13, 4, 1, 19, "#7a5230").rect(side ? 1 : 12, 3, 3, 2, "#9a6a3a");

  return P.outline();
}

function personCanvas(L, dir, frame, key) {
  return cached(`p:${key}:${dir}:${frame}`, () => personPix(L, dir, frame));
}

function catPix(frame) {
  const P = new Pix(16, 16), fur = "#e8923a";
  P.ellipse(8, 11, 4.5, 3.8, fur, sh(fur)).ellipse(8, 6.5, 4, 3.4, fur, sh(fur));
  P.poly([[4, 5], [4.5, 1.5], [7, 4]], fur).poly([[9, 4], [11.5, 1.5], [12, 5]], fur);
  P.rect(6, 6, 1, 1, OUTLINE).rect(10, 6, 1, 1, OUTLINE).set(8, 8, "#f19a9a");
  P.rect(6, 10, 4, 3, "#fbe3c6");
  P.rect(5, 14, 2, 1, fur).rect(9, 14, 2, 1, fur);
  if (frame) P.line(12, 12, 14, 9, fur, 1).set(14, 8, fur); else P.line(12, 13, 15, 12, fur, 1);
  return P.outline();
}

// ---------------------------------------------------------------- monsters (they face right, toward Jin)
const MONSTER_ART = {
  monkey() {
    const P = new Pix(64, 64), fur = "#8a5a2b", face = "#e8c08a";
    P.chain([[20, 50], [11, 44], [8, 34], [12, 27], [18, 29]], 2.2, 1.6, fur, sh(fur));
    P.ellipse(19, 44, 3, 7, fur, sh(fur));
    P.ellipse(30, 44, 12, 13, fur, sh(fur)).ellipse(32, 47, 7, 8, face);
    P.ellipse(22, 57, 5, 3, fur, sh(fur)).ellipse(39, 58, 5, 3, fur, sh(fur));
    P.ellipse(20, 23, 4, 4, face).ellipse(44, 23, 4, 4, face);
    P.ellipse(32, 24, 12, 11, fur, sh(fur));
    P.ellipse(34, 28, 8, 7, face).ellipse(30, 22, 3.5, 3, face).ellipse(38, 22, 3.5, 3, face);
    P.rect(30, 21, 2, 3, OUTLINE).set(30, 21, "#fff").rect(37, 21, 2, 3, OUTLINE).set(37, 21, "#fff");
    P.set(34, 28, OUTLINE).set(36, 28, OUTLINE).line(30, 31, 39, 31, OUTLINE).set(30, 30, OUTLINE).set(39, 30, OUTLINE);
    P.ellipse(46, 38, 3, 7, fur, sh(fur));
    P.poly([[44, 29], [51, 23], [57, 25], [50, 31]], "#f4d03f").set(56, 24, "#6b4a10");
    return P.outline();
  },
  fox() {
    const P = new Pix(64, 64), fur = "#e8752a", white = "#fbefe0", inner = "#7a2e10";
    P.chain([[24, 44], [14, 38], [8, 28], [10, 18]], 5, 3, fur, sh(fur)).ellipse(10, 17, 3.2, 3.2, white);
    P.chain([[24, 47], [13, 47], [5, 41]], 5, 3, fur, sh(fur)).ellipse(5, 40, 3, 3, white);
    P.chain([[25, 42], [20, 30], [19, 20]], 5, 3, fur, sh(fur)).ellipse(19, 18, 3, 3, white);
    P.ellipse(32, 46, 13, 9, fur, sh(fur));
    P.rect(24, 52, 4, 8, shade(fur, -0.15)).rect(38, 52, 4, 8, fur).rect(24, 58, 4, 2, white).rect(38, 58, 4, 2, white);
    P.ellipse(42, 44, 5, 7, white);
    P.poly([[37, 27], [39, 15], [44, 25]], fur).poly([[39, 25], [40, 19], [42, 25]], inner);
    P.poly([[44, 25], [49, 14], [51, 27]], fur).poly([[46, 25], [49, 18], [50, 26]], inner);
    P.ellipse(45, 32, 9, 8, fur, sh(fur));
    P.poly([[47, 31], [59, 36], [47, 40]], white).ellipse(47, 37, 5, 3, white).rect(57, 35, 2, 2, OUTLINE);
    P.rect(47, 30, 4, 2, "#ffcf3a").set(49, 30, OUTLINE).set(50, 31, OUTLINE);
    ["#7fd3ff", "#b5e8ff"].forEach((c, i) => P.ellipse(6 + i * 50, 10 + i * 4, 2.5, 3.5, c));
    return P.outline();
  },
  ghost() {
    const P = new Pix(64, 64), red = "#d62828", gold = "#d4a017";
    P.chain([[32, 46], [30, 52], [35, 57], [29, 62]], 6, 1, "#e8f0ff", ["#ffffff", "#b8c6e8"]);
    P.ellipse(32, 30, 15, 17, red, ["#ff5a4a", "#8f1414"]);
    for (const x of [22, 27, 37, 42]) for (let y = 13; y < 48; y++) if (P.get(x, y)) P.set(x, y, shade(red, -0.3));
    P.rect(24, 12, 17, 3, gold).rect(24, 46, 17, 3, gold).rect(31, 6, 3, 6, "#5a3a1a");
    P.ellipse(26, 28, 3, 4, OUTLINE).ellipse(38, 28, 3, 4, OUTLINE).set(25, 26, "#fff").set(37, 26, "#fff");
    P.ellipse(32, 37, 4, 3, OUTLINE).rect(31, 38, 3, 1, "#ff8fa0");
    return P.outline();
  },
  jiangshi() {
    const P = new Pix(64, 64), robe = "#2d4a7a", gold = "#d4a017", skin = "#a8d5a0";
    P.rect(22, 26, 18, 26, robe).rect(37, 26, 3, 26, shade(robe, -0.25)).rect(20, 48, 22, 7, robe);
    P.rect(20, 54, 22, 2, gold).rect(30, 26, 2, 22, gold);
    P.rect(25, 32, 10, 9, "#c0392b").rect(25, 32, 10, 1, gold).rect(25, 40, 10, 1, gold);
    P.rect(40, 28, 16, 6, robe).rect(40, 33, 16, 1, shade(robe, -0.25)).rect(54, 28, 2, 6, gold).rect(56, 29, 4, 4, skin);
    P.rect(24, 56, 6, 4, OUTLINE).rect(33, 56, 6, 4, OUTLINE);
    P.ellipse(32, 18, 8, 8, skin, sh(skin));
    P.rect(22, 6, 20, 5, "#1b2a44").rect(20, 10, 24, 3, "#22344f").ellipse(32, 5, 2, 2, "#c0392b");
    P.rect(28, 17, 2, 2, OUTLINE).rect(31, 23, 5, 1, OUTLINE).set(33, 24, "#fff");
    P.rect(34, 11, 6, 13, "#f4d03f").rect(36, 13, 2, 9, "#c0392b").rect(35, 15, 4, 1, "#c0392b");
    return P.outline();
  },
  eagle() {
    const P = new Pix(64, 64), wing = "#6b4423", wing2 = "#8a5a2b";
    P.poly([[30, 30], [3, 9], [8, 21], [1, 27], [12, 32], [5, 38], [28, 41]], wing);
    for (let i = 0; i < 4; i++) P.line(10 + i * 4, 20 + i * 3, 26, 36, shade(wing, -0.3));
    P.poly([[28, 48], [36, 48], [39, 59], [25, 59]], wing);
    P.ellipse(32, 38, 9, 13, "#7a4e26", sh("#7a4e26")).ellipse(34, 42, 5, 8, "#e8d6b0");
    P.poly([[34, 30], [57, 5], [55, 17], [63, 19], [53, 29], [59, 35], [37, 41]], wing2);
    for (let i = 0; i < 4; i++) P.line(40 + i * 4, 34 - i * 4, 54, 16 + i * 4, shade(wing2, 0.25));
    P.rect(28, 50, 2, 4, "#f4c430").rect(35, 50, 2, 4, "#f4c430");
    P.ellipse(37, 22, 6, 6, "#f4f1ea", sh("#f4f1ea"));
    P.poly([[41, 20], [48, 23], [44, 27], [41, 26]], "#f4c430").set(46, 25, "#c89010");
    P.rect(38, 20, 2, 2, OUTLINE).rect(36, 19, 5, 1, "#8a7a60");
    P.line(2, 50, 6, 46, "#ffe95a").line(6, 46, 4, 44, "#ffe95a").line(56, 44, 61, 48, "#ffe95a");
    return P.outline();
  },
  panda() {
    const P = new Pix(64, 64), w = "#f4f4f0", b = "#26232b", wsh = ["#ffffff", "#cfcfd6"];
    P.rect(51, 20, 3, 32, "#5aa04a").rect(51, 30, 3, 1, "#3d7a32").rect(51, 41, 3, 1, "#3d7a32").poly([[54, 22], [61, 16], [56, 25]], "#5aa04a");
    P.ellipse(32, 44, 15, 15, w, wsh);
    P.ellipse(20, 56, 6, 4, b).ellipse(44, 56, 6, 4, b);
    P.ellipse(16, 42, 5, 8, b).ellipse(49, 38, 5, 8, b);
    P.ellipse(32, 33, 14, 4, b);
    P.ellipse(21, 12, 4, 4, b).ellipse(43, 12, 4, 4, b);
    P.ellipse(32, 22, 13, 11, w, wsh);
    P.ellipse(26, 22, 4, 3.5, b).ellipse(38, 22, 4, 3.5, b).set(27, 21, "#fff").set(37, 21, "#fff");
    P.line(22, 16, 29, 19, b).line(42, 16, 35, 19, b);
    P.ellipse(32, 27, 2, 1.5, b).line(29, 31, 35, 31, b).set(28, 32, b).set(36, 32, b);
    return P.outline();
  },
  stone() {
    const P = new Pix(64, 64), s = "#9aa0a6", d = "#6d737a";
    P.rect(8, 55, 48, 7, "#7d838a").rect(8, 55, 48, 1, "#a9aeb4");
    P.ellipse(28, 44, 14, 11, s, sh(s));
    P.rect(22, 46, 6, 10, s).rect(38, 44, 6, 12, shade(s, 0.1));
    P.ellipse(48, 50, 5, 5, "#b5bbc2", sh("#b5bbc2")).line(45, 48, 51, 52, d);
    for (let a = 0; a < Math.PI * 2; a += 0.45) P.ellipse(37 + Math.cos(a) * 13, 26 + Math.sin(a) * 12, 3, 3, d, sh(d));
    P.ellipse(37, 26, 12, 11, s, sh(s));
    P.ellipse(33, 24, 2.5, 2.5, "#e8e8e8").ellipse(42, 24, 2.5, 2.5, "#e8e8e8").set(34, 24, OUTLINE).set(43, 24, OUTLINE);
    P.rect(30, 20, 15, 2, d).ellipse(39, 29, 3, 2, d);
    P.rect(32, 32, 11, 4, "#4a2020").rect(32, 32, 11, 1, "#e8e8e8");
    return P.outline();
  },
  dragonling() {
    const P = new Pix(64, 64), g = "#2e9e6a", belly = "#f4d03f", red = "#e85d3a";
    P.ellipse(14, 60, 7, 3, "#e8eefc").ellipse(32, 61, 8, 3, "#e8eefc");
    P.poly([[2, 52], [10, 50], [9, 58]], red);
    const path = [[8, 54], [18, 58], [28, 52], [24, 42], [30, 34], [40, 36], [44, 30]];
    for (let i = 1; i < path.length; i++) P.poly([[path[i][0] - 2, path[i][1] - 4], [path[i][0], path[i][1] - 9], [path[i][0] + 2, path[i][1] - 4]], red);
    P.chain(path, 4, 6, g, sh(g));
    P.chain([[18, 60], [28, 55], [26, 44]], 2, 2, belly);
    P.rect(20, 59, 2, 3, belly).rect(34, 40, 2, 4, belly);
    P.poly([[41, 19], [34, 7], [45, 17]], belly).poly([[46, 18], [44, 5], [50, 17]], belly);
    P.ellipse(46, 24, 8, 6, g, sh(g)).ellipse(54, 27, 5, 4, "#3fb37f", sh("#3fb37f"));
    P.set(57, 26, OUTLINE).rect(47, 21, 2, 2, "#ffd34d").set(48, 21, OUTLINE);
    P.line(56, 29, 62, 34, belly).line(56, 25, 62, 21, belly);
    return P.outline();
  },
  nian() {
    const P = new Pix(92, 84), red = "#c0392b", gold = "#e8a317", cream = "#f3e5c0";
    P.chain([[16, 48], [7, 39], [7, 28], [13, 23]], 3.5, 2.5, red, sh(red)).ellipse(13, 20, 5, 6, "#f4b41a", sh("#f4b41a"));
    P.rect(12, 58, 9, 16, shade(red, -0.25)).rect(11, 72, 11, 3, cream);
    P.ellipse(38, 54, 25, 16, red, sh(red));
    P.ellipse(30, 50, 4, 3, "#f4b41a").ellipse(42, 47, 4, 3, "#f4b41a").ellipse(24, 58, 3, 2, "#f4b41a");
    P.rect(22, 60, 9, 16, red).rect(48, 60, 9, 16, red).rect(21, 74, 11, 3, cream).rect(47, 74, 11, 3, cream);
    for (let a = 0; a < Math.PI * 2; a += 0.4) {
      const x = 61 + Math.cos(a) * 19, y = 36 + Math.sin(a) * 18;
      P.poly([[61 + Math.cos(a - 0.25) * 14, 36 + Math.sin(a - 0.25) * 14], [x, y], [61 + Math.cos(a + 0.25) * 14, 36 + Math.sin(a + 0.25) * 14]], gold);
    }
    P.ellipse(61, 36, 17, 16, gold, sh(gold));
    P.ellipse(65, 38, 13, 12, "#d64532", sh("#d64532"));
    P.poly([[61, 22], [67, 2], [70, 22]], cream).line(66, 6, 68, 20, shade(cream, -0.2));
    P.rect(66, 32, 6, 3, "#ffe066").rect(69, 33, 2, 2, OUTLINE).poly([[62, 29], [75, 30], [62, 32]], OUTLINE);
    P.ellipse(76, 42, 7, 6, "#e8664f", sh("#e8664f")).ellipse(81, 39, 2.5, 2, OUTLINE);
    P.rect(67, 46, 15, 7, "#5a0f0f");
    for (let x = 67; x < 81; x += 3) P.poly([[x, 46], [x + 1.5, 49.5], [x + 3, 46]], "#ffffff");
    P.poly([[70, 53], [71.5, 49.5], [73, 53]], "#ffffff").poly([[77, 53], [78.5, 49.5], [80, 53]], "#ffffff");
    return P.outline();
  },
};

function monsterCanvas(id) {
  if (id === "dad") return cached("m:dad", () => personPix(MAPS.palace.people.d.look, "down", 0).scaled(3));
  return cached("m:" + id, () => MONSTER_ART[id]());
}

// ---------------------------------------------------------------- world objects
function treePix(kind, v) {
  const P = new Pix(24, 30);
  P.rect(10, 19, 4, 9, "#6b4226").rect(13, 19, 1, 9, "#4e2f1a").rect(9, 27, 6, 1, "#4e2f1a");
  if (kind === "pine") {
    const g = "#2f6b3a";
    for (let i = 0; i < 3; i++) P.poly([[12, 1 + i * 6], [2 + i, 12 + i * 5], [22 - i, 12 + i * 5]], i % 2 ? shade(g, -0.1) : g);
    P.set(11, 5, shade(g, 0.3)).set(9, 11, shade(g, 0.3)).set(8, 17, shade(g, 0.3));
  } else {
    const c = v < 0.5 ? "#f2a7c3" : "#f7c6d9";
    P.line(12, 20, 6, 14, "#6b4226", 2).line(12, 20, 18, 13, "#6b4226", 2);
    P.ellipse(12, 11, 9, 8, c, sh(c)).ellipse(6, 15, 5, 4, c, sh(c)).ellipse(18, 15, 5, 4, c, sh(c));
    for (let i = 0; i < 9; i++) P.set(4 + Math.floor(hash(i, 3, v * 99) * 16), 5 + Math.floor(hash(i, 7, v * 99) * 13), i % 2 ? "#ffffff" : "#d9557f");
  }
  return P.outline();
}

function bambooPix(v) {
  const P = new Pix(16, 36), g = "#5aa04a";
  [[2, 4], [7, 0], [12, 6]].forEach(([x, top], i) => {
    const c = i === 1 ? shade(g, 0.1) : shade(g, -0.1);
    P.rect(x, top + 2, 2, 34 - top, c).rect(x + 1, top + 2, 1, 34 - top, shade(c, -0.2));
    for (let y = top + 6 + Math.floor(v * 4); y < 34; y += 7) P.rect(x - 1, y, 4, 1, shade(g, -0.35));
    P.line(x + 1, top + 3, x + 5, top, "#7cc35f").line(x, top + 8, x - 3, top + 5, "#7cc35f");
  });
  return P.outline("#1e3a22");
}

function rockPix() {
  return new Pix(16, 14).ellipse(8, 8, 7, 5.5, "#8d929c", ["#b8bcc4", "#5f636c"]).set(5, 6, "#d0d4da").outline();
}

function lanternPix() {
  const P = new Pix(12, 28);
  P.rect(5, 6, 2, 22, "#5a3a1a").rect(2, 5, 8, 1, "#5a3a1a");
  P.ellipse(6, 13, 4.5, 5, "#e0322a", ["#ff7a5a", "#9a1a14"]).rect(3, 8, 6, 1, "#d4a017").rect(3, 18, 6, 1, "#d4a017");
  P.rect(5, 19, 2, 3, "#f4c430").set(6, 13, "#ffd27a");
  return P.outline();
}

function pillarPix() {
  const P = new Pix(14, 36);
  P.rect(2, 2, 10, 30, "#b3201f").rect(9, 2, 3, 30, "#7f1414").rect(3, 2, 1, 30, "#d94a3a");
  P.rect(1, 0, 12, 3, "#d4a017").rect(1, 8, 12, 1, "#d4a017").rect(0, 32, 14, 4, "#c9bfae").rect(0, 32, 14, 1, "#e8e0d0");
  return P.outline();
}

function housePix() {
  const P = new Pix(44, 46), wall = "#ece3d0", wood = "#5a3a22", roof = "#3d4452";
  P.rect(4, 22, 36, 22, wall).rect(4, 22, 36, 1, wood).rect(4, 43, 36, 1, wood).rect(4, 22, 1, 22, wood).rect(39, 22, 1, 22, wood);
  P.rect(18, 30, 8, 14, "#b3201f").rect(21, 30, 1, 14, "#7f1414").set(20, 37, "#d4a017").set(23, 37, "#d4a017");
  P.rect(15, 28, 2, 12, "#d62828").rect(27, 28, 2, 12, "#d62828");
  for (const wx of [7, 31]) {
    P.rect(wx, 27, 7, 7, "#ffd27a").rect(wx, 27, 7, 1, wood).rect(wx, 33, 7, 1, wood).rect(wx + 3, 27, 1, 7, wood).rect(wx, 30, 7, 1, wood);
  }
  P.poly([[0, 22], [44, 22], [40, 9], [4, 9]], roof);
  for (let x = 2; x < 42; x += 3) P.line(x, 10, x + (x < 22 ? -1 : 1), 21, shade(roof, -0.25));
  P.rect(0, 21, 44, 2, shade(roof, -0.35)).poly([[-1, 23], [3, 17], [5, 22]], roof).poly([[45, 23], [41, 17], [39, 22]], roof);
  P.rect(4, 8, 36, 2, "#2a2f3a").rect(2, 6, 3, 3, "#2a2f3a").rect(39, 6, 3, 3, "#2a2f3a");
  return P.outline();
}

// ---------------------------------------------------------------- battle backgrounds (320 x 192)
function battleBackground(kind) {
  const key = "bg:" + kind;
  if (SPRITE_CACHE[key]) return SPRITE_CACHE[key];
  const c = document.createElement("canvas");
  c.width = 320; c.height = 192;
  const g = c.getContext("2d");
  const R = (i) => hash(i, 77, kind.length);
  const SKY = {
    forest: ["#0a1430", "#13224a", "#1d3360", "#2a4a78"],
    village: ["#2b1b4a", "#4a2560", "#83335f", "#c4545a", "#f08a4b"],
    mountain: ["#1e2a4a", "#33507a", "#5f84b0", "#a6c3e0"],
    palace: ["#3a1205", "#6e2a0c", "#b5541a", "#e8962f", "#ffd27a"],
  }[kind];
  const bandH = Math.ceil(130 / SKY.length);
  SKY.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(0, i * bandH, 320, bandH);
    if (i > 0) { g.fillStyle = SKY[i - 1]; for (let x = 0; x < 320; x += 2) g.fillRect(x + ((i * bandH) % 2), i * bandH, 1, 1); }
  });
  if (kind !== "palace") for (let i = 0; i < 60; i++) { g.fillStyle = R(i) < 0.3 ? "#fff" : "#c8d4ff"; g.fillRect(Math.floor(R(i + 100) * 320), Math.floor(R(i + 200) * 80), 1, 1); }
  const ridge = (base, amp, f, col, seed) => {
    g.fillStyle = col;
    for (let x = 0; x < 320; x++) {
      const h = base - amp * (Math.sin(x * f + seed) * 0.6 + Math.sin(x * f * 2.3 + seed * 2) * 0.3 + Math.sin(x * f * 5.1) * 0.1);
      g.fillRect(x, Math.round(h), 1, 192);
    }
  };
  if (kind === "forest") {
    g.fillStyle = "#f4f1d0"; g.beginPath(); g.arc(250, 34, 14, 0, 7); g.fill();
    g.fillStyle = "#d8d4b0"; g.fillRect(244, 30, 4, 3); g.fillRect(254, 38, 3, 2);
    ridge(110, 18, 0.02, "#16294a", 1);
    for (let i = 0; i < 40; i++) {
      const x = Math.floor(R(i) * 330) - 5, w = 3 + Math.floor(R(i + 50) * 3), far = R(i + 90) < 0.5;
      g.fillStyle = far ? "#1f4a3a" : "#2f6b48";
      g.fillRect(x, 0, w, 150);
      g.fillStyle = far ? "#173a2d" : "#24543a";
      for (let y = Math.floor(R(i + 9) * 20); y < 150; y += 22) g.fillRect(x - 1, y, w + 2, 2);
    }
    g.fillStyle = "#2d4a2a"; g.fillRect(0, 138, 320, 54);
  } else if (kind === "village") {
    ridge(112, 20, 0.018, "#3a2550", 3);
    for (let i = 0; i < 7; i++) {
      const x = i * 48 - 10 + Math.floor(R(i) * 10), w = 40, top = 92 + Math.floor(R(i + 5) * 14);
      g.fillStyle = "#2a1f35"; g.fillRect(x, top, w, 140 - top);
      g.fillStyle = "#1d1626"; g.beginPath(); g.moveTo(x - 6, top + 2); g.lineTo(x + 4, top - 10); g.lineTo(x + w - 4, top - 10); g.lineTo(x + w + 6, top + 2); g.fill();
      g.fillStyle = "#ffc86a"; g.fillRect(x + 8, top + 12, 6, 6); g.fillRect(x + w - 14, top + 12, 6, 6);
    }
    g.fillStyle = "#3a2a1a"; for (let x = 0; x < 320; x++) g.fillRect(x, 64 + Math.round(Math.sin(x / 50) * 6), 1, 1);
    for (let x = 12; x < 320; x += 26) { g.fillStyle = "#e0322a"; g.fillRect(x, 66 + Math.round(Math.sin(x / 50) * 6), 5, 6); }
    g.fillStyle = "#6d5a3e"; g.fillRect(0, 138, 320, 54);
  } else if (kind === "mountain") {
    ridge(90, 40, 0.015, "#4a5e85", 2);
    ridge(112, 30, 0.025, "#33456a", 5);
    g.fillStyle = "#eef3ff";
    for (let x = 0; x < 320; x++) {
      const h = 90 - 40 * (Math.sin(x * 0.015 + 2) * 0.6 + Math.sin(x * 0.0345 + 4) * 0.3 + Math.sin(x * 0.0765) * 0.1);
      if (h < 70) g.fillRect(x, Math.round(h), 1, Math.round((70 - h) * 0.6));
    }
    g.fillStyle = "#8a8f99"; g.fillRect(0, 138, 320, 54);
  } else {
    g.fillStyle = "#5a1a0a"; g.fillRect(0, 0, 320, 18);
    g.fillStyle = "#d4a017"; g.fillRect(0, 18, 320, 3); g.fillRect(0, 26, 320, 1);
    g.fillStyle = "#2f6b5a"; for (let x = 0; x < 320; x += 4) g.fillRect(x, 4, 2, 12);
    for (let i = 0; i < 6; i++) {
      const x = 14 + i * 58;
      g.fillStyle = "#8f1414"; g.fillRect(x, 21, 18, 120);
      g.fillStyle = "#c02a22"; g.fillRect(x + 3, 21, 8, 120);
      g.fillStyle = "#d4a017"; g.fillRect(x - 2, 21, 22, 4); g.fillRect(x - 2, 132, 22, 6);
      g.fillStyle = "#e0322a"; g.fillRect(x + 6, 40, 7, 9);
    }
    g.fillStyle = "#e8dcc4"; g.fillRect(0, 138, 320, 54);
    g.fillStyle = "#cdbd9c";
    for (let i = -8; i <= 8; i++) for (let y = 138; y < 192; y++) g.fillRect(Math.round(160 + i * 20 * ((y - 120) / 18)), y, 1, 1);
    g.fillStyle = "#9e1b1b"; g.fillRect(120, 138, 80, 54);
    g.fillStyle = "#d4a017"; g.fillRect(120, 138, 80, 1); g.fillRect(124, 138, 1, 54); g.fillRect(195, 138, 1, 54);
  }
  const floor = { forest: "#2d4a2a", village: "#6d5a3e", mountain: "#8a8f99", palace: null }[kind];
  if (floor) {
    for (let y = 138, gap = 2; y < 192; y += gap, gap++) { g.fillStyle = shade(floor, -0.12); g.fillRect(0, y, 320, 1); }
    for (let i = 0; i < 160; i++) { g.fillStyle = shade(floor, R(i) < 0.5 ? 0.15 : -0.2); g.fillRect(Math.floor(R(i + 300) * 320), 139 + Math.floor(R(i + 400) * 53), 2, 1); }
  }
  g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, 138, 320, 2);
  SPRITE_CACHE[key] = c;
  return c;
}

// ---------------------------------------------------------------- action game sprites
// A monster shrunk down to walk around the map. Big art in, little pixel sprite out.
function smallMonster(id, size, faceLeft) {
  const key = `sm:${id}:${size}:${faceLeft ? 1 : 0}`;
  if (SPRITE_CACHE[key]) return SPRITE_CACHE[key];
  const big = monsterCanvas(id);
  const w = Math.round(size * big.width / Math.max(big.width, big.height));
  const h = Math.round(size * big.height / Math.max(big.width, big.height));
  const c = document.createElement("canvas");
  c.width = w + 2; c.height = h + 2;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  if (faceLeft) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(big, 1, 1, w, h);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < c.width && y < c.height && d[(y * c.width + x) * 4 + 3] === 255;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 110) { d[i + 3] = 0; continue; }
    const a = d[i + 3] / 255;
    // undo the dark outline bleeding in, and make colors a bit punchier
    for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, Math.round((d[i + k] / a - 128) * 1.12 + 128));
    d[i + 3] = 255;
  }
  const edge = [];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) edge.push((y * c.width + x) * 4);
  }
  for (const i of edge) { d[i] = 0x1b; d[i + 1] = 0x14; d[i + 2] = 0x24; d[i + 3] = 255; }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, c.width, c.height);
  g.putImageData(img, 0, 0);
  return (SPRITE_CACHE[key] = c);
}

// Dad as a big walking boss (twice normal size)
function bigPersonCanvas(L, dir, frame, key) {
  return cached(`bp:${key}:${dir}:${frame}`, () => personPix(L, dir, frame).scaled(2));
}

const ICONS = {
  heart(kind) { // kind: 4 = full, 2 = half, 0 = empty
    const P = new Pix(9, 8), red = "#e8312a", empty = "#3a2430";
    const rows = ["011000110", "111101111", "111111111", "111111111", "011111110", "001111100", "000111000", "000010000"];
    rows.forEach((r, y) => [...r].forEach((v, x) => { if (v === "1") P.set(x, y, kind === 4 || (kind === 2 && x < 5) ? red : empty); }));
    if (kind) P.set(2, 1, "#ffb3b0").set(1, 2, "#ffb3b0");
    return P.outline();
  },
  coin(big) {
    const P = new Pix(8, 8), c = big ? "#ff6b4a" : "#f4c430";
    P.ellipse(4, 4, 3.4, 3.4, c, sh(c)).rect(3, 3, 2, 2, shade(c, -0.45));
    return P.outline();
  },
  peach() {
    const P = new Pix(12, 12), c = "#ffb08a";
    P.ellipse(6, 7, 4.6, 4.2, c, sh(c)).line(6, 3, 6, 10, "#ff8a7a", 1).poly([[6, 3], [10, 0], [9, 3]], "#5aa04a").set(5, 5, "#fff0e0");
    return P.outline();
  },
  firecracker() {
    const P = new Pix(8, 12);
    P.rect(2, 3, 4, 8, "#d62828").rect(2, 5, 4, 1, "#f4c430").rect(2, 8, 4, 1, "#f4c430").rect(3, 3, 1, 8, "#ff6b5a").line(4, 3, 6, 0, "#e8d8a8", 1);
    return P.outline();
  },
  bun() {
    const P = new Pix(10, 8), c = "#f5ecd8";
    P.ellipse(5, 5, 4.4, 3, c, sh(c)).line(3, 3, 5, 2, "#d8c8a8", 1).line(5, 2, 7, 3, "#d8c8a8", 1);
    return P.outline();
  },
  banana() {
    const P = new Pix(8, 8);
    P.chain([[1, 2], [3, 6], [7, 6]], 1.2, 1.2, "#f4d03f").set(1, 1, "#6b4a10");
    return P.outline();
  },
  slipper() {
    const P = new Pix(10, 7), c = "#3b6ea5";
    P.ellipse(5, 4, 4.4, 2.4, c, sh(c)).rect(4, 2, 3, 1, "#f4f4f4");
    return P.outline();
  },
  chest(open) {
    const P = new Pix(16, 14), wood = "#9c5a28", gold = "#e8b33a";
    P.rect(1, 6, 14, 7, wood).rect(1, 6, 14, 1, shade(wood, 0.2)).rect(1, 12, 14, 1, shade(wood, -0.3));
    if (open) P.rect(1, 2, 14, 3, shade(wood, -0.35)).rect(2, 4, 12, 2, "#2a1408");
    else P.rect(1, 2, 14, 4, shade(wood, 0.1)).rect(1, 2, 14, 1, shade(wood, 0.3));
    P.rect(1, 2, 1, 11, gold).rect(14, 2, 1, 11, gold).rect(7, open ? 6 : 5, 2, 3, gold);
    return P.outline();
  },
};
function icon(name, arg) { return cached(`icon:${name}:${arg}`, () => ICONS[name](arg)); }
