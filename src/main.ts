import './styles.css';
import {
  COMFORT,
  CUPS,
  CUP_IDS,
  MAP_AXES,
  MAP_COLUMNS,
  MAP_WAIT,
  STRATEGIES,
  STRATEGY_IDS,
  bandWindow,
  fitRate,
  ledgerAt,
  liquidSurface,
  milkTempAt,
  planFor,
  rowValue,
  runCup,
  simulate,
  type Ledger,
  type MapAxis,
  type ModelId,
  type Plan,
  type Settings,
  type StrategyId,
  type Trajectory,
} from './sim';
import { Chart } from './ui/chart';
import { buildSettings } from './ui/controls';
import { SCENE_HEIGHT, drawCup } from './ui/cupview';
import { clock, decimal, degrees, kilojoules, minutes } from './ui/format';
import { HeatMap, drawScale } from './ui/mapview';
import {
  DEFAULT_STATE,
  LIMITS,
  SPEEDS,
  cloneState,
  decodeState,
  encodeState,
  horizonFor,
  settle,
  type AppState,
} from './ui/state';
import { initTheme, readPalette, type Palette } from './ui/theme';
import type { MapRequest, MapRow } from './worker/map.worker';

const POSITIONS = ['first', 'second', 'third'];
const MODELS: ModelId[] = ['full', 'newtonG', 'newtonK'];
/** The same names inside a sentence. */
const MODEL_WORDS: Record<ModelId, string> = {
  full: 'the full model',
  newtonG: 'Newton cooling with the same loss per degree',
  newtonK: 'Newton cooling with the same rate constant',
};
const MODEL_NAMES: Record<ModelId, string> = {
  full: 'Full model',
  newtonG: 'Newton, same loss per degree',
  newtonK: 'Newton, same rate constant',
};
type Channel = keyof Ledger;
const CHANNELS: Array<[Channel, string]> = [
  ['evaporation', 'Evaporation'],
  ['convection', 'Convection'],
  ['radiation', 'Radiation'],
  ['lumped', 'To the room'],
  ['wall', 'Cup wall'],
  ['milk', 'Milk'],
];
/** Real seconds the milk takes to pour. */
const POUR_SECONDS = 0.9;

