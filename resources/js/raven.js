// A plucked string becomes a raven, then a raven plucks the string.
(() => {
  const $ = selector => document.querySelector(selector);
  const canvas = $("canvas.living-raven");
  const ctx = canvas?.getContext("2d");
  if (!ctx) return;

  const {sin, cos, PI, exp, min, max, abs} = Math;
  const mix = (a, b, u) => a + (b - a) * u;
  const ease = u => (1 - cos(PI * max(0, min(1, u)))) / 2;
  const ring = t => t > 0 ? sin(6 * t) * exp(-1.8 * t) : 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const button = $(".raven-motion");
  const thread = $(".home-thread");
  const hero = $(".home-intro");

  // Time zero is the first landing. The last coil fades seven seconds after arrival.
  const start = -7, release = 42, arrival = release + 4, finish = arrival + 7;

  // Sample the outline once, in grid units relative to the feet.
  const outline = new Path2D(`
    M -30 -6 Q -30 -11 -24 -14 L 4 -29 Q 10 -37 15 -31 L 18 -30
    L 11 -27 Q 11 -17 -2 -10 L -3 -6 L 5 0 L 1 0
    L -5 -2 L -4 -4 L -8 -10 Q -14 -13 -21 -10 Z`);
  const wing = new Path2D("M -16 -13 Q -7 -20 2 -23 Q 2 -17 -16 -13");
  const bird = [];
  for (let y = -34; y <= 0; y++) {
    for (let x = -30; x <= 18; x++) {
      if (!ctx.isPointInPath(outline, x, y) || (x === 10 && y === -30)) continue; // eye
      const highlight = y < -28 || ctx.isPointInPath(wing, x, y);
      bird.push({x, y, color: highlight ? "light" : "mid"});
    }
  }

  const colors = {water: "", bark: "", mid: "", light: ""};
  const plucks = [[start, .88]]; // [seconds, fraction along the string]
  let width, height, cx, base, radius, scale, line, focus;
  let time = start, last = 0, frame = 0, paused = false, visible = true;
  const still = () => paused || reduced.matches;

  function measure() {
    const photo = $(".hero-portrait").getBoundingClientRect();
    const band = thread.getBoundingClientRect();
    width = document.documentElement.clientWidth;
    height = Math.ceil(band.bottom + scrollY);
    radius = photo.width / 2;
    cx = photo.left + radius;
    base = photo.bottom + scrollY;
    scale = max(1, min(radius, (cx - radius - 6) / 1.72));
    line = {x: band.left, y: height - band.height / 2, width: band.width};
    const dpr = min(devicePixelRatio, 3);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.height = height + "px";
    ctx.scale(dpr, dpr);
    const css = getComputedStyle(document.documentElement);
    for (const key in colors) colors[key] = css.getPropertyValue("--raven-" + key);
    schedule();
  }

  function dot(x, y, r, color, alpha = .88) {
    // Keep the dots outside the portrait as they pass underneath it.
    const rim = (radius + 9) ** 2 - (x - cx) ** 2;
    if (rim > 0) y = max(y, base - radius + Math.sqrt(rim));
    ctx.fillStyle = colors[color];
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * PI);
    ctx.fill();
  }

  // Sine modes vanish at both ends. Each tap excites them at its own position.
  function drawWave() {
    while (plucks.length && (reduced.matches || time - plucks[0][0] > 4)) plucks.shift();
    const modes = Array.from({length: 12}, (_, i) => {
      const k = (i + 1) * PI;
      return plucks.reduce((sum, [at, u]) => {
        const age = time - at;
        return sum + 16 * sin(k * u) * sin(k * .52 * age) * exp(-1.5 * age) / k;
      }, 0);
    });
    const count = min(92, max(1, Math.round(line.width / 7.4)));
    for (let i = 0; i <= count; i++) {
      const u = i / count, x = line.x + u * line.width;
      const edge = sin(PI * u);
      const dy = modes.reduce((sum, a, j) => sum + a * sin((j + 1) * PI * u), 0);
      const lift = focus ? 4 * exp(-(((x - focus) / 37) ** 2)) : 0;
      const energy = min(1, abs(dy) / 6 + lift / 4);
      dot(x, line.y + 13 * Math.tanh(dy / 13) - lift, 1 + .5 * edge,
        energy > .2 ? "water" : "mid", .05 + .43 * edge + .5 * energy);
    }
  }

  // A perched dot stays put. In flight it follows the same path in either direction.
  function brushAt(t) {
    if (t >= 0 && t <= release) return dot;
    let index = 0;
    return (x, y, size, color) => {
      // Scatter adjacent feathers along five strands.
      const i = index++;
      const u = (37 * i % 157) / 156;
      const seed = (i * .618033989) % 1; // golden ratio spacing
      const age = t < 0 ? t - start - 2.3 * (1 - u)
                        : arrival - t + 1.5 * (1 - u) + .55 * seed;
      const p = age / (arrival - release);
      const angle = 2 * PI * (3 * u + i / 5) + 2.4 * t;
      const coil = sin(PI * u) * ease(1 + age / (t < 0 ? .9 : 4));
      const lane = min(width - 6, cx + 390) - seed * min(40, width * .023);
      const rim = base + scale * (.20 + .15 * seed);
      const fromX = mix(line.x + u * line.width, lane, ease(p / .35));
      const fromY = mix(line.y + 15 * coil * sin(angle), rim, ease((p - .24) / .38));
      const spread = ease((p - .55) / .45);
      const alpha = mix((.51 + .34 * cos(angle)) * coil, .88, spread);
      dot(mix(fromX, x, spread), mix(fromY, y, spread), mix(1, size, spread),
        spread < .6 ? "water" : color, alpha);
    };
  }

  function drawRaven(t) {
    const paint = brushAt(t);
    // The same turn that flips the silhouette lifts its feet in a half-sine hop.
    const turnAt = at => ease((t - at) / .55);
    const turn = turnAt(9) - turnAt(15.6) + turnAt(31.2);
    const hop = sin(PI * turn);
    const tug = ease((t - 40.3) / 1.2) - ease((t - 41.8) / .25);
    const flex = .08 * ease((t - 24.3) / .5) + .14 * ring(t - 24.6) - .12 * ring(t - release + .1);
    const span = radius + 1.64 * scale;

    function branch(x) {
      const q = x / (radius + .65 * scale);
      const bend = (.28 - flex - .08 * tug) * max(0, q) ** 2.6;
      return base + scale * (.22 - .37 * sin(1.62 * q) ** 2 - bend + .01 * sin(12 * q));
    }

    for (let i = 0; i < 190; i++) {
      const u = i / 190, x = span * (2 * u - 1);
      paint(cx + x, branch(x), scale * mix(.020, .011, u), "bark");
    }
    for (const [root, side] of [[-.89, -1], [-.56, 1], [.36, 1], [.65, 1], [.88, -1]]) {
      const x = root * span, y = branch(x);
      for (let i = 0; i < 16; i++) {
        const u = i / 15;
        const leaf = sin(PI * u) * (i % 2 ? 1 : -1);
        paint(cx + x + scale * .22 * side * u, y - scale * (.19 * u + .05 * leaf),
          .87, i < 6 ? "bark" : "light");
      }
    }

    // During the crossing, the bird narrows to a ribbon and opens facing back.
    const perch = radius + scale * (.76 + .20 * turn);
    const facing = cos(PI * turn);
    const breath = .32 * sin(t * 1.4);
    const tilt = .08 * sin(t * 1.6) + .47 * tug + (focus ? .15 : 0);
    bird.forEach(({x, y, color}, i) => {
      const nod = sin(ease((-y - 14) / 10) * tilt);
      const dx = x - (y + 25) * nod;
      const dy = y + (x - 8) * nod + breath * y / 34;
      const yaw = dx * facing + 6 * hop * sin(i * 37);
      const cross = ease((t - 21.5 - .013 * (18 - x) - .21 * sin(i * 37)) / 2.5);
      const swirl = sin(PI * cross);
      const side = 2 * cross - 1;
      const px = cx + side * (perch - scale * .031 * yaw);
      const py = branch(perch * side) + scale * (.031 * dy * (1 - swirl) - .07 * hop);
      const braid = swirl * scale * (.06 + .09 * sin(i * 19 + 6 * t));
      paint(px, py + braid, scale * .015, swirl > .3 ? "water" : color);
    });
  }

  function draw(now) {
    frame = 0;
    const dt = last && !still() ? min(.05, (now - last) / 1000) : 0;
    if (time < arrival && time + dt >= arrival) plucks.push([arrival, .82]);
    time += dt;
    last = now;

    ctx.clearRect(0, 0, width, height);
    drawWave();
    const t = reduced.matches ? 3 : time;
    if (t < finish) drawRaven(t);
    if (!still() && (t < finish || plucks.length)) schedule();
  }

  function schedule() {
    if (visible && !frame) frame = requestAnimationFrame(draw);
  }

  thread.onpointerdown = thread.onpointermove = event => {
    if (still()) return;
    plucks.push([time, (event.clientX - line.x) / line.width]);
    if (plucks.length > 5) plucks.shift();
    schedule();
  };

  for (const link of hero.querySelectorAll(".home-link")) {
    link.onpointerenter = link.onfocus = () => look(link);
    link.onpointerleave = link.onblur = () => look(null);
  }
  function look(link) {
    if (still()) return;
    const rect = link?.getBoundingClientRect();
    focus = rect && rect.left + rect.width / 2;
    schedule();
  }

  $("nav#main").append(button);
  button.hidden = false;
  button.onclick = () => {
    paused = !paused;
    button.setAttribute("aria-pressed", String(paused));
    button.title = button.ariaLabel = paused ? "Resume motion" : "Hold still";
    last = 0;
    schedule();
  };

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    schedule();
  }).observe(canvas);
  new ResizeObserver(measure).observe(hero);
  window.addEventListener("resize", measure);
  matchMedia("(prefers-color-scheme: dark)").onchange = measure;
  reduced.onchange = schedule;
  document.documentElement.dataset.ravenLiving = "true";
  measure();
})();
