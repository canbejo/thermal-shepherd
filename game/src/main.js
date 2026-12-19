// Thermal Shepherd — chase-view papercraft flight. Rendering + input + audio.
// Simulation lives in sim.js (deterministic, fixed timestep, seeded).
import { ROUTES, newFlight, step, autopilot, headingDeg, clamp, mulberry32 } from './sim.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 800;
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = params.get('shot') || '';

let screen = 'start'; // start | play | end
let routeId = 0;
let s = newFlight(seed, routeId);
let keys = {};
let pointer = null; // {x, down}
let muted = false;
let audio = null;
let shake = 0;
const stars = [];
{ const r = mulberry32(99); for (let i = 0; i < 90; i++) stars.push({ x: r() * W, y: r() * 300, r: r() * 1.6 + 0.4 }); }

function startFlight(id) {
  routeId = id;
  s = newFlight(seed, routeId);
  screen = 'play';
  ensureAudio();
}
function ensureAudio() {
  if (audio || muted) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'sine'; o.frequency.value = 196; g.gain.value = 0.0;
    o.connect(g).connect(audio.destination); o.start();
    audio._osc = o; audio._gain = g;
  } catch (e) { audio = null; }
}
function tone(freq, dur = 0.18, vol = 0.06) {
  if (!audio || muted) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (screen === 'start' && ['1', '2', '3'].includes(e.key)) startFlight(Number(e.key) - 1);
  else if (screen === 'start' && (e.key === 'Enter' || e.key === ' ')) startFlight(routeId);
  else if (screen === 'end' && (e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'r')) screen = 'start';
  else if (e.key.toLowerCase() === 'm') { muted = !muted; if (audio?._gain) audio._gain.gain.value = 0; }
  else if (e.key.toLowerCase() === 'r' && screen === 'play') startFlight(routeId);
  if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(e.key.toLowerCase())) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
function pointerPos(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
cv.addEventListener('pointerdown', (e) => {
  const p = pointerPos(e); pointer = { ...p, down: true };
  if (screen === 'start') {
    for (let i = 0; i < 3; i++) {
      const bx = 190 + i * 310;
      if (p.x > bx && p.x < bx + 280 && p.y > 520 && p.y < 660) { startFlight(i); return; }
    }
    startFlight(routeId);
  } else if (screen === 'end') screen = 'start';
});
cv.addEventListener('pointermove', (e) => { if (pointer) Object.assign(pointer, pointerPos(e)); });
addEventListener('pointerup', () => { if (pointer) pointer.down = false; });

function readInput() {
  let steer = 0;
  if (keys['arrowleft'] || keys['a']) steer -= 1;
  if (keys['arrowright'] || keys['d']) steer += 1;
  let bankHard = !!(keys['arrowdown'] || keys['s'] || keys['shift']);
  if (pointer && pointer.down && screen === 'play') {
    steer = clamp((pointer.x - W / 2) / 260, -1, 1);
    bankHard = Math.abs(pointer.x - W / 2) > 330; // hold far out = hard bank, spend altitude fast
  }
  return { steer, bankHard };
}

// ---------- projection ----------
// Chase camera behind/above the glider. World: x lateral, z forward, alt up.
function project(wx, wz, walt) {
  const dz = wz - s.z;
  if (dz < -40) return null;
  const scale = 620 / (dz + 130);
  const horizon = 318 + (s.alt - 92) * 0.55;
  return {
    x: W / 2 + (wx - s.x) * scale * 3.1 - Math.sin(s.heading) * dz * 0.35,
    y: horizon + (s.alt - walt) * scale * 2.55,
    scale, dz,
  };
}

function paperPoly(points, fill, stroke) {
  ctx.beginPath();
  points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.4; ctx.stroke(); }
}
function text(str, x, y, size, color, align = 'center', weight = 800, font = 'Georgia, serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function pill(x, y, w, h, fill) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(18, h / 2)); ctx.fillStyle = fill; ctx.fill();
}

