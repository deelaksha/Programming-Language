'use client';
import type { ComponentType } from 'react';
import './m13.css';
import { SkbLab } from './SkbLab';
import { RxPathLab, TxPathLab, NetfilterLab, GsoLab } from './PathLabs';

// Labs for module 13. Ids must start with "m13-" (see ModLabId in lib/lesson-types.ts).
export const M13_LABS: Record<string, ComponentType<any>> = {
  'm13-skb': SkbLab,
  'm13-rxpath': RxPathLab,
  'm13-txpath': TxPathLab,
  'm13-netfilter': NetfilterLab,
  'm13-gso': GsoLab,
};
