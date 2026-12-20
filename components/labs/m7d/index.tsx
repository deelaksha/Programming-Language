'use client';
import type { ComponentType } from 'react';
import './m7d.css';
import { LayoutLab } from './LayoutLab';
import { DispatchLab } from './DispatchLab';
import { FsmLab } from './FsmLab';
import { RefcountLab } from './RefcountLab';
import { MacLab } from './MacLab';
import { LpmLab } from './LpmLab';

// Labs for module 7d. Ids must start with "m7-" (see ModLabId in lib/lesson-types.ts).
export const M7D_LABS: Record<string, ComponentType<any>> = {
  'm7-layout': LayoutLab,
  'm7-dispatch': DispatchLab,
  'm7-fsm': FsmLab,
  'm7-refcount': RefcountLab,
  'm7-mac': MacLab,
  'm7-lpm': LpmLab,
};
