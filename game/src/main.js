// Tea Terrace GP — race engine. Eight karts (you + 7 AI rivals) over 3 laps
// on four terraced highland circuits: drift mini-turbos, slipstreaming,
// six position-weighted items, live standings, minimap and a finish panel.
// Pure canvas + WebAudio, no assets, no network.

import { TRACK_KEYS, buildTrack, pointAt, nearestOnTrack, scatterDecor } from './tracks.js';
import { ITEMS, BOX_ROWS, BOX_LANES, BOX_RESPAWN, drawItem } from './items.js';
import { draw, CHIPS, VIEW_W, VIEW_H } from './render.js';
import { ensureAudio, setEngine, sfx, toggleMute } from './audio.js';

const LAPS = 3;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seedBase = Number(params.get('seed') || 7);
let rngState = seedBase * 2654435761 >>> 0;
function rnd() {
  rngState |= 0; rngState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const RIVALS = [
  { name: 'Mina', color: '#e84a6f', dark: '#8f2545', helmet: '#ffd1dc', suit: '#5b1f33' },
  { name: 'Bao', color: '#3a86ff', dark: '#1d4e9e', helmet: '#d6e8ff', suit: '#173a6b' },
  { name: 'Suki', color: '#ff9f1c', dark: '#9e5c08', helmet: '#ffe8c2', suit: '#6b3f0e' },
  { name: 'Taro', color: '#9b5de5', dark: '#5a2d99', helmet: '#e8dcff', suit: '#3a1f66' },
  { name: 'Linh', color: '#00b4a2', dark: '#00685c', helmet: '#c8f5ee', suit: '#083f38' },
  { name: 'Kofi', color: '#f15bb5', dark: '#96266e', helmet: '#ffd6ee', suit: '#5c1745' },
  { name: 'Anya', color: '#8ac926', dark: '#4d7513', helmet: '#eaf7c8', suit: '#2f4a0c' },
];

const S = {
  trackIdx: 0, track: null, decor: [], karts: [], boxes: [], traps: [],
  projectiles: [], particles: [], standings: [],
  cam: { x: 0, y: 0, scale: 0.84 },
  phase: 'count', countT: 3.2, raceT: 0, time: 0,
  message: '', msgT: 0, paused: false, finishedCount: 0, frozen: false,
};

const keys = new Set();
let lastCountShown = 4;

function makeKart(i, def, isPlayer) {
  return {
    ...def, isPlayer, number: i + 1, seed: i * 1.7,
    x: 0, y: 0, vx: 0, vy: 0, angle: 0, idx: 0, s: 0, lane: 0,
    lap: 0, progress: 0, position: i + 1, item: null,
    boostT: 0, shield: false, starT: 0, spinT: 0, magnetT: 0,
    drift: 0, driftCharge: 0, finished: false, finishT: 0,
    lapStart: 0, bestLap: 0, skill: 0.93 + rnd() * 0.1,
    lanePref: (rnd() - 0.5) * 90, aiItemT: 2 + rnd() * 4, offroad: false,
  };
}

function placeOnGrid() {
  S.karts.forEach((kart, i) => {
    const back = 70 + Math.floor(i / 2) * 74;
    const lane = i % 2 ? 44 : -44;
    const p = pointAt(S.track, -back, lane);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = 0; kart.vy = 0; kart.lap = 0; kart.progress = -back; // lap 0 = on the grid, before the line
    kart.item = null; kart.boostT = 0; kart.shield = false; kart.starT = 0;
    kart.spinT = 0; kart.magnetT = 0; kart.drift = 0; kart.driftCharge = 0;
    kart.finished = false; kart.finishT = 0; kart.bestLap = 0; kart.lapStart = 0;
    const near = nearestOnTrack(S.track, kart.x, kart.y, 0);
    kart.idx = near.index; kart.s = near.s; kart.lane = near.lane;
  });
}

function placeBoxes() {
  S.boxes = [];
  for (const frac of BOX_ROWS) {
    for (const lane of BOX_LANES) {
      const p = pointAt(S.track, frac * S.track.length, lane);
      S.boxes.push({ x: p.x, y: p.y, active: true, respawnT: 0, phase: rnd() * 6.28 });
    }
  }
}

export function startRace(trackIdx = S.trackIdx) {
  S.trackIdx = ((trackIdx % 4) + 4) % 4;
  S.track = buildTrack(TRACK_KEYS[S.trackIdx]);
  S.decor = scatterDecor(S.track, 1000 + S.trackIdx * 777 + seedBase);
  if (!S.karts.length) {
    S.karts = [makeKart(0, {
      name: 'YOU', color: '#ffd94d', dark: '#9e7b08', helmet: '#fff3c2', suit: '#5c4a0c',
    }, true), ...RIVALS.map((r, i) => makeKart(i + 1, r, false))];
  }
  S.traps = []; S.projectiles = []; S.particles = [];
  S.phase = 'count'; S.countT = 3.2; S.raceT = 0; S.finishedCount = 0;
  S.message = ''; S.msgT = 0; S.paused = false; lastCountShown = 4;
  placeOnGrid();
  placeBoxes();
  updateStandings();
  snapCamera();
  announce(`${S.track.theme.name}: 3 laps against 7 rivals. Countdown started.`);
}

function announce(msg) { if (statusEl) statusEl.textContent = msg; }
function say(msg, secs = 2.4) { S.message = msg; S.msgT = secs; announce(msg); }

function snapCamera() {
  const p = S.karts[0];
  S.cam.x = p.x; S.cam.y = p.y;
}

function updateStandings() {
  S.standings = [...S.karts].sort((a, b) =>
    (b.finished - a.finished) ||
    (a.finished && b.finished ? a.finishT - b.finishT : b.progress - a.progress));
  S.standings.forEach((kart, i) => { kart.position = i + 1; });
}

function spawnParticles(x, y, n, color, speed, life, r = 4) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283, v = speed * (0.3 + rnd() * 0.7);
    S.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.5 + rnd() * 0.5), maxLife: life, color, r: r * (0.6 + rnd()),
    });
  }
}