interface Lane {
  select: HTMLSelectElement;
  blurb: HTMLElement;
  reading: HTMLElement;
  rank: HTMLElement;
  now: HTMLElement;
  moment: HTMLElement;
  momentInput: HTMLInputElement;
  momentOutput: HTMLElement;
  total: HTMLElement;
  bar: HTMLElement;
  segments: Record<Channel, HTMLElement>;
  keys: Record<Channel, { item: HTMLElement; value: HTMLElement }>;
  milkStat: HTMLElement;
  vapourStat: HTMLElement;
  comfortStat: HTMLElement;
  canvas: HTMLCanvasElement;
  plan: Plan;
  run: Trajectory;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let state: AppState = decodeState(window.location.search);
let palette: Palette = readPalette();
let horizon = horizonFor(state.settings.drinkAt);
// With reduced motion nothing plays by itself, so the finished picture is shown instead.
let playing = !reducedMotion.matches;
let playhead = playing ? 0 : horizon;
let lastFrame = 0;
let needsDraw = true;
let dragging = false;
let hover: number | null = null;
/** Temperature at the first sip, per model and cup. */
const sips: Record<ModelId, number[]> = { full: [], newtonG: [], newtonK: [] };
let barScale = 1;

// ---------------------------------------------------------------------------------------
// Lanes

const lanesRoot = $('lanes');
const chart = new Chart($<HTMLCanvasElement>('chart'));

const lanes: Lane[] = state.lanes.map((strategy, index) => {
  const article = document.createElement('article');
  article.className = 'lane';
  article.innerHTML = `
    <header class="lane-head">
      <span class="lane-tag" data-lane="${index}" aria-hidden="true">${index + 1}</span>
      <label class="lane-pick">
        <span class="visually-hidden">What happens to the ${POSITIONS[index]} cup</span>
        <select></select>
      </label>
      <p class="lane-blurb"></p>
      <div class="lane-read">
        <div class="lane-time"><span class="lane-rank"></span><output></output></div>
        <span class="lane-now"></span>
      </div>
    </header>
    <div class="lane-body">
      <canvas class="lane-view" role="img" style="height:${SCENE_HEIGHT}px"></canvas>
      <div class="lane-side">
        <div class="field lane-moment">
          <label class="field-label" for="moment-${index}">Milk goes in</label>
          <output for="moment-${index}"></output>
          <input id="moment-${index}" type="range" min="0" max="100" step="5" />
        </div>
        <div class="heat">
          <p class="heat-title">Where the heat went <output></output></p>
          <div class="heat-bar" role="img"></div>
          <ul class="heat-key"></ul>
        </div>
        <dl class="lane-stats">
          <div><dt>Milk</dt><dd data-stat="milk"></dd></div>
          <div><dt>Water lost as vapour</dt><dd data-stat="vapour"></dd></div>
          <div><dt>Within ${COMFORT.low} to ${COMFORT.high} °C</dt><dd data-stat="comfort"></dd></div>
        </dl>
      </div>
    </div>`;
  lanesRoot.append(article);

  const part = <T extends HTMLElement = HTMLElement>(selector: string) =>
    article.querySelector<T>(selector)!;
  const select = part<HTMLSelectElement>('select');
  for (const id of STRATEGY_IDS) {
    select.add(new Option(STRATEGIES[id].name, id, false, id === strategy));
  }
  select.addEventListener('change', () => {
    const id = select.value as StrategyId;
    state.lanes[index] = id;
    state.milkAt[index] = (STRATEGIES[id].milkAt ?? 0) * 100;
    changed();
  });

  const momentInput = part<HTMLInputElement>('.lane-moment input');
  momentInput.addEventListener('input', () => {
    state.milkAt[index] = Number(momentInput.value);
    // The three plain strategies are nothing but a milk moment, so the name follows the slider.
    const id = state.lanes[index];
    if (id === 'first' || id === 'last' || id === 'mid') {
      state.lanes[index] =
        state.milkAt[index] === 0 ? 'first' : state.milkAt[index] === 100 ? 'last' : 'mid';
    }
    changed();
  });

  const bar = part('.heat-bar');
  const key = part('.heat-key');
  const segments = {} as Lane['segments'];
  const keys = {} as Lane['keys'];
  for (const [channel, label] of CHANNELS) {
    const segment = document.createElement('span');
    segment.dataset.channel = channel;
    bar.append(segment);
    segments[channel] = segment;

    const item = document.createElement('li');
    item.innerHTML = `<span class="swatch" data-channel="${channel}"></span>${label} <b></b>`;
    key.append(item);
    keys[channel] = { item, value: item.querySelector('b')! };
  }

  return {
    select,
    blurb: part('.lane-blurb'),
    reading: part('.lane-time output'),
    rank: part('.lane-rank'),
    now: part('.lane-now'),
    moment: part('.lane-moment'),
    momentInput,
    momentOutput: part('.lane-moment output'),
    total: part('.heat-title output'),
    bar,
    segments,
    keys,
    milkStat: part('[data-stat="milk"]'),
    vapourStat: part('[data-stat="vapour"]'),
    comfortStat: part('[data-stat="comfort"]'),
    canvas: part<HTMLCanvasElement>('.lane-view'),
    plan: planFor(strategy, state.milkAt[index] / 100, state.settings),
    run: null as unknown as Trajectory,
  };
});

// ---------------------------------------------------------------------------------------
// Computing

const positive = (value: number) => (value > 0 ? value : 0);
const ledgerTotal = (ledger: Ledger) =>
  CHANNELS.reduce((sum, [channel]) => sum + positive(ledger[channel]), 0);

/** Runs the three cups. Everything on the page is read off these trajectories. */
function compute(): void {
  settle(state);
  const s = state.settings;
  // While the marker is dragged the time axis must not rescale under the pointer.
  if (!dragging) horizon = horizonFor(s.drinkAt);
  playhead = Math.min(playhead, horizon);

  lanes.forEach((lane, index) => {
    lane.plan = planFor(state.lanes[index], state.milkAt[index] / 100, s);
    lane.run = runCup(s, lane.plan, horizon);
  });
  for (const model of MODELS) {
    sips[model] = lanes.map((lane) =>
      model === s.model
        ? lane.run.liquid[s.drinkAt]
        : runCup(s, lane.plan, s.drinkAt, model).liquid[s.drinkAt],
    );
  }
  barScale = Math.max(1, ...lanes.map((lane) => ledgerTotal(ledgerAt(lane.run, s.drinkAt))));
}

function paintStatics(): void {
  const s = state.settings;
  lanes.forEach((lane, index) => {
    const id = state.lanes[index];
    const strategy = STRATEGIES[id];
    lane.select.value = id;
    lane.blurb.textContent = strategy.blurb;

    const hasMilk = lane.plan.milkTime !== null;
    lane.moment.hidden = !hasMilk;
    if (hasMilk) {
      const share = state.milkAt[index];
      lane.momentInput.value = String(share);
      lane.momentInput.style.setProperty('--fill', `${share}%`);
      lane.momentOutput.textContent =
        share === 0
          ? 'straight away'
          : share === 100
            ? 'at the first sip'
            : `after ${clock(lane.plan.milkTime!)}`;
    }

    const run = lane.run;
    lane.milkStat.textContent =
      run.milkIndex < 0
        ? 'none'
        : `${degrees(run.milkTempAtPour, 0)} into ${degrees(run.beforeMilk)} coffee`;
    const window = bandWindow(run, COMFORT.low, COMFORT.high);
    lane.comfortStat.textContent = !window
      ? `not in these ${minutes(horizon)}`
      : window.to >= horizon
        ? `from ${clock(window.from)} on`
        : `${clock(window.from)} to ${clock(window.to)}`;
    lane.canvas.setAttribute(
      'aria-label',
      `${CUPS[s.cup].name}: ${strategy.name.toLowerCase()}. ${degrees(run.liquid[s.drinkAt])} at the first sip.`,
    );
  });

  const sip = $('chart');
  sip.setAttribute('aria-valuenow', String(s.drinkAt / 60));
  sip.setAttribute('aria-valuetext', `${minutes(s.drinkAt)} after pouring`);
  paintModels();
  paintNotes();
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const cupName = (index: number) =>
  `cup ${index + 1} (${lower(STRATEGIES[state.lanes[index]].name)})`;

/** Index of a cup that does nothing but add its milk at the given share of the wait. */
function plainLane(share: number): number {
  return lanes.findIndex((_, index) => {
    const strategy = STRATEGIES[state.lanes[index]];
    return (
      strategy.milkAt !== null &&
      !strategy.lid &&
      !strategy.prewarmed &&
      !strategy.stirred &&
      state.milkAt[index] === share &&
      state.settings.milkVolume > 0
    );
  });
}

function paintModels(): void {
  const table = $<HTMLTableElement>('models');
  const active = state.settings.model;
  const mark = (model: ModelId) => (model === active ? ' data-active' : '');
  table.tHead!.innerHTML = `<tr><th></th>${MODELS.map(
    (model) => `<th scope="col"${mark(model)}>${MODEL_NAMES[model]}</th>`,
  ).join('')}</tr>`;

  const rows = lanes.map(
    (_, index) =>
      `<tr><th scope="row">${index + 1}. ${STRATEGIES[state.lanes[index]].name}</th>${MODELS.map(
        (model) => `<td${mark(model)}>${degrees(sips[model][index])}</td>`,
      ).join('')}</tr>`,
  );
  const first = plainLane(0);
  const last = plainLane(100);
  if (first >= 0 && last >= 0) {
    rows.push(
      `<tr class="gap"><th scope="row">Milk first ahead of milk last by</th>${MODELS.map(
        (model) => `<td${mark(model)}>${decimal(sips[model][first] - sips[model][last])} °C</td>`,
      ).join('')}</tr>`,
    );
  }
  table.tBodies[0].innerHTML = rows.join('');
}

/** The two sentences in "How it works" that quote the current settings. */
function paintNotes(): void {
  const s = state.settings;
  const skin = liquidSurface(s.coffeeTemp, s.roomTemp, s.diameter / 100, s.airSpeed, false);
  const total = skin.evaporation + skin.convection + skin.radiation;
  $('skin-note').textContent =
    `At the current settings a fresh, open cup at ${degrees(s.coffeeTemp, 0)} has a surface at ` +
    `${degrees(skin.temperature)} and loses ${Math.round(total / 100) / 10} kW per square metre ` +
    `through it, ${Math.round((100 * skin.evaporation) / total)}% of that by evaporation.`;

  const black = simulate(
    s,
    { milkTime: null, lid: s.lid, prewarmed: false, stirred: false },
    s.drinkAt,
  );
  const rate = fitRate(s.coffeeTemp, black.liquid[s.drinkAt], s.roomTemp, s.drinkAt);
  $('fit-note').textContent =
    `The single number k is fitted, not derived: the exponential is drawn through the pour and ` +
    `through where the full model puts the same cup, left black, at the first sip. Right now ` +
    `that makes k = ${decimal(rate * 60, 3)} per minute, a time constant of ${Math.round(1 / rate / 60)} min. ` +
    `Milk at the last moment therefore comes out the same in all three models, and they differ ` +
    `only in what they make of milk added earlier.`;
}

function buildCupTable(): void {
  const body = $<HTMLTableElement>('cup-table').tBodies[0];
  body.innerHTML = CUP_IDS.map((id) => {
    const cup = CUPS[id];
    const through =
      id === 'insulated'
        ? `${cup.outerConductance} W/(m² K) across the vacuum gap`
        : `${Math.round(1 / (1 / cup.innerConductance + 1 / cup.outerConductance))} W/(m² K)`;
    return `<tr><th scope="row">${cup.name}</th><td>${Math.round(cup.mass * 1000)} g</td><td>${Math.round(cup.mass * cup.heatCapacity)} J/K</td><td>${through}</td></tr>`;
  }).join('');
}

// ---------------------------------------------------------------------------------------
// Drawing

function paintLanes(now: number): void {
  const s = state.settings;
  const sipped = playhead >= s.drinkAt;
  const at = Math.min(Math.floor(playhead), s.drinkAt);
  const order = sips[s.model]
    .map((temp, index) => ({ temp, index }))
    .sort((a, b) => b.temp - a.temp);

  lanes.forEach((lane, index) => {
    const run = lane.run;
    lane.reading.textContent = degrees(run.liquid[at]);
    lane.now.textContent = sipped ? 'at the first sip' : 'now';
    const place = order.findIndex((entry) => entry.index === index);
    const tied = order.some(
      (entry) => entry.index !== index && Math.abs(entry.temp - run.liquid[s.drinkAt]) < 0.05,
    );
    lane.rank.textContent = !sipped || tied ? '' : ['hottest', '2nd', 'coldest'][place];
    lane.rank.dataset.rank = String(place);

    const ledger = ledgerAt(run, at);
    for (const [channel] of CHANNELS) {
      const value = positive(ledger[channel]);
      lane.segments[channel].style.width = `${(100 * value) / barScale}%`;
      const key = lane.keys[channel];
      // A channel a model does not have is left out of the key rather than shown as zero.
      key.item.hidden =
        channel === 'lumped'
          ? s.model === 'full'
          : channel === 'milk'
            ? lane.plan.milkTime === null
            : s.model !== 'full';
      key.value.textContent = decimal(ledger[channel] / 1000);
    }
    lane.total.textContent = kilojoules(ledgerTotal(ledger));
    lane.bar.setAttribute(
      'aria-label',
      CHANNELS.filter(([channel]) => ledger[channel] > 0)
        .map(([channel, label]) => `${label} ${kilojoules(ledger[channel])}`)
        .join(', '),
    );
    lane.vapourStat.textContent =
      s.model === 'full' ? `${decimal(run.vapour[at] * 1000)} g` : 'not modelled';

    const milkTime = lane.plan.milkTime;
    drawCup(
      lane.canvas,
      {
        run,
        settings: s,
        plan: lane.plan,
        time: playhead,
        pour:
          milkTime === null || reducedMotion.matches
            ? 2
            : (playhead - milkTime) / (POUR_SECONDS * state.speed),
        milkTemp: milkTempAt(s, Math.min(playhead, milkTime ?? 0)),
        wallClock: now / 1000,
        still: reducedMotion.matches || !playing,
      },
      palette,
    );
  });
}

function paintVerdict(): void {
  const s = state.settings;
  const line = $('verdict-line');
  const detail = $('verdict-detail');
  const models = $('models-wrap');

  if (playhead < s.drinkAt) {
    const at = Math.floor(playhead);
    let leader = 0;
    lanes.forEach((lane, index) => {
      if (lane.run.liquid[at] > lanes[leader].run.liquid[at]) leader = index;
    });
    line.dataset.pending = '';
    models.dataset.pending = '';
    line.textContent = `First sip in ${clock(s.drinkAt - playhead)}.`;
    detail.textContent =
      playhead === 0
        ? 'Three cups, poured this instant.'
        : `For now ${cupName(leader)} is the warmest, at ${degrees(lanes[leader].run.liquid[at])}.`;
    return;
  }
  delete line.dataset.pending;
  delete models.dataset.pending;

  const temps = sips[s.model];
  const order = temps.map((temp, index) => ({ temp, index })).sort((a, b) => b.temp - a.temp);
  const [top, second, third] = order;
  const spreadAll = top.temp - third.temp;
  const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

  if (spreadAll < 0.05) {
    line.textContent = `Nothing in it: all three cups are at ${degrees(top.temp)} at the first sip.`;
  } else if (top.temp - second.temp < 0.05) {
    line.textContent = `A tie at ${degrees(top.temp)} between ${cupName(top.index)} and ${cupName(second.index)}.`;
  } else {
    line.textContent = `${upper(cupName(top.index))} is the hottest at the first sip: ${degrees(top.temp)}, ${decimal(top.temp - second.temp)} °C ahead of the next.`;
  }

  const sentences: string[] = [];
  if (spreadAll >= 0.05) {
    sentences.push(
      `${upper(cupName(second.index))} is at ${degrees(second.temp)} and ${cupName(third.index)} at ${degrees(third.temp)}, ${minutes(s.drinkAt)} after pouring.`,
    );
  }
  const first = plainLane(0);
  const last = plainLane(100);
  if (first >= 0 && last >= 0) {
    const gap = (model: ModelId) => sips[model][first] - sips[model][last];
    const signed = (value: number) => `${value >= 0 ? '+' : ''}${decimal(value)} °C`;
    const others = MODELS.filter((model) => model !== s.model)
      .map((model) => `${signed(gap(model))} (${MODEL_WORDS[model]})`)
      .join(' and ');
    const here = gap(s.model);
    sentences.push(
      Math.abs(here) < 0.05
        ? `Milk first and milk last come out level here (${others}).`
        : `Milk first is ${decimal(Math.abs(here))} °C ${here > 0 ? 'warmer' : 'colder'} than milk last under ${MODEL_WORDS[s.model]}. The other two say ${others}.`,
    );
  }
  const inBand = temps.filter((temp) => temp >= COMFORT.low && temp <= COMFORT.high).length;
  const hot = temps.filter((temp) => temp > COMFORT.high).length;
  sentences.push(
    inBand === 3
      ? 'All three are comfortable to drink.'
      : inBand === 0
        ? hot === 3
          ? 'All three are still on the hot side of comfortable.'
          : hot === 0
            ? 'All three have dropped below the comfortable band.'
            : 'None of them is in the comfortable band.'
        : `${inBand === 1 ? 'One of the three is' : 'Two of the three are'} in the comfortable band.`,
  );
  detail.textContent = sentences.join(' ');
}

function draw(now: number): void {
  chart.draw(
    {
      runs: lanes.map((lane) => lane.run),
      settings: state.settings,
      horizon,
      playhead,
      hover,
      dragging,
    },
    palette,
  );
  paintLanes(now);
  paintVerdict();
  $('clock').textContent = clock(playhead);
  $('play').textContent = playing ? 'Pause' : playhead >= horizon ? 'Replay' : 'Play';
}

function frame(now: number): void {
  const elapsed = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (playing) {
    playhead += elapsed * state.speed;
    if (playhead >= horizon) {
      playhead = horizon;
      playing = false;
    }
    needsDraw = true;
  }
  if (needsDraw) {
    needsDraw = false;
    draw(now);
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------------------
// The map

const mapCanvas = $<HTMLCanvasElement>('map-canvas');
const heatMap = new HeatMap(mapCanvas);
let mapAxis: MapAxis = 'milkTemp';
let mapRows: Array<Float32Array | null> = [];
let mapHover: { wait: number; value: number } | null = null;
let mapStarted = false;
let mapRequest = 0;
let mapKey = '';
let mapTimer = 0;
let worker: Worker | null = null;

/** What the map depends on: everything except the two quantities on its axes. */
function mapSignature(): string {
  const rest: Partial<Settings> = { ...state.settings };
  delete rest.drinkAt;
  delete rest[mapAxis];
  return JSON.stringify([mapAxis, rest]);
}

function drawMap(): void {
  heatMap.draw(
    { axis: mapAxis, rows: mapRows, settings: state.settings, hover: mapHover },
    palette,
  );
  let largest = 1;
  for (const row of mapRows) if (row) for (const v of row) largest = Math.max(largest, Math.abs(v));
  drawScale($<HTMLCanvasElement>('map-scale'), largest, palette);
}

function describeValue(value: number): string {
  return mapAxis === 'milkTemp'
    ? `milk at ${degrees(value, 0)}`
    : `${Math.round(value)} ml of milk`;
}

function summariseMap(): void {
  const rows = MAP_AXES[mapAxis].rows;
  let wins = 0;
  let best = { gap: -Infinity, row: 0, column: 0 };
  let worst = { gap: Infinity, row: 0, column: 0 };
  for (let r = 0; r < rows; r++) {
    const row = mapRows[r]!;
    for (let c = 0; c < MAP_COLUMNS; c++) {
      if (row[c] > 0) wins++;
      if (row[c] > best.gap) best = { gap: row[c], row: r, column: c };
      if (row[c] < worst.gap) worst = { gap: row[c], row: r, column: c };
    }
  }
  const share = (100 * wins) / (rows * MAP_COLUMNS);
  const where = (cell: typeof best) =>
    `${describeValue(rowValue(mapAxis, cell.row))}, ${minutes(Math.round(((cell.column + 1) * MAP_WAIT.step) / 30) * 30)}`;
  const shareText =
    share > 99.5 ? 'everywhere on' : share < 0.5 ? 'nowhere on' : `on ${Math.round(share)}% of`;
  $('map-summary').textContent =
    `Milk first gives the hotter drink ${shareText} this map. Its biggest lead is ` +
    `${decimal(best.gap)} °C (${where(best)})` +
    (worst.gap < -0.05
      ? `; where it loses, it loses by up to ${decimal(-worst.gap)} °C (${where(worst)}).`
      : ', and it never falls behind by a noticeable amount.');
}

function startMap(): void {
  const key = mapSignature();
  if (key === mapKey) return;
  mapKey = key;
  const rows = MAP_AXES[mapAxis].rows;
  mapRows = new Array(rows).fill(null);
  delete mapCanvas.dataset.stale;
  $('map-summary').textContent = '';
  $('map-status').textContent = 'Working it out…';

  worker ??= new Worker(new URL('./worker/map.worker.ts', import.meta.url), { type: 'module' });
  const id = ++mapRequest;
  let received = 0;
  worker.onmessage = (event: MessageEvent<MapRow>) => {
    if (event.data.id !== id) return;
    mapRows[event.data.row] = event.data.values;
    received++;
    if (received === rows) {
      $('map-status').textContent = `${rows * MAP_COLUMNS} pairs of cups compared.`;
      summariseMap();
    }
    drawMap();
  };
  worker.postMessage({ id, settings: state.settings, axis: mapAxis } satisfies MapRequest);
  drawMap();
}

/** After a change the old map stays up, dimmed, until the sliders have come to rest. */
function refreshMap(): void {
  if (!mapStarted) return;
  if (mapSignature() !== mapKey) {
    mapCanvas.dataset.stale = '';
    window.clearTimeout(mapTimer);
    mapTimer = window.setTimeout(startMap, 250);
  }
  drawMap();
}

function paintMapText(): void {
  $('map-against').textContent =
    mapAxis === 'milkTemp'
      ? 'every milk temperature from 0 to 70 °C'
      : 'every amount of milk from 5 to 120 ml';
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-axis]')) {
    button.setAttribute('aria-pressed', String(button.dataset.axis === mapAxis));
  }
}

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-axis]')) {
  button.addEventListener('click', () => {
    mapAxis = button.dataset.axis as MapAxis;
    paintMapText();
    if (mapStarted) startMap();
  });
}

