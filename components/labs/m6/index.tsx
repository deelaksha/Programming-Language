'use client';
import type { ComponentType } from 'react';
import './m6.css';
import { StrFnLab, MemmoveLab } from './StrLabs';
import { PrintfLab } from './PrintfLab';
import { StdioBufLab } from './StdioLab';
import { QsortLab } from './QsortLab';
import { FormatLab } from './FormatLab';

// Labs for module 6. Ids must start with "m6-" (see ModLabId in lib/lesson-types.ts).
export const M6_LABS: Record<string, ComponentType<any>> = {
  'm6-strfn': StrFnLab,
  'm6-memmove': MemmoveLab,
  'm6-printf': PrintfLab,
  'm6-stdiobuf': StdioBufLab,
  'm6-qsort': QsortLab,
  'm6-format': FormatLab,
};
