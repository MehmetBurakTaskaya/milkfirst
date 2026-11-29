import type { CupId } from './cups';

export type ModelId = 'full' | 'newtonG' | 'newtonK';
export type MilkWaits = 'fridge' | 'carton' | 'jug';

/** Everything the three cups share. Temperatures in °C, volumes in ml. */
export interface Settings {
  coffeeTemp: number;
  coffeeVolume: number;
  /** Temperature of the milk when the coffee is poured. */
  milkTemp: number;
  milkVolume: number;
  /** Where the milk spends the wait. Out of the fridge it drifts towards room temperature. */
  milkWaits: MilkWaits;
  roomTemp: number;
  cup: CupId;
  /** Inner diameter of the cup, cm. Sets the free surface and, with the volume, the wetted wall. */
  diameter: number;
  lid: boolean;
  /** Air speed across the cup, m/s. */
  airSpeed: number;
  /** Seconds from pouring to the first sip. */
  drinkAt: number;
  model: ModelId;
}

/** What is done to one particular cup. */
export interface Plan {
  /** Seconds after pouring at which the milk goes in, or null for no milk. */
  milkTime: number | null;
  lid: boolean;
  prewarmed: boolean;
  stirred: boolean;
}

/** Heat the coffee has handed over so far, in joules, by where it went. */
export interface Ledger {
  evaporation: number;
  convection: number;
  radiation: number;
  /** Stored in the cup wall. Negative when a pre-warmed cup gives heat back. */
  wall: number;
  /** Spent on bringing the milk up to the temperature of the drink. */
  milk: number;
  /** Newton models only: everything that left, with no way to tell the channels apart. */
  lumped: number;
}

export interface Trajectory {
  /** Seconds between samples. */
  dt: number;
  /** Liquid temperature at each sample, after any milk added at that instant. */
  liquid: Float64Array;
  wall: Float64Array;
  /** Temperature of the liquid surface, or of the lid when there is one. */
  surface: Float64Array;
  evaporation: Float64Array;
  convection: Float64Array;
  radiation: Float64Array;
  wallHeat: Float64Array;
  milkHeat: Float64Array;
  lumped: Float64Array;
  /** Water evaporated so far, kg. */
  vapour: Float64Array;
  /** Sample at which the milk went in, or -1. */
  milkIndex: number;
  /** Liquid temperature just before the milk, and the milk's own temperature at that moment. */
  beforeMilk: number;
  milkTempAtPour: number;
}
