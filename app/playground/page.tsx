import CStepper from '@/components/stepper/CStepper';
import { PLAYGROUND_EXAMPLES } from '@/content/playground-examples';

const SAMPLE = PLAYGROUND_EXAMPLES[0].code;

export const metadata = { title: 'C Playground — Binary to Hardware' };

export default function Playground() {
  return (
    <div className="page wide">
      <div className="page-head">
        <h1>C playground</h1>
        <p>Write, run and step through C. Your code is saved in this browser. <b>Simulated</b> runs in the browser; <b>Real gcc</b> compiles and traces in a sandbox.</p>
      </div>
      <CStepper initialCode={SAMPLE} storageKey="playground" startInRun={false} examples={PLAYGROUND_EXAMPLES} fitViewport />
      <details className="modes">
        <summary>What each execution mode supports</summary>
        <div>
          <p><b>Simulated:</b> integer types (char, short, int, long, unsigned variants, stdint.h fixed-width types, size_t), pointers, 1-D/2-D arrays, strings and
            string literals, all integer operators, if/else, switch, for, while, do-while, break, continue, functions with recursion, global/static/local
            variables, object-like #define, and printf / putchar / puts / strlen / abs. Addresses are illustrative; integer sizes follow x86-64 Linux.</p>
          <p><b>Real gcc:</b> all of C17 (and c99/c11/c2x), the full C library, malloc/free, structs, unions, floating point and stdin input —
            with real stack and heap addresses, registers, disassembly and system calls. The <b>Address space</b> tab lists the process’s real mappings at each step, and the <b>Heap</b> tab shows each malloc block with the size glibc recorded for it. Limits: 5 s run time, 256 MB memory, no network, 1500 traced steps.</p>
        </div>
      </details>

    </div>
  );
}
