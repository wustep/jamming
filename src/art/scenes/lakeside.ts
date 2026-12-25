import { makeRng } from "@/music/rng";

// The paint and the moving pencil marks have to meet at the same waterline.
export function landscape(w: number, h: number, horizon: number, boat: number) {
  return {
    w, h, lake: horizon, boat, u: Math.min(w / 740, h / 820),
    sun: w * 0.54, sky: horizon * 0.59, radius: Math.min(horizon * 0.19, w * 0.09),
    ground: horizon + Math.min(h * 0.17, w * 0.23),
  };
}

export type Landscape = ReturnType<typeof landscape>;

// Paint once at stage size, including on rotation. Only the SVG parts move.
export function lakeside(canvas: HTMLCanvasElement, { w, h, u, lake, sun, sky, radius, ground }: Landscape) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const c = context;
  const dpr = Math.min(2, window.devicePixelRatio);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  c.scale(dpr, dpr);
  c.lineJoin = c.lineCap = "round";
  const rng = makeRng(328);
  const rand = (a: number, b: number) => a + (b - a) * rng.next();
  const pen = (color: string, width: number) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  };
  const line = (x: number, y: number, dx: number, dy: number, color: string, width = 1) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + dx, y + dy);
    pen(color, width);
  };
  const dot = (x: number, y: number, r: number, color: string | CanvasGradient) => {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  };
  const halo = (x: number, y: number, r: number, color: string) => {
    const glow = c.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, color);
    glow.addColorStop(1, color.slice(0, 7) + "00");
    dot(x, y, r, glow);
  };
  function wash(top: number, bottom: number, stops: string[]) {
    const gradient = c.createLinearGradient(0, top, 0, bottom);
    stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color));
    return gradient;
  }

  // The tail of the blue hour. Dry streaks of peach catching the last light.
  c.fillStyle = wash(0, lake, ["#111c43", "#394880", "#916ba3", "#f48c90", "#ffb276", "#ffeabc"]);
  c.fillRect(0, 0, w, lake + 1);
  halo(sun, lake, lake * 1.55, "#ffc18668");
  for (let i = 0; i < w / 7; i++) {
    const x = rand(0, w), y = rand(0, lake * 0.65), r = rand(0.5, 1.55) * u;
    c.globalAlpha = rand(0.4, 1);
    dot(x, y, r, "#fff9d7");
    if (i % 8 === 3) {
      line(x - r * 2.7, y, r * 5.4, 0, "#fff7cc", r * 0.84);
      line(x, y - r * 3.7, 0, r * 7.4, "#fff7cc", r * 0.84);
      halo(x, y, r * 7, "#fff8c566");
    }
  }
  c.globalAlpha = 1;
  halo(sun, sky, radius * 3.8, "#ffdb8dbb");
  dot(sun, sky, radius, wash(sky - radius, sky + radius, ["#fffde1", "#ffdf9c"]));
  dot(sun, sky, radius * 1.085, "#fff5cd24");
  for (let i = 0; i < 32; i++) {
    const x = rand(0, w), y = rand(lake * 0.32, lake * 0.92);
    if (Math.abs(x - sun) < radius * 1.8 && y < sky + radius * 0.6) continue;
    const length = rand(36, 190) * u;
    c.globalAlpha = rand(0.1, 0.5);
    for (let j = 0; j < 9; j++) {
      const a = rand(-0.7, 0.4), b = rand(a + 0.1, 0.95);
      line(x + length * a, y - j * u - a * 6 * u, length * (b - a), (a - b) * 6 * u, j < 3 ? "#ffdfaf" : "#fcb3a6", rand(0.9, 3) * u);
    }
  }
  c.globalAlpha = 1;
  // Uneven ridgelines, each with two pencils for its lit and shaded faces.
  for (const [layer, color] of ["#955b85", "#624f80", "#38446d", "#203955"].entries()) {
    const peaks = [0.7, 0.6, 0.83, 0.42, 0.7, 0.33, 0.26, 0.13, 0.22, 0.32, 0.66, 0.44, 0.74, 0.78, 0.53];
    const ridge: [number, number][] = [];
    c.beginPath();
    c.moveTo(-2, lake);
    for (let x = -2; x < w + 5; x += 2) {
      const t = Math.min(peaks.length - 1.01, Math.max(0, (x / w) * (peaks.length - 1) + Math.sin(layer * 4 + x / w * 6) * 0.83));
      const a = Math.floor(t);
      const peak = peaks[a] + (peaks[a + 1] - peaks[a]) * (t - a);
      const teeth = 0.022 * Math.sin(t * 12 + layer) + 0.012 * Math.cos(t * 21 - layer) + rand(-0.012, 0.012);
      const y = lake - (peak + teeth) * lake * (0.56 - layer * 0.15);
      ridge.push([x, y]);
      if (layer === 3) c.lineTo(x - 1, y - rand(1, 8) * u);
      c.lineTo(x, y);
    }
    c.lineTo(w + 4, lake + 2);
    c.lineTo(-2, lake + 2);
    c.fillStyle = wash(lake * 0.6, lake + 3, [color, layer < 2 ? "#e29b99" : color]);
    c.fill();
    c.save();
    c.clip();
    // Broken, tapering strokes of last light on the faces toward the sun.
    if (layer < 2) {
      for (const [x, y] of ridge) {
        const side = Math.sign(sun - x);
        const height = Math.max(0, lake * (0.75 + 0.075 * layer) - y);
        const snow = height * (0.28 + 0.14 * Math.sin(x / (u * 8)) + rand(-0.15, 0.17));
        line(x, y, side * snow * rand(0.55, 0.85), snow + u, layer ? "#ffb08e55" : "#ffdcacaa", 2);
      }
    }
    for (let j = 0; j < w * 0.8; j++) {
      const x = rand(0, w), y = rand(lake * 0.6, lake);
      line(x, y, rand(3, 60) * u, rand(-46, -7) * u, "#fff1d718", rand(0.4, 1.2));
    }
    c.restore();
  }
  // Ripples and a slim trail of reflected light.
  c.fillStyle = wash(lake, ground, ["#faad87", "#c1839b", "#7e78a4", "#3b5483"]);
  c.fillRect(0, lake, w, ground - lake + 6);
  // Glimpses of the far bank broken up by the swell. Copy thin strips only
  // from above the water, so the reflection never samples its own ripples.
  for (let y = 0; y < ground - lake; y += 2) {
    const drift = rand(-6, 6) * u;
    c.globalAlpha = 0.36 * (1 - y / (ground - lake));
    c.drawImage(canvas, 0, (lake - y * 0.82 - 2) * dpr, canvas.width, 2 * dpr, drift, lake + y, w, 2);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < w * 0.46; i++) {
    const y = rand(lake + 1, ground), gold = i % 3 === 0;
    const reach = (y - lake) * 0.6 + radius;
    const x = gold ? sun + rand(-1, 1) * rand(0, reach) : rand(0, w);
    line(x, y, rand(4, 43) * u, rand(-0.65, 0.65), gold ? "#ffe7b6b0" : "#ffd6c35b", rand(0.7, 2.5) * u);
  }
  for (let i = 0; i < w / 20; i++) {
    const x = rand(0, w);
    dot(x, lake - rand(1, 6) * u, rand(0.6, 1.8) * u, "#ffdfa3");
    line(x, lake + 1, 0, rand(2, 9) * u, "#ffdd9766", 1.5 * u);
  }

  // Firs frame the valley, down to the short ones along the shore.
  function fir(x: number, bottom: number, height: number, ink: string) {
    const top = bottom - height;
    line(x, top, 0, height, ink, height / 165);
    for (let j = 1; j < 42; j++) {
      const t = (j - 1) / 48, base = top + t * height;
      for (const side of [-1, 1]) {
        const length = height * side * rand(0.115, 0.225) * (t + 0.075);
        const tip = base + height * rand(0.03, 0.068) * (0.55 + t);
        c.beginPath();
        c.moveTo(x, base);
        for (let k = 1; k <= 7; k++) {
          const dx = length * k / 7;
          c.lineTo(x + dx, base + (tip - base) * k / 7 + rand(-0.006, 0.012) * height);
          c.lineTo(x + dx * 0.86, base + (tip - base) * k / 7 + 0.019 * height);
        }
        c.lineTo(x, base + height * 0.06);
        c.fillStyle = ink;
        c.fill();
      }
    }
  }
  for (const side of [0, 1]) {
    const at = (f: number) => w * (side ? 1 - f : f);
    for (let i = 0; i < 38; i++) {
      const distance = rand(0, 0.38);
      fir(at(distance), ground, (ground - lake) * (1.45 - distance * 3) * rand(0.74, 1.25), "#354e5b");
    }
    for (const d of [0.13, 0.081, 0.035, -0.013]) {
      fir(at(d), ground + 20, ground * (0.95 - d * 4.2 + rand(-0.11, 0.13)), d > 0.05 ? "#263e51" : "#202e42");
    }
  }

  // A clearing with warm lamplight at its centre, long grass at the edges.
  const edge = (x: number) => ground - 30 * u * Math.cos(2 * Math.PI * x / w) - 20 * u;
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x < w + 3; x += 2) c.lineTo(x, edge(x) - rand(0, 9) * u);
  c.lineTo(w, h);
  c.fillStyle = wash(ground - 50 * u, h, ["#355365", "#547669", "#718664", "#506d62", "#203749"]);
  c.fill();
  c.save();
  c.clip();
  c.translate(w / 2, ground + (h - ground) * 0.43);
  c.scale(w, h - ground);
  halo(0, 0, 0.6, "#ffd889bd");
  c.restore();
  for (const x of [0, w]) halo(x, h, (h - ground) * 0.83, "#192d47a6");
  for (let i = 0; i < w * 1.1; i++) {
    const x = rand(0, w), y = rand(edge(x), h);
    line(x, y, rand(2, 34) * u, rand(-4, 1) * u, rng.chance(0.5) ? "#ffeaa145" : "#30234128", rand(0.5, 2.1) * u);
  }
  for (let i = 0; i < w * 0.16; i++) {
    const x = rand(0, w), y = rand(edge(x), h);
    const height = rand(3, 11) * u;
    for (let j = -1; j <= 1; j++) line(x + j * u, y, (j + 0.5) * height * 0.45, -height * rand(0.35, 1), "#394f505e", u * 1.4);
  }
  for (let i = 0; i < w * 0.44; i++) {
    const x = rand(0, w), y = rand(h * 0.94, h * 1.05);
    const length = (0.24 + Math.pow(Math.abs(x * 2 / w - 1), 4)) * rand(30, 142) * u;
    const dx = rand(-0.5, 0.5) * length;
    const ink = rng.pick(["#192a43", "#29434c", "#366457", "#73935d"]);
    line(x, y, dx, -length, ink, rand(1.5, 3.2) * u);
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + dx / 2, y - length / 2, x + side * length * 0.48, y - length * rand(0.32, 1));
      c.quadraticCurveTo(x + side * 4 * u, y - length * 0.27, x, y);
      c.fillStyle = ink;
      c.fill();
    }
    if (rng.chance(0.22)) {
      const color = rng.pick(["#ffd477", "#f6aba2", "#ffecc3"]);
      for (let j = 0; j < 5; j++) dot(x + dx + Math.cos(j * 1.257) * 3 * u, y - length + Math.sin(j * 1.257) * 3 * u, 2.6 * u, color);
      dot(x + dx, y - length, 2.1 * u, "#e58945");
    }
  }

  // Two lengths of slack cable hung above the band.
  for (const [a, b, dip] of [[-0.07, 0.48, 0.28], [0.48, 1.1, 0.23]]) {
    const sag = (t: number) => lake * (dip * 4 * t * (1 - t) - 0.07);
    c.beginPath();
    c.moveTo(w * a, sag(0));
    c.quadraticCurveTo(w * (a + b) / 2, sag(0) + lake * dip * 2, w * b, sag(1));
    pen("#242c42", 2.2 * u);
    const count = Math.round(w * (b - a) / (69 * u));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.35) / count, x = w * (a + (b - a) * t);
      const y = sag(t), r = rand(4.4, 6.4) * u, drop = rand(5, 15) * u;
      line(x, y, 0, drop, "#28283a", 1.9 * u);
      line(x, y + drop - 2 * u, 0, 4 * u, "#262535", 6.5 * u);
      const bulb = y + drop + r;
      halo(x, bulb, r * 5.7, "#ffb33482");
      halo(x, bulb, r * 2.5, "#ffdb69c9");
      dot(x, bulb, r, "#ffda82");
      dot(x - u, bulb - u, r * 0.78, "#fff9d6");
    }
  }
}
