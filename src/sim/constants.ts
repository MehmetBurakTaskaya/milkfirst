/**
 * Every number the model depends on, in SI units, with where it comes from.
 * "Estimate" means I picked a plausible value and did not measure it.
 */

export const GRAVITY = 9.81;
/** Stefan-Boltzmann constant, W/(m² K⁴). */
export const SIGMA = 5.670374e-8;
/** Universal gas constant, J/(mol K). */
export const GAS_CONSTANT = 8.314462;
export const MOLAR_MASS_AIR = 0.028965;
export const MOLAR_MASS_WATER = 0.018015;
/** Standard atmosphere, Pa. */
export const PRESSURE = 101_325;
export const KELVIN = 273.15;

/** Air near 45 °C, roughly the film between a hot cup and a room. Textbook table values. */
export const AIR = {
  conductivity: 0.0275,
  viscosity: 1.75e-5,
  prandtl: 0.71,
  /** Water vapour in air: 2.42e-5 m²/s at 20 °C, scaled with T^1.75 to the film temperature. */
  diffusivity: 2.9e-5,
};
export const SCHMIDT = AIR.viscosity / AIR.diffusivity;

/** Relative humidity of the room. Fixed; an estimate for a heated indoor space. */
export const HUMIDITY = 0.5;

/** Coffee is treated as water. */
export const COFFEE = { density: 1000, heatCapacity: 4180 };
/** Whole milk, typical handbook values. */
export const MILK = { density: 1030, heatCapacity: 3900 };

/**
 * Water in the thermal infrared is close to black whatever it looks like to the eye, so black
 * and white coffee get the same emissivity. Emissivity tables list 0.95 for water.
 */
export const LIQUID_EMISSIVITY = 0.95;

/**
 * Liquid side of the free surface: turbulent natural convection under a cooled surface,
 * Nu = 0.15 Ra^(1/3), which makes the flux K (T - Ts)^(4/3) independent of the cup size.
 * K = 0.15 k (g beta / (nu alpha))^(1/3) with water properties at 70 °C
 * (k 0.66 W/(m K), beta 5.8e-4 1/K, nu 4.1e-7 m²/s, alpha 1.6e-7 m²/s).
 */
export const SKIN_COEFFICIENT = 438;
/** Stirring replaces the skin with forced convection. W/(m² K), estimate. */
export const STIRRED_SKIN = 3000;

/** Water against the inside of the cup wall, W/(m² K). Estimates; the wall and the air film dominate. */
export const INNER_FILM = 400;
export const INNER_FILM_STIRRED = 1500;

/** Coffee to the underside of a lid across the humid gap, W/(m² K). Estimate. */
export const LID_GAP = 25;
export const LID_EMISSIVITY = 0.9;

/** Wall temperature of a cup rinsed with hot water beforehand, °C. Estimate. */
export const PREWARM_TEMP = 60;

/** Time constants for milk left on the counter, s. Estimates: a full one-litre carton, a small jug. */
export const MILK_WARMING = { fridge: Infinity, carton: 7200, jug: 1200 } as const;

/** Rough convention for "pleasant to drink", °C. Preference studies centre near 60 °C. */
export const COMFORT = { low: 55, high: 65 } as const;
