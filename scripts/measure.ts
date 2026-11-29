/**
 * Prints the figures quoted in the README.
 * Usage: npm run measure
 */
import {
  CUPS,
  CUP_IDS,
  DEFAULT_SETTINGS,
  MAP_AXES,
  MAP_COLUMNS,
  STRATEGIES,
  advantageRow,
  blackRun,
  coffeeShare,
  criticalMilkExcess,
  fitRate,
  ledgerAt,
  liquidSurface,
  planFor,
  rowValue,
  runCup,
  simulate,
  type MapAxis,
  type ModelId,
  type Settings,
  type StrategyId,
} from '../src/sim';

const D = DEFAULT_SETTINGS;
const MODELS: ModelId[] = ['full', 'newtonG', 'newtonK'];
const f1 = (value: number, width = 7) => value.toFixed(1).padStart(width);
const f2 = (value: number, width = 7) => value.toFixed(2).padStart(width);

function sip(s: Settings, id: StrategyId, model: ModelId = s.model, share?: number): number {
  const plan = planFor(id, share ?? STRATEGIES[id].milkAt ?? 0, s);
  return runCup(s, plan, s.drinkAt, model).liquid[s.drinkAt];
}
const gap = (s: Settings, model: ModelId = s.model) =>
  sip(s, 'first', model) - sip(s, 'last', model);

function heading(text: string): void {
  console.log(`\n${text}\n${'-'.repeat(text.length)}`);
}

heading('Defaults');
console.log(
  `${D.coffeeVolume} ml at ${D.coffeeTemp} °C, ${D.milkVolume} ml of milk at ${D.milkTemp} °C, ` +
    `${CUPS[D.cup].name.toLowerCase()} ${D.diameter} cm wide, room ${D.roomTemp} °C, still air, ` +
    `first sip after ${D.drinkAt / 60} min`,
);
console.log(`coffee's share of the heat capacity f = ${coffeeShare(D).toFixed(3)}`);

heading('1. Temperature at the first sip, by model');
console.log(`${'cup'.padEnd(28)}   full  same G  same k`);
for (const id of ['first', 'mid', 'last', 'none'] as const) {
  console.log(`${STRATEGIES[id].name.padEnd(28)}${MODELS.map((m) => f1(sip(D, id, m))).join(' ')}`);
}
console.log(`${'first - last'.padEnd(28)}${MODELS.map((m) => f2(gap(D, m))).join(' ')}`);
{
  const black = simulate(D, planFor('none', 0, D), D.drinkAt).liquid[D.drinkAt];
  const rate = fitRate(D.coffeeTemp, black, D.roomTemp, D.drinkAt);
  console.log(
    `fitted k = ${(rate * 60).toFixed(4)} per min (time constant ${(1 / rate / 60).toFixed(1)} min)`,
  );
  const f = coffeeShare(D);
  console.log(
    `same-k ceiling (1 - f)(room - milk) = ${((1 - f) * (D.roomTemp - D.milkTemp)).toFixed(2)} °C`,
  );
  console.log(
    `same-G critical milk temperature at this wait = ${(D.roomTemp + criticalMilkExcess(D.coffeeTemp - D.roomTemp, f, rate, D.drinkAt)).toFixed(1)} °C`,
  );
}

heading('2. Where the heat went by the first sip, kJ (full model)');
console.log(`${'cup'.padEnd(28)}   evap    conv     rad    wall    milk  vapour g`);
for (const id of ['first', 'last', 'none'] as const) {
  const run = simulate(D, planFor(id, STRATEGIES[id].milkAt ?? 0, D), D.drinkAt);
  const l = ledgerAt(run, D.drinkAt);
  console.log(
    `${STRATEGIES[id].name.padEnd(28)}${[l.evaporation, l.convection, l.radiation, l.wall, l.milk].map((v) => f1(v / 1000)).join(' ')} ${f1(run.vapour[D.drinkAt] * 1000, 9)}`,
  );
}
{
  const skin = liquidSurface(D.coffeeTemp, D.roomTemp, D.diameter / 100, 0, false);
  const total = skin.evaporation + skin.convection + skin.radiation;
  console.log(
    `fresh surface: ${skin.temperature.toFixed(1)} °C under a ${D.coffeeTemp} °C bulk, ${(total / 1000).toFixed(1)} kW/m², ` +
      `${((100 * skin.evaporation) / total).toFixed(0)}% evaporation, ${((100 * skin.convection) / total).toFixed(0)}% convection, ${((100 * skin.radiation) / total).toFixed(0)}% radiation`,
  );
  const at60 = liquidSurface(60, D.roomTemp, D.diameter / 100, 0, false);
  console.log(
    `same surface under a 60 °C bulk: ${((at60.evaporation + at60.convection + at60.radiation) / 1000).toFixed(1)} kW/m²`,
  );
  const long = simulate(D, planFor('first', 0, D), 36 * 3600, 4);
  console.log(
    `an open cup settles at ${long.liquid[long.liquid.length - 1].toFixed(1)} °C in a ${D.roomTemp} °C room`,
  );
}

heading('3. first - last by cup, open and with a lid (full / same G / same k)');
for (const cup of CUP_IDS) {
  for (const lid of [false, true]) {
    const s: Settings = { ...D, cup, lid };
    console.log(
      `${(CUPS[cup].name + (lid ? ', lid' : '')).padEnd(28)}${MODELS.map((m) => f2(gap(s, m))).join(' ')}   first ${f1(sip(s, 'first'), 5)}  last ${f1(sip(s, 'last'), 5)}`,
    );
  }
}

