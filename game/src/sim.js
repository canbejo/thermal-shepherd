// Thermal Shepherd — deterministic flight simulation (pure, no DOM).
// Causal loop: ride a thermal column to BANK altitude, then SPEND that
// altitude gliding down to shepherd paper birds through the next route ring
// before sunset. Altitude is the only currency; there is no engine.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ROUTES = [
  { id: 0, name: 'Route 1 · Coral Isles', rings: 6, wind: 0.0, sunset: 150, thermals: 7, strays: 8, hue: 18 },
  { id: 1, name: 'Route 2 · Crosswind Strait', rings: 8, wind: 3.2, sunset: 165, thermals: 8, strays: 10, hue: 265 },
  { id: 2, name: 'Route 3 · Last Light Archipelago', rings: 10, wind: -4.6, sunset: 180, thermals: 9, strays: 12, hue: 338 },
];

export function makeWorld(seed = 1, routeId = 0) {
  const route = ROUTES[routeId] || ROUTES[0];
  const rnd = mulberry32(seed * 7919 + routeId * 104729 + 17);
  const rings = [];
  for (let i = 0; i < route.rings; i++) {
    const x = clamp(Math.sin(i * 1.35 + routeId) * 30 + (rnd() * 18 - 9), -36, 36);
    rings.push({ x, z: 420 + i * 460, alt: 80 + Math.sin(i * 2.1 + seed) * 16 + rnd() * 14, r: 20, done: false, missed: false });
  }
  const thermals = [];
  for (let i = 0; i < route.thermals; i++) {
    // A thermal before most rings: bank height, then spend it on the glide in.
    const anchor = rings[Math.min(i, rings.length - 1)];
    thermals.push({
      x: clamp(anchor.x + (rnd() * 44 - 22), -46, 46),
      z: Math.max(180, anchor.z - 230 - rnd() * 90),
      r: 31 + rnd() * 8,
      lift: 7.2 + rnd() * 2.6,
    });
  }
  const strays = [];
  for (let i = 0; i < route.strays; i++) {
    const anchor = rings[i % rings.length];
    strays.push({
      x: clamp(anchor.x + (rnd() * 44 - 22), -50, 50),
      z: anchor.z - 120 - rnd() * 200,
      alt: anchor.alt + (rnd() * 36 - 18),
      joined: false,
    });
  }
  const islands = [];
  for (let i = 0; i < 42; i++) {
    islands.push({
      x: (rnd() * 2 - 1) * 190, z: i * 150 + rnd() * 110,
      w: 34 + rnd() * 80, h: 7 + rnd() * 22, tone: rnd(),
      palms: 2 + Math.floor(rnd() * 5),
    });
  }
  return { route, rings, thermals, strays, islands, finishZ: rings[rings.length - 1].z + 320 };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function newFlight(seed = 1, routeId = 0) {
  const world = makeWorld(seed, routeId);
  return {
    seed, routeId, world,
    t: 0, x: 0, z: 0, alt: 88, heading: 0, bank: 0,
    speed: 26, vspeed: -1.6, inThermal: null, thermalTime: 0,
    birds: 5, ringIndex: 0, ringsHit: 0, score: 0,
    phase: 'flying', // flying | landed | sunset | finished
    message: '', messageT: 0, bestAlt: 88, bankedTotal: 0,
  };
}

// input: {steer:-1..1, bankHard:boolean}
export function step(s, input, dt) {
  if (s.phase !== 'flying') return s;
  const route = s.world.route;
  s.t += dt;
  const steer = clamp(input.steer || 0, -1, 1);
  const targetBank = steer * (input.bankHard ? 1.05 : 0.62);
  s.bank += (targetBank - s.bank) * Math.min(1, dt * 5.5);
  // Early thermal check so circling can rotate the heading this tick.
  s.inThermal = null;
  for (const th of s.world.thermals) {
    const dx0 = s.x - th.x, dz0 = s.z - th.z;
    if (dx0 * dx0 + dz0 * dz0 < th.r * th.r) { s.inThermal = th; break; }
  }
  // Heading chases the banked turn, damped so the glider settles on a line
  // instead of oscillating across the ring.
  if (s.inThermal && Math.abs(steer) > 0.7) {
    // Circling climb: hold a hard bank and the heading keeps rotating,
    // so the glider orbits inside the column instead of leaving it.
    s.heading += steer * dt * 1.55;
    if (s.heading > Math.PI) s.heading -= Math.PI * 2;
    if (s.heading < -Math.PI) s.heading += Math.PI * 2;
  } else {
    const targetHeading = steer * (input.bankHard ? 0.85 : 0.58);
    // Shortest-arc approach so exiting a circle settles smoothly.
    let dh = targetHeading - s.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    s.heading += dh * Math.min(1, dt * 2.6);
  }

  const bankCost = Math.abs(s.bank) * (input.bankHard ? 7.2 : 1.7);
  if (s.inThermal) {
    // BANK: rising air converts to altitude and a little speed.
    s.vspeed = s.inThermal.lift - bankCost * 0.35;
    s.speed = clamp(s.speed + dt * 3.2, 20, 38);
    s.thermalTime += dt;
    s.bankedTotal += Math.max(0, s.vspeed) * dt;
  } else {
    // SPEND: every metre of glide is paid for in altitude. Hard bank = fast spend.
    s.vspeed = -(1.12 + bankCost);
    s.speed = clamp(s.speed + dt * (input.bankHard ? 5.5 : -1.1), 19, 44);
  }
  s.alt += s.vspeed * dt;
  s.bestAlt = Math.max(s.bestAlt, s.alt);
  const circling = s.inThermal && Math.abs(steer) > 0.7;
  const fwd = s.speed * (circling ? 0.42 : 1);
  const vx = Math.sin(s.heading) * fwd + route.wind;
  const vz = Math.cos(s.heading) * fwd;
  const prevZ = s.z;
  s.x = clamp(s.x + vx * dt, -78, 78);
  s.z += vz * dt;

  // Stray birds join the flock when the glider passes close.
  for (const b of s.world.strays) {
    if (b.joined) continue;
    const dx = s.x - b.x, dz = s.z - b.z, da = s.alt - b.alt;
    if (dx * dx + dz * dz < 26 * 26 && Math.abs(da) < 30) {
      b.joined = true; s.birds += 1;
      s.message = `A paper bird joins the flock — ${s.birds} birds`; s.messageT = 2.6;
    }
  }

  // Rings in order: cross the ring plane inside its circle.
  const ring = s.world.rings[s.ringIndex];
  if (ring && prevZ < ring.z && s.z >= ring.z) {
    const dx = s.x - ring.x, da = s.alt - ring.alt;
    if (dx * dx + da * da <= ring.r * ring.r) {
      ring.done = true; s.ringsHit += 1;
      s.message = `Ring ${s.ringIndex + 1}/${s.world.rings.length} — the flock threads it clean`;
    } else {
      ring.missed = true;
      s.message = `Ring ${s.ringIndex + 1} missed — altitude spent, flock scatters a little`;
      if (s.birds > 3) s.birds -= 1;
    }
    s.messageT = 3;
    s.ringIndex += 1;
  }
  if (s.messageT > 0) s.messageT -= dt;

  if (s.alt <= 2) { s.alt = 2; s.phase = 'landed'; }
  else if (s.t >= route.sunset) { s.phase = 'sunset'; }
  else if (s.ringIndex >= s.world.rings.length && s.z >= s.world.finishZ - 320) { s.phase = 'finished'; }

  s.score = scoreOf(s);
  return s;
}

export function scoreOf(s) {
  const timeLeft = Math.max(0, s.world.route.sunset - s.t);
  return Math.round(
    s.ringsHit * 400 +
    s.birds * 120 +
    Math.max(0, s.alt) * 2 +
    (s.phase === 'finished' ? timeLeft * 6 : 0),
  );
}

export function headingDeg(s) {
  return Math.round(((s.heading * 180 / Math.PI) + 360) % 360);
}

// Deterministic autopilot used by tests and the play screenshot preset:
// steer toward the next ring, detour into a thermal when too low for it.
export function autopilot(s) {
  const ring = s.world.rings[Math.min(s.ringIndex, s.world.rings.length - 1)];
  let tx = ring.x;
  const needAlt = ring.alt;
  if (s.alt < needAlt - 4) {
    let best = null, bestD = 1e9;
    for (const th of s.world.thermals) {
      if (th.z < s.z - 30 || th.z > ring.z + 60) continue;
      const d = Math.abs(th.x - s.x) + Math.abs(th.z - s.z) * 0.4;
      if (d < bestD) { bestD = d; best = th; }
    }
    if (best) tx = best.x;
  }
  if (s.inThermal && s.alt < needAlt + 4) {
    return { steer: 0.95, bankHard: false };
  }
  const dx = tx - s.x;
  // Too high for the ring: spend altitude with a hard bank on the way in.
  const tooHigh = s.alt > needAlt + 7 && ring.z - s.z < 560;
  return { steer: clamp(dx / 14, -1, 1) || (tooHigh ? 0.8 : 0), bankHard: Math.abs(dx) > 34 || tooHigh };
}

export function runDeterministic(seed = 1, routeId = 0, seconds = 120) {
  const s = newFlight(seed, routeId);
  const dt = 1 / 60;
  for (let i = 0; i < Math.round(seconds / dt) && s.phase === 'flying'; i++) {
    step(s, autopilot(s), dt);
  }
  return {
    phase: s.phase, t: +s.t.toFixed(3), x: +s.x.toFixed(3), z: +s.z.toFixed(3),
    alt: +s.alt.toFixed(3), birds: s.birds, ringsHit: s.ringsHit,
    score: s.score, thermalTime: +s.thermalTime.toFixed(3),
  };
}