mapCanvas.addEventListener('pointermove', (event) => {
  const point = heatMap.pointAt(event.clientX, event.clientY);
  mapHover = point && { wait: point.wait, value: point.value };
  $('map-read').textContent =
    point && point.gap !== null
      ? `${describeValue(point.value)}, first sip after ${clock(point.wait)}: milk first is ` +
        `${decimal(Math.abs(point.gap))} °C ${point.gap >= 0 ? 'hotter' : 'colder'}. Click to try it above.`
      : '';
  drawMap();
});
mapCanvas.addEventListener('pointerleave', () => {
  mapHover = null;
  $('map-read').textContent = '';
  drawMap();
});
mapCanvas.addEventListener('click', (event) => {
  const point = heatMap.pointAt(event.clientX, event.clientY);
  if (!point) return;
  state.settings.drinkAt = Math.max(60, Math.round(point.wait / 30) * 30);
  if (mapAxis === 'milkTemp') {
    state.settings.milkTemp = Math.round(point.value);
    state.milkKind = 'custom';
  } else {
    state.settings.milkVolume = Math.round(point.value / 5) * 5;
  }
  state.lanes = ['first', 'last', 'mid'];
  state.milkAt = [0, 100, 50];
  playhead = horizonFor(state.settings.drinkAt);
  playing = false;
  changed();
});