function hitKart(kart, byName) {
  if (kart.starT > 0 || kart.finished) return;
  if (kart.shield) {
    kart.shield = false;
    spawnParticles(kart.x, kart.y, 14, '#6ec6ff', 160, 0.6);
    if (kart.isPlayer) { say('🫧 Bubble Shield blocked it!'); sfx.shield(); }
    return;
  }
  kart.spinT = 1.15;
  kart.boostT = 0;
  spawnParticles(kart.x, kart.y, 16, '#ffd94d', 200, 0.7);
  if (kart.isPlayer) { say(`💫 Spun out${byName ? ` by ${byName}` : ''}!`); sfx.hit(); }
  else if (byName === 'YOU') say(`🌶️ You spun ${kart.name}!`);
}

export function useItem(kart) {
  if (!kart.item || kart.spinT > 0 || S.phase === 'count') return;
  const item = kart.item;
  kart.item = null;
  if (item === 'turbo') {
    kart.boostT = Math.max(kart.boostT, 1.7);
    if (kart.isPlayer) { say('🍵 Turbo Tea!'); sfx.boost(); }
  } else if (item === 'shield') {
    kart.shield = true;
    if (kart.isPlayer) { say('🫧 Bubble Shield up'); sfx.shield(); }
  } else if (item === 'star') {
    kart.starT = 4.2; kart.boostT = Math.max(kart.boostT, 4.2);
    if (kart.isPlayer) { say('🏮 Star Lantern — invincible!'); sfx.boost(); }
  } else if (item === 'magnet') {
    kart.magnetT = 5;
    kart.boostT = Math.max(kart.boostT, 0.9);
    if (kart.isPlayer) { say('🔔 Magnet Bell — boxes come to you'); sfx.pickup(); }
  } else if (item === 'sticky') {
    const bx = kart.x - Math.cos(kart.angle) * 52;
    const by = kart.y - Math.sin(kart.angle) * 52;
    S.traps.push({ x: bx, y: by, owner: kart, armT: 1.2 });
    if (kart.isPlayer) say('🍙 Sticky Rice dropped');
  } else if (item === 'chili') {
    S.projectiles.push({
      x: kart.x + Math.cos(kart.angle) * 44, y: kart.y + Math.sin(kart.angle) * 44,
      angle: kart.angle, speed: 760, owner: kart, life: 2.6,
    });
    if (kart.isPlayer) { say('🌶️ Chili Shot away!'); sfx.boost(); }
  }
  spawnParticles(kart.x, kart.y, 10, ITEMS[item].color, 150, 0.5);
}

