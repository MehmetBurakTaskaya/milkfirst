import { MAP_AXES, MAP_COLUMNS, MAP_WAIT, type MapAxis, type Settings } from '../sim';
import { decimal, mix } from './format';
import { fitCanvas, type Palette } from './theme';

export interface MapView {
  axis: MapAxis;
  /** One array per row, bottom row first; null where the worker has not got to yet. */
  rows: Array<Float32Array | null>;
  settings: Settings;
  hover: { wait: number; value: number } | null;
}

export interface MapPoint {
  /** Seconds. */
  wait: number;
  /** Milk temperature or volume, depending on the axis. */
  value: number;
  /** Milk first minus milk last, or null where not computed yet. */
  gap: number | null;
}

const AXIS_LABEL: Record<MapAxis, (value: number) => string> = {
  milkTemp: (v) => `${v}°`,
  milkVolume: (v) => `${v} ml`,
};

/** Half-degree bands read better than a smooth ramp: the eye can count them. */
const BAND = 0.5;

export class HeatMap {
  private box = { left: 0, right: 1, top: 0, bottom: 1 };
  private axis: MapAxis = 'milkTemp';
  private rows: Array<Float32Array | null> = [];

  constructor(readonly canvas: HTMLCanvasElement) {}

  pointAt(clientX: number, clientY: number): MapPoint | null {
    const rect = this.canvas.getBoundingClientRect();
    const { left, right, top, bottom } = this.box;
    const fx = (clientX - rect.left - left) / (right - left);
    const fy = (bottom - (clientY - rect.top)) / (bottom - top);
    if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
    const { min, max, rows } = MAP_AXES[this.axis];
    const column = Math.min(MAP_COLUMNS - 1, Math.floor(fx * MAP_COLUMNS));
    const row = Math.min(rows - 1, Math.round(fy * (rows - 1)));
    return {
      wait: (column + 1) * MAP_WAIT.step,
      value: min + ((max - min) * row) / (rows - 1),
      gap: this.rows[row]?.[column] ?? null,
    };
  }

