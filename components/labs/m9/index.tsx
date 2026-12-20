'use client';
import type { ComponentType } from 'react';
import './m9.css';
import { FdLab } from './FdLab';
import { ProcLab } from './ProcLab';
import { SigLab } from './SigLab';
import { ThreadLab } from './ThreadLab';
import { EpollLab } from './EpollLab';

// Labs for module 9. Ids must start with "m9-" (see ModLabId in lib/lesson-types.ts).
export const M9_LABS: Record<string, ComponentType<any>> = {
  'm9-fds': FdLab,
  'm9-proctree': ProcLab,
  'm9-signals': SigLab,
  'm9-threads': ThreadLab,
  'm9-epoll': EpollLab,
};