// Steering/throttle decision for one kart this step.
function driveInput(kart, dt) {
  if (kart.isPlayer) {
    const left = keys.has('arrowleft') || keys.has('a');
    const right = keys.has('arrowright') || keys.has('d');
    return {
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      throttle: (keys.has('arrowup') || keys.has('w')) ? 1 : 0,
      brake: keys.has('arrowdown') || keys.has('s'),
      drift: keys.has('shift') || keys.has(' '),
    };
  }
  // AI: aim at a point ahead on the centreline, in a wandering lane.
  const speed = Math.hypot(kart.vx, kart.vy);
  const look = 130 + speed * 0.55;
  const wobble = Math.sin(S.time * 0.35 + kart.seed * 3) * 26;
  const target = pointAt(S.track, kart.s + look, kart.lanePref + wobble);
  let diff = Math.atan2(target.y - kart.y, target.x - kart.x) - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const sharp = Math.abs(diff) > 0.62;
  kart.aiItemT -= dt;
  if (kart.item && kart.aiItemT <= 0 && S.phase === 'race') {
    useItem(kart);
    kart.aiItemT = 3 + rnd() * 5;
  }
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    throttle: sharp && speed > 330 ? 0.25 : 1,
    brake: sharp && speed > 430,
    drift: Math.abs(diff) > 0.5 && speed > 300,
  };
}

function stepKart(kart, dt) {
  const input = driveInput(kart, dt);
  const speed = Math.hypot(kart.vx, kart.vy);
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  const forwardSpeed = kart.vx * fx + kart.vy * fy;

  if (kart.spinT > 0) {
    kart.spinT -= dt;
    kart.angle += dt * 9;
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
  } else if (S.phase !== 'count') {
    const drifting = input.drift && Math.abs(input.steer) > 0.1 && forwardSpeed > 210;
    kart.drift = drifting ? input.steer : 0;
    const turnRate = (drifting ? 3.1 : 2.25) * Math.min(1, Math.abs(forwardSpeed) / 190 + 0.15);
    kart.angle += input.steer * turnRate * dt * (forwardSpeed < -10 ? -1 : 1);
    if (drifting) {
      kart.driftCharge = Math.min(1.4, kart.driftCharge + dt * 0.85);
      if (rnd() < 0.75) spawnParticles(
        kart.x - fx * 26, kart.y - fy * 26, 1,
        kart.driftCharge >= 1 ? '#7ed957' : 'rgba(255,255,255,0.9)', 60, 0.45, 5);
    } else if (kart.driftCharge >= 1) {
      kart.boostT = Math.max(kart.boostT, 1.05); // drift mini-turbo
      kart.driftCharge = 0;
      if (kart.isPlayer) { say('💨 Drift mini-turbo!'); sfx.boost(); }
    } else {
      kart.driftCharge = Math.max(0, kart.driftCharge - dt * 2.2);
    }
    // Engine, brake/reverse, boost and slipstream.
    let accel = 0;
    if (input.throttle) accel += 355;
    if (input.brake) accel -= forwardSpeed > 30 ? 520 : 190;
    if (kart.boostT > 0) accel += 620;
    let slip = 0;
    for (const other of S.karts) {
      if (other === kart) continue;
      const dx = other.x - kart.x, dy = other.y - kart.y;
      const ahead = dx * fx + dy * fy, side = Math.abs(dx * -fy + dy * fx);
      if (ahead > 50 && ahead < 190 && side < 42) slip = 1;
    }
    if (slip && input.throttle) accel += 150;
    kart.vx += fx * accel * dt;
    kart.vy += fy * accel * dt;
    // Grip: kill sideways velocity, less while drifting.
    const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
    const fwd = kart.vx * nfx + kart.vy * nfy;
    const lat = kart.vx * -nfy + kart.vy * nfx;
    const grip = drifting ? 2.1 : 9.5;
    const latKeep = Math.exp(-grip * dt);
    kart.vx = nfx * fwd + -nfy * lat * latKeep;
    kart.vy = nfy * fwd + nfx * lat * latKeep;
  }

  // Top speed + drag; grass/salt off the road is slow and dusty.
  kart.boostT = Math.max(0, kart.boostT - dt);
  kart.starT = Math.max(0, kart.starT - dt);
  kart.magnetT = Math.max(0, kart.magnetT - dt);
  const near = nearestOnTrack(S.track, kart.x, kart.y, kart.idx);
  kart.idx = near.index; kart.s = near.s; kart.lane = near.lane;
  kart.offroad = Math.abs(near.lane) > S.track.half - 6;
  let top = kart.isPlayer ? 452 : 452 * kart.skill;
  if (!kart.isPlayer) { // gentle rubber-banding keeps the pack honest
    const gap = S.karts[0].progress - kart.progress;
    top *= 1 + Math.max(-0.045, Math.min(0.06, gap / 9000));
  }
  if (kart.boostT > 0) top += 215;
  if (kart.offroad && kart.boostT <= 0) top = Math.min(top, 215);
  const sp = Math.hypot(kart.vx, kart.vy);
  if (sp > top) {
    const keep = Math.max(top / sp, Math.exp(-1.6 * dt));
    kart.vx *= keep; kart.vy *= keep;
  }
  const drag = kart.offroad ? 0.55 : 0.16;
  kart.vx *= Math.exp(-drag * dt); kart.vy *= Math.exp(-drag * dt);
  if (kart.offroad && sp > 140 && rnd() < 0.5) {
    spawnParticles(kart.x, kart.y + 14, 1, 'rgba(190,170,130,0.8)', 70, 0.6, 6);
  }
  if ((kart.boostT > 0 || kart.starT > 0) && rnd() < 0.9) {
    spawnParticles(kart.x - fx * 34, kart.y - fy * 34, 1,
      kart.starT > 0 ? '#ffd94d' : '#7ed957', 90, 0.4, 5);
  }
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.x = Math.max(40, Math.min(2560, kart.x));
  kart.y = Math.max(40, Math.min(1760, kart.y));

  // Lap + progress from centreline arc length, with wrap detection.
  const after = nearestOnTrack(S.track, kart.x, kart.y, kart.idx);
  const prevS = kart.s;
  kart.idx = after.index; kart.s = after.s; kart.lane = after.lane;
  if (S.phase === 'race' && !kart.finished) {
    if (prevS > S.track.length * 0.82 && after.s < S.track.length * 0.18) {
      kart.lap += 1;
      const lapTime = S.raceT - kart.lapStart;
      if (kart.lap > 1 && lapTime > 8) {
        kart.bestLap = kart.bestLap ? Math.min(kart.bestLap, lapTime) : lapTime;
      }
      kart.lapStart = S.raceT;
      if (kart.lap > LAPS) finishKart(kart);
      else if (kart.isPlayer) {
        say(kart.lap === LAPS ? '🔔 FINAL LAP!' : `Lap ${kart.lap} of ${LAPS}`);
        sfx.lap();
      }
    } else if (prevS < S.track.length * 0.18 && after.s > S.track.length * 0.82 && kart.lap > 0) {
      kart.lap -= 1; // drove backwards over the line
    }
  }
  kart.progress = (Math.min(kart.lap, LAPS + 1) - 1) * S.track.length + kart.s;
  if (kart.finished) kart.progress = LAPS * S.track.length + (1000 - kart.finishT);
}