function drawSky() {
  const frac = screen === 'play' || screen === 'end' ? clamp(s.t / s.world.route.sunset, 0, 1) : 0.25;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#241448'); g.addColorStop(0.34, '#5b2a6e');
  g.addColorStop(0.55, '#c94f6d'); g.addColorStop(0.72, '#f2995c'); g.addColorStop(1, '#2a6f77');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,240,210,.75)';
  for (const st of stars) { ctx.globalAlpha = 0.25 + frac * 0.6; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  // Sun sinking toward the horizon as the route clock runs out.
  const sunY = 250 + frac * 150;
  const sg = ctx.createRadialGradient(880, sunY, 8, 880, sunY, 190);
  sg.addColorStop(0, 'rgba(255,226,160,.95)'); sg.addColorStop(0.25, 'rgba(255,178,102,.55)'); sg.addColorStop(1, 'rgba(255,150,90,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(880, sunY, 190, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffe3a3'; ctx.beginPath(); ctx.arc(880, sunY, 46, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(201,79,109,.5)';
  for (let i = 0; i < 4; i++) ctx.fillRect(828, sunY + 6 + i * 12, 104, 3.5);
  // Layered paper clouds.
  ctx.fillStyle = 'rgba(255,214,190,.28)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 - s.z * (2 + i * 0.35)) % 1500 + 1500) % 1500 - 110;
    const cy = 90 + (i % 4) * 62;
    ctx.beginPath(); ctx.ellipse(cx, cy, 95, 17, 0, 0, 7); ctx.ellipse(cx + 55, cy + 8, 70, 13, 0, 0, 7); ctx.fill();
  }
}

function drawSeaAndIslands() {
  const horizon = 318 + (s.alt - 92) * 0.55;
  const g = ctx.createLinearGradient(0, horizon, 0, H);
  g.addColorStop(0, '#e8836b'); g.addColorStop(0.18, '#7a5a8c'); g.addColorStop(1, '#173f5f');
  ctx.fillStyle = g; ctx.fillRect(0, horizon, W, H - horizon);
  // Sun glitter path.
  ctx.fillStyle = 'rgba(255,205,140,.35)';
  for (let i = 0; i < 26; i++) {
    const y = horizon + 14 + i * 17, w = 26 + i * 7;
    const off = Math.sin(i * 12.9898 + Math.floor(s.z / 18)) * 22;
    ctx.fillRect(880 - w / 2 + off, y, w, 3);
  }
  // Wave dashes scrolling with forward motion.
  ctx.strokeStyle = 'rgba(190,230,240,.30)'; ctx.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    const wz = Math.floor(s.z / 90) * 90 + i * 90;
    const p = project(((i * 137) % 260) - 130, wz, 0);
    if (!p || p.y < horizon || p.y > H) continue;
    const w = 16 * p.scale * 3;
    ctx.beginPath(); ctx.moveTo(p.x - w, p.y); ctx.lineTo(p.x + w, p.y); ctx.stroke();
  }
  // Papercraft islands, far to near.
  const sorted = [...s.world.islands].sort((a, b) => b.z - a.z);
  for (const isl of sorted) {
    const p = project(isl.x, isl.z, 0);
    if (!p || p.dz > 1500 || p.y > H + 160) continue;
    const w = isl.w * p.scale * 3.4, h = isl.h * p.scale * 3.2;
    if (w < 4) continue;
    const greens = ['#2e7d6b', '#3d997b', '#57b06a', '#2a6f77'];
    const c = greens[Math.floor(isl.tone * greens.length) % greens.length];
    paperPoly([[p.x - w, p.y], [p.x - w * 0.45, p.y - h], [p.x + w * 0.1, p.y - h * 1.25], [p.x + w * 0.55, p.y - h * 0.7], [p.x + w, p.y]], c, 'rgba(20,40,50,.35)');
    paperPoly([[p.x - w, p.y], [p.x + w, p.y], [p.x + w * 0.8, p.y + h * 0.28], [p.x - w * 0.8, p.y + h * 0.28]], '#e8c98a');
    if (w > 60) { // paper palms
      ctx.strokeStyle = '#1e5c4a'; ctx.lineWidth = Math.max(1.5, w * 0.012);
      for (let i = 0; i < isl.palms; i++) {
        const px = p.x - w * 0.4 + i * w * 0.22, py = p.y - h * (0.85 + (i % 2) * 0.25), ph = h * 0.75;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + ph * 0.18, py - ph * 0.6, px + ph * 0.3, py - ph); ctx.stroke();
        for (let f = -2; f <= 2; f++) {
          ctx.beginPath(); ctx.moveTo(px + ph * 0.3, py - ph);
          ctx.quadraticCurveTo(px + ph * 0.3 + f * ph * 0.22, py - ph * 1.18, px + ph * 0.3 + f * ph * 0.34, py - ph * 0.92); ctx.stroke();
        }
      }
    }
  }
}

