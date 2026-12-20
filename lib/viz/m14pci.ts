/**
 * PCI configuration-space header (type 0) decoding and BAR sizing, for the Module 14 labs.
 * The "captured" bytes are the first 64 bytes of /sys/bus/pci/devices/0000:01:00.0/config, read without root
 * on the course's build VM (QEMU, Linux 7.0.0-43-generic): a virtio-net device. Non-root users only get 64 bytes.
 */

export const CAPTURED_CONFIG: number[] = [
  0xf4, 0x1a, 0x41, 0x10, 0x07, 0x05, 0x10, 0x00, 0x01, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x88, 0xfe, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x0c, 0x00, 0x00, 0x00, 0x68, 0x38, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xf4, 0x1a, 0x00, 0x11,
  0x00, 0x00, 0x80, 0xfe, 0xdc, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0b, 0x01, 0x00, 0x00,
];
/** BAR sizes for that device as reported by the kernel in its sysfs "resource" file (end - start + 1). */
export const CAPTURED_SIZES: Record<number, number> = { 1: 0x1000, 4: 0x4000 };

export const rd16 = (c: number[], o: number) => c[o] | (c[o + 1] << 8);
export const rd32 = (c: number[], o: number) => (c[o] | (c[o + 1] << 8) | (c[o + 2] << 16) | (c[o + 3] << 24)) >>> 0;

export interface HeaderField { off: number; len: number; name: string; value: number; meaning: string }

const COMMAND_BITS: [number, string][] = [[0, 'I/O space'], [1, 'memory space'], [2, 'bus master'], [6, 'parity error response'], [8, 'SERR#'], [10, 'INTx disable']];
export function commandBits(v: number) { return COMMAND_BITS.filter(([b]) => v & (1 << b)).map(([, n]) => n); }

export function decodeHeader(c: number[]): HeaderField[] {
  const cmd = rd16(c, 4), st = rd16(c, 6);
  return [
    { off: 0x00, len: 2, name: 'Vendor ID', value: rd16(c, 0), meaning: rd16(c, 0) === 0x1af4 ? 'Red Hat / virtio (0x1af4)' : 'assigned by PCI-SIG to the maker' },
    { off: 0x02, len: 2, name: 'Device ID', value: rd16(c, 2), meaning: rd16(c, 0) === 0x1af4 && rd16(c, 2) === 0x1041 ? 'virtio 1.0 network device (0x1040 + device type 1)' : 'chosen by the vendor' },
    { off: 0x04, len: 2, name: 'Command', value: cmd, meaning: commandBits(cmd).join(', ') || 'nothing enabled' },
    { off: 0x06, len: 2, name: 'Status', value: st, meaning: st & 0x10 ? 'bit 4: has a capability list' : 'no capability list' },
    { off: 0x08, len: 1, name: 'Revision ID', value: c[8], meaning: 'hardware revision' },
    { off: 0x09, len: 3, name: 'Class code', value: (c[0xb] << 16) | (c[0xa] << 8) | c[9], meaning: c[0xb] === 0x02 ? 'class 02 network, subclass 00 Ethernet' : `class ${c[0xb].toString(16)}` },
    { off: 0x0e, len: 1, name: 'Header type', value: c[0xe], meaning: (c[0xe] & 0x7f) === 0 ? 'type 0: an endpoint (not a bridge)' : 'type 1: bridge' },
    { off: 0x2c, len: 2, name: 'Subsystem vendor', value: rd16(c, 0x2c), meaning: 'who built the board' },
    { off: 0x2e, len: 2, name: 'Subsystem ID', value: rd16(c, 0x2e), meaning: 'board-specific id' },
    { off: 0x34, len: 1, name: 'Capabilities pointer', value: c[0x34], meaning: 'offset of the first capability (MSI-X, PCIe…); beyond byte 64, so root-only here' },
    { off: 0x3c, len: 1, name: 'Interrupt line', value: c[0x3c], meaning: 'legacy INTx routing hint written by firmware' },
    { off: 0x3d, len: 1, name: 'Interrupt pin', value: c[0x3d], meaning: c[0x3d] ? `INT${'ABCD'[c[0x3d] - 1]}#` : 'none' },
  ];
}

export type BarKind = 'unused' | 'io' | 'mem32' | 'mem64' | 'mem64-upper';
export interface Bar { index: number; raw: number; kind: BarKind; prefetch: boolean; address: bigint; flagMask: number }

