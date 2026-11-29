import {
  AIR,
  GRAVITY,
  HUMIDITY,
  KELVIN,
  LID_EMISSIVITY,
  LID_GAP,
  LIQUID_EMISSIVITY,
  SCHMIDT,
  SIGMA,
  SKIN_COEFFICIENT,
  STIRRED_SKIN,
} from './constants';
import { latentHeat, moistAirDensity, saturationPressure, vapourMassFraction } from './props';

/** Heat leaving one square metre, W/m², by channel. `vapour` is the mass flux in kg/(m² s). */
export interface SurfaceFlux {
  temperature: number;
  evaporation: number;
  convection: number;
  radiation: number;
  vapour: number;
}

/** Natural and forced coefficients do not simply add; the cube-root blend is the common choice. */
const blend = (natural: number, forced: number) => Math.cbrt(natural ** 3 + forced ** 3);

function radiation(emissivity: number, surface: number, room: number): number {
  return emissivity * SIGMA * ((surface + KELVIN) ** 4 - (room + KELVIN) ** 4);
}

/**
 * Air side of a horizontal surface facing up, at temperature `surface`.
 *
 * Natural convection: Nu = C (Gr Pr)^(1/4) and, by the heat and mass transfer analogy,
 * Sh = C (Gr Sc)^(1/4), with the length scale area/perimeter = d/4. C is 0.54 when the gas at
 * the surface is lighter than the room air and 0.27 when it is heavier. The Grashof number
 * uses the density difference of the moist air, so the light water vapour adds to the draught.
 * A draught adds a laminar flat-plate term, Nu = 0.664 Re^(1/2) Pr^(1/3) over the diameter.
 *
 * Evaporation: mass flux = g ln(1 + B), B = (Ys - Yroom) / (1 - Ys) in mass fractions. At low
 * rates this is the plain g (Ys - Yroom); near boiling the outward flow of vapour matters.
 */
export function openSurface(
  surface: number,
  room: number,
  diameter: number,
  airSpeed: number,
  wet: boolean,
  emissivity: number,
): SurfaceFlux {
  const roomVapour = HUMIDITY * saturationPressure(room);
  const surfaceVapour = wet ? saturationPressure(surface) : roomVapour;
  const rhoRoom = moistAirDensity(room, roomVapour);
  const rhoSurface = moistAirDensity(surface, surfaceVapour);
  const rhoMean = (rhoRoom + rhoSurface) / 2;

  const length = diameter / 4;
  const grashof =
    (GRAVITY * Math.abs(rhoRoom - rhoSurface) * length ** 3) / (rhoMean * AIR.viscosity ** 2);
  const c = rhoSurface < rhoRoom ? 0.54 : 0.27;
  const reynolds = (airSpeed * diameter) / AIR.viscosity;
  const forced = 0.664 * Math.sqrt(reynolds);

  const heat = blend(
    (c * (grashof * AIR.prandtl) ** 0.25 * AIR.conductivity) / length,
    (forced * Math.cbrt(AIR.prandtl) * AIR.conductivity) / diameter,
  );

  let vapour = 0;
  if (wet) {
    const mass = blend(
      (c * (grashof * SCHMIDT) ** 0.25 * AIR.diffusivity) / length,
      (forced * Math.cbrt(SCHMIDT) * AIR.diffusivity) / diameter,
    );
    const ys = vapourMassFraction(surfaceVapour);
    const driving = (ys - vapourMassFraction(roomVapour)) / (1 - ys);
    vapour = rhoMean * mass * Math.log1p(driving);
  }

  return {
    temperature: surface,
    evaporation: vapour * latentHeat(surface),
    convection: heat * (surface - room),
    radiation: radiation(emissivity, surface, room),
    vapour,
  };
}

/**
 * Outside of the cup wall at temperature `surface`: a vertical surface of height `height`.
 * Natural convection after Churchill and Chu, a draught after Churchill and Bernstein for a
 * cylinder in cross flow.
 */
