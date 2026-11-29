import { PREWARM_TEMP, type CupId, type Plan, type Settings, type Trajectory } from '../sim';
import { decimal, mix } from './format';
import { fitCanvas, type Palette } from './theme';

export interface CupScene {
  run: Trajectory;
  settings: Settings;
  plan: Plan;
  /** Seconds since pouring. */
  time: number;
  /** Progress of the pouring animation, 0 to 1; outside that range nothing is being poured. */
  pour: number;
  /** Milk temperature right now, for the label on the jug. */
  milkTemp: number;
  /** Wall-clock seconds, which drive the steam and the spoon. */
  wallClock: number;
  still: boolean;
}

export const SCENE_HEIGHT = 168;

/** Outline of a cup body between the rim at `top` and the table at `base`. */
function body(
  ctx: CanvasRenderingContext2D,
  cup: CupId,
  cx: number,
  top: number,
  base: number,
  rx: number,
): void {
  const foot = cup === 'paper' ? rx * 0.74 : cup === 'ceramic' ? rx * 0.86 : rx * 0.94;
  const round = cup === 'ceramic' ? 12 : cup === 'paper' ? 3 : 6;
  ctx.beginPath();
  ctx.moveTo(cx - rx, top);
  ctx.lineTo(cx - foot, base - round);
  ctx.quadraticCurveTo(cx - foot, base, cx - foot + round, base);
  ctx.lineTo(cx + foot - round, base);
  ctx.quadraticCurveTo(cx + foot, base, cx + foot, base - round);
  ctx.lineTo(cx + rx, top);
  ctx.closePath();
}

