'use client';
import type { ComponentType } from 'react';
import './m2.css';
import { LogicLab } from './LogicLab';
import { ClockLab } from './ClockLab';
import { CacheLab } from './CacheLab';
import { PipeLab } from './PipeLab';
import { MmuLab } from './MmuLab';

// Labs for module 2. Ids must start with "m2-" (see ModLabId in lib/lesson-types.ts).
export const M2_LABS: Record<string, ComponentType<any>> = {
  'm2-logic': LogicLab,
  'm2-clock': ClockLab,
  'm2-cache': CacheLab,
  'm2-pipe': PipeLab,
  'm2-mmu': MmuLab,
};
