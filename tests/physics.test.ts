import { describe, expect, it } from 'vitest';
import {
  CUP_IDS,
  DEFAULT_SETTINGS,
  STRATEGY_IDS,
  STRATEGIES,
  coffeeCapacity,
  latentHeat,
  liddedSurface,
  liquidSurface,
  milkCapacity,
  mix,
  openSurface,
  planFor,
  saturationPressure,
  simulate,
  type Plan,
  type Settings,
  type Trajectory,
} from '../src/sim';

const D = DEFAULT_SETTINGS;
const plan = (id: keyof typeof STRATEGIES, s: Settings = D): Plan =>
  planFor(id, STRATEGIES[id].milkAt ?? 0, s);
const last = (run: Trajectory) => run.liquid[run.liquid.length - 1];

describe('properties', () => {
  it('reproduces steam-table saturation pressures', () => {
    expect(saturationPressure(20)).toBeCloseTo(2339, -1.5);
    expect(saturationPressure(60) / 19_946).toBeCloseTo(1, 2);
    expect(saturationPressure(100) / 101_325).toBeCloseTo(1, 2);
  });

  it('has a latent heat that falls with temperature', () => {
    expect(latentHeat(100) / 2.257e6).toBeCloseTo(1, 2);
    expect(latentHeat(20)).toBeGreaterThan(latentHeat(80));
  });
});

describe('surfaces', () => {
  it('loses far more by evaporation than by anything else when hot and open', () => {
    const flux = liquidSurface(85, 21, 0.08, 0, false);
    expect(flux.evaporation).toBeGreaterThan(5 * (flux.convection + flux.radiation));
  });

  it('gives the surface a skin several degrees cooler than the bulk', () => {
    const flux = liquidSurface(85, 21, 0.08, 0, false);
    expect(85 - flux.temperature).toBeGreaterThan(3);
    expect(85 - flux.temperature).toBeLessThan(15);
    // Stirring all but removes it.
    expect(85 - liquidSurface(85, 21, 0.08, 0, true).temperature).toBeLessThan(5);
  });

  it('evaporates more the hotter the surface and the stronger the draught', () => {
    let previous = 0;
    for (let t = 25; t <= 95; t += 5) {
      const flux = openSurface(t, 21, 0.08, 0, true, 0.96).evaporation;
      expect(flux).toBeGreaterThan(previous);
      previous = flux;
    }
    const still = openSurface(70, 21, 0.08, 0, true, 0.96);
    const windy = openSurface(70, 21, 0.08, 1.5, true, 0.96);
    expect(windy.evaporation).toBeGreaterThan(still.evaporation);
    expect(windy.convection).toBeGreaterThan(still.convection);
  });

  it('balances the skin: what the liquid delivers is what the air removes', () => {
    for (const liquid of [95, 70, 40, 22]) {
      const flux = liquidSurface(liquid, 21, 0.08, 0.3, false);
      const delivered = 438 * (liquid - flux.temperature) ** (4 / 3);
      const removed = flux.evaporation + flux.convection + flux.radiation;
      expect(delivered).toBeCloseTo(removed, 5);
    }
  });

  it('lets no vapour through a lid', () => {
    const flux = liddedSurface(85, 21, 0.08, 0);
    expect(flux.evaporation).toBe(0);
    expect(flux.temperature).toBeLessThan(85);
    expect(flux.temperature).toBeGreaterThan(21);
  });

  it('exchanges nothing dry at room temperature', () => {
    const flux = openSurface(21, 21, 0.08, 0, false, 0.9);
    expect(flux.convection + flux.radiation).toBeCloseTo(0, 9);
  });
});