function finishKart(kart) {
  kart.finished = true;
  kart.finishT = S.raceT;
  S.finishedCount += 1;
  updateStandings();
  if (kart.isPlayer) {
    S.phase = 'finish';
    say(kart.position === 1 ? '🏆 You cross first — you win!' : `🏁 Finished ${kart.position} of 8`);
    sfx.finish();
    spawnParticles(kart.x, kart.y, 90, '#ffd94d', 330, 1.6, 5);
    spawnParticles(kart.x, kart.y, 60, '#7ed957', 260, 1.4, 5);
    spawnParticles(kart.x, kart.y, 60, '#ff9f1c', 290, 1.5, 5);
  }
}

function stepWorld(dt) {
  S.time += dt;
  if (S.msgT > 0) S.msgT -= dt;
  if (S.phase === 'count') {
    S.countT -= dt;
    const shown = Math.ceil(S.countT);
    if (shown !== lastCountShown && shown >= 1 && shown <= 3) { sfx.count(false); lastCountShown = shown; }
    if (S.countT <= 0) {
      S.phase = 'race';
      say('GO! 🏁', 1.2);
      sfx.count(true);
      for (const kart of S.karts) kart.lapStart = 0;
    }
  } else {
    S.raceT += dt;
  }
  for (const kart of S.karts) stepKart(kart, dt);
  // Kart-on-kart bumps; a Star Lantern kart spins anyone it touches.
  for (let i = 0; i < S.karts.length; i++) for (let j = i + 1; j < S.karts.length; j++) {
    const a = S.karts[i], b = S.karts[j];
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 58) {
      const push = (58 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      if (a.starT > 0 && b.spinT <= 0) hitKart(b, a.isPlayer ? 'YOU' : a.name);
      if (b.starT > 0 && a.spinT <= 0) hitKart(a, b.isPlayer ? 'YOU' : b.name);
    }
  }
  // Item boxes (+ Magnet Bell pull).
  for (const box of S.boxes) {
    if (!box.active) {
      box.respawnT -= dt;
      if (box.respawnT <= 0) box.active = true;
      continue;
    }
    for (const kart of S.karts) {
      const dx = kart.x - box.x, dy = kart.y - box.y;
      const d = Math.hypot(dx, dy);
      if (kart.magnetT > 0 && d < 300 && d > 40 && !kart.item) {
        box.x += (dx / d) * 260 * dt;
        box.y += (dy / d) * 260 * dt;
      }
      if (d < 46 && !kart.item && kart.spinT <= 0 && S.phase === 'race') {
        box.active = false;
        box.respawnT = BOX_RESPAWN;
        kart.item = drawItem(kart.position, rnd);
        spawnParticles(box.x, box.y, 12, ITEMS[kart.item].color, 170, 0.55);
        if (kart.isPlayer) {
          say(`${ITEMS[kart.item].icon} ${ITEMS[kart.item].name} — press E`);
          sfx.pickup();
        }
        break;
      }
    }
  }
  // Traps and chili projectiles.
  for (const trap of S.traps) trap.armT -= dt;
  S.traps = S.traps.filter((trap) => {
    for (const kart of S.karts) {
      if (trap.armT > 0 && kart === trap.owner) continue;
      if (Math.hypot(kart.x - trap.x, kart.y - trap.y) < 42 && kart.spinT <= 0) {
        hitKart(kart, trap.owner.isPlayer ? 'YOU' : trap.owner.name);
        return false;
      }
    }
    return true;
  });
  S.projectiles = S.projectiles.filter((shot) => {
    shot.life -= dt;
    // Gentle homing toward the nearest rival ahead of the shooter.
    let best = null, bestD = 520;
    for (const kart of S.karts) {
      if (kart === shot.owner || kart.finished) continue;
      const d = Math.hypot(kart.x - shot.x, kart.y - shot.y);
      if (d < bestD) { bestD = d; best = kart; }
    }
    if (best) {
      const want = Math.atan2(best.y - shot.y, best.x - shot.x);
      let diff = want - shot.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      shot.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
    }
    shot.x += Math.cos(shot.angle) * shot.speed * dt;
    shot.y += Math.sin(shot.angle) * shot.speed * dt;
    if (rnd() < 0.8) spawnParticles(shot.x, shot.y, 1, '#ff8a5c', 40, 0.35, 4);
    for (const kart of S.karts) {
      if (kart === shot.owner) continue;
      if (Math.hypot(kart.x - shot.x, kart.y - shot.y) < 44) {
        hitKart(kart, shot.owner.isPlayer ? 'YOU' : shot.owner.name);
        return false;
      }
    }
    return shot.life > 0;
  });
  for (const p of S.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt); p.vy *= Math.exp(-2.2 * dt);
  }
  S.particles = S.particles.filter((p) => p.life > 0);
  updateStandings();
  // Camera follows the player with velocity lookahead.
  const player = S.karts[0];
  const tx = player.x + player.vx * 0.32, ty = player.y + player.vy * 0.32;
  const k = 1 - Math.exp(-4.5 * dt);
  S.cam.x += (tx - S.cam.x) * k;
  S.cam.y += (ty - S.cam.y) * k;
  setEngine(Math.min(1, Math.hypot(player.vx, player.vy) / 620), S.phase === 'race' && !S.paused);
}

