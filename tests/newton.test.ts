import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  MAP_WAIT,
  advantageRow,
  blackRun,
  coffeeCapacity,
  coffeeShare,
  criticalMilkExcess,
  fitRate,
  newtonAdvantage,
  planFor,
  runCup,
  simulate,
  simulateNewton,
  type Settings,
} from '../src/sim';

const D = DEFAULT_SETTINGS;
const RATE = 1 / 1500;

function simulated(s: Settings, variant: 'newtonG' | 'newtonK', wait: number): number {
  const first = simulateNewton(s, variant, RATE, 0, wait).liquid[wait];
  const last = simulateNewton(s, variant, RATE, wait, wait).liquid[wait];
  return first - last;
}

describe('Newton cooling, same rate constant', () => {
  it('matches first - last = (1 - f)(room - milk)(1 - exp(-k t))', () => {
    for (const milkTemp of [0, 5, 21, 40, 60]) {
      for (const wait of [60, 600, 1800]) {
        const s: Settings = { ...D, milkTemp };
        const f = coffeeShare(s);
        const closed = (1 - f) * (s.roomTemp - milkTemp) * (1 - Math.exp(-RATE * wait));
        expect(simulated(s, 'newtonK', wait)).toBeCloseTo(closed, 10);
        expect(
          newtonAdvantage(
            'newtonK',
            s.coffeeTemp - s.roomTemp,
            milkTemp - s.roomTemp,
            f,
            RATE,
            wait,
          ),
        ).toBeCloseTo(closed, 10);
      }
    }
  });

  it('favours milk first exactly when the milk is colder than the room', () => {
    for (let milkTemp = 0; milkTemp <= 70; milkTemp += 2.5) {
      for (const roomTemp of [10, 21, 30]) {
        const s: Settings = { ...D, milkTemp, roomTemp };
        const gap = simulated(s, 'newtonK', 600);
        if (milkTemp < roomTemp) expect(gap).toBeGreaterThan(0);
        else if (milkTemp > roomTemp) expect(gap).toBeLessThan(0);
        else expect(gap).toBeCloseTo(0, 12);
      }
    }
  });

  it('never gains more than (1 - f)(room - milk)', () => {
    const f = coffeeShare(D);
    const ceiling = (1 - f) * (D.roomTemp - D.milkTemp);
    expect(simulated(D, 'newtonK', 1800)).toBeLessThan(ceiling);
    expect(ceiling).toBeLessThan(2.2);
  });
});

describe('Newton cooling, same loss per degree', () => {
  it('matches the closed form', () => {
    for (const milkTemp of [5, 21, 60]) {
      for (const wait of [60, 600, 1800]) {
        const s: Settings = { ...D, milkTemp };
        const closed = newtonAdvantage(
          'newtonG',
          s.coffeeTemp - s.roomTemp,
          milkTemp - s.roomTemp,
          coffeeShare(s),
          RATE,
          wait,
        );
        expect(simulated(s, 'newtonG', wait)).toBeCloseTo(closed, 10);
      }
    }
  });

  it('favours milk first exactly when the milk is below the critical temperature', () => {
    for (const wait of [30, 300, 900, 1800, 7200, 36000]) {
      const x0 = D.coffeeTemp - D.roomTemp;
      const critical = D.roomTemp + criticalMilkExcess(x0, coffeeShare(D), RATE, wait);
      // The threshold lies between the room and the fresh coffee and falls with the wait.
      expect(critical).toBeGreaterThan(D.roomTemp);
      expect(critical).toBeLessThan(D.coffeeTemp);
      expect(simulated({ ...D, milkTemp: critical - 0.5 }, 'newtonG', wait)).toBeGreaterThan(0);
      expect(simulated({ ...D, milkTemp: critical + 0.5 }, 'newtonG', wait)).toBeLessThan(0);
      expect(simulated({ ...D, milkTemp: critical }, 'newtonG', wait)).toBeCloseTo(0, 9);
    }
    const x0 = D.coffeeTemp - D.roomTemp;
    const f = coffeeShare(D);
    expect(criticalMilkExcess(x0, f, RATE, 1)).toBeCloseTo(x0, 1);
    expect(criticalMilkExcess(x0, f, RATE, 1e6)).toBeCloseTo(0, 6);
    expect(criticalMilkExcess(x0, f, RATE, 600)).toBeGreaterThan(
      criticalMilkExcess(x0, f, RATE, 1200),
    );
  });

  it('always favours milk first when the milk is no warmer than the room', () => {
    for (const milkTemp of [0, 5, 15, 21]) {
      for (const wait of [10, 600, 1800]) {
        expect(simulated({ ...D, milkTemp }, 'newtonG', wait)).toBeGreaterThan(0);
      }
    }
  });
});

describe('Newton cooling in general', () => {
  it('books every joule', () => {
    const run = simulateNewton(D, 'newtonG', RATE, 300, 900);
    for (const i of [0, 299, 300, 900]) {
      expect(run.lumped[i] + run.milkHeat[i]).toBeCloseTo(
        coffeeCapacity(D) * (D.coffeeTemp - run.liquid[i]),
        6,
      );
    }
  });

  it('ends at room temperature', () => {
    for (const variant of ['newtonG', 'newtonK'] as const) {
      for (const milkTime of [0, 300, null]) {
        const run = simulateNewton(D, variant, RATE, milkTime, 40000, 100);
        expect(run.liquid[run.liquid.length - 1]).toBeCloseTo(D.roomTemp, 6);
      }
    }
  });

  it('is fitted through the full model’s black cup at drinking time', () => {
    const black = planFor('none', 0, D);
    const full = simulate(D, black, D.drinkAt).liquid[D.drinkAt];
    expect(runCup(D, black, D.drinkAt, 'newtonG').liquid[D.drinkAt]).toBeCloseTo(full, 9);
    expect(runCup(D, black, D.drinkAt, 'newtonK').liquid[D.drinkAt]).toBeCloseTo(full, 9);
    const rate = fitRate(D.coffeeTemp, full, D.roomTemp, D.drinkAt);
    expect(rate).toBeGreaterThan(0);
    // Milk at the last moment is then the same in all three models.
    const lastPlan = planFor('last', 1, D);
    expect(runCup(D, lastPlan, D.drinkAt, 'newtonK').liquid[D.drinkAt]).toBeCloseTo(
      runCup(D, lastPlan, D.drinkAt, 'full').liquid[D.drinkAt],
      9,
    );
  });
});

describe('the map', () => {
  it('agrees with running the two cups one by one', () => {
    for (const model of ['full', 'newtonG', 'newtonK'] as const) {
      for (const milkWaits of ['fridge', 'jug'] as const) {
        const s: Settings = { ...D, model, milkWaits };
        const black = blackRun(s);
        for (const [axis, value] of [
          ['milkTemp', 40],
          ['milkVolume', 80],
        ] as const) {
          const row = advantageRow(s, axis, value, black);
          for (const wait of [MAP_WAIT.step, 600, MAP_WAIT.max]) {
            const here: Settings = { ...s, [axis]: value, drinkAt: wait };
            const first = runCup(here, planFor('first', 0, here), wait).liquid[wait];
            const last = runCup(here, planFor('last', 1, here), wait).liquid[wait];
            expect(row[wait / MAP_WAIT.step - 1]).toBeCloseTo(first - last, 4);
          }
        }
      }
    }
  });
});
