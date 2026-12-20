'use client';
import type { ComponentType } from 'react';
import './m10.css';
import { GdbLab } from './GdbLab';
import { CoreLab } from './CoreLab';
import { SanLab } from './SanLab';
import { CacheLab } from './CacheLab';
import { FlameLab } from './FlameLab';

// Labs for module 10. Ids must start with "m10-" (see ModLabId in lib/lesson-types.ts).
export const M10_LABS: Record<string, ComponentType<any>> = {
  'm10-gdb': GdbLab,          // props: { session: 'symbols' | 'basics' | 'regs' | 'multifile' }
  'm10-core': CoreLab,
  'm10-sanitizer': SanLab,    // props: { report: 'asan' | 'ubsan' | 'tsan' | 'lsan' }
  'm10-cache': CacheLab,
  'm10-flame': FlameLab,
};