// ---- Screenshot staging (?shot=cover|grid|salt|finish) -------------------
// Real game states, staged deterministically so the cover shows a race
// already running: karts mid-pack, an item in hand, boost flames lit.
function stageShot(kind) {
  if (kind === 'grid') {
    S.countT = 2.4;
    const c = pointAt(S.track, -185, 0);
    S.cam.x = c.x; S.cam.y = c.y; S.cam.scale = 0.74;
    S.frozen = true;
    return;
  }
  if (kind === 'salt') startRace(2);
  S.phase = 'race';
  S.raceT = kind === 'finish' ? 148.6 : 74.2;
  const L = S.track.length;
  const baseS = kind === 'finish' ? L - 60 : L * (kind === 'salt' ? 0.17 : 0.09);
  const order = [1, 2, 0, 3, 4, 5, 6, 7]; // player running 3rd (1st at finish)
  S.karts.forEach((kart, i) => {
    const slot = kind === 'finish' && kart.isPlayer ? 0 : order.indexOf(i);
    const back = slot * 68 + (slot % 2) * 26;
    const lane = [-44, 38, 0, -58, 52, -20, 24, -66][slot];
    const p = pointAt(S.track, baseS - back, lane);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = Math.cos(p.angle) * 400; kart.vy = Math.sin(p.angle) * 400;
    kart.lap = kind === 'finish' ? 3 : 2;
    kart.lapStart = S.raceT - 49;
    kart.bestLap = 47.8;
    const near = nearestOnTrack(S.track, kart.x, kart.y, 0);
    kart.idx = near.index; kart.s = near.s; kart.lane = near.lane;
    kart.progress = (kart.lap - 1) * L + kart.s;
  });
  const player = S.karts[0];
  player.item = kind === 'salt' ? 'chili' : 'turbo';
  player.boostT = 1.4;
  S.karts[1].shield = true;
  S.karts[3].item = 'sticky';
  // A sticky trap and a chili already in flight sell the item game.
  const trapP = pointAt(S.track, baseS - 300, 20);
  S.traps.push({ x: trapP.x, y: trapP.y, owner: S.karts[3], armT: 0 });
  const chiliP = pointAt(S.track, baseS + 150, -30);
  S.projectiles.push({ x: chiliP.x, y: chiliP.y, angle: chiliP.angle, speed: 760, owner: player, life: 2 });
  if (kind === 'finish') {
    player.x = pointAt(S.track, 26, 0).x;
    player.y = pointAt(S.track, 26, 0).y;
    player.angle = pointAt(S.track, 26, 0).angle;
    S.raceT = 151.4;
    finishKart(player);
    S.karts[1].finished = true; S.karts[1].finishT = 153.1;
    S.karts[2].finished = true; S.karts[2].finishT = 154.8;
    updateStandings();
  } else {
    say(kind === 'salt' ? '🌶️ Chili Shot — press E' : '🍵 Turbo Tea — press E', 9);
  }
  updateStandings();
  snapCamera();
  S.cam.x += Math.cos(player.angle) * 90;
  S.cam.y += Math.sin(player.angle) * 90;
  for (let i = 0; i < 10; i++) stepWorld(1 / 60); // settle particles/camera
  S.frozen = true; // staged shot: hold this exact race state
  if (kind !== 'finish') S.msgT = 9;
}

