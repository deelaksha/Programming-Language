// A teaching MODEL of a heap allocator for module 5: one address-ordered free list, first fit, block headers,
// splitting and (optionally) coalescing. It is NOT glibc's layout. What it shares with glibc ptmalloc on x86-64:
// block sizes are multiples of 16 with a 32-byte minimum, an 8-byte size field sits just before the pointer that
// malloc returns, a free block reuses its payload to store the list link, and usable size = block size - 8.
// glibc adds per-thread caches (tcache), fastbins, unsorted/small/large bins and arenas, which the model leaves out.

export type Tone = 'ok' | 'warn' | 'err';
export const HDR = 8, ALIGN = 16, MIN_BLOCK = 32;
export const HEAP_START = 8;      // offset of the first header: payloads land on 16-byte boundaries
export const HEAP_SIZE = 256;     // bytes the model manages

export interface Block { off: number; size: number; free: boolean; owner?: string; data?: string; next?: number | null; corrupt?: boolean }
export interface HeapS { blocks: Block[]; ptrs: Record<string, { pay: number; size: number; live: boolean }>; nextId: number; coalesce: boolean; broken?: string }
export type HeapOp =
  | { kind: 'malloc'; n: number }
  | { kind: 'free'; p: string }
  | { kind: 'realloc'; p: string; n: number }
  | { kind: 'write'; p: string; text: string };
export interface HeapStep { s: HeapS; note: string; tone?: Tone; hl?: number[]; scan?: number }

/** glibc's request2size on x86-64: max(32, (n + 8 + 15) & ~15). */
export const blockSize = (n: number) => Math.max(MIN_BLOCK, (n + HDR + ALIGN - 1) & ~(ALIGN - 1));
export const usable = (size: number) => size - HDR;

export const newHeap = (coalesce = true): HeapS => ({ blocks: [{ off: HEAP_START, size: HEAP_SIZE, free: true, next: null }], ptrs: {}, nextId: 1, coalesce });
const clone = (s: HeapS): HeapS => JSON.parse(JSON.stringify(s));
export const at = (off: number) => 'heap+0x' + off.toString(16).padStart(3, '0');

/** Rebuilds the free-list links (address order) after a change. */
function relink(s: HeapS) {
  const fr = s.blocks.filter(b => b.free);
  fr.forEach((b, i) => { if (!b.corrupt) b.next = fr[i + 1]?.off ?? null; });
}
export function freeStats(s: HeapS) {
  const fr = s.blocks.filter(b => b.free);
  const total = fr.reduce((a, b) => a + usable(b.size), 0);
  const largest = fr.reduce((a, b) => Math.max(a, usable(b.size)), 0);
  return { total, largest, count: fr.length, frag: total ? 1 - largest / total : 0 };
}

class Rec {
  steps: HeapStep[] = [];
  constructor(public s: HeapS) {}
  step(note: string, x: Omit<HeapStep, 's' | 'note'> = {}) { this.steps.push({ s: clone(this.s), note, ...x }); }
}

