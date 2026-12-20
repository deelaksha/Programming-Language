// Module 10 cache lab: a teaching model of a small, fully associative cache with LRU replacement,
// fed by the addresses of a 2-D int array walked row by row or column by column.
// Real CPUs differ (this machine's L1d: 32 KiB, 8-way, 64-byte lines; several cache levels; hardware prefetchers),
// but the effect shown here, how many distinct lines a traversal touches before it reuses them, is the real one.

export interface CacheCfg { rows: number; cols: number; elem: number; lineBytes: number; lines: number; order: 'row' | 'col' }
export interface Access { k: number; r: number; c: number; addr: number; line: number; hit: boolean; evicted?: number; cache: number[] }
export interface Result { accesses: Access[]; hits: number; misses: number; linesTouched: number }

/** Byte offset of grid[r][c] in a C array int grid[rows][cols]: rows are stored one after another (row-major). */
export const offsetOf = (cfg: Pick<CacheCfg, 'cols' | 'elem'>, r: number, c: number) => (r * cfg.cols + c) * cfg.elem;

export function traversal(cfg: Pick<CacheCfg, 'rows' | 'cols' | 'order'>): [number, number][] {
  const out: [number, number][] = [];
  if (cfg.order === 'row') { for (let r = 0; r < cfg.rows; r++) for (let c = 0; c < cfg.cols; c++) out.push([r, c]); }
  else { for (let c = 0; c < cfg.cols; c++) for (let r = 0; r < cfg.rows; r++) out.push([r, c]); }
  return out;
}

/** Run the traversal through the cache. `cache` lists the cached line numbers, most recently used last. */
export function simulate(cfg: CacheCfg): Result {
  let cache: number[] = [];
  const accesses: Access[] = [];
  let hits = 0;
  const touched = new Set<number>();
  traversal(cfg).forEach(([r, c], k) => {
    const addr = offsetOf(cfg, r, c);
    const line = Math.floor(addr / cfg.lineBytes);
    touched.add(line);
    const hit = cache.includes(line);
    let evicted: number | undefined;
    if (hit) { cache = [...cache.filter(x => x !== line), line]; hits++; }
    else {
      cache = [...cache, line];
      if (cache.length > cfg.lines) { evicted = cache[0]; cache = cache.slice(1); }
    }
    accesses.push({ k, r, c, addr, line, hit, evicted, cache });
  });
  return { accesses, hits, misses: accesses.length - hits, linesTouched: touched.size };
}

/** Explanation for one access. */
export function describe(cfg: CacheCfg, a: Access): string {
  const per = cfg.lineBytes / cfg.elem;
  const where = `grid[${a.r}][${a.c}] is at byte offset ${a.addr} = line ${a.line} (offset ${a.addr} / ${cfg.lineBytes} bytes per line).`;
  if (a.hit) return `${where} HIT: that line is already in the cache, because an earlier access to one of its ${per} ints brought it in. No trip to memory.`;
  return `${where} MISS: the line is not in the cache, so all ${cfg.lineBytes} bytes (${per} ints) are fetched from memory.` +
    (a.evicted !== undefined ? ` The cache is full, so the least recently used line (${a.evicted}) is evicted.` : '') +
    (cfg.order === 'col' ? ` Moving one row down jumps ${cfg.cols * cfg.elem} bytes, ${cfg.cols * cfg.elem >= cfg.lineBytes ? 'always into a different line' : 'sometimes into the same line'}.` : ` The next ${per - 1 - (a.addr % cfg.lineBytes) / cfg.elem} accesses fall in this same line.`);
}
