const MINUS = '−';

/** One decimal, with a typographic minus. */
export function decimal(value: number, digits = 1): string {
  const text = Math.abs(value).toFixed(digits);
  return value < 0 && Number(text) !== 0 ? MINUS + text : text;
}

export const degrees = (value: number, digits = 1) => `${decimal(value, digits)} °C`;

/** 754 -> "12:34". */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** 600 -> "10 min", 90 -> "1½ min". */
export function minutes(seconds: number): string {
  const value = seconds / 60;
  const whole = Math.floor(value);
  if (value === whole) return `${whole} min`;
  return `${whole === 0 ? '' : whole}½ min`;
}

export const kilojoules = (joules: number) => `${decimal(joules / 1000)} kJ`;

export function mix(a: string, b: string, share: number): string {
  const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [x, y] = [parse(a), parse(b)];
  const t = Math.min(1, Math.max(0, share));
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(' ')})`;
}
