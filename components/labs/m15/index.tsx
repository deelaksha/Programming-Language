'use client';
import type { ComponentType } from 'react';
import './m15.css';
import SwitchSimLab from './SwitchSimLab';
import TcamLab from './TcamLab';
import QosLab from './QosLab';
import CoppLab from './CoppLab';

// Labs for module 15. Ids must start with "m15-" (see ModLabId in lib/lesson-types.ts).
export const M15_LABS: Record<string, ComponentType<any>> = {
  'm15-switch': SwitchSimLab,
  'm15-tcam': TcamLab,
  'm15-qos': QosLab,
  'm15-copp': CoppLab,
};