function doMalloc(R: Rec, n: number, label: string): string | null {
  const s = R.s;
  const need = blockSize(n);
  R.step(`${label}: a block needs an 8-byte header plus ${n} byte${n === 1 ? '' : 's'}, rounded up to a multiple of 16 (minimum 32): ${need} bytes. (glibc on x86-64 uses exactly this rounding.)`);
  if (s.broken) { R.step(`The free list is corrupted (${s.broken}). The model stops here. A real allocator may abort with a "corrupted" message, or silently hand out memory that belongs to something else.`, { tone: 'err' }); return null; }
  for (const b of s.blocks) {
    if (!b.free) continue;
    const idx = s.blocks.indexOf(b);
    if (b.corrupt) {
      s.broken = `next = ${b.next === null ? 'NULL' : '"' + (b.data ?? '').slice(0, 8) + '…"'}`;
      R.step(`Walking the free list reaches the block at ${at(b.off)}, but its "next" link was overwritten by a write through a dangling pointer. It no longer points at a block: the list is CORRUPTED. ` +
        `glibc checks some of these cases and aborts (for example "malloc(): unaligned tcache chunk detected"); in other cases it hands out an address chosen by whoever wrote the data, which is how heap exploits work.`, { tone: 'err', hl: [idx], scan: idx });
      return null;
    }
    if (b.size < need) { R.step(`First fit: the free block at ${at(b.off)} has ${b.size} bytes, too small for ${need}. Follow its next link.`, { hl: [idx], scan: idx }); continue; }
    const rest = b.size - need;
    if (rest >= MIN_BLOCK) {
      b.size = need;
      s.blocks.splice(idx + 1, 0, { off: b.off + need, size: rest, free: true });
      R.step(`The free block at ${at(b.off)} is big enough. SPLIT it: the front ${need} bytes become the new block, the remaining ${rest} bytes stay on the free list as a separate block.`, { hl: [idx, idx + 1], scan: idx });
    } else if (rest > 0) {
      R.step(`The free block at ${at(b.off)} fits with ${rest} bytes to spare, less than the 32-byte minimum, so the whole ${b.size}-byte block is used (internal fragmentation: ${rest} bytes wasted).`, { hl: [idx], scan: idx });
    }
    const id = 'p' + s.nextId++;
    b.free = false; b.owner = id; b.data = ''; b.next = undefined; b.corrupt = false;
    s.ptrs[id] = { pay: b.off + HDR, size: n, live: true };
    relink(s);
    R.step(`Mark it in use and return the address just after the header: ${id} = ${at(b.off + HDR)}. You may use ${usable(b.size)} bytes there (malloc_usable_size), but only rely on the ${n} you asked for.`, { tone: 'ok', hl: [idx] });
    return id;
  }
  R.step(`No free block is large enough: malloc returns NULL in this model. (A real allocator would first ask the kernel for more memory with brk or mmap, and returns NULL only when that fails.) ` +
    (freeStats(s).total >= need - HDR ? `Note: ${freeStats(s).total} bytes ARE free in total, but in pieces that are too small: external fragmentation.` : ''), { tone: 'err' });
  return null;
}

function doFree(R: Rec, p: string) {
  const s = R.s;
  const ptr = s.ptrs[p];
  if (!ptr) { R.step(`${p} was never returned by malloc. free() of such a pointer is undefined behaviour.`, { tone: 'err' }); return; }
  const idx = s.blocks.findIndex(b => b.off + HDR === ptr.pay);
  const b = s.blocks[idx];
  R.step(`free(${p}): the allocator steps back 8 bytes from ${at(ptr.pay)} to read the header at ${at(ptr.pay - HDR)}. That is how free knows the size without being told.`, { hl: idx >= 0 ? [idx] : [] });
  if (!ptr.live || !b || b.free || b.owner !== p) {
    R.step(`DOUBLE FREE: ${p} was already freed. In C17 this is undefined behaviour. This model checks the in-use flag and refuses. glibc 2.29+ detects the common case and aborts with "free(): double free detected in tcache 2" (SIGABRT); ` +
      `cases it misses can put the same block on the free list twice, so two later mallocs return the same memory.`, { tone: 'err', hl: idx >= 0 ? [idx] : [] });
    return;
  }
  b.free = true; b.owner = undefined; ptr.live = false;
  relink(s);
  R.step(`Mark the ${b.size}-byte block free and link it into the free list (in address order). Its first 8 payload bytes now hold the "next" link. ${p} still holds ${at(ptr.pay)}: it is now a DANGLING pointer.`, { tone: 'ok', hl: [idx] });
  if (!s.coalesce) { R.step('Coalescing is OFF: neighbouring free blocks stay separate, so the free space stays in small pieces.', { tone: 'warn', hl: [idx] }); return; }
  let i = s.blocks.indexOf(b);
  const nb = s.blocks[i + 1];
  if (nb && nb.free && !nb.corrupt) {
    b.size += nb.size; s.blocks.splice(i + 1, 1); relink(s);
    R.step(`COALESCE with the next block: it is free too, so the two merge into one ${b.size}-byte free block.`, { tone: 'ok', hl: [i] });
  }
  const pb = s.blocks[i - 1];
  if (pb && pb.free && !pb.corrupt) {
    pb.size += b.size; s.blocks.splice(i, 1); i--; relink(s);
    R.step(`COALESCE with the previous block: it is free too, so they merge into one ${pb.size}-byte free block.`, { tone: 'ok', hl: [i] });
  }
}

