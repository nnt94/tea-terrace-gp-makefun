// Canvas rendering for Tea Terrace GP: terraced terrain, the road ribbon,
// eight top-down karts, item boxes, particles and the full race HUD
// (position, lap, item slot, speedometer, minimap, standings, track chips).
// Everything is drawn from code — no image files.

import { ITEMS } from './items.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
// Clickable track chips, top-right under the banner (main.js hit-tests).
export const CHIPS = [0, 1, 2, 3].map((i) => ({ x: 902 + i * 92, y: 64, w: 86, h: 30 }));

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(12,26,16,0.72)') {
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, 'Segoe UI', sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

const fmtTime = (t) => {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th');

function drawTerrain(ctx, S, cam) {
  const th = S.track.theme;
  ctx.fillStyle = th.ground;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Terrace contour bands sweeping across the hillside.
  ctx.save();
  ctx.translate(-cam.x * cam.scale + VIEW_W / 2, -cam.y * cam.scale + VIEW_H / 2);
  ctx.scale(cam.scale, cam.scale);
  const x0 = cam.x - VIEW_W / cam.scale, x1 = cam.x + VIEW_W / cam.scale;
  const y0 = cam.y - VIEW_H / cam.scale, y1 = cam.y + VIEW_H / cam.scale;
  for (let band = Math.floor(y0 / 150) - 1; band < y1 / 150 + 1; band++) {
    ctx.beginPath();
    for (let x = x0; x <= x1; x += 60) {
      const y = band * 150 + Math.sin(x / 420 + band * 1.7) * 34;
      if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = band % 2 ? th.contour : th.groundAlt;
    ctx.lineWidth = 74;
    ctx.globalAlpha = 0.55;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Scattered scenery: tea bushes / bamboo clumps / salt piles / dye vats.
  for (const d of S.decor) {
    if (d.x < x0 - 60 || d.x > x1 + 60 || d.y < y0 - 60 || d.y > y1 + 60) continue;
    if (th.decor === 'bamboo') {
      ctx.strokeStyle = th.decorColor;
      ctx.lineWidth = 5;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(d.x + k * 9, d.y + d.r * 0.7);
        ctx.lineTo(d.x + k * 13, d.y - d.r * 1.5);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(174,240,193,0.5)';
      ctx.beginPath(); ctx.arc(d.x, d.y - d.r * 1.5, d.r * 0.55, 0, 7); ctx.fill();
    } else if (th.decor === 'salt') {
      ctx.fillStyle = 'rgba(120,90,60,0.25)';
      ctx.beginPath(); ctx.ellipse(d.x + 4, d.y + 6, d.r, d.r * 0.4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = th.decorColor;
      ctx.beginPath();
      ctx.moveTo(d.x - d.r, d.y + d.r * 0.4);
      ctx.lineTo(d.x, d.y - d.r * 0.9);
      ctx.lineTo(d.x + d.r, d.y + d.r * 0.4);
      ctx.closePath(); ctx.fill();
    } else if (th.decor === 'indigo') {
      ctx.fillStyle = th.decorColor;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r * 0.8, 0, 7); ctx.fill();
      ctx.fillStyle = th.water;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r * 0.58, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(d.x - d.r * 0.2, d.y - d.r * 0.2, d.r * 0.18, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(d.x + 5, d.y + 7, d.r, d.r * 0.55, 0, 0, 7); ctx.fill();
      ctx.fillStyle = th.decorColor;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill();
      ctx.fillStyle = th.contour;
      ctx.beginPath(); ctx.arc(d.x - d.r * 0.3, d.y - d.r * 0.3, d.r * 0.55, 0, 7); ctx.fill();
      if (d.k > 0.72) { // a flowering bush now and then
        ctx.fillStyle = '#ffb7d5';
        for (let k = 0; k < 5; k++) {
          ctx.beginPath();
          ctx.arc(d.x + Math.cos(k * 2.4 + d.k * 9) * d.r * 0.6, d.y + Math.sin(k * 2.4) * d.r * 0.5, 4.5, 0, 7);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();
}

function roadPath(ctx, S) {
  const sm = S.track.samples;
  ctx.beginPath();
  ctx.moveTo(sm[0].x, sm[0].y);
  for (let i = 2; i < sm.length; i += 2) ctx.lineTo(sm[i].x, sm[i].y);
  ctx.closePath();
}

function drawRoad(ctx, S, cam) {
  const th = S.track.theme, half = S.track.half;
  ctx.save();
  ctx.translate(-cam.x * cam.scale + VIEW_W / 2, -cam.y * cam.scale + VIEW_H / 2);
  ctx.scale(cam.scale, cam.scale);
  ctx.lineJoin = 'round';
  // Kerbs: two dashed strokes peeking out from under the road edges.
  for (const [color, offset] of [[th.kerbA, 0], [th.kerbB, 46]]) {
    roadPath(ctx, S);
    ctx.strokeStyle = color;
    ctx.lineWidth = half * 2 + 26;
    ctx.setLineDash([46, 46]);
    ctx.lineDashOffset = offset;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  roadPath(ctx, S);
  ctx.strokeStyle = th.road;
  ctx.lineWidth = half * 2;
  ctx.stroke();
  // Wheel-worn darker lanes.
  for (const lane of [-42, 42]) {
    ctx.beginPath();
    const sm = S.track.samples;
    for (let i = 0; i <= sm.length; i += 3) {
      const p = sm[i % sm.length];
      const x = p.x + p.nx * lane, y = p.y + p.ny * lane;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.10)';
    ctx.lineWidth = 30;
    ctx.stroke();
  }
  // Edge lines + centre dashes.
  roadPath(ctx, S);
  ctx.strokeStyle = th.roadEdge;
  ctx.lineWidth = half * 2 - 6;
  ctx.globalAlpha = 0.0; ctx.stroke(); ctx.globalAlpha = 1;
  roadPath(ctx, S);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 40]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Start/finish checker band across the road at s = 0, with grid slots.
  const p0 = S.track.samples[0];
  ctx.save();
  ctx.translate(p0.x, p0.y);
  ctx.rotate(Math.atan2(p0.ty, p0.tx));
  const cell = (half * 2) / 8;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#16181d' : '#f7f7f2';
    ctx.fillRect(-cell * 1.5 + r * cell, -half + c * cell, cell, cell);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const back = -70 - Math.floor(i / 2) * 74;
    const lane = i % 2 ? 44 : -44;
    ctx.strokeRect(back - 30, lane - 24, 60, 48);
  }
  ctx.restore();
  ctx.restore();
}

function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(5, 8, 34, 20, kart.angle, 0, 7); ctx.fill();
  ctx.rotate(kart.angle);
  if (kart.boostT > 0 || kart.starT > 0) { // exhaust flames
    const f = 26 + Math.sin(time * 40 + kart.seed) * 9;
    const grad = ctx.createLinearGradient(-30, 0, -30 - f, 0);
    grad.addColorStop(0, kart.starT > 0 ? '#ffe066' : '#7ed957');
    grad.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-28, -11); ctx.lineTo(-30 - f, 0); ctx.lineTo(-28, 11);
    ctx.closePath(); ctx.fill();
  }
  // Wheels.
  ctx.fillStyle = '#1c1e24';
  for (const [wx, wy] of [[17, -20], [17, 20], [-18, -21], [-18, 21]]) {
    roundRect(ctx, wx - 10, wy - 6, 20, 12, 5); ctx.fill();
  }
  // Body + nose + spoiler.
  ctx.fillStyle = kart.color;
  roundRect(ctx, -30, -19, 62, 38, 13); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, 12, -7, 22, 14, 6); ctx.fill();
  ctx.fillStyle = kart.dark;
  roundRect(ctx, -36, -24, 12, 48, 4); ctx.fill();
  roundRect(ctx, -16, -15, 30, 30, 9); ctx.fill();
  // Driver: suit shoulders + helmet with visor stripe.
  ctx.fillStyle = kart.suit;
  ctx.beginPath(); ctx.arc(-4, 0, 13, 0, 7); ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(2, 0, 11.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#20242e';
  roundRect(ctx, 6, -8, 7, 16, 3); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.number), -24, 0);
  ctx.restore();
  if (kart.shield) {
    ctx.strokeStyle = 'rgba(110,198,255,0.9)';
    ctx.fillStyle = 'rgba(110,198,255,0.16)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 46 + Math.sin(time * 5) * 2, 0, 7);
    ctx.fill(); ctx.stroke();
  }
  if (kart.starT > 0) {
    ctx.strokeStyle = 'rgba(255,217,77,0.95)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 48, time * 3, time * 3 + 4.4); ctx.stroke();
  }
  if (kart.spinT > 0) {
    ctx.font = '20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + i * 2.1;
      ctx.fillText('✦', kart.x + Math.cos(a) * 30, kart.y - 34 + Math.sin(a) * 8);
    }
  }
  if (kart.isPlayer) {
    const bob = Math.sin(time * 4) * 4;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(kart.x - 13, kart.y - 62 + bob);
    ctx.lineTo(kart.x + 13, kart.y - 62 + bob);
    ctx.lineTo(kart.x, kart.y - 44 + bob);
    ctx.closePath(); ctx.fill();
    text(ctx, 'YOU', kart.x, kart.y - 76 + bob, 15, '#ffd94d', 'center', 800);
  } else {
    text(ctx, kart.name, kart.x, kart.y - 44, 13, 'rgba(255,255,255,0.92)', 'center', 600);
  }
}

function drawWorld(ctx, S, cam) {
  drawTerrain(ctx, S, cam);
  drawRoad(ctx, S, cam);
  ctx.save();
  ctx.translate(-cam.x * cam.scale + VIEW_W / 2, -cam.y * cam.scale + VIEW_H / 2);
  ctx.scale(cam.scale, cam.scale);
  // Sticky-rice traps.
  for (const trap of S.traps) {
    ctx.fillStyle = '#f4ead2';
    ctx.beginPath(); ctx.arc(trap.x, trap.y, 17, 0, 7); ctx.fill();
    ctx.fillStyle = '#2f6b33';
    ctx.beginPath(); ctx.arc(trap.x, trap.y, 8, 0, 7); ctx.fill();
    ctx.font = '17px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🍙', trap.x, trap.y + 1);
  }
  // Item boxes: glowing rotating crates with a question mark.
  for (const box of S.boxes) {
    if (!box.active) continue;
    const bob = Math.sin(S.time * 3.4 + box.phase) * 4;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(S.time * 2.2 + box.phase) * 0.22);
    ctx.fillStyle = 'rgba(255,217,77,0.35)';
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, 7); ctx.fill();
    const grad = ctx.createLinearGradient(-18, -18, 18, 18);
    grad.addColorStop(0, '#ffe98a'); grad.addColorStop(1, '#ff9d5c');
    ctx.fillStyle = grad;
    roundRect(ctx, -19, -19, 38, 38, 9); ctx.fill();
    ctx.strokeStyle = '#8a5a1d'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#6b3f0e';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }
  // Chili projectiles.
  for (const shot of S.projectiles) {
    ctx.save();
    ctx.translate(shot.x, shot.y);
    ctx.rotate(shot.angle);
    ctx.font = '30px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🌶️', 0, 2);
    ctx.restore();
  }
  // Particles (drift smoke, boost sparks, confetti, splashes).
  for (const p of S.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const kart of S.karts) drawKart(ctx, kart, S.time);
  ctx.restore();
}

