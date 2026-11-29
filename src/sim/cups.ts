export type CupId = 'paper' | 'ceramic' | 'glass' | 'insulated';

export interface Cup {
  name: string;
  /** Mass of the wall that takes part in the heat exchange, kg. */
  mass: number;
  /** Specific heat of the wall material, J/(kg K). */
  heatCapacity: number;
  /** Conductance per area from the wall's thermal centre to its inner and outer face, W/(m² K). */
  innerConductance: number;
  outerConductance: number;
  /** Emissivity of the outside. */
  emissivity: number;
}

/**
 * Typical cups, not measured ones. Conductances are 2k/L for a wall of thickness L seen from
 * its middle. The insulated tumbler is different: its thermal mass is the inner steel shell,
 * and the outward path is the vacuum gap, summed up in one small conductance.
 */
export const CUPS: Record<CupId, Cup> = {
  paper: {
    name: 'Paper cup',
    mass: 0.012,
    heatCapacity: 1340,
    innerConductance: 500,
    outerConductance: 500,
    emissivity: 0.9,
  },
  ceramic: {
    name: 'Ceramic mug',
    mass: 0.33,
    heatCapacity: 900,
    innerConductance: 600,
    outerConductance: 600,
    emissivity: 0.92,
  },
  glass: {
    name: 'Glass',
    mass: 0.28,
    heatCapacity: 840,
    innerConductance: 500,
    outerConductance: 500,
    emissivity: 0.92,
  },
  insulated: {
    name: 'Insulated tumbler',
    mass: 0.12,
    heatCapacity: 500,
    innerConductance: 5000,
    outerConductance: 0.8,
    emissivity: 0.3,
  },
};

export const CUP_IDS = Object.keys(CUPS) as CupId[];
