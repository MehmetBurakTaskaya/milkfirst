import {
  COFFEE,
  INNER_FILM,
  INNER_FILM_STIRRED,
  MILK,
  MILK_WARMING,
  PREWARM_TEMP,
} from './constants';
import { CUPS } from './cups';
import { liddedSurface, liquidSurface, outerWall, type SurfaceFlux } from './fluxes';
import { Lookup } from './lookup';
import type { Plan, Settings, Trajectory } from './types';

/** Heat capacities in J/K. */
export const coffeeCapacity = (s: Settings) =>
  (s.coffeeVolume / 1e6) * COFFEE.density * COFFEE.heatCapacity;
export const milkCapacity = (s: Settings) =>
  (s.milkVolume / 1e6) * MILK.density * MILK.heatCapacity;

/** Share of the finished drink's heat capacity that is coffee. */
export const coffeeShare = (s: Settings) =>
  coffeeCapacity(s) / (coffeeCapacity(s) + milkCapacity(s));

/** Milk out of the fridge relaxes towards room temperature while it waits. */
export function milkTempAt(s: Settings, seconds: number): number {
  const tau = MILK_WARMING[s.milkWaits];
  return s.roomTemp + (s.milkTemp - s.roomTemp) * Math.exp(-seconds / tau);
}

/** Enthalpy balance of two liquids, with heat capacities in J/K. */
export function mix(capA: number, tempA: number, capB: number, tempB: number): number {
  return (capA * tempA + capB * tempB) / (capA + capB);
}

export function emptyTrajectory(samples: number, dt: number): Trajectory {
  const column = () => new Float64Array(samples);
  return {
    dt,
    liquid: column(),
    wall: column(),
    surface: column(),
    evaporation: column(),
    convection: column(),
    radiation: column(),
    wallHeat: column(),
    milkHeat: column(),
    lumped: column(),
    vapour: column(),
    milkIndex: -1,
    beforeMilk: NaN,
    milkTempAtPour: NaN,
  };
}

/** Columns of a surface table: evaporation, convection, radiation (W/m²), vapour, temperature. */
const WIDTH = 5;
type Reader = (temperature: number, out: Float64Array) => void;

function store(flux: SurfaceFlux, out: Float64Array, offset: number): void {
  out[offset] = flux.evaporation;
  out[offset + 1] = flux.convection;
  out[offset + 2] = flux.radiation;
  out[offset + 3] = flux.vapour;
  out[offset + 4] = flux.temperature;
}

// Tables for the surroundings last asked for. Three cups and a dragged slider share them.
let tablesKey = '';
let tables = new Map<string, Lookup>();

function reader(
  settings: Settings,
  name: string,
  exact: boolean,
  fn: (temperature: number) => SurfaceFlux,
): Reader {
  const direct = (temperature: number, out: Float64Array, offset: number) =>
    store(fn(temperature), out, offset);
  if (exact) return (temperature, out) => direct(temperature, out, 0);

  const key = [settings.roomTemp, settings.diameter, settings.airSpeed, settings.cup].join('|');
  if (key !== tablesKey || tables.size > 400) {
    tablesKey = key;
    tables = new Map();
  }
  let table = tables.get(name);
  if (!table) {
    table = new Lookup(direct, WIDTH, Math.min(settings.roomTemp, 0) - 20, 101);
    tables.set(name, table);
  }
  return (temperature, out) => table.read(temperature, out);
}

/** Rates of change of [liquid, wall, evaporated heat, convected heat, radiated heat, vapour]. */
type Rates = [number, number, number, number, number, number];

/**
 * The full model: liquid and cup wall as two lumps, with the free surface (or lid) and the
 * outside of the wall each losing heat through their own channels. Integrated with RK4; the
 * channel totals are integrated along with the temperatures, so the books balance exactly.
 *
 * The few grams that evaporate are counted but not taken off the heat capacity.
 *
 * `exact` solves every surface balance afresh instead of reading it from a table. It is two
 * orders of magnitude slower and exists so the tests can check the tables against it.
 */