describe('mixing', () => {
  it('conserves enthalpy', () => {
    const coffee = coffeeCapacity(D);
    const milk = milkCapacity(D);
    const mixed = mix(coffee, 85, milk, 5);
    expect(coffee * (85 - mixed)).toBeCloseTo(milk * (mixed - 5), 6);
    expect(mixed).toBeGreaterThan(5);
    expect(mixed).toBeLessThan(85);
  });

  it('drops the cup by the enthalpy balance at the milk moment', () => {
    const run = simulate(D, plan('mid'), 600);
    expect(run.milkIndex).toBe(300);
    const expected = mix(coffeeCapacity(D), run.beforeMilk, milkCapacity(D), 5);
    expect(run.liquid[300]).toBeCloseTo(expected, 10);
    expect(run.liquid[299]).toBeGreaterThan(run.beforeMilk);
  });
});

describe('full model', () => {
  it('accounts for every joule the coffee gives up', () => {
    for (const cup of CUP_IDS) {
      for (const id of STRATEGY_IDS) {
        for (const airSpeed of [0, 1]) {
          const s: Settings = { ...D, cup, airSpeed };
          const run = simulate(s, plan(id, s), 900);
          for (const i of [1, 300, 600, 900]) {
            const given = coffeeCapacity(s) * (s.coffeeTemp - run.liquid[i]);
            const booked =
              run.evaporation[i] +
              run.convection[i] +
              run.radiation[i] +
              run.wallHeat[i] +
              run.milkHeat[i];
            expect(Math.abs(given - booked)).toBeLessThan(1e-6 * coffeeCapacity(s));
          }
        }
      }
    }
  });

  it('keeps every temperature between the coldest thing around and the fresh coffee', () => {
    for (const cup of CUP_IDS) {
      for (const id of STRATEGY_IDS) {
        for (const milkTemp of [5, 21, 60]) {
          const s: Settings = { ...D, cup, milkTemp };
          const run = simulate(s, plan(id, s), 1800);
          // Evaporation can pull an open cup a few degrees under room temperature, no further.
          const floor = Math.min(milkTemp, s.roomTemp - 8);
          for (const t of run.liquid) {
            expect(t).toBeLessThanOrEqual(s.coffeeTemp + 1e-9);
            expect(t).toBeGreaterThanOrEqual(floor);
          }
          // Until the milk goes in, a cup that was not pre-warmed can only cool.
          const until = run.milkIndex < 0 ? run.liquid.length : run.milkIndex;
          for (let i = 1; i < until && id !== 'warm'; i++) {
            expect(run.liquid[i]).toBeLessThan(run.liquid[i - 1]);
          }
        }
      }
    }
  });

  it('never lets heat flow the wrong way through a channel while the cup is hot', () => {
    const run = simulate(D, plan('first'), 1800);
    for (let i = 1; i < run.liquid.length; i++) {
      expect(run.evaporation[i]).toBeGreaterThan(run.evaporation[i - 1]);
      expect(run.convection[i]).toBeGreaterThan(run.convection[i - 1]);
      expect(run.radiation[i]).toBeGreaterThan(run.radiation[i - 1]);
      expect(run.vapour[i]).toBeGreaterThan(run.vapour[i - 1]);
    }
  });

  it('settles at room temperature under a lid, whatever the strategy', () => {
    const s: Settings = { ...D, cup: 'paper', lid: true };
    for (const id of ['first', 'last', 'mid', 'none', 'warm'] as const) {
      const run = simulate(s, plan(id, s), 48 * 3600, 4);
      expect(last(run)).toBeCloseTo(s.roomTemp, 1);
      expect(run.wall[run.wall.length - 1]).toBeCloseTo(s.roomTemp, 1);
    }
  });

  it('settles a little below room temperature when open, at one point for every milk moment', () => {
    const ends = (['first', 'last', 'mid', 'warm'] as const).map((id) =>
      last(simulate(D, plan(id), 36 * 3600, 4)),
    );
    for (const end of ends) {
      // An open cup in a room at 50% humidity keeps evaporating: it ends up between the
      // wet-bulb temperature and the room, not at the room.
      expect(end).toBeLessThan(D.roomTemp - 0.5);
      expect(end).toBeGreaterThan(D.roomTemp - 6);
      expect(end).toBeCloseTo(ends[0], 6);
    }
    // Less liquid or a stirred surface shift that point by a fraction of a degree.
    for (const id of ['none', 'stir'] as const) {
      expect(last(simulate(D, plan(id), 36 * 3600, 4))).toBeCloseTo(ends[0], 0);
    }
    // There, evaporation is paid for by heat flowing in from the room.
    const settled = liquidSurface(ends[0], D.roomTemp, D.diameter / 100, 0, false);
    expect(settled.evaporation).toBeGreaterThan(0);
    expect(settled.convection + settled.radiation).toBeLessThan(0);
  });

  it('lets a warm mug hand heat back after cold milk goes in late', () => {
    const run = simulate(D, plan('last'), 660);
    expect(run.wall[600]).toBeGreaterThan(run.liquid[600]);
    expect(run.liquid[630]).toBeGreaterThan(run.liquid[600]);
  });

  it('does not depend on the time step', () => {
    for (const cup of ['paper', 'ceramic'] as const) {
      const s: Settings = { ...D, cup };
      const coarse = simulate(s, plan('mid', s), 900, 1);
      const fine = simulate(s, plan('mid', s), 900, 0.25);
      const finer = simulate(s, plan('mid', s), 900, 0.125);
      for (const seconds of [60, 300, 600, 900]) {
        expect(Math.abs(coarse.liquid[seconds] - fine.liquid[seconds * 4])).toBeLessThan(2e-3);
        expect(Math.abs(fine.liquid[seconds * 4] - finer.liquid[seconds * 8])).toBeLessThan(5e-4);
      }
    }
  });

  it('reads the same from its tables as from solving every surface afresh', () => {
    for (const id of ['first', 'lid', 'stir'] as const) {
      const quick = simulate(D, plan(id), 600);
      const exact = simulate(D, plan(id), 600, 1, true);
      for (const i of [60, 300, 600]) {
        expect(Math.abs(quick.liquid[i] - exact.liquid[i])).toBeLessThan(2e-3);
        expect(Math.abs(quick.evaporation[i] - exact.evaporation[i])).toBeLessThan(2);
      }
    }
  });

  it('ranks the obvious cases the obvious way', () => {
    const at = (s: Settings, id: keyof typeof STRATEGIES) =>
      simulate(s, plan(id, s), s.drinkAt).liquid[s.drinkAt];
    expect(at(D, 'none')).toBeGreaterThan(at(D, 'last'));
    expect(at(D, 'lid')).toBeGreaterThan(at(D, 'last'));
    expect(at(D, 'warm')).toBeGreaterThan(at(D, 'last'));
    expect(at(D, 'stir')).toBeLessThan(at(D, 'last'));
    expect(at({ ...D, airSpeed: 1 }, 'last')).toBeLessThan(at(D, 'last'));
    expect(at({ ...D, cup: 'insulated' }, 'last')).toBeGreaterThan(at(D, 'last'));
    expect(at({ ...D, diameter: 10 }, 'last')).toBeLessThan(at(D, 'last'));
  });

  it('warms milk left on the counter with heat from the room, not from the coffee', () => {
    const fridge = simulate(D, plan('last'), 600);
    const s: Settings = { ...D, milkWaits: 'jug' };
    const jug = simulate(s, plan('last', s), 600);
    expect(fridge.milkTempAtPour).toBe(5);
    expect(jug.milkTempAtPour).toBeGreaterThan(5);
    expect(jug.milkTempAtPour).toBeLessThan(D.roomTemp);
    expect(jug.liquid[600]).toBeGreaterThan(fridge.liquid[600]);
    // Poured at once, the milk has had no time to warm.
    expect(simulate(s, plan('first', s), 600).milkTempAtPour).toBe(5);
  });
});
