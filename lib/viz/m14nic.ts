/**
 * A teaching model of a NIC receive path (Module 14).
 * Register names and offsets follow the Intel 8254x (e1000) legacy layout; the behaviour is simplified:
 * one RX queue, legacy descriptors, no checksum/VLAN offloads, packets shorter than one buffer.
 * Ownership rule used by the model (as on e1000): the device owns descriptors [RDH, RDT); when RDH == RDT
 * the device has no free buffer and must drop the packet (counted in MPC, "missed packets").
 */

export const REG = { CTRL: 0x0000, STATUS: 0x0008, ICR: 0x00c0, IMS: 0x00d0, IMC: 0x00d8, RCTL: 0x0100, MPC: 0x4010, RDBAL: 0x2800, RDLEN: 0x2808, RDH: 0x2810, RDT: 0x2818 } as const;
export type RegName = keyof typeof REG;
export const CTRL_RST = 1 << 26;
export const RCTL_EN = 1 << 1;
export const ICR_RXT0 = 1 << 7;
export const DESC_DD = 1 << 0;
export const DESC_EOP = 1 << 1;
/** Example DMA (bus) addresses, not values from a real machine. */
export const RING_DMA = 0x1f000;
export const BUF_DMA = (k: number) => 0x30000 + k * 0x800;

export interface Desc { addr: number | null; len: number; status: number }
export interface NicState {
  regs: Record<RegName, number>;
  desc: Desc[];
  buf: Record<number, number[]>;           // DMA address -> bytes the device wrote
  ntc: number;                             // driver: next_to_clean
  ntu: number;                             // driver: next_to_use (first slot without a buffer)
  irq: boolean;                            // interrupt asserted towards the CPU
  delivered: string[];                     // packets handed to the network stack
  nextBuf: number;                         // allocator for example buffer addresses
  enabled: boolean;
}
export type Actor = 'driver' | 'device' | 'dma' | 'irq' | 'stack';
export interface NicStep {
  s: NicState;
  actor: Actor;
  title: string;
  note: string;
  code?: string;                           // the driver statement (or device action) behind this step
  reg?: RegName;                           // register touched
  slot?: number;                           // descriptor touched
  bufAddr?: number;                        // buffer touched
  tone?: 'ok' | 'warn' | 'err';
}
export type NicEvent = { kind: 'pkt'; payload: string } | { kind: 'service' };
export interface NicOpts { size: number; refill: boolean }

const hex = (v: number) => '0x' + v.toString(16);
const clone = (s: NicState): NicState => ({
  ...s, regs: { ...s.regs }, desc: s.desc.map(d => ({ ...d })),
  buf: Object.fromEntries(Object.entries(s.buf).map(([k, v]) => [k, [...v]])), delivered: [...s.delivered],
});

/** Slots owned by the device: [RDH, RDT) modulo the ring size. */
export function hwOwned(s: NicState, k: number) {
  const n = s.desc.length, h = s.regs.RDH, t = s.regs.RDT;
  if (!s.enabled) return false;
  return ((k - h + n) % n) < ((t - h + n) % n);
}
export type SlotOwner = 'device' | 'done' | 'empty' | 'driver';
/** Who holds a descriptor slot, for display. */
export function owner(s: NicState, k: number): SlotOwner {
  if (s.desc[k].status & DESC_DD) return 'done';
  if (hwOwned(s, k)) return 'device';
  return s.desc[k].addr === null ? 'empty' : 'driver';
}

function initial(size: number): NicState {
  return {
    regs: { CTRL: 0, STATUS: 0, ICR: 0, IMS: 0, IMC: 0, RCTL: 0, MPC: 0, RDBAL: 0, RDLEN: 0, RDH: 0, RDT: 0 },
    desc: Array.from({ length: size }, () => ({ addr: null, len: 0, status: 0 })),
    buf: {}, ntc: 0, ntu: 0, irq: false, delivered: [], nextBuf: 0, enabled: false,
  };
}

