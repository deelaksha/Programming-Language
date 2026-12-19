import CStepper from '@/components/stepper/CStepper';

const SAMPLE = `#include <stdio.h>

// C playground: write any program using the supported subset and step through it.
int fib(int n) {
    if (n < 2) return n;
    return fib(n - 1) + fib(n - 2);
}

int main(void) {
    int table[8];
    for (int i = 0; i < 8; i++) {
        table[i] = fib(i);
    }
    for (int i = 0; i < 8; i++) {
        printf("%d ", table[i]);
    }
    printf("\\n");
    return 0;
}
`;

export const metadata = { title: 'C Playground — Binary to Hardware' };

export default function Playground() {
  return (
    <div className="page wide">
      <div className="page-head">
        <h1>C playground</h1>
        <p>Write, run and step through your own C programs. Your code is saved in this browser. Choose <b>Simulated</b> for the educational interpreter
          or <b>Real gcc</b> to compile with gcc and trace with gdb in an isolated sandbox.</p>
      </div>
      <details className="callout info small" style={{ marginBottom: 16 }}>
        <summary>What each execution mode supports</summary>
        <div style={{ marginTop: 8 }}>
          <p><b>Simulated:</b> integer types (char, short, int, long, unsigned variants, stdint.h fixed-width types, size_t), pointers, 1-D/2-D arrays, strings and
            string literals, all integer operators, if/else, switch, for, while, do-while, break, continue, functions with recursion, global/static/local
            variables, object-like #define, and printf / putchar / puts / strlen / abs. Addresses are illustrative; integer sizes follow x86-64 Linux.</p>
          <p style={{ margin: 0 }}><b>Real gcc:</b> all of C17 (and c99/c11/c2x), the full C library, malloc/free, structs, unions, floating point and stdin input —
            with real stack and heap addresses, registers, disassembly and system calls. Limits: 5 s run time, 256 MB memory, no network, 1500 traced steps.</p>
        </div>
      </details>
      <CStepper initialCode={SAMPLE} storageKey="playground" startInRun={false} />
    </div>
  );
}
