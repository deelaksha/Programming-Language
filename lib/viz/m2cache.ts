// Module 2 cache lab: a small set-associative cache with LRU replacement and 16-bit addresses.
// A teaching model: real L1 caches are larger (this machine's L1d: 32 KiB, 8 ways, 64-byte lines)
// and use approximations of LRU, but the tag / index / offset split works exactly like this.

export interface CacheCfg { lineSize: number; sets: number; ways: number }
export const ADDR_BITS = 16;

export interface Way { valid: boolean; tag: number; lastUse: number }
export type MissKind = 'compulsory' | 'conflict';
export interface Access {
  n: number; addr: number; tag: number; index: number; offset: number;
  hit: boolean; way: number; kind?: MissKind;
  evicted?: number;                  // tag that was thrown out, if a valid line was replaced
  state: Way[][];                    // the whole cache after this access
}

export const log2 = (x: number) => Math.round(Math.log2(x));
export function split(cfg: CacheCfg) {
  const offsetBits = log2(cfg.lineSize), indexBits = log2(cfg.sets);
  return { offsetBits, indexBits, tagBits: ADDR_BITS - offsetBits - indexBits };
}

export function fields(cfg: CacheCfg, addr: number) {
  const { offsetBits, indexBits } = split(cfg);
  return {
    offset: addr & (cfg.lineSize - 1),
    index: (addr >> offsetBits) & (cfg.sets - 1),
    tag: addr >> (offsetBits + indexBits),
  };
}

export function simulate(cfg: CacheCfg, addrs: number[]): Access[] {
  const state: Way[][] = Array.from({ length: cfg.sets }, () =>
    Array.from({ length: cfg.ways }, () => ({ valid: false, tag: 0, lastUse: -1 })));
  const seen = new Set<number>();
  return addrs.map((addr, n) => {
    const { tag, index, offset } = fields(cfg, addr);
    const set = state[index];
    const line = addr >> log2(cfg.lineSize);
    let way = set.findIndex(w => w.valid && w.tag === tag);
    const hit = way >= 0;
    let kind: MissKind | undefined, evicted: number | undefined;
    if (!hit) {
      kind = seen.has(line) ? 'conflict' : 'compulsory';
      way = set.findIndex(w => !w.valid);
      if (way < 0) {                                  // set full: replace the least recently used way
        way = 0;
        for (let k = 1; k < set.length; k++) if (set[k].lastUse < set[way].lastUse) way = k;
        evicted = set[way].tag;
      }
      set[way] = { valid: true, tag, lastUse: n };
    } else set[way] = { ...set[way], lastUse: n };
    seen.add(line);
    return { n, addr, tag, index, offset, hit, way, kind, evicted, state: state.map(s => s.map(w => ({ ...w }))) };
  });
}

export function stats(a: Access[]) {
  const hits = a.filter(x => x.hit).length;
  return { hits, misses: a.length - hits, rate: a.length ? Math.round((hits / a.length) * 100) : 0 };
}

export const PRESETS = ['sequential', 'conflict', 'column', 'custom'] as const;
export type Preset = typeof PRESETS[number];

/** Example access patterns (addresses are example values, 4-byte ints). */
export function presetAddrs(p: Preset, cfg: CacheCfg, custom = ''): number[] {
  const base = 0x1000;
  if (p === 'sequential') return Array.from({ length: 16 }, (_, i) => base + 4 * i);
  if (p === 'conflict') {
    // a[i] and b[i] where b starts exactly one "way size" (sets x line size) after a
    const b = base + cfg.sets * cfg.lineSize;
    return Array.from({ length: 8 }, (_, i) => [base + 4 * i, b + 4 * i]).flat();
  }
  if (p === 'column') {
    // int m[4][16]: walk one column top to bottom, twice (rows are 64 bytes apart)
    const col = Array.from({ length: 4 }, (_, r) => base + 64 * r);
    return [...col, ...col.map(x => x + 4)];
  }
  return parseAddrs(custom);
}

export function parseAddrs(text: string): number[] {
  return text.split(/[\s,]+/).filter(Boolean).map(t => parseInt(t.replace(/^0x/i, ''), 16))
    .filter(n => Number.isInteger(n) && n >= 0 && n < 1 << ADDR_BITS).slice(0, 40);
}

export const hex = (n: number, w = 4) => '0x' + n.toString(16).toUpperCase().padStart(w, '0');
export const bin = (n: number, w: number) => w <= 0 ? '' : n.toString(2).padStart(w, '0');

export function accessNote(cfg: CacheCfg, a: Access): string {
  const { offsetBits, indexBits, tagBits } = split(cfg);
  const head = `Access ${a.n + 1}: address ${hex(a.addr)} = tag ${bin(a.tag, tagBits)} | index ${bin(a.index, indexBits) || '(none)'} | offset ${bin(a.offset, offsetBits)}. Look in set ${a.index} for tag ${hex(a.tag, 1)}.`;
  if (a.hit) return `${head} HIT in way ${a.way}: the line is already cached, so the byte at offset ${a.offset} is read from the cache.`;
  const why = a.kind === 'compulsory'
    ? 'This line was never loaded before (compulsory miss).'
    : 'This line was cached earlier but has been thrown out since (conflict or capacity miss).';
  const ev = a.evicted !== undefined ? ` The set was full, so the least recently used line (tag ${hex(a.evicted, 1)}) is evicted.` : '';
  return `${head} MISS. ${why} The whole ${cfg.lineSize}-byte line ${hex(a.addr - a.offset)}–${hex(a.addr - a.offset + cfg.lineSize - 1)} is fetched from memory into way ${a.way}.${ev}`;
}
