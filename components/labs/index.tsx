'use client';
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { LabId } from '@/lib/lesson-types';
import { BitsLab, PositionalLab, BaseConvLab, SignedUnsignedLab, TwosLab, OverflowLab } from './NumberLabs';
import { AdderLab, ShiftLab, BitmaskLab } from './BitOpLabs';
import { SignalLab, TextLab, FloatLab, EndianLab, GatesLab, EtherTypeLab } from './MiscLabs';
import { DS_LABS } from './ds';
import { CpuLab, PipelineLab } from './SystemsLabs';

// Registry: lessons refer to labs by id, so new lessons reuse labs without new pages.
const LABS = {
  signal: SignalLab, bits: BitsLab, positional: PositionalLab, baseconv: BaseConvLab, adder: AdderLab,
  signedunsigned: SignedUnsignedLab, twos: TwosLab, overflow: OverflowLab, text: TextLab, float: FloatLab,
  endian: EndianLab, gates: GatesLab, shift: ShiftLab, bitmask: BitmaskLab, ethertype: EtherTypeLab,
  ...DS_LABS,
  cpu: CpuLab, pipeline: PipelineLab,
};

// Per-module labs (ids "m<N>-…") are split into one chunk per module and loaded only when a lesson uses them.
type LabSet = Record<string, ComponentType<any>>;
const MODULE_LABS: Record<number, () => Promise<LabSet>> = {
  2: () => import('./m2').then(x => x.M2_LABS),
  3: () => import('./m3c').then(x => x.M3C_LABS),
  4: () => import('./m4').then(x => x.M4_LABS),
  5: () => import('./m5').then(x => x.M5_LABS),
  6: () => import('./m6').then(x => x.M6_LABS),
  7: () => import('./m7d').then(x => x.M7D_LABS),
  8: () => import('./m8').then(x => x.M8_LABS),
  9: () => import('./m9').then(x => x.M9_LABS),
  10: () => import('./m10').then(x => x.M10_LABS),
  11: () => import('./m11').then(x => x.M11_LABS),
  12: () => import('./m12').then(x => x.M12_LABS),
  13: () => import('./m13').then(x => x.M13_LABS),
  14: () => import('./m14').then(x => x.M14_LABS),
  15: () => import('./m15').then(x => x.M15_LABS),
  16: () => import('./m16').then(x => x.M16_LABS),
};
const lazyLabs = new Map<string, ComponentType<any>>();
function moduleLab(id: string): ComponentType<any> | undefined {
  const n = Number(/^m(\d+)-/.exec(id)?.[1]);
  const load = MODULE_LABS[n];
  if (!load) return undefined;
  if (!lazyLabs.has(id)) {
    lazyLabs.set(id, dynamic(() => load().then(set => {
      const C = set[id];
      if (!C) throw new Error(`unknown lab id ${id}`);
      return C;
    }), { loading: () => <div className="lab-loading" role="status">Loading the lab…</div> }));
  }
  return lazyLabs.get(id);
}

export default function Lab({ id, props }: { id: LabId; props?: Record<string, unknown> }) {
  const C = (LABS as Record<string, ComponentType<any>>)[id] ?? moduleLab(id);
  if (!C) return <p className="callout err">Unknown lab “{id}”.</p>;
  return <C {...(props ?? {})} />;
}
