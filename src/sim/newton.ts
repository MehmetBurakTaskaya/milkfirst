import { coffeeCapacity, emptyTrajectory, milkCapacity, milkTempAt, mix } from './model';
import type { Settings, Trajectory } from './types';

/**
 * Newton's law of cooling in two flavours.
 *
 * 'newtonK' keeps the rate constant k the same before and after the milk. This is the
 * textbook exercise. 'newtonG' keeps the loss per degree G = k C the same instead, so the
 * bigger drink, having more heat capacity, cools more slowly: k becomes f k, with f the
 * coffee's share of the heat capacity.
 *
 * Writing x for a temperature above room temperature, x0 for the fresh coffee and xm for the
 * milk, a wait of t gives
 *
 *   milk last:   f x0 exp(-k t) + (1 - f) xm
 *   milk first:  (f x0 + (1 - f) xm) exp(-k' t),   k' = k or f k
 *
 * Same k:  first - last = -(1 - f) xm (1 - exp(-k t)). Milk first is warmer exactly when the
 *          milk is colder than the room, by at most (1 - f) |xm|, and it makes no difference
 *          at all for milk at room temperature.
 * Same G:  first - last = f x0 (exp(-f k t) - exp(-k t)) - (1 - f) xm (1 - exp(-f k t)).
 *          Milk first is warmer exactly when xm is below the critical value returned by
 *          criticalMilkExcess, which starts at x0 for no wait and falls to zero for a long one.
 */
export type NewtonVariant = 'newtonG' | 'newtonK';

/** Milk first minus milk last, in degrees, for milk whose temperature does not drift. */
export function newtonAdvantage(
  variant: NewtonVariant,
  coffeeExcess: number,
  milkExcess: number,
  share: number,
  rate: number,
  wait: number,
): number {
  const after = variant === 'newtonG' ? share * rate : rate;
  const first = (share * coffeeExcess + (1 - share) * milkExcess) * Math.exp(-after * wait);
  const last = share * coffeeExcess * Math.exp(-rate * wait) + (1 - share) * milkExcess;
  return first - last;
}

/** Same-G Newton cooling: milk first wins when the milk is less than this far above the room. */
export function criticalMilkExcess(
  coffeeExcess: number,
  share: number,
  rate: number,
  wait: number,
): number {
  const slow = Math.exp(-share * rate * wait);
  return (coffeeExcess * share * (slow - Math.exp(-rate * wait))) / ((1 - share) * (1 - slow));
}

/** The rate constant of the single exponential through a start and a later temperature. */
export function fitRate(start: number, later: number, room: number, seconds: number): number {
  return Math.log((start - room) / (later - room)) / seconds;
}

/** A Newton-cooled cup on the same sample grid as the full model. `rate` is for black coffee. */
export function simulateNewton(
  settings: Settings,
  variant: NewtonVariant,
  rate: number,
  milkTime: number | null,
  horizon: number,
  dt = 1,
): Trajectory {
  const room = settings.roomTemp;
  const coffee = coffeeCapacity(settings);
  const milk = milkCapacity(settings);
  const steps = Math.round(horizon / dt);
  const out = emptyTrajectory(steps + 1, dt);
  const milkStep = milkTime === null || milk === 0 ? -1 : Math.round(milkTime / dt);
  const after = variant === 'newtonG' ? (rate * coffee) / (coffee + milk) : rate;

  let mixed = NaN;
  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    let temp: number;
    if (milkStep < 0 || i < milkStep) {
      temp = room + (settings.coffeeTemp - room) * Math.exp(-rate * t);
    } else {
      if (i === milkStep) {
        out.milkIndex = i;
        out.beforeMilk = room + (settings.coffeeTemp - room) * Math.exp(-rate * t);
        out.milkTempAtPour = milkTempAt(settings, t);
        mixed = mix(coffee, out.beforeMilk, milk, out.milkTempAtPour);
      }
      temp = room + (mixed - room) * Math.exp(-after * (t - milkStep * dt));
    }
    out.liquid[i] = temp;
    out.wall[i] = NaN;
    out.surface[i] = temp;
    const milkHeat = out.milkIndex >= 0 ? milk * (temp - out.milkTempAtPour) : 0;
    out.milkHeat[i] = milkHeat;
    // One lump, one channel: whatever the coffee no longer has and the milk did not take.
    out.lumped[i] = coffee * (settings.coffeeTemp - temp) - milkHeat;
  }
  return out;
}