function drawThermals() {
  for (const th of s.world.thermals) {
    const base = project(th.x, th.z, 0), top = project(th.x, th.z, 190);
    if (!base || base.dz > 1400 || base.dz < -20) continue;
    const w = Math.min(210, th.r * base.scale * 3.1);
    const active = s.inThermal === th;
    const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
    grad.addColorStop(0, 'rgba(255,220,150,0)');
    grad.addColorStop(1, active ? 'rgba(255,196,86,.50)' : 'rgba(255,196,86,.26)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(base.x - w, base.y); ctx.lineTo(top.x - w * 0.55, top.y);
    ctx.lineTo(top.x + w * 0.55, top.y); ctx.lineTo(base.x + w, base.y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = active ? 'rgba(255,226,160,.95)' : 'rgba(255,220,160,.45)';
    ctx.lineWidth = active ? 3 : 1.6; ctx.stroke();
    // Rising chevrons: the visible "up" of the causal loop.
    ctx.strokeStyle = active ? '#fff3c4' : 'rgba(255,240,200,.75)';
    ctx.lineWidth = Math.max(2, w * 0.045);
    for (let i = 0; i < 4; i++) {
      const f = ((s.t * 0.55 + i / 4) % 1);
      const y = base.y + (top.y - base.y) * f;
      const cw = w * (1 - f * 0.4) * 0.55;
      ctx.globalAlpha = 0.25 + f * 0.75;
      ctx.beginPath(); ctx.moveTo(base.x - cw, y); ctx.lineTo(base.x, y - cw * 0.55); ctx.lineTo(base.x + cw, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (screen === 'play' && base.dz < 620 && w > 26 && (active || !s.inThermal)) {
      pill(base.x - 92, Math.max(158, top.y - 34), 184, 30, active ? 'rgba(122,52,18,.88)' : 'rgba(40,24,64,.72)');
      text(active ? `THERMAL +${s.vspeed.toFixed(1)} m/s ↑ BANKING` : `THERMAL +${th.lift.toFixed(1)} m/s ↑`, base.x, Math.max(174, top.y - 18), 16, '#ffe9b8', 'center', 800, 'Verdana, sans-serif');
    }
  }
}

function drawRings() {
  s.world.rings.forEach((ring, i) => {
    const p = project(ring.x, ring.z, ring.alt);
    if (!p || p.dz > 1400 || p.dz < -10) return;
    const r = ring.r * p.scale * 3.1;
    const next = i === s.ringIndex;
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(3, r), 0, 7);
    ctx.strokeStyle = ring.done ? 'rgba(140,255,190,.85)' : ring.missed ? 'rgba(160,160,180,.4)' : next ? '#ffd166' : 'rgba(255,209,102,.55)';
    ctx.lineWidth = next ? Math.max(5, r * 0.09) : Math.max(3, r * 0.06);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, r * 0.86), 0, 7);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.6; ctx.stroke();
    if (screen === 'play' && next && r > 22) {
      // pennants + label on the target ring
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2 + s.t * 0.4;
        const fx = p.x + Math.cos(a) * r, fy = p.y + Math.sin(a) * r;
        paperPoly([[fx, fy], [fx + 16, fy + 6], [fx, fy + 12]], k % 2 ? '#ef476f' : '#06d6a0');
      }
      pill(p.x - 118, p.y - r - 46, 236, 32, 'rgba(40,24,64,.82)');
      text(`NEXT RING ${i + 1}/${s.world.rings.length} · ${Math.max(0, Math.round(p.dz))} m`, p.x, p.y - r - 29, 17, '#ffd166', 'center', 800, 'Verdana, sans-serif');
      // guide line from glider toward ring
      ctx.setLineDash([7, 9]); ctx.strokeStyle = 'rgba(255,209,102,.55)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(W / 2, 560); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.setLineDash([]);
    }
  });
  // stray birds waiting to join
  for (const b of s.world.strays) {
    if (b.joined) continue;
    const p = project(b.x, b.z, b.alt);
    if (!p || p.dz > 900 || p.dz < 0) continue;
    drawBird(p.x, p.y, Math.max(5, 26 * p.scale), Math.sin(s.t * 9 + b.z) * 0.7, '#fff7e6');
  }
}

