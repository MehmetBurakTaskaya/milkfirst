import { CUPS, CUP_IDS, type CupId, type MilkWaits, type ModelId } from '../sim';
import { decimal, minutes } from './format';
import { LIMITS, type AppState, type MilkKind } from './state';

type Hint = string | ((state: AppState) => string);

interface Base {
  id: string;
  label: string;
  hint?: Hint;
}

interface SliderSpec extends Base {
  kind: 'slider';
  min: number;
  max: number;
  step: number;
  read: (state: AppState) => number;
  write: (state: AppState, value: number) => void;
  format: (value: number, state: AppState) => string;
}

interface SelectSpec extends Base {
  kind: 'select';
  options: Array<[value: string, label: string]>;
  read: (state: AppState) => string;
  write: (state: AppState, value: string) => void;
}

interface ToggleSpec extends Base {
  kind: 'toggle';
  read: (state: AppState) => boolean;
  write: (state: AppState, value: boolean) => void;
}

type Spec = SliderSpec | SelectSpec | ToggleSpec;

interface Group {
  title: string;
  fields: Spec[];
}

const celsius = (value: number) => `${decimal(value, 0)} °C`;
const millilitres = (value: number) => `${value} ml`;

function airWords(speed: number): string {
  if (speed === 0) return 'still air';
  if (speed <= 0.5) return 'a light draught';
  if (speed <= 1.5) return 'a fan, or a window open';
  return 'a breeze outdoors';
}

const GROUPS: Group[] = [
  {
    title: 'The wait',
    fields: [
      {
        kind: 'slider',
        id: 'sip',
        label: 'First sip after',
        min: LIMITS.drinkAt[0] / 60,
        max: LIMITS.drinkAt[1] / 60,
        step: 0.5,
        read: (s) => s.settings.drinkAt / 60,
        write: (s, v) => (s.settings.drinkAt = v * 60),
        format: (v) => minutes(v * 60),
        hint: 'The marker on the chart is the same setting. Drag either.',
      },
    ],
  },
  {
    title: 'The coffee',
    fields: [
      {
        kind: 'slider',
        id: 'coffee',
        label: 'Poured at',
        min: LIMITS.coffeeTemp[0],
        max: LIMITS.coffeeTemp[1],
        step: 1,
        read: (s) => s.settings.coffeeTemp,
        write: (s, v) => (s.settings.coffeeTemp = v),
        format: celsius,
      },
      {
        kind: 'slider',
        id: 'pour',
        label: 'How much',
        min: LIMITS.coffeeVolume[0],
        max: LIMITS.coffeeVolume[1],
        step: 10,
        read: (s) => s.settings.coffeeVolume,
        write: (s, v) => (s.settings.coffeeVolume = v),
        format: millilitres,
      },
    ],
  },
  {
    title: 'The milk',
    fields: [
      {
        kind: 'select',
        id: 'milk',
        label: 'Comes from',
        options: [
          ['fridge', 'the fridge (5 °C)'],
          ['room', 'the counter (room temperature)'],
          ['steamed', 'the steam wand (60 °C)'],
          ['custom', 'somewhere else'],
        ],
        read: (s) => s.milkKind,
        write: (s, v) => (s.milkKind = v as MilkKind),
      },
      {
        kind: 'slider',
        id: 'mt',
        label: 'Milk temperature',
        min: LIMITS.milkTemp[0],
        max: LIMITS.milkTemp[1],
        step: 1,
        read: (s) => s.settings.milkTemp,
        write: (s, v) => {
          s.settings.milkTemp = v;
          s.milkKind = 'custom';
        },
        format: celsius,
      },
      {
        kind: 'slider',
        id: 'ml',
        label: 'How much',
        min: LIMITS.milkVolume[0],
        max: LIMITS.milkVolume[1],
        step: 5,
        read: (s) => s.settings.milkVolume,
        write: (s, v) => (s.settings.milkVolume = v),
        format: (v) => (v === 0 ? 'none' : millilitres(v)),
        hint: (s) =>
          s.settings.milkVolume === 0
            ? 'With no milk the three cups can only differ by lid, pre-warming or stirring.'
            : `${Math.round((100 * s.settings.milkVolume) / (s.settings.milkVolume + s.settings.coffeeVolume))}% of the finished drink.`,
      },
      {
        kind: 'select',
        id: 'waits',
        label: 'While it waits, the milk is',
        options: [
          ['fridge', 'kept at that temperature'],
          ['carton', 'out on the counter, in its carton'],
          ['jug', 'out on the counter, in a small jug'],
        ],
        read: (s) => s.settings.milkWaits,
        write: (s, v) => (s.settings.milkWaits = v as MilkWaits),
        hint: (s) =>
          s.settings.milkWaits === 'fridge'
            ? ''
            : 'Left out, the milk drifts towards room temperature, and that heat comes from the room, not from the coffee.',
      },
    ],
  },
  {
    title: 'The cup',
    fields: [
      {
        kind: 'select',
        id: 'cup',
        label: 'Made of',
        options: CUP_IDS.map((id) => [id, CUPS[id].name]),
        read: (s) => s.settings.cup,
        write: (s, v) => (s.settings.cup = v as CupId),
        hint: (s) => {
          const cup = CUPS[s.settings.cup];
          return `Its wall holds ${Math.round(cup.mass * cup.heatCapacity)} J per degree; the coffee holds ${Math.round(s.settings.coffeeVolume * 4.18)}.`;
        },
      },
      {
        kind: 'slider',
        id: 'd',
        label: 'Width of the opening',
        min: LIMITS.diameter[0],
        max: LIMITS.diameter[1],
        step: 0.5,
        read: (s) => s.settings.diameter,
        write: (s, v) => (s.settings.diameter = v),
        format: (v) => `${decimal(v)} cm`,
        hint: (s) => `${Math.round((Math.PI * s.settings.diameter ** 2) / 4)} cm² of open surface.`,
      },
      {
        kind: 'toggle',
        id: 'lid',
        label: 'A lid on all three',
        read: (s) => s.settings.lid,
        write: (s, v) => (s.settings.lid = v),
      },
    ],
  },
  {
    title: 'The room',
    fields: [
      {
        kind: 'slider',
        id: 'room',
        label: 'Room temperature',
        min: LIMITS.roomTemp[0],
        max: LIMITS.roomTemp[1],
        step: 1,
        read: (s) => s.settings.roomTemp,
        write: (s, v) => (s.settings.roomTemp = v),
        format: celsius,
      },
      {
        kind: 'slider',
        id: 'air',
        label: 'Air moving past',
        min: LIMITS.airSpeed[0],
        max: LIMITS.airSpeed[1],
        step: 0.1,
        read: (s) => s.settings.airSpeed,
        write: (s, v) => (s.settings.airSpeed = v),
        format: (v) => (v === 0 ? 'none' : `${decimal(v)} m/s`),
        hint: (s) => airWords(s.settings.airSpeed),
      },
    ],
  },
  {
    title: 'The physics',
    fields: [
      {
        kind: 'select',
        id: 'model',
        label: 'Cooling follows',
        options: [
          ['full', 'the full model'],
          ['newtonG', 'Newton, same loss per degree'],
          ['newtonK', 'Newton, same rate constant'],
        ],
        read: (s) => s.settings.model,
        write: (s, v) => (s.settings.model = v as ModelId),
        hint: (s) =>
          s.settings.model === 'full'
            ? 'Evaporation, convection, radiation and the cup wall, each on its own.'
            : s.settings.model === 'newtonG'
              ? 'One exponential, fitted to the black cup. Adding milk makes the drink bigger, so it cools more slowly.'
              : 'One exponential, fitted to the black cup, with the same rate before and after the milk. The textbook exercise.',
      },
    ],
  },
];