/** Refill: give a fresh buffer to every empty slot from ntu, keeping one slot free so that RDH == RDT means "no buffers". */
function refill(cur: NicState, push: (s: NicState, st: Omit<NicStep, 's'>) => NicState, initial = false): NicState {
  let s = cur;
  const n = s.desc.length;
  let filled = 0;
  while ((s.ntu + 1) % n !== s.ntc) {
    const k = s.ntu;
    s = clone(s);
    const a = BUF_DMA(s.nextBuf++ % 16);
    s.desc[k] = { addr: a, len: 0, status: 0 };
    s.buf[a] = [];
    s.ntu = (k + 1) % n;
    filled++;
    s = push(s, { actor: 'driver', title: `Post buffer in descriptor ${k}`, slot: k, bufAddr: a,
      code: `rx_desc[${k}].addr = dma_map_single(...);  /* ${hex(a)} */\nrx_desc[${k}].status = 0;`,
      note: `The driver allocates a packet buffer, maps it for DMA (the device will get bus address ${hex(a)}, an example value), and writes that address into descriptor ${k}. It clears the status byte so a stale DD bit cannot be mistaken for a new packet. The device does not own this slot yet: only the tail write hands it over.` });
  }
  if (filled === 0) return s;
  s = clone(s);
  s.regs.RDT = s.ntu;
  return push(s, { actor: 'driver', title: `writel(RDT = ${s.ntu})`, reg: 'RDT',
    code: `/* writel() is ordered after the descriptor stores above; many drivers also put an explicit wmb() here */\nwritel(${s.ntu}, hw + RDT);   /* offset ${hex(REG.RDT)} */`,
    note: `${initial ? 'The driver' : 'After refilling, the driver'} writes the tail register. This MMIO write is the doorbell: it tells the device that every descriptor from RDH up to (not including) RDT = ${s.ntu} holds a free buffer it may fill. One slot stays empty on purpose, because RDH == RDT must mean "ring empty", not "ring full". Ordering matters: the descriptor writes must reach memory before the device can see the new tail. On Linux, writel() guarantees that for earlier writes to normal memory; writel_relaxed() does not.` });
}

export function enableSteps(size: number, s0 = initial(size)): NicStep[] {
  const out: NicStep[] = [];
  const push = (s: NicState, st: Omit<NicStep, 's'>) => { out.push({ s, ...st }); return s; };
  let s = clone(s0);
  s.regs.CTRL = CTRL_RST;
  s = push(s, { actor: 'driver', title: 'writel(CTRL.RST)', reg: 'CTRL', code: `hw = pci_iomap(pdev, 0, 0);  /* BAR 0 mapped earlier in probe */\nwritel(readl(hw + CTRL) | CTRL_RST, hw + CTRL);`,
    note: 'Probe has already enabled the PCI device and mapped BAR 0 into the kernel address space. The driver now resets the device with a read-modify-write of the control register: it sets only the reset bit (bit 26) and leaves the other bits as they were.' });
  s = clone(s); s.regs.CTRL = 0; s.regs.STATUS = 0x2;
  s = push(s, { actor: 'device', title: 'Reset completes', reg: 'CTRL', note: 'The reset bit is self-clearing: the device clears it when the reset is done. A real driver waits (for example with a short delay or by polling) before touching other registers. In this model STATUS now shows bit 1 set, which stands for "link up" here (on real e1000 hardware the link-up bit is bit 1, LU).' });
  s = clone(s); s.regs.RDBAL = RING_DMA; s.regs.RDLEN = size * 16;
  s = push(s, { actor: 'driver', title: `RDBAL = ${hex(RING_DMA)}, RDLEN = ${size * 16}`, reg: 'RDBAL',
    code: `ring = dma_alloc_coherent(dev, ${size} * 16, &ring_dma, GFP_KERNEL);\nwritel(lower_32_bits(ring_dma), hw + RDBAL);\nwritel(${size} * 16, hw + RDLEN);`,
    note: `The ring itself is ordinary RAM, allocated with dma_alloc_coherent so that the CPU and the device both see the same bytes without explicit syncs. The driver tells the device where it is (bus address ${hex(RING_DMA)}, an example) and how long it is: ${size} descriptors of 16 bytes = ${size * 16} bytes.` });
  s = clone(s); s.regs.RDH = 0; s.regs.RDT = 0; s.enabled = true;
  s = push(s, { actor: 'driver', title: 'RDH = 0, RDT = 0', reg: 'RDH', code: 'writel(0, hw + RDH);\nwritel(0, hw + RDT);',
    note: 'Head and tail both start at 0. Head == tail means the device owns no descriptors yet: if a packet arrived now it would be dropped.' });
  s = refill(s, push, true);
  s = clone(s); s.regs.IMS = ICR_RXT0;
  s = push(s, { actor: 'driver', title: 'IMS = RXT0', reg: 'IMS', code: `writel(ICR_RXT0, hw + IMS);  /* unmask "packet received" */`,
    note: 'The interrupt mask set register enables the "receive timer / packet received" cause (bit 7, RXT0). Causes that are not enabled in IMS are still recorded in ICR but do not raise an interrupt.' });
  s = clone(s); s.regs.RCTL = RCTL_EN;
  push(s, { actor: 'driver', title: 'RCTL.EN = 1', reg: 'RCTL', code: 'writel(readl(hw + RCTL) | RCTL_EN, hw + RCTL);', tone: 'ok',
    note: `Last, the receiver is switched on. Order matters: the ring and its buffers were ready before RCTL.EN, so the first packet already has somewhere to go. The device now owns descriptors ${0}..${size - 2}.` });
  return out;
}