heading('4. first - last by wait, full model');
for (const minutes of [1, 2, 5, 10, 15, 20, 30]) {
  const s: Settings = { ...D, drinkAt: minutes * 60 };
  console.log(`${String(minutes).padStart(3)} min ${MODELS.map((m) => f2(gap(s, m))).join(' ')}`);
}

heading('5. first - last by milk temperature (10 min)');
for (const milkTemp of [5, 21, 40, 50, 60, 70]) {
  const s: Settings = { ...D, milkTemp };
  const lidded: Settings = { ...s, cup: 'paper', lid: true };
  console.log(
    `milk ${String(milkTemp).padStart(2)} °C  mug, open ${MODELS.map((m) => f2(gap(s, m))).join(' ')}   paper cup, lid ${MODELS.map((m) => f2(gap(lidded, m))).join(' ')}`,
  );
}
// The milk temperature at which the order flips, by bisection.
for (const [label, base] of [
  ['mug, open', D],
  ['paper cup, lid', { ...D, cup: 'paper', lid: true }],
  ['tumbler, lid', { ...D, cup: 'insulated', lid: true }],
] as Array<[string, Settings]>) {
  const flips = [2, 10, 30].map((minutes) => {
    let lo = 0;
    let hi = 95;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (gap({ ...base, milkTemp: mid, drinkAt: minutes * 60 }) > 0) lo = mid;
      else hi = mid;
    }
    return `${minutes} min: ${lo.toFixed(1)} °C`;
  });
  console.log(`${label}: milk first stops winning above  ${flips.join('   ')}`);
}

heading('6. Milk left on the counter (first - last, full model)');
for (const milkWaits of ['fridge', 'carton', 'jug'] as const) {
  const line = (
    [
      ['mug, open', D],
      ['paper cup, lid', { ...D, cup: 'paper', lid: true }],
      ['tumbler, lid', { ...D, cup: 'insulated', lid: true }],
    ] as Array<[string, Settings]>
  ).map(([label, base]) => `${label} ${f2(gap({ ...base, milkWaits }))}`);
  console.log(`${milkWaits.padEnd(8)}${line.join('   ')}`);
}

heading('7. Other things one can do, mug, 10 min (temperature at the first sip)');
for (const id of ['first', 'last', 'lid', 'warm', 'stir', 'none'] as const) {
  console.log(`${STRATEGIES[id].name.padEnd(40)}${f1(sip(D, id))}`);
}
console.log(`${'Lid on, milk straight away'.padEnd(40)}${f1(sip(D, 'lid', 'full', 0))}`);
console.log(`${'Pre-warmed cup, milk straight away'.padEnd(40)}${f1(sip(D, 'warm', 'full', 0))}`);

heading('8. The mug gives heat back after late milk');
{
  const run = simulate(D, planFor('last', 1, D), D.drinkAt + 180);
  const first = simulate(D, planFor('first', 0, D), D.drinkAt + 180);
  for (const after of [0, 15, 30, 60, 120, 180]) {
    const i = D.drinkAt + after;
    console.log(
      `${String(after).padStart(4)} s after the milk: last ${run.liquid[i].toFixed(2)} (wall ${run.wall[i].toFixed(1)})  first ${first.liquid[i].toFixed(2)}  gap ${(first.liquid[i] - run.liquid[i]).toFixed(2)}`,
    );
  }
}

heading('9. The map');
for (const axis of ['milkTemp', 'milkVolume'] as MapAxis[]) {
  const black = blackRun(D);
  let wins = 0;
  let best = -Infinity;
  let worst = Infinity;
  for (let r = 0; r < MAP_AXES[axis].rows; r++) {
    for (const v of advantageRow(D, axis, rowValue(axis, r), black)) {
      if (v > 0) wins++;
      best = Math.max(best, v);
      worst = Math.min(worst, v);
    }
  }
  console.log(
    `${axis}: milk first ahead on ${((100 * wins) / (MAP_AXES[axis].rows * MAP_COLUMNS)).toFixed(0)}% of the cells, from ${worst.toFixed(1)} to +${best.toFixed(1)} °C`,
  );
}

heading('10. Sensitivity of the default gap');
for (const [label, s] of [
  ['defaults', D],
  ['draught 1 m/s', { ...D, airSpeed: 1 }],
  ['opening 6 cm', { ...D, diameter: 6 }],
  ['opening 10 cm', { ...D, diameter: 10 }],
  ['room 10 °C', { ...D, roomTemp: 10 }],
  ['room 30 °C', { ...D, roomTemp: 30 }],
  ['coffee 95 °C', { ...D, coffeeTemp: 95 }],
  ['coffee 70 °C', { ...D, coffeeTemp: 70 }],
  ['milk 20 ml', { ...D, milkVolume: 20 }],
  ['milk 80 ml', { ...D, milkVolume: 80 }],
] as Array<[string, Settings]>) {
  console.log(
    `${label.padEnd(16)}${MODELS.map((m) => f2(gap(s, m))).join(' ')}   first ${f1(sip(s, 'first'), 5)}  last ${f1(sip(s, 'last'), 5)}`,
  );
}
