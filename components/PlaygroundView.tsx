'use client';
import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import CStepper from './stepper/CStepper';
import { PLAYGROUND_EXAMPLES } from '@/content/playground-examples';

/** The playground. `?code=` (from "Open in the playground") starts it with that program instead of the saved one. */
export default function PlaygroundView() {
  const params = useSearchParams();
  const router = useRouter();
  const [mode] = useState<'sim'|'real'>(() => params?.get('mode') === 'real' ? 'real' : 'sim');
  const [stdin] = useState(() => params?.get('stdin') ?? '');
  const [fromUrl] = useState(() => params?.get('code') ?? null);
  // the link's code is now the learner's saved code: drop it from the address so a reload keeps their edits
  useEffect(() => { if (fromUrl !== null) router.replace('/playground', { scroll: false }); }, [fromUrl, router]);
  return (
    <div className="pg">
      <h1 className="sr-only">C playground</h1>
      <CStepper exec={mode} stdin={stdin} initialCode={fromUrl ?? PLAYGROUND_EXAMPLES[0].code} fromUrl={fromUrl !== null} storageKey="playground" startInRun={false} examples={PLAYGROUND_EXAMPLES} fitViewport />
      <details className="modes">
        <summary>What Simulated and Real gcc support</summary>
        <div>
          <p><b>Simulated</b> runs in your browser and explains every step: all integer types and stdint.h types, float, double and long double (x87),
            pointers, arrays, strings, structs, unions, enums and typedef, every operator, all control flow, functions and recursion, global/static/local
            variables, malloc/calloc/realloc/free, the printf and scanf families, and common string.h, stdlib.h, ctype.h and math.h functions.
            Addresses are illustrative; sizes follow x86-64 Linux. Not supported: bit-fields, function pointers, goto, VLAs, variadic function definitions,
            files, processes, signals, threads and sockets — the simulator says so instead of guessing. The full list is in docs/C-COVERAGE.md.</p>
          <p><b>Real gcc</b> compiles with gcc and steps with gdb in an isolated sandbox: all of C17 (and c99/c11/c2x), the full C library, real stack and heap
            addresses, registers, disassembly and system calls. Limits: 5 s run time, 256 MB memory, no network, 1500 traced steps. When the sandbox is not
            available, examples that were recorded earlier can be replayed.</p>
        </div>
      </details>
    </div>
  );
}