export interface SettingsPanel {
  /** Pushes a state into the inputs, for restores from the URL, presets and resets. */
  sync(state: AppState): void;
}

export function buildSettings(
  root: HTMLElement,
  state: () => AppState,
  onChange: () => void,
): SettingsPanel {
  const syncers: Array<(state: AppState) => void> = [];
  const hintText = (hint: Hint | undefined, current: AppState) =>
    typeof hint === 'function' ? hint(current) : (hint ?? '');

  for (const group of GROUPS) {
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = group.title;
    fieldset.append(legend);

    for (const spec of group.fields) {
      const id = `setting-${spec.id}`;
      const field = document.createElement('div');
      field.className = `field field-${spec.kind}`;

      const label = document.createElement('label');
      label.className = 'field-label';
      label.htmlFor = id;
      label.textContent = spec.label;

      const hint = document.createElement('p');
      hint.className = 'field-hint';
      const paintHint = (current: AppState) => {
        hint.textContent = hintText(spec.hint, current);
        hint.hidden = hint.textContent === '';
      };

      if (spec.kind === 'slider') {
        const output = document.createElement('output');
        output.htmlFor = id;
        const input = document.createElement('input');
        input.type = 'range';
        input.id = id;
        input.min = String(spec.min);
        input.max = String(spec.max);
        input.step = String(spec.step);
        input.addEventListener('input', () => {
          spec.write(state(), Number(input.value));
          onChange();
        });
        field.append(label, output, input);
        syncers.push((current) => {
          const value = spec.read(current);
          input.value = String(value);
          output.textContent = spec.format(value, current);
          input.style.setProperty(
            '--fill',
            `${((value - spec.min) / (spec.max - spec.min)) * 100}%`,
          );
          paintHint(current);
        });
      } else if (spec.kind === 'select') {
        const select = document.createElement('select');
        select.id = id;
        for (const [value, text] of spec.options) select.add(new Option(text, value));
        select.addEventListener('change', () => {
          spec.write(state(), select.value);
          onChange();
        });
        field.append(label, select);
        syncers.push((current) => {
          select.value = spec.read(current);
          paintHint(current);
        });
      } else {
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = id;
        input.addEventListener('change', () => {
          spec.write(state(), input.checked);
          onChange();
        });
        field.append(input, label);
        syncers.push((current) => {
          input.checked = spec.read(current);
          paintHint(current);
        });
      }

      field.append(hint);
      fieldset.append(field);
    }
    root.append(fieldset);
  }

  const panel: SettingsPanel = {
    sync(current) {
      for (const sync of syncers) sync(current);
    },
  };
  panel.sync(state());
  return panel;
}