export function drawCup(canvas: HTMLCanvasElement, scene: CupScene, palette: Palette): void {
  const width = canvas.clientWidth;
  if (width === 0) return;
  const ctx = fitCanvas(canvas, width, SCENE_HEIGHT);
  const { run, settings, plan, time } = scene;
  const index = Math.min(run.liquid.length - 1, Math.floor(time));
  const lid = settings.lid || plan.lid;
  const milked = run.milkIndex >= 0 && index >= run.milkIndex;
  const hasMilk = plan.milkTime !== null;

  ctx.clearRect(0, 0, width, SCENE_HEIGHT);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const table = SCENE_HEIGHT - 20;
  const cx = hasMilk ? width * 0.38 : width * 0.5;
  const rx = 24 + settings.diameter * 3.3;
  const ry = rx * 0.2;
  const volume = settings.coffeeVolume + settings.milkVolume;
  const depth = volume / ((Math.PI * settings.diameter ** 2) / 4);
  const tall = Math.min(104, Math.max(48, 22 + depth * 9));
  const top = table - tall;

  // The table.
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, table + 1);
  ctx.lineTo(width - 8, table + 1);
  ctx.stroke();

  // The wall takes on a warmer tone as it heats up.
  const wallTemp = run.wall[index];
  const warmth = Number.isNaN(wallTemp)
    ? 0
    : Math.min(1, Math.max(0, (wallTemp - settings.roomTemp) / (PREWARM_TEMP - 10)));
  const steel = settings.cup === 'insulated';
  const wallColour = mix(steel ? palette.line : palette.cup, palette.accent, warmth * 0.3);

  // Coffee darkens to its own colour; milk pulls it towards latte.
  const share = settings.milkVolume / Math.max(1, settings.coffeeVolume);
  const blend = milked
    ? (1 - Math.exp(-7 * share)) * Math.min(1, scene.pour > 0 ? scene.pour : 1)
    : 0;
  const liquid = mix(palette.coffee, palette.latte, blend);

  if (settings.cup === 'ceramic') {
    ctx.strokeStyle = wallColour;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(cx - rx + 1, top + tall * 0.46, 15, tall * 0.26, 0, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(
      cx - rx + 1,
      top + tall * 0.46,
      19,
      tall * 0.26 + 4,
      0,
      Math.PI * 0.5,
      Math.PI * 1.5,
    );
    ctx.stroke();
  }

  body(ctx, settings.cup, cx, top, table, rx);
  if (settings.cup === 'glass') {
    ctx.fillStyle = palette.surface;
    ctx.fill();
    // The drink shows through the glass.
    ctx.save();
    ctx.clip();
    ctx.fillStyle = liquid;
    ctx.fillRect(cx - rx, top + 9, rx * 2, tall - 15);
    ctx.restore();
    body(ctx, settings.cup, cx, top, table, rx);
  } else {
    ctx.fillStyle = wallColour;
    ctx.fill();
  }
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (settings.cup === 'paper') {
    // The sleeve.
    ctx.save();
    body(ctx, settings.cup, cx, top, table, rx);
    ctx.clip();
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(cx - rx, top + tall * 0.38, rx * 2, tall * 0.3);
    ctx.restore();
  }
  if (steel) {
    ctx.strokeStyle = palette.muted;
    ctx.lineWidth = 1;
    for (const offset of [0.3, 0.7]) {
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.92, top + tall * offset);
      ctx.lineTo(cx + rx * 0.92, top + tall * offset);
      ctx.stroke();
    }
  }

  // The opening, seen slightly from above.
  ctx.beginPath();
  ctx.ellipse(cx, top, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = lid ? mix(palette.ink, palette.cup, 0.25) : wallColour;
  ctx.fill();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (lid) {
    // A flat lid with a sip hole.
    ctx.fillStyle = palette.paper;
    ctx.beginPath();
    ctx.ellipse(cx + rx * 0.5, top + 1, 5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(cx, top + 1.5, rx - 5, ry - 2.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = liquid;
    ctx.fill();
    if (milked && scene.pour > 0 && scene.pour < 1) {
      // A swirl of milk that has not mixed in yet.
      ctx.strokeStyle = palette.latte;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 1 - scene.pour;
      ctx.beginPath();
      ctx.ellipse(cx + 4, top + 1.5, (rx - 12) * scene.pour, (ry - 4) * scene.pour, 0, 0, 5);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  if (plan.stirred && !lid) {
    const swing = scene.still ? 0.3 : Math.sin(scene.wallClock * 5) * 0.5;
    const sx = cx + swing * (rx - 12);
    ctx.strokeStyle = palette.muted;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, top + 2);
    ctx.lineTo(sx + 12 + swing * 6, top - 34);
    ctx.stroke();
  }

  // Steam: as many wisps, and as dense, as the cup is losing vapour.
  if (!lid && !Number.isNaN(run.vapour[index]) && run.vapour.length > 1) {
    const next = Math.min(run.vapour.length - 1, index + 1);
    const before = Math.max(0, next - 1);
    const rate = (run.vapour[next] - run.vapour[before]) / run.dt;
    const area = (Math.PI * (settings.diameter / 100) ** 2) / 4;
    const strength = Math.min(1, Math.max(0, rate / area / 0.0032));
    const wisps = 5;
    ctx.strokeStyle = palette.muted;
    for (let w = 0; w < wisps; w++) {
      const visible = Math.min(1, Math.max(0, strength * wisps * 1.15 - w * 0.9));
      if (visible <= 0.02) continue;
      // Wisps are ordered from the middle outwards, so the last to fade is the central one.
      const side = w === 0 ? 0 : (w % 2 ? -1 : 1) * Math.ceil(w / 2);
      const wx = cx + side * (rx - 10) * 0.42;
      const phase = scene.still ? w * 1.7 : scene.wallClock * 1.6 + w * 1.7;
      const rise = 26 + 30 * strength;
      ctx.lineWidth = 2.2;
      for (let seg = 0; seg < 10; seg++) {
        const a = seg / 10;
        const b = (seg + 1) / 10;
        const xa = wx + Math.sin(a * 5 - phase) * 5 * a;
        const xb = wx + Math.sin(b * 5 - phase) * 5 * b;
        ctx.globalAlpha = visible * 0.6 * (1 - a) * Math.min(1, a * 5 + 0.2);
        ctx.beginPath();
        ctx.moveTo(xa, top - 6 - a * rise);
        ctx.lineTo(xb, top - 6 - b * rise);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  if (!hasMilk) return;

  // The milk waits in a small jug beside the cup until its moment.
  const pouring = scene.pour > 0 && scene.pour < 1;
  const jx = pouring ? cx + rx + 22 : Math.min(width - 30, cx + rx + 40);
  const jy = pouring ? top - 30 : table;
  const jw = 17;
  const jh = 36;
  ctx.save();
  ctx.translate(jx, jy);
  if (pouring) ctx.rotate(-1.05);
  ctx.beginPath();
  ctx.moveTo(-jw, -jh);
  ctx.lineTo(-jw - 6, -jh - 4);
  ctx.lineTo(-jw + 4, -jh);
  ctx.lineTo(jw, -jh);
  ctx.lineTo(jw - 2, 0);
  ctx.lineTo(-jw + 2, 0);
  ctx.closePath();
  ctx.fillStyle = palette.surface;
  ctx.fill();
  if (!milked) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = palette.milk;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(-jw - 6, -jh * 0.62, jw * 2 + 8, jh);
    ctx.restore();
  }
  ctx.strokeStyle = palette.milk;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(jw + 1, -jh * 0.5, 7, 9, 0, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.stroke();
  ctx.restore();

  if (pouring) {
    ctx.strokeStyle = palette.milk;
    ctx.lineWidth = 3.5;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(jx - 26, jy - 24);
    ctx.quadraticCurveTo(cx + 12, top - 40, cx + 6, top + 1);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (!milked) {
    ctx.fillStyle = palette.milk;
    ctx.font = `650 12px ${palette.fontSans}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${decimal(scene.milkTemp, 0)}°`, jx, table - jh - 10);
  }
}
