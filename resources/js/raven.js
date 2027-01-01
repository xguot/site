/* Dot-matrix marginal illustrations for the homepage, using the site palette. */
(function () {
  "use strict";

  const TOTAL = 780;
  const STRANDS = 5;
  const COLUMNS = TOTAL / STRANDS;
  const WAVE_SPEED = 0.42; // string lengths per second
  const ORBIT_DRAG = 0.24;
  const ORBIT_RATE = 2.35;
  const MAX_NODES = 92;
  const nodeCount = length => clamp(Math.round(length / 7.4), 32, MAX_NODES);
  const INITIAL_BRANCH_AGE = 4.2;
  const BRANCH_DURATION = 42;
  // Release just 0.12s before wave launch so the wave rides the peak recoil of springBounce(dt, 14, 4).
  const RELEASE = BRANCH_DURATION - 0.12;

  /* Dot grids sampled from the site’s raven silhouette. */
  const FALLBACK_PERCH_52 = [
    "",
    "",
    ".........................................###",
    ".......................................#######",
    "......................................###########",
    ".....................................#####.########",
    "....................................#############",
    "..................................############",
    "................................############",
    "..............................##############",
    "............................###############",
    "..........................#################",
    ".........................##################",
    ".......................########ooo#########",
    ".....................########ooooo#########",
    "...................#########oooooo########",
    ".................#########ooooooo########",
    "................########oooooooo########",
    "...............#######oooooooo##########",
    ".............########oooooooo##########",
    "...........########ooooooo############",
    ".........########oooooo#############",
    ".......##########o#################",
    ".....#############################",
    "....############......###########",
    "....########.............######",
    "...#######...............######",
    "..######.................#####",
    "..####...................#####",
    "..........................####",
    "...........................####",
    "............................#####",
    "............................######",
    "...........................#######",
    "...............................####",
    ".................................####",
    "",
    "",
    ""
  ];

  const FALLBACK_MINI_36 = [
    "", "",
    "...........................#####",
    "..........................###.#####",
    ".........................#########",
    ".......................########",
    ".....................#########",
    "...................###########",
    ".................#############",
    "................#####ooo######",
    ".............######ooooo#####",
    "............#####oooooo#####",
    "...........#####oooooo######",
    ".........#####oooooo#######",
    ".......######ooooo########",
    ".....#######oo##########",
    "....###################",
    "...######.........####",
    "..#####..........####",
    ".####............####",
    "..................###",
    "...................###",
    "....................###",
    ".....................###",
    ".......................##",
    "", ""
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function fract(v) {
    return v - Math.floor(v);
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function parseHex(hex, fallback) {
    let s = (hex || "").trim().replace(/^#/, "");
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    if (s.length !== 6) return fallback;
    const n = parseInt(s, 16);
    return isNaN(n) ? fallback : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function computeDepthMap(cells) {
    // Peel one layer of boundary pixels at a time, from silhouette to center.
    const depth = new Map();
    let frontier = new Set(cells.map(({gx, gy}) => gx + "," + gy));
    for (let d = 0; frontier.size; d++) {
      const next = new Set();
      for (const key of frontier) {
        const [x, y] = key.split(",").map(Number);
        if (
          frontier.has((x - 1) + "," + y) &&
          frontier.has((x + 1) + "," + y) &&
          frontier.has(x + "," + (y - 1)) &&
          frontier.has(x + "," + (y + 1))
        ) {
          next.add(key);
        } else {
          depth.set(key, d);
        }
      }
      frontier = next;
    }
    return depth;
  }

  function cellsToModel(cells, cols, rows, axisX, axisY) {
    const depthMap = computeDepthMap(cells);
    const halfC = cols / 2;
    const halfR = rows / 2;
    const aspect = rows / cols;
    const list = [];
    for (const c of cells) {
      const nx = ((c.gx + 0.5) / halfC) - 1;
      const ny = (((c.gy + 0.5) / halfR) - 1) * aspect;
      const dp = Math.min(depthMap.get(c.gx + "," + c.gy) || 0, 5) / 5;
      const proj = (nx - 0.85) * axisX + (ny + 0.56) * axisY;
      const along = clamp(proj / 1.95, 0, 1);
      // Give each feather a fixed position across the bird. Narrow the
      // cross-section at the head, beak, tail and feet for front views.
      const head = smoothstep(0.06, 0.49, nx) * (1 - smoothstep(-0.41, -0.15, ny));
      const span = smoothstep(-0.99, -0.24, nx) * (1 - smoothstep(0.57, 0.94, nx));
      const foot = smoothstep(0.21, 0.34, ny) * smoothstep(-0.12, 0.02, nx);
      const girth = 0.09 + span * (0.31 - 0.18 * head - 0.30 * foot);
      const seed = fract(Math.sin(c.gx * 12.9898 + c.gy * 78.233) * 43758.5453);
      const lateral = girth * Math.sqrt(0.29 + 0.71 * dp) * (2 * seed - 1);
      list.push({
        nx, ny, head, lateral, seed,
        depth: dp,
        along,
        baseTone: c.sheen
          ? 2.5 + 0.35 * dp
          : clamp(1.72 - 0.82 * (ny / aspect) - 0.5 * dp + 0.36 * nx, 0.06, 2.05)
      });
    }
    list.sort((a, b) => a.along - b.along);
    return list;
  }

  function rowsToCells(rowsArr) {
    const cells = [];
    for (let gy = 0; gy < rowsArr.length; gy++) {
      const r = rowsArr[gy];
      for (let gx = 0; gx < r.length; gx++) {
        const ch = r.charAt(gx);
        if (ch === "#" || ch === "o") {
          cells.push({ gx, gy, sheen: ch === "o" });
        }
      }
    }
    return cells;
  }

  /* Pre-bake a 64x64 radial sprite with exact quadratic falloff (1 - r)^2,
     matching codewhale.net's WebGL point-halo shader at 60fps in Canvas 2D. */
  function makeGlowSprite(rgb) {
    const size = 64;
    const half = size / 2;
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const octx = off.getContext("2d");
    const img = octx.createImageData(size, size);
    const data = img.data;
    const r = Math.round(rgb[0]);
    const g = Math.round(rgb[1]);
    const b = Math.round(rgb[2]);
    for (let y = 0; y < size; y++) {
      const dy = y + 0.5 - half;
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - half;
        const t = 1 - Math.hypot(dx, dy) / half;
        const idx = (y * size + x) * 4;
        if (t > 0) {
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = Math.round(t * t * 255);
        }
      }
    }
    octx.putImageData(img, 0, 0);
    return off;
  }

  /* Read theme palette from CSS custom properties */
  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    const dark = theme.matches;
    /* 0:deep, 1:mid, 2:light, 3:foam, 4:water/mint, 5:rose/fault, 6:bark/pebble, 7:violet/lilac */
    const colors = [
      parseHex(cs.getPropertyValue("--raven-deep"), dark ? [46, 105, 89] : [22, 46, 39]),
      parseHex(cs.getPropertyValue("--raven-mid"), dark ? [83, 150, 131] : [39, 83, 69]),
      parseHex(cs.getPropertyValue("--raven-light"), dark ? [148, 210, 191] : [61, 117, 100]),
      parseHex(cs.getPropertyValue("--raven-foam"), dark ? [235, 252, 246] : [94, 155, 136]),
      parseHex(cs.getPropertyValue("--raven-water"), dark ? [114, 211, 214] : [31, 115, 127]),
      parseHex(cs.getPropertyValue("--raven-rose"), dark ? [227, 138, 157] : [166, 52, 85]),
      parseHex(cs.getPropertyValue("--raven-bark"), dark ? [199, 166, 137] : [117, 88, 64]),
      parseHex(cs.getPropertyValue("--raven-violet"), dark ? [182, 165, 227] : [88, 70, 143])
    ];
    const abyss = parseHex(cs.getPropertyValue("--raven-abyss"), [29, 70, 59]);
    const tideLight = parseHex(cs.getPropertyValue("--raven-tide-light"), [102, 178, 166]);
    const tideFoam = parseHex(cs.getPropertyValue("--raven-tide-foam"), [148, 214, 202]);
    const sage = parseHex(cs.getPropertyValue(dark ? "--primary" : "--secondary"), colors[1]);
    const shallows = colors[2].map((c, i) => Math.round(0.60 * c + 0.40 * colors[4][i]));
    /* Dark mode uses a 5-stop luminance ramp: moonlit celadon -> sea-glass -> Org sage -> pine-jade -> evergreen abyss. */
    const sea = dark
      ? [colors[3], colors[2], colors[1], colors[0], abyss]
      : [colors[3], colors[2], shallows, sage, colors[0]];
    // Order the strands from the shaded underside to the crest.
    const tide = dark
      ? [abyss, colors[0], colors[1], colors[2], colors[3]]
      : [
          colors[0],
          colors[1],
          colors[2].map((c, i) => Math.round(0.55 * c + 0.45 * colors[4][i])),
          tideLight,
          tideFoam
        ];
    /* Bright sea-glass caustic gleam on sunlit wave crests in both themes. */
    const causticColor = dark
      ? colors[4]
      : colors[4].map((c, i) => Math.round(0.38 * c + 0.62 * [190, 240, 232][i]));
    const glow = parseFloat(cs.getPropertyValue("--raven-glow")) || 0;
    const seaSprites = [];
    if (glow > 0) {
      for (let s = 0; s < 8; s++) {
        const u = (s / 7) * 4;
        const lo = Math.floor(u);
        const hi = Math.min(4, Math.ceil(u));
        const f = u - lo;
        seaSprites.push(makeGlowSprite(sea[lo].map((c, ch) => c + (sea[hi][ch] - c) * f)));
      }
    }
    const sprites = glow > 0 ? {
      sea: seaSprites,
      water: makeGlowSprite(colors[4]),
      violet: makeGlowSprite(colors[7]),
      rose: makeGlowSprite(colors[5])
    } : null;
    const linkTints = dark
      ? { cv: colors[2], email: colors[4], github: [186, 204, 198] }
      : { cv: [84, 134, 118], email: [64, 152, 166], github: [130, 150, 148] };
    return { colors, sea, tide, causticColor, sprites, linkTints };
  }

  // Draw the still parts as strings of dots. All coordinates are relative to
  // the half-width of the scene, so the drawings keep their proportions.
  function stroke(points, count, path, tone, size = 1, alpha = 1) {
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const [x, y] = path(u);
      points.push({x, y, tone, size, alpha});
    }
  }

  function ring(points, count, x, y, rx, ry, tone, size, alpha) {
    stroke(points, count, u => {
      const a = 2 * Math.PI * u * (count - 1) / count;
      return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
    }, tone, size, alpha);
  }

  // Bough knots in portrait radii, measured from the center and lower rim.
  // The stem dips under the portrait and rises to the slender right shoot.
  const BOUGH_KNOTS = [
    [-2.66, 0.08],
    [-2.08, -0.14],
    [-1.62, -0.16],
    [-1.02, 0.05],
    [-0.24, 0.22],
    [0.46, 0.13],
    [0.98, -0.10],
    [1.72, -0.44],
    [2.38, -0.78]
  ];

  function evalBoughKnots(dx) {
    if (dx <= BOUGH_KNOTS[0][0]) return BOUGH_KNOTS[0][1];
    const last = BOUGH_KNOTS.length - 1;
    if (dx >= BOUGH_KNOTS[last][0]) return BOUGH_KNOTS[last][1];
    let k = 0;
    while (k < last - 1 && dx > BOUGH_KNOTS[k + 1][0]) k++;
    const [x0, y0] = BOUGH_KNOTS[k];
    const [x1, y1] = BOUGH_KNOTS[k + 1];
    const h = x1 - x0;
    const t = (dx - x0) / h;
    const m0 = k === 0 ? (y1 - y0) / h : (y1 - BOUGH_KNOTS[k - 1][1]) / (x1 - BOUGH_KNOTS[k - 1][0]);
    const m1 = k === last - 1 ? (y1 - y0) / h : (BOUGH_KNOTS[k + 2][1] - y0) / (BOUGH_KNOTS[k + 2][0] - x0);
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0
      + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1;
  }

  function cradleY(x, box) {
    const dx = (x - box.cx) / box.R;
    let yNorm = evalBoughKnots(dx) + 0.011 * Math.sin(4.7 * dx + 0.8) + 0.006 * Math.cos(8.3 * dx);

    const rClear = 1 + box.gap / box.R + 0.03;
    if (Math.abs(dx) < rClear * 1.05) {
      const inside = rClear * rClear - dx * dx;
      if (inside > 0) {
        const rimY = -1 + Math.sqrt(inside);
        const diff = rimY - yNorm;
        const k = 12;
        yNorm += diff > 0
          ? diff + Math.log1p(Math.exp(-k * diff)) / k
          : Math.log1p(Math.exp(k * diff)) / k;
      }
    }
    return yNorm * box.R;
  }

  function branchDots(count) {
    const branch = [];
    // Tangential curved forks & offshoots (uStem along 0..1 bough):
    // bare gnarled woody fork & weathered spur at the left trunk elbow,
    // solitary upward inner sprout, off-center lower-right sprig, arching
    // mid-shoot lateral, and skyward Y-fork out past the right perch.
    const twigs = [
      // [uStem, ox, oy, tx, ty, cx, cy, n, baseSize, tone, tipFade]
      [0.12, 0.00, 0.022, -0.26, 0.13, -0.15, 0.09, 12, 1.32, 6.08, 0.55],
      [0.12, -0.15, 0.095, -0.13, -0.03, -0.06, 0.04, 6, 1.02, 6.14, 0.65],
      [0.33, 0.00, -0.008, -0.10, -0.08, -0.05, -0.10, 6, 0.88, 5.95, 1.0],
      [0.61, 0.00, 0.012, 0.19, 0.02, 0.10, 0.12, 8, 0.92, 6.0, 1.0],
      [0.74, 0.00, 0.010, 0.24, -0.03, 0.15, 0.14, 10, 0.90, 5.96, 1.0],
      [0.94, 0.00, -0.006, 0.11, -0.10, 0.02, -0.10, 7, 0.84, 5.92, 1.0]
    ];
    for (const [uStem, ox, oy, tx, ty, cx, cy, n, baseSize, tone, tipFade] of twigs) {
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        branch.push({
          kind: "twig", uStem, ox, oy, tx, ty, cx, cy, u,
          tone, size: baseSize * (1 - 0.30 * u),
          alpha: 0.94 * (1 - (1 - tipFade) * u * u)
        });
      }
    }
    // Asymmetric foliage growing toward the sun-facing right canopy (leaving the old left trunk base bare wood).
    const leaves = [
      // [uStem, ox, oy, dx, dy, sc]
      // Small weathered sprout leaf tucked below the left perch elbow
      [0.21, -0.06, 0.042, -0.16, 0.11, 0.80],
      // Solitary upward inner bud beside portrait's lower-left cheek
      [0.33, -0.15, -0.188, -0.13, -0.11, 0.78],
      // Off-center trailing sprig beneath portrait's lower-right cheek
      [0.61, 0.29, 0.152, 0.19, 0.05, 0.92],
      [0.61, 0.22, 0.105, 0.11, 0.15, 0.78],
      // Arching mid-right lateral cluster (hanging naturally below right perch)
      [0.74, 0.39, 0.120, 0.22, 0.04, 1.05],
      [0.74, 0.39, 0.120, 0.13, 0.16, 0.90],
      [0.74, 0.26, 0.055, 0.16, -0.07, 0.80],
      // Skyward upper-right Y-fork young leaves (anchored at u=1.0 and u=0.72 of the 0.94 twig)
      [0.94, 0.130, -0.206, 0.18, -0.14, 0.92, 1],
      [0.94, 0.090, -0.130, 0.06, -0.18, 0.78, 0.72],
      // Slender terminal shoot tip pair fanning clear past the resting tail
      [1.00, 0.00, 0.00, 0.24, -0.08, 0.98],
      [1.00, 0.00, 0.015, 0.18, 0.16, 0.86]
    ];
    for (const [uStem, ox, oy, dx, dy, sc, attachU = 1] of leaves) {
      for (let i = 0; i < 8; i++) {
        const u = (Math.floor(i / 2) + 0.5) / 4;
        const width = (i % 2 ? 0.19 : -0.08) * sc * Math.sin(Math.PI * u);
        branch.push({
          kind: "leaf", uStem, ox, oy, dx: dx * sc, dy: dy * sc, u, width, attachU,
          size: (0.84 + 0.48 * Math.sin(Math.PI * u)) * (0.85 + 0.15 * sc),
          tone: 1.18 + 0.95 * u + (i % 2) * 0.55,
          alpha: 0.95, leaf: u
        });
      }
    }
    const rem = Math.max(40, count - branch.length);
    const spineCount = Math.round(rem * 0.62);
    const barkCount = rem - spineCount;
    for (let i = 0; i < spineCount; i++) {
      const u = i / (spineCount - 1);
      const baseFade = smoothstep(0, 0.05, u);
      const weight = (0.35 + 0.65 * baseFade) * (1.46 - 0.98 * (u ** 0.74)) * smoothstep(1, 0.95, u);
      const knot = 0.24 * Math.exp(-(((u - 0.12) * 15) ** 2))
        + 0.16 * Math.exp(-(((u - 0.33) * 16) ** 2))
        + 0.14 * Math.exp(-(((u - 0.61) * 16) ** 2));
      branch.push({
        kind: "stem", u,
        layer: 0.005 * Math.sin(59 * u) * (1 - u),
        tone: 5.94 + 0.08 * Math.sin(41 * u),
        alpha: 0.52 + 0.46 * baseFade,
        size: 0.70 + 1.16 * weight + knot + 0.09 * Math.sin(63 * u),
        shine: (0.13 + 0.08 * Math.cos(47 * u)) * (1 - 0.4 * u)
      });
    }
    // Woven lower bark grain packed seamlessly against the upper spine (no parallel gap),
    // giving thick rough-barked trunk depth on the left and merging into 1-dot shoot by u ~ 0.68.
    for (let i = 0; i < barkCount; i++) {
      const tB = (i + 0.5) / Math.max(1, barkCount);
      const u = 0.015 + 0.66 * (tB ** 0.90);
      const baseFade = smoothstep(0.01, 0.07, u);
      const taper = (0.35 + 0.65 * baseFade) * (1 - smoothstep(0.34, 0.68, u));
      const weave = ((i * 0.618034) % 1);
      branch.push({
        kind: "stem", u,
        layer: (0.011 + 0.025 * weave + 0.006 * Math.sin(37 * u)) * (0.55 + 0.65 * (1 - tB)) * taper,
        tone: 6.06 + 0.10 * weave,
        alpha: (0.45 + 0.48 * baseFade) * (0.78 + 0.20 * taper),
        size: 0.74 + 0.92 * taper + 0.10 * Math.cos(53 * u),
        shine: 0.03 * (1 - weave)
      });
    }
    return branch;
  }

  const lip = -0.18;
  const jugHeight = 0.35 - lip;

  function pitcherDots() {
    const ink = [];
    // A low bank extending left to where the 3 movable pebbles sit in a pile.
    stroke(ink, 74, u => [-1.42 + 2.26 * u, 0.353 + 0.013 * Math.sin(9 * u)], 1.2, 1, 0.66);
    ring(ink, 40, 0.28, 0.37, 0.33, 0.038, 1.4, 0.95, 0.47);
    // A flared lip, narrow neck, round belly and loop handle.
    for (const side of [-1, 1]) {
      stroke(ink, 32, u => [0.28 + side * pitcherRadius(u), lip + jugHeight * u], 6, 1.18);
    }
    ring(ink, 34, 0.28, lip, 0.155, 0.036, 6, 1.08, 0.94);
    stroke(ink, 25, u => [0.41 + 0.12 * u + 0.175 * Math.sin(Math.PI * u),
      lip + 0.06 + 0.29 * u], 6, 1.12);
    stroke(ink, 16, u => [0.10 + 0.36 * u, 0.35 + 0.012 * Math.sin(Math.PI * u)], 6);
    return ink;
  }

  function pitcherRadius(u) {
    return 0.155 - 0.048 * Math.sin(2 * Math.PI * u) + 0.083 * Math.sin(Math.PI * u) ** 4 + 0.025 * u;
  }

  function quillDots() {
    const ink = [];
    const tag = (startIdx, extra) => {
      for (let i = startIdx; i < ink.length; i++) Object.assign(ink[i], extra);
    };
    // Elliptical glass rim, sloping shoulders and a dark pool of ink.
    const neck = -0.36;
    ring(ink, 30, neck, 0.08, 0.15, 0.042, 1.6, 1.16);
    ring(ink, 26, neck, 0.14, 0.15, 0.035, 2, 0.96);
    for (const side of [-1, 1]) {
      stroke(ink, 7, u => [neck + side * 0.14, 0.09 + 0.12 * u], 1.2);
      stroke(ink, 9, u => [neck + side * (0.14 + 0.15 * Math.sin(u * Math.PI / 2)),
        0.21 + 0.12 * u], 1.5, 1.18);
      stroke(ink, 9, u => [neck + side * (0.29 - 0.04 * u * u), 0.33 + 0.20 * u], 1.5, 1.18);
    }
    ring(ink, 46, neck, 0.53, 0.25, 0.048, 1, 1.12);
    const surfaceStart = ink.length;
    ring(ink, 38, neck, 0.35, 0.25, 0.038, 7, 1.04);
    tag(surfaceStart, {part: "surface", row: 0, uPool: 0});
    for (let i = surfaceStart; i < ink.length; i++) {
      ink[i].uPool = (ink[i].x - neck) / 0.25;
    }
    for (let row = 0; row < 5; row++) {
      const rowStart = ink.length;
      stroke(ink, 17, u => [neck + (u - 0.5) * (0.49 - 0.012 * row),
        0.37 + 0.029 * row + 0.035 * Math.sin(Math.PI * u)], 0.36, 1.22, 0.88);
      for (let i = rowStart; i < ink.length; i++) {
        ink[i].part = "pool";
        ink[i].row = row + 1;
        ink[i].uPool = (ink[i].x - neck) / 0.245;
      }
    }

    // Sweep the barbs along a curved shaft. Shorter ones leave a few
    // natural splits in the two unequal vanes of the feather.
    const featherStart = ink.length;
    const shaft = u => [neck + 0.61 * u + 0.50 * u * u, 0.08 - 1.04 * u + 0.38 * u * u];
    stroke(ink, 54, shaft, 2.7, 1.15);
    tag(featherStart, {part: "feather"});
    for (let i = featherStart; i < ink.length; i++) {
      ink[i].featherU = (i - featherStart) / 53;
    }
    const barbs = [];
    let total = 0;
    for (let j = 0; j < 34; j++) {
      const u = (j + 0.5) / 34;
      for (const side of [-1, 1]) {
        const split = side < 0 ? j === 8 || j === 22 : j === 13 || j === 26;
        const length = Math.sin(Math.PI * u) ** 0.72 * (split ? 0.38 : 1);
        total += length * (side < 0 ? 0.82 : 1);
        barbs.push({u, side, length, total});
      }
    }
    const start = ink.length;
    for (const barb of barbs) {
      const {u, side, length} = barb;
      const count = start + Math.round((TOTAL - start) * barb.total / total) - ink.length;
      for (let i = 0; i < count; i++) {
        const v = (i + 1) / count;
        const t = 0.19 + 0.80 * u + length * v * 0.115;
        const [x, y] = shaft(t);
        const w = (side < 0 ? -0.15 : 0.205) * length * v;
        ink.push({x: x + w * (0.79 - 0.63 * t), y: y + w * (0.60 + 0.39 * t),
          z: side * w * 0.5, size: 0.94 + 0.24 * (1 - v),
          tone: (side < 0 ? 1.3 : 0.28) + 0.84 * u + 0.41 * (1 - v),
          part: "feather", featherU: t});
      }
    }
    return ink;
  }

  const TAP_X = -0.10;
  const PROMPT_AT = 0.74;
  const GRAPH_AT = 1.26;
  const MERGE_AT = GRAPH_AT + 1.55;

  function terminalDots(count) {
    const ink = [];
    // Window, title bar, and a shell prompt large enough for the margin.
    for (const y of [-0.21, 0.55]) {
      stroke(ink, 55, u => [-0.73 + 1.46 * u, y], 1.25);
    }
    const sides = ink.length;
    for (const x of [-0.79, 0.79]) {
      stroke(ink, 25, u => [x, -0.15 + 0.64 * u], 1.25);
      for (const y of [-0.15, 0.49]) {
        stroke(ink, 3, u => {
          const angle = (1 + 2 * u) * Math.PI / 8;
          return [x - Math.sign(x) * 0.06 * (1 - Math.cos(angle)),
            y + Math.sign(y) * 0.06 * Math.sin(angle)];
        }, 1.25);
      }
    }
    const divider = ink.length;
    stroke(ink, 55, u => [-0.76 + 1.52 * u, -0.03], 1.55, 0.86, 0.7);
    [5, 6, 2].forEach((tone, i) => ring(ink, 7, -0.67 + i * 0.106, -0.12, 0.028, 0.028, tone));
    const prompt = ink.length;
    for (const side of [-1, 1]) {
      stroke(ink, 11, u => [-0.62 + 0.14 * u, 0.25 + side * 0.13 * (1 - u)], 1.5, 1.44);
    }
    const cursor = ink.length;
    stroke(ink, 11, u => [-0.44 + u * 0.16, 0.38], 2, 1.35);
    // A change branches off and merges back into the main line.
    const trackStart = ink.length;
    const commits = [[-0.095, 0.33], [0.266, 0.33], [0.626, 0.33], [0.266, 0.11]];
    for (const [x, y] of commits) {
      ring(ink, 14, x, y, 0.055, 0.055, y < 0.2 ? 5 : 2.1, 1.14, 1);
    }
    const available = count - ink.length;
    for (const upper of [true, false]) {
      const n = upper ? Math.ceil(available / 2) : Math.floor(available / 2);
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const x = -0.095 + u * 0.721;
        const split = smoothstep(0.04, 0.42, u) * (1 - smoothstep(0.58, 0.96, u));
        const y = 0.33 - (upper ? 0.22 * split : 0);
        const gap = commits.some(([cx, cy]) => Math.hypot(cx - x, cy - y) < 0.055);
        ink.push({x, y, tone: upper ? 5 : 2, size: 0.93, alpha: gap ? 0.10 : 0.76});
      }
    }
    // Assign a pulse arrival time along the rim, down the left edge and
    // through the prompt. Both Git paths meet at the same instant.
    ink.forEach((cell, k) => {
      if (k >= trackStart) {
        cell.arrival = GRAPH_AT + (MERGE_AT - GRAPH_AT) * (cell.x + 0.095) / 0.721;
      } else if (k >= cursor) {
        cell.arrival = PROMPT_AT + 0.27 + 0.16 * (cell.x + 0.44) / 0.16;
      } else if (k >= prompt) {
        cell.arrival = PROMPT_AT + 0.23 * (cell.x + 0.62) / 0.14;
      } else if (k >= sides && k < divider && cell.x < 0 && cell.y < 0.28) {
        cell.arrival = 0.39 + 0.30 * (cell.y + 0.21) / 0.49;
      } else if (k < sides && cell.y < 0 && cell.x <= TAP_X + 0.025) {
        cell.arrival = Math.max(0, TAP_X - cell.x) * 0.39 / (TAP_X + 0.79);
      }
    });
    return {ink, prompt, cursor, trackStart};
  }

  function createSceneEvaluator(perchModel, miniModel) {
    const pLen = perchModel.length;
    const mLen = miniModel.length;
    const branch = branchDots(TOTAL - pLen);
    // The outer fork starts the wave, followed by the beak, tail and trunk.
    const stemPosition = twig => twig.uStem ?? twig.u;
    branch.sort((a, b) => stemPosition(b) - stemPosition(a));
    const tipCount = branch.filter(twig => stemPosition(twig) >= 0.94).length;
    branch.forEach((twig, index) => {
      const dot = dots[pLen + index];
      dot.rippleLag = 0.42 * (1 - stemPosition(twig)) + 0.05 * dot.curve;
      dot.tipLag = stemPosition(twig) >= 0.94 ? (pLen + tipCount) / TOTAL : 0;
    });
    // Assign the outer fork, beak, tail and bough in order along the filament.
    dots.forEach((dot, i) => {
      const k = i < pLen ? i + tipCount : i < pLen + tipCount ? i - pLen : i;
      dot.strand = k % STRANDS;
      dot.column = COLUMNS - 1 - Math.floor(k / STRANDS);
    });
    const tailDots = perchModel.flatMap((d, i) => d.nx < -0.60 ? [dots[i]] : []);
    const pitcher = pitcherDots();
    const quill = quillDots();
    const terminal = terminalDots(TOTAL - mLen);

    // Articulate the head at the neck and leave the feet on the perch.
    function bird(d, scale, x, y, facing, time, tilt, out) {
      const turn = tilt * d.head;
      const neckX = d.nx - 0.44;
      const neckY = d.ny + 0.28;
      const breath = 0.011 * Math.sin(1.15 * time) * (1 - smoothstep(0, 0.40, d.ny));
      const tail = smoothstep(0.25, 0.94, -d.nx);
      const sway = 0.032 * tail * Math.sin(0.82 * time - 1.8 * tail);
      const shine = Math.exp(-(((d.along - 1.6 * fract(time / 13) + 0.25) * 7) ** 2));
      out.x = x + facing * scale * (0.44 + neckX * Math.cos(turn) - neckY * Math.sin(turn) + breath * d.nx);
      out.y = y + scale * (-0.28 + neckX * Math.sin(turn) + neckY * Math.cos(turn) - breath + sway);
      out.z = (d.depth * 0.16 + sway) * scale;
      out.size = 1 + 0.06 * d.depth + 0.10 * shine;
      out.tone = d.baseTone;
      out.shine = 0.44 * shine;
    }

    function evaluateBranch(i, t, out, box) {
      // Perch left, turn and hop, then cross under the portrait at 21.5s.
      // The final tug on the right shoot launches the wave.
      const turnOutL = smoothstep(9.00, 9.48, t) * (1 - smoothstep(15.60, 16.08, t));
      const hopTurnL1 = Math.sin(Math.PI * smoothstep(9.00, 9.48, t));
      const hopTurnL2 = Math.sin(Math.PI * smoothstep(15.60, 16.08, t));
      const stepInL = smoothstep(19.60, 20.65, t);
      const hopStepL = Math.sin(Math.PI * stepInL);
      const xL = box.cx - box.R - 0.74 - 0.24 * turnOutL + 0.08 * stepInL;

      const turnOutR = smoothstep(31.20, 31.68, t);
      const hopTurnR1 = Math.sin(Math.PI * smoothstep(31.20, 31.68, t));
      const reach = smoothstep(RELEASE - 1.65, RELEASE - 0.76, t);
      const pull = smoothstep(RELEASE - 0.50, RELEASE, t);
      const relax = smoothstep(RELEASE, RELEASE + 0.50, t);
      const lean = reach - 0.32 * pull - 0.55 * relax;
      const tension = pull * (1 - smoothstep(RELEASE, RELEASE + 0.18, t));
      const xRBase = box.cx + box.R + 0.68 + 0.34 * turnOutR;

      // Weight & damped elastic bounce: stiff, subtle woody settle on the thick left limb
      // vs. pronounced cantilever sag + spring oscillations on the whippy right shoot.
      const springBounce = (dtB, freq, decay) =>
        dtB > 0 ? smoothstep(0, 0.14, dtB) * Math.exp(-decay * dtB) * Math.sin(freq * dtB) : 0;
      const onLeft = 1 - smoothstep(21.10, 21.85, t);
      const leftBounce = 0.022 * springBounce(t - 0.85, 9.2, 3.0)
        + 0.018 * springBounce(t - 9.40, 9.6, 3.4)
        + 0.018 * springBounce(t - 16.00, 9.6, 3.4)
        + 0.016 * springBounce(t - 20.45, 9.6, 3.4);
      const leftFlex = 0.014 * onLeft - 0.008 * (hopTurnL1 + hopTurnL2 + hopStepL) + leftBounce;
      const yL = cradleY(xL, box) + leftFlex;

      const onRight = smoothstep(24.42, 25.12, t);
      const landing = t - 24.60;
      const landingBounce = springBounce(landing, 4.5, 1.35);
      const rightBounce = 0.135 * landingBounce
        + 0.062 * springBounce(t - 31.60, 5.6, 1.9)
        + 0.10 * springBounce(t - RELEASE, 10, 3);
      const rightFlex = (0.076 + 0.035 * lean) * onRight - 0.030 * hopTurnR1 + rightBounce;
      const xR = xRBase + 0.28 * rightFlex;
      const yR = cradleY(xRBase, box) + rightFlex;

      const fluffL = smoothstep(13.60, 13.90, t) * (1 - smoothstep(14.35, 14.70, t));

      if (i < pLen) {
        const d = perchModel[i];
        const stagger = 0.62 * d.along + 0.22 * d.seed;
        const u = smoothstep(0, 1, (t - 21.50 - stagger) / 2.50);
        const lookBase = 0.06 * Math.sin(t * 0.95) * Math.max(0, Math.sin(t * 0.44)) ** 6 + (box.linkLook || 0);
        const scale = 0.82;

        const placeOnPerch = (target, perchX, perchY, yaw, bow, hopY, tilt, puff, slope) => {
          bird(d, scale, 0, 0, 1, t, tilt, target);
          // Keep the torso and thighs rigid during bounce/lean/slope seating:
          // only ankles resist bow rotation, and only the toes conform to the branch slope.
          const legBow = smoothstep(0.28, 0.46, d.ny) * smoothstep(-0.04, 0.08, d.nx);
          const seatMask = smoothstep(0.42, 0.56, d.ny) * smoothstep(-0.04, 0.08, d.nx);
          const footBow = bow * (1 - legBow);
          const fx = (target.x / scale - 0.26) * (1 + puff);
          const fy = (target.y / scale - 0.575) * (1 + puff * 0.65);
          const rx = fx * Math.cos(footBow) - fy * Math.sin(footBow);
          const ry = fx * Math.sin(footBow) + fy * Math.cos(footBow);
          // The head leads slightly. Rotate the same dots through a rounded
          // front view, returning to the exact grid at either profile.
          const angle = yaw + 0.20 * Math.sin(yaw) * d.head;
          const face = Math.cos(angle), side = Math.sin(angle);
          target.x = perchX + scale * (face * rx + side * d.lateral);
          const seat = clamp((target.x - perchX) * slope, -0.15, 0.15) * seatMask;
          target.y = perchY + hopY + scale * ry + seat;
          target.z = Math.abs(face) * target.z + side * scale * 0.10 * (0.35 + rx);
          target.fade = 1 - 0.24 * side * side;
        };

        const slopeL = (cradleY(xL + 0.08, box) - cradleY(xL - 0.08, box)) / 0.16;
        const slopeR = (cradleY(xRBase + 0.08, box) - cradleY(xRBase - 0.08, box)) / 0.16;

        const evalLeftPose = target => {
          // Upright, poised head glances (upward toward portrait & open horizon, never pecking down).
          const gazePortrait = -0.15 * smoothstep(5.30, 5.95, t) * (1 - smoothstep(7.10, 7.75, t));
          const gazeHorizon = -0.13 * smoothstep(10.90, 11.55, t) * (1 - smoothstep(12.80, 13.45, t));
          const liftLaunch = smoothstep(20.90, 21.50, t) * (1 - smoothstep(22.20, 22.90, t));
          const yaw = Math.PI * turnOutL;
          const bow = 0.05 * (hopTurnL1 + hopTurnL2 + hopStepL) - 0.05 * liftLaunch;
          const hopY = -0.038 * (hopTurnL1 + hopTurnL2) - 0.044 * hopStepL - 0.018 * liftLaunch;
          const tilt = lookBase + gazePortrait + gazeHorizon - 0.11 * liftLaunch;
          const puff = fluffL > 0.001 ? 0.048 * fluffL * (0.5 + 0.5 * Math.sin(t * 20 + d.seed * 6)) : 0;
          placeOnPerch(target, xL, yL, yaw, bow, hopY, tilt, puff, slopeL);
        };

        const evalRightPose = target => {
          const gazeIn = -0.12 * smoothstep(27.40, 28.05, t) * (1 - smoothstep(29.25, 29.90, t));
          const gazeOut = -0.12 * smoothstep(33.10, 33.75, t) * (1 - smoothstep(35.00, 35.65, t));
          const yaw = Math.PI * (1 - turnOutR);
          const bow = 0.05 * hopTurnR1 + 0.36 * rightBounce + 0.28 * lean;
          const tilt = lookBase + gazeIn + gazeOut - 0.16 * rightBounce
            + 0.44 * smoothstep(RELEASE - 1.35, RELEASE - 0.72, t) - 0.18 * pull - 0.27 * relax;
          placeOnPerch(target, xR, yR, yaw, bow, -0.038 * hopTurnR1, tilt, 0, slopeR);
        };

        if (u <= 0) {
          evalLeftPose(out);
          out.turning = (t >= 9 && t < 10.48) || (t >= 15.60 && t < 17.08);
          if ((t >= 8.90 && t <= 17.20) || (t >= 19.50 && t <= 21.55)) out.wink = 3;
        } else if (u >= 1) {
          evalRightPose(out);
          out.turning = t >= 31.20 && t < 32.68;
          if ((t >= 24.45 && t <= 28.30) || (t >= 31.10 && t <= 35.90) || t >= RELEASE - 1.9) out.wink = 2;
        } else {
          const leftP = {x: 0, y: 0, z: 0, size: 1, tone: 1, shine: 0};
          const rightP = {x: 0, y: 0, z: 0, size: 1, tone: 1, shine: 0};
          evalLeftPose(leftP);
          evalRightPose(rightP);
          // Slow polar ribbon glide around portrait center (box.cx, -box.R).
          const phi0 = Math.atan2(leftP.x - box.cx, leftP.y + box.R);
          const r0 = Math.hypot(leftP.x - box.cx, leftP.y + box.R);
          const phi1 = Math.atan2(rightP.x - box.cx, rightP.y + box.R);
          const r1 = Math.hypot(rightP.x - box.cx, rightP.y + box.R);
          const mid = Math.sin(Math.PI * u);
          const phi = phi0 + (phi1 - phi0) * u;
          const braid = u * Math.PI * 3.0 + d.seed * Math.PI * 2 - t * 1.45;
          const cosB = Math.cos(braid);
          const ribbonR = box.R + box.gap + 0.15 + (d.seed - 0.5) * 0.13 + 0.046 * Math.sin(braid);
          const rEnd = r0 + (r1 - r0) * u;
          const r = rEnd + (ribbonR - rEnd) * (mid ** 0.60);
          const streamTone = cosB >= 0 ? 4 : (d.seed > 0.55 ? 7 : 2.5);
          out.x = box.cx + r * Math.sin(phi);
          out.y = -box.R + r * Math.cos(phi);
          out.z = leftP.z + (rightP.z - leftP.z) * u + 0.24 * mid * cosB;
          out.tone = leftP.tone + (streamTone - leftP.tone) * (mid ** 0.65);
          out.shine = leftP.shine * (1 - mid) + (0.20 + 0.48 * Math.max(0, cosB)) * mid;
          out.size = leftP.size * (1 - 0.10 * mid) + 0.20 * mid * Math.max(0, cosB);
          out.wink = 3;
        }
        return;
      }
      const twig = branch[i - pLen];
      const leftEnd = box.cx - box.R - 1.66;
      const rightEnd = box.cx + box.R + 1.80;
      const span = rightEnd - leftEnd;
      let bx, by;
      let flutter = 0;
      if (twig.kind === "stem") {
        bx = leftEnd + span * twig.u;
        by = cradleY(bx, box) + (twig.layer || 0);
      } else if (twig.kind === "twig") {
        const ax = leftEnd + span * twig.uStem + twig.ox;
        const ay = cradleY(leftEnd + span * twig.uStem, box) + twig.oy;
        const u = twig.u;
        bx = ax + twig.tx * u + twig.cx * u * u;
        by = ay + twig.ty * u + twig.cy * u * u;
      } else {
        const ax = leftEnd + span * twig.uStem + twig.ox;
        const ay = cradleY(leftEnd + span * twig.uStem, box) + twig.oy;
        // Rotate the blade about its stem as the shoot dips. The tips
        // travel furthest and flutter briefly on the rebound.
        if (twig.uStem >= 0.74 && landing > 0 && landing < 3.5) {
          flutter = 0.38 * landingBounce + 0.72 * springBounce(landing - 0.06, 13 + 4 * twig.dy, 2.7);
        }
        const dx = twig.dx * Math.cos(flutter) - twig.dy * Math.sin(flutter);
        const dy = twig.dx * Math.sin(flutter) + twig.dy * Math.cos(flutter);
        bx = ax + dx * twig.u - dy * twig.width;
        by = ay + dy * twig.u + dx * twig.width;
      }
      // Euler-Bernoulli cantilever beam bend on the slender right shoot (hinged past
      // the portrait at xRoot, normalized to 1.0 at xRBase and whipping wider out to the tip),
      // contrasted with a stiff, localized woody settle on the thick left limb.
      const xRoot = box.cx + 0.24 * box.R;
      let shootGain = 0;
      if (bx > xRoot) {
        const s = (bx - xRoot) / Math.max(0.25, xRBase - xRoot);
        shootGain = s <= 1 ? 0.5 * s * s * (3 - s) : 1 + 1.5 * (s - 1);
      }
      const leafWhip = 1 + 0.14 * (twig.leaf || 0);
      const rightDy = rightFlex * shootGain * (bx > xRBase ? leafWhip : 1);
      const leftDy = leftFlex * Math.exp(-(((bx - xL) * 1.45) ** 2));
      const breeze = Math.sin(0.84 * t - bx * 1.4);
      out.x = bx + 0.28 * rightDy;
      out.y = by + leftDy + rightDy + (0.003 + 0.022 * (twig.leaf || 0)) * breeze;
      // Seat foliage and wood just behind the perched raven so depth sort never slices the tail.
      out.z = twig.kind === "leaf" ? -0.06 : -0.03;
      out.tone = twig.tone;
      out.alpha = twig.alpha;
      out.size = twig.size;
      out.shine = twig.shine || 0;
      if (flutter) out.shine += 0.45 * twig.u * Math.abs(flutter);
      // The upper fork bends with the beak and flicks back on release.
      if (twig.uStem === 0.94) {
        // The portrait takes up more branch units on narrow screens.
        const extension = 0.03 * smoothstep(1, 1.5, box.R);
        const weight = twig.kind === "twig" ? twig.u : (twig.attachU ?? 1);
        const bend = weight * (tension - 0.75 * springBounce(t - RELEASE, 14, 4));
        out.x += extension * weight - 0.11 * bend;
        out.y -= 0.15 * bend;
        out.shine += 0.6 * tension * twig.u;
      }
      // Feathers brush the right leaves on landing and turning.
      // Compare against the undeflected leaf target so radial parting stays smooth.
      if (twig.leaf && twig.uStem >= 0.74 && t >= 24) {
        out.leaf = true;
        const lx = box.x + out.x * box.half;
        const ly = box.y + out.y * box.lift;
        const reach = 0.18 * box.half;
        let nearest = reach * reach;
        let feather;
        for (const tip of tailDots) {
          if (tip.form !== "branch") continue;
          const distance = (tip.x - lx) ** 2 + (tip.y - ly) ** 2;
          if (distance < nearest) {
            nearest = distance;
            feather = tip;
          }
        }
        if (feather) {
          const dist = Math.sqrt(nearest);
          const brush = (1 - dist / reach) * twig.u;
          const inv = dist > 1e-3 ? 1 / dist : 0;
          const nx = inv ? (lx - feather.x) * inv : 0;
          const ny = inv ? (ly - feather.y) * inv : 1;
          out.x += brush * (nx * 0.08 + clamp(feather.vx / box.half, -1, 1) * 0.08);
          out.y += brush * (ny * 0.08 + clamp(feather.vy / box.half, -1, 1) * 0.12);
          out.shine += 0.5 * brush;
          out.wink = 2;
        }
      }
      if (shootGain > 0.04 && ((t >= 24.35 && t <= 28.30) || (t >= 31.10 && t <= 35.90) || t >= RELEASE - 1.9)) {
        out.wink = 2;
      }
    }

    function evaluateWave(i, out, box) {
      const dot = dots[i];
      const u = dot.nodeU;
      thread.sample?.(u, stringSample);
      out.x = 2 * u - 1;
      out.y = stringSample.dy / box.lift;
      out.z = stringSample.dz / box.half;
      out.tone = 3.6 - 0.8 * dot.strand;
      out.alpha = 0.8;
    }

    function evaluateQuill(i, t, out, box) {
      const cell = quill[i];
      Object.assign(out, cell);
      // Rest calmly until clicked; each click triggers one dip that loads
      // violet ink onto the nib for a single fading dot-trail stroke.
      const age = box.quillDipAge;
      const dipping = age >= 0 && age < 3.0;
      const dip = dipping ? smoothstep(0.05, 0.42, age) * (1 - smoothstep(0.62, 1.32, age)) : 0;
      const impact = dipping ? (age - 0.40) / 2.2 - 0.055 * Math.abs(cell.uPool || 0) : 9;
      const ripple = Math.exp(-((impact * 10) ** 2)) * Math.sin(impact * 40);
      if (cell.part === "feather") {
        const uF = cell.featherU || 0;
        const plunge = dip * (1 - 0.42 * smoothstep(0.25, 1, uF));
        out.x -= 0.082 * plunge;
        out.y += 0.24 * plunge;
        // Flex only above the inkwell rim. Light runs along the feather in waves.
        const reach = Math.max(0, 0.08 - out.y);
        const lean = 0.048 * reach * Math.sin(1.3 * t - 1.5 * reach);
        out.x += lean * reach;
        out.y += lean * (out.x + 0.36);
        const glint = 0.5 + 0.5 * Math.cos(5 * (out.x - out.y) - 1.8 * t);
        const dipWet = dipping ? smoothstep(0.36, 0.58, age) * (1 - smoothstep(1.8, 2.9, age)) : 0;
        const wet = Math.max(box.quillInk * 0.92, dipWet) * (1 - smoothstep(0.04, 0.34, uF));
        if (wet > 0.02) {
          out.tone = out.tone + (7 - out.tone) * wet * 0.90;
          out.size *= 1 + 0.14 * wet;
        }
        out.shine = 0.44 * glint ** 6 * reach + 0.38 * wet;
        // Softly tuck the submerged nib tip inside the bottle meniscus.
        if (out.y > 0.335) out.alpha *= Math.max(0.25, 1 - (out.y - 0.335) * 10);
      } else if (cell.part === "surface" || cell.part === "pool") {
        const depthScale = 1 / ((cell.row || 0) + 1);
        const slosh = 0.008 * Math.sin(t * 2.1 - (cell.uPool || 0) * 3.8);
        const rise = dipping ? -0.022 * smoothstep(0.34, 0.62, age) * (1 - smoothstep(1.0, 1.8, age)) : 0;
        out.y += (slosh + 0.038 * ripple + rise) * depthScale;
        out.shine = (0.12 + 0.58 * Math.abs(ripple)) * depthScale;
        if (cell.part === "surface") {
          out.size *= 1 + 0.20 * Math.abs(ripple);
        }
      }
    }

    function evaluatePitcher(i, t, out) {
      // Full Aesop's fable: 3 real pebbles move from the pile into the jug,
      // raising the water to the rim so the raven can take two sips.
      const cycle = 24.6;
      const tripDur = 5.4;
      const tC = fract(t / cycle) * cycle;
      const scale = 0.59;
      const baseBx = -0.39;
      const baseBy = -0.033;
      // Three stacked pebbles: top (picked 1st), right base (2nd), left base (3rd).
      const pileSpecs = [
        {bx: -0.39, bowMax: 0.88, headMax: 0.26, floorX: 0.22, floorY: 0.322},
        {bx: -0.33, bowMax: 0.96, headMax: 0.28, floorX: 0.34, floorY: 0.322},
        {bx: -0.45, bowMax: 0.96, headMax: 0.28, floorX: 0.28, floorY: 0.286}
      ];
      const poseBeak = (bx, tn, bt, ht) => {
        const nx = 0.917 - 0.44;
        const ny = -0.556 + 0.28;
        const lx = 0.44 + nx * Math.cos(ht) - ny * Math.sin(ht);
        const ly = -0.28 + nx * Math.sin(ht) + ny * Math.cos(ht);
        const fx = lx - 0.305;
        const fy = ly - 0.611;
        const rx = 0.305 + fx * Math.cos(bt) - fy * Math.sin(bt);
        const ry = 0.611 + fx * Math.sin(bt) + fy * Math.cos(bt);
        const ang = bt + ht - 0.18;
        const tipX = rx + (0.036 / scale) * Math.cos(ang);
        const tipY = ry + (0.036 / scale) * Math.sin(ang) + (0.006 / scale);
        const yw = Math.PI * tn;
        return [bx + Math.cos(yw) * scale * tipX, baseBy + scale * tipY, scale * tipX * 0.28 * Math.sin(yw)];
      };
      // Cumulative water level driven by the 3 drops, two sips, and calm reset.
      const level = clamp(
        0.33 * smoothstep(4.45, 5.10, tC)
        + 0.34 * smoothstep(9.85, 10.50, tC)
        + 0.33 * smoothstep(15.25, 15.90, tC)
        - 0.14 * smoothstep(17.10, 17.75, tC)
        - 0.14 * smoothstep(18.90, 19.55, tC),
        0, 1
      ) * (1 - smoothstep(21.6, 23.4, tC));
      const yTop = 0.056 - 0.216 * level;
      const yBot = 0.326;
      // Active bird pose: pick/carry trip (0..16.2 s) or drink payoff (16.5..21.2 s).
      let bx = baseBx;
      let hopY = 0;
      let turn = 0;
      let bow = 0;
      let headTilt = -0.10;
      let activeIdx = -1;
      let tp = 0;
      if (tC < 3 * tripDur) {
        activeIdx = Math.floor(tC / tripDur);
        tp = (tC - activeIdx * tripDur) / tripDur;
        const spec = pileSpecs[activeIdx];
        turn = smoothstep(0.06, 0.17, tp) * (1 - smoothstep(0.47, 0.61, tp));
        const peck = smoothstep(0.19, 0.30, tp) * (1 - smoothstep(0.37, 0.47, tp));
        const hopOut = Math.sin(Math.PI * smoothstep(0.06, 0.17, tp));
        const hopBack = Math.sin(Math.PI * smoothstep(0.47, 0.61, tp));
        hopY = -0.040 * (hopOut + hopBack);
        const dip = smoothstep(0.64, 0.72, tp) * (1 - smoothstep(0.76, 0.90, tp));
        bx = baseBx + (spec.bx - baseBx) * turn;
        bow = 0.38 * turn + (spec.bowMax - 0.38) * peck;
        headTilt = -0.10 + (spec.headMax + 0.10) * peck + 0.13 * dip;
      } else {
        const sip1 = smoothstep(16.5, 17.1, tC) * (1 - smoothstep(17.5, 18.0, tC));
        const sw1 = smoothstep(17.7, 18.1, tC) * (1 - smoothstep(18.3, 18.6, tC));
        const sip2 = smoothstep(18.4, 18.9, tC) * (1 - smoothstep(19.3, 19.8, tC));
        const sw2 = smoothstep(19.5, 20.0, tC) * (1 - smoothstep(20.6, 21.2, tC));
        const sip = sip1 + sip2;
        const swallow = sw1 + sw2;
        bow = 0.19 * sip;
        headTilt = -0.10 + 0.44 * sip - 0.24 * swallow;
      }
      if (i < mLen) {
        const yaw = Math.PI * turn;
        const face = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        bird(miniModel[i], scale, 0, 0, 1, t, headTilt, out);
        const fx = out.x / scale - 0.305;
        const fy = out.y / scale - 0.611;
        const rx = 0.305 + fx * Math.cos(bow) - fy * Math.sin(bow);
        const ry = 0.611 + fx * Math.sin(bow) + fy * Math.cos(bow);
        const dZ = out.z;
        out.x = bx + face * scale * rx + sinY * dZ * 0.4;
        out.y = baseBy + hopY + scale * ry;
        out.z = scale * rx * 0.28 * sinY + face * dZ;
        out.wink = 2;
        return;
      }
      const k = i - mLen;
      if (k < pitcher.length) {
        Object.assign(out, pitcher[k]);
        return;
      }
      const stoneDot = k - pitcher.length;
      if (stoneDot < 21) {
        const pIdx = Math.floor(stoneDot / 7);
        const sub = stoneDot % 7;
        const spec = pileSpecs[pIdx];
        const angle = sub * Math.PI / 3;
        const radius = sub === 6 ? 0 : 0.025;
        const [pileX, pileY] = poseBeak(spec.bx, 1, spec.bowMax, spec.headMax);
        const tripStart = pIdx * tripDur;
        const grabT = tripStart + 0.31 * tripDur;
        const dropT = tripStart + 0.72 * tripDur;
        const landT = tripStart + 0.87 * tripDur;
        let cx, cy, cz = 0;
        let alpha = 0.95;
        if (tC >= 21.4 && tC < 22.6) {
          // Fade out gently underwater at end of cycle, staying there until invisible.
          cx = spec.floorX;
          cy = spec.floorY;
          alpha = 0.58 * (1 - smoothstep(21.4, 21.9, tC));
        } else if (tC >= 22.6) {
          // Return to the pile invisibly so the spring settles before reappearing.
          cx = pileX;
          cy = pileY;
          alpha = 0.95 * smoothstep(23.7, 24.4, tC);
        } else if (tC < grabT) {
          cx = pileX;
          cy = pileY;
        } else if (tC < dropT) {
          [cx, cy, cz] = poseBeak(bx, turn, bow, headTilt);
          cy += hopY;
        } else {
          const fall = clamp((tC - dropT) / (landT - dropT), 0, 1);
          const [rx, ry] = poseBeak(baseBx, 0, 0, 0.03);
          cx = rx + (spec.floorX - rx) * Math.min(1, fall * 1.9);
          cy = ry + (spec.floorY - ry) * fall * fall;
          alpha = 0.95 - 0.37 * smoothstep(dropT + 0.45, landT, tC);
        }
        out.x = cx + radius * Math.cos(angle);
        out.y = cy + radius * Math.sin(angle);
        out.z = cz;
        out.tone = 6;
        out.size = 1.48;
        out.alpha = alpha;
        out.wink = tC < 22.6 ? 2 : 0;
        return;
      }
      const water = stoneDot - 21;
      const count = TOTAL - mLen - pitcher.length - 21;
      const rows = 13;
      const row = Math.floor(water * rows / count);
      const start = Math.ceil(row * count / rows);
      const end = Math.ceil((row + 1) * count / rows);
      const u = 2 * (water - start) / (end - start - 1) - 1;
      let ripple = 0;
      for (const st of [4.45, 9.85, 15.25, 17.15, 18.95]) {
        const dtR = (tC - st) / 5.0 - 0.016 * Math.abs(u);
        ripple += Math.exp(-((dtR * 16) ** 2)) * Math.sin(dtR * 58);
      }
      const f = row / (rows - 1);
      const y = yTop + (yBot - yTop) * (f ** 1.18);
      out.x = 0.28 + (pitcherRadius((y - lip) / jugHeight) - 0.028) * u;
      out.y = y + (0.008 * Math.sin(t * 2 - u * 4) + 0.032 * ripple) / (row + 1);
      out.tone = 4;
      out.size = 1.06 + 0.12 * level - 0.02 * row;
      out.alpha = 0.95 - 0.055 * row;
      out.shine = (0.24 + 0.45 * Math.abs(ripple)) / (row + 1);
    }

    function evaluateCraft(i, t, out) {
      // Give the window time to assemble before the first tap.
      const beat = t % 7.2 - 4.2;
      if (i < mLen) {
        // Lead the light slightly to allow the pose spring to settle at contact.
        const pose = beat + 0.08;
        const lean = smoothstep(-0.92, -0.16, pose) - smoothstep(0.02, 0.73, pose);
        const tap = smoothstep(-0.42, -0.08, pose) - smoothstep(0, 0.32, pose);
        const follow = smoothstep(GRAPH_AT, MERGE_AT, pose);
        const watch = smoothstep(0, PROMPT_AT, pose) - smoothstep(MERGE_AT, MERGE_AT + 0.68, pose);
        const tilt = 0.11 + 0.66 * tap + (0.27 + 0.67 * follow) * watch;
        bird(miniModel[i], 0.405, 0, 0, -1, t, tilt, out);
        // Pivot around the planted toes as she reaches for the rim.
        const angle = 0.54 * lean + 0.18 * tap + (0.04 + 0.16 * follow) * watch;
        const dx = out.x + 0.405 * 0.33;
        const dy = out.y - 0.405 * 0.535;
        out.x = 0.42 - 0.405 * 0.33 + dx * Math.cos(angle) + dy * Math.sin(angle);
        out.y = -0.46 + 0.405 * 0.535 - dx * Math.sin(angle) + dy * Math.cos(angle);
        const crouch = 1 - smoothstep(0.15, 0.54, miniModel[i].ny);
        out.y += 0.095 * tap * crouch;
        out.wink = 1;
        return;
      }
      const k = i - mLen;
      const cell = terminal.ink[k];
      Object.assign(out, cell);
      if (k >= terminal.cursor && k < terminal.trackStart) {
        out.alpha = 0.58 + 0.42 * Math.cos(3.1 * t);
      }
      if (cell.arrival !== undefined) {
        const age = beat - cell.arrival;
        const pulse = Math.exp(-((age / 0.10) ** 2));
        out.tone += (4 - out.tone) * pulse;
        out.pulse = pulse;
        out.shine = 0.40 * pulse;
        out.size *= 1 + 1.28 * pulse;
        out.alpha += (1 - out.alpha) * pulse;
      }
      if (k >= terminal.prompt && k < terminal.cursor) {
        // Lead the spring so the prompt reopens as the first commit lights up.
        // Both arms overlap and carry the pulse while closed, so keep the dash slim.
        const age = beat - PROMPT_AT;
        const wink = smoothstep(-0.16, 0.02, age) - smoothstep(0.22, 0.44, age);
        out.y += (0.25 - cell.y) * wink;
        out.x += (cell.x + 0.55) * 0.16 * wink;
        out.size = cell.size * (1 - 0.34 * wink) * (1 + 0.34 * out.pulse);
        out.wink = 1;
      }
    }

    return function evalScene(form, i, t, out, box) {
      out.z = 0;
      out.shine = 0;
      out.caustic = 0;
      out.size = 1;
      out.alpha = 0.95;
      out.fade = 1;
      out.wink = 0;
      out.turning = false;
      out.leaf = false;
      out.pulse = 0;
      switch (form) {
        case "branch": return evaluateBranch(i, t, out, box);
        case "wave": return evaluateWave(i, out, box);
        case "quill": return evaluateQuill(i, t, out, box);
        case "pitcher": return evaluatePitcher(i, t, out);
        case "craft": return evaluateCraft(i, t, out);
      }
    };
  }

  const canvas = document.querySelector("canvas.living-raven");
  const ctx = canvas?.getContext("2d");
  if (!ctx) return;

  const content = document.getElementById("content");
  const intro = document.querySelector(".home-intro");
  const portrait = document.querySelector(".hero-portrait");
  const threadBand = document.querySelector(".home-thread");
  const heading = document.createRange();
  heading.selectNodeContents(document.getElementById("about-heading"));
  const button = document.querySelector(".raven-motion");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const theme = matchMedia("(prefers-color-scheme: dark)");
  const canHover = matchMedia("(hover: hover)");
  const touchScreen = matchMedia("(pointer: coarse)");
  const sections = [];
  const dots = [];
  const wake = {x: 0, y: 0, vx: 0, vy: 0, strength: 0, touch: false, timestamp: 0};
  const ink = {dipStart: -100, charge: 0, armedAt: 0, lastX: 0, lastY: 0, marks: [], cursor: ""};
  // Reuse these scratch values for each dot. Scene coordinates are local,
  // while the flight target and string displacement are in CSS pixels.
  const point = {};
  const flow = {};
  const stringSample = {dy: 0, dz: 0, glint: 0, excitation: 0};
  const rX = new Float32Array(TOTAL);
  const rY = new Float32Array(TOTAL);
  const rZ = new Float32Array(TOTAL);
  const rR = new Float32Array(TOTAL);
  const rA = new Float32Array(TOTAL);
  const rGlow = new Float32Array(TOTAL);
  const rSprite = new Array(TOTAL);
  const rFill = new Array(TOTAL);
  const rColor = new Int32Array(TOTAL).fill(-1);
  const rOrder = [];
  const thread = {
    count: 0,
    disturbed: false,
    canvas: null,
    posX: null,
    posY: null,
    offsets: null,
    focusX: null,
    focusAmt: 0,
    focusKind: "",
    sample: null,
    inject: null,
    brush: null,
    wakeUp: null
  };
  let palette = readPalette();
  let evaluate, width, height, renderScale = 1, geom, boxes, active, perch, focused;
  let bufferCssH = 0, canvasShiftY = 0, lastTransform = "", lastWrapHidden = false;
  let last = 0, time = 0, frame = 0;
  let heroPhase = "branch", heroNextAt = BRANCH_DURATION, waveFormed = false;
  const sceneClock = {branch: INITIAL_BRANCH_AGE, pitcher: 0, craft: 2.55};
  let sceneReady = true;
  let waveSweepAt = null, waveJoinFront = 1, waveJoinFrom = "branch";
  let lastScrollY = scrollY, scrollImpulse = 0;
  let flockTop = 0, flockBottom = 0;
  let pendingMove = null;
  let dirty = true, scrollDirty = true, resizeDirty = false, held = false, snap = true, recolor = false;
  let linkLook = 0;

  // A new destination supersedes the previous one. Each dot departs once,
  // after its own lag, and keeps its velocity through a scroll reversal.
  function queueMove(form, delay, ripple = false) {
    pendingMove = {form, start: time + delay, ripple};
  }

  function pluckString() {
    thread.inject?.(0.88, -4, 2, 0.55);
  }

  function beginFlight(dot, dest, departAt) {
    const leaving = dot.form === "wave" && (!dot.waveJoin || dot.joinEntered);
    dot.form = dest;
    dot.departAt = departAt;
    dot.waveJoin = dest === "wave";
    dot.joinEntered = false;
    dot.joinRide = 1;
    dot.joinVelocity = 0;
    dot.coupled = false;
    dot.scrollFlight = !dot.waveJoin;
    dot.flightEntered = false;
    // Delay only the outer fork on opening so it lands with its shoot while
    // every other particle keeps its original right-to-left release timing.
    const wavePos = 1 - dot.nodeU + (dest === "branch" ? (dot.tipLag || 0) : 0);
    dot.releaseAt = leaving && dot.scrollFlight ? departAt + wavePos / WAVE_SPEED : undefined;
  }

  // Both the opening and an offscreen scroll return enter through this path.
  function launchScrollFlight(dest, shiftY, scrollShift = 0) {
    const targetBox = boxes.anchors[dest];
    for (const d of dots) {
      d.y -= scrollShift;
      if (shiftY) {
        d.y += shiftY - Math.sign(shiftY) * (8 + 56 * d.seed + 16 * d.curve);
        d.vy *= 0.25;
      }
      beginFlight(d, dest, time);
      if (shiftY) d.releaseAt = undefined;
      d.fromOpenTop = d.fromOpenBottom = undefined;
      d.anchorX = targetBox.x;
      d.anchorY = targetBox.y;
    }
  }

  function beginCapture(from) {
    waveJoinFrom = from;
    waveSweepAt = null;
    waveJoinFront = 1;
  }

  // Circularly polarized motion about a moving elastic core. A free transverse
  // oscillator has radius R exp(-drag t) and phase omega t. Its spatial phase
  // winds the five strands around the same displaced string in both directions.
  function orbitPhase(dot, box, u) {
    return 2 * Math.PI * (box.turns * u + dot.strand / STRANDS) + ORBIT_RATE * time;
  }

  function followString(dot, box, u, amplitude, out) {
    thread.sample?.(u, stringSample);
    const edge = Math.sin(Math.PI * u);
    const phase = orbitPhase(dot, box, u);
    const radius = box.lift * Math.sqrt(edge) * Math.max(amplitude, stringSample.excitation);
    // Stagger projected samples along the axis as the strands separate.
    const resolved = smoothstep(1.8, 6, radius);
    out.x = (dot.strand - (STRANDS - 1) / 2) * 1.45 * resolved;
    out.y = box.y + stringSample.dy + radius * Math.sin(phase);
    out.z = stringSample.dz + radius * Math.cos(phase);
    out.shine = stringSample.glint;
    out.caustic = 0.28 * out.shine;
    out.tone = 3.6 - 0.8 * dot.strand;
    // The core bead already represents every tracer at rest. Resolve the
    // strands by separation, preserving bead diameter even at a crossing.
    out.alpha = dot.tracer ? (0.52 + 0.36 * edge) * resolved : 0;
  }

  function canvasScale(w, h) {
    const dpr = devicePixelRatio || 1;
    // Let phones render at native 3x without downgrading 2x desktops or
    // exceeding a ~6M-pixel backing store on large scaled displays.
    return Math.max(Math.min(2, dpr), Math.min(3, dpr, Math.sqrt(6e6 / Math.max(1, w * h))));
  }

  function measure() {
    const nextWidth = document.documentElement.clientWidth;
    const nextHeight = innerHeight;
    const nextScale = canvasScale(nextWidth, nextHeight);
    const widthChanged = nextWidth !== width;
    const scaleChanged = nextScale !== renderScale;
    if (widthChanged) snap = true;
    width = nextWidth;
    height = nextHeight;
    renderScale = nextScale;
    const pixelsX = Math.round(width * renderScale);
    const targetY = Math.round(height * renderScale);
    // Keep the backing store height steady across mobile URL-bar collapse/expand
    // so WebKit does not reallocate and clear a full-screen buffer mid-scroll.
    const toolbarChurn = touchScreen.matches && !widthChanged && !scaleChanged &&
      canvas.height >= targetY && canvas.height - targetY <= Math.round(180 * renderScale);
    const pixelsY = toolbarChurn ? canvas.height : targetY;
    if (canvas.width !== pixelsX || canvas.height !== pixelsY) {
      canvas.width = pixelsX;
      canvas.height = pixelsY;
    }
    bufferCssH = pixelsY / renderScale;
    const nextStyleH = bufferCssH + "px";
    if (canvas.style.height !== nextStyleH) canvas.style.height = nextStyleH;
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    dirty = true;
    scrollDirty = true;
    resizeDirty = false;
  }

  function inside(rect, x, y, pad = 0) {
    return y >= rect.top - pad && y <= rect.top + rect.height + pad &&
      x >= rect.left - pad && x <= rect.left + rect.width + pad;
  }

  // Measure DOM/text geometry once into document coordinates so scrolling only
  // shifts cached rects instead of calling getClientRects() on every tick.
  function measureGeometry() {
    const sy0 = scrollY;
    const photo = portrait.getBoundingClientRect();
    const name = heading.getBoundingClientRect();
    const nav = document.querySelector("nav#main")?.getBoundingClientRect();
    const column = content.getBoundingClientRect();
    const tr = threadBand?.getBoundingClientRect();
    const homeLinks = document.querySelector(".home-links")?.getBoundingClientRect();
    const introRect = intro.getBoundingClientRect();
    const slots = sections.map(({slot}) => slot.getBoundingClientRect());
    const wide = slots[0]?.left >= column.right;
    const half = clamp((photo.left - 10) / 2.33, 1, photo.width / 2);
    const portraitR = photo.width / (2 * half);
    const branch = {
      x: photo.left, docY: photo.bottom + sy0,
      R: portraitR, cx: portraitR, gap: clamp(10.5 / half, 0.11, 0.22),
      half, lift: half, grain: Math.max(0.58, half * 0.0145),
      linkLook
    };
    // Measure tight glyph line boxes of the centered intro text stack (heading, subtitle, bio)
    // so openings hug each actual line and the flock streams cleanly around both flanks.
    const centerX = column.left + column.width * 0.5;
    const textRange = document.createRange();
    let bioLeft = name.left;
    let bioRight = name.right;
    let bioTop = name.top;
    let bioBottom = name.bottom;
    for (const el of intro.querySelectorAll("h1, p:not(.home-links)")) {
      textRange.selectNodeContents(el);
      for (const r of textRange.getClientRects()) {
        if (r.width > 1 && r.height > 1) {
          if (r.left < bioLeft) bioLeft = r.left;
          if (r.right > bioRight) bioRight = r.right;
          if (r.top < bioTop) bioTop = r.top;
          if (r.bottom > bioBottom) bioBottom = r.bottom;
        }
      }
    }
    const bioPad = width >= 520 ? 12 : 4;
    const hasSkyway = wide || (width - column.right >= 18);
    const corridor = {
      left: bioLeft,
      right: bioRight,
      docTop: bioTop - 6 + sy0,
      docBottom: bioBottom + 6 + sy0,
      docLinksBottom: (homeLinks ? homeLinks.bottom + 6 : bioBottom + 48) + sy0,
      colRight: column.right,
      hasSkyway,
      docUnderRimY: Math.min(bioTop - 16, Math.max(photo.bottom + 8, (photo.bottom + bioTop - 6) * 0.5)) + sy0,
      photoCx: photo.left + photo.width * 0.5,
      docPhotoCy: photo.top + photo.height * 0.5 + sy0,
      photoR: photo.width * 0.5 + 8
    };
    // Both directions use the same clear lane outside the text column.
    const gutter = width - column.right;
    const skyMin = column.right + clamp(gutter * 0.25, 4, 10);
    const laneLo = Math.min(width - 6, skyMin + 2);
    const laneHi = Math.max(laneLo, width - (gutter >= 48 ? 10 : 5));
    const skyway = {gutter, skyMin, laneLo, laneHi};

    // Align the returning filaments directly over the .home-thread interval
    // so u = (a + 1)/2 maps 1:1 between the 1D wave line and the 5-strand ribbon.
    const spread = tr && tr.width > 20 ? tr.width * 0.5 : Math.min(width * 0.44, column.width * 0.485);
    const tideTop = bioBottom + 4;
    const tideBottom = homeLinks ? homeLinks.top - 3 : (tr ? tr.bottom + 4 : bioBottom + 48);
    const waveY = tr && tr.height > 0 ? tr.top + tr.height * 0.5 : (tideTop + tideBottom) * 0.5;
    const wave = {
      x: tr && tr.width > 0 ? tr.left + tr.width * 0.5 : centerX,
      docY: waveY + sy0,
      half: spread,
      lift: Math.max(1, Math.min(17, (tr?.height || 40) * 0.36, (waveY - tideTop) * 0.7, (tideBottom - waveY) * 0.7)),
      turns: clamp(spread / 91, 2.1, 3.6),
      grain: clamp(spread / 215, 1.22, 1.42)
    };
    // One sample per strand per interior core bead, independent of screen
    // width. Keep the other particles simulated for the full raven silhouette.
    if (geom?.anchors.wave.half !== spread) {
      const interior = nodeCount(2 * spread) - 2;
      for (const dot of dots) {
        const station = Math.floor((dot.column + 0.5) * interior / COLUMNS);
        dot.nodeU = (station + 1) / (interior + 1);
        dot.tracer = dot.column === Math.floor((station + 0.5) * COLUMNS / interior);
      }
    }
    const anchors = {branch, wave};
    const top = Math.max(0, (nav ? nav.bottom + 2 : photo.top - 24));
    const openings = [
      {left: 0, docTop: top + sy0, width, height: Math.max(0, bioTop - 6 - top)}
    ];
    // Keep the entire centered intro text block (I'm Tommy., subtitle, bio) as one
    // solid exclusion zone so dots never peek or flicker in horizontal gaps between lines.
    const bioBandStart = bioTop - 6;
    const bioBandEnd = Math.min(tideTop, bioBottom + 6);
    if (bioBandEnd > bioBandStart) {
      openings.push(
        {left: 0, docTop: bioBandStart + sy0, width: Math.max(0, corridor.left - bioPad), height: bioBandEnd - bioBandStart},
        {left: corridor.right + bioPad, docTop: bioBandStart + sy0, width: Math.max(0, width - (corridor.right + bioPad)), height: bioBandEnd - bioBandStart}
      );
    }
    if (tideTop > bioBandEnd) {
      openings.push({left: 0, docTop: bioBandEnd + sy0, width, height: tideTop - bioBandEnd});
    }
    openings.push({left: 0, docTop: tideTop + sy0, width, height: Math.max(0, tideBottom - tideTop)});
    if (homeLinks) {
      openings.push(
        {left: 0, docTop: tideBottom + sy0, width: Math.max(0, homeLinks.left - bioPad), height: Math.max(0, homeLinks.bottom + 6 - tideBottom)},
        {left: homeLinks.right + bioPad, docTop: tideBottom + sy0, width: Math.max(0, width - (homeLinks.right + bioPad)), height: Math.max(0, homeLinks.bottom + 6 - tideBottom)},
        {left: 0, docTop: homeLinks.bottom + 4 + sy0, width: hasSkyway ? width : column.right, height: Math.max(0, introRect.bottom + 24 - (homeLinks.bottom + 4))}
      );
    }
    const firstH2El = sections[0]?.section?.querySelector("h2");
    if (firstH2El) {
      const fr = firstH2El.getBoundingClientRect();
      const gapTop = introRect.bottom + 20;
      if (fr.bottom > gapTop) {
        const hr = document.createRange();
        hr.selectNodeContents(firstH2El);
        let h2Right = fr.left;
        for (const cr of hr.getClientRects()) if (cr.width > 1 && cr.right > h2Right) h2Right = cr.right;
        const rightEdge = hasSkyway ? width : column.right;
        openings.push(
          {left: 0, docTop: gapTop + sy0, width: rightEdge, height: Math.max(0, fr.top - 4 - gapTop)},
          {left: h2Right + 10, docTop: fr.top - 4 + sy0, width: Math.max(0, rightEdge - (h2Right + 10)), height: Math.max(0, fr.bottom + 2 - (fr.top - 4))}
        );
      }
    }
    if (hasSkyway) openings.push({left: column.right + 3, width: Math.max(0, width - column.right - 3), viewport: true});

    const sceneExtents = {
      pitcher: {left: 1.42, right: 0.85, top: 0.45, bottom: 0.415},
      quill: {left: 0.62, right: 0.76, top: 0.72, bottom: 0.58},
      craft: {left: 0.80, right: 0.80, top: 0.73, bottom: 0.555}
    };

    // Measure pure text glyph lines inside a section (ignoring the margin slot)
    // so illustrations sit right in the empty bay beside short text instead of
    // leaving a wide gap out in the margin.
    function findTextBay(section, nextSection, h2Rect, secRect, form) {
      const ext = sceneExtents[form];
      const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const lines = [];
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.textContent.trim() || node.parentElement.closest(".raven-margin, h2, script, style")) continue;
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          if (r.width > 1 && r.height > 1) {
            lines.push({right: r.right, top: r.top, bottom: r.bottom});
          }
        }
      }
      // Include the next section's heading text so a scene resting on its bottom rule
      // never clips or overlaps the heading label on the left.
      const nextH2 = nextSection ? nextSection.querySelector("h2") : null;
      if (nextH2) {
        range.selectNodeContents(nextH2);
        for (const r of range.getClientRects()) {
          if (r.width > 1 && r.height > 1) {
            lines.push({right: r.right, top: r.top, bottom: r.bottom});
          }
        }
      }
      const startY = h2Rect ? h2Rect.bottom + 8 : secRect.top + 8;
      // Rest every scene flush on an existing site hairline rule:
      // the next section's h2 border-bottom (research/writing), or .name-note border-top (software).
      const note = section.querySelector(".name-note");
      const nextH2Rect = nextH2 ? nextH2.getBoundingClientRect() : null;
      const shelfY = note ? note.getBoundingClientRect().top : (nextH2Rect ? nextH2Rect.bottom : secRect.bottom);
      // Leave a clean 6px breathing gap above the hairline rule so scenes never bleed over it on scroll.
      const endY = shelfY - 6;
      // Try starting right under the heading rule, then right below each line
      // that extends far across the column (e.g. a long bullet above shorter ones).
      const candidates = [startY];
      for (const l of lines) {
        if (l.right > column.left + column.width * 0.55 && l.bottom + 6 < endY - 76) {
          candidates.push(l.bottom + 6);
        }
      }
      const spanX = ext.left + ext.right;
      const spanY = ext.top + ext.bottom;
      let best = null;
      for (const bayTop of candidates) {
        const bayH = endY - bayTop;
        if (bayH < 82) continue;
        let textRight = column.left;
        for (const l of lines) {
          if (l.bottom > bayTop - 2 && l.top < endY + 2 && l.right > textRight) {
            textRight = l.right;
          }
        }
        const availW = column.right - textRight;
        if (availW < 170) continue;
        const size = Math.min(104, (bayH * 0.94) / spanY, (availW - 40) / spanX);
        if (size < 68) continue;
        if (!best || size > best.size || (size === best.size && bayTop < best.bayTop)) {
          // Align the scene's right edge flush with the section hairline rule (column.right),
          // and sit its bottom edge flush on shelfY so every object feels grounded on the rule.
          const x = column.right - size * ext.right;
          const y = endY - size * ext.bottom - size * 0.012;
          best = {
            x, docY: y + sy0, half: size, lift: size,
            grain: Math.max(0.70, size * 0.0113),
            size, bayTop, textRight,
            docOpenTop: bayTop - 6 + sy0,
            docOpenBottom: endY + sy0,
            opening: {
              left: Math.max(column.left, textRight + 14),
              docTop: bayTop - 6 + sy0,
              width: Math.max(0, width - Math.max(column.left, textRight + 14)),
              height: bayH + 6
            }
          };
        }
      }
      return best;
    }

    for (const [index, {form, section}] of sections.entries()) {
      const rect = slots[index];
      const ext = sceneExtents[form];
      if (wide) {
        const sr = section.getBoundingClientRect();
        const hr = section.querySelector("h2")?.getBoundingClientRect();
        const nextSection = sections[index + 1]?.section || null;
        const bay = findTextBay(section, nextSection, hr, sr, form);
        if (bay) {
          anchors[form] = bay;
          openings.push(bay.opening);
          continue;
        }
      }
      // Account for asymmetric drawings inside the mobile margin slot.
      let x = rect.left + rect.width / 2;
      let y = rect.top + rect.height / 2;
      let size = Math.min(rect.width * 0.49, rect.height * 0.68);
      if (!wide) {
        const room = Math.max(1, rect.width - 8);
        size = Math.min(room / (ext.left + ext.right), (rect.height - 8) / (ext.top + ext.bottom));
        x = rect.right - 4 - size * ext.right;
        y += size * (ext.top - ext.bottom) / 2;
        openings.push(hasSkyway
          ? {left: rect.left, docTop: rect.top + sy0, width: Math.max(0, width - rect.left), height: rect.height}
          : {left: rect.left, docTop: rect.top + sy0, width: rect.width, height: rect.height});
      }
      anchors[form] = {
        x, docY: y + sy0, half: size, lift: size, grain: Math.max(0.70, size * 0.0113),
        docOpenTop: rect.top + sy0, docOpenBottom: rect.bottom + sy0
      };
    }

    const toDocBand = rect => rect && rect.width && rect.height
      ? {docTop: rect.top + sy0, docBottom: rect.bottom + sy0, height: rect.height}
      : null;
    const sectionDocs = sections.map(({form, section}) => ({form, band: toDocBand(section.getBoundingClientRect())}));
    const slotDocs = slots.map((rect, index) => ({
      form: sections[index].form,
      docTop: rect.top + sy0,
      docBottom: rect.bottom + sy0,
      height: rect.height
    }));
    const threadDoc = tr ? {
      left: tr.left, docTop: tr.top + sy0, right: tr.right, docBottom: tr.bottom + sy0,
      width: tr.width, height: tr.height
    } : null;

    geom = {
      anchors, corridor, skyway, wide, openings, threadDoc,
      introDoc: toDocBand(introRect), sectionDocs, slotDocs,
      docHeight: document.documentElement.scrollHeight
    };
    dirty = false;
    scrollDirty = true;
  }

  function updateScrollLayout() {
    const sy = scrollY;
    const {anchors: gAnchors, corridor: gc, skyway, wide, openings: gOpenings, threadDoc, introDoc, sectionDocs, slotDocs, docHeight} = geom;
    const anchors = {
      branch: {...gAnchors.branch, y: gAnchors.branch.docY - sy, linkLook},
      wave: {...gAnchors.wave, y: gAnchors.wave.docY - sy}
    };
    for (const {form} of sections) {
      const a = gAnchors[form];
      anchors[form] = {...a, y: a.docY - sy, openTop: a.docOpenTop - sy, openBottom: a.docOpenBottom - sy};
    }
    const corridor = {
      ...gc,
      top: gc.docTop - sy,
      bottom: gc.docBottom - sy,
      linksBottom: gc.docLinksBottom - sy,
      underRimY: gc.docUnderRimY - sy,
      photoCy: gc.docPhotoCy - sy
    };
    const threadRect = threadDoc ? {
      left: threadDoc.left,
      top: threadDoc.docTop - sy,
      right: threadDoc.right,
      bottom: threadDoc.docBottom - sy,
      width: threadDoc.width,
      height: threadDoc.height
    } : null;

    // Codewhale-style visibility-share + center-pull ranking with 0.12 hysteresis:
    // never jump to the next section before the reader actually sees it enter view.
    function visibilityShare(band) {
      if (!band) return 0;
      const top = band.docTop - sy;
      const bottom = band.docBottom - sy;
      return Math.max(0, Math.min(bottom, height) - Math.max(top, 0)) / Math.min(band.height, height);
    }

    const end = Math.max(0, docHeight - height);
    let closest = perch || "branch";
    if (sy <= 8) {
      closest = "branch";
    } else if (!wide && slotDocs.length) {
      // A tall section can occupy the screen while its closing link is still
      // below the fold. Follow the visible illustration nearest the middle.
      closest = "branch";
      let distance = Infinity;
      for (const slot of slotDocs) {
        const top = slot.docTop - sy;
        const bottom = slot.docBottom - sy;
        if (bottom < 0 || top > height) continue;
        const center = top + slot.height / 2;
        const score = Math.abs(center - height / 2) - (slot.form === perch ? 24 : 0);
        if (score < distance) {
          closest = slot.form;
          distance = score;
        }
      }
    } else {
      const ranked = [{form: "branch", band: introDoc}, ...sectionDocs].map(({form, band}) => {
        const share = visibilityShare(band);
        const center = band ? ((band.docTop + band.docBottom) * 0.5 - sy) / height : 0;
        return {form, share, pull: share - 1.15 * Math.abs(center - 0.5)};
      }).sort((a, b) => b.pull - a.pull);

      const best = ranked[0];
      const current = ranked.find(item => item.form === perch);
      const lastSec = sectionDocs[sectionDocs.length - 1];
      if (sy >= end - 6 && lastSec && visibilityShare(lastSec.band) > 0.42) {
        closest = lastSec.form;
      } else if (best && best.share > 0.40 && (!current || current.share < 0.25 || best.pull > current.pull + 0.12)) {
        closest = best.form;
      }
    }
    if (focused) closest = focused;

    const visible = [];
    for (const o of gOpenings) {
      const top = o.viewport ? 0 : o.docTop - sy;
      const h = o.viewport ? height : o.height;
      if (top < height && top + h > 0) visible.push({left: o.left, top, width: o.width, height: h});
    }

    // Native touch scrolling carries the canvas with the document between draws.
    const maxPageY = Math.max(0, docHeight - bufferCssH);
    const rawPageY = touchScreen.matches ? clamp(sy, 0, maxPageY) : 0;
    const pageY = Math.round(rawPageY * renderScale) / renderScale;
    canvasShiftY = touchScreen.matches ? sy - pageY : 0;
    const nextTransform = pageY ? 'translateY(' + pageY + 'px)' : '';
    if (nextTransform !== lastTransform) {
      lastTransform = nextTransform;
      canvas.style.transform = nextTransform;
    }
    boxes = {anchors, closest, wide, openings: visible, threadRect, corridor, skyway};
    scrollDirty = false;
  }

  const detailSprings = [
    null,
    {pull: 11, damping: 0.90},
    {pull: 8.5, damping: 0.90},
    {pull: 5.2, damping: 0.91}
  ];
  // Keep all feathers on the same clock through the hop and landing.
  const turnSpring = {pull: 7.8, damping: 0.91, coherent: true};
  const stringSpring = {pull: 10, damping: 0.85, coherent: true};
  const leafSpring = {pull: 10, damping: 0.58};
  const motion = {
    branch: {pull: 2.25, damping: 0.92},
    quill: {pull: 2.8, damping: 0.90},
    pitcher: {pull: 2.95, damping: 0.91},
    craft: {pull: 2.95, damping: 0.91}
  };

  // Exact damped oscillator over a frame. The same coefficients apply to all
  // three axes, with independent velocity and natural frequency for every dot.
  function advance(dot, x, y, z, dt, {pull, damping, coherent = false}) {
    const frequency = pull * (coherent ? 1 : dot.rate);
    const decay = damping * frequency;
    const oscillation = frequency * Math.sqrt(1 - damping * damping);
    const envelope = Math.exp(-decay * dt);
    const sine = envelope * Math.sin(oscillation * dt) / oscillation;
    const cosine = envelope * Math.cos(oscillation * dt);
    const position = cosine + decay * sine;
    const velocity = cosine - decay * sine;
    const force = frequency * frequency * sine;
    const dx = dot.x - x;
    const dy = dot.y - y;
    const dz = dot.z - z;
    dot.x = x + position * dx + sine * dot.vx;
    dot.y = y + position * dy + sine * dot.vy;
    dot.z = z + position * dz + sine * dot.vz;
    dot.vx = velocity * dot.vx - force * dx;
    dot.vy = velocity * dot.vy - force * dy;
    dot.vz = velocity * dot.vz - force * dz;
  }

  function updateScene(dt, still, reduceMotion) {
    const {closest, anchors, wide} = boxes;
    if (perch == null) {
      perch = closest;
      active = closest === "branch" && waveFormed && !reduceMotion ? "wave" : closest;
      heroPhase = active === "wave" ? "wave" : "branch";
      const playOpening = active === "branch" && !still && scrollY <= 8;
      if (playOpening) {
        sceneReady = false;
        sceneClock.branch = 0;
        heroNextAt = Infinity;
        const source = anchors.wave;
        for (const d of dots) {
          d.form = "wave";
          d.x = source.x + (d.nodeU * 2 - 1) * source.half;
          d.y = source.y;
          d.z = d.vx = d.vy = d.vz = 0;
          d.radius = source.grain;
          d.alpha = 0;
          d.rgb = [...palette.colors[2]];
        }
        pluckString();
        launchScrollFlight("branch", 0);
        pendingMove = null;
        snap = false;
      } else {
        heroNextAt = heroPhase === "wave" ? Infinity : time + (BRANCH_DURATION - INITIAL_BRANCH_AGE);
        sceneReady = true;
        if (active in sceneClock) sceneClock[active] = active === "branch" ? INITIAL_BRANCH_AGE : (active === "craft" ? 2.55 : 0);
        pendingMove = null;
        snap = true;
      }
    } else if (perch !== closest) {
      perch = closest;
      const dest = closest === "branch" && waveFormed && !reduceMotion ? "wave" : closest;
      active = dest;
      if (still) {
        sceneReady = true;
        if (dest in sceneClock) sceneClock[dest] = dest === "craft" ? 2.55 : 0;
        pendingMove = null;
        snap = true;
      } else {
        sceneReady = false;
        if (dest in sceneClock) sceneClock[dest] = dest === "pitcher" ? -0.18 : (dest === "craft" ? 2.55 : 0);
        // Bring offscreen flocks just past the viewport edge and launch them
        // immediately as a ribbon so fast scroll jumps never vanish offscreen.
        const scrollShift = scrollY - lastScrollY;
        const projTop = flockTop - scrollShift;
        const projBottom = flockBottom - scrollShift;
        const above = -16 - projBottom;
        const below = height + 16 - projTop;
        const shiftY = above > 0 ? above : (below < 0 ? below : 0);
        if (closest === "branch") {
          heroPhase = dest;
          heroNextAt = Infinity;
          if (dest === "wave") beginCapture("lower");
        }
        if (shiftY !== 0) {
          launchScrollFlight(dest, shiftY, scrollShift);
          pendingMove = null;
        } else {
          if (dots.some(dot => dot.form === "wave") && dest !== "wave") {
            pluckString();
          }
          // Let the reader register the new section before departure.
          queueMove(dest, wide ? 0.14 : 0);
        }
      }
    }
    const scrollDy = scrollY - lastScrollY;
    lastScrollY = scrollY;
    if (!touchScreen.matches && !still && Math.abs(scrollDy) > 0.5 && Math.abs(scrollDy) < height) {
      // Gentle buoyant scroll push biased upward so scenes never sink below their hairline.
      scrollImpulse = clamp(scrollDy * 0.16, -16, 8);
    } else {
      scrollImpulse = 0;
    }
    thread.disturbed = false;
    if (reduceMotion) {
      pendingMove = null;
      active = closest;
      snap = true;
    } else {
      if (pendingMove && time >= pendingMove.start) active = pendingMove.form;
      // One-shot hero narrative: perform on the branch, then stream off the right
      // side to grow along the host line, braid and fuse into its resting beads.
      if (!held && perch === "branch" && !waveFormed && heroPhase === "branch" && time >= heroNextAt) {
        waveFormed = true;
        heroPhase = "wave";
        beginCapture("branch");
        heroNextAt = Infinity;
        queueMove("wave", 0, true);
      }
      // Start from actual contact. The sweep travels at the simulated
      // string's wave speed, including on the return from a lower scene.
      if (!still && perch === "branch" && heroPhase === "wave" && waveJoinFront > 0) {
        if (waveSweepAt === null) {
          const arrived = dots.reduce((n, d) => n + (d.form === "wave" && d.joinEntered ? 1 : 0), 0);
          if (arrived >= TOTAL * 0.5) waveSweepAt = time;
        }
        if (waveSweepAt !== null) waveJoinFront = Math.max(0, 1 - WAVE_SPEED * (time - waveSweepAt));
      }
    }
    const lookGoal = thread.focusX !== null && perch === "branch" ? 0.11 + 0.09 * thread.focusX : 0;
    linkLook += (lookGoal - linkLook) * (still ? 1 : 1 - Math.exp(-5 * dt));
    anchors.branch.linkLook = linkLook;
  }

  function updateDestination(dot, still, lagScale) {
    const {anchors} = boxes;
    const prevForm = dot.form;
    // Carry every dot before changing its destination, including a scroll that
    // also selects a new section. Changing anchors must not teleport the flock.
    const previousBox = anchors[prevForm];
    if (!snap && previousBox) {
      const carryY = previousBox.y - dot.anchorY;
      dot.x += previousBox.x - dot.anchorX;
      dot.y += carryY;
      if (dot.fromOpenTop !== undefined) {
        dot.fromOpenTop += carryY;
        dot.fromOpenBottom += carryY;
      }
    }
    let change = false;
    if (!snap && !held && pendingMove && dot.form !== pendingMove.form) {
      const lag = pendingMove.ripple ? dot.rippleLag : (prevForm === "wave" ? 0 : dot.lag * lagScale);
      const departAt = pendingMove.start + lag;
      if (time >= departAt) {
        const inSource = previousBox?.openTop !== undefined &&
          dot.y >= previousBox.openTop && dot.y <= previousBox.openBottom;
        dot.fromOpenTop = inSource ? previousBox.openTop : undefined;
        dot.fromOpenBottom = inSource ? previousBox.openBottom : undefined;
        beginFlight(dot, pendingMove.form, departAt);
        change = true;
      }
    }
    if (!dot.form || !anchors[dot.form] || (snap && (still || !pendingMove))) {
      const destination = active;
      if (dot.form !== destination) {
        dot.form = destination;
        dot.departAt = time;
        dot.waveJoin = false;
        dot.scrollFlight = false;
        dot.releaseAt = undefined;
      }
    }
    return change;
  }

  // Transfer momentum when a free particle crosses the divider.
  function disturbThread(dot, tRect, dt, change) {
    const midY = tRect.top + tRect.height * 0.5;
    if (Math.abs(dot.y - midY) >= 36 || dot.x <= tRect.left - 30 || dot.x >= tRect.right + 30) return;
    const spd = Math.hypot(dot.vx, dot.vy);
    if (spd <= 12 && !change) return;
    const lx = dot.x - tRect.left;
    const ly = dot.y - tRect.top;
    const uNorm = clamp(lx / tRect.width, 0, 1);
    const centerIdx = Math.round(uNorm * (thread.count - 1));
    const loIdx = Math.max(1, centerIdx - 10);
    const hiIdx = Math.min(thread.count - 2, centerIdx + 10);
    const pushStr = clamp(spd / 170, 0.24, 1.5);
    const rHit = Math.min(34, tRect.width * 0.11);
    let touched = false;
    for (let j = loIdx; j <= hiIdx; j++) {
      const dxT = thread.posX[j] - lx;
      const dyT = thread.posY[j] - ly;
      const dT = Math.hypot(dxT, dyT);
      if (dT < rHit) {
        const fall = (1 - dT / rHit) ** 2;
        const invT = dT > 1 ? 1 / dT : 0;
        const off = thread.offsets[j];
        const imp = fall * pushStr * Math.min(dt * 14, 0.68) * 0.009;
        off.vx += clamp(dxT * invT * 210 + dot.vx * 0.32, -320, 320) * imp;
        off.vy += clamp(dyT * invT * 135 + dot.vy * 0.72, -300, 300) * imp;
        off.vz += clamp((dot.vx * 0.55 - dxT * invT * 115) * 0.85, -260, 260) * imp;
        off.glint = Math.min(1, off.glint + fall * pushStr * 0.06);
        touched = true;
      }
    }
    if (touched) {
      thread.disturbed = true;
      dot.splash = Math.min(1, dot.splash + clamp(pushStr * 0.38, 0.12, 0.52));
      dot.vy += -dot.vy * 0.36 * dt;
    }
  }

  function applyImpulses(dot, box, x, y, change, dt) {
    const {corridor} = boxes;
    if (change && dot.waveJoin) {
      dot.vx += (waveJoinFrom === "branch" ? 90 : 65) + 45 * dot.curve;
      dot.vy += waveJoinFrom === "branch" ? (10 * dot.curve - 14) : (-40 - 30 * dot.curve);
    } else if (change && dot.releaseAt === undefined) {
      const dx = x - dot.x;
      const dy = y - dot.y;
      const arc = Math.min(1, 260 / (Math.hypot(dx, dy) || 1)) * dot.curve;
      dot.vx += dot.scrollFlight && corridor.hasSkyway ? Math.abs(dy) * arc * 0.65 + 75 * dot.curve : -dy * arc;
      dot.vy += dx * arc;
    } else if (!change && scrollImpulse) {
      dot.vy += scrollImpulse * (0.3 + 0.7 * dot.curve);
    }
    if (!wake.touch && wake.strength > 0.01) {
      const dx = dot.x - wake.x;
      const dy = dot.y - wake.y;
      const distance = Math.hypot(dx, dy);
      const radius = Math.min(96, box.half * 0.58);
      if (distance < radius) {
        const impulse = (1 - distance / radius) ** 2 * wake.strength * dt;
        const repel = 14 * radius / Math.max(1, distance);
        dot.vx += (dx * repel + 1.2 * wake.vx) * impulse;
        dot.vy += (dy * repel + 1.2 * wake.vy) * impulse;
      }
    }
  }

  // Apply the portrait boundary after spring integration, including during recoil.
  function deflectPortrait(dot, corridor) {
    const pdx = dot.x - corridor.photoCx;
    const pdy = dot.y - corridor.photoCy;
    const pDist = Math.hypot(pdx, pdy);
    const pSafe = corridor.photoR + (dot.waveJoin || dot.scrollFlight ? 4 : 1);
    if (pDist < pSafe) {
      const nx = pDist > 0.5 ? pdx / pDist : 1;
      const ny = pDist > 0.5 ? pdy / pDist : 0.2;
      dot.x = corridor.photoCx + nx * pSafe;
      dot.y = corridor.photoCy + ny * pSafe;
      const vn = dot.vx * nx + dot.vy * ny;
      if (vn < 0) {
        dot.vx -= 1.15 * vn * nx;
        dot.vy -= 1.15 * vn * ny;
      }
    }
  }

  function guideArrival(dot, box, flow, flightAge, dt) {
    const {wide, corridor} = boxes;
    const narrow = width < 520;
    const entryU = 0.52 + 0.46 * dot.seed;
    const waveRightX = box.x + (entryU * 2 - 1) * box.half;
    if (!dot.joinEntered && Math.hypot(dot.x - waveRightX, dot.y - box.y) < 22) {
      dot.joinEntered = true;
      dot.contactAt = time;
      // Transfer a fraction of the incoming momentum to the two
      // transverse polarizations. The pinned ends reflect the packet.
      const impact = clamp(Math.hypot(dot.vx, dot.vy, dot.vz) / 120, 0, 1);
      thread.inject?.(entryU, dot.vy * 0.0008, (dot.vz - dot.vx * 0.35) * 0.0007, impact * 0.035);
      thread.disturbed = true;
      dot.joinRide = clamp(0.5 + (dot.x - box.x) / (2 * box.half), 0, 1);
    }
    if (dot.joinEntered) {
      // A critically damped axial spring spreads the fan leftward
      // without collecting the particles at the moving wavefront.
      const goal = dot.nodeU + (1 - dot.nodeU) * waveJoinFront * 0.45;
      const offset = dot.joinRide - goal;
      const velocity = dot.joinVelocity;
      const decay = Math.exp(-3.2 * dt);
      dot.joinRide = goal + (offset + (velocity + 3.2 * offset) * dt) * decay;
      dot.joinVelocity = (velocity - 3.2 * (velocity + 3.2 * offset) * dt) * decay;
      flow.x = box.x + (dot.joinRide * 2 - 1) * box.half;
      return;
    }
    const rightGateX = wide
      ? Math.min(width - 14, corridor.colRight + 22 + 40 * dot.seed)
      : Math.min(width - 8, Math.max(waveRightX + (narrow ? 0 : 12), corridor.right + (narrow ? 6 : 22)) + (narrow ? 4 : 26) * dot.seed);
    const angle = orbitPhase(dot, box, entryU);
    const cosH = Math.cos(angle);
    const sinH = Math.sin(angle);
    if (Math.abs(dot.y - box.y) < 24) {
      flow.x = waveRightX;
      flow.y = box.y + sinH * (narrow ? 6 : 9);
      flow.z = cosH * (narrow ? 6 : 9);
      flow.spring = {pull: 4.6, damping: 0.96};
    } else if (waveJoinFrom === "branch") {
      // Pass below the portrait before dropping down its right side.
      const aboveBio = dot.y < corridor.top - 6;
      const swayR = (narrow ? 5 : 12) * Math.sin(flightAge * 3.6 + dot.curve * 4.2);
      const laneR = Math.min(width - 8, rightGateX + swayR);
      const wrapSafe = corridor.photoR + 5;
      const aroundLeft = aboveBio && dot.x < corridor.photoCx + wrapSafe * 0.72;
      flow.x = aroundLeft ? corridor.photoCx + wrapSafe : laneR;
      flow.y = aboveBio && dot.x < corridor.right + (narrow ? 4 : 18) ? corridor.underRimY : box.y;
      if (aroundLeft) {
        const rx = Math.max(-wrapSafe, Math.min(wrapSafe, dot.x - corridor.photoCx));
        const arcY = corridor.photoCy + Math.sqrt(Math.max(0, wrapSafe * wrapSafe - rx * rx)) + 2;
        flow.y = Math.min(corridor.top - 8, Math.max(flow.y, arcY));
      }
      flow.z = 16 * sinH * dot.curve;
      point.tone *= 1 - 0.65 * 0.78;
      point.shine = 0.25 * Math.max(0, cosH);
      flow.spring = {pull: 5.6, damping: 0.90};
    } else {
      // Return from below along the same clear right margin.
      if (corridor.hasSkyway) {
        const {gutter, skyMin, laneLo, laneHi} = boxes.skyway;
        const laneSpan = Math.min(48, Math.max(0, laneHi - laneLo));
        const swayR = gutter >= 48 ? 8 * Math.sin(flightAge * 3.2 + dot.seed * 6.28) : 0;
        const laneR = clamp(laneLo + laneSpan * dot.seed + swayR, laneLo, laneHi);
        flow.x = laneR;
        flow.y = box.y;
        if (dot.x < skyMin) {
          flow.y = dot.fromOpenTop !== undefined && dot.y > dot.fromOpenTop + 6
            ? Math.max(dot.fromOpenTop + 6, dot.y - 8)
            : dot.y;
        }
      } else {
        flow.x = Math.min(width - 8, box.x + box.half * (0.72 + 0.28 * dot.seed));
        flow.y = box.y;
      }
      flow.z = 14 * sinH * dot.curve;
      point.tone *= 1 - 0.55 * 0.78;
      point.shine = 0.22 * Math.max(0, cosH);
      flow.spring = {pull: 5.8, damping: 0.90};
    }
  }

  function guideScrollFlight(dot, box, flow, flightAge) {
    const {anchors, corridor} = boxes;
    const {x, y} = flow;
    const {gutter, skyMin, laneLo, laneHi} = boxes.skyway;
    const laneSpan = Math.min(52, Math.max(0, laneHi - laneLo));
    const baseMarginX = laneLo + laneSpan * dot.seed;
    const bandLo = box.openTop !== undefined ? Math.min(box.openTop + 4, y - 4) : y - 28;
    const bandHi = box.openBottom !== undefined ? Math.max(box.openBottom - 4, y + 4) : y + 28;
    const inTargetBand = dot.flightEntered || (dot.y >= bandLo && dot.y <= bandHi);
    // Once through the bay entrance, follow the scene's own moving targets.
    // A bird above the shelf must not be sent back to the skyway each frame.
    if (inTargetBand) dot.flightEntered = true;
    const waveSway = gutter >= 60 && !inTargetBand
      ? 9 * Math.sin(flightAge * 3.1 + dot.curve * 4.2 + dot.seed * 6.28)
      : 0;
    const laneMargin = clamp(baseMarginX + waveSway, laneLo, laneHi);
    if (!inTargetBand) {
      flow.x = laneMargin;
      if (dot.x < skyMin) {
        // Clear the section rule before climbing or descending.
        if (dot.fromOpenTop !== undefined) {
          flow.y = clamp(dot.y, dot.fromOpenTop + 8, dot.fromOpenBottom - 8);
        } else if (dot.releaseAt !== undefined) {
          const phase = orbitPhase(dot, anchors.wave, dot.nodeU);
          flow.y = anchors.wave.y + 0.67 * anchors.wave.lift * Math.sin(phase);
          flow.z = 0.67 * anchors.wave.lift * Math.cos(phase);
        } else if (dot.y < corridor.top + 8) {
          flow.y = corridor.underRimY;
        } else if (dot.y < corridor.linksBottom + 12) {
          flow.y = anchors.wave.y;
        } else {
          flow.y = dot.y;
        }
      }
      flow.spring = {pull: 5.4, damping: 0.90};
    } else if (dot.x >= skyMin - 2 && Math.abs(dot.y - y) > 48) {
      flow.x = Math.max(flow.x, laneMargin * 0.5 + flow.x * 0.5);
    }
    // Subtle 3D weaving depth & sheen while gliding through the right-margin skyway.
    const sArc = Math.sin(Math.PI * clamp(flightAge / 1.8, 0, 1));
    flow.z += 14 * Math.sin(flightAge * 2.8 + dot.seed * 6.28) * sArc;
    point.shine = Math.max(point.shine, 0.14 * sArc);
    if (inTargetBand && Math.hypot(dot.x - x, dot.y - y) < 8 && Math.hypot(dot.vx, dot.vy) < 24) {
      dot.scrollFlight = false;
    }
  }

  function settleOnString(dot, box, flow, x) {
    // Axial motion feeds the orbit. Once the wave passes, drag
    // dissipates the remaining transverse energy continuously.
    const passage = waveSweepAt === null ? time : waveSweepAt + (1 - dot.nodeU) / WAVE_SPEED;
    const age = dot.waveJoin ? Math.max(0, time - Math.max(passage, dot.contactAt)) : 0;
    if (age > 0 && !dot.coupled) {
      // Axial braking loads the string in the direction of the twist.
      // Drive each bead once, then let tension carry the reflected wave.
      dot.coupled = true;
      const angle = box.turns * 2 * Math.PI * dot.nodeU;
      const impulse = Math.min(1, Math.abs(dot.vx) / box.half * 4) * 0.16;
      thread.inject?.(dot.nodeU, impulse * Math.cos(angle), impulse * Math.sin(angle), 0.018);
    }
    const amplitude = dot.waveJoin ? Math.exp(-ORBIT_DRAG * age) : 0;
    followString(dot, box, dot.waveJoin ? dot.joinRide : dot.nodeU, amplitude, point);
    flow.y = point.y;
    flow.z = point.z;
    if (amplitude * box.lift < 0.5 && Math.abs(dot.x - x) < 1) dot.waveJoin = false;
  }

  function moveParticle(dot, box, x, y, z, perspective, dt) {
    const {anchors, corridor} = boxes;
    const form = dot.form;
    const isWave = form === "wave";
    let onString = false;
    flow.x = x;
    flow.y = y;
    flow.z = z;
    flow.spring = null;
    const flightAge = time - dot.departAt;
    const releaseHold = dot.releaseAt !== undefined ? 0.92 + 0.45 * dot.seed : 0;
    if (dot.releaseAt !== undefined && time < dot.releaseAt + releaseHold) {
      const releaseAge = time - dot.releaseAt;
      // A travelling pluck unwinds the same strands that catch arrivals.
      const u = dot.nodeU;
      followString(dot, anchors.wave, u, smoothstep(0, 0.72, releaseAge), point);
      // Let energy gather briefly at full coil before each dot lets go.
      point.shine = Math.max(point.shine, 0.18 * smoothstep(0.58, releaseHold, releaseAge));
      flow.x = anchors.wave.x + (u * 2 - 1) * anchors.wave.half;
      flow.y = point.y;
      flow.z = point.z;
      onString = true;
    } else if (dot.waveJoin && heroPhase === "wave") {
      guideArrival(dot, box, flow, flightAge, dt);
      onString = dot.joinEntered;
    } else if (isWave) {
      onString = true;
    } else if (dot.scrollFlight && corridor.hasSkyway) {
      guideScrollFlight(dot, box, flow, flightAge);
      if (dot.releaseAt !== undefined && flow.spring) {
        // Ease from the poised coil into full skyway cruising speed.
        const launch = smoothstep(0, 0.48, time - (dot.releaseAt + releaseHold));
        flow.spring = {pull: 2.8 + 2.6 * launch, damping: 0.93 - 0.03 * launch};
      }
    } else if (dot.scrollFlight) {
      dot.scrollFlight = false;
    }
    if (!dot.scrollFlight) dot.releaseAt = undefined;
    if (isWave && onString) {
      settleOnString(dot, box, flow, x);
    }
    if (onString) {
      flow.x += point.x;
      point.size = anchors.wave.grain / (box.grain * perspective);
      point.pulse = 0;
      flow.spring = stringSpring;
    } else if (dot.scrollFlight || dot.waveJoin) {
      // Resolve more beads as the stream opens into a scene. Keep a
      // stable subset in the narrow skyway so the flight stays dotted.
      const assemble = dot.scrollFlight ? 1 - smoothstep(8, 70, Math.hypot(dot.x - x, dot.y - y)) : 0;
      const visible = dot.seed2 < clamp((width - corridor.colRight) / 470, 0.17, 0.36);
      const grain = anchors.wave.grain / (box.grain * perspective);
      const alpha = visible ? 0.76 : 0;
      point.size = grain + (point.size - grain) * assemble;
      point.alpha = alpha + (point.alpha - alpha) * assemble;
      if (!isWave) point.tone = 2.5 + (point.tone - 2.5) * assemble;
      point.pulse *= assemble;
      point.shine *= 0.32 + 0.68 * assemble;
    }
    if (flow.spring) {
      // A bounded spring force gives long flights a finite cruising speed.
      // Keep integrating real frame time; never fast-forward a late arrival.
      const dx = flow.x - dot.x;
      const dy = flow.y - dot.y;
      const reach = Math.hypot(dx, dy);
      const forceScale = 1 / Math.sqrt(1 + (reach / 130) ** 2);
      advance(dot, dot.x + dx * forceScale, dot.y + dy * forceScale, flow.z, dt, flow.spring);
    } else if (point.turning) {
      advance(dot, flow.x, flow.y, flow.z, dt, turnSpring);
    } else if (point.leaf) {
      advance(dot, flow.x, flow.y, flow.z, dt, leafSpring);
    } else {
      const reach = box.half * (point.wink >= 2 ? 1.5 : 0.28);
      const detail = point.wink && Math.hypot(dot.x - x, dot.y - y) < reach;
      advance(dot, flow.x, flow.y, flow.z, dt, detail ? detailSprings[point.wink] : motion[form]);
    }
    if (dot.waveJoin || dot.scrollFlight || form === "branch") deflectPortrait(dot, corridor);
    return onString;
  }

  // Keep the finger ripple local to the paint pass. A long swipe should
  // leave the underlying perch, flight and string physics undisturbed.
  function touchOffset(dot, rate) {
    let x = 0, y = 0;
    if (wake.touch && wake.strength > 0.01 && !dot.onString) {
      const dx = dot.x - wake.x, dy = dot.y - wake.y;
      const distance2 = (dx * dx + dy * dy) / (54 * 54);
      if (distance2 < 1) {
        const weight = wake.strength * (1 - distance2) ** 2;
        x = weight * (0.34 * dx + 0.008 * wake.vx);
        y = weight * (0.34 * dy + 0.008 * wake.vy);
      }
    }
    dot.brushX += (x - dot.brushX) * rate;
    dot.brushY += (y - dot.brushY) * rate;
  }

  function stageDot(i, dot, box, perspective, tint, useBloom) {
    const {anchors, wide, openings} = boxes;
    const isWave = dot.form === "wave";
    const onString = dot.onString;
    let depth = clamp(dot.z / box.half, -1, 1);
    if (onString) {
      const core = anchors.wave;
      const coreU = clamp(0.5 + (dot.x - core.x) / (2 * core.half), 0, 1);
      thread.sample?.(coreU, stringSample);
      depth = clamp((dot.z - stringSample.dz) / Math.max(4, core.lift * 0.9), -1, 1);
    }
    if (held && !snap) depth = dot.renderDepth ?? depth;
    else dot.renderDepth = depth;
    // Freeze rendered appearance on pause (including mid-join darkening, fade,
    // pulse tint, and bloom sprite choice) while still allowing scroll shifts.
    const heldFrame = held && !snap;
    const inkRate = snap || recolor ? 1 : tint + (1 - tint) * point.pulse;
    const useTide = isWave || onString;
    const colors = useTide ? palette.tide : palette.colors;
    const highlight = useTide ? colors[4] : palette.colors[3];
    if (!heldFrame) {
      dot.tone = clamp(point.tone, 0, colors.length - 1);
      dot.caustic = useTide ? point.caustic : 0;
      dot.fade = point.fade;
      dot.shine = point.shine;
      dot.pulse = point.pulse;
      dot.radius += (point.size * box.grain * perspective - dot.radius) * inkRate;
      dot.alpha += (point.alpha - dot.alpha) * inkRate;
    }
    const {tone, caustic, fade, shine, pulse} = dot;
    if (!heldFrame || recolor) {
      const low = Math.floor(tone);
      const high = Math.ceil(tone);
      const fraction = tone - low;
      for (let channel = 0; channel < 3; channel++) {
        const base = colors[low][channel];
        let ink = base + (colors[high][channel] - base) * fraction;
        if (caustic > 0.005) ink += (palette.causticColor[channel] - ink) * caustic;
        let light = ink + (highlight[channel] - ink) * shine;
        if (dot.splash > 0.01) {
          const mist = palette.colors[dot.splash > 0.55 ? 3 : 4][channel];
          light += (mist - light) * dot.splash * 0.72;
        }
        if (onString) {
          const near = Math.max(0, depth);
          const far = Math.max(0, -depth);
          light = light * (1 - 0.30 * far) + (highlight[channel] - light) * 0.25 * near;
        }
        dot.rgb[channel] += (light - dot.rgb[channel]) * inkRate;
      }
      if (useBloom) {
        let targetGlow = 0;
        if (useTide) {
          targetGlow = clamp(Math.max((tone - 1.55) / 2.45, shine), 0, 1) * 0.4;
        } else {
          targetGlow = clamp(shine * 0.72 + pulse * 0.85, 0, 1);
        }
        if (dot.splash > 0.05) targetGlow = Math.max(targetGlow, dot.splash * 0.65);
        if (dot.scrollFlight && !onString) targetGlow = Math.min(targetGlow, 0.18);
        dot.glow += (targetGlow - dot.glow) * inkRate;
      } else {
        dot.glow = 0;
      }
    }
    // In a narrow layout the clipping windows can be hundreds of pixels
    // apart. Keep the springs running without painting invisible particles.
    if (!wide && !openings.some(rect => inside(rect, dot.x, dot.y, 6))) return false;
    const alpha = clamp(dot.alpha * fade * (1 + depth * 0.28 + dot.splash * 0.16), 0, 1);
    if (alpha < 0.004) return false;
    const depthScale = isWave || dot.scrollFlight ? 0.11 : 0.32;
    const radius = Math.max(0.25, dot.radius * (1 + depthScale * depth + 0.18 * dot.splash));
    rX[i] = dot.x + dot.brushX;
    rY[i] = dot.y + dot.brushY;
    rZ[i] = depth;
    rR[i] = radius;
    rA[i] = alpha;
    rGlow[i] = dot.glow;
    const rr = clamp(Math.round(dot.rgb[0]), 0, 255);
    const rg = clamp(Math.round(dot.rgb[1]), 0, 255);
    const rb = clamp(Math.round(dot.rgb[2]), 0, 255);
    const packed = (rr << 16) | (rg << 8) | rb;
    if (rColor[i] !== packed) {
      rColor[i] = packed;
      rFill[i] = 'rgb(' + rr + ',' + rg + ',' + rb + ')';
    }
    if (useBloom && dot.glow > 0.03) {
      const sp = palette.sprites;
      if (useTide && caustic > 0.13) {
        rSprite[i] = sp.water;
      } else if (!useTide && (dot.splash > 0.35 || (tone > 3.5 && tone < 4.5))) {
        rSprite[i] = sp.water;
      } else if (tone > 6.3) {
        rSprite[i] = sp.violet;
      } else if (tone > 4.5 && tone < 5.6) {
        rSprite[i] = sp.rose;
      } else {
        const maxTone = useTide ? 4 : 3;
        const seaIdx = Math.min(7, Math.max(0, Math.round((1 - clamp(tone / maxTone, 0, 1)) * 7)));
        rSprite[i] = sp.sea[seaIdx];
      }
    } else {
      rSprite[i] = null;
    }
    return true;
  }

  function paintParticles(rCount, wrapScene, useBloom, tRect) {
    // Sort active slice back-to-front so far strands sit behind near crests.
    rOrder.length = rCount;
    rOrder.sort((a, b) => (rZ[a] - rZ[b]) || (a - b));
    function paintLayer(front) {
      // Render bloom and crisp beads together on each side of the host, so a
      // far-side halo cannot be painted over a foreground crossing.
      if (useBloom) {
        const haloScale = width < 520 ? 4.0 : 5.2;
        const haloAlpha = width < 520 ? 0.27 : 0.34;
        for (let k = 0; k < rCount; k++) {
          const idx = rOrder[k];
          if (wrapScene && (rZ[idx] >= 0) !== front) continue;
          const glow = rGlow[idx];
          const sprite = rSprite[idx];
          if (!sprite || glow <= 0.03) continue;
          const haloR = rR[idx] * haloScale;
          ctx.globalAlpha = clamp(rA[idx] * glow * haloAlpha, 0, 1);
          ctx.drawImage(sprite, rX[idx] - haloR, rY[idx] - haloR, haloR * 2, haloR * 2);
        }
      }
      for (let k = 0; k < rCount; k++) {
        const idx = rOrder[k];
        if (wrapScene && (rZ[idx] >= 0) !== front) continue;
        ctx.globalAlpha = rA[idx];
        ctx.fillStyle = rFill[idx];
        ctx.beginPath();
        ctx.arc(rX[idx], rY[idx], rR[idx], 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (wrapScene && thread.canvas && tRect?.width && tRect?.height) {
      paintLayer(false);
      ctx.globalAlpha = 1;
      ctx.drawImage(thread.canvas, tRect.left, tRect.top, tRect.width, tRect.height);
      paintLayer(true);
    } else {
      paintLayer(true);
    }
  }

  function paintInkTrail() {
    ctx.save();
    let write = 0;
    const sx = scrollX;
    const sy = scrollY;
    for (let i = 0; i < ink.marks.length; i++) {
      const m = ink.marks[i];
      const age = time - m.born;
      if (age >= m.life) continue;
      ink.marks[write++] = m;
      const fade = 1 - smoothstep(m.life - 2.4, m.life, age);
      const wMix = m.wet;
      const r = Math.round(palette.colors[1][0] + (palette.colors[7][0] - palette.colors[1][0]) * wMix);
      const g = Math.round(palette.colors[1][1] + (palette.colors[7][1] - palette.colors[1][1]) * wMix);
      const b = Math.round(palette.colors[1][2] + (palette.colors[7][2] - palette.colors[1][2]) * wMix);
      ctx.globalAlpha = clamp(0.88 * fade * (0.45 + 0.55 * wMix), 0, 1);
      ctx.fillStyle = "rgb(" + r + "," + g + "," + b + ")";
      ctx.beginPath();
      ctx.arc(m.x - sx, m.y - sy, m.r * (1 - 0.16 * age / m.life), 0, Math.PI * 2);
      ctx.fill();
    }
    ink.marks.length = write;
    ctx.restore();
  }

  function draw(now) {
    frame = 0;
    if (document.hidden) return;
    const dt = last && !held ? clamp((now - last) / 1000, 0, 0.05) : 0;
    last = now;
    const reduceMotion = reduced.matches;
    const still = reduceMotion || held;
    if (button.hidden !== reduceMotion) {
      button.hidden = reduceMotion;
      dirty = true;
    }
    if (!still) time += dt;
    if (resizeDirty) measure();
    if (dirty || !geom) measureGeometry();
    if (scrollDirty || !boxes) updateScrollLayout();
    updateScene(dt, still, reduceMotion);
    const {anchors, wide, openings} = boxes;
    const tRect = boxes.threadRect;
    const tActive = !still && tRect && tRect.width > 0 && tRect.bottom > -60 && tRect.top < height + 60 &&
      thread.count > 0 && thread.posX && thread.offsets;
    let nextTop = Infinity, nextBottom = -Infinity;
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    ctx.clearRect(0, 0, width, bufferCssH);
    if (canvasShiftY) ctx.translate(0, canvasShiftY);
    ctx.save();
    // Keep every flight path and pointer wake clear of the text.
    ctx.beginPath();
    for (const rect of openings) ctx.rect(rect.left, rect.top, rect.width, rect.height);
    ctx.clip();
    wake.strength = still ? 0 : wake.strength * Math.exp(-(wake.touch ? 8 : 4.5) * dt);
    const brushRate = snap ? 1 : 1 - Math.exp(-18 * dt);
    const useBloom = theme.matches && !!palette.sprites;
    const lagScale = wide ? 1 : 0.30;
    const tint = snap ? 1 : 1 - Math.exp(-3.2 * dt);
    const splashDecay = Math.exp(-2.1 * dt);
    let rCount = 0;
    let wrapScene = false;
    if (anchors.quill) {
      anchors.quill.quillDipAge = reduceMotion ? -1 : time - ink.dipStart;
      anchors.quill.quillInk = reduceMotion ? 0 : ink.charge;
    }
    let sceneArrived = 0;
    for (let i = 0; i < TOTAL; i++) {
      const dot = dots[i];
      const prevForm = dot.form;
      const change = updateDestination(dot, still, lagScale);
      const form = dot.form;
      const box = anchors[form];
      const evalT = reduceMotion ? 1.8 : (form in sceneClock ? Math.max(0, sceneClock[form]) : time - dot.departAt);
      evaluate(form, i, evalT, point, box);
      const isWave = form === "wave";
      // Keep orthographic projection on the branch so depth never balloons the right-perch
      // raven sideways relative to box.x (photo.left); dot radius still encodes depth shading.
      const perspective = isWave || form === "branch" ? 1 : 1 / (1 - point.z * 0.16);
      const x = box.x + point.x * box.half * perspective;
      const y = box.y + point.y * box.lift * perspective;
      const z = point.z * box.half;
      let onString = held && !snap && dot.onString;
      if (snap) {
        dot.x = x;
        dot.y = y;
        dot.z = z;
        dot.vx = dot.vy = dot.vz = 0;
        dot.splash = 0;
        dot.waveJoin = false;
        dot.scrollFlight = false;
        dot.releaseAt = undefined;
        dot.joinEntered = false;
        if (isWave) point.alpha = 0;
      } else if (!held) {
        applyImpulses(dot, box, x, y, change, dt);
        dot.splash *= splashDecay;
        if (tActive && !isWave && prevForm !== "wave" && dot.releaseAt === undefined) {
          disturbThread(dot, tRect, dt, change);
        }
        onString = moveParticle(dot, box, x, y, z, perspective, dt);
      }
      dot.anchorX = box.x;
      dot.anchorY = box.y;
      dot.onString = onString;
      touchOffset(dot, brushRate);
      if (!sceneReady && form === active && Math.hypot(dot.x - x, dot.y - y) < 18 && Math.hypot(dot.vx, dot.vy) < 72) {
        sceneArrived++;
      }
      if (dot.y < nextTop) nextTop = dot.y;
      if (dot.y > nextBottom) nextBottom = dot.y;
      if (!stageDot(i, dot, box, perspective, tint, useBloom)) continue;
      if (onString) wrapScene = true;
      rOrder[rCount++] = i;
    }
    if (thread.canvas && wrapScene !== lastWrapHidden) {
      lastWrapHidden = wrapScene;
      thread.canvas.style.visibility = wrapScene ? "hidden" : "";
    }
    if (!still && active in sceneClock) {
      if (!sceneReady && sceneArrived >= TOTAL * 0.82) {
        sceneReady = true;
        if (active === "branch" && !waveFormed) heroNextAt = time + BRANCH_DURATION;
      }
      if (sceneReady && dt > 0) sceneClock[active] += dt;
    }
    if (nextTop <= nextBottom) { flockTop = nextTop; flockBottom = nextBottom; }
    paintParticles(rCount, wrapScene, useBloom, tRect);
    if (thread.disturbed) {
      for (let j = 1; j < thread.count - 1; j++) {
        const off = thread.offsets[j];
        off.vx = clamp(off.vx, -40, 40);
        off.vy = clamp(off.vy, -44, 44);
        off.vz = clamp(off.vz, -38, 38);
      }
      if (thread.wakeUp) thread.wakeUp();
    }
    ctx.restore();
    if (ink.marks.length) paintInkTrail();
    recolor = false;
    snap = false;
    if (!still) schedule();
  }

  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function invalidate() {
    dirty = true;
    schedule();
  }

  function init() {
    // Use pre-sampled grids directly so CoreGraphics (Safari) and Skia (Chrome)
    // render the exact same bird silhouette, eye, sheen, and branch dot count.
    const bird = cellsToModel(rowsToCells(FALLBACK_PERCH_52), 52, 39, -0.82, 0.57);
    const mini = cellsToModel(rowsToCells(FALLBACK_MINI_36), 36, 27, -0.82, 0.57);
    for (let i = 0; i < TOTAL; i++) {
      const seed = fract(Math.sin(37.719 + (i + 1) * 91.173) * 24634.6345);
      const seed2 = fract(Math.sin(19.311 + (i + 1) * 53.791) * 31415.9265);
      dots.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, radius: 0, alpha: 0, glow: 0,
        tone: 0, caustic: 0, fade: 1, brushX: 0, brushY: 0,
        rgb: [0, 0, 0], seed, seed2,
        rate: 0.8 + 0.42 * seed, curve: 0.24 + 0.32 * seed,
        // Peel beak to tail, then let the bough follow briskly off the branch snap.
        rippleLag: bird[i] ? 0.02 + 0.34 * bird[i].along + 0.04 * seed : 0,
        lag: 1.25 * (bird[i] ? bird[i].along : i / TOTAL) + 0.42 * seed,
        departAt: 0, splash: 0
      });
    }
    evaluate = createSceneEvaluator(bird, mini);
    document.querySelector("nav#main")?.appendChild(button);
    for (const [id, form] of [["research", "pitcher"], ["blog", "quill"], ["projects", "craft"]]) {
      const section = document.getElementById(id)?.closest(".outline-2");
      const closing = section?.querySelector(".outline-text-2 > p:last-of-type");
      if (!closing) continue;
      const slot = document.createElement("span");
      slot.className = "raven-perch raven-margin";
      slot.setAttribute("aria-hidden", "true");
      closing.classList.add("raven-landing");
      closing.appendChild(slot);
      sections.push({section, slot, form});
    }
    document.documentElement.dataset.ravenLiving = "true";
    function setInkCursor(next) {
      if (ink.cursor === next) return;
      ink.cursor = next;
      document.body.style.cursor = next;
    }
    function inQuillBox(x, y) {
      const q = boxes?.anchors?.quill;
      if (!q || active !== "quill") return false;
      return x >= q.x - q.half * 0.72 && x <= q.x + q.half * 0.85
        && y >= q.y - q.lift * 0.85 && y <= q.y + q.lift * 0.65;
    }
    button.addEventListener("click", () => {
      held = !held;
      if (held) {
        ink.charge = 0;
        ink.marks.length = 0;
        setInkCursor("");
      }
      button.setAttribute("aria-pressed", String(held));
      button.title = held ? "Resume motion" : "Hold still";
      last = 0;
      schedule();
    });
    function ignoreGesture(event) {
      return held || reduced.matches || event.target.closest?.("a, button, input, textarea, select, [role='button']");
    }

    // Chrome cancels pointer events once it takes over a pan. Passive touch
    // samples keep the brush responsive without blocking page scrolling.
    let stroke;
    function brush(event) {
      const start = event.type === "touchstart";
      if (event.touches.length !== 1 || ignoreGesture(event)) {
        stroke = null;
        return;
      }
      const {identifier, clientX: x, clientY: y} = event.touches[0];
      if (start) stroke = {identifier, x, y, at: event.timeStamp};
      if (stroke?.identifier !== identifier) return;
      const dt = Math.max(0.012, (event.timeStamp - stroke.at) / 1000);
      const vx = clamp((x - stroke.x) / dt, -700, 700);
      const vy = clamp((y - stroke.y) / dt, -700, 700);
      stroke.x = x;
      stroke.y = y;
      stroke.at = event.timeStamp;
      const rect = boxes?.threadRect;
      if (rect && inside(rect, x, y)) {
        thread.brush?.(x - rect.left, y - rect.top, vx, vy);
      } else if (boxes?.openings.some(r => inside(r, x, y))) {
        Object.assign(wake, {x, y, vx, vy, touch: true, strength: 0.85});
        schedule();
      }
    }
    window.addEventListener("touchstart", brush, {passive: true});
    window.addEventListener("touchmove", brush, {passive: true});

    document.addEventListener("click", event => {
      if (ignoreGesture(event) || window.getSelection?.()?.toString()) return;
      if (!inQuillBox(event.clientX, event.clientY)) return;
      ink.dipStart = time;
      if (event.pointerType === "touch" || !canHover.matches) {
        // Touch devices play the dip, ripple, and brief violet gleam without stuck ink.
        ink.charge = 0;
        setInkCursor("");
      } else {
        ink.charge = 1;
        ink.armedAt = time + 0.25;
        ink.lastX = event.clientX;
        ink.lastY = event.clientY;
        setInkCursor("crosshair");
      }
      schedule();
    });
    window.addEventListener("pointermove", event => {
      if (held || reduced.matches || event.pointerType === "touch" || button.contains(event.target)) {
        setInkCursor("");
        return;
      }
      const dt = Math.max(0.008, (event.timeStamp - wake.timestamp) / 1000);
      wake.touch = false;
      wake.timestamp = event.timeStamp;
      wake.x = event.clientX;
      wake.y = event.clientY;
      wake.vx = clamp(event.movementX / dt, -1400, 1400);
      wake.vy = clamp(event.movementY / dt, -1400, 1400);
      wake.strength = 1;
      if (ink.charge > 0.01) {
        if (time < ink.armedAt) {
          ink.lastX = event.clientX;
          ink.lastY = event.clientY;
        } else {
          const dx = event.clientX - ink.lastX;
          const dy = event.clientY - ink.lastY;
          const dist = Math.hypot(dx, dy);
          if (dist >= 5) {
            const steps = Math.min(12, Math.floor(dist / 6.5));
            const sx = scrollX;
            const sy = scrollY;
            for (let s = 1; s <= steps; s++) {
              const u = s / steps;
              const c = Math.max(0, ink.charge - (dist * u) / 900);
              ink.marks.push({
                x: ink.lastX + dx * u + sx,
                y: ink.lastY + dy * u + sy,
                r: (1.0 + 1.2 * c) * (0.72 + 0.45 * clamp(1 - dist / 48, 0, 1)),
                born: time,
                life: 5.2,
                wet: c
              });
            }
            if (ink.marks.length > 240) ink.marks.splice(0, ink.marks.length - 240);
            ink.charge = Math.max(0, ink.charge - dist / 900);
            ink.lastX = event.clientX;
            ink.lastY = event.clientY;
            if (ink.charge <= 0.01) ink.charge = 0;
          }
        }
        setInkCursor(ink.charge > 0 ? "crosshair" : "");
      } else {
        const overLink = event.target.closest?.("a, button");
        setInkCursor(!overLink && inQuillBox(event.clientX, event.clientY) ? "pointer" : "");
      }
    });
    // A keyboard reader can visit the margin scenes even on a screen tall
    // enough to show the whole page.
    content.addEventListener("focusin", event => {
      focused = sections.find(({section}) => section.contains(event.target))?.form || "branch";
      invalidate();
    });
    new ResizeObserver(invalidate).observe(content);
    document.fonts.ready.then(invalidate);
    touchScreen.addEventListener("change", () => { resizeDirty = true; invalidate(); });
    window.addEventListener("resize", () => { resizeDirty = true; schedule(); });
    window.addEventListener("scroll", () => {
      focused = null;
      scrollDirty = true;
      schedule();
    }, {passive: true});
    document.addEventListener("visibilitychange", () => { last = 0; invalidate(); });
    reduced.addEventListener("change", () => {
      if (reduced.matches) {
        pendingMove = null;
        ink.charge = 0;
        ink.marks.length = 0;
        setInkCursor("");
      } else if (perch === "branch" && waveFormed) {
        // Reduced motion shows the static raven. Restore the completed scene.
        active = heroPhase = "wave";
      }
      snap = true;
      schedule();
    });
    theme.addEventListener("change", () => {
      palette = readPalette();
      // A new palette must not finish a paused flight.
      recolor = held;
      schedule();
    });
    measure();
    mountDividerThread();
    schedule();
  }

  // Quiet single-row dotted hairline echoing Org-mode rules between the bio and
  // links. Rests calm and monochrome-sage at idle, lifts gently beneath hovered
  // links, and elastically parts/glints when the raven dives through it on scroll.
  function mountDividerThread() {
    const host = document.querySelector(".home-thread");
    const linksWrap = document.querySelector(".home-links-wrap");
    if (!host || host.querySelector("canvas")) return;
    const threadCanvas = document.createElement("canvas");
    host.appendChild(threadCanvas);
    thread.canvas = threadCanvas;
    const tCtx = threadCanvas.getContext("2d");
    if (!tCtx) return;

    const wakeT = {x: 0, y: 0, vx: 0, vy: 0, strength: 0, ts: 0};
    const offsets = Array.from({length: MAX_NODES}, () => ({
      dx: 0, dy: 0, dz: 0, vx: 0, vy: 0, vz: 0, glint: 0, excitation: 0
    }));
    const posX = new Float32Array(MAX_NODES);
    const posY = new Float32Array(MAX_NODES);
    const vyPrev = new Float32Array(MAX_NODES);
    const vzPrev = new Float32Array(MAX_NODES);
    thread.posX = posX;
    thread.posY = posY;
    thread.offsets = offsets;

    let stringActive = false;
    let tw = 0, th = 0, tdpr = 1, tVisible = true, tFrame = 0, tLast = 0;

    function focusAt(u) {
      return thread.focusX !== null && thread.focusAmt > 0.01
        ? thread.focusAmt * Math.exp(-(((u * 2 - 1 - thread.focusX) / 0.13) ** 2))
        : 0;
    }

    // Continuous linear interpolation of the transverse wave displacement (dy, dz)
    // and local energy glint at normalized wave coordinate u in [0, 1].
    thread.sample = (u, outObj) => {
      const count = thread.count;
      if (count < 4) {
        outObj.dy = outObj.dz = outObj.glint = outObj.excitation = 0;
        return;
      }
      const s = clamp(u, 0, 1) * (count - 1);
      const i0 = Math.floor(s);
      const i1 = Math.min(count - 1, i0 + 1);
      const f = s - i0;
      const o0 = offsets[i0];
      const o1 = offsets[i1];
      outObj.dy = o0.dy + (o1.dy - o0.dy) * f - 3 * focusAt(u);
      outObj.dz = o0.dz + (o1.dz - o0.dz) * f;
      outObj.excitation = o0.excitation + (o1.excitation - o0.excitation) * f;
      outObj.glint = o0.glint + (o1.glint - o0.glint) * f;
    };

    // Localized transverse momentum transfer into the pinned wave line (respecting
    // fixed endpoints idx = 0 and idx = count - 1), launching smooth left/right packets.
    thread.inject = (u, impulseY, impulseZ, glintAdd = 0) => {
      const count = thread.count || MAX_NODES;
      if (reduced.matches || held || count < 6) return;
      const center = clamp(u, 0.02, 0.98) * (count - 1);
      const rad = 0.066 * (count - 1);
      const lo = Math.max(1, Math.floor(center - rad));
      const hi = Math.min(count - 2, Math.ceil(center + rad));
      for (let j = lo; j <= hi; j++) {
        const d = (j - center) / rad;
        if (Math.abs(d) >= 1) continue;
        const w = (1 - d * d) ** 2 * Math.sin(Math.PI * j / (count - 1));
        const off = offsets[j];
        off.vy = clamp(off.vy + impulseY * w * 12, -140, 140);
        off.vz = clamp(off.vz + impulseZ * w * 11, -120, 120);
        if (glintAdd > 0) off.glint = Math.min(1, off.glint + glintAdd * w);
      }
      stringActive = true;
      scheduleThread();
    };

    function resizeThread() {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      tw = r.width;
      th = r.height;
      tdpr = canvasScale(tw, th);
      const nextW = Math.round(tw * tdpr);
      const nextH = Math.round(th * tdpr);
      if (threadCanvas.width !== nextW || threadCanvas.height !== nextH) {
        threadCanvas.width = nextW;
        threadCanvas.height = nextH;
      }
      tCtx.setTransform(tdpr, 0, 0, tdpr, 0, 0);
      cancelAnimationFrame(tFrame);
      drawThread(performance.now());
    }

    const colMix = [0, 0, 0];

    function resetNode(o) {
      o.dx = o.dy = o.dz = o.vx = o.vy = o.vz = o.glint = o.excitation = 0;
    }

    function stepThread(dt, midY, lastIdx) {
      resetNode(offsets[0]);
      resetNode(offsets[lastIdx]);

      // Local pointer brush injects pure transverse (vy, vz) wave packets (keeping
      // longitudinal spacing uniform) that split left/right and reflect off pinned ends.
      if (wakeT.strength > 0.01) {
        const rBrush = Math.min(44, tw * 0.085);
        for (let i = 1; i < lastIdx; i++) {
          const u = i / lastIdx;
          const edgeW = Math.sin(Math.PI * u);
          const baseX = u * tw + offsets[i].dx;
          const baseY = midY + offsets[i].dy;
          const dx = baseX - wakeT.x;
          const dy = baseY - wakeT.y;
          const dist = Math.hypot(dx, dy);
          if (dist < rBrush) {
            const fall = (1 - dist / rBrush) ** 2 * edgeW;
            const imp = fall * wakeT.strength * dt;
            const inv = dist > 1 ? 1 / dist : 0;
            const crossPluck = (dy >= 0 ? 1 : -1) * Math.abs(wakeT.vx) * 0.45;
            offsets[i].vy += clamp(dy * inv * 680 + 1.85 * wakeT.vy + crossPluck, -1550, 1550) * imp;
            offsets[i].vz += clamp(0.98 * wakeT.vx - 0.68 * wakeT.vy, -1200, 1200) * imp;
            offsets[i].glint = Math.min(1, offsets[i].glint + fall * 0.24);
          }
        }
      }

      const scale2 = (lastIdx / (MAX_NODES - 1)) ** 2;
      const tension = (WAVE_SPEED * lastIdx) ** 2;
      // Kelvin-Voigt Laplacian velocity damping kills high-frequency zigzag modes
      // while leaving smooth long wave packets lively and luminous.
      const visc = 4.5 * scale2;
      const damp = 0.38;
      const maxDisp = 11.0;
      const SUB = 8;
      const h = dt / SUB;
      for (let s = 0; s < SUB; s++) {
        for (let i = 0; i <= lastIdx; i++) {
          vyPrev[i] = offsets[i].vy;
          vzPrev[i] = offsets[i].vz;
        }
        for (let i = 1; i < lastIdx; i++) {
          const o = offsets[i];
          const lapY = offsets[i - 1].dy - 2 * o.dy + offsets[i + 1].dy;
          const lapZ = offsets[i - 1].dz - 2 * o.dz + offsets[i + 1].dz;
          const lapVy = vyPrev[i - 1] - 2 * vyPrev[i] + vyPrev[i + 1];
          const lapVz = vzPrev[i - 1] - 2 * vzPrev[i] + vzPrev[i + 1];
          o.vy += (tension * lapY + visc * lapVy - damp * o.vy) * h;
          o.vz += (tension * lapZ + visc * lapVz - damp * o.vz) * h;
        }
        for (let i = 1; i < lastIdx; i++) {
          const o = offsets[i];
          const ny = o.dy + o.vy * h;
          if (Math.abs(ny) > maxDisp) {
            o.dy = Math.sign(ny) * maxDisp;
            if (Math.sign(o.vy) === Math.sign(ny)) o.vy = 0;
          } else {
            o.dy = ny;
          }
          const nz = o.dz + o.vz * h;
          if (Math.abs(nz) > maxDisp) {
            o.dz = Math.sign(nz) * maxDisp;
            if (Math.sign(o.vz) === Math.sign(nz)) o.vz = 0;
          } else {
            o.dz = nz;
          }
        }
      }

      // Propagate luminous wave energy density along with traveling packets
      // while decaying smoothly.
      const glintDecay = Math.exp(-2.1 * dt);
      for (let i = 1; i < lastIdx; i++) {
        const o = offsets[i];
        o.vx += (-38 * o.dx - 5.8 * o.vx) * dt;
        const nx = o.dx + o.vx * dt;
        if (Math.abs(nx) > 7) {
          o.dx = Math.sign(nx) * 7;
          if (Math.sign(o.vx) === Math.sign(nx)) o.vx = 0;
        } else {
          o.dx = nx;
        }
        const slopeY = (offsets[i + 1].dy - offsets[i - 1].dy) * 0.5;
        const slopeZ = (offsets[i + 1].dz - offsets[i - 1].dz) * 0.5;
        // Local wave energy per unit mass is (v² + c² |slope|²) / 2.
        // Its square root drives the tracers. Only the light has an afterglow.
        const speed2 = o.vy ** 2 + o.vz ** 2;
        const strain2 = tension * (slopeY ** 2 + slopeZ ** 2);
        o.excitation = Math.min(1, Math.sqrt(speed2 + strain2) / 90);
        o.glint = Math.max(o.glint * glintDecay, o.excitation);
      }
    }

    function paintThread(count, midY) {
      const dark = theme.matches;
      const restColor = dark ? palette.sea[3] : palette.colors[1];
      const nearColor = dark ? palette.sea[1] : palette.colors[4];
      const farColor = dark ? palette.sea[4] : palette.colors[3];
      const glintColor = dark ? palette.sea[0] : palette.colors[0];
      const linkTint = palette.linkTints[thread.focusKind] || palette.colors[4];
      const threadBloom = dark && palette.sprites;
      let maxEnergy = 0;
      tCtx.clearRect(0, 0, tw, th);
      const tDots = [];

      for (let idx = 0; idx < count; idx++) {
        const u = idx / (count - 1);
        // Keep the resting single wave clearest over the central link column while
        // pinning both endpoints at u = 0, 1 so reflected packets light them up.
        const sinU = Math.sin(Math.PI * u);
        const edge = sinU ** 1.75;
        const waveReach = sinU ** 0.55;
        const focusBell = focusAt(u);
        const off = offsets[idx];
        const energy = Math.abs(off.dy) + Math.abs(off.dz) + Math.abs(off.dx)
          + (Math.abs(off.vy) + Math.abs(off.vz)) * 0.03 + off.glint;
        if (energy > maxEnergy) maxEnergy = energy;

        const px = u * tw + off.dx;
        const py = midY - 3.0 * focusBell + off.dy;
        posX[idx] = px;
        posY[idx] = py;

        const amp = Math.hypot(off.dy, off.dz);
        const vib = smoothstep(0.16, 4.4, amp) * waveReach;
        const zNorm = clamp(off.dz / 6.0, -1, 1);
        const localGlint = off.glint * waveReach;
        const nearBoost = Math.max(0, zNorm) * vib;
        const farBoost = Math.max(0, -zNorm) * vib;
        const glow = clamp(Math.max(localGlint, nearBoost * 0.72), 0, 1);

        const depthScale = 1 + 0.26 * zNorm * vib;
        const rad = Math.max(
          0.70,
          (1.02 + 0.46 * Math.max(edge, vib * 0.85)) * depthScale * (1 + 0.34 * localGlint + 0.14 * focusBell)
        );
        const alpha = clamp(
          (dark ? 0.58 : 0.78) * (0.04 + 0.96 * edge) * (1 - 0.18 * farBoost)
          + glow * 0.44
          + vib * 0.22
          + focusBell * 0.28,
          0,
          1
        );

        for (let ch = 0; ch < 3; ch++) {
          let c = restColor[ch];
          if (focusBell > 0.01) c += (linkTint[ch] - c) * focusBell * 0.74;
          if (vib > 0.005) {
            const polCol = zNorm >= 0
              ? restColor[ch] + (nearColor[ch] - restColor[ch]) * (0.35 + 0.65 * zNorm)
              : restColor[ch] + (farColor[ch] - restColor[ch]) * (0.32 + 0.68 * (-zNorm));
            c += (polCol - c) * vib * 0.90;
          }
          if (localGlint > 0.01) c += (glintColor[ch] - c) * localGlint * 0.85;
          colMix[ch] = Math.round(clamp(c, 0, 255));
        }
        const rgbStr = "rgb(" + colMix[0] + "," + colMix[1] + "," + colMix[2] + ")";
        tDots.push({ px, py, rad, alpha, glow: Math.max(glow, focusBell * 0.55), rgbStr, isEmail: thread.focusKind === "email" && focusBell > 0.2 });
      }
      if (threadBloom) {
        const sp = palette.sprites;
        for (let k = 0; k < tDots.length; k++) {
          const d = tDots[k];
          if (d.glow <= 0.05) continue;
          const haloR = d.rad * 4.6;
          tCtx.globalAlpha = clamp(d.alpha * d.glow * 0.28, 0, 1);
          tCtx.drawImage(d.isEmail ? sp.water : sp.sea[1], d.px - haloR, d.py - haloR, haloR * 2, haloR * 2);
        }
      }
      for (let k = 0; k < tDots.length; k++) {
        const d = tDots[k];
        tCtx.globalAlpha = d.alpha;
        tCtx.fillStyle = d.rgbStr;
        tCtx.beginPath();
        tCtx.arc(d.px, d.py, d.rad, 0, Math.PI * 2);
        tCtx.fill();
      }

      tCtx.globalAlpha = 1;
      return maxEnergy;
    }

    function drawThread(now) {
      tFrame = 0;
      if (!tw || !th || document.hidden) return;
      const still = reduced.matches || held;
      const dt = tLast && !still ? clamp((now - tLast) / 1000, 0, 0.05) : 0;
      tLast = now;
      wakeT.strength *= Math.exp(-5.2 * dt);

      const focusGoal = thread.focusX !== null && !reduced.matches ? 1 : 0;
      thread.focusAmt += (focusGoal - thread.focusAmt) * (reduced.matches ? 1 : 1 - Math.exp(-7 * dt));

      const count = nodeCount(tw);
      thread.count = count;
      const midY = th * 0.5;

      // Coupled 1D wave line with 2D transverse displacement (dy, dz) and pinned
      // endpoints at idx = 0 and idx = count - 1.
      if (!still && dt > 0) {
        stepThread(dt, midY, count - 1);
      } else if (reduced.matches) {
        for (let i = 0; i < count; i++) {
          resetNode(offsets[i]);
        }
      }

      const maxEnergy = paintThread(count, midY);
      stringActive = maxEnergy > 0.025 || wakeT.strength > 0.01
        || Math.abs(focusGoal - thread.focusAmt) > 0.005;
      if (!still && stringActive) tFrame = requestAnimationFrame(drawThread);
    }

    function scheduleThread() {
      if (!tFrame && (tVisible || stringActive) && !document.hidden) {
        tFrame = requestAnimationFrame(drawThread);
      }
    }
    thread.wakeUp = scheduleThread;

    // Hovering CV / Email / GitHub gently lifts the hairline beneath that link and turns the bird's gaze.
    if (linksWrap) {
      for (const [selector, kind] of [
        [".home-link--cv", "cv"],
        [".home-link--email", "email"],
        [".home-link--github", "github"]
      ]) {
        const el = linksWrap.querySelector(selector);
        if (!el) continue;
        const setFocus = () => {
          const br = host.getBoundingClientRect();
          const er = el.getBoundingClientRect();
          if (br.width > 0) {
            const linkCenter = (er.left + er.right) * 0.5;
            thread.focusX = clamp((linkCenter - br.left) / (br.width * 0.5) - 1, -0.92, 0.92);
          }
          thread.focusKind = kind;
          scheduleThread();
          schedule();
        };
        const clearFocus = () => {
          if (thread.focusKind === kind) {
            thread.focusX = null;
            thread.focusKind = "";
            scheduleThread();
            schedule();
          }
        };
        el.addEventListener("pointerenter", event => {
          if (event.pointerType === "touch" || reduced.matches) return;
          setFocus();
        });
        el.addEventListener("pointerleave", clearFocus);
        el.addEventListener("focus", () => { if (!reduced.matches) setFocus(); });
        el.addEventListener("blur", clearFocus);
      }
    }

    thread.brush = (x, y, vx, vy) => {
      Object.assign(wakeT, {x, y, vx, vy, strength: 1});
      scheduleThread();
    };
    host.addEventListener("pointermove", event => {
      if (held || reduced.matches) return;
      const rect = host.getBoundingClientRect();
      const nx = event.clientX - rect.left;
      const ny = event.clientY - rect.top;
      const elapsed = wakeT.ts > 0 ? (event.timeStamp - wakeT.ts) / 1000 : 1;
      const dtMove = Math.max(0.008, elapsed);
      const moveX = event.movementX || (elapsed < 0.14 ? nx - wakeT.x : 0);
      const moveY = event.movementY || (elapsed < 0.14 ? ny - wakeT.y : 0);
      wakeT.ts = event.timeStamp;
      const vx = clamp(moveX / dtMove, -750, 750);
      const vy = clamp(moveY / dtMove, -750, 750);
      thread.brush(nx, ny, vx, vy);
    });
    host.addEventListener("pointerdown", event => {
      if (held || reduced.matches) return;
      const rect = host.getBoundingClientRect();
      const nx = event.clientX - rect.left;
      const ny = event.clientY - rect.top;
      wakeT.x = nx;
      wakeT.y = ny;
      wakeT.ts = event.timeStamp;
      if (rect.width > 0) thread.inject(nx / rect.width, 4.2, 2.1, 0.85);
    });
    host.addEventListener("pointerleave", () => {
      wakeT.strength *= 0.25;
      wakeT.ts = 0;
    });
    const endTouch = () => { wakeT.ts = 0; };
    host.addEventListener("pointerup", endTouch);
    host.addEventListener("pointercancel", endTouch);
    if (window.IntersectionObserver) {
      new IntersectionObserver(([entry]) => {
        tVisible = entry.isIntersecting;
        tLast = 0;
        if (tVisible) scheduleThread();
        else {
          wakeT.strength = 0;
          // Let an offscreen pulse dissipate before the next visit.
          if (!stringActive) { cancelAnimationFrame(tFrame); tFrame = 0; }
        }
      }).observe(host);
    }
    if (window.ResizeObserver) new ResizeObserver(resizeThread).observe(host);
    button.addEventListener("click", () => { tLast = 0; scheduleThread(); });
    document.addEventListener("visibilitychange", () => { tLast = 0; scheduleThread(); });
    reduced.addEventListener("change", () => { tLast = 0; scheduleThread(); });
    theme.addEventListener("change", () => { tLast = 0; scheduleThread(); });
    resizeThread();
  }

  init();
})();