new IntersectionObserver(
  (entries, observer) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    mapStarted = true;
    startMap();
  },
  { rootMargin: '0px 0px -15% 0px' },
).observe($('map'));

// ---------------------------------------------------------------------------------------
// Controls

const panel = buildSettings($('settings'), () => state, changed);
let urlTimer = 0;

/** Everything that follows from a change of settings. The cups keep the time they have. */
function changed(): void {
  compute();
  panel.sync(state);
  paintStatics();
  refreshMap();
  needsDraw = true;
  $('speed').textContent = `${state.speed}×`;
  window.clearTimeout(urlTimer);
  urlTimer = window.setTimeout(() => {
    const query = encodeState(state);
    const fresh = query === encodeState(DEFAULT_STATE);
    history.replaceState(null, '', fresh ? window.location.pathname : `?${query}`);
  }, 200);
}

function restart(): void {
  playhead = 0;
  playing = true;
  needsDraw = true;
}

function togglePlay(): void {
  if (playhead >= horizon) restart();
  else playing = !playing;
  needsDraw = true;
}

function skip(): void {
  playhead = horizon;
  playing = false;
  needsDraw = true;
}

function changeSpeed(direction: number): void {
  const index = SPEEDS.indexOf(state.speed as (typeof SPEEDS)[number]);
  state.speed = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, index + direction))];
  changed();
}