function drawBird(x, y, size, flap, color) {
  const w = size, lift = flap * size * 0.55;
  paperPoly([[x - w, y - lift], [x, y], [x - w * 0.25, y + size * 0.32]], color, 'rgba(90,60,90,.4)');
  paperPoly([[x + w, y - lift], [x, y], [x + w * 0.25, y + size * 0.32]], color, 'rgba(90,60,90,.4)');
  paperPoly([[x, y - size * 0.18], [x + size * 0.16, y + size * 0.1], [x, y + size * 0.42], [x - size * 0.16, y + size * 0.1]], '#ffd9a0');
}

function drawGliderAndFlock() {
  const cx = W / 2, cy = 568 + Math.sin(s.t * 2.2) * 5;
  // flock in V behind the glider
  for (let i = 0; i < s.birds; i++) {
    const side = i % 2 ? 1 : -1, rank = Math.ceil(i / 2);
    const bx = cx + side * rank * 56, by = cy + 40 + rank * 27 + Math.sin(s.t * 7 + i * 1.7) * 5;
    drawBird(bx, by, 36 - rank * 1.8, Math.sin(s.t * 10 + i * 2.1) * 0.8, i % 3 ? '#fff7e6' : '#ffe3ec');
  }
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(clamp(s.bank, -0.7, 0.7) * 0.42);
  // paper glider, big in frame, chase view
  paperPoly([[-190, 26], [0, -34], [-26, 44]], '#fdf6e3', '#b08968');       // left wing
  paperPoly([[190, 26], [0, -34], [26, 44]], '#f3e2c7', '#b08968');        // right wing
  paperPoly([[-26, 44], [0, -34], [26, 44], [0, 66]], '#ef476f', '#9d2c4f'); // keel
  paperPoly([[-52, 52], [0, 30], [52, 52], [0, 78]], '#ffd166', '#b08968'); // tail fan
  ctx.fillStyle = '#5b2a6e'; ctx.beginPath(); ctx.arc(0, 6, 11, 0, 7); ctx.fill(); // pilot
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, -2, 12, Math.PI, 0); ctx.fill(); // helmet
  ctx.restore();
  if (s.inThermal) {
    ctx.strokeStyle = 'rgba(255,230,170,.8)'; ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const x = cx - 150 + i * 75, y = cy + 90 - ((s.t * 130 + i * 47) % 150);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 8, y - 26); ctx.lineTo(x, y - 40); ctx.lineTo(x + 8, y - 26); ctx.stroke();
    }
  }
}

function drawHUD() {
  const route = s.world.route;
  pill(24, 20, 1232, 74, 'rgba(24,14,48,.78)');
  const items = [
    ['ALTITUDE', `${Math.round(s.alt)} m`, s.vspeed >= 0 ? `▲ +${s.vspeed.toFixed(1)} m/s` : `▼ ${s.vspeed.toFixed(1)} m/s`],
    ['SPEED', `${Math.round(s.speed * 3.6)} km/h`, s.inThermal ? 'thermal boost' : 'gliding'],
    ['HEADING', `${String(headingDeg(s)).padStart(3, '0')}°`, route.wind ? `wind ${route.wind > 0 ? '→' : '←'} ${Math.abs(route.wind).toFixed(1)} m/s` : 'calm air'],
    ['FLOCK', `${s.birds} birds`, `${s.world.strays.filter(b => b.joined).length} gathered`],
    ['RINGS', `${s.ringsHit}/${route.rings}`, `next ${Math.min(s.ringIndex + 1, route.rings)} of ${route.rings}`],
    ['SUNSET', `${Math.max(0, Math.ceil(route.sunset - s.t))} s`, route.name.split('·')[1].trim()],
    ['SCORE', `${s.score}`, `banked ${Math.round(s.bankedTotal)} m`],
  ];
  items.forEach((it, i) => {
    const x = 118 + i * 176;
    text(it[0], x, 40, 14, '#cdbcf2', 'center', 800, 'Verdana, sans-serif');
    text(it[1], x, 64, 27, '#fff7e6', 'center', 800, 'Verdana, sans-serif');
    text(it[2], x, 86, 13, it[0] === 'ALTITUDE' ? (s.vspeed >= 0 ? '#8ff0b3' : '#ffb3c1') : '#a99bd0', 'center', 700, 'Verdana, sans-serif');
  });
  // altitude-as-currency bar
  pill(24, 108, 360, 34, 'rgba(24,14,48,.72)');
  const frac = clamp(s.alt / 190, 0, 1);
  pill(34, 118, 240 * frac, 14, s.inThermal ? '#ffd166' : '#7fd8be');
  text(s.inThermal ? 'BANKING ↑' : 'SPENDING ↓', 300, 125, 15, s.inThermal ? '#ffd166' : '#bfe9dd', 'left', 800, 'Verdana, sans-serif');
  if (s.messageT > 0 && s.message) {
    pill(W / 2 - 240, 108, 720, 38, 'rgba(40,24,64,.85)');
    text(s.message, W / 2 + 120, 127, 18, '#ffe9b8', 'center', 700, 'Georgia, serif');
  }
  text('◀ ▶ / A D steer · hold far / S = hard bank (spend altitude) · M mute · R restart', W / 2, 778, 16, 'rgba(255,247,230,.85)', 'center', 700, 'Verdana, sans-serif');
}