function pktSteps(s0: NicState, payload: string, push: (s: NicState, st: Omit<NicStep, 's'>) => NicState): NicState {
  const bytes = Array.from(payload.slice(0, 16)).map(c => c.charCodeAt(0) & 0xff);
  let s = clone(s0);
  s = push(s, { actor: 'device', title: `Frame "${payload}" arrives`, note: `A ${bytes.length}-byte frame (the model uses the text "${payload}" as its bytes) arrives from the wire into the NIC's internal FIFO. The CPU is not involved: it may be running anything at this moment.` });
  const h = s.regs.RDH, t = s.regs.RDT;
  if (h === t) {
    s = clone(s); s.regs.MPC += 1;
    return push(s, { actor: 'device', title: 'No free descriptor: drop', reg: 'MPC', tone: 'err',
      note: `RDH == RDT == ${h}: the device owns no free buffer, so it has nowhere to put the frame. It drops it and increments the missed-packets counter MPC (now ${s.regs.MPC}). This is what "rx_missed_errors" or "rx_no_buffer" counters in ethtool -S mean on real NICs: the driver did not refill fast enough.` });
  }
  const d = s.desc[h];
  s = push(s, { actor: 'dma', title: `Device reads descriptor ${h}`, slot: h,
    note: `The device fetches descriptor ${h} (index RDH) from the ring in RAM with a DMA read at ${hex(RING_DMA + h * 16)} and learns the buffer address ${hex(d.addr!)}.` });
  s = clone(s); s.buf[d.addr!] = bytes;
  s = push(s, { actor: 'dma', title: `DMA write into ${hex(d.addr!)}`, slot: h, bufAddr: d.addr!,
    note: `The device writes the ${bytes.length} frame bytes straight into the buffer in RAM (direct memory access). No CPU instruction copies them. The CPU caches may still hold old data for these addresses; the DMA API (dma_sync_single_for_cpu / dma_unmap) takes care of that before the driver reads them.` });
  s = clone(s); s.desc[h] = { ...s.desc[h], len: bytes.length, status: DESC_DD | DESC_EOP };
  s = push(s, { actor: 'dma', title: `Write back: len = ${bytes.length}, DD | EOP`, slot: h,
    note: `Only after the data is in memory does the device write the descriptor back: length ${bytes.length} and status = DD | EOP (descriptor done, end of packet). The DD bit is the device's "this one is yours now" flag; the device writes it last, so if the driver sees DD set, the data before it is complete.` });
  s = clone(s); s.regs.RDH = (h + 1) % s.desc.length;
  s = push(s, { actor: 'device', title: `RDH advances to ${s.regs.RDH}`, reg: 'RDH', slot: h,
    note: `The head moves on to ${s.regs.RDH}. Descriptor ${h} is no longer the device's: it is done and waiting for the driver.` });
  s = clone(s); s.regs.ICR |= ICR_RXT0;
  const raise = (s.regs.ICR & s.regs.IMS) !== 0;
  const was = s0.irq;
  s.irq = s.irq || raise;
  return push(s, { actor: 'irq', title: raise ? (was ? 'ICR.RXT0 set (IRQ already pending)' : 'ICR.RXT0 set, interrupt raised') : 'ICR.RXT0 set, interrupt masked', reg: 'ICR',
    tone: raise ? 'warn' : undefined,
    note: raise
      ? (was ? 'The cause bit is set again, but an interrupt is already pending: the device does not need to send another one. One interrupt can therefore stand for several packets.'
        : 'The device records the cause in ICR (bit 7, RXT0) and, because IMS enables that cause, signals an interrupt. With MSI/MSI-X this is a small memory write from the device to an address the interrupt controller watches. The CPU will stop what it is doing and run the driver\'s handler.')
      : 'The cause is recorded in ICR, but IMS has it masked (the driver is in polling mode), so no interrupt is sent. The poll loop will find this descriptor by looking at its DD bit.' });
}