function drawMinimap(ctx, S) {
  const x = 18, y = VIEW_H - 196, w = 238, h = 158;
  panel(ctx, x, y, w, h);
  const sm = S.track.samples;
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const p of sm) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const sc = Math.min((w - 24) / (maxX - minX), (h - 24) / (maxY - minY));
  const mx = (wx) => x + 12 + (wx - minX) * sc + ((w - 24) - (maxX - minX) * sc) / 2;
  const my = (wy) => y + 12 + (wy - minY) * sc + ((h - 24) - (maxY - minY) * sc) / 2;
  ctx.beginPath();
  sm.forEach((p, i) => { if (i % 3) return; const px = mx(p.x), py = my(p.y); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = S.track.theme.road;
  ctx.lineWidth = 4; ctx.stroke();
  for (const kart of S.karts) {
    ctx.fillStyle = kart.isPlayer ? '#ffd94d' : kart.color;
    ctx.strokeStyle = '#10130f'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mx(kart.x), my(kart.y), kart.isPlayer ? 6 : 4.5, 0, 7);
    ctx.fill(); ctx.stroke();
  }
  text(ctx, S.track.theme.name.toUpperCase(), x + w / 2, y + h - 13, 12, '#cfe8c8', 'center', 700);
}

function drawHud(ctx, S) {
  const player = S.karts[0];
  const th = S.track.theme;
  // Title banner: the volume of the game, readable in the first frame.
  panel(ctx, 14, 12, 560, 46);
  text(ctx, 'TEA TERRACE GP', 30, 35, 27, '#ffd94d', 'left', 900);
  text(ctx, '4 tracks · 8 karts · 6 items · 3 laps', 292, 36, 17, '#eaffea', 'left', 700);
  // Track chips (click or keys 1–4).
  const names = ['1 Terraces', '2 Bamboo', '3 Salt', '4 Indigo'];
  CHIPS.forEach((chip, i) => {
    roundRect(ctx, chip.x, chip.y, chip.w, chip.h, 9);
    ctx.fillStyle = i === S.trackIdx ? 'rgba(255,217,77,0.92)' : 'rgba(12,26,16,0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
    text(ctx, names[i], chip.x + chip.w / 2, chip.y + chip.h / 2 + 1, 14,
      i === S.trackIdx ? '#22300f' : '#eaffea', 'center', 800);
  });
  // Position + lap + clock, top-left under the banner.
  panel(ctx, 14, 66, 238, 92);
  text(ctx, ordinal(player.position), 34, 104, 52, '#ffd94d', 'left', 900);
  text(ctx, `of 8 karts`, 128, 92, 16, '#eaffea', 'left', 700);
  text(ctx, `LAP ${Math.max(1, Math.min(3, player.lap))}/3`, 128, 118, 21, '#fff', 'left', 800);
  text(ctx, `⏱ ${fmtTime(S.raceT)}   best ${player.bestLap ? fmtTime(player.bestLap) : '--'}`, 30, 146, 15, '#cfe8c8', 'left', 600);
  // Standings, right side.
  panel(ctx, VIEW_W - 210, 108, 196, 218);
  text(ctx, 'STANDINGS', VIEW_W - 112, 126, 14, '#cfe8c8', 'center', 800);
  S.standings.forEach((kart, i) => {
    const y = 152 + i * 21;
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(VIEW_W - 186, y, 7, 0, 7); ctx.fill();
    text(ctx, `${i + 1}. ${kart.isPlayer ? 'YOU' : kart.name}${kart.finished ? ' 🏁' : ''}`,
      VIEW_W - 172, y + 1, 15, kart.isPlayer ? '#ffd94d' : '#fff', 'left', kart.isPlayer ? 800 : 600);
  });
  // Item slot, top-right.
  panel(ctx, VIEW_W - 210, 12, 196, 46);
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = '30px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(item.icon, VIEW_W - 198, 36);
    text(ctx, item.name, VIEW_W - 156, 28, 16, item.color, 'left', 800);
    text(ctx, `E / click — ${item.blurb}`, VIEW_W - 156, 48, 12, '#eaffea', 'left', 600);
  } else {
    text(ctx, 'ITEM — grab a ? box', VIEW_W - 112, 35, 15, '#cfe8c8', 'center', 700);
  }
  // Speedometer, bottom-right.
  const kmh = Math.round(Math.hypot(player.vx, player.vy) * 0.30);
  panel(ctx, VIEW_W - 210, VIEW_H - 118, 196, 80);
  text(ctx, String(kmh), VIEW_W - 158, VIEW_H - 78, 44, player.boostT > 0 ? '#7ed957' : '#fff', 'center', 900);
  text(ctx, 'km/h', VIEW_W - 62, VIEW_H - 66, 16, '#cfe8c8', 'center', 700);
  const frac = Math.min(1, kmh / 210);
  roundRect(ctx, VIEW_W - 194, VIEW_H - 52, 164, 10, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fill();
  roundRect(ctx, VIEW_W - 194, VIEW_H - 52, 164 * frac, 10, 5);
  ctx.fillStyle = player.boostT > 0 ? '#7ed957' : '#ffd94d'; ctx.fill();
  if (player.driftCharge > 0.25) {
    text(ctx, player.driftCharge >= 1 ? 'MINI-TURBO READY!' : 'drift charging…',
      VIEW_W - 112, VIEW_H - 128, 14, player.driftCharge >= 1 ? '#7ed957' : '#ffd94d', 'center', 800);
  }
  drawMinimap(ctx, S);
  // Controls strip, always readable.
  panel(ctx, 268, VIEW_H - 40, 744, 30);
  text(ctx, 'WASD / arrows drive · SHIFT drift · E or click item · 1–4 track · P pause · R restart · M mute',
    VIEW_W / 2, VIEW_H - 24, 15.5, '#eaffea', 'center', 700);
  // Centre message (lap calls, item hits, final lap).
  if (S.message && S.msgT > 0 && S.phase !== 'finish') {
    ctx.globalAlpha = Math.min(1, S.msgT);
    text(ctx, S.message, VIEW_W / 2, 118, 34, '#ffd94d', 'center', 900);
    ctx.globalAlpha = 1;
  }
  if (S.phase === 'count') {
    const n = Math.ceil(S.countT);
    panel(ctx, VIEW_W / 2 - 330, 150, 660, 74);
    text(ctx, `${th.name} — 3 laps, cross the finish first!`, VIEW_W / 2, 176, 26, '#fff', 'center', 800);
    text(ctx, 'Grab ? boxes for items · drift the hairpins for a mini-turbo', VIEW_W / 2, 206, 17, '#cfe8c8', 'center', 600);
    text(ctx, S.countT > 0.15 ? String(Math.min(3, n)) : 'GO!', VIEW_W - 320, 320, 110,
      S.countT > 0.15 ? '#fff' : '#7ed957', 'center', 900);
  }
  if (S.paused) {
    ctx.fillStyle = 'rgba(8,16,10,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'PAUSED — P to resume', VIEW_W / 2, VIEW_H / 2, 44, '#fff', 'center', 900);
  }
  if (S.phase === 'finish') drawResults(ctx, S);
}