function drawWorld() {
  drawSky(); drawSeaAndIslands(); drawThermals(); drawRings(); drawGliderAndFlock();
}

function drawStart() {
  drawWorld();
  ctx.fillStyle = 'rgba(20,10,40,.42)'; ctx.fillRect(0, 0, W, H);
  text('THERMAL SHEPHERD', W / 2, 128, 84, '#fff7e6');
  text('Ride a thermal to BANK altitude. Spend it gliding your paper flock through every ring before sunset.', W / 2, 186, 24, '#ffe9b8', 'center', 600);
  const steps = [
    ['1 · BANK', 'Fly into a golden thermal column', 'rising air lifts you ▲ +speed'],
    ['2 · SPEND', 'Leave it and glide downhill', 'altitude is your only currency ▼'],
    ['3 · SHEPHERD', 'Thread rings, gather stray birds', 'hard bank turns fast, costs height'],
  ];
  steps.forEach((st, i) => {
    const x = 190 + i * 310;
    pill(x, 238, 280, 150, 'rgba(255,247,230,.93)');
    text(st[0], x + 140, 272, 26, '#7a3412');
    text(st[1], x + 140, 312, 16, '#3d2b52', 'center', 600, 'Verdana, sans-serif');
    text(st[2], x + 140, 344, 15, '#7a5a8c', 'center', 600, 'Verdana, sans-serif');
  });
  text('CHOOSE A ROUTE — click or press 1 · 2 · 3', W / 2, 468, 22, '#ffd166', 'center', 800, 'Verdana, sans-serif');
  ROUTES.forEach((r, i) => {
    const x = 190 + i * 310;
    pill(x, 520, 280, 140, i === 0 ? 'rgba(239,71,111,.94)' : 'rgba(40,24,64,.88)');
    text(r.name, x + 140, 556, 17, '#fff7e6', 'center', 800, 'Verdana, sans-serif');
    text(`${r.rings} rings · ${r.thermals} thermals · ${r.strays} strays`, x + 140, 592, 17, '#ffe9b8', 'center', 600, 'Verdana, sans-serif');
    text(r.wind ? `crosswind ${Math.abs(r.wind).toFixed(1)} m/s · sunset ${r.sunset}s` : `calm air · sunset ${r.sunset}s`, x + 140, 622, 16, '#cdbcf2', 'center', 600, 'Verdana, sans-serif');
  });
  text('Mouse / touch steer · hold far left or right for a hard bank · keyboard A D + S', W / 2, 712, 18, 'rgba(255,247,230,.9)', 'center', 600, 'Verdana, sans-serif');
}

