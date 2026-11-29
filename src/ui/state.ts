import {
  CUP_IDS,
  DEFAULT_SETTINGS,
  STRATEGIES,
  STRATEGY_IDS,
  type CupId,
  type MilkWaits,
  type ModelId,
  type Settings,
  type StrategyId,
} from '../sim';

export type MilkKind = 'fridge' | 'room' | 'steamed' | 'custom';

export interface AppState {
  settings: Settings;
  /** Where the milk temperature comes from. 'room' follows the room slider. */
  milkKind: MilkKind;
  lanes: [StrategyId, StrategyId, StrategyId];
  /** Each cup's milk moment, in percent of the wait. */
  milkAt: [number, number, number];
  /** Simulated seconds per real second. */
  speed: number;
}

export const SPEEDS = [10, 20, 40, 80, 160] as const;
export const MILK_PRESETS = { fridge: 5, steamed: 60 } as const;

/** Slider ranges, shared by the settings panel and the URL parser. */
export const LIMITS = {
  coffeeTemp: [60, 96],
  coffeeVolume: [120, 400],
  milkTemp: [0, 70],
  milkVolume: [0, 120],
  roomTemp: [5, 35],
  diameter: [5, 11],
  airSpeed: [0, 3],
  drinkAt: [60, 1800],
} as const;

export const DEFAULT_STATE: AppState = {
  settings: DEFAULT_SETTINGS,
  milkKind: 'fridge',
  lanes: ['first', 'last', 'mid'],
  milkAt: [0, 100, 50],
  speed: 40,
};

export function cloneState(state: AppState): AppState {
  return {
    ...state,
    settings: { ...state.settings },
    lanes: [...state.lanes],
    milkAt: [...state.milkAt],
  };
}

/** Keeps the milk temperature in step with its named source. */
export function settle(state: AppState): void {
  const s = state.settings;
  if (state.milkKind === 'room') s.milkTemp = s.roomTemp;
  else if (state.milkKind !== 'custom') s.milkTemp = MILK_PRESETS[state.milkKind];
}

/** The chart runs a little past the first sip, so the marker has room on both sides. */
export function horizonFor(drinkAt: number): number {
  return Math.min(2400, Math.ceil(Math.max(drinkAt * 1.3, drinkAt + 180) / 60) * 60);
}

const KINDS: MilkKind[] = ['fridge', 'room', 'steamed', 'custom'];
const WAITS: MilkWaits[] = ['fridge', 'carton', 'jug'];
const MODELS: ModelId[] = ['full', 'newtonG', 'newtonK'];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function readNumber(
  params: URLSearchParams,
  key: string,
  fallback: number,
  [min, max]: readonly [number, number],
) {
  const raw = params.get(key);
  if (raw === null || raw.trim() === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? clamp(value, min, max) : fallback;
}

function readChoice<T extends string>(params: URLSearchParams, key: string, all: T[], fallback: T) {
  const raw = params.get(key) as T;
  return all.includes(raw) ? raw : fallback;
}

export function encodeState(state: AppState): string {
  const s = state.settings;
  return new URLSearchParams({
    cups: state.lanes.join('-'),
    at: state.milkAt.join('-'),
    coffee: String(s.coffeeTemp),
    pour: String(s.coffeeVolume),
    milk: state.milkKind,
    mt: String(s.milkTemp),
    ml: String(s.milkVolume),
    waits: s.milkWaits,
    room: String(s.roomTemp),
    cup: s.cup,
    d: String(s.diameter),
    lid: s.lid ? '1' : '0',
    air: String(s.airSpeed),
    sip: String(s.drinkAt / 60),
    model: s.model,
    speed: String(state.speed),
  }).toString();
}

export function decodeState(query: string): AppState {
  const params = new URLSearchParams(query);
  const state = cloneState(DEFAULT_STATE);
  const d = DEFAULT_STATE.settings;

  const moments = (params.get('at') ?? '').split('-');
  (params.get('cups') ?? '').split('-').forEach((code, i) => {
    if (i > 2 || !STRATEGY_IDS.includes(code as StrategyId)) return;
    state.lanes[i] = code as StrategyId;
    state.milkAt[i] = (STRATEGIES[state.lanes[i]].milkAt ?? 0) * 100;
  });
  moments.forEach((raw, i) => {
    const value = Number(raw);
    if (i < 3 && raw !== '' && Number.isFinite(value)) {
      state.milkAt[i] = Math.round(clamp(value, 0, 100));
    }
  });

  const speed = readNumber(params, 'speed', state.speed, [1, 1000]);
  state.speed = SPEEDS.reduce((best, s) =>
    Math.abs(s - speed) < Math.abs(best - speed) ? s : best,
  );
  state.milkKind = readChoice(params, 'milk', KINDS, state.milkKind);

  const lid = params.get('lid');
  state.settings = {
    coffeeTemp: readNumber(params, 'coffee', d.coffeeTemp, LIMITS.coffeeTemp),
    coffeeVolume: Math.round(readNumber(params, 'pour', d.coffeeVolume, LIMITS.coffeeVolume)),
    milkTemp: readNumber(params, 'mt', d.milkTemp, LIMITS.milkTemp),
    milkVolume: Math.round(readNumber(params, 'ml', d.milkVolume, LIMITS.milkVolume)),
    milkWaits: readChoice(params, 'waits', WAITS, d.milkWaits),
    roomTemp: readNumber(params, 'room', d.roomTemp, LIMITS.roomTemp),
    cup: readChoice(params, 'cup', CUP_IDS as CupId[], d.cup),
    diameter: readNumber(params, 'd', d.diameter, LIMITS.diameter),
    lid: lid === null ? d.lid : lid === '1',
    airSpeed: readNumber(params, 'air', d.airSpeed, LIMITS.airSpeed),
    // Whole half minutes keep every milk moment on the one-second grid of the simulation.
    drinkAt: Math.round(readNumber(params, 'sip', d.drinkAt / 60, [1, 30]) * 2) * 30,
    model: readChoice(params, 'model', MODELS, d.model),
  };
  settle(state);
  return state;
}
