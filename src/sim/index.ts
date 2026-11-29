export * from './constants';
export * from './cups';
export * from './fluxes';
export * from './lookup';
export * from './map';
export * from './model';
export * from './newton';
export * from './props';
export * from './scenario';
export * from './types';

import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  coffeeTemp: 85,
  coffeeVolume: 250,
  milkTemp: 5,
  milkVolume: 40,
  milkWaits: 'fridge',
  roomTemp: 21,
  cup: 'ceramic',
  diameter: 8,
  lid: false,
  airSpeed: 0,
  drinkAt: 600,
  model: 'full',
};
