import { COMFORT, type Settings, type Trajectory } from '../sim';
import { clock, decimal } from './format';
import { fitCanvas, type Palette } from './theme';

export interface ChartView {
  runs: Trajectory[];
  settings: Settings;
  /** Seconds shown on the time axis. */
  horizon: number;
  /** How far the cups have got, s. */
  playhead: number;
  /** Pointer position in seconds, or null. */
  hover: number | null;
  dragging: boolean;
}

interface Frame {
  left: number;
  right: number;
  top: number;
  bottom: number;
  x: (seconds: number) => number;
  y: (celsius: number) => number;
}

const DASHES: number[][] = [[], [], [7, 5]];

export function laneColour(index: number, palette: Palette): string {
  return index === 0 ? palette.accent : palette.ink;
}

/** The smallest round step that leaves the labels on the time axis room to breathe. */
function timeStep(horizon: number, width: number): number {
  const roomFor = Math.max(2, Math.floor(width / 64));
  return [60, 120, 300, 600].find((step) => horizon / step <= roomFor) ?? 900;
}

/** Spreads labels that would overlap, keeping their order. */
function spread(ys: number[], gap: number, top: number, bottom: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < order.length; i++) {
    if (order[i].y - order[i - 1].y < gap) order[i].y = order[i - 1].y + gap;
  }
  const overflow = order.length ? order[order.length - 1].y - bottom : 0;
  if (overflow > 0) for (const item of order) item.y -= overflow;
  for (let i = order.length - 2; i >= 0; i--) {
    if (order[i + 1].y - order[i].y < gap) order[i].y = order[i + 1].y - gap;
  }
  const out = new Array<number>(ys.length);
  for (const item of order) out[item.i] = Math.max(top, item.y);
  return out;
}

export class Chart {
  private frame: Frame | null = null;
  private drinkAt = 0;

  constructor(readonly canvas: HTMLCanvasElement) {}

  /** Seconds under a pointer position, or null outside the plot. */
  timeAt(clientX: number): number | null {
    if (!this.frame) return null;
    const x = clientX - this.canvas.getBoundingClientRect().left;
    const { left, right } = this.frame;
    if (x < left - 12 || x > right + 12) return null;
    const share = Math.min(1, Math.max(0, (x - left) / (right - left)));
    return share * this.horizonSeconds;
  }

  /** Whether a pointer is close enough to the sip marker to grab it. */
  nearMarker(clientX: number): boolean {
    if (!this.frame) return false;
    const x = clientX - this.canvas.getBoundingClientRect().left;
    return Math.abs(x - this.frame.x(this.drinkAt)) < 16;
  }

  private horizonSeconds = 1;