function drawEnd() {
  drawWorld();
  ctx.fillStyle = 'rgba(20,10,40,.55)'; ctx.fillRect(0, 0, W, H);
  const titles = { finished: 'THE FLOCK IS HOME', landed: 'DOWN AMONG THE ISLANDS', sunset: 'THE SUN TOOK THE SKY' };
  text(titles[s.phase] || 'FLIGHT OVER', W / 2, 170, 62, '#fff7e6');
  text(s.world.route.name, W / 2, 224, 24, '#ffd166', 'center', 700, 'Verdana, sans-serif');
  const rows = [
    ['Rings threaded', `${s.ringsHit} / ${s.world.route.rings}`, `+${s.ringsHit * 400}`],
    ['Birds shepherded home', `${s.birds}`, `+${s.birds * 120}`],
    ['Altitude still in the bank', `${Math.round(s.alt)} m`, `+${Math.round(Math.max(0, s.alt) * 2)}`],
    ['Altitude banked in thermals', `${Math.round(s.bankedTotal)} m`, `best ${Math.round(s.bestAlt)} m`],
    ['Time before sunset', `${Math.max(0, Math.ceil(s.world.route.sunset - s.t))} s`, s.phase === 'finished' ? 'bonus paid' : '—'],
  ];
  pill(340, 268, 600, 252, 'rgba(255,247,230,.95)');
  rows.forEach((r, i) => {
    const y = 312 + i * 44;
    text(r[0], 380, y, 20, '#3d2b52', 'left', 600, 'Verdana, sans-serif');
    text(r[1], 760, y, 21, '#7a3412', 'right', 800, 'Verdana, sans-serif');
    text(r[2], 905, y, 19, '#2e7d6b', 'right', 800, 'Verdana, sans-serif');
  });
  text(`SCORE  ${s.score}`, W / 2, 580, 52, '#ffd166', 'center', 800, 'Verdana, sans-serif');
  text('Press Enter or click for routes · R flies this route again', W / 2, 648, 20, '#fff7e6', 'center', 600, 'Verdana, sans-serif');
}

// ---------- presets for screenshots (deterministic) ----------
if (shot === 'start') { screen = 'start'; s = newFlight(seed, 0); for (let i = 0; i < 60 * 6; i++) step(s, autopilot(s), 1 / 60); }
if (shot === 'play') {
  screen = 'play'; s = newFlight(seed, 1);
  // Fly the autopilot until solidly inside a thermal with a ring ahead.
  for (let i = 0; i < 60 * 90; i++) {
    step(s, autopilot(s), 1 / 60);
    if (i > 60 * 8 && s.inThermal && s.ringIndex >= 1 && s.birds >= 7) break;
  }
  if (!s.inThermal) { // guarantee the annotated state: park in the nearest thermal ahead
    const th = s.world.thermals.find(t => t.z > s.z) || s.world.thermals[0];
    s.x = th.x; s.z = th.z - 6; s.inThermal = th; s.vspeed = th.lift;
  }
  if (s.inThermal) s.x = s.inThermal.x;
  s.bank = 0.32; s.heading = 0.18;
  s.message = 'Inside the thermal: altitude banking ▲ — spend it on the glide to the ring';
  s.messageT = 99;
}
if (shot === 'end') {
  screen = 'end'; s = newFlight(seed, 0);
  for (let i = 0; i < 60 * 200 && s.phase === 'flying'; i++) step(s, autopilot(s), 1 / 60);
  if (s.phase === 'flying') s.phase = 'finished';
}

// ---------- main loop: fixed timestep ----------
let last = performance.now(), acc = 0, prevRings = 0, prevBirds = 5, prevThermal = false;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (screen === 'play' && !shot) {
    acc += dt;
    const stepDt = 1 / 60;
    while (acc >= stepDt) { step(s, readInput(), stepDt); acc -= stepDt; }
    if (s.ringsHit > prevRings) tone(880, 0.25, 0.07);
    if (s.birds > prevBirds) tone(1174, 0.16, 0.05);
    if (s.inThermal && !prevThermal) tone(523, 0.3, 0.05);
    prevRings = s.ringsHit; prevBirds = s.birds; prevThermal = !!s.inThermal;
    if (audio?._osc && !muted) {
      audio._osc.frequency.value = 150 + s.speed * 4 + (s.inThermal ? 70 : 0);
      audio._gain.gain.value = 0.012;
    }
    if (s.phase !== 'flying') { screen = 'end'; tone(392, 0.5, 0.07); }
  }
  ctx.save();
  if (shake > 0) { ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.85; }
  if (screen === 'start') drawStart();
  else if (screen === 'end') drawEnd();
  else { drawWorld(); drawHUD(); }
  ctx.restore();
}
requestAnimationFrame(frame);
