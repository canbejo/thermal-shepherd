// Thermal Shepherd regression checks — deterministic sim, causal loop, routes.
import assert from 'node:assert';
import { ROUTES, newFlight, step, autopilot, runDeterministic } from '../game/src/sim.js';

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('ok -', msg); };

// 1. Determinism: two identical runs, byte-identical results, every route.
for (let r = 0; r < 3; r++) {
  const a = runDeterministic(7, r, 200), b = runDeterministic(7, r, 200);
  assert.deepStrictEqual(a, b);
  console.log(`route ${r + 1}:`, JSON.stringify(a));
}
ok(true, 'deterministic two-run identical on all 3 routes');

// 2. Causal loop: inside a thermal altitude rises; outside it falls.
{
  const s = newFlight(1, 0);
  const th = s.world.thermals[0];
  s.x = th.x; s.z = th.z; const alt0 = s.alt;
  for (let i = 0; i < 120; i++) step(s, { steer: 0.95, bankHard: false }, 1 / 60);
  ok(s.inThermal && s.alt > alt0 + 4, `thermal banks altitude (${alt0.toFixed(0)} -> ${s.alt.toFixed(0)} m)`);
  const s2 = newFlight(1, 0); s2.x = 70; s2.z = 60; const a2 = s2.alt;
  for (let i = 0; i < 120; i++) step(s2, { steer: 0, bankHard: false }, 1 / 60);
  ok(!s2.inThermal && s2.alt < a2 - 2, `glide spends altitude (${a2.toFixed(0)} -> ${s2.alt.toFixed(0)} m)`);
  const s3 = newFlight(1, 0); s3.x = 70; s3.z = 60;
  for (let i = 0; i < 120; i++) step(s3, { steer: 1, bankHard: true }, 1 / 60);
  ok(s3.alt < s2.alt - 3, `hard bank spends altitude faster (${s3.alt.toFixed(0)} < ${s2.alt.toFixed(0)} m)`);
}

// 3. Content counts match the title/README claims.
ok(ROUTES.length === 3, '3 routes');
ok(ROUTES.map(r => r.rings).join(',') === '6,8,10', 'rings 6/8/10 per route');
ok(ROUTES[1].wind !== 0 && ROUTES[2].wind !== 0, 'crosswind on routes 2 and 3');

// 4. Autopilot can actually play: rings hit and birds gathered on route 1.
{
  const r = runDeterministic(1, 0, 200);
  ok(r.ringsHit >= 2, `autopilot threads rings (${r.ringsHit}/6)`);
  ok(r.birds >= 5, `flock grows (${r.birds} birds)`);
  ok(r.thermalTime > 3, `time banked in thermals (${r.thermalTime}s)`);
  ok(r.score > 1500, `score is meaningful (${r.score})`);
}

// 5. Flight always terminates (landed / sunset / finished), never hangs.
for (let r = 0; r < 3; r++) {
  const res = runDeterministic(3, r, 300);
  ok(['landed', 'sunset', 'finished'].includes(res.phase), `route ${r + 1} terminates: ${res.phase}`);
}
console.log(`\n${n} checks passed`);