export function wallSurface(
  surface: number,
  room: number,
  height: number,
  diameter: number,
  airSpeed: number,
  emissivity: number,
): SurfaceFlux {
  const film = (surface + room) / 2 + KELVIN;
  const alpha = AIR.viscosity / AIR.prandtl;
  const rayleigh =
    (GRAVITY * Math.abs(surface - room) * height ** 3) / (film * AIR.viscosity * alpha);
  const natural =
    (0.825 + (0.387 * rayleigh ** (1 / 6)) / (1 + (0.492 / AIR.prandtl) ** (9 / 16)) ** (8 / 27)) **
    2;

  let forced = 0;
  if (airSpeed > 0) {
    const reynolds = (airSpeed * diameter) / AIR.viscosity;
    forced =
      0.3 +
      ((0.62 * Math.sqrt(reynolds) * Math.cbrt(AIR.prandtl)) /
        (1 + (0.4 / AIR.prandtl) ** (2 / 3)) ** 0.25) *
        (1 + (reynolds / 282_000) ** (5 / 8)) ** (4 / 5);
  }
  const heat = blend((natural * AIR.conductivity) / height, (forced * AIR.conductivity) / diameter);

  return {
    temperature: surface,
    evaporation: 0,
    convection: heat * (surface - room),
    radiation: radiation(emissivity, surface, room),
    vapour: 0,
  };
}

/**
 * Finds the temperature of a surface that sits between a heat source and the room: the root of
 * supply(x) - loss(x), which falls as x rises. Newton steps, kept inside a shrinking bracket.
 */
function balance(low: number, high: number, guess: number, net: (x: number) => number): number {
  let lo = low;
  let hi = high;
  let x = Math.min(hi, Math.max(lo, guess));
  for (let i = 0; i < 60; i++) {
    const f = net(x);
    if (f > 0) lo = x;
    else hi = x;
    if (hi - lo < 1e-11) break;
    const h = 1e-4;
    const slope = (net(x + h) - f) / h;
    let next = slope < 0 ? x - f / slope : NaN;
    if (!(next > lo && next < hi)) next = (lo + hi) / 2;
    if (Math.abs(next - x) < 1e-12) {
      x = next;
      break;
    }
    x = next;
  }
  return x;
}

/**
 * The free surface of the liquid. Evaporation takes its heat from a thin skin, which ends up
 * several degrees cooler than the bulk; the skin temperature is where what the liquid can
 * deliver equals what the air side removes.
 */
export function liquidSurface(
  liquid: number,
  room: number,
  diameter: number,
  airSpeed: number,
  stirred: boolean,
): SurfaceFlux {
  const supply = (surface: number) => {
    const drop = liquid - surface;
    return stirred
      ? STIRRED_SKIN * drop
      : SKIN_COEFFICIENT * Math.sign(drop) * Math.abs(drop) ** (4 / 3);
  };
  const loss = (surface: number) => {
    const flux = openSurface(surface, room, diameter, airSpeed, true, LIQUID_EMISSIVITY);
    return flux.evaporation + flux.convection + flux.radiation;
  };
  const low = Math.min(liquid, room) - 40;
  const high = Math.max(liquid, room) + 1;
  const surface = balance(low, high, liquid - 0.1 * (liquid - room), (x) => supply(x) - loss(x));
  return openSurface(surface, room, diameter, airSpeed, true, LIQUID_EMISSIVITY);
}

/** A lid: no vapour escapes, and the lid's top loses heat like a dry plate. */
export function liddedSurface(
  liquid: number,
  room: number,
  diameter: number,
  airSpeed: number,
): SurfaceFlux {
  const loss = (lid: number) => {
    const flux = openSurface(lid, room, diameter, airSpeed, false, LID_EMISSIVITY);
    return flux.convection + flux.radiation;
  };
  const low = Math.min(liquid, room) - 1;
  const high = Math.max(liquid, room) + 1;
  const lid = balance(low, high, (liquid + room) / 2, (x) => LID_GAP * (liquid - x) - loss(x));
  return openSurface(lid, room, diameter, airSpeed, false, LID_EMISSIVITY);
}

/** The outer face of the wall, fed from the wall's thermal centre through `conductance`. */
export function outerWall(
  wall: number,
  room: number,
  conductance: number,
  height: number,
  diameter: number,
  airSpeed: number,
  emissivity: number,
): SurfaceFlux {
  const loss = (face: number) => {
    const flux = wallSurface(face, room, height, diameter, airSpeed, emissivity);
    return flux.convection + flux.radiation;
  };
  const low = Math.min(wall, room) - 1;
  const high = Math.max(wall, room) + 1;
  const face = balance(low, high, (wall + room) / 2, (x) => conductance * (wall - x) - loss(x));
  return wallSurface(face, room, height, diameter, airSpeed, emissivity);
}
