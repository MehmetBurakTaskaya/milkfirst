import { GAS_CONSTANT, KELVIN, MOLAR_MASS_AIR, MOLAR_MASS_WATER, PRESSURE } from './constants';

/**
 * Saturation pressure of water vapour in Pa. Antoine equation with the usual constants for
 * -20 to 100 °C (mmHg, °C): log10 p = 8.07131 - 1730.63 / (233.426 + T).
 */
export function saturationPressure(celsius: number): number {
  return 133.322 * 10 ** (8.07131 - 1730.63 / (233.426 + celsius));
}

/** Latent heat of evaporation in J/kg. Linear fit to steam-table values between 0 and 100 °C. */
export function latentHeat(celsius: number): number {
  return (2501 - 2.36 * celsius) * 1000;
}

/** Density of moist air in kg/m³ from the ideal-gas law, given the vapour partial pressure. */
export function moistAirDensity(celsius: number, vapourPressure: number): number {
  return (
    ((PRESSURE - vapourPressure) * MOLAR_MASS_AIR + vapourPressure * MOLAR_MASS_WATER) /
    (GAS_CONSTANT * (celsius + KELVIN))
  );
}

/** Mass fraction of vapour in moist air. */
export function vapourMassFraction(vapourPressure: number): number {
  const vapour = vapourPressure * MOLAR_MASS_WATER;
  return vapour / (vapour + (PRESSURE - vapourPressure) * MOLAR_MASS_AIR);
}