  draw(view: ChartView, palette: Palette): void {
    const width = this.canvas.clientWidth;
    if (width === 0) return;
    const height = width < 520 ? 250 : 330;
    const ctx = fitCanvas(this.canvas, width, height);
    const { runs, settings, horizon, playhead } = view;
    this.drinkAt = settings.drinkAt;
    this.horizonSeconds = horizon;

    let coldest = COMFORT.low - 3;
    for (const run of runs) {
      for (let i = 0; i <= horizon; i += 5) coldest = Math.min(coldest, run.liquid[i]);
    }
    const yMin = Math.floor((coldest - 1) / 5) * 5;
    const yMax = Math.ceil((settings.coffeeTemp + 1) / 5) * 5;

    const left = 44;
    const right = width - 14;
    const top = 34;
    const bottom = height - 30;
    const x = (seconds: number) => left + ((right - left) * seconds) / horizon;
    const y = (celsius: number) => bottom - ((bottom - top) * (celsius - yMin)) / (yMax - yMin);
    this.frame = { left, right, top, bottom, x, y };

    ctx.clearRect(0, 0, width, height);
    ctx.font = `500 12px ${palette.fontSans}`;
    ctx.textBaseline = 'middle';

    // The comfortable band sits behind everything else.
    const bandTop = y(Math.min(yMax, COMFORT.high));
    const bandBottom = y(Math.max(yMin, COMFORT.low));
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = palette.accent;
    ctx.fillRect(left, bandTop, right - left, bandBottom - bandTop);
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.accent;
    ctx.textAlign = 'right';
    ctx.fillText(
      width < 520 ? 'comfortable' : 'comfortable to drink, roughly',
      right - 6,
      bandTop + 11,
    );

    // Grid and axes.
    ctx.lineWidth = 1;
    ctx.textAlign = 'right';
    for (let t = yMin; t <= yMax; t += yMax - yMin > 45 ? 10 : 5) {
      ctx.strokeStyle = palette.line;
      ctx.beginPath();
      ctx.moveTo(left, Math.round(y(t)) + 0.5);
      ctx.lineTo(right, Math.round(y(t)) + 0.5);
      ctx.stroke();
      ctx.fillStyle = palette.muted;
      ctx.fillText(`${t}°`, left - 8, y(t));
    }
    ctx.textAlign = 'center';
    const step = timeStep(horizon, right - left);
    for (let s = 0; s <= horizon; s += step) {
      ctx.fillStyle = palette.muted;
      ctx.fillText(s === 0 ? 'poured' : `${s / 60} min`, Math.max(x(s), left + 16), bottom + 16);
      ctx.strokeStyle = palette.muted;
      ctx.beginPath();
      ctx.moveTo(Math.round(x(s)) + 0.5, bottom);
      ctx.lineTo(Math.round(x(s)) + 0.5, bottom + 5);
      ctx.stroke();
    }
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(left, bottom + 0.5);
    ctx.lineTo(right, bottom + 0.5);
    ctx.stroke();

    // The curves, as far as the cups have got.
    const until = Math.min(horizon, playhead);
    const whole = Math.floor(until);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    runs.forEach((run, index) => {
      const at = (seconds: number) => {
        const i = Math.min(run.liquid.length - 2, Math.floor(seconds));
        return run.liquid[i] + (run.liquid[i + 1] - run.liquid[i]) * (seconds - i);
      };
      ctx.strokeStyle = laneColour(index, palette);
      ctx.lineWidth = 2.5;
      ctx.setLineDash(DASHES[index]);
      ctx.beginPath();
      const milk = run.milkIndex;
      if (milk === 0) ctx.moveTo(x(0), y(run.beforeMilk));
      else ctx.moveTo(x(0), y(run.liquid[0]));
      if (milk === 0) ctx.lineTo(x(0), y(run.liquid[0]));
      for (let i = 1; i <= whole; i++) {
        // At the milk moment the curve drops straight down, from black to white coffee.
        if (i === milk) ctx.lineTo(x(i), y(run.beforeMilk));
        ctx.lineTo(x(i), y(run.liquid[i]));
      }
      // Between samples the end of the line glides, unless the milk falls in that gap.
      if (until > whole && whole + 1 !== milk) ctx.lineTo(x(until), y(at(until)));
      ctx.stroke();
      ctx.setLineDash([]);

      if (milk >= 0 && milk <= whole) {
        const mx = x(milk);
        const my = y(run.beforeMilk);
        ctx.fillStyle = palette.milk;
        ctx.strokeStyle = palette.paper;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(mx, my - 15);
        ctx.bezierCurveTo(mx + 7, my - 6, mx + 5, my, mx, my);
        ctx.bezierCurveTo(mx - 5, my, mx - 7, my - 6, mx, my - 15);
        ctx.fill();
        ctx.stroke();
      }
    });

    // Numbered ends, so the three lines can be told apart without a legend.
    if (until < horizon) {
      const ys = spread(
        runs.map((run) => y(run.liquid[whole])),
        17,
        top,
        bottom,
      );
      runs.forEach((_, index) => this.tag(ctx, palette, index, x(until) + 13, ys[index]));
      ctx.strokeStyle = palette.muted;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(x(until), top);
      ctx.lineTo(x(until), bottom);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // With the marker near the right edge its readings need that corner, so the tags move in.
      const crowded = x(settings.drinkAt) > right - 90;
      const at = crowded ? Math.round(settings.drinkAt * 0.8) : horizon;
      const ys = spread(
        runs.map((run) => y(run.liquid[at])),
        17,
        top,
        bottom,
      );
      runs.forEach((_, index) => this.tag(ctx, palette, index, x(at) - 9, ys[index] - 12));
    }

    // The sip marker.
    const sx = x(settings.drinkAt);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = view.dragging ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, top - 6);
    ctx.lineTo(sx, bottom);
    ctx.stroke();
    const label = `first sip ${clock(settings.drinkAt)}`;
    ctx.font = `650 12px ${palette.fontSans}`;
    const pill = ctx.measureText(label).width + 34;
    const px = Math.min(right - pill, Math.max(left, sx - pill / 2));
    ctx.fillStyle = palette.ink;
    ctx.beginPath();
    ctx.roundRect(px, top - 30, pill, 24, 12);
    ctx.fill();
    ctx.fillStyle = palette.paper;
    ctx.textAlign = 'left';
    ctx.fillText(label, px + 24, top - 17.5);
    // Grip arrows on the pill say that it can be dragged.
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 13, top - 22);
    ctx.lineTo(px + 9, top - 18);
    ctx.lineTo(px + 13, top - 14);
    ctx.moveTo(px + 16, top - 22);
    ctx.lineTo(px + 20, top - 18);
    ctx.lineTo(px + 16, top - 14);
    ctx.stroke();

    if (playhead >= settings.drinkAt) {
      this.readings(ctx, palette, view, settings.drinkAt, true);
    }
    if (view.hover !== null && !view.dragging && view.hover <= until) {
      const hx = x(view.hover);
      ctx.strokeStyle = palette.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, top);
      ctx.lineTo(hx, bottom);
      ctx.stroke();
      this.readings(ctx, palette, view, Math.round(view.hover), false);
    }
  }

  private tag(
    ctx: CanvasRenderingContext2D,
    palette: Palette,
    index: number,
    x: number,
    y: number,
  ): void {
    ctx.fillStyle = laneColour(index, palette);
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.paper;
    ctx.font = `700 11px ${palette.fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(index + 1), x, y + 0.5);
  }

  /** Dots on the three curves at one moment, with their temperatures beside them. */
  private readings(
    ctx: CanvasRenderingContext2D,
    palette: Palette,
    view: ChartView,
    seconds: number,
    strong: boolean,
  ): void {
    const { x, y, right, top, bottom } = this.frame!;
    const px = x(seconds);
    const flip = px > right - 64;
    const ys = spread(
      view.runs.map((run) => y(run.liquid[seconds])),
      16,
      top + 8,
      bottom - 8,
    );
    ctx.font = `${strong ? 700 : 600} 12px ${palette.fontSans}`;
    view.runs.forEach((run, index) => {
      const value = run.liquid[seconds];
      ctx.fillStyle = palette.paper;
      ctx.strokeStyle = laneColour(index, palette);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, y(value), 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const text = `${decimal(value)}°`;
      const width = ctx.measureText(text).width + 8;
      const tx = flip ? px - 10 - width : px + 10;
      ctx.fillStyle = palette.paper;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(tx, ys[index] - 8, width, 16);
      ctx.globalAlpha = 1;
      ctx.fillStyle = laneColour(index, palette);
      ctx.textAlign = 'left';
      ctx.fillText(text, tx + 4, ys[index] + 0.5);
    });
  }
}
