// Slab allocator model (SLUB-like, simplified): size classes, slabs of objects, per-slab freelists.
// The kmalloc size classes are the generic caches listed in /sys/kernel/slab on Linux 7.0.0-43-generic (x86-64).
// Objects per slab and slab sizes in the lab are model values: real SLUB picks the slab order per cache.

export const KMALLOC_CLASSES = [8, 16, 32, 64, 96, 128, 192, 256, 512, 1024, 2048, 4096, 8192];
/** Largest request served from a kmalloc cache with SLUB and 4 KiB pages: 2 × PAGE_SIZE. */
export const KMALLOC_MAX_CACHE = 8192;

/** Which kmalloc cache serves a request of `size` bytes, or null for a large allocation (pages straight from the page allocator). */
export function kmallocClass(size: number): number | null {
  if (size <= 0) return null;
  for (const c of KMALLOC_CLASSES) if (size <= c) return c;
  return null;
}

/** For large kmalloc: the page-allocator order (2^order pages) needed for `size` bytes with 4 KiB pages. */
export function pageOrder(size: number, page = 4096): number {
  let o = 0;
  while ((page << o) < size) o++;
  return o;
}

export interface Slab { id: number; objs: (number | null)[]; free: number[] }  // objs[i] = handle using slot i, free = freelist (top first)
export interface SlabState { objSize: number; perSlab: number; slabs: Slab[]; nextHandle: number; handles: Record<number, [number, number]> }
export type Op = { k: 'alloc' } | { k: 'free'; h: number };
export interface SlabEvent { op: string; note: string; tone?: 'ok' | 'warn' | 'err'; slab?: number; slot?: number; state: SlabState }

const clone = (s: SlabState): SlabState => ({
  ...s, slabs: s.slabs.map(x => ({ id: x.id, objs: [...x.objs], free: [...x.free] })), handles: { ...s.handles },
});

export function newCache(objSize: number, slabBytes = 4096): SlabState {
  return { objSize, perSlab: Math.max(1, Math.floor(slabBytes / objSize)), slabs: [], nextHandle: 1, handles: {} };
}

export const slabKind = (s: Slab): 'empty' | 'partial' | 'full' =>
  s.free.length === s.objs.length ? 'empty' : s.free.length === 0 ? 'full' : 'partial';

/** Parses "a a a f1 a f2" → ops. Returns null on a bad token. */
export function parseOps(text: string): Op[] | null {
  const ops: Op[] = [];
  for (const t of text.trim().split(/[\s,]+/).filter(Boolean)) {
    if (t === 'a' || t === 'alloc') ops.push({ k: 'alloc' });
    else if (/^f\d+$/.test(t)) ops.push({ k: 'free', h: Number(t.slice(1)) });
    else return null;
  }
  return ops;
}

/** Applies the operations one by one. The most recently used partial slab is tried first, as SLUB does with its per-CPU slab. */
export function runOps(objSize: number, ops: Op[], slabBytes = 4096): SlabEvent[] {
  let st = newCache(objSize, slabBytes);
  const ev: SlabEvent[] = [];
  let current = -1;          // index of the "CPU slab" we allocate from
  for (const op of ops) {
    st = clone(st);
    if (op.k === 'alloc') {
      let si = current >= 0 && st.slabs[current]?.free.length ? current : st.slabs.findIndex(s => s.free.length > 0);
      let note: string;
      if (si < 0) {
        st.slabs.push({ id: st.slabs.length, objs: Array(st.perSlab).fill(null), free: Array.from({ length: st.perSlab }, (_, i) => i) });
        si = st.slabs.length - 1;
        note = `No slab has a free object, so the cache asks the page allocator for a new slab (here ${slabBytes} bytes = ${st.perSlab} objects of ${objSize} bytes). This is the slow path.`;
      } else if (si === current) {
        note = `Fast path: pop the first object off the current slab's freelist. No locks, no page allocator: this is why kmalloc is cheap.`;
      } else {
        note = `The current slab is full, so the allocator switches to a partial slab (one with some free objects) and pops from its freelist.`;
      }
      current = si;
      const s = st.slabs[si];
      const slot = s.free.shift()!;
      const h = st.nextHandle++;
      s.objs[slot] = h;
      st.handles[h] = [si, slot];
      ev.push({ op: `alloc → #${h}`, slab: si, slot, state: st, tone: 'ok', note: `${note} Object #${h} is slot ${slot} of slab ${si}, at slab start + ${slot * objSize}.` });
    } else {
      const loc = st.handles[op.h];
      if (!loc) {
        ev.push({ op: `free #${op.h}`, state: st, tone: 'err',
          note: `#${op.h} is not an allocated object (never allocated, or already freed). In the kernel this is a double free or invalid free: SLUB debugging (slub_debug) reports it; without debugging it silently corrupts the freelist.` });
        continue;
      }
      const [si, slot] = loc;
      const s = st.slabs[si];
      s.objs[slot] = null;
      s.free.unshift(slot);
      delete st.handles[op.h];
      const k = slabKind(s);
      ev.push({ op: `free #${op.h}`, slab: si, slot, state: st,
        note: `Slot ${slot} goes back to the front of slab ${si}'s freelist, so the next allocation reuses it (still warm in the CPU cache). Slab ${si} is now ${k}.${k === 'empty' ? ' An empty slab can be given back to the page allocator, though SLUB keeps a few around.' : ''}` });
    }
  }
  return ev;
}

/** Bytes lost to rounding when kmalloc(size) is served from its size class. */
export function internalWaste(size: number): number | null {
  const c = kmallocClass(size);
  return c === null ? null : c - size;
}