function moveSip(seconds: number): void {
  const [min, max] = LIMITS.drinkAt;
  state.settings.drinkAt = Math.min(max, Math.max(min, state.settings.drinkAt + seconds));
  changed();
}

function nextModel(): void {
  state.settings.model = MODELS[(MODELS.indexOf(state.settings.model) + 1) % MODELS.length];
  changed();
}

$('play').addEventListener('click', togglePlay);
$('restart').addEventListener('click', restart);
$('skip').addEventListener('click', skip);
$('slower').addEventListener('click', () => changeSpeed(-1));
$('faster').addEventListener('click', () => changeSpeed(1));

const PRESETS: Record<string, (state: AppState) => void> = {
  default: () => {},
  steamed: (s) => {
    s.milkKind = 'steamed';
  },
  takeaway: (s) => {
    s.settings.cup = 'paper';
    s.settings.lid = true;
  },
  hurry: (s) => {
    s.settings.drinkAt = 120;
  },
  forgotten: (s) => {
    s.settings.drinkAt = 1500;
  },
  tricks: (s) => {
    s.lanes = ['first', 'lid', 'warm'];
    s.milkAt = [0, 100, 100];
  },
  jug: (s) => {
    s.settings.cup = 'insulated';
    s.settings.lid = true;
    s.settings.milkWaits = 'jug';
  },
  textbook: (s) => {
    s.settings.model = 'newtonK';
    s.milkKind = 'room';
  },
};

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
  button.addEventListener('click', () => {
    const speed = state.speed;
    state = cloneState(DEFAULT_STATE);
    state.speed = speed;
    PRESETS[button.dataset.preset!](state);
    changed();
    restart();
  });
}

