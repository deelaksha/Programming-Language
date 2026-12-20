'use client';
import type { ComponentType } from 'react';
import './m3c.css';
import { LiteralLab } from './LiteralLab';

// Labs for module 3c. Ids must start with "m3-" (see ModLabId in lib/lesson-types.ts).
export const M3C_LABS: Record<string, ComponentType<any>> = {
  'm3-literal': LiteralLab,
};
