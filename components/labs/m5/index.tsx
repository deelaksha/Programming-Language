'use client';
import type { ComponentType } from 'react';
import './m5.css';
import { PtrArithLab } from './PtrArithLab';
import { MemMapLab } from './MemMapLab';
import { HeapLab } from './HeapLab';
import { LayoutLab } from './LayoutLab';
import { StackLab } from './StackLab';

// Labs for module 5. Ids must start with "m5-" (see ModLabId in lib/lesson-types.ts).
export const M5_LABS: Record<string, ComponentType<any>> = {
  'm5-ptrarith': PtrArithLab,
  'm5-memmap': MemMapLab,
  'm5-heap': HeapLab,
  'm5-layout': LayoutLab,
  'm5-stack': StackLab,
};
