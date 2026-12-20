import type { StrictRun } from './gcc';
import { DEBUG_M7A } from './debug-m7a';
import { DEBUG_M7REC } from './debug-m7rec';
import { DEBUG_M7B } from './debug-m7b';
import { DEBUG_M7C } from './debug-m7c';
import { DEBUG_M2 } from './debug-m2';
import { DEBUG_M3C } from './debug-m3c';
import { DEBUG_M4 } from './debug-m4';
import { DEBUG_M5 } from './debug-m5';
import { DEBUG_M6 } from './debug-m6';
import { DEBUG_M7D } from './debug-m7d';
import { DEBUG_M8 } from './debug-m8';
import { DEBUG_M9 } from './debug-m9';
import { DEBUG_M10 } from './debug-m10';
import { DEBUG_M11 } from './debug-m11';
import { DEBUG_M12 } from './debug-m12';
import { DEBUG_M13 } from './debug-m13';
import { DEBUG_M14 } from './debug-m14';
import { DEBUG_M15 } from './debug-m15';
import { DEBUG_M16 } from './debug-m16';


// what each real-only debug challenge must show (the text of the lesson relies on it)
export const DEBUG_EXPECT: Record<string, (r: StrictRun) => boolean> = {
  'm3-fixedwidth': r => r.ok && /expects argument of type 'int'/.test(r.diag.replace(/[‘’]/g, "'")) && r.out.trim() === '705032704',
  'm3-precedence': r => r.ok && /value computed is not used/.test(r.diag) && r.out.startsWith('counts[0] = 5'),
  'm3-conversions': r => r.ok && r.out.startsWith('28 cents'),
  'm3-goto': r => r.ok,
  'm3-linkage': r => !r.ok && /redefinition of/.test(r.diag),
  'm3-storage': r => !r.ok && /address of register variable/.test(r.diag),
  'm3-enum': r => r.ok && /not handled in switch/.test(r.diag) && r.out.trim() === '?',
  'm3-typedef': r => r.ok && /makes integer from pointer/.test(r.diag),
  'm3-struct': r => !r.ok && /invalid operands to binary ==/.test(r.diag),
  'm3-union': r => r.ok && r.status !== 0,
  'm3-bitfields': r => r.ok && /changes value from '?4096'? to '?0'?/.test(r.diag.replace(/[‘’]/g, "'")) && r.out.trim() === 'vid = 0',
  'm3-ub': r => r.ok,
  'm3-standards': r => !r.ok && /static assertion failed/.test(r.diag),
  ...DEBUG_M7A, ...DEBUG_M7REC, ...DEBUG_M7B, ...DEBUG_M7C,
  ...DEBUG_M2, ...DEBUG_M3C, ...DEBUG_M4, ...DEBUG_M5, ...DEBUG_M6, ...DEBUG_M7D, ...DEBUG_M8, ...DEBUG_M9, ...DEBUG_M10, ...DEBUG_M11, ...DEBUG_M12, ...DEBUG_M13, ...DEBUG_M14, ...DEBUG_M15, ...DEBUG_M16,
};
