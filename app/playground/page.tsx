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
    <div className="content wide">
      <h1>C Playground</h1>
      <p className="muted">Write, run and step through your own C programs. Your code is saved in this browser.</p>
      <details className="callout info small" style={{ marginBottom: 12 }}>
        <summary>What the simulator supports (Stage 1)</summary>
        <p>Integer types (char, short, int, long, unsigned variants, stdint.h fixed-width types, size_t), pointers, 1-D/2-D arrays, strings and string literals,
          all integer operators, if/else, switch, for, while, do-while, break, continue, functions with recursion, global/static/local variables, object-like
          #define, and printf / putchar / puts / strlen / abs.</p>
        <p>Not yet: float/double, struct/union/enum/typedef, function pointers, goto, malloc/free, scanf, function-like macros. These arrive with Real C execution
          mode (gcc in a sandbox) and later modules. Addresses are illustrative; integer sizes follow x86-64 Linux.</p>
      </details>
      <CStepper initialCode={SAMPLE} storageKey="playground" startInRun={false} />
    </div>
  );
}