  draw(view: MapView, palette: Palette): void {
    const width = this.canvas.clientWidth;
    if (width === 0) return;
    const height = width < 520 ? 300 : 400;
    const ctx = fitCanvas(this.canvas, width, height);
    const { min, max, rows } = MAP_AXES[view.axis];
    this.axis = view.axis;
    this.rows = view.rows;

    const left = 52;
    const right = width - 12;
    const top = 10;
    const bottom = height - 44;
    this.box = { left, right, top, bottom };
    const cellW = (right - left) / MAP_COLUMNS;
    const cellH = (bottom - top) / rows;
    // Row r is centred on its value, so the cells overhang the axis ends by half a cell.
    const xOf = (wait: number) =>
      left + ((wait - MAP_WAIT.step / 2) / MAP_WAIT.max) * (right - left);
    const yOf = (value: number) =>
      bottom - ((value - min) / (max - min)) * (bottom - top - cellH) - cellH / 2;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = palette.surface;
    ctx.fillRect(left, top, right - left, bottom - top);

    let largest = 1;
    for (const row of view.rows) {
      if (row) for (const v of row) largest = Math.max(largest, Math.abs(v));
    }
    const scale = Math.ceil(largest);
    const colour = (gap: number) => {
      const banded = (Math.floor(Math.abs(gap) / BAND) + 0.5) * BAND;
      return mix(
        palette.surface,
        gap >= 0 ? palette.accent : palette.milk,
        0.08 + 0.92 * (banded / scale),
      );
    };

    view.rows.forEach((row, r) => {
      if (!row) return;
      const y = bottom - (r + 1) * cellH;
      for (let c = 0; c < MAP_COLUMNS; c++) {
        ctx.fillStyle = colour(row[c]);
        // Cells overlap by a hair, or the gaps between them show as a grid.
        ctx.fillRect(left + c * cellW, y, cellW + 0.6, cellH + 0.6);
      }
    });

    // The zero line: marching squares over the cell centres.
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    let labelAt: [number, number] | null = null;
    for (let r = 0; r + 1 < rows; r++) {
      const a = view.rows[r];
      const b = view.rows[r + 1];
      if (!a || !b) continue;
      for (let c = 0; c + 1 < MAP_COLUMNS; c++) {
        const corners = [a[c], a[c + 1], b[c + 1], b[c]];
        const px = [c, c + 1, c + 1, c];
        const py = [r, r, r + 1, r + 1];
        const crossings: Array<[number, number]> = [];
        for (let e = 0; e < 4; e++) {
          const u = corners[e];
          const v = corners[(e + 1) % 4];
          if (u >= 0 === v >= 0) continue;
          const t = u / (u - v);
          const gx = px[e] + (px[(e + 1) % 4] - px[e]) * t;
          const gy = py[e] + (py[(e + 1) % 4] - py[e]) * t;
          crossings.push([left + (gx + 0.5) * cellW, bottom - (gy + 0.5) * cellH]);
        }
        for (let i = 0; i + 1 < crossings.length; i += 2) {
          ctx.moveTo(crossings[i][0], crossings[i][1]);
          ctx.lineTo(crossings[i + 1][0], crossings[i + 1][1]);
          if (c === Math.floor(MAP_COLUMNS * 0.62)) labelAt = crossings[i];
        }
      }
    }
    ctx.stroke();

    ctx.font = `600 12px ${palette.fontSans}`;
    ctx.textBaseline = 'middle';
    if (labelAt) {
      const text = 'no difference';
      const w = ctx.measureText(text).width + 12;
      const lx = Math.min(right - w - 4, labelAt[0] - w / 2);
      const ly = Math.max(top + 12, labelAt[1] - 16);
      ctx.fillStyle = palette.ink;
      ctx.beginPath();
      ctx.roundRect(lx, ly - 10, w, 20, 10);
      ctx.fill();
      ctx.fillStyle = palette.paper;
      ctx.textAlign = 'left';
      ctx.fillText(text, lx + 6, ly + 0.5);
    }

    // Axes.
    ctx.font = `500 12px ${palette.fontSans}`;
    ctx.fillStyle = palette.muted;
    ctx.strokeStyle = palette.muted;
    ctx.lineWidth = 1;
    ctx.textAlign = 'center';
    for (let m = width < 520 ? 10 : 5; m <= 30; m += width < 520 ? 10 : 5) {
      const x = xOf(m * 60);
      ctx.fillText(`${m} min`, Math.min(x, right - 18), bottom + 16);
      ctx.beginPath();
      ctx.moveTo(x, bottom);
      ctx.lineTo(x, bottom + 5);
      ctx.stroke();
    }
    ctx.fillText('wait before the first sip', (left + right) / 2, bottom + 34);
    ctx.textAlign = 'right';
    const tick = view.axis === 'milkTemp' ? 10 : 20;
    for (let v = Math.ceil(min / tick) * tick; v <= max; v += tick) {
      ctx.fillText(AXIS_LABEL[view.axis](v), left - 8, yOf(v));
    }

    // Where the settings are right now.
    const s = view.settings;
    const mx = xOf(s.drinkAt);
    const my = yOf(Math.min(max, Math.max(min, s[view.axis])));
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(mx, my, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = palette.ink;
    ctx.beginPath();
    ctx.arc(mx, my, 2, 0, Math.PI * 2);
    ctx.fill();

    if (view.hover) {
      const hx = xOf(view.hover.wait);
      const hy = yOf(view.hover.value);
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, top);
      ctx.lineTo(hx, bottom);
      ctx.moveTo(left, hy);
      ctx.lineTo(right, hy);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

/** Fills the little scale under the map. */
export function drawScale(canvas: HTMLCanvasElement, largest: number, palette: Palette): void {
  const width = canvas.clientWidth;
  if (width === 0) return;
  const ctx = fitCanvas(canvas, width, 34);
  ctx.clearRect(0, 0, width, 34);
  const scale = Math.ceil(Math.max(1, largest));
  const bands = Math.round((2 * scale) / BAND);
  const w = width / bands;
  for (let i = 0; i < bands; i++) {
    const gap = -scale + (i + 0.5) * BAND;
    const banded = (Math.floor(Math.abs(gap) / BAND) + 0.5) * BAND;
    ctx.fillStyle = mix(
      palette.surface,
      gap >= 0 ? palette.accent : palette.milk,
      0.08 + 0.92 * (banded / scale),
    );
    ctx.fillRect(i * w, 0, w + 0.5, 12);
  }
  ctx.font = `500 12px ${palette.fontSans}`;
  ctx.fillStyle = palette.muted;
  ctx.textBaseline = 'middle';
  const every = scale > 6 ? 2 : 1;
  for (let v = -scale; v <= scale; v += every) {
    const x = ((v + scale) / (2 * scale)) * width;
    ctx.textAlign = v === -scale ? 'left' : v === scale ? 'right' : 'center';
    ctx.fillText(v === 0 ? '0' : `${v > 0 ? '+' : ''}${decimal(v, 0)}°`, x, 25);
  }
}
