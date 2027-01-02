/* The homepage raven and its wave divider. */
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

  /* Dot grid sampled from the site’s raven silhouette. */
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
    /* 0:deep, 1:mid, 2:light, 3:foam, 4:water, 5:rose, 6:bark, 7:violet */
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

  function createSceneEvaluator(perchModel) {
    const pLen = perchModel.length;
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

    // Articulate the head at the neck and leave the feet on the perch.
    function bird(d, scale, time, tilt, out) {
      const turn = tilt * d.head;
      const neckX = d.nx - 0.44;
      const neckY = d.ny + 0.28;
      const breath = 0.011 * Math.sin(1.15 * time) * (1 - smoothstep(0, 0.40, d.ny));
      const tail = smoothstep(0.25, 0.94, -d.nx);
      const sway = 0.032 * tail * Math.sin(0.82 * time - 1.8 * tail);
      const shine = Math.exp(-(((d.along - 1.6 * fract(time / 13) + 0.25) * 7) ** 2));
      out.x = scale * (0.44 + neckX * Math.cos(turn) - neckY * Math.sin(turn) + breath * d.nx);
      out.y = scale * (-0.28 + neckX * Math.sin(turn) + neckY * Math.cos(turn) - breath + sway);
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
          bird(d, scale, t, tilt, target);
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
      if (form === "wave") evaluateWave(i, out, box);
      else evaluateBranch(i, t, out, box);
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
  const dots = [];
  const wake = {x: 0, y: 0, vx: 0, vy: 0, strength: 0, touch: false, timestamp: 0};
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
  let evaluate, width, height, renderScale, boxes;
  let last = 0, time = 0, frame = 0;
  let branchAge = INITIAL_BRANCH_AGE, opening = false;
  let waveStart = null, waveSweepAt = null, waveJoinFront = 1;
  let dirty = true, held = false, snap = true, recolor = false;
  let heroVisible = true, lastWrapHidden = false, linkLook = 0;

  // The first pluck releases the dots from right to left onto the branch.
  function startOpening() {
    opening = true;
    branchAge = 0;
    const source = boxes.anchors.wave;
    for (const dot of dots) {
      dot.form = "branch";
      dot.x = source.x + (dot.nodeU * 2 - 1) * source.half;
      dot.y = source.y;
      dot.radius = source.grain;
      dot.rgb = [...palette.colors[2]];
      // Delay the outer fork so it lands with its shoot.
      dot.releaseAt = time + (1 - dot.nodeU + (dot.tipLag || 0)) / WAVE_SPEED;
      dot.departAt = time;
    }
    thread.inject?.(0.88, -4, 2, 0.55);
    snap = false;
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

  function inside(rect, x, y, pad = 0) {
    return y >= rect.top - pad && y <= rect.top + rect.height + pad &&
      x >= rect.left - pad && x <= rect.left + rect.width + pad;
  }

  // The canvas scrolls with the page and ends at the divider. Keep all
  // particle and pointer positions in document coordinates.
  function measureGeometry() {
    const nextWidth = document.documentElement.clientWidth;
    if (nextWidth !== width) snap = true;
    width = nextWidth;
    const sy = scrollY;
    const photo = portrait.getBoundingClientRect();
    const name = heading.getBoundingClientRect();
    const nav = document.querySelector("nav#main")?.getBoundingClientRect();
    const column = content.getBoundingClientRect();
    const tr = threadBand?.getBoundingClientRect();
    const homeLinks = document.querySelector(".home-links")?.getBoundingClientRect();
    const wide = matchMedia("(min-width: 62rem)").matches;
    const half = clamp((photo.left - 10) / 2.33, 1, photo.width / 2);
    const portraitR = photo.width / (2 * half);
    const branch = {
      x: photo.left, y: photo.bottom + sy,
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
    const hasSkyway = width - column.right >= 18;
    const corridor = {
      left: bioLeft,
      right: bioRight,
      top: bioTop - 6 + sy,
      colRight: column.right,
      hasSkyway,
      underRimY: Math.min(bioTop - 16, Math.max(photo.bottom + 8, (photo.bottom + bioTop - 6) * 0.5)) + sy,
      photoCx: photo.left + photo.width * 0.5,
      photoCy: photo.top + photo.height * 0.5 + sy,
      photoR: photo.width * 0.5 + 8
    };
    // Guide the opening flight around the right edge of the text.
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
      y: waveY + sy,
      half: spread,
      lift: Math.max(1, Math.min(17, (tr?.height || 40) * 0.36, (waveY - tideTop) * 0.7, (tideBottom - waveY) * 0.7)),
      turns: clamp(spread / 91, 2.1, 3.6),
      grain: clamp(spread / 215, 1.22, 1.42)
    };
    // One sample per strand per interior core bead, independent of screen
    // width. Keep the other particles simulated for the full raven silhouette.
    if (boxes?.anchors.wave.half !== spread) {
      const interior = nodeCount(2 * spread) - 2;
      for (const dot of dots) {
        const station = Math.floor((dot.column + 0.5) * interior / COLUMNS);
        dot.nodeU = (station + 1) / (interior + 1);
        dot.tracer = dot.column === Math.floor((station + 0.5) * COLUMNS / interior);
      }
    }
    const anchors = {branch, wave};
    const top = nav ? nav.bottom + 2 : photo.top - 24;
    const openings = [
      {left: 0, top: top + sy, width, height: Math.max(0, bioTop - 6 - top)}
    ];
    // Keep the entire text block clear, including gaps between lines.
    const bioBandStart = bioTop - 6;
    const bioBandEnd = Math.min(tideTop, bioBottom + 6);
    if (bioBandEnd > bioBandStart) {
      openings.push(
        {left: 0, top: bioBandStart + sy, width: Math.max(0, corridor.left - bioPad), height: bioBandEnd - bioBandStart},
        {left: corridor.right + bioPad, top: bioBandStart + sy, width: Math.max(0, width - (corridor.right + bioPad)), height: bioBandEnd - bioBandStart}
      );
    }
    if (tideTop > bioBandEnd) {
      openings.push({left: 0, top: bioBandEnd + sy, width, height: tideTop - bioBandEnd});
    }
    openings.push({left: 0, top: tideTop + sy, width, height: Math.max(0, tideBottom - tideTop)});
    const threadRect = tr ? {left: tr.left, top: tr.top + sy, width: tr.width, height: tr.height} : null;
    boxes = {anchors, wide, openings, threadRect, corridor, skyway};

    height = Math.ceil(tideBottom + sy);
    renderScale = canvasScale(width, height);
    const pixelsX = Math.round(width * renderScale);
    const pixelsY = Math.round(height * renderScale);
    if (canvas.width !== pixelsX || canvas.height !== pixelsY) {
      canvas.width = pixelsX;
      canvas.height = pixelsY;
      canvas.style.height = height + "px";
    }
    dirty = false;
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
  const branchSpring = {pull: 2.25, damping: 0.92};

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

  function updateScene(dt, still) {
    if (!dots[0].form && !still && scrollY <= 8) startOpening();
    if (snap) {
      opening = false;
      if (waveStart !== null) waveJoinFront = 0;
    }
    thread.disturbed = false;
    if (!still && waveStart === null && branchAge >= BRANCH_DURATION) waveStart = time;
    // Start the sweep when half the returning dots have reached the string.
    if (!still && waveStart !== null && waveJoinFront > 0) {
      if (waveSweepAt === null) {
        const arrived = dots.reduce((n, d) => n + (d.joinEntered ? 1 : 0), 0);
        if (arrived >= TOTAL * 0.5) waveSweepAt = time;
      }
      if (waveSweepAt !== null) waveJoinFront = Math.max(0, 1 - WAVE_SPEED * (time - waveSweepAt));
    }
    const lookGoal = thread.focusX !== null ? 0.11 + 0.09 * thread.focusX : 0;
    linkLook += (lookGoal - linkLook) * (still ? 1 : 1 - Math.exp(-5 * dt));
    boxes.anchors.branch.linkLook = linkLook;
  }

  function updateDestination(dot, still) {
    if (snap) {
      dot.form = waveStart !== null && !reduced.matches ? "wave" : "branch";
      return;
    }
    if (still || waveStart === null || dot.form === "wave") return;
    const departAt = waveStart + dot.rippleLag;
    if (time < departAt) return;
    dot.form = "wave";
    dot.departAt = departAt;
    dot.releaseAt = undefined;
    dot.waveJoin = true;
    dot.joinEntered = false;
    dot.joinRide = 1;
    dot.joinVelocity = 0;
    dot.coupled = false;
    dot.vx += 90 + 45 * dot.curve;
    dot.vy += 10 * dot.curve - 14;
  }

  function applyImpulses(dot, box, dt) {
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
    const pSafe = corridor.photoR + (dot.waveJoin || dot.releaseAt !== undefined ? 4 : 1);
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
    } else {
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
    }
  }

  function guideOpening(dot, flow, flightAge) {
    const {wave} = boxes.anchors;
    const {x, y} = flow;
    const {gutter, skyMin, laneLo, laneHi} = boxes.skyway;
    const laneSpan = Math.min(52, Math.max(0, laneHi - laneLo));
    const baseMarginX = laneLo + laneSpan * dot.seed;
    if (Math.abs(dot.y - y) <= 28) dot.flightEntered = true;
    const waveSway = gutter >= 60 && !dot.flightEntered
      ? 9 * Math.sin(flightAge * 3.1 + dot.curve * 4.2 + dot.seed * 6.28)
      : 0;
    const laneMargin = clamp(baseMarginX + waveSway, laneLo, laneHi);
    if (!dot.flightEntered) {
      flow.x = laneMargin;
      if (dot.x < skyMin) {
        const phase = orbitPhase(dot, wave, dot.nodeU);
        flow.y = wave.y + 0.67 * wave.lift * Math.sin(phase);
        flow.z = 0.67 * wave.lift * Math.cos(phase);
      }
      flow.spring = {pull: 5.4, damping: 0.90};
    } else if (dot.x >= skyMin - 2 && Math.abs(dot.y - y) > 48) {
      flow.x = Math.max(flow.x, laneMargin * 0.5 + flow.x * 0.5);
    }
    // Subtle 3D weaving depth & sheen while gliding through the right-margin skyway.
    const sArc = Math.sin(Math.PI * clamp(flightAge / 1.8, 0, 1));
    flow.z += 14 * Math.sin(flightAge * 2.8 + dot.seed * 6.28) * sArc;
    point.shine = Math.max(point.shine, 0.14 * sArc);
    if (dot.flightEntered && Math.hypot(dot.x - x, dot.y - y) < 8 && Math.hypot(dot.vx, dot.vy) < 24) {
      dot.releaseAt = undefined;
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

  function moveParticle(dot, box, x, y, z, dt) {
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
    } else if (dot.waveJoin) {
      guideArrival(dot, box, flow, flightAge, dt);
      onString = dot.joinEntered;
    } else if (isWave) {
      onString = true;
    } else if (dot.releaseAt !== undefined && corridor.hasSkyway) {
      guideOpening(dot, flow, flightAge);
      if (dot.releaseAt !== undefined && flow.spring) {
        // Ease from the poised coil into full skyway cruising speed.
        const launch = smoothstep(0, 0.48, time - (dot.releaseAt + releaseHold));
        flow.spring = {pull: 2.8 + 2.6 * launch, damping: 0.93 - 0.03 * launch};
      }
    } else {
      dot.releaseAt = undefined;
    }
    if (isWave && onString) {
      settleOnString(dot, box, flow, x);
    }
    if (onString) {
      flow.x += point.x;
      point.size = anchors.wave.grain / box.grain;
      flow.spring = stringSpring;
    } else if (dot.releaseAt !== undefined || dot.waveJoin) {
      // Resolve more beads as the stream opens into a scene. Keep a
      // stable subset in the narrow skyway so the flight stays dotted.
      const assemble = dot.releaseAt !== undefined ? 1 - smoothstep(8, 70, Math.hypot(dot.x - x, dot.y - y)) : 0;
      const visible = dot.seed2 < clamp((width - corridor.colRight) / 470, 0.17, 0.36);
      const grain = anchors.wave.grain / box.grain;
      const alpha = visible ? 0.76 : 0;
      point.size = grain + (point.size - grain) * assemble;
      point.alpha = alpha + (point.alpha - alpha) * assemble;
      if (!isWave) point.tone = 2.5 + (point.tone - 2.5) * assemble;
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
      advance(dot, flow.x, flow.y, flow.z, dt, detail ? detailSprings[point.wink] : branchSpring);
    }
    if (dot.waveJoin || !isWave) deflectPortrait(dot, corridor);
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

  function stageDot(i, dot, box, tint, useBloom) {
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
    // Keep the current appearance on pause, including mid-flight shading.
    const heldFrame = held && !snap;
    const inkRate = snap || recolor ? 1 : tint;
    const useTide = isWave || onString;
    const colors = useTide ? palette.tide : palette.colors;
    const highlight = useTide ? colors[4] : palette.colors[3];
    if (!heldFrame) {
      dot.tone = clamp(point.tone, 0, colors.length - 1);
      dot.caustic = useTide ? point.caustic : 0;
      dot.fade = point.fade;
      dot.shine = point.shine;
      dot.radius += (point.size * box.grain - dot.radius) * inkRate;
      dot.alpha += (point.alpha - dot.alpha) * inkRate;
    }
    const {tone, caustic, fade, shine} = dot;
    if (!heldFrame || recolor) {
      const low = Math.floor(tone);
      const high = Math.ceil(tone);
      const fraction = tone - low;
      for (let channel = 0; channel < 3; channel++) {
        const base = colors[low][channel];
        let ink = base + (colors[high][channel] - base) * fraction;
        if (caustic > 0.005) ink += (palette.causticColor[channel] - ink) * caustic;
        let light = ink + (highlight[channel] - ink) * shine;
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
          targetGlow = clamp(shine * 0.72, 0, 1);
        }
        if (dot.releaseAt !== undefined && !onString) targetGlow = Math.min(targetGlow, 0.18);
        dot.glow += (targetGlow - dot.glow) * inkRate;
      } else {
        dot.glow = 0;
      }
    }
    if (!wide && !openings.some(rect => inside(rect, dot.x, dot.y, 6))) return false;
    const alpha = clamp(dot.alpha * fade * (1 + depth * 0.28), 0, 1);
    if (alpha < 0.004) return false;
    const depthScale = isWave || dot.releaseAt !== undefined ? 0.11 : 0.32;
    const radius = Math.max(0.25, dot.radius * (1 + depthScale * depth));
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
      } else if (!useTide && tone > 3.5 && tone < 4.5) {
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
    if (reduceMotion) snap = true;
    if (dirty) measureGeometry();
    updateScene(dt, still);
    const {anchors, openings, threadRect: tRect} = boxes;
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    // Keep every flight path and pointer wake clear of the text.
    ctx.beginPath();
    for (const rect of openings) ctx.rect(rect.left, rect.top, rect.width, rect.height);
    ctx.clip();
    wake.strength = still ? 0 : wake.strength * Math.exp(-(wake.touch ? 8 : 4.5) * dt);
    const brushRate = snap ? 1 : 1 - Math.exp(-18 * dt);
    const useBloom = theme.matches && !!palette.sprites;
    const tint = snap ? 1 : 1 - Math.exp(-3.2 * dt);
    let rCount = 0;
    let wrapScene = false;
    let arrived = 0;
    const evalT = reduceMotion ? 1.8 : branchAge;
    for (let i = 0; i < TOTAL; i++) {
      const dot = dots[i];
      updateDestination(dot, still);
      const form = dot.form;
      const box = anchors[form];
      evaluate(form, i, evalT, point, box);
      const isWave = form === "wave";
      const x = box.x + point.x * box.half;
      const y = box.y + point.y * box.lift;
      const z = point.z * box.half;
      let onString = held && !snap && dot.onString;
      if (snap) {
        dot.x = x;
        dot.y = y;
        dot.z = z;
        dot.vx = dot.vy = dot.vz = 0;
        dot.waveJoin = false;
        dot.releaseAt = undefined;
        dot.joinEntered = false;
        if (isWave) point.alpha = 0;
      } else if (!held) {
        applyImpulses(dot, box, dt);
        onString = moveParticle(dot, box, x, y, z, dt);
      }
      dot.onString = onString;
      touchOffset(dot, brushRate);
      if (opening && Math.hypot(dot.x - x, dot.y - y) < 18 && Math.hypot(dot.vx, dot.vy) < 72) {
        arrived++;
      }
      if (!stageDot(i, dot, box, tint, useBloom)) continue;
      if (onString) wrapScene = true;
      rOrder[rCount++] = i;
    }
    if (thread.canvas && wrapScene !== lastWrapHidden) {
      lastWrapHidden = wrapScene;
      thread.canvas.style.visibility = wrapScene ? "hidden" : "";
    }
    if (opening && arrived >= TOTAL * 0.82) opening = false;
    if (!still && !opening && waveStart === null) branchAge += dt;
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
    recolor = false;
    snap = false;
    if (!still && heroVisible) schedule();
  }

  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function invalidate() {
    dirty = true;
    schedule();
  }

  function init() {
    // Use the pre-sampled grid directly so CoreGraphics (Safari) and Skia (Chrome)
    // render the exact same bird silhouette, eye, sheen, and branch dot count.
    const bird = cellsToModel(rowsToCells(FALLBACK_PERCH_52), 52, 39, -0.82, 0.57);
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
        departAt: 0
      });
    }
    evaluate = createSceneEvaluator(bird);
    document.querySelector("nav#main")?.appendChild(button);
    document.documentElement.dataset.ravenLiving = "true";
    button.addEventListener("click", () => {
      held = !held;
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
      const {identifier, clientX: x, pageY: y} = event.touches[0];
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

    window.addEventListener("pointermove", event => {
      if (held || reduced.matches || event.pointerType === "touch" || button.contains(event.target)) return;
      const dt = Math.max(0.008, (event.timeStamp - wake.timestamp) / 1000);
      wake.touch = false;
      wake.timestamp = event.timeStamp;
      wake.x = event.clientX;
      wake.y = event.pageY;
      wake.vx = clamp(event.movementX / dt, -1400, 1400);
      wake.vy = clamp(event.movementY / dt, -1400, 1400);
      wake.strength = 1;
    });
    new ResizeObserver(invalidate).observe(content);
    document.fonts.ready.then(invalidate);
    window.addEventListener("resize", invalidate);
    if (window.IntersectionObserver) {
      new IntersectionObserver(([entry]) => {
        heroVisible = entry.isIntersecting;
        last = 0;
        if (heroVisible) schedule();
      }).observe(canvas);
    }
    document.addEventListener("visibilitychange", () => { last = 0; invalidate(); });
    reduced.addEventListener("change", () => {
      snap = true;
      schedule();
    });
    theme.addEventListener("change", () => {
      palette = readPalette();
      // A new palette must not finish a paused flight.
      recolor = held;
      schedule();
    });
    mountDividerThread();
    schedule();
  }

  // The dotted divider responds to the raven, pointer and link focus.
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
    const vyPrev = new Float32Array(MAX_NODES);
    const vzPrev = new Float32Array(MAX_NODES);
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