$('reset').addEventListener('click', () => {
  state = cloneState(DEFAULT_STATE);
  changed();
  restart();
});

$('copy-link').addEventListener('click', async () => {
  const button = $('copy-link');
  const url = `${window.location.origin}${window.location.pathname}?${encodeState(state)}`;
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = 'Link copied';
  } catch {
    // Without clipboard access the address bar still holds the link.
    history.replaceState(null, '', url);
    button.textContent = 'Link is in the address bar';
  }
  window.setTimeout(() => (button.textContent = 'Copy link to this setup'), 1800);
});

// The sip marker: drag it on the chart, or use the arrow keys when the chart has focus.
const chartCanvas = chart.canvas;
chartCanvas.addEventListener('pointerdown', (event) => {
  if (!chart.nearMarker(event.clientX)) return;
  dragging = true;
  chartCanvas.setPointerCapture(event.pointerId);
  needsDraw = true;
  event.preventDefault();
});
chartCanvas.addEventListener('pointermove', (event) => {
  const seconds = chart.timeAt(event.clientX);
  if (dragging) {
    if (seconds === null) return;
    const [min, max] = LIMITS.drinkAt;
    const snapped = Math.round(seconds / 30) * 30;
    const next = Math.min(max, Math.floor(horizon / 30) * 30, Math.max(min, snapped));
    if (next !== state.settings.drinkAt) {
      state.settings.drinkAt = next;
      changed();
    }
    return;
  }
  hover = seconds;
  chartCanvas.toggleAttribute('data-grab', chart.nearMarker(event.clientX));
  needsDraw = true;
});
const endDrag = () => {
  if (!dragging) return;
  dragging = false;
  // Only now is the time axis allowed to follow the new wait.
  changed();
};
chartCanvas.addEventListener('pointerup', endDrag);
chartCanvas.addEventListener('pointercancel', endDrag);
chartCanvas.addEventListener('pointerleave', () => {
  hover = null;
  needsDraw = true;
});
chartCanvas.addEventListener('keydown', (event) => {
  const step = { ArrowLeft: -30, ArrowDown: -30, ArrowRight: 30, ArrowUp: 30 }[event.key];
  if (!step) return;
  moveSip(step);
  event.preventDefault();
  event.stopPropagation();
});

