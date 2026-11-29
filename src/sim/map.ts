import { coffeeCapacity, milkCapacity, milkTempAt, mix, simulate } from './model';
import { fitRate, simulateNewton } from './newton';
import type { Plan, Settings, Trajectory } from './types';

export type MapAxis = 'milkTemp' | 'milkVolume';

export const MAP_AXES: Record<MapAxis, { min: number; max: number; rows: number }> = {
  milkTemp: { min: 0, max: 70, rows: 71 },
  milkVolume: { min: 5, max: 120, rows: 47 },
};

/** Longest wait on the map and the spacing of its columns, s. */
export const MAP_WAIT = { max: 1800, step: 15 };
export const MAP_COLUMNS = MAP_WAIT.max / MAP_WAIT.step;

const OPEN: Plan = { milkTime: null, lid: false, prewarmed: false, stirred: false };

/** The black cup is the same for every row, so it is run once and passed to each of them. */
export function blackRun(settings: Settings): Trajectory {
  return simulate(settings, OPEN, MAP_WAIT.max);
}

export function rowValue(axis: MapAxis, row: number): number {
  const { min, max, rows } = MAP_AXES[axis];
  return min + ((max - min) * row) / (rows - 1);
}

/**
 * One row of the map: milk straight away minus milk at the last moment, in degrees, for each
 * wait. Milk at the last moment is the black cup mixed at that instant, so a single run of the
 * milk-first cup gives the whole row.
 */
export function advantageRow(
  settings: Settings,
  axis: MapAxis,
  value: number,
  black: Trajectory,
): Float32Array {
  const s: Settings = { ...settings, [axis]: value };
  const coffee = coffeeCapacity(s);
  const milk = milkCapacity(s);
  const row = new Float32Array(MAP_COLUMNS);
  const full = s.model === 'full' ? simulate(s, { ...OPEN, milkTime: 0 }, MAP_WAIT.max) : null;

  for (let column = 0; column < MAP_COLUMNS; column++) {
    const wait = (column + 1) * MAP_WAIT.step;
    const last = mix(coffee, black.liquid[wait], milk, milkTempAt(s, wait));
    let first: number;
    if (full) {
      first = full.liquid[wait];
    } else {
      // As on the main page, Newton is refitted to the black cup for every wait.
      const rate = fitRate(s.coffeeTemp, black.liquid[wait], s.roomTemp, wait);
      first = simulateNewton(s, s.model as 'newtonG' | 'newtonK', rate, 0, wait, wait).liquid[1];
    }
    row[column] = first - last;
  }
  return row;
}
