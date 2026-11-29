import { MAP_AXES, advantageRow, blackRun, rowValue, type MapAxis, type Settings } from '../sim';

export interface MapRequest {
  id: number;
  settings: Settings;
  axis: MapAxis;
}

export interface MapRow {
  id: number;
  row: number;
  values: Float32Array;
}

let current = 0;

self.onmessage = (event: MessageEvent<MapRequest>) => {
  const { id, settings, axis } = event.data;
  current = id;
  const black = blackRun(settings);
  let row = 0;
  // A few rows per turn of the event loop, so a newer request can cut an older one short.
  const work = () => {
    if (id !== current) return;
    for (let n = 0; n < 2 && row < MAP_AXES[axis].rows; n++, row++) {
      const values = advantageRow(settings, axis, rowValue(axis, row), black);
      self.postMessage({ id, row, values } satisfies MapRow, { transfer: [values.buffer] });
    }
    if (row < MAP_AXES[axis].rows) setTimeout(work, 0);
  };
  work();
};