export function traceHeap(s0: HeapS, op: HeapOp): HeapStep[] {
  const R = new Rec(clone(s0));
  const s = R.s;
  if (op.kind === 'malloc') doMalloc(R, Math.max(0, Math.trunc(op.n)), `malloc(${op.n})`);
  else if (op.kind === 'free') doFree(R, op.p);
  else if (op.kind === 'write') {
    const ptr = s.ptrs[op.p];
    if (!ptr) { R.step(`${op.p} does not exist.`, { tone: 'err' }); return R.steps; }
    const idx = s.blocks.findIndex(b => b.off + HDR === ptr.pay);
    const b = s.blocks[idx];
    const text = op.text.slice(0, 24);
    if (ptr.live) {
      const room = usable(b.size);
      b.data = text.slice(0, room);
      R.step(`strcpy(${op.p}, "${text}") writes ${text.length + 1} bytes (with the '\\0') into a live block with ${room} usable bytes.` +
        (text.length + 1 > room ? ` That is MORE than the block holds: the last ${text.length + 1 - room} byte(s) spill into the next block's header and corrupt the allocator's metadata (the drawing shows only what fits). glibc typically notices later, in malloc or free, and aborts.`
          : text.length + 1 > ptr.size ? ` That is MORE than the ${ptr.size} bytes you asked for: a heap overflow (undefined behaviour), even though it happens to fit in the rounding.` : ' Fine.'),
        { tone: text.length + 1 > ptr.size ? 'err' : 'ok', hl: [idx] });
    } else {
      b.data = text; b.corrupt = b.free;
      R.step(`USE AFTER FREE: ${op.p} is dangling. The write lands in a block the allocator owns again${b.free ? ` and overwrites its free-list "next" link with the bytes of "${text}"` : ` and that now belongs to ${b.owner}: ${b.owner}'s data is silently changed`}. ` +
        'C17 says the value of a pointer becomes indeterminate when its object is freed; using it is undefined behaviour. Nothing stops this write at run time; AddressSanitizer reports it as heap-use-after-free.', { tone: 'err', hl: [idx] });
    }
  } else {
    const ptr = s.ptrs[op.p];
    if (!ptr || !ptr.live) { R.step(`realloc(${op.p}, ${op.n}): ${op.p} is not a live block. Passing a freed pointer to realloc is undefined behaviour.`, { tone: 'err' }); return R.steps; }
    const idx = s.blocks.findIndex(b => b.off + HDR === ptr.pay);
    const b = s.blocks[idx];
    const need = blockSize(op.n);
    R.step(`realloc(${op.p}, ${op.n}): the block has ${b.size} bytes; the new size needs ${need}.`, { hl: [idx] });
    if (need <= b.size) {
      const rest = b.size - need;
      if (rest >= MIN_BLOCK) { b.size = need; s.blocks.splice(idx + 1, 0, { off: b.off + need, size: rest, free: true }); relink(s); }
      ptr.size = op.n;
      R.step(`It fits where it is: realloc shrinks IN PLACE${rest >= MIN_BLOCK ? ` and gives the spare ${rest} bytes back to the free list` : ''}. Same address returned.`, { tone: 'ok', hl: [idx] });
      return R.steps;
    }
    const nb = s.blocks[idx + 1];
    if (nb && nb.free && !nb.corrupt && b.size + nb.size >= need) {
      const total = b.size + nb.size; s.blocks.splice(idx + 1, 1);
      const rest = total - need;
      if (rest >= MIN_BLOCK) { b.size = need; s.blocks.splice(idx + 1, 0, { off: b.off + need, size: rest, free: true }); } else b.size = total;
      relink(s); ptr.size = op.n;
      R.step(`The next block is free and large enough: realloc GROWS IN PLACE by absorbing it. Same address, no copying.`, { tone: 'ok', hl: [idx] });
      return R.steps;
    }
    R.step('It cannot grow in place (the next block is in use or too small). realloc must allocate a new block, copy the old bytes, and free the old one.', { tone: 'warn', hl: [idx] });
    const old = { ...ptr }; const oldData = b.data;
    const nid = doMalloc(R, op.n, `  inner malloc(${op.n})`);
    if (!nid) { R.step(`The new block could not be allocated: realloc returns NULL and the OLD block is left untouched and still owned by you. Writing p = realloc(p, n) would lose it (a leak): use a temporary.`, { tone: 'err' }); return R.steps; }
    const nb2 = s.blocks.find(x => x.owner === nid)!;
    nb2.data = oldData; nb2.owner = op.p;
    s.ptrs[op.p] = { pay: s.ptrs[nid].pay, size: op.n, live: true };
    delete s.ptrs[nid]; s.nextId--;
    const oi = s.blocks.findIndex(x => x.off + HDR === old.pay);
    s.blocks[oi].free = true; s.blocks[oi].owner = undefined; s.blocks[oi].data = '';
    relink(s);
    R.step(`Copy min(old, new) bytes to ${at(s.ptrs[op.p].pay)}, free the old block, return the NEW address. Every other pointer that still holds ${at(old.pay)} is now dangling.`, { tone: 'ok', hl: [s.blocks.indexOf(nb2), oi] });
    if (s.coalesce) {
      const i = oi; const n2 = s.blocks[i + 1];
      if (n2 && n2.free && !n2.corrupt) { s.blocks[i].size += n2.size; s.blocks.splice(i + 1, 1); relink(s); }
      const p2 = s.blocks[i - 1];
      if (p2 && p2.free && !p2.corrupt) { p2.size += s.blocks[i].size; s.blocks.splice(i, 1); relink(s); }
    }
  }
  return R.steps;
}