export function simulate(
  settings: Settings,
  plan: Plan,
  horizon: number,
  dt = 1,
  exact = false,
): Trajectory {
  const cup = CUPS[settings.cup];
  const room = settings.roomTemp;
  const diameter = settings.diameter / 100;
  const surfaceArea = (Math.PI * diameter ** 2) / 4;
  const lid = settings.lid || plan.lid;
  const wallCapacity = cup.mass * cup.heatCapacity;
  const innerFilm = plan.stirred ? INNER_FILM_STIRRED : INNER_FILM;
  const inner = 1 / (1 / innerFilm + 1 / cup.innerConductance);
  const coffee = coffeeCapacity(settings);
  const milk = milkCapacity(settings);

  const top = reader(settings, lid ? 'lid' : plan.stirred ? 'stirred' : 'open', exact, (t) =>
    lid
      ? liddedSurface(t, room, diameter, settings.airSpeed)
      : liquidSurface(t, room, diameter, settings.airSpeed, plan.stirred),
  );
  const sideFor = (volume: number) => {
    const height = volume / surfaceArea;
    return reader(settings, `side ${volume}`, exact, (t) =>
      outerWall(t, room, cup.outerConductance, height, diameter, settings.airSpeed, cup.emissivity),
    );
  };

  let volume = settings.coffeeVolume / 1e6;
  let capacity = coffee;
  let wetted = (4 * volume) / diameter;
  let side = sideFor(volume);
  let surfaceTemp = settings.coffeeTemp;
  const a = new Float64Array(WIDTH);
  const b = new Float64Array(WIDTH);

  const rates = (liquid: number, wall: number): Rates => {
    top(liquid, a);
    side(wall, b);
    surfaceTemp = a[4];
    const intoWall = wetted * inner * (liquid - wall);
    return [
      -(surfaceArea * (a[0] + a[1] + a[2]) + intoWall) / capacity,
      (intoWall - wetted * (b[1] + b[2])) / wallCapacity,
      surfaceArea * a[0],
      surfaceArea * a[1] + wetted * b[1],
      surfaceArea * a[2] + wetted * b[2],
      surfaceArea * a[3],
    ];
  };

  const steps = Math.round(horizon / dt);
  const out = emptyTrajectory(steps + 1, dt);
  const milkStep = plan.milkTime === null ? -1 : Math.round(plan.milkTime / dt);
  const wallStart = plan.prewarmed ? PREWARM_TEMP : room;

  // liquid, wall, evaporation, convection, radiation, vapour
  const y: Rates = [settings.coffeeTemp, wallStart, 0, 0, 0, 0];
  let milkHeat = 0;
  let milkTemp = NaN;

  for (let i = 0; i <= steps; i++) {
    if (i === milkStep && milk > 0) {
      milkTemp = milkTempAt(settings, i * dt);
      out.milkIndex = i;
      out.beforeMilk = y[0];
      out.milkTempAtPour = milkTemp;
      y[0] = mix(capacity, y[0], milk, milkTemp);
      capacity += milk;
      volume += settings.milkVolume / 1e6;
      wetted = (4 * volume) / diameter;
      side = sideFor(volume);
    }
    if (out.milkIndex >= 0) milkHeat = milk * (y[0] - milkTemp);

    // The first evaluation of the step doubles as the reading of the surface temperature.
    const k1 = rates(y[0], y[1]);
    out.liquid[i] = y[0];
    out.wall[i] = y[1];
    out.surface[i] = surfaceTemp;
    out.evaporation[i] = y[2];
    out.convection[i] = y[3];
    out.radiation[i] = y[4];
    out.vapour[i] = y[5];
    out.wallHeat[i] = wallCapacity * (y[1] - wallStart);
    out.milkHeat[i] = milkHeat;
    if (i === steps) break;

    const k2 = rates(y[0] + (dt / 2) * k1[0], y[1] + (dt / 2) * k1[1]);
    const k3 = rates(y[0] + (dt / 2) * k2[0], y[1] + (dt / 2) * k2[1]);
    const k4 = rates(y[0] + dt * k3[0], y[1] + dt * k3[1]);
    for (let j = 0; j < 6; j++) y[j] += (dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]);
  }
  return out;
}
