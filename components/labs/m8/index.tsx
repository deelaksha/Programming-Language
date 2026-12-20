'use client';
import type { ComponentType } from 'react';
import './m8.css';
import { BootLab } from './BootLab';
import { SchedLab } from './SchedLab';
import { TrapLab } from './TrapLab';
import { PagingLab } from './PagingLab';
import { VfsLab } from './VfsLab';

// Labs for module 8. Ids must start with "m8-" (see ModLabId in lib/lesson-types.ts).
export const M8_LABS: Record<string, ComponentType<any>> = {
  'm8-boot': BootLab,
  'm8-sched': SchedLab,
  'm8-trap': TrapLab,
  'm8-paging': PagingLab,
  'm8-vfs': VfsLab,
};
