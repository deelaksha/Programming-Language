import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

// m3-goto split into two one-idea parts. The simulator does not execute goto, so both programs run
// with real gcc, and the debug challenges show their code in the brief instead of a runnable program.
export const parts: Lesson[] = [
  L({
    id: 'm3-goto.1', title: 'Jump to a label',
    summary: 'goto label; makes execution continue at label: in the same function.',
    prerequisites: ['m3-functions', 'm3-if'],
    intro: [
      'A **label** is a name and a colon in front of a statement: `found:`. It is a signpost in the code. `goto found;` makes execution continue at that signpost. **The label must be in the same function as the goto**, above it or below it.',
      'A label does nothing by itself. When execution reaches it normally, it carries on with the next statement. Only a goto makes a jump.',
      'Free jumping makes code hard to follow, so use loops, if and break for ordinary control flow. One accepted use of goto is leaving **nested loops** in one step. break leaves only the innermost loop; a goto jumps past all of them.',
    ],
    terms: [
      { term: 'Label', meaning: 'name: in front of a statement. A target for goto inside one function.' },
      { term: 'goto', meaning: 'goto name; continues execution at the label name in the same function.' },
      { term: 'Nested loops', meaning: 'A loop inside the body of another loop.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>

int main(void) {
    int i, j;
    for (i = 1; i <= 9; i++)
        for (j = 1; j <= 9; j++)
            if (i * j == 42)
                goto found;        // leaves BOTH loops at once
    printf("no pair\\n");
    return 0;
found:                             // a label: a name, then a colon
    printf("first pair: %d x %d\\n", i, j);
    return 0;
}
`, note: 'Step until i * j == 42 (i = 6, j = 7). The goto jumps straight to found:, skipping the rest of both loops and the "no pair" lines, and i and j still hold 6 and 7. It prints first pair: 6 x 7.' },
    internals: [
      '**Label.** The label itself produces no instruction. It is only an address in the code.',
      '**Jump.** goto compiles to one unconditional `jmp`, the same instruction loops, break and continue use to move around inside a function.',
      '**Scope.** A label has function scope: usable anywhere in its function, even above where it is written. Label names are separate from variable names, so a label and a variable may share a name (but it confuses readers).',
      '**Skipped setup.** C allows a goto to jump past the declaration of an ordinary variable (C++ does not), but the initialization is then skipped. Jumping into the scope of a variable-length array is not allowed.',
    ],
    experiments: [
      'Example 1: `goto end; printf("A\\n"); end: printf("B\\n");` prints only `B`. The jump skips the first printf.',
      'Example 2: `start: printf("a\\n");` with no goto anywhere just prints `a`. Execution walks straight through the label. gcc -Wall warns "label \'start\' defined but not used".',
      'Example 3: replace `goto found;` with `break;`. break leaves only the inner j loop, so the i loop keeps going. After both loops finish the program prints `no pair`, even though a pair exists.',
      'Change 42 to 81 and run it: the first pair is now 9 x 9. Change it to 97 (a prime above 9): no pair is found, and the label is never reached.',
    ],
    debug: { brief: 'This main prints an unpredictable number instead of `value = 42`: `int n = 0; if (n == 0) goto done; int value = 42; done: printf("value = %d\\n", value);`. Why? (The simulator does not run goto; try it with gcc.)', hint: 'Which statements does the jump skip?', rootCause: 'The goto jumps over int value = 42;. The variable value exists (its storage is in main\'s frame), but the initialization never runs, so printf reads an indeterminate value. gcc -O2 -Wall warns "\'value\' is used uninitialized".', fix: 'Never jump over an initialization that is used later: declare and initialize value before the goto.' },
    quiz: [
      { q: 'What does this print?', code: 'goto end;\nprintf("A\\n");\nend:\nprintf("B\\n");', options: ['B', 'A then B', 'A', 'Nothing: it does not compile'], answer: 0, explain: 'The goto jumps over the first printf straight to end:, and the statement after the label prints B.' },
      { q: 'Where can `goto found;` jump?', options: ['To the label found: anywhere in the same function', 'To a label in any function of the program', 'Only to a label further down', 'Only to the end of main'], answer: 0, explain: 'Labels have function scope: a goto can jump forward or backward, but only within its own function.' },
      { q: 'A goto jumps over `int value = 42;`, and the code after the label prints value. What happens in C?', options: ['It compiles, but value is uninitialized, so reading it is undefined behavior', 'It prints 42', 'It prints 0', 'It never compiles: C forbids jumping past a declaration'], answer: 0, explain: 'C (unlike C++) allows the jump, so the storage exists but the initialization never ran. The printed number is indeterminate, and gcc -O2 warns that value is used uninitialized.' },
      { q: 'In the lesson program, why is goto used instead of break?', options: ['break leaves only the inner loop; goto leaves both at once', 'break cannot be used inside a for loop', 'goto runs faster than break', 'break would end the whole program'], answer: 0, explain: 'break exits only the loop it is in. To stop both loops with break you would need an extra flag checked by the outer loop.' },
    ],
    practical: { task: 'Change 42 to 12 in the program and run it. What does it print?', accept: ['first pair: 2 x 6', 'first pair:2 x 6', 'first pair: 2x6', '2 x 6'], hint: 'i starts at 1. Does 1 times any j from 1 to 9 give 12?', explain: 'With i = 1, j would have to be 12, which is beyond 9. With i = 2, j = 6 works, so the jump happens there.' },
  }),

  L({
    id: 'm3-goto.2', title: 'Shared cleanup',
    summary: 'On failure, jump to a label that releases what was acquired so far, in reverse order. Every path leaves through one exit.',
    prerequisites: ['m3-goto.1'],
    intro: [
      'Real functions acquire several resources in turn: memory, open files, locks. **Every resource acquired must be released.** Memory uses the pair malloc / free. `malloc(16)` asks for 16 bytes and gives back where they are, or NULL if it fails. `free` gives the memory back. (The `char *` type that holds the result comes with pointers; here, read `a` as a handle to the memory.)',
      'If step 3 fails, steps 1 and 2 must be undone. Writing the right frees at every failure point repeats code and invites mistakes. The **error-cleanup pattern** writes the release steps once, at the end, in **reverse order of acquisition**, each under its own label.',
      'A failure at step N jumps to the label that releases step N−1. Execution then continues down: the labels are only jump targets, so it will fall through each one below, releasing everything acquired earlier. Think of a staircase: you step on at the right stair and walk down to the exit.',
      'The success path runs through the same release code. One exit path, nothing forgotten. This is the standard error-handling style in C, and the Linux kernel uses it throughout.',
    ],
    terms: [
      { term: 'Resource', meaning: 'Anything that must be released after use: memory, files, locks, devices.' },
      { term: 'malloc / free', meaning: 'Request / release heap memory (Module 5). malloc returns NULL when it fails.' },
      { term: 'Fall through', meaning: 'Execution passes a label and continues with the next statement, because labels are only jump targets.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdlib.h>

int setup(int fail_at) {           // fail_at: which malloc pretends to fail
    int rc = -1;
    char *a = fail_at == 1 ? NULL : malloc(16);
    if (!a) goto out;
    char *b = fail_at == 2 ? NULL : malloc(16);
    if (!b) goto free_a;
    char *c = fail_at == 3 ? NULL : malloc(16);
    if (!c) goto free_b;
    rc = 0;                        // success: a, b and c would be used here
    free(c);
free_b:
    free(b);
free_a:
    free(a);
out:
    return rc;
}

int main(void) {
    for (int f = 0; f <= 3; f++) printf("setup(%d) = %d\\n", f, setup(f));
    return 0;
}
`, note: 'fail_at makes one allocation "fail" by using NULL instead of calling malloc, so every error path can be seen. Step into setup(2) and setup(3): watch the goto land on a label and then fall through the frees below it, releasing exactly what was acquired. Only setup(0) succeeds; it prints setup(0) = 0, then -1 for f = 1, 2 and 3.' },
    internals: [
      '**Jump in.** Each goto is a `jmp` into the middle of the release code. Nothing about the labels is special at run time.',
      '**Fall through.** From the landing point, the frees run one after another. The order of the labels is what makes the pattern correct.',
      '**In the kernel.** Linux kernel probe() functions use exactly this pattern, with labels such as err_free_irq:, err_unmap: and err_disable: (Module 14).',
      '**Variants and checks.** free(NULL) does nothing, so some code sets every handle to NULL at the start and uses a single cleanup label that frees them all. Building with gcc -fsanitize=address reports any block never freed when the program exits.',
    ],
    experiments: [
      'Example 1: setup(2): b "fails", so `goto free_a` runs free(a), passes the out: label and returns -1. b is never freed, because it was never allocated.',
      'Example 2: setup(3): c fails, so `goto free_b` runs free(b), then falls through to free(a). Two frees, in reverse order of the mallocs.',
      'Example 3: setup(0): all three succeed and rc becomes 0. On the way out the code runs free(c), free(b), free(a). The success path shares the same release code.',
      'Add a fourth resource d with fail_at == 4, a free_c: label above free_b:, and a goto free_c; when d fails. Extend the loop in main to 4.',
    ],
    debug: { brief: 'In setup, the line `if (!c) goto free_b;` was changed to `if (!c) goto free_a;`. The output is unchanged, but building with gcc -fsanitize=address reports "Direct leak of 16 byte(s) in 1 object(s)". What is wrong? (The simulator does not run goto; try it with gcc.)', hint: 'When c fails, which allocations succeeded, and which frees does free_a: run?', rootCause: 'When c fails, a and b were both allocated. Jumping to free_a skips free(b), so b\'s 16 bytes are never released: a memory leak.', fix: 'Jump to the label that releases the last thing that succeeded: if (!c) goto free_b;' },
    quiz: [
      { q: 'In the cleanup pattern, in which order are resources released?', options: ['Reverse order of acquisition', 'Same order as acquisition', 'Any order', 'Alphabetical order of the labels'], answer: 0, explain: 'The last thing acquired is the first released, like a stack, so each label only needs to release one more resource.' },
      { q: 'In the lesson program, setup(3) fails at the third allocation. Which frees run?', options: ['free(b) then free(a)', 'free(c), free(b), then free(a)', 'Only free(a)', 'None: it returns at once'], answer: 0, explain: 'goto free_b jumps past free(c) and then falls through the free_b: and free_a: labels, so b and a are released in reverse order. Labels are only jump targets: execution runs straight through them.' },
      { q: 'If the allocation of b fails, which label must the goto jump to?', options: ['free_a', 'free_b', 'out', 'None: just return -1'], answer: 0, explain: 'Only a was acquired, so the jump must go to the label that frees a. free_b would free a b that does not exist; out or return would leak a.' },
      { q: 'Why does Linux kernel code use goto for error cleanup instead of deeply nested ifs?', options: ['There is one exit path, and each label releases exactly what was acquired before the failure', 'goto runs faster than return', 'C has no other way to call free', 'goto automatically frees memory'], answer: 0, explain: 'The labels are stacked in reverse order of acquisition, so jumping to the right one unwinds precisely the finished steps. goto does nothing automatic: the free calls are still written by hand.' },
    ],
    practical: { task: 'Run the program. What does setup(2) return?', accept: ['-1'], hint: 'rc is set to 0 only on the success path.', explain: 'b fails, the goto jumps to free_a with rc still -1, and out: returns it.' },
  }),
];
