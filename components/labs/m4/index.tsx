'use client';
import type { ComponentType } from 'react';
import './m4.css';
import { CppLab } from './CppLab';
import { ElfLab } from './ElfLab';
import { LinkLab } from './LinkLab';
import { PltLab } from './PltLab';
import { AsmLab } from './AsmLab';

// Labs for module 4. Ids must start with "m4-" (see ModLabId in lib/lesson-types.ts).
export const M4_LABS: Record<string, ComponentType<any>> = {
  'm4-cpp': CppLab,     // props { preset: 'macros' | 'guards' | 'cond' | 'target' }
  'm4-elf': ElfLab,     // props { file?: 'exe' | 'obj' }
  'm4-link': LinkLab,
  'm4-plt': PltLab,     // props { mode?: 'lazy' | 'now' }
  'm4-asm': AsmLab,     // props { view: 'abi' | 'opt' }
};
