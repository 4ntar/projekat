// Deterministic pseudo-random numbers for the demo seed (docs/DATABASE_DESIGN.md §13).
// mulberry32 is tiny and fast and good enough for demo data. It is NOT cryptographically secure,
// so it must never be used for tokens, passwords or anything security-related.

/** 32-bit FNV-1a hash, used to derive independent sub-streams from labels. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  private readonly next01: () => number;

  constructor(readonly seed: number) {
    this.next01 = mulberry32(seed);
  }

  /** An independent stream. The same label always yields the same stream, whatever was drawn before. */
  fork(label: string): Rng {
    return new Rng(hash32(`${this.seed}:${label}`));
  }

  /** Uniform in [0, 1). */
  next(): number {
    return this.next01();
  }

  float(min: number, max: number): number {
    return min + (max - min) * this.next01();
  }

  /** Uniform integer in [min, max] (both inclusive). */
  int(min: number, max: number): number {
    return min + Math.floor(this.next01() * (max - min + 1));
  }

  chance(probability: number): boolean {
    return this.next01() < probability;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error("Rng.pick: empty list");
    return items[Math.floor(this.next01() * items.length)]!;
  }

  weighted<T>(items: readonly T[], weightOf: (item: T, index: number) => number): T {
    let total = 0;
    const weights = items.map((item, i) => {
      const w = Math.max(0, weightOf(item, i));
      total += w;
      return w;
    });
    if (total <= 0) throw new Error("Rng.weighted: no positive weight");
    let r = this.next01() * total;
    for (const [i, w] of weights.entries()) {
      r -= w;
      if (r < 0) return items[i]!;
    }
    return items[items.length - 1]!;
  }

  /** A shuffled copy (Fisher–Yates). */
  shuffle<T>(items: readonly T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next01() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  }

  /** Up to `count` distinct items in random order. */
  sample<T>(items: readonly T[], count: number): T[] {
    return this.shuffle(items).slice(0, Math.max(0, count));
  }

  /** Standard normal (Box–Muller). */
  normal(): number {
    const u = 1 - this.next01();
    const v = this.next01();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  logNormal(median: number, sigma: number): number {
    return median * Math.exp(sigma * this.normal());
  }

  /** Exponential with the given mean. */
  exponential(mean: number): number {
    return -Math.log(1 - this.next01()) * mean;
  }

  /** Poisson-distributed count (Knuth; fine for the small means used here). */
  poisson(mean: number): number {
    const limit = Math.exp(-mean);
    let k = 0;
    let p = this.next01();
    while (p > limit) {
      k++;
      p *= this.next01();
    }
    return k;
  }

  /** RFC 9562 UUIDv7 with the given timestamp, so ids sort like the rows they identify. */
  uuidv7(ms: number): string {
    const ts = Math.max(0, Math.floor(ms)).toString(16).padStart(12, "0").slice(-12);
    const variant = (8 + Math.floor(this.next01() * 4)).toString(16);
    return `${ts.slice(0, 8)}-${ts.slice(8)}-7${this.hex(3)}-${variant}${this.hex(3)}-${this.hex(6)}${this.hex(6)}`;
  }

  /** RFC 9562 UUIDv4 layout from this stream (deterministic, therefore not secret). */
  uuidv4(): string {
    const variant = (8 + Math.floor(this.next01() * 4)).toString(16);
    return `${this.hex(4)}${this.hex(4)}-${this.hex(4)}-4${this.hex(3)}-${variant}${this.hex(3)}-${this.hex(6)}${this.hex(6)}`;
  }

  private hex(digits: number): string {
    return Math.floor(this.next01() * 16 ** digits)
      .toString(16)
      .padStart(digits, "0");
  }
}
