'use client';
import type { ComponentType } from 'react';
import './m14.css';
import { NicLab } from './NicLab';
import { BarLab } from './BarLab';
import { BindLab } from './BindLab';
import { IommuLab } from './IommuLab';
import { SerialLab } from './SerialLab';

// Labs for module 14. Ids must start with "m14-" (see ModLabId in lib/lesson-types.ts).
export const M14_LABS: Record<string, ComponentType<any>> = {
  'm14-nic': NicLab,
  'm14-bar': BarLab,
  'm14-bind': BindLab,
  'm14-iommu': IommuLab,
  'm14-serial': SerialLab,
};