/** Decode the six BARs of a type-0 header (64-bit BARs use two slots). */
export function decodeBars(c: number[]): Bar[] {
  const out: Bar[] = [];
  for (let i = 0; i < 6; i++) {
    const raw = rd32(c, 0x10 + i * 4);
    if (out[i - 1]?.kind === 'mem64') { out.push({ index: i, raw, kind: 'mem64-upper', prefetch: false, address: 0n, flagMask: 0 }); continue; }
    if (raw & 1) { out.push({ index: i, raw, kind: 'io', prefetch: false, address: BigInt((raw & ~0x3) >>> 0), flagMask: 0x3 }); continue; }
    const type = (raw >> 1) & 3;
    const prefetch = !!(raw & 8);
    if (type === 2) {
      const hi = i < 5 ? rd32(c, 0x10 + (i + 1) * 4) : 0;
      out.push({ index: i, raw, kind: 'mem64', prefetch, address: (BigInt(hi) << 32n) | BigInt((raw & 0xfffffff0) >>> 0), flagMask: 0xf });
    } else {
      out.push({ index: i, raw, kind: raw === 0 ? 'unused' : 'mem32', prefetch, address: BigInt((raw & 0xfffffff0) >>> 0), flagMask: 0xf });
    }
  }
  return out;
}

export interface SizingStep { title: string; write?: string; readBack?: string; note: string }

/**
 * BAR sizing as the kernel does it (drivers/pci/probe.c, __pci_read_base): save, write all 1s, read back, restore.
 * The device ignores writes to the low address bits it decodes inside the BAR (they read as 0),
 * so the read-back value is a mask: size = ~(readback & ~flags) + 1.
 */
export function sizingSteps(kind: 'io' | 'mem32' | 'mem64', size: number, original: number, prefetch = false): SizingStep[] {
  const flags = kind === 'io' ? 0x1 : (kind === 'mem64' ? 0x4 : 0) | (prefetch ? 0x8 : 0);
  const flagMask = kind === 'io' ? 0x3 : 0xf;
  const h = (v: number) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
  const steps: SizingStep[] = [];
  const isBig = kind === 'mem64' && size >= 2 ** 32;
  const lowMask = isBig ? 0 : (~(size - 1)) >>> 0;
  const readLow = ((lowMask & ~flagMask) | flags) >>> 0;
  steps.push({ title: 'Save the original value', readBack: h(original), note: `Read the BAR and keep its value (${h(original)}). Firmware or the kernel already placed the device at that address; sizing must not lose it. The kernel also turns off memory and I/O decoding in the Command register during sizing, so the device does not answer at a half-written address.` });
  steps.push({ title: 'Write all 1s', write: '0xffffffff', note: 'Write 0xffffffff to the BAR. This asks the device: "how many of these address bits can you store?"' });
  steps.push({ title: 'Read back', readBack: h(readLow), note: `The device hardwires to 0 the address bits that select a byte inside its BAR, and keeps the type bits. It reads back ${h(readLow)}.${kind === 'io' ? ' (x86 I/O space is only 16 bits wide, so some devices return 0 in the upper 16 bits, for example 0x0000ffe1; the kernel accepts both forms.)' : ''}` });
  if (kind === 'mem64') {
    const hiMask = isBig ? (~(Math.floor(size / 2 ** 32) - 1)) >>> 0 : 0xffffffff;
    steps.push({ title: 'Same for the upper half', write: '0xffffffff', readBack: h(hiMask), note: `Bits 2:1 = 10 mean "64-bit BAR": the next BAR slot holds the upper 32 address bits, and is sized the same way. It reads back ${h(hiMask)}.` });
  }
  steps.push({ title: 'Remove the type bits', readBack: h((readLow & ~flagMask) >>> 0), note: `The low ${kind === 'io' ? 2 : 4} bits describe the BAR (${kind === 'io' ? 'bit 0 = 1: I/O space' : `bit 0 = 0 memory, bits 2:1 type, bit 3 prefetchable = ${prefetch ? 1 : 0}`}), not the address. Mask them off.` });
  steps.push({ title: 'size = ~mask + 1', note: `Invert the mask and add 1 (for a 64-bit BAR, on the combined 64-bit mask). The lowest address bit the device lets you set is the size: ${fmtSize(size)} (${'0x' + size.toString(16)}). BAR sizes are always powers of two, and the BAR's address is aligned to its size.` });
  steps.push({ title: 'Restore', write: h(original), note: `Write the original value back and re-enable decoding. The kernel records the size and address in the device's resource list: that is what /sys/bus/pci/devices/…/resource and lspci -v show as "[size=${fmtSize(size)}]".` });
  return steps;
}
export function sizeFromMask(readBack: number, flagMask: number) { return ((~(readBack & ~flagMask)) >>> 0) + 1; }
export function fmtSize(n: number) {
  const u: [number, string][] = [[2 ** 30, 'G'], [2 ** 20, 'M'], [2 ** 10, 'K']];
  for (const [v, s] of u) if (n >= v && n % v === 0) return `${n / v}${s}`;
  return `${n}`;
}
