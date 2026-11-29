/**
 * A lazily filled table of a function of temperature with several outputs, read with linear
 * interpolation. The surface balances behind it need an iterative solve each, and a run asks
 * for them thousands of times at temperatures a fraction of a degree apart.
 */
export class Lookup {
  private readonly values: Float64Array;
  private readonly filled: Uint8Array;
  private readonly size: number;

  constructor(
    private readonly fn: (temperature: number, out: Float64Array, offset: number) => void,
    private readonly width: number,
    private readonly low: number,
    high: number,
    private readonly step = 0.5,
  ) {
    this.size = Math.ceil((high - low) / step) + 1;
    this.values = new Float64Array(this.size * width);
    this.filled = new Uint8Array(this.size);
  }

  private row(index: number): number {
    const offset = index * this.width;
    if (!this.filled[index]) {
      this.fn(this.low + index * this.step, this.values, offset);
      this.filled[index] = 1;
    }
    return offset;
  }

  read(temperature: number, out: Float64Array): void {
    const position = (temperature - this.low) / this.step;
    const index = Math.floor(position);
    if (index < 0 || index >= this.size - 1 || Number.isNaN(position)) {
      this.fn(temperature, out, 0);
      return;
    }
    const a = this.row(index);
    const b = this.row(index + 1);
    const share = position - index;
    for (let i = 0; i < this.width; i++) {
      out[i] = this.values[a + i] + share * (this.values[b + i] - this.values[a + i]);
    }
  }
}
