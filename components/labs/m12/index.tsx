'use client';
import type { ComponentType } from 'react';
import './m12.css';
import { LifecycleLab } from './LifecycleLab';
import { UaccessLab } from './UaccessLab';
import { SlabLab } from './SlabLab';
import { ContextLab } from './ContextLab';
import { CallPathLab } from './CallPathLab';
import { KcodeLab } from './Listing';

// Labs for module 12. Ids must start with "m12-" (see ModLabId in lib/lesson-types.ts).
export const M12_LABS: Record<string, ComponentType<any>> = {
  'm12-lifecycle': LifecycleLab,
  'm12-boundary': UaccessLab,
  'm12-slabviz': SlabLab,
  'm12-ctxrules': ContextLab,
  'm12-callpath': CallPathLab,
  'm12-kcode': KcodeLab,
};