const shortcuts = $<HTMLDialogElement>('shortcuts');
$('shortcuts-open').addEventListener('click', () => shortcuts.showModal());

const toggleTheme = initTheme(() => {
  palette = readPalette();
  $('theme-label').textContent =
    document.documentElement.dataset.theme === 'dark' ? 'Light' : 'Dark';
  needsDraw = true;
  if (mapStarted) drawMap();
});
$('theme-toggle').addEventListener('click', toggleTheme);

document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || shortcuts.open) return;
  const target = event.target as HTMLElement;
  const typing = target instanceof HTMLSelectElement || target instanceof HTMLInputElement;
  const key = event.key.toLowerCase();
  if (key === ' ') {
    if (target instanceof HTMLButtonElement || target instanceof HTMLSelectElement) return;
    if (target.tagName === 'SUMMARY') return;
    togglePlay();
    event.preventDefault();
    return;
  }
  if (typing) return;
  if (key === 'r') restart();
  else if (key === 's') skip();
  else if (key === '[') changeSpeed(-1);
  else if (key === ']') changeSpeed(1);
  else if (key === 'arrowleft') moveSip(-30);
  else if (key === 'arrowright') moveSip(30);
  else if (key === 'm') nextModel();
  else if (key === 't') toggleTheme();
  else if (key === '?') shortcuts.showModal();
  else return;
  event.preventDefault();
});

// On a phone the settings start folded away; on a wide screen the rail is always open.
const wide = window.matchMedia('(min-width: 62rem)');
const details = $<HTMLDetailsElement>('settings-details');
const syncDetails = () => (details.open = wide.matches);
wide.addEventListener('change', syncDetails);
syncDetails();

new ResizeObserver(() => {
  needsDraw = true;
  if (mapStarted) drawMap();
}).observe(document.body);

buildCupTable();
paintMapText();
changed();
// Fonts arrive after the first frame; canvas text has to be drawn again once they are in.
void document.fonts.ready.then(() => {
  palette = readPalette();
  needsDraw = true;
  if (mapStarted) drawMap();
});
requestAnimationFrame((now) => {
  lastFrame = now;
  frame(now);
});
