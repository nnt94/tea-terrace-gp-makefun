// The four highland circuits of Tea Terrace GP. Each track is a closed
// Catmull-Rom loop through hand-placed control points in a 2600x1800 world;
// the road is drawn and driven as a ribbon of fixed half-width around the
// sampled centreline, so physics, AI, the minimap and lap timing all read
// the same samples.

export const ROAD_HALF = 96; // half the road width, world units

const THEMES = {
  terraces: {
    name: 'Tea Terraces', sky: '#bfe3c8', ground: '#5d9c4e', groundAlt: '#4c8a3f',
    contour: '#79b866', road: '#8a6f4d', roadEdge: '#f4ead2', kerbA: '#c8452c',
    kerbB: '#f7f2e2', decor: 'tea', decorColor: '#2f6b33', accent: '#ffd94d',
    water: '#7fc7c2',
  },
  bamboo: {
    name: 'Bamboo Mist', sky: '#cfe8dd', ground: '#3e7d5b', groundAlt: '#336b4d',
    contour: '#579a72', road: '#6e6250', roadEdge: '#e8f0dc', kerbA: '#2e8b74',
    kerbB: '#f2f5e4', decor: 'bamboo', decorColor: '#1f5c3d', accent: '#aef0c1',
    water: '#8fd0c8',
  },
  salt: {
    name: 'Salt Fields', sky: '#f6e3d3', ground: '#e9dcc8', groundAlt: '#ddcdb2',
    contour: '#f7efe0', road: '#9b7b5e', roadEdge: '#fffaf0', kerbA: '#d96f4e',
    kerbB: '#fff6e8', decor: 'salt', decorColor: '#ffffff', accent: '#ff9d5c',
    water: '#f2b8a0',
  },
  indigo: {
    name: 'Indigo Highlands', sky: '#d5dcf5', ground: '#4a5d9e', groundAlt: '#3e4f8a',
    contour: '#6274b5', road: '#5b5470', roadEdge: '#e6e9ff', kerbA: '#e8b84b',
    kerbB: '#f4f1e2', decor: 'indigo', decorColor: '#2c3a75', accent: '#ffd94d',
    water: '#93a7e8',
  },
};

// Control points wind clockwise; the first point is the start/finish line.
const LOOPS = {
  terraces: [
    [420, 1420], [900, 1500], [1420, 1460], [1880, 1560], [2240, 1380],
    [2180, 1010], [1860, 900], [1960, 560], [2240, 300], [1880, 180],
    [1420, 320], [1080, 180], [700, 260], [420, 520], [640, 820],
    [380, 1080],
  ],
  bamboo: [
    [460, 1500], [1020, 1400], [1500, 1540], [2050, 1440], [2280, 1120],
    [1980, 860], [2240, 540], [2020, 240], [1560, 360], [1180, 200],
    [760, 380], [420, 300], [300, 700], [560, 980], [340, 1240],
  ],
  salt: [
    [400, 900], [760, 1320], [1300, 1420], [1820, 1300], [2220, 1420],
    [2320, 980], [1960, 760], [2080, 420], [1760, 200], [1300, 340],
    [900, 180], [520, 340], [300, 620],
  ],
  indigo: [
    [500, 1460], [980, 1560], [1480, 1400], [1960, 1520], [2300, 1240],
    [2060, 920], [2280, 620], [1980, 300], [1520, 440], [1120, 240],
    [720, 420], [380, 260], [280, 640], [540, 900], [320, 1200],
  ],
};

export const TRACK_KEYS = ['terraces', 'bamboo', 'salt', 'indigo'];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample one loop into evenly usable centreline points with tangent, normal
// and cumulative arc length. Samples are ~14 world units apart.
export function buildTrack(key) {
  const pts = LOOPS[key];
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < 24; j++) raw.push(catmull(p0, p1, p2, p3, j / 24));
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    const [px, py] = raw[(i - 1 + raw.length) % raw.length];
    let tx = nx - px, ty = ny - py;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    if (i > 0) length += Math.hypot(x - raw[i - 1][0], y - raw[i - 1][1]);
    samples.push({ x, y, tx, ty, nx: -ty, ny: tx, s: length });
  }
  length += Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);
  return { key, theme: THEMES[key], samples, length, half: ROAD_HALF };
}

// Point on the centreline at arc distance s (wraps), offset sideways by lane.
export function pointAt(track, s, lane = 0) {
  const L = track.length;
  const w = ((s % L) + L) % L;
  const sm = track.samples;
  let lo = 0, hi = sm.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sm[mid].s < w) lo = mid + 1; else hi = mid;
  }
  const a = sm[(lo - 1 + sm.length) % sm.length], b = sm[lo % sm.length];
  const seg = (b.s - a.s + L) % L || 1;
  const t = Math.min(1, Math.max(0, ((w - a.s + L) % L) / seg));
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  const tx = a.tx + (b.tx - a.tx) * t, ty = a.ty + (b.ty - a.ty) * t;
  const m = Math.hypot(tx, ty) || 1;
  return {
    x: x + (-ty / m) * lane, y: y + (tx / m) * lane,
    tx: tx / m, ty: ty / m, angle: Math.atan2(ty, tx),
  };
}

// Nearest centreline sample to (x, y), searching a window around the last
// known index so progress never jumps across the infield.
export function nearestOnTrack(track, x, y, hint = 0) {
  const sm = track.samples, n = sm.length;
  let best = hint, bestD = Infinity;
  for (let k = -25; k <= 35; k++) {
    const i = ((hint + k) % n + n) % n;
    const dx = x - sm[i].x, dy = y - sm[i].y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > 300 * 300) { // staged far from the hint: fall back to a full scan
    for (let i = 0; i < n; i++) {
      const dx = x - sm[i].x, dy = y - sm[i].y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const p = sm[best];
  const lane = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, s: p.s, lane, dist: Math.sqrt(bestD) };
}

// Deterministic scenery scatter (seeded) so every load plants the same
// tea bushes / bamboo / salt piles / indigo vats, kept off the road.
export function scatterDecor(track, seed) {
  let a = seed >>> 0;
  const rnd = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const decor = [];
  for (let i = 0; i < 900 && decor.length < 340; i++) {
    const x = 60 + rnd() * 2480, y = 60 + rnd() * 1680;
    let clear = true;
    for (let j = 0; j < track.samples.length; j += 6) {
      const p = track.samples[j];
      const dx = x - p.x, dy = y - p.y;
      if (dx * dx + dy * dy < 175 * 175) { clear = false; break; }
    }
    if (clear) decor.push({ x, y, r: 12 + rnd() * 26, k: rnd() });
  }
  return decor;
}