export interface Scenario { id: string; title: string; ops: HeapOp[]; coalesce: boolean }
export const SCENARIOS: Scenario[] = [
  { id: 'basics', title: 'malloc, free and reuse', coalesce: true, ops: [{ kind: 'malloc', n: 40 }, { kind: 'malloc', n: 100 }, { kind: 'malloc', n: 20 }, { kind: 'free', p: 'p1' }, { kind: 'malloc', n: 16 }, { kind: 'free', p: 'p2' }] },
  { id: 'frag', title: 'fragmentation without coalescing', coalesce: false, ops: [{ kind: 'malloc', n: 40 }, { kind: 'malloc', n: 40 }, { kind: 'malloc', n: 40 }, { kind: 'malloc', n: 40 }, { kind: 'free', p: 'p1' }, { kind: 'free', p: 'p2' }, { kind: 'free', p: 'p3' }, { kind: 'malloc', n: 100 }] },
  { id: 'coalesce', title: 'the same, with coalescing', coalesce: true, ops: [{ kind: 'malloc', n: 40 }, { kind: 'malloc', n: 40 }, { kind: 'malloc', n: 40 }, { kind: 'malloc', n: 40 }, { kind: 'free', p: 'p1' }, { kind: 'free', p: 'p3' }, { kind: 'free', p: 'p2' }, { kind: 'malloc', n: 100 }] },
  { id: 'realloc', title: 'realloc in place vs move', coalesce: true, ops: [{ kind: 'malloc', n: 24 }, { kind: 'write', p: 'p1', text: 'Ethernet0' }, { kind: 'realloc', p: 'p1', n: 56 }, { kind: 'malloc', n: 24 }, { kind: 'realloc', p: 'p1', n: 120 }] },
  { id: 'bugs', title: 'use after free and double free', coalesce: true, ops: [{ kind: 'malloc', n: 24 }, { kind: 'malloc', n: 24 }, { kind: 'free', p: 'p1' }, { kind: 'free', p: 'p1' }, { kind: 'write', p: 'p1', text: 'AAAAAAAAAAAA' }, { kind: 'malloc', n: 24 }] },
];
