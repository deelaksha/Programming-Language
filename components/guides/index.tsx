'use client';
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

/** Lessons that open with an interactive guide, by lesson id. Each guide loads only on its own lesson. */
export const GUIDES: Record<string, ComponentType> = {
  'm3-vars': dynamic(() => import('./VarsGuide')),
  'm3-printf': dynamic(() => import('./PrintfGuide')),
  'm3-arith': dynamic(() => import('./ArithGuide')),
  'm3-logic': dynamic(() => import('./LogicGuide')),
  'm3-if': dynamic(() => import('./IfGuide')),
  'm3-switch': dynamic(() => import('./SwitchGuide')),
  'm3-for': dynamic(() => import('./LoopsGuide')),
  'm3-while': dynamic(() => import('./LoopsGuide')),
  'm3-arrays': dynamic(() => import('./ArraysGuide')),
  'm3-strings': dynamic(() => import('./StringsGuide')),
  'm3-functions': dynamic(() => import('./FunctionsGuide')),
  'm5-addrof': dynamic(() => import('./PointersGuide')),
  'm5-ptrarith': dynamic(() => import('./PointersGuide')),
  'm3-struct': dynamic(() => import('./StructGuide')),
  'm5-malloc': dynamic(() => import('./MallocGuide')),
  'm3-bitwise': dynamic(() => import('./BitwiseGuide')),
  'm6-format': dynamic(() => import('./ScanfGuide')),
  'm6-stdio': dynamic(() => import('./FileIOGuide')),
};