function serviceSteps(s0: NicState, opts: NicOpts, push: (s: NicState, st: Omit<NicStep, 's'>) => NicState): NicState {
  let s = clone(s0);
  if (!s.irq) {
    return push(s, { actor: 'driver', title: 'Nothing to service', note: 'No interrupt is pending, so the kernel does not call the handler. Add a packet first.' });
  }
  s = push(s, { actor: 'irq', title: 'CPU enters the IRQ handler', code: 'static irqreturn_t nic_irq(int irq, void *data)',
    note: 'The CPU finishes its current instruction, saves where it was, and the kernel calls the handler the driver registered with request_irq(). Interrupt handlers must be short: they run with this interrupt line blocked on this CPU and cannot sleep.' });
  const icr = s.regs.ICR;
  s = clone(s); s.regs.ICR = 0; s.irq = false;
  s = push(s, { actor: 'driver', title: `readl(ICR) = ${hex(icr)} (clears it)`, reg: 'ICR', code: 'u32 icr = readl(hw + ICR);   /* read-to-clear */\nif (!(icr & ICR_RXT0)) return IRQ_NONE;',
    note: `Reading ICR returns the pending causes (${hex(icr)}: RXT0) and, on this device, clears them: a read with a side effect. If no cause were set, the handler would return IRQ_NONE ("not mine"), which matters when an interrupt line is shared.` });
  s = clone(s); s.regs.IMS = 0;
  s = push(s, { actor: 'driver', title: 'Mask RX interrupt, schedule NAPI poll', reg: 'IMC', code: 'writel(ICR_RXT0, hw + IMC);  /* mask */\nnapi_schedule(&adapter->napi);\nreturn IRQ_HANDLED;',
    note: 'The handler does not process packets itself. It masks further RX interrupts (write to IMC, "interrupt mask clear") and schedules the NAPI poll function to run soon in softirq context. While masked, new packets do not interrupt the CPU at all: under heavy load this turns one interrupt per packet into one poll per batch.' });
  let budget = 64;
  while (budget-- > 0 && (s.desc[s.ntc].status & DESC_DD)) {
    const k = s.ntc, d = s.desc[k];
    const text = (s.buf[d.addr!] ?? []).map(b => String.fromCharCode(b)).join('');
    s = push(s, { actor: 'driver', title: `Poll: descriptor ${k} has DD`, slot: k, code: `if (!(rx_desc[${k}].status & DD)) break;\ndma_rmb();   /* read len/data only after seeing DD */\nlen = rx_desc[${k}].length;   /* ${d.len} */`,
      note: `NAPI poll looks at next_to_clean = ${k}. DD is set, so the device has finished this descriptor. The read barrier (dma_rmb) keeps the CPU from reading length or data that it might have fetched before it saw DD.` });
    s = clone(s); s.delivered.push(text); s.desc[k] = { addr: null, len: 0, status: 0 }; delete s.buf[d.addr!]; s.ntc = (k + 1) % s.desc.length;
    s = push(s, { actor: 'stack', title: `Deliver "${text}" to the stack`, slot: k, bufAddr: d.addr!, tone: 'ok',
      code: `dma_unmap_single(dev, ${hex(d.addr!)}, BUF_LEN, DMA_FROM_DEVICE);\nskb_put(skb, ${d.len});\nnapi_gro_receive(&adapter->napi, skb);`,
      note: `The driver unmaps the buffer (giving it back to the CPU), wraps it in an sk_buff of length ${d.len} and passes it up the network stack. The slot is now empty. next_to_clean moves to ${s.ntc}.` });
  }
  s = push(s, { actor: 'driver', title: `Poll: descriptor ${s.ntc} has no DD`, slot: s.ntc, code: `if (!(rx_desc[${s.ntc}].status & DD)) break;`,
    note: `Descriptor ${s.ntc} is not done (DD = 0), so there is no more work. ${opts.refill ? 'Before finishing, the driver gives buffers back to the device.' : 'This driver has a bug: it never refills, so the device will run out of buffers.'}` });
  if (opts.refill) s = refill(s, push);
  s = clone(s); s.regs.IMS = ICR_RXT0;
  return push(s, { actor: 'driver', title: 'napi_complete_done, unmask', reg: 'IMS', code: 'napi_complete_done(&adapter->napi, work_done);\nwritel(ICR_RXT0, hw + IMS);   /* unmask */', tone: 'ok',
    note: 'The poll processed fewer packets than its budget, so it tells NAPI it is done and re-enables the RX interrupt. The next packet will raise a new interrupt.' });
}

/** Full trace: enable sequence, then each event in order. */
export function buildNicTrace(events: NicEvent[], opts: NicOpts): NicStep[] {
  const out = enableSteps(opts.size);
  const push = (s: NicState, st: Omit<NicStep, 's'>) => { out.push({ s, ...st }); return s; };
  let s = out[out.length - 1].s;
  for (const e of events) s = e.kind === 'pkt' ? pktSteps(s, e.payload, push) : serviceSteps(s, opts, push);
  return out;
}
export const nicInitial = initial;
export const fmtHex = hex;
