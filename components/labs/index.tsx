'use client';
import type { LabId } from '@/lib/lesson-types';
import { BitsLab, PositionalLab, BaseConvLab, SignedUnsignedLab, TwosLab, OverflowLab } from './NumberLabs';
import { AdderLab, ShiftLab, BitmaskLab } from './BitOpLabs';
import { SignalLab, TextLab, FloatLab, EndianLab, GatesLab, EtherTypeLab } from './MiscLabs';
import { DS_LABS } from './ds';

// Registry: lessons refer to labs by id, so new lessons reuse labs without new pages.
const LABS = {
  signal: SignalLab, bits: BitsLab, positional: PositionalLab, baseconv: BaseConvLab, adder: AdderLab,
  signedunsigned: SignedUnsignedLab, twos: TwosLab, overflow: OverflowLab, text: TextLab, float: FloatLab,
  endian: EndianLab, gates: GatesLab, shift: ShiftLab, bitmask: BitmaskLab, ethertype: EtherTypeLab,
  ...DS_LABS,
};

export default function Lab({ id, props }: { id: LabId; props?: Record<string, unknown> }) {
  const C = (LABS as Record<LabId, React.ComponentType<any>>)[id];
  return <C {...(props ?? {})} />;
}