// ---- Input -----------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  ensureAudio();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  if (key === 'p') { S.paused = !S.paused; return; }
  if (key === 'm') { say(toggleMute() ? '🔇 Sound off' : '🔊 Sound on', 1.4); return; }
  if (key === 'r') { startRace(S.trackIdx); return; }
  if (['1', '2', '3', '4'].includes(key)) { startRace(Number(key) - 1); return; }
  if (key === 'e' || key === 'f' || key === 'enter') { useItem(S.karts[0]); return; }
  keys.add(key);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * VIEW_W / rect.width;
  const y = (e.clientY - rect.top) * VIEW_H / rect.height;
  const chip = CHIPS.findIndex((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
  if (chip >= 0) { sfx.click(); startRace(chip); return; }
  useItem(S.karts[0]); // click anywhere else fires the item
});

// ---- Boot + main loop --------------------------------------------------------
startRace(0);
const shot = params.get('shot');
if (shot) stageShot(shot);

let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!S.paused && !S.frozen) {
    acc += dt;
    const step = 1 / 120;
    let guard = 0;
    while (acc >= step && guard < 24) { stepWorld(step); acc -= step; guard += 1; }
    if (guard >= 24) acc = 0;
  }
  draw(ctx, S);
}
requestAnimationFrame(frame);

// Hooks for the maker's play-test harness (not used by the game itself).
window.__game = { S, startRace, useItem, stepWorld, keys, ITEMS };
