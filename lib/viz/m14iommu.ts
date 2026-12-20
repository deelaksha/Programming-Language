/**
 * A toy IOMMU (Module 14): 32-bit I/O virtual addresses (IOVAs), 4 KiB pages, a two-level table
 * (10 + 10 index bits + 12 offset bits, like classic 32-bit x86 paging), per-page read/write permissions
 * and a small IOTLB. Real IOMMUs (Intel VT-d, AMD-Vi, Arm SMMU) use wider addresses and 4–5 level tables.
 */

export type Perm = 'r' | 'w' | 'rw';
export interface Mapping { iova: number; pa: number; perm: Perm; what: string }
/** Example mappings, as dma_map_single() might create them. Addresses are examples. */
export const MAPPINGS: Mapping[] = [
  { iova: 0xfffff000, pa: 0x12345000, perm: 'w', what: 'RX buffer, mapped DMA_FROM_DEVICE (device may write)' },
  { iova: 0xffffe000, pa: 0x0abcd000, perm: 'r', what: 'TX buffer, mapped DMA_TO_DEVICE (device may read)' },
  { iova: 0xffffd000, pa: 0x0001f000, perm: 'rw', what: 'descriptor ring, dma_alloc_coherent (read and write)' },
];

export interface Split { l1: number; l2: number; off: number }
export const splitIova = (v: number): Split => ({ l1: v >>> 22, l2: (v >>> 12) & 0x3ff, off: v & 0xfff });

export interface XStep { title: string; note: string; tone?: 'ok' | 'warn' | 'err' }
export interface XResult { steps: XStep[]; pa: number | null; fault: string | null; tlbHit: boolean; tlb: number[] }

const h = (v: number, w = 8) => '0x' + (v >>> 0).toString(16).padStart(w, '0');

export function translate(iova: number, access: 'read' | 'write', enabled: boolean, tlb: number[], maps = MAPPINGS): XResult {
  iova = iova >>> 0;
  const steps: XStep[] = [];
  if (!enabled) {
    steps.push({ title: 'No IOMMU: address used as is', tone: 'warn', note: `Without an IOMMU (or in pass-through mode) the address the device puts on the bus is the physical address: ${h(iova)}. The device can ${access} any RAM, including memory that has nothing to do with it, and a 32-bit-only device cannot reach RAM above 4 GiB at all (the kernel then uses bounce buffers).` });
    return { steps, pa: iova, fault: null, tlbHit: false, tlb };
  }
  const { l1, l2, off } = splitIova(iova);
  const page = (iova & 0xfffff000) >>> 0;
  steps.push({ title: 'Split the IOVA', note: `${h(iova)} = L1 index ${l1} (bits 31–22) | L2 index ${l2} (bits 21–12) | offset ${h(off, 3)} (bits 11–0). The offset is the byte inside the 4 KiB page and is never translated.` });
  const m = maps.find(x => x.iova === page);
  const hit = tlb.includes(page);
  const l1Present = maps.some(x => x.iova >>> 22 === l1);
  let newTlb = tlb;
  if (hit) {
    steps.push({ title: 'IOTLB hit', tone: 'ok', note: `The IOMMU's translation cache already holds page ${h(page)}: no table walk is needed. This is why unmapping must also invalidate the IOTLB, or the device could keep using a stale translation.` });
  } else {
    steps.push({ title: 'IOTLB miss: walk level 1', note: `Not cached. The IOMMU reads entry ${l1} of this device's level-1 table (it finds the table through the device's requester ID, bus:device.function). ${l1Present ? 'The entry is present and points to a level-2 table.' : 'The entry is not present.'}` });
    if (!m) {
      if (l1Present) steps.push({ title: 'Walk level 2', note: `Entry ${l2} of the level-2 table is not present.` });
      steps.push({ title: 'Fault: not mapped', tone: 'err', note: `No mapping exists for page ${h(page)}. The IOMMU blocks the ${access}, so no memory is touched, and reports a fault (Linux logs "DMAR: … fault addr" on Intel VT-d, "IO_PAGE_FAULT" on AMD). Typical causes: a driver bug that used an address after dma_unmap, or a device misprogrammed with a wrong address.` });
      return { steps, pa: null, fault: 'not mapped', tlbHit: false, tlb };
    }
    steps.push({ title: 'Walk level 2', note: `Entry ${l2} of the level-2 table holds page frame ${h(m.pa)} with permission "${m.perm}" (${m.what}).` });
    newTlb = [page, ...tlb.filter(x => x !== page)].slice(0, 4);
  }
  if (!m) return { steps, pa: null, fault: 'not mapped', tlbHit: hit, tlb: newTlb };
  const ok = access === 'read' ? m.perm.includes('r') : m.perm.includes('w');
  if (!ok) {
    steps.push({ title: `Fault: ${access} not permitted`, tone: 'err', note: `The page is mapped "${m.perm}" only. A device ${access} is refused. This is the protection a DMA direction buys: a buffer mapped DMA_TO_DEVICE cannot be overwritten by the device.` });
    return { steps, pa: null, fault: 'permission', tlbHit: hit, tlb: newTlb };
  }
  const pa = (m.pa | off) >>> 0;
  steps.push({ title: `Physical address ${h(pa)}`, tone: 'ok', note: `Frame ${h(m.pa)} + offset ${h(off, 3)} = ${h(pa)}. The memory controller performs the ${access} there. The driver only ever saw the IOVA (the dma_addr_t); the CPU uses its own virtual address for the same bytes.` });
  return { steps, pa, fault: null, tlbHit: hit, tlb: newTlb };
}
