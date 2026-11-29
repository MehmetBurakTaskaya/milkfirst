import { simulate } from './model';
import { fitRate, simulateNewton } from './newton';
import type { Ledger, ModelId, Plan, Settings, Trajectory } from './types';

export type StrategyId = 'first' | 'last' | 'mid' | 'none' | 'lid' | 'warm' | 'stir';

export interface Strategy {
  name: string;
  blurb: string;
  /** Default milk moment as a share of the wait, or null for no milk. */
  milkAt: number | null;
  lid: boolean;
  prewarmed: boolean;
  stirred: boolean;
}

const plain = { lid: false, prewarmed: false, stirred: false };

export const STRATEGIES: Record<StrategyId, Strategy> = {
  first: {
    name: 'Milk straight away',
    blurb: 'The milk goes in as soon as the coffee is poured, and the two cool down together.',
    milkAt: 0,
    ...plain,
  },
  last: {
    name: 'Milk just before drinking',
    blurb: 'The coffee waits black. The milk goes in at the last moment.',
    milkAt: 1,
    ...plain,
  },
  mid: {
    name: 'Milk part-way',
    blurb: 'Black for the first stretch of the wait, white for the rest.',
    milkAt: 0.5,
    ...plain,
  },
  none: {
    name: 'No milk',
    blurb: 'Black from start to finish. Not a fair fight, but it shows what the milk costs.',
    milkAt: null,
    ...plain,
  },
  lid: {
    name: 'Lid on, milk at the end',
    blurb: 'A lid keeps the vapour in while the coffee waits. It comes off for the milk.',
    milkAt: 1,
    ...plain,
    lid: true,
  },
  warm: {
    name: 'Pre-warmed cup, milk at the end',
    blurb: 'The cup was rinsed with hot water first, so it takes less out of the coffee.',
    milkAt: 1,
    ...plain,
    prewarmed: true,
  },
  stir: {
    name: 'Stirred all the while, milk at the end',
    blurb: 'A spoon keeps going round, so the surface never grows its cooler skin.',
    milkAt: 1,
    ...plain,
    stirred: true,
  },
};

export const STRATEGY_IDS = Object.keys(STRATEGIES) as StrategyId[];

/** Turns a strategy and a milk moment (share of the wait) into what happens to one cup. */
export function planFor(id: StrategyId, milkAt: number, settings: Settings): Plan {
  const strategy = STRATEGIES[id];
  return {
    milkTime:
      strategy.milkAt === null || settings.milkVolume === 0
        ? null
        : Math.round(milkAt * settings.drinkAt),
    lid: strategy.lid,
    prewarmed: strategy.prewarmed,
    stirred: strategy.stirred,
  };
}

/**
 * Runs one cup under the chosen model. The Newton models have a single free number, the rate
 * constant, and it is fitted here: the exponential goes through the pour and through the
 * temperature the full model gives the same cup, left black, at drinking time.
 */
export function runCup(
  settings: Settings,
  plan: Plan,
  horizon: number,
  model: ModelId = settings.model,
): Trajectory {
  if (model === 'full') return simulate(settings, plan, horizon);
  const black = simulate(settings, { ...plan, milkTime: null }, settings.drinkAt);
  const rate = fitRate(
    settings.coffeeTemp,
    black.liquid[settings.drinkAt],
    settings.roomTemp,
    settings.drinkAt,
  );
  return simulateNewton(settings, model, rate, plan.milkTime, horizon);
}

export function ledgerAt(run: Trajectory, index: number): Ledger {
  return {
    evaporation: run.evaporation[index],
    convection: run.convection[index],
    radiation: run.radiation[index],
    wall: run.wallHeat[index],
    milk: run.milkHeat[index],
    lumped: run.lumped[index],
  };
}

/** First and last sample inside a temperature band, in seconds, or null if never inside. */
export function bandWindow(
  run: Trajectory,
  low: number,
  high: number,
): { from: number; to: number } | null {
  let from = -1;
  let to = -1;
  for (let i = 0; i < run.liquid.length; i++) {
    if (run.liquid[i] >= low && run.liquid[i] <= high) {
      if (from < 0) from = i;
      to = i;
    }
  }
  return from < 0 ? null : { from: from * run.dt, to: to * run.dt };
}
