// Struct layout model (nested and packed structures, offsetof, container_of) for x86-64 Linux (System V ABI):
// every scalar is aligned to its size, a struct is aligned to its strictest member, and __attribute__((packed))
// sets the alignment of every member and of the struct to 1.

export const PRIM: Record<string, number> = {
  char: 1, uint8_t: 1, uint16_t: 2, short: 2, int: 4, uint32_t: 4, long: 8, uint64_t: 8, double: 8, 'void *': 8, 'struct list_node *': 8,
};
export interface FieldDef { name: string; type: string; count?: number }
export interface StructDef { name: string; fields: FieldDef[]; packed?: boolean }
export interface Placed { name: string; type: string; offset: number; size: number; align: number; pad: number; count?: number }
export interface LayoutStep { field: number | null; note: string; offset: number }
export interface Layout { name: string; fields: Placed[]; size: number; align: number; tailPad: number; steps: LayoutStep[] }

const up = (x: number, a: number) => Math.ceil(x / a) * a;

/** Size and alignment of a type; nested struct types are looked up (and laid out) in `structs`. */
export function sizeAlign(type: string, structs: Record<string, StructDef>): [number, number] {
  if (PRIM[type] !== undefined) return [PRIM[type], PRIM[type]];
  const s = structs[type];
  if (!s) throw new Error(`unknown type ${type}`);
  const l = layout(s, structs);
  return [l.size, l.align];
}

/** Lays out `def`. `packed` overrides def.packed (used by the lab's toggle on the outer struct only). */
export function layout(def: StructDef, structs: Record<string, StructDef>, packed = !!def.packed): Layout {
  const fields: Placed[] = [];
  const steps: LayoutStep[] = [];
  let off = 0, align = 1;
  def.fields.forEach((f, k) => {
    const [es, ea] = sizeAlign(f.type, structs);
    const size = es * (f.count ?? 1);
    const a = packed ? 1 : ea;
    const at = up(off, a);
    const pad = at - off;
    const decl = `${f.type} ${f.name}${f.count ? `[${f.count}]` : ''}`;
    steps.push({ field: k, offset: at, note: packed
      ? `${decl}: ${size} byte${size > 1 ? 's' : ''}. Packed: alignment is ignored, so it goes right at offset ${at}.`
      : `${decl}: ${size} byte${size > 1 ? 's' : ''}, alignment ${ea}. The next free offset is ${off}${pad ? `, not a multiple of ${ea}: add ${pad} padding byte${pad > 1 ? 's' : ''} and place it at ${at}` : `, a multiple of ${ea}: place it there`}.` });
    fields.push({ name: f.name, type: f.type, offset: at, size, align: a, pad, count: f.count });
    off = at + size;
    align = Math.max(align, a);
  });
  const size = up(off, align);
  const tailPad = size - off;
  steps.push({ field: null, offset: size, note: packed
    ? `End: ${off} bytes and no padding anywhere. The packed struct has alignment 1, so sizeof = ${size}.`
    : `End at offset ${off}. The struct's alignment is its strictest member's, ${align}, so sizeof is rounded up to ${size}${tailPad ? ` (${tailPad} tail padding byte${tailPad > 1 ? 's' : ''})` : ''}. That keeps every element of an array of this struct aligned.` });
  return { name: def.name, fields, size, align, tailPad, steps };
}

/** One entry per byte: the index of the field that owns it, or -1 for padding. */
export function byteOwners(l: Layout): number[] {
  const out = new Array(l.size).fill(-1);
  l.fields.forEach((f, k) => { for (let b = f.offset; b < f.offset + f.size; b++) out[b] = k; });
  return out;
}

/** Reorder fields largest alignment first (a stable sort), the usual way to remove padding. */
export function sortByAlign(def: StructDef, structs: Record<string, StructDef>): StructDef {
  const keyed = def.fields.map((f, k) => ({ f, k, a: sizeAlign(f.type, structs)[1] }));
  keyed.sort((x, y) => y.a - x.a || x.k - y.k);
  return { ...def, fields: keyed.map(x => x.f) };
}

/** container_of: from a member's address back to the start of the struct. */
export function containerOf(memberAddr: bigint, offset: number): bigint { return memberAddr - BigInt(offset); }

export const STRUCTS: Record<string, StructDef> = {
  'struct vlan_tag': { name: 'struct vlan_tag', fields: [{ name: 'tpid', type: 'uint16_t' }, { name: 'tci', type: 'uint16_t' }] },
  'struct list_node': { name: 'struct list_node', fields: [{ name: 'next', type: 'struct list_node *' }, { name: 'prev', type: 'struct list_node *' }] },
};
export const PRESETS: Record<string, StructDef> = {
  stats: { name: 'struct port_stats', fields: [{ name: 'id', type: 'uint8_t' }, { name: 'rx_bytes', type: 'uint64_t' }, { name: 'vlan', type: 'uint16_t' }, { name: 'mtu', type: 'uint32_t' }] },
  nested: { name: 'struct pkt_meta', fields: [{ name: 'in_port', type: 'uint8_t' }, { name: 'tag', type: 'struct vlan_tag' }, { name: 'hash', type: 'uint32_t' }] },
  eth: { name: 'struct eth_hdr', fields: [{ name: 'dst', type: 'uint8_t', count: 6 }, { name: 'src', type: 'uint8_t', count: 6 }, { name: 'type', type: 'uint16_t' }] },
  pkt: { name: 'struct pkt', fields: [{ name: 'id', type: 'uint32_t' }, { name: 'len', type: 'uint16_t' }, { name: 'node', type: 'struct list_node' }, { name: 'data', type: 'char', count: 4 }] },
};