function drawResults(ctx, S) {
  const player = S.karts[0];
  panel(ctx, VIEW_W / 2 - 300, 120, 600, 430, 'rgba(10,24,14,0.88)');
  const won = player.position === 1;
  text(ctx, won ? '🏆 YOU WIN THE TEA TERRACE GP!' : `🏁 FINISHED ${ordinal(player.position).toUpperCase()}`,
    VIEW_W / 2, 162, 34, won ? '#ffd94d' : '#fff', 'center', 900);
  text(ctx, `${S.track.theme.name} · 3 laps · your time ${fmtTime(player.finishT || S.raceT)} · best lap ${player.bestLap ? fmtTime(player.bestLap) : '--'}`,
    VIEW_W / 2, 198, 17, '#cfe8c8', 'center', 600);
  S.standings.forEach((kart, i) => {
    const y = 238 + i * 34;
    if (kart.isPlayer) {
      roundRect(ctx, VIEW_W / 2 - 270, y - 15, 540, 30, 8);
      ctx.fillStyle = 'rgba(255,217,77,0.22)'; ctx.fill();
    }
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 238, y, 10, 0, 7); ctx.fill();
    text(ctx, `${i + 1}.`, VIEW_W / 2 - 262, y + 1, 19, '#fff', 'center', 800);
    text(ctx, kart.isPlayer ? 'YOU' : kart.name, VIEW_W / 2 - 214, y + 1, 19,
      kart.isPlayer ? '#ffd94d' : '#fff', 'left', kart.isPlayer ? 800 : 600);
    text(ctx, kart.finished ? fmtTime(kart.finishT) : 'racing…', VIEW_W / 2 + 252, y + 1, 17, '#cfe8c8', 'right', 600);
  });
  text(ctx, 'Press R to race again · 1–4 for another track', VIEW_W / 2, 522, 17, '#eaffea', 'center', 700);
}

export function draw(ctx, S) {
  drawWorld(ctx, S, S.cam);
  drawHud(ctx, S);
}
