/* Living dot-matrix raven companion for xguo.info.
 * Pure vanilla HTML5 2D <canvas> + requestAnimationFrame (zero libraries).
 *
 * Samples static/raven.svg and static/raven-soar.svg via an offscreen 2D canvas,
 * conserves 780 dots across six site-storyline scenes, flies between perches as
 * you scroll or switch tabs, responds to cursor wake and clicks, and includes
 * keyboard Easter eggs ("raven", "nevermore", "quantum", "xiyuan").
 */
(function () {
  "use strict";

  var TOTAL = 780;

  var SCENE_ORDER = ["branch", "soar", "quantum", "pitcher", "imaging", "craft"];
  var SCENE_CAPTIONS = {
    branch: "Perched · Charlottesville",
    soar: "In flight",
    quantum: "Huginn & Muninn · |Φ⁺⟩ parity",
    pitcher: "希源 · pebble by pebble",
    imaging: "Stokes cone · 81 bands",
    craft: "difi · main..HEAD"
  };

  /* Exact fallback grids matching static/raven.svg (60x45 & 36x27) and
   * static/raven-soar.svg (60x45) in case file:// blocks getImageData. */
  var FALLBACK_PERCH_60 = [
    "", "", "",
    "..............................................######",
    "............................................##########",
    "...........................................##############",
    "..........................................#######.#########",
    ".........................................################",
    "........................................#############",
    "......................................#############",
    "....................................##############",
    ".................................#################",
    "...............................###################",
    "..............................####################",
    "............................#####################",
    "...........................#########ooo##########",
    ".........................#########oooooo#########",
    "......................##########oooooooo########",
    "....................##########ooooooooo#########",
    "...................##########ooooooooo#########",
    "..................#########oooooooooo#########",
    ".................########oooooooooo##########",
    "...............#########ooooooooo###########",
    ".............#########ooooooooo############",
    "...........##########ooooooo##############",
    ".........##########ooooo#################",
    ".......################################",
    "......################################",
    ".....###########.............########",
    "....#########................#######",
    "....########.................######",
    "..########...................######",
    "..######.....................#####",
    ".............................#####",
    "...............................####",
    "................................####",
    ".................................####",
    ".................................######",
    "................................#######",
    "....................................####",
    "......................................####",
    "........................................###",
    "", "", ""
  ];

  var FALLBACK_MINI_36 = [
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

  var FALLBACK_SOAR_60 = [
    "", "", "", "", "",
    ".........#....###",
    "..........##########",
    ".......################",
    ".........#################",
    "......######################",
    "........####################",
    ".........####################",
    ".......#######.###############........##",
    "................###############....####",
    "...............#################.#####",
    "................ooo###################",
    ".................ooooo###############",
    "..................oooooo#############",
    "...................oooooooo###########",
    "....................#oooooooo###########",
    ".....................#ooooooooo############",
    ".......................#ooooooooo###########",
    "..........................ooooooooo##########",
    "..........................#ooooooooo##########",
    "..........................###ooooooooo#########",
    ".........................######oooooooo#########",
    ".......................##########ooooooo#########",
    "......................########..###ooooooo#######",
    ".....................########....####oooooo#######",
    "....................#########.....######oooo#######",
    "....................#########.......#######oo#######",
    "....................#########.........##############",
    ".....................#######............###########",
    ".....................#######...............#########",
    ".......................####.................########",
    "............................................#########",
    "............................................#########",
    ".............................................#####.#",
    ".............................................###.#.##",
    "...............................................#.##",
    "...............................................#",
    "", "", "", ""
  ];

  /* Discover site root URL from script src (.../resources/js/raven.js -> .../) */
  var scriptEl = document.currentScript || document.querySelector('script[src*="resources/js/raven.js"]');
  var ROOT_URL = ".";
  if (scriptEl && scriptEl.src) {
    ROOT_URL = scriptEl.src.replace(/\/resources\/js\/raven\.js(?:\?.*)?$/, "");
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function fract(v) {
    return v - Math.floor(v);
  }

  function smoothstep(e0, e1, x) {
    var t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function parseHex(hex, fallback) {
    var s = (hex || "").trim().replace(/^#/, "");
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    if (s.length !== 6) return fallback;
    var n = parseInt(s, 16);
    return isNaN(n) ? fallback : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  /* Exact analytical step for an underdamped harmonic oscillator */
  function stepSpring(offset, speed, omega, zeta, dt, out) {
    var decay = omega * zeta;
    var wd = omega * Math.sqrt(Math.max(1e-4, 1 - zeta * zeta));
    var e = Math.exp(-decay * dt);
    var c = Math.cos(wd * dt);
    var s = Math.sin(wd * dt);
    var b = (speed + decay * offset) / wd;
    out.offset = e * (offset * c + b * s);
    out.speed = e * (speed * c - (wd * offset + decay * b) * s);
  }

  function computeDepthMap(cells) {
    var active = new Set();
    for (var i = 0; i < cells.length; i++) {
      active.add(cells[i].gx + "," + cells[i].gy);
    }
    var depth = new Map();
    var frontier = active;
    for (var d = 0; frontier.size > 0; d++) {
      var next = new Set();
      frontier.forEach(function (key) {
        var p = key.split(",");
        var x = +p[0];
        var y = +p[1];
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
      });
      frontier = next;
    }
    return depth;
  }

  function cellsToModel(cells, cols, rows, axisX, axisY) {
    var depthMap = computeDepthMap(cells);
    var halfC = cols / 2;
    var halfR = rows / 2;
    var aspect = rows / cols;
    var list = [];

    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      var nx = ((c.gx + 0.5) / halfC) - 1;
      var ny = (((c.gy + 0.5) / halfR) - 1) * aspect;
      var dp = Math.min(depthMap.get(c.gx + "," + c.gy) || 0, 5) / 5;
      var proj = (nx - 0.85) * axisX + (ny + 0.56) * axisY;
      var along = clamp(proj / 1.95, 0, 1);
      list.push({
        nx: nx,
        ny: ny,
        sheen: c.sheen,
        depth: dp,
        along: along,
        baseTone: c.sheen
          ? 2.5 + 0.35 * dp
          : clamp(1.72 - 0.82 * (ny / aspect) - 0.5 * dp + 0.36 * nx, 0.06, 2.05)
      });
    }
    list.sort(function (a, b) { return a.along - b.along; });
    return list;
  }

  function sampleCanvasGrid(img, cols, rows, eyeSkipX, eyeSkipY) {
    var off = document.createElement("canvas");
    off.width = cols;
    off.height = rows;
    var ctx = off.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.clearRect(0, 0, cols, rows);
    ctx.drawImage(img, 0, 0, cols, rows);
    var data = ctx.getImageData(0, 0, cols, rows).data;
    var cells = [];
    for (var gy = 0; gy < rows; gy++) {
      for (var gx = 0; gx < cols; gx++) {
        if (gx === eyeSkipX && gy === eyeSkipY) continue;
        var idx = (gy * cols + gx) * 4;
        if (data[idx + 3] >= 112) {
          var lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          cells.push({ gx: gx, gy: gy, sheen: lum > 95 });
        }
      }
    }
    return cells.length > 80 ? cells : null;
  }

  function rowsToCells(rowsArr) {
    var cells = [];
    for (var gy = 0; gy < rowsArr.length; gy++) {
      var r = rowsArr[gy];
      for (var gx = 0; gx < r.length; gx++) {
        var ch = r.charAt(gx);
        if (ch === "#" || ch === "o") {
          cells.push({ gx: gx, gy: gy, sheen: ch === "o" });
        }
      }
    }
    return cells;
  }

  function loadImage(url) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.decoding = "async";
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = url;
    });
  }

  /* Deterministic per-dot seed & flight ordering */
  var SEEDS = Float32Array.from({ length: TOTAL }, function (_, i) {
    return fract(24634.6345 * Math.sin(91.173 * (i + 1) + 37.719));
  });

  function branchY(u) {
    return 0.425 - 0.055 * Math.sin(2.4 * (u + 0.35)) + 0.03 * u;
  }

  /* Classical slender wellspring amphora profile r(y) for y in [-0.26, +0.52] */
  function vesselRadius(y) {
    var u = clamp((y + 0.26) / 0.78, 0, 1);
    if (u < 0.12) {
      return 0.135 - 0.045 * Math.sin((u / 0.12) * Math.PI * 0.5);
    }
    if (u < 0.26) {
      var s1 = (u - 0.12) / 0.14;
      return 0.09 + 0.05 * s1 * s1;
    }
    var s2 = (u - 0.26) / 0.74;
    return 0.14 + 0.155 * Math.sin(s2 * Math.PI * 0.86) - 0.04 * s2 * s2 * s2;
  }

  /* Read theme palette from CSS custom properties */
  function readPalette() {
    var cs = getComputedStyle(document.documentElement);
    return {
      /* 0:deep, 1:mid, 2:light, 3:foam, 4:water/cyan, 5:rose/fault, 6:bark/pebble, 7:violet/stokes */
      colors: [
        parseHex(cs.getPropertyValue("--raven-deep"), [28, 47, 41]),
        parseHex(cs.getPropertyValue("--raven-mid"), [53, 85, 74]),
        parseHex(cs.getPropertyValue("--raven-light"), [90, 140, 123]),
        parseHex(cs.getPropertyValue("--raven-foam"), [132, 184, 166]),
        parseHex(cs.getPropertyValue("--raven-water"), [54, 142, 152]),
        parseHex(cs.getPropertyValue("--raven-rose"), [186, 74, 98]),
        parseHex(cs.getPropertyValue("--raven-bark"), [146, 116, 92]),
        parseHex(cs.getPropertyValue("--raven-violet"), [122, 102, 176])
      ],
      glow: parseFloat(cs.getPropertyValue("--raven-glow")) || 0
    };
  }

  /* Prebuild static scene tables once models are sampled so frame evaluation is O(1) */
  function createSceneEvaluator(perchModel, miniModel, soarModel) {
    var pLen = perchModel.length;
    var mLen = miniModel.length;
    var sLen = soarModel.length;

    /* Precompute branch dots for "branch" scene (TOTAL - pLen dots) */
    var branchExtras = [];
    var bRem = TOTAL - pLen;
    var bMain = Math.min(82, Math.floor(bRem * 0.7));
    for (var k = 0; k < bMain; k++) {
      var frac = k / Math.max(1, bMain - 1);
      var u = -0.94 + 1.88 * frac;
      var strand = (k % 2 - 0.5) * 0.026 * (1.25 - 0.7 * frac);
      branchExtras.push({ x: u, y: branchY(u) + strand, tone: 6, size: 0.88, leaf: false, phase: frac });
    }
    for (var t1 = 0; t1 < 12 && branchExtras.length < bRem; t1++) {
      var f1 = (t1 + 1) / 12;
      branchExtras.push({ x: 0.48 + 0.34 * f1, y: branchY(0.48) - 0.16 * Math.pow(f1, 1.25), tone: 6, size: 0.82, leaf: false, phase: 0.8 + 0.2 * f1 });
    }
    for (var t2 = 0; t2 < 9 && branchExtras.length < bRem; t2++) {
      var f2 = (t2 + 1) / 9;
      branchExtras.push({ x: -0.45 - 0.25 * f2, y: branchY(-0.45) + 0.14 * Math.pow(f2, 1.2), tone: 6, size: 0.82, leaf: false, phase: 0.2 });
    }
    var leafHubs = [
      [0.84, branchY(0.48) - 0.17],
      [0.95, branchY(0.94) - 0.01],
      [-0.72, branchY(-0.45) + 0.15]
    ];
    var li = 0;
    while (branchExtras.length < bRem) {
      var hub = leafHubs[li % 3];
      var lj = Math.floor(li / 3);
      var lang = lj * 1.05;
      var lrad = 0.022 + 0.012 * (lj % 3);
      branchExtras.push({
        x: hub[0] + lrad * Math.cos(lang) * 1.35,
        y: hub[1] + lrad * Math.sin(lang) * 0.82,
        tone: 2.75,
        size: 0.92,
        leaf: true,
        phase: (li % 3) * 1.7
      });
      li++;
    }

    /* Precompute pitcher static parts: stone ledge (44), amphora walls+handle (184), settled pebbles (44) */
    var pitcherStatic = [];
    var pxC = 0.36;
    for (var sl = 0; sl < 44; sl++) {
      var sRow = Math.floor(sl / 15);
      var sCol = sl % 15;
      pitcherStatic.push({
        x: -0.59 + sCol * 0.038 + (sRow % 2) * 0.018,
        y: 0.28 + sRow * 0.036 + 0.011 * Math.sin(sCol * 0.7),
        tone: sRow === 0 ? 2.2 : 6,
        alpha: 0.9
      });
    }
    for (var vw = 0; vw < 60; vw++) {
      var vf = vw / 59;
      var vy = -0.26 + 0.78 * vf;
      var vr = vesselRadius(vy);
      pitcherStatic.push({ x: pxC - vr, y: vy, tone: 6, alpha: 0.95 });
      pitcherStatic.push({ x: pxC + vr, y: vy, tone: 6, alpha: 0.95 });
    }
    for (var vb = 0; vb < 12; vb++) {
      var bf = (vb / 11) * 2 - 1;
      pitcherStatic.push({ x: pxC + bf * vesselRadius(0.52), y: 0.52, tone: 6, alpha: 0.95 });
      pitcherStatic.push({ x: pxC + bf * vesselRadius(-0.26), y: -0.26, tone: 3, alpha: 0.86 });
    }
    for (var vh = 0; vh < 20; vh++) {
      var hf = vh / 19;
      var hang = -1.2 + 2.5 * hf;
      pitcherStatic.push({
        x: pxC + 0.11 + 0.19 * Math.cos(hang) * 0.85,
        y: -0.05 + 0.18 * Math.sin(hang),
        tone: 6,
        alpha: 0.88
      });
    }
    for (var sp = 0; sp < 44; sp++) {
      var pRow = Math.floor(sp / 9);
      var pCol = sp % 9;
      var py = 0.49 - pRow * 0.035;
      var maxPr = Math.max(0.03, vesselRadius(py) - 0.028);
      pitcherStatic.push({
        x: pxC + ((pCol / 8) * 2 - 1) * maxPr * 0.88,
        y: py,
        tone: 6,
        alpha: 0.95
      });
    }

    /* Precompute craft terminal frame + discrete diff character cells */
    var craftStatic = [];
    var xL = -0.84, xR = 0.64, yT = -0.21, yB = 0.57;
    for (var tx = 0; tx < 38; tx++) {
      var tfx = tx / 37;
      var xx = xL + (xR - xL) * tfx;
      craftStatic.push({ x: xx, y: yT, tone: 1.5, alpha: 0.86, line: -1 });
      craftStatic.push({ x: xx, y: yB, tone: 1.5, alpha: 0.86, line: -1 });
      if (tx % 2 === 0) {
        craftStatic.push({ x: xx, y: yT + 0.13, tone: 1.1, alpha: 0.55, line: -1 });
      }
    }
    for (var ty = 1; ty < 22; ty++) {
      var tfy = ty / 22;
      var yy = yT + (yB - yT) * tfy;
      craftStatic.push({ x: xL, y: yy, tone: 1.5, alpha: 0.86, line: -1 });
      craftStatic.push({ x: xR, y: yy, tone: 1.5, alpha: 0.86, line: -1 });
    }
    craftStatic.push({ x: -0.75, y: yT + 0.065, tone: 5, alpha: 0.96, line: -1 });
    craftStatic.push({ x: -0.68, y: yT + 0.065, tone: 6, alpha: 0.96, line: -1 });
    craftStatic.push({ x: -0.61, y: yT + 0.065, tone: 2.8, alpha: 0.96, line: -1 });

    var diffSpecs = [
      [-0.01, 0.58, 1.2],
      [0.08, 0.74, 5],
      [0.17, 0.64, 5],
      [0.26, 0.86, 2.85],
      [0.35, 0.78, 2.85],
      [0.44, 0.54, 1.2]
    ];
    var diffRem = TOTAL - mLen - craftStatic.length;
    var perDiff = Math.floor(diffRem / diffSpecs.length);
    for (var di = 0; di < diffRem; di++) {
      var lIdx = Math.min(diffSpecs.length - 1, Math.floor(di / perDiff));
      var cIdx = di - lIdx * perDiff;
      var lMax = lIdx === diffSpecs.length - 1 ? diffRem - lIdx * perDiff : perDiff;
      var spec = diffSpecs[lIdx];
      var dfx = cIdx / Math.max(1, lMax - 1);
      /* Leave a small gap after the +/- gutter sign at column 2 */
      var gutterGap = cIdx >= 2 ? 0.035 : 0;
      craftStatic.push({
        x: xL + 0.08 + gutterGap + dfx * (xR - xL - 0.20) * spec[1],
        y: spec[0],
        tone: spec[2],
        alpha: spec[2] > 2 ? 0.94 : 0.56,
        line: lIdx
      });
    }

    /* Helper to evaluate an animated perched raven dot (full or mini) */
    function evalPerchedDot(d, sc, ox, oy, flipX, t, live, dipAngle, out) {
      var tailFlex = d.along * d.along;
      var wave = Math.sin(1.45 * t - 2.6 * d.along);
      var breath = 1 + (0.012 + 0.022 * tailFlex) * wave * live;
      var sway = (0.028 * tailFlex * Math.cos(1.45 * t - 2.4 * d.along) * live) + dipAngle;
      var cs = Math.cos(sway);
      var sn = Math.sin(sway);

      var lx = d.nx * breath;
      var ly = d.ny * breath;
      var rx = (lx * cs - ly * sn) * (flipX ? -1 : 1);
      var ry = lx * sn + ly * cs - 0.011 * Math.sin(1.1 * t) * (1 - 0.5 * d.along) * live;

      var crestPos = 1.65 * fract(0.125 * t + 0.08) - 0.25;
      var distCrest = (d.along - crestPos) * 6.4;
      var shimmer = Math.exp(-distCrest * distCrest) * live;
      if (d.sheen) {
        shimmer = Math.min(1, shimmer * 1.25 + 0.14 * (0.5 + 0.5 * Math.sin(1.9 * t)) * live);
      }

      out.x = ox + rx * sc;
      out.y = oy + ry * sc;
      out.z = (0.22 * d.depth + 0.05 * tailFlex * wave * live) * sc;
      out.size = (1 + 0.04 * d.depth + 0.16 * shimmer) * (sc < 0.6 ? 0.86 : 1);
      out.tone = d.baseTone;
      out.shine = 0.6 * shimmer;
      out.alpha = d.sheen ? 0.96 : 0.92;
    }

    return function evalScene(form, i, t, live, extra, out) {
      out.z = 0;
      out.shine = 0;
      out.size = 1;
      out.alpha = 0.92;

      switch (form) {
        case "soar": {
          if (i < sLen) {
            var sd = soarModel[i];
            /* Wingspan coordinate perpendicular to body axis */
            var span = Math.abs(sd.nx * 0.78 - sd.ny * 0.42);
            var flap = Math.pow(span, 1.55) * Math.sin(1.85 * t - 1.15 * span) * live;
            var glideBob = 0.024 * Math.sin(1.85 * t + 0.9) * live;
            var crest = 1.6 * fract(0.15 * t + 0.1) - 0.25;
            var dc = (sd.along - crest) * 6.0;
            var sh = Math.exp(-dc * dc) * live;
            out.x = sd.nx * 0.92;
            out.y = sd.ny * 0.92 - 0.095 * flap + glideBob;
            out.z = 0.22 * sd.depth + 0.24 * flap;
            out.size = 1 + 0.16 * sh;
            out.tone = sd.baseTone;
            out.shine = 0.58 * sh;
            out.alpha = sd.sheen ? 0.96 : 0.93;
            return;
          }
          /* Subtle trailing feather-wake motes outside/behind wings */
          var wi = i - sLen;
          var wTot = TOTAL - sLen;
          var lane = wi % 4;
          var wf = fract((wi / wTot) + 0.22 * t * (0.4 + 0.6 * live) + 0.17 * lane);
          /* Stream curves around top-left and bottom-right wingtips without crossing center body */
          var topStream = lane < 2;
          var wx = topStream ? (-0.28 - 0.66 * wf) : (0.36 - 0.72 * wf);
          var wy = topStream
            ? (-0.34 - 0.16 * lane + 0.06 * Math.sin(5 * wf + lane))
            : (0.42 + 0.08 * (lane - 2) + 0.05 * Math.cos(5 * wf + lane));
          out.x = wx;
          out.y = wy;
          out.z = -0.12;
          out.size = 0.72 * (1 - 0.35 * wf);
          out.tone = lane % 2 === 0 ? 3 : 2;
          out.alpha = 0.46 * Math.sin(Math.PI * wf) * (0.35 + 0.65 * live);
          return;
        }

        case "quantum": {
          /* Huginn (left) & Muninn (right) entangled pair + Bell/LDPC parity channel */
          var qBob = 0.026 * Math.sin(1.25 * t) * live;
          if (i < mLen) {
            evalPerchedDot(miniModel[i], 0.41, -0.47, 0.05 + qBob, false, t, live, 0, out);
            out.z += 0.15 * Math.sin(0.9 * t) * live;
            return;
          }
          if (i < 2 * mLen) {
            evalPerchedDot(miniModel[i - mLen], 0.41, 0.47, -0.05 - qBob, true, t + 1.4, live, 0, out);
            out.z -= 0.15 * Math.sin(0.9 * t) * live;
            return;
          }
          var qi = i - 2 * mLen;
          var braidCnt = 128;
          if (qi < braidCnt) {
            var qStrand = qi % 2;
            var qf = Math.floor(qi / 2) / (braidCnt / 2 - 1);
            var qx = -0.23 + 0.46 * qf;
            var env = Math.sin(Math.PI * qf);
            var ph = 7.2 * qf - 2.3 * t * (0.3 + 0.7 * live) + qStrand * Math.PI;
            out.x = qx;
            out.y = 0.155 * env * Math.sin(ph);
            out.z = 0.155 * env * Math.cos(ph);
            /* Periodic bit-flip syndrome fault at qf~0.48 healed by parity sweep */
            var cyc = fract(0.18 * t);
            var sweepFront = clamp((cyc - 0.32) / 0.38, -0.2, 1.3);
            var faultActive = cyc > 0.12 && qf > sweepFront && Math.abs(qf - 0.48) < 0.055 && qStrand === 0;
            var healing = Math.exp(-Math.pow((qf - sweepFront) * 10, 2)) * (cyc > 0.3 && cyc < 0.75 ? 1 : 0) * live;
            out.tone = faultActive ? 5 : (qStrand === 0 ? 4 : 3);
            out.shine = healing * 0.85;
            out.size = 0.86 + 0.32 * healing + (faultActive ? 0.22 : 0);
            out.alpha = 0.9;
            return;
          }
          var ri = qi - braidCnt;
          var rTot = TOTAL - 2 * mLen - braidCnt;
          var rang = (ri / rTot) * Math.PI * 2 + 0.16 * t * (0.25 + 0.75 * live);
          var isCheck = (ri % 14 === 0);
          out.x = 0.91 * Math.cos(rang);
          out.y = 0.56 * Math.sin(rang);
          out.z = 0.14 * Math.sin(2 * rang + t * 0.6) * live;
          out.tone = isCheck ? 3 : 1.3;
          out.size = isCheck ? 1.05 : 0.68;
          out.shine = isCheck ? 0.35 * live : 0;
          out.alpha = isCheck ? 0.92 : 0.42;
          return;
        }

        case "pitcher": {
          /* Aesop's Raven & the Wellspring Pitcher (希源 · pebble by pebble) */
          var pClock = t / 7.2 + extra.pebbles * 0.95;
          var pStage = Math.floor(pClock) % 5; /* 0..4 rising water levels */
          var pPhase = fract(pClock);
          /* Raven dips head forward to drink at stage 4, or tilts slightly to drop pebble */
          var drinkDip = pStage === 4 ? 0.32 * smoothstep(0.18, 0.45, pPhase) * (1 - smoothstep(0.75, 0.96, pPhase)) : 0;
          var dropDip = pStage < 4 ? 0.11 * smoothstep(0.05, 0.22, pPhase) * (1 - smoothstep(0.24, 0.42, pPhase)) : 0;
          var dip = (drinkDip + dropDip) * live;

          if (i < mLen) {
            evalPerchedDot(miniModel[i], 0.47, -0.35 + 0.05 * drinkDip, -0.04 + 0.04 * drinkDip, false, t, live, dip, out);
            return;
          }
          var pi = i - mLen;
          if (pi < pitcherStatic.length) {
            var ps = pitcherStatic[pi];
            out.x = ps.x;
            out.y = ps.y;
            out.tone = ps.tone;
            out.size = 0.86;
            out.alpha = ps.alpha;
            return;
          }
          var wi2 = pi - pitcherStatic.length;
          /* 6-dot active pebble arcing from beak (+0.09, -0.27) into pitcher mouth (+0.36, -0.26) & splashing */
          if (wi2 < 6) {
            var offsets = [[0, 0], [0.014, 0], [-0.014, 0], [0, 0.014], [0, -0.014], [0.01, 0.01]];
            var off = offsets[wi2];
            var waterTopNow = 0.18 - 0.072 * pStage;
            var pebX, pebY;
            if (pStage === 4 || !live) {
              pebX = 0.36 + (wi2 - 2.5) * 0.022;
              pebY = 0.34;
            } else if (pPhase < 0.22) {
              var holdT = smoothstep(0, 0.22, pPhase);
              pebX = 0.09 + 0.05 * holdT;
              pebY = -0.27 + 0.02 * holdT;
            } else if (pPhase < 0.52) {
              var fallT = (pPhase - 0.22) / 0.30;
              pebX = 0.14 + (0.36 - 0.14) * smoothstep(0, 0.45, fallT);
              pebY = -0.25 - 0.07 * Math.sin(Math.min(1, fallT * 2.1) * Math.PI) + (waterTopNow + 0.25) * fallT * fallT;
            } else {
              var sinkT = clamp((pPhase - 0.52) / 0.35, 0, 1);
              pebX = 0.36 + Math.sin(sinkT * 5) * 0.015;
              pebY = waterTopNow + (0.34 - waterTopNow) * sinkT;
            }
            out.x = pebX + off[0];
            out.y = pebY + off[1];
            out.z = 0.08;
            out.tone = pPhase < 0.55 && pStage < 4 ? 3 : 6;
            out.shine = pPhase < 0.55 && pStage < 4 ? 0.7 * live : 0;
            out.size = 0.88;
            out.alpha = 0.96;
            return;
          }
          /* Shimmering rising water filling the amphora interior */
          var wIdx = wi2 - 6;
          var wRem = TOTAL - mLen - pitcherStatic.length - 6;
          var levelFrac = live ? (pStage + (pStage < 4 ? smoothstep(0.50, 0.72, pPhase) : 0)) / 4 : 0.65;
          var wTop = 0.18 - 0.29 * levelFrac; /* rises from +0.18 up to -0.11 near rim! */
          var wBot = 0.34;
          var wRows = 12;
          var perWRow = Math.max(1, Math.ceil(wRem / wRows));
          var rIdx = Math.min(wRows - 1, Math.floor(wIdx / perWRow));
          var cIdx = wIdx - rIdx * perWRow;
          var rowCnt = rIdx === wRows - 1 ? Math.max(1, wRem - rIdx * perWRow) : perWRow;
          var fy = rIdx / (wRows - 1);
          var wy2 = wTop + (wBot - wTop) * fy;
          var maxWr = Math.max(0.025, vesselRadius(wy2) - 0.026);
          var fx = rowCnt <= 1 ? 0 : ((cIdx / (rowCnt - 1)) * 2 - 1);
          var splashImpact = pStage < 4 ? Math.exp(-Math.pow((pPhase - 0.52) * 14, 2)) * live : 0;
          var surfWave = (rIdx <= 1 ? (0.012 + 0.028 * splashImpact) * Math.sin(fx * 7 - 5 * t) * live : 0);
          out.x = 0.36 + fx * maxWr;
          out.y = wy2 + surfWave;
          out.tone = rIdx === 0 ? 3 : 4;
          out.shine = (rIdx === 0 ? 0.45 : 0.15) * live + 0.5 * splashImpact;
          out.size = 0.84;
          out.alpha = rIdx === 0 ? 0.95 : 0.8;
          return;
        }

        case "imaging": {
          /* Lensless spectral & Stokes polarization fan */
          if (i < mLen) {
            evalPerchedDot(miniModel[i], 0.42, -0.56, 0.02, false, t, live, 0, out);
            return;
          }
          var ii = i - mLen;
          /* 54-dot equilateral optical prism */
          if (ii < 54) {
            var verts = [[-0.08, -0.23], [-0.21, 0.16], [0.05, 0.16]];
            var edge = Math.floor(ii / 18);
            var ef = (ii % 18) / 18;
            var v0 = verts[edge];
            var v1 = verts[(edge + 1) % 3];
            out.x = v0[0] + (v1[0] - v0[0]) * ef;
            out.y = v0[1] + (v1[1] - v0[1]) * ef;
            out.z = 0.08;
            out.tone = 3;
            out.shine = 0.35 * live;
            out.size = 0.86;
            out.alpha = 0.92;
            return;
          }
          /* 5 dispersive polarized wavelength bands (discrete dot columns, 2 sub-strands) */
          var si = ii - 54;
          var sTot = TOTAL - mLen - 54;
          var band = si % 5;
          var sub = Math.floor(si / 5) % 2;
          var colIdx = Math.floor(si / 10);
          var colMax = Math.max(1, Math.floor(sTot / 10) - 1);
          var sf = clamp(colIdx / colMax, 0, 1);
          var bandTones = [5, 6, 3, 4, 7];
          var ph2 = 8.2 * sf - 2.6 * t * (0.25 + 0.75 * live) + band * 0.85;
          var amp = (0.018 + 0.036 * sf) * (0.35 + 0.65 * live);
          out.x = 0.03 + 0.90 * sf;
          out.y = -0.02 + (band - 2) * (0.028 + 0.115 * sf) + (sub - 0.5) * 0.022 + amp * Math.sin(ph2);
          out.z = amp * 2.2 * Math.cos(ph2 + band * 0.6);
          out.tone = bandTones[band];
          out.shine = 0.25 * (0.5 + 0.5 * Math.cos(ph2)) * live;
          out.size = 0.82;
          out.alpha = 0.9;
          return;
        }

        case "craft": {
          /* Mini-raven perched atop difi Git diff terminal */
          if (i < mLen) {
            evalPerchedDot(miniModel[i], 0.37, 0.36, -0.445, false, t, live, 0, out);
            return;
          }
          var ci = i - mLen;
          var cs = craftStatic[Math.min(ci, craftStatic.length - 1)];
          var scanLine = Math.floor(fract(0.22 * t) * 6);
          var activeLine = live > 0.1 && cs.line === scanLine;
          out.x = cs.x;
          out.y = cs.y;
          out.z = activeLine ? 0.08 : 0;
          out.tone = cs.tone;
          out.shine = activeLine ? 0.55 * live : 0;
          out.size = activeLine ? 0.96 : 0.8;
          out.alpha = activeLine ? 1 : cs.alpha;
          return;
        }

        case "branch":
        default: {
          if (i < pLen) {
            evalPerchedDot(perchModel[i], 0.84, -0.02, -0.115, false, t, live, 0, out);
            return;
          }
          var bi = branchExtras[Math.min(i - pLen, branchExtras.length - 1)];
          var breeze = Math.sin(1.25 * t - 1.8 * bi.phase) * live;
          out.x = bi.x + (bi.leaf ? 0.008 * breeze : 0);
          out.y = bi.y + (bi.leaf ? 0.014 : 0.006) * breeze;
          out.z = bi.leaf ? 0.07 * breeze : -0.03;
          out.tone = bi.tone;
          out.size = bi.size;
          out.shine = bi.leaf ? 0.22 * (0.5 + 0.5 * breeze) : 0;
          out.alpha = bi.leaf ? 0.95 : 0.9;
          return;
        }
      }
    };
  }

  function bootWithModels(evalScene, perchModel) {
    var perchEls = Array.prototype.slice.call(document.querySelectorAll("[data-perch]"));
    if (!perchEls.length) return;

    /* Create viewport-spanning transparent 2D <canvas> */
    var canvas = document.createElement("canvas");
    canvas.className = "living-raven";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    var themeQuery = window.matchMedia("(prefers-color-scheme: dark)");
    var palette = readPalette();
    var held = false;

    /* Shared quiet "Hold still" pause button docked to whichever perch is active */
    var holdBtn = document.createElement("button");
    holdBtn.type = "button";
    holdBtn.className = "raven-hold";
    holdBtn.setAttribute("aria-pressed", "false");
    holdBtn.setAttribute("aria-label", "Hold still");
    holdBtn.setAttribute("title", "Hold still");
    holdBtn.innerHTML =
      '<svg class="hold-icon hold-pause" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5v14"/><path d="M16 5v14"/></svg>' +
      '<svg class="hold-icon hold-play" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 5l12 7-12 7V5z"/></svg>';

    var perches = perchEls.map(function (el) {
      var homeForm = el.getAttribute("data-perch") || "branch";
      var captionEl = el.querySelector(".raven-caption");
      if (!captionEl) {
        captionEl = document.createElement("span");
        captionEl.className = "raven-caption";
        captionEl.setAttribute("aria-hidden", "true");
        el.appendChild(captionEl);
      }
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
      if (!el.hasAttribute("role")) el.setAttribute("role", "button");
      if (!el.hasAttribute("aria-label")) {
        el.setAttribute("aria-label", "Interactive dot-matrix raven — click to transform");
      }
      return {
        el: el,
        homeForm: homeForm,
        form: el.getAttribute("data-form") || homeForm,
        captionEl: captionEl,
        captionTimer: 0,
        cx: 0,
        cy: 0,
        halfW: 120
      };
    });

    function isPaused() {
      return held || reducedQuery.matches;
    }

    var viewW = 0;
    var viewH = 0;
    var dpr = 1;

    function resizeViewport() {
      var w = window.innerWidth;
      var h = window.innerHeight;
      var nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w === viewW && h === viewH && nextDpr === dpr) return;
      viewW = w;
      viewH = h;
      dpr = nextDpr;
      canvas.width = Math.round(w * nextDpr);
      canvas.height = Math.round(h * nextDpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
    }

    function measurePerches() {
      for (var i = 0; i < perches.length; i++) {
        var p = perches[i];
        var r = p.el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          p.cx = r.left + r.width * 0.5;
          p.cy = r.top + r.height * 0.5;
          p.halfW = Math.min(r.width * 0.46, (r.height / 0.75) * 0.46);
        } else {
          p.halfW = 0;
        }
      }
    }

    function chooseBestPerch(current) {
      var best = null;
      var bestScore = -1e9;
      var currentScore = -1e9;
      for (var i = 0; i < perches.length; i++) {
        var p = perches[i];
        var r = p.el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        var vis = Math.max(0, Math.min(r.bottom, viewH) - Math.max(r.top, 0)) / Math.min(r.height, viewH);
        if (vis <= 0.12) continue;
        var centerNorm = ((r.top + r.bottom) * 0.5) / Math.max(1, viewH);
        var score = vis - 0.72 * Math.abs(centerNorm - 0.44);
        if (p === current) currentScore = score;
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
      if (current && currentScore > -1e8 && best && best !== current && bestScore < currentScore + 0.13) {
        return current;
      }
      return best || current || perches[0];
    }

    function showCaption(perch, text, durationMs) {
      if (!perch || !perch.captionEl) return;
      clearTimeout(perch.captionTimer);
      perch.captionEl.textContent = text;
      perch.captionEl.classList.add("is-visible");
      perch.captionTimer = setTimeout(function () {
        perch.captionEl.classList.remove("is-visible");
      }, durationMs || 2600);
    }

    /* Per-dot buffers:
     * motion: [x, y, z, vx, vy, vz]
     * style:  [r, g, b, alpha, radius, glow]
     * assignedPerch index & stagger launch state */
    var motion = new Float32Array(6 * TOTAL);
    var style = new Float32Array(6 * TOTAL);
    var goalXY = new Float32Array(2 * TOTAL);
    var dotPerch = new Array(TOTAL);
    var dotOrder = new Int32Array(TOTAL);
    var dotAlong = Float32Array.from({ length: TOTAL }, function (_, i) {
      return i < perchModel.length ? perchModel[i].along : (i - perchModel.length) / Math.max(1, TOTAL - perchModel.length);
    });
    for (var di = 0; di < TOTAL; di++) dotOrder[di] = di;

    var activePerch = null;
    var flight = null; /* { to: Perch, startedAt: sec } */
    var extraState = { pebbles: 0 };

    var rafId = 0;
    var lastMs = 0;
    var simTime = 0;
    var activity = 1;
    var lastActiveSec = performance.now() / 1000;

    var tilt = { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0 };
    var wake = { x: -9999, y: -9999, vx: 0, vy: 0, strength: 0, lastX: 0, lastY: 0, lastAt: 0 };
    var ripple = { x: 0, y: 0, at: -99 };
    var lastScrollY = window.scrollY;

    var evalOut = { x: 0, y: 0, z: 0, size: 1, tone: 1, shine: 0, alpha: 0.92 };
    var springOut = { offset: 0, speed: 0 };

    function dockHoldButton(perch) {
      if (!perch) return;
      if (holdBtn.parentElement !== perch.el) {
        perch.el.appendChild(holdBtn);
      }
      for (var i = 0; i < perches.length; i++) {
        perches[i].el.classList.toggle("is-active-perch", perches[i] === perch);
      }
    }

    function computeWorldTarget(perch, i, t, live, cosY, sinY, cosP, sinP, out) {
      evalScene(perch.form, i, t, live, extraState, evalOut);
      var x1 = evalOut.x * cosY + evalOut.z * sinY;
      var z1 = evalOut.z * cosY - evalOut.x * sinY;
      var y2 = evalOut.y * cosP - z1 * sinP;
      var z2 = evalOut.y * sinP + z1 * cosP;
      var persp = 1 / (1 - 0.16 * z2);
      var hw = Math.max(40, perch.halfW);

      out.wx = perch.cx + x1 * hw * persp;
      out.wy = perch.cy + y2 * hw * persp;
      out.wz = z2 * hw;
      out.radius = ((hw * 2) / 60) * 0.365 * evalOut.size * persp;
      out.tone = evalOut.tone;
      out.shine = evalOut.shine;
      out.alpha = evalOut.alpha;
    }

    var worldBuf = { wx: 0, wy: 0, wz: 0, radius: 2, tone: 1, shine: 0, alpha: 0.92 };

    function resolveToneColor(tone, shine, outRGB) {
      var cols = palette.colors;
      var c0, c1, tf;
      if (tone >= 3.5) {
        var idx = clamp(Math.round(tone), 4, cols.length - 1);
        c0 = cols[idx];
        c1 = c0;
        tf = 0;
      } else {
        var clamped = clamp(tone, 0, 2.999);
        var ti = Math.floor(clamped);
        tf = clamped - ti;
        c0 = cols[ti];
        c1 = cols[Math.min(ti + 1, 3)];
      }
      var foam = cols[3];
      var r = c0[0] + (c1[0] - c0[0]) * tf;
      var g = c0[1] + (c1[1] - c0[1]) * tf;
      var b = c0[2] + (c1[2] - c0[2]) * tf;
      outRGB[0] = r + (foam[0] - r) * shine;
      outRGB[1] = g + (foam[1] - g) * shine;
      outRGB[2] = b + (foam[2] - b) * shine;
    }

    var rgbBuf = [0, 0, 0];

    function snapAllTo(perch, fromOrigin) {
      for (var i = 0; i < TOTAL; i++) {
        dotPerch[i] = perch;
        computeWorldTarget(perch, i, simTime, 0, 1, 0, 1, 0, worldBuf);
        var m = 6 * i;
        if (fromOrigin) {
          var ang = SEEDS[i] * Math.PI * 2;
          var spread = 22 * Math.sqrt(SEEDS[(i + 97) % TOTAL]);
          motion[m] = fromOrigin.x + Math.cos(ang) * spread;
          motion[m + 1] = fromOrigin.y + Math.sin(ang) * spread;
          motion[m + 2] = 0;
          /* Curved entry arc velocity */
          var dx = worldBuf.wx - motion[m];
          var dy = worldBuf.wy - motion[m + 1];
          var dist = Math.hypot(dx, dy) || 1;
          var swirl = Math.min(dist, 240) * (0.28 + 0.42 * SEEDS[i]);
          motion[m + 3] = (-dy / dist) * swirl;
          motion[m + 4] = (dx / dist) * swirl;
          motion[m + 5] = 0;
        } else {
          motion[m] = worldBuf.wx;
          motion[m + 1] = worldBuf.wy;
          motion[m + 2] = worldBuf.wz;
          motion[m + 3] = 0;
          motion[m + 4] = 0;
          motion[m + 5] = 0;
        }
        goalXY[2 * i] = worldBuf.wx;
        goalXY[2 * i + 1] = worldBuf.wy;

        resolveToneColor(worldBuf.tone, worldBuf.shine, rgbBuf);
        style[m] = rgbBuf[0];
        style[m + 1] = rgbBuf[1];
        style[m + 2] = rgbBuf[2];
        style[m + 3] = worldBuf.alpha;
        style[m + 4] = worldBuf.radius;
        style[m + 5] = palette.glow * Math.max(worldBuf.shine, worldBuf.tone > 2.2 ? 0.32 : 0);
      }
    }

    function flyToPerch(targetPerch, nowSec, forceSwirl) {
      if (!targetPerch) return;
      activePerch = targetPerch;
      dockHoldButton(targetPerch);
      flight = {
        to: targetPerch,
        startedAt: nowSec,
        forceSwirl: !!forceSwirl
      };
      lastActiveSec = nowSec;
      schedule();
    }

    function stepAndDraw(nowSec, dt, staticSnap) {
      resizeViewport();
      measurePerches();

      var recentPtr = (nowSec - wake.lastAt) < 5;
      var goalYaw = (!staticSnap && recentPtr) ? tilt.targetYaw : 0;
      var goalPitch = (!staticSnap && recentPtr) ? tilt.targetPitch : 0;
      var tiltEase = staticSnap ? 1 : (1 - Math.exp(-3.4 * dt));
      tilt.yaw += (goalYaw - tilt.yaw) * tiltEase;
      tilt.pitch += (goalPitch - tilt.pitch) * tiltEase;

      var awakeGoal = (nowSec - lastActiveSec) < 26 ? 1 : 0.3;
      activity += (awakeGoal - activity) * (staticSnap ? 1 : (1 - Math.exp(-1.4 * dt)));
      if (!staticSnap) simTime += dt * (0.35 + 0.65 * activity);

      var live = staticSnap ? 0 : activity;
      var cosY = Math.cos(staticSnap ? 0 : tilt.yaw);
      var sinY = Math.sin(staticSnap ? 0 : tilt.yaw);
      var cosP = Math.cos(staticSnap ? 0 : tilt.pitch);
      var sinP = Math.sin(staticSnap ? 0 : tilt.pitch);

      var styleEase = staticSnap ? 1 : (1 - Math.exp(-7.2 * dt));
      var forceDt = Math.min(dt, 0.045);
      var hasWake = !staticSnap && wake.strength > 0.01;
      var wakeRad = 86;

      var ripAge = nowSec - ripple.at;
      var hasRipple = !staticSnap && ripAge >= 0 && ripAge < 0.85;
      var ripFront = ripAge * 320;
      var ripBand = 46;

      var maxSpeedSq = 0;
      var inFlight = false;

      for (var i = 0; i < TOTAL; i++) {
        var m = 6 * i;
        var justLaunched = false;

        if (flight && dotPerch[i] !== flight.to) {
          var delay = 0.48 * dotAlong[i] + 0.18 * SEEDS[i];
          if (staticSnap || nowSec >= flight.startedAt + delay) {
            dotPerch[i] = flight.to;
            justLaunched = !staticSnap;
          } else {
            inFlight = true;
          }
        } else if (flight && flight.forceSwirl && nowSec >= flight.startedAt + 0.34 * dotAlong[i] + 0.14 * SEEDS[i]) {
          if (!flight["swirled_" + i]) {
            flight["swirled_" + i] = true;
            justLaunched = !staticSnap;
          }
        }

        var p = dotPerch[i] || activePerch;
        computeWorldTarget(p, i, simTime, live, cosY, sinY, cosP, sinP, worldBuf);

        if (staticSnap) {
          motion[m] = worldBuf.wx;
          motion[m + 1] = worldBuf.wy;
          motion[m + 2] = worldBuf.wz;
          motion[m + 3] = motion[m + 4] = motion[m + 5] = 0;
        } else {
          /* Follow page scroll cleanly when perch moves without launching a cross-perch flight */
          var prevGx = goalXY[2 * i];
          var prevGy = goalXY[2 * i + 1];
          if (!justLaunched && Math.hypot(worldBuf.wx - prevGx, worldBuf.wy - prevGy) > 0.25 * p.halfW) {
            /* Track large scroll delta directly so settled perch stays anchored */
            if (!flight || (nowSec - flight.startedAt) > 1.6) {
              motion[m] += worldBuf.wx - prevGx;
              motion[m + 1] += worldBuf.wy - prevGy;
            }
          }

          if (justLaunched) {
            var ldx = worldBuf.wx - motion[m];
            var ldy = worldBuf.wy - motion[m + 1];
            var ldist = Math.hypot(ldx, ldy);
            if (ldist > 8) {
              var swirl = Math.min(ldist, 280) * (0.32 + 0.42 * SEEDS[i]);
              motion[m + 3] += (-ldy / ldist) * swirl;
              motion[m + 4] += (ldx / ldist) * swirl;
            } else {
              /* Same-perch morph swirl */
              var mang = SEEDS[i] * Math.PI * 2;
              var burst = (65 + 95 * SEEDS[(i + 31) % TOTAL]);
              motion[m + 3] += Math.cos(mang) * burst;
              motion[m + 4] += Math.sin(mang) * burst;
            }
          }

          if (hasWake) {
            var wdx = motion[m] - wake.x;
            var wdy = motion[m + 1] - wake.y;
            var wdist = Math.hypot(wdx, wdy);
            if (wdist < wakeRad) {
              var wf = 1 - wdist / wakeRad;
              wf = wf * wf * wake.strength;
              var winv = wdist > 1 ? 1 / wdist : 0;
              motion[m + 3] += (wdx * winv * 2800 + 6.2 * wake.vx) * wf * forceDt;
              motion[m + 4] += (wdy * winv * 2800 + 6.2 * wake.vy) * wf * forceDt;
              motion[m + 5] += 240 * wf * forceDt;
            }
          }

          if (hasRipple) {
            var rdx = motion[m] - ripple.x;
            var rdy = motion[m + 1] - ripple.y;
            var rdist = Math.hypot(rdx, rdy);
            var rdelta = rdist - ripFront;
            if (Math.abs(rdelta) < ripBand) {
              var pulse = Math.exp(-(rdelta * rdelta) / (ripBand * ripBand * 0.45)) * (1 - ripAge / 0.85);
              var rinv = rdist > 1 ? 1 / rdist : 0;
              motion[m + 3] += rdx * rinv * 2100 * pulse * forceDt;
              motion[m + 4] += rdy * rinv * 2100 * pulse * forceDt;
            }
          }

          var omega = 4.9 * (0.82 + 0.4 * SEEDS[i]);
          var zeta = 0.86;

          stepSpring(motion[m] - worldBuf.wx, motion[m + 3], omega, zeta, dt, springOut);
          motion[m] = worldBuf.wx + springOut.offset;
          motion[m + 3] = springOut.speed;

          stepSpring(motion[m + 1] - worldBuf.wy, motion[m + 4], omega, zeta, dt, springOut);
          motion[m + 1] = worldBuf.wy + springOut.offset;
          motion[m + 4] = springOut.speed;

          stepSpring(motion[m + 2] - worldBuf.wz, motion[m + 5], omega, zeta, dt, springOut);
          motion[m + 2] = worldBuf.wz + springOut.offset;
          motion[m + 5] = springOut.speed;

          var spSq = motion[m + 3] * motion[m + 3] + motion[m + 4] * motion[m + 4];
          if (spSq > maxSpeedSq) maxSpeedSq = spSq;
        }

        goalXY[2 * i] = worldBuf.wx;
        goalXY[2 * i + 1] = worldBuf.wy;

        var stretch = staticSnap ? 0 : Math.min(0.4, Math.hypot(motion[m] - worldBuf.wx, motion[m + 1] - worldBuf.wy) / 55);
        var shine = clamp(worldBuf.shine + stretch * 0.5, 0, 1);
        resolveToneColor(worldBuf.tone, shine, rgbBuf);

        style[m] += (rgbBuf[0] - style[m]) * styleEase;
        style[m + 1] += (rgbBuf[1] - style[m + 1]) * styleEase;
        style[m + 2] += (rgbBuf[2] - style[m + 2]) * styleEase;
        style[m + 3] += (worldBuf.alpha - style[m + 3]) * styleEase;
        style[m + 4] += (worldBuf.radius * (1 + 0.14 * stretch) - style[m + 4]) * styleEase;
        var targetGlow = palette.glow * Math.max(shine * 0.85, worldBuf.tone >= 2.4 ? 0.34 : 0);
        style[m + 5] += (targetGlow - style[m + 5]) * styleEase;
      }

      if (!staticSnap) {
        wake.strength *= Math.exp(-6.2 * dt);
      }

      /* Draw all visible dots onto viewport canvas */
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, viewW, viewH);

      if (!staticSnap && (Math.abs(tilt.yaw) > 0.02 || Math.abs(tilt.pitch) > 0.02)) {
        Array.prototype.sort.call(dotOrder, function (a, b) {
          return motion[6 * a + 2] - motion[6 * b + 2];
        });
      }

      for (var k = 0; k < TOTAL; k++) {
        var idx = dotOrder[k];
        var s = 6 * idx;
        var px = motion[s];
        var py = motion[s + 1];
        var rad = style[s + 4];
        var al = style[s + 3];
        if (rad < 0.3 || al < 0.02 || px < -30 || px > viewW + 30 || py < -30 || py > viewH + 30) {
          continue;
        }
        var cr = Math.round(style[s]);
        var cg = Math.round(style[s + 1]);
        var cb = Math.round(style[s + 2]);
        var gl = style[s + 5];

        if (gl > 0.06) {
          ctx.beginPath();
          ctx.arc(px, py, rad * 2.45, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(" + cr + "," + cg + "," + cb + "," + (0.14 * gl).toFixed(3) + ")";
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + cr + "," + cg + "," + cb + "," + al.toFixed(3) + ")";
        ctx.fill();
      }

      return inFlight || maxSpeedSq > 0.45 || activity > 0.24 || hasRipple;
    }

    function tick(nowMs) {
      rafId = 0;
      if (document.hidden || isPaused()) return;
      var dt = lastMs ? clamp((nowMs - lastMs) / 1000, 0.001, 0.1) : 0.016;
      lastMs = nowMs;
      var keepGoing = stepAndDraw(nowMs / 1000, dt, false);
      if (keepGoing) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function schedule() {
      if (rafId || document.hidden) return;
      if (isPaused()) {
        stepAndDraw(performance.now() / 1000, 0, true);
        return;
      }
      lastMs = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    /* Interactive click / keyboard activation on any perch */
    function cyclePerchScene(perch, ev, forcedForm, customCaption) {
      if (!perch) return;
      var now = performance.now() / 1000;
      if (forcedForm) {
        perch.form = forcedForm;
      } else if (perch.form === "pitcher" && !perch._pebbleClickedOnce) {
        /* First click on pitcher drops an immediate pebble & ripples water! */
        perch._pebbleClickedOnce = true;
        extraState.pebbles += 1;
        showCaption(perch, "希源 · another pebble in the pitcher", 2400);
        ripple.x = perch.cx;
        ripple.y = perch.cy;
        ripple.at = now;
        lastActiveSec = now;
        schedule();
        return;
      } else {
        perch._pebbleClickedOnce = false;
        var curIdx = SCENE_ORDER.indexOf(perch.form);
        perch.form = SCENE_ORDER[(curIdx + 1) % SCENE_ORDER.length];
      }
      perch.el.setAttribute("data-form", perch.form);
      if (perch.form === "pitcher") extraState.pebbles += 1;

      if (ev && typeof ev.clientX === "number" && ev.clientX > 0) {
        ripple.x = ev.clientX;
        ripple.y = ev.clientY;
        ripple.at = now;
      }
      showCaption(perch, customCaption || SCENE_CAPTIONS[perch.form] || "", 2700);

      if (isPaused()) {
        activePerch = perch;
        dockHoldButton(perch);
        snapAllTo(perch, null);
        stepAndDraw(now, 0, true);
      } else {
        flyToPerch(perch, now, true);
      }
    }

    perches.forEach(function (p) {
      p.el.addEventListener("click", function (e) {
        if (e.target && e.target.closest && e.target.closest(".raven-hold")) return;
        cyclePerchScene(p, e);
      });
      p.el.addEventListener("keydown", function (e) {
        if (e.target !== p.el) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          cyclePerchScene(p, null);
        }
      });
    });

    holdBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      held = !held;
      holdBtn.setAttribute("aria-pressed", held ? "true" : "false");
      var label = held ? "Resume motion" : "Hold still";
      holdBtn.setAttribute("aria-label", label);
      holdBtn.setAttribute("title", label);
      document.documentElement.dataset.ravenHeld = held ? "true" : "false";
      if (held) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        snapAllTo(activePerch, null);
        stepAndDraw(performance.now() / 1000, 0, true);
      } else {
        lastActiveSec = performance.now() / 1000;
        schedule();
      }
    });

    /* Pointer wake & 3D parallax */
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch" || isPaused() || !activePerch) return;
      var now = performance.now() / 1000;
      var x = e.clientX;
      var y = e.clientY;

      tilt.targetYaw = 0.28 * clamp((x - activePerch.cx) / (Math.max(1, viewW) * 0.5), -1, 1);
      tilt.targetPitch = -0.19 * clamp((y - activePerch.cy) / (Math.max(1, viewH) * 0.5), -1, 1);

      if (wake.lastAt && (now - wake.lastAt) < 0.12) {
        var dt = Math.max(now - wake.lastAt, 0.004);
        wake.vx = clamp((x - wake.lastX) / dt, -1400, 1400);
        wake.vy = clamp((y - wake.lastY) / dt, -1400, 1400);
        if (Math.hypot(x - activePerch.cx, y - activePerch.cy) < activePerch.halfW * 2.1) {
          wake.strength = Math.min(1, wake.strength + Math.hypot(x - wake.lastX, y - wake.lastY) / 82);
        }
      }
      wake.x = x;
      wake.y = y;
      wake.lastX = x;
      wake.lastY = y;
      wake.lastAt = now;
      lastActiveSec = now;
      schedule();
    }, { passive: true });

    /* Scroll perch handoff + gentle air-current push */
    window.addEventListener("scroll", function () {
      var sy = window.scrollY;
      var dy = sy - lastScrollY;
      lastScrollY = sy;
      var now = performance.now() / 1000;

      resizeViewport();
      measurePerches();
      var nextPerch = chooseBestPerch(activePerch);

      if (isPaused()) {
        if (nextPerch && nextPerch !== activePerch) {
          activePerch = nextPerch;
          dockHoldButton(nextPerch);
          snapAllTo(nextPerch, null);
        }
        if (!rafId) {
          rafId = requestAnimationFrame(function () {
            rafId = 0;
            stepAndDraw(performance.now() / 1000, 0, true);
          });
        }
        return;
      }

      if (nextPerch && nextPerch !== activePerch) {
        flyToPerch(nextPerch, now, false);
        showCaption(nextPerch, SCENE_CAPTIONS[nextPerch.form] || "", 2200);
      } else if (Math.abs(dy) > 0.5 && Math.abs(dy) < viewH) {
        var push = clamp(-dy * 0.42, -26, 26);
        for (var i = 0; i < TOTAL; i++) {
          motion[6 * i + 4] += push * (0.35 + 0.85 * SEEDS[i]);
        }
      }
      lastActiveSec = now;
      schedule();
    }, { passive: true });

    /* Secret keyboard Easter eggs: "raven", "nevermore", "poe", "quantum", "xiyuan", "water" */
    var keyBuf = "";
    window.addEventListener("keydown", function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea" || (e.target && e.target.isContentEditable)) return;
      if (!e.key || e.key.length !== 1) return;
      keyBuf = (keyBuf + e.key.toLowerCase()).slice(-12);

      if (/(raven|nevermore|poe)$/.test(keyBuf)) {
        keyBuf = "";
        /* Viewport-wide midnight flock burst + morph to soaring / quantum */
        if (activePerch && !isPaused()) {
          for (var i = 0; i < TOTAL; i++) {
            var ang = SEEDS[i] * Math.PI * 2;
            var speed = 260 + 420 * SEEDS[(i + 53) % TOTAL];
            motion[6 * i + 3] += Math.cos(ang) * speed;
            motion[6 * i + 4] += Math.sin(ang) * speed;
          }
          cyclePerchScene(activePerch, null, "soar", "Quoth the Raven · syndrome decoded.");
        }
      } else if (/quantum$/.test(keyBuf)) {
        keyBuf = "";
        cyclePerchScene(activePerch, null, "quantum", "Huginn & Muninn · |Φ⁺⟩ superposition");
      } else if (/(xiyuan|water)$/.test(keyBuf)) {
        keyBuf = "";
        cyclePerchScene(activePerch, null, "pitcher", "希源 · a wellspring of hope");
      }
    });

    /* Cross-tab flight continuity via sessionStorage */
    function saveFlightState() {
      if (!activePerch) return;
      try {
        sessionStorage.setItem("xguo_raven_from", JSON.stringify({
          x: Math.round(activePerch.cx),
          y: Math.round(activePerch.cy),
          at: Date.now()
        }));
      } catch (_e) {}
    }
    window.addEventListener("pagehide", saveFlightState);

    function readPreviousTabOrigin() {
      try {
        var raw = sessionStorage.getItem("xguo_raven_from");
        sessionStorage.removeItem("xguo_raven_from");
        if (!raw) return null;
        var parsed = JSON.parse(raw);
        if (parsed && (Date.now() - parsed.at) < 4500 && parsed.x > 0 && parsed.y > 0) {
          return { x: clamp(parsed.x, 40, viewW - 40), y: clamp(parsed.y, 40, viewH - 40) };
        }
      } catch (_e) {}
      return null;
    }

    function onEnvChange() {
      palette = readPalette();
      resizeViewport();
      measurePerches();
      if (isPaused()) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        snapAllTo(activePerch, null);
        stepAndDraw(performance.now() / 1000, 0, true);
      } else {
        schedule();
      }
    }

    window.addEventListener("resize", onEnvChange);
    reducedQuery.addEventListener("change", onEnvChange);
    themeQuery.addEventListener("change", onEnvChange);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        lastMs = performance.now();
        schedule();
      }
    });

    /* Initialize on the best visible perch */
    resizeViewport();
    measurePerches();
    activePerch = chooseBestPerch(null);
    dockHoldButton(activePerch);

    var prevOrigin = isPaused() ? null : readPreviousTabOrigin();
    /* Only animate cross-tab swoop if the previous perch was noticeably elsewhere on screen */
    if (prevOrigin && Math.hypot(prevOrigin.x - activePerch.cx, prevOrigin.y - activePerch.cy) < 48) {
      prevOrigin = null;
    }
    snapAllTo(activePerch, prevOrigin);
    document.documentElement.dataset.ravenLiving = "true";
    stepAndDraw(performance.now() / 1000, 0.016, isPaused());
    schedule();
  }

  function start() {
    if (!document.querySelector("[data-perch]")) return;

    Promise.all([
      loadImage(ROOT_URL + "/raven.svg"),
      loadImage(ROOT_URL + "/raven-soar.svg")
    ]).then(function (imgs) {
      var perchCells = null;
      var miniCells = null;
      var soarCells = null;

      if (imgs[0]) {
        try {
          perchCells = sampleCanvasGrid(imgs[0], 60, 45, -1, -1);
          miniCells = sampleCanvasGrid(imgs[0], 36, 27, 29, 3);
        } catch (_e) {}
      }
      if (imgs[1]) {
        try {
          soarCells = sampleCanvasGrid(imgs[1], 60, 45, -1, -1);
        } catch (_e) {}
      }

      var perchModel = cellsToModel(perchCells || rowsToCells(FALLBACK_PERCH_60), 60, 45, -0.82, 0.57);
      var miniModel = cellsToModel(miniCells || rowsToCells(FALLBACK_MINI_36), 36, 27, -0.82, 0.57);
      var soarModel = cellsToModel(soarCells || rowsToCells(FALLBACK_SOAR_60), 60, 45, -0.78, -0.45);

      var evalScene = createSceneEvaluator(perchModel, miniModel, soarModel);
      bootWithModels(evalScene, perchModel);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
