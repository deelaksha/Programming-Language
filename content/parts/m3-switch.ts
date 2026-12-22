import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-switch split into three one-idea lessons: select a case, the default case, fall-through.
export const parts: Lesson[] = [
  L({
    id: 'm3-switch.1', title: 'Select a case',
    summary: 'switch works out one integer value, then jumps straight to the case label with that value.',
    prerequisites: ['m3-if'],
    intro: [
      'A **switch** is a row of numbered doors. When an `if` / `else if` chain keeps testing one variable against fixed numbers, write it as a switch. `switch (day)` works out `day` once, then jumps straight to the **case label** with that value, such as `case 3:`.',
      'The value in the parentheses is the **controlling expression**. It must be an integer; char counts, because a character is a small integer.',
      'The statements under the matching label run. Then **break** leaves the switch, and execution continues after its closing brace. End **every case** with `break;` for now. The third part of this lesson shows what happens without one.',
      'Each case label must be an **integer constant**: a number such as `3`, or a character such as `\'A\'` (a character constant is its ASCII code). A variable is not allowed as a label, and two labels may not have the same value.',
    ],
    terms: [
      { term: 'switch', meaning: 'Jumps to one of several labelled places, chosen by an integer value.' },
      { term: 'Controlling expression', meaning: 'The value in ( ) after switch. It must have an integer type; char and int both count.' },
      { term: 'case label', meaning: 'An entry point in a switch for one constant value: case 3:' },
      { term: 'break', meaning: 'Leaves the switch. Execution continues after its closing brace.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int day = 3;\n    switch (day) {\n    case 1:\n        printf("Monday\\n");\n        break;\n    case 2:\n        printf("Tuesday\\n");\n        break;\n    case 3:\n        printf("Wednesday\\n");\n        break;\n    }\n    printf("done\\n");\n    return 0;\n}\n`, note: 'Step the switch line: execution jumps straight to case 3 and never visits case 1 or case 2. After Wednesday is printed, break jumps to the line after the closing brace, which prints done.' },
    internals: [
      '**Evaluate once.** The controlling expression is computed one time. It goes through the integer promotions (a char becomes an int), and each case constant is converted to that type before comparing. A double is not allowed: gcc reports "switch quantity not an integer".',
      '**Find the label.** The compiler chooses how. With a few cases it usually emits a compare and a conditional jump per case, like an if / else if chain. With many cases whose values are close together it often builds a **jump table**: an array of code addresses indexed by the value, so one indirect jump replaces many comparisons.',
      '**Known at compile time.** Both strategies need every label value before the program runs. That is why a label must be a constant: gcc rejects `case x:` with "case label does not reduce to an integer constant", and two equal labels with "duplicate case value".',
    ],
    experiments: [
      'Example 1: set `day = 1`. The program prints `Monday` and then `done`. switch jumps to case 1, and its break skips the rest.',
      'Example 2: `char grade = \'B\';` then `switch (grade) { case \'A\': printf("top\\n"); break; case \'B\': printf("good\\n"); break; }` prints `good`. Character constants are integers, so they make valid labels.',
      'Example 3: add `int x = 2;` and change `case 2:` to `case x:`. The program no longer compiles. gcc says "case label does not reduce to an integer constant": a variable\'s value is not known when the program is compiled.',
    ],
    debug: { brief: 'The program should print `two`, but it prints only `done`. Step the switch line and look at where it jumps.', code: `#include <stdio.h>\n\nint main(void) {\n    int n = 2;\n    switch (n) {\n    case '1':\n        printf("one\\n");\n        break;\n    case '2':\n        printf("two\\n");\n        break;\n    }\n    printf("done\\n");\n    return 0;\n}\n`, hint: 'What integer value does the character constant \'2\' have?', rootCause: 'The labels are character constants. \'2\' is the ASCII code of the digit 2, which is 50, not 2. No label equals 2, so the whole switch body is skipped.', fix: 'Use number labels: case 1: and case 2:' },
    quiz: [
      { q: 'What does this print?', code: `int k = 2;\nswitch (k) {\ncase 1: printf("one\\n"); break;\ncase 2: printf("two\\n"); break;\ncase 3: printf("three\\n"); break;\n}`, options: ['two', 'one', 'three', 'one, two and three on three lines'], answer: 0, explain: 'switch jumps to case 2, prints two, and break leaves the switch before case 3.' },
      { q: 'Can a case label be a variable, such as `case x:`?', options: ['No: it must be an integer constant', 'Yes, any int variable', 'Yes, if the variable was initialized', 'Only if the variable is a char'], answer: 0, explain: 'The label values must be known when the program is compiled. gcc reports "case label does not reduce to an integer constant".' },
      { q: 'After the statements of the matching case, `break;` runs. Where does execution go next?', options: ['To the first statement after the switch\'s closing brace', 'Back to the switch line, to test the value again', 'To the next case label', 'To the end of main'], answer: 0, explain: 'break leaves the switch. Nothing else inside it runs.' },
      { q: 'What does this print?', code: `char c = 'b';\nswitch (c) {\ncase 'a': printf("A\\n"); break;\ncase 'b': printf("B\\n"); break;\n}`, options: ['B', 'A', 'b', 'Nothing: a char cannot be used in a switch'], answer: 0, explain: 'A char is an integer type, and \'b\' matches the label case \'b\':, which prints B.' },
    ],
    practical: { task: 'Change day to 2 and run the program. What is the first line of output?', accept: ['tuesday'], hint: 'Which label equals 2?', explain: 'switch jumps to case 2 and prints Tuesday; break then leaves, and done follows.' },
  }),

  L({
    id: 'm3-switch.2', title: 'Default case',
    summary: 'default: is where switch goes when no case label matches. It is the switch version of the final else.',
    prerequisites: ['m3-switch.1'],
    intro: [
      'When the value matches no case label, switch goes to the **default label**, `default:`, if there is one. It is the catch-all door, like the final `else` of a chain.',
      'Without a default, a value that matches no case skips the whole switch body. That is legal C, not an error: execution just continues after the closing brace.',
      'A switch can have at most one default. By convention it goes last, but its position does not matter: **default is chosen only after no case matches**, wherever it is placed.',
    ],
    terms: [
      { term: 'default label', meaning: 'default: inside a switch. Execution goes there when no case label equals the value.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int code = 7;\n    switch (code) {\n    case 0:\n        printf("OK\\n");\n        break;\n    case 1:\n        printf("WARNING\\n");\n        break;\n    default:\n        printf("unknown code %d\\n", code);\n        break;\n    }\n    printf("done\\n");\n    return 0;\n}\n`, note: 'No case equals 7, so stepping the switch line jumps straight to default, which prints unknown code 7. The break after default is not required when default is last, but writing it keeps every branch the same shape.' },
    internals: [
      '**Cases first.** The compiler tests the case values first. Only if all of them fail does it jump to default. Without a default, that final jump goes to the end of the switch instead.',
      '**Jump table gaps.** In a jump table, the slots for values between the labels that have no case hold the address of default (or of the end of the switch). Values outside the table\'s range are sent there by one range check.',
    ],
    experiments: [
      'Example 1: set `code = 1`. The program prints `WARNING` and `done`. A case matched, so default is not used.',
      'Example 2: delete the default label and its two lines, keep `code = 7`. The program prints only `done`: no case matches and there is no default, so the switch body is skipped.',
      'Example 3: `switch (x) { default: printf("other\\n"); break; case 1: printf("one\\n"); break; }` with `x = 1` prints `one`. default is written first, but it is used only when no case matches.',
    ],
    debug: { brief: 'The program should print a message for every code, but for code 9 it prints nothing at all. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int code = 9;\n    switch (code) {\n    case 0:\n        printf("OK\\n");\n        break;\n    case 1:\n        printf("WARNING\\n");\n        break;\n    }\n    return 0;\n}\n`, hint: 'Which label does 9 match? What happens when none matches?', rootCause: 'No case equals 9 and the switch has no default, so the whole body is skipped and nothing is printed.', fix: 'Add default: printf("unknown code %d\\n", code); break; at the end of the switch.' },
    quiz: [
      { q: 'What does this print?', code: `int t = 5;\nswitch (t) {\ncase 1: printf("one\\n"); break;\ncase 2: printf("two\\n"); break;\n}\nprintf("done\\n");`, options: ['Only done', 'one, then done', 'two, then done', 'Nothing: it is an error when no case matches'], answer: 0, explain: 'No case matches 5 and there is no default, so the whole switch body is skipped. That is legal C, and execution continues after the switch.' },
      { q: 'What does this print?', code: `int x = 1;\nswitch (x) {\ndefault: printf("other\\n"); break;\ncase 1: printf("one\\n"); break;\n}`, options: ['one', 'other', 'other, then one', 'Nothing: default must be last'], answer: 0, explain: 'default is used only when no case matches, wherever it is written. Here case 1 matches.' },
      { q: 'When does execution go to `default:`?', options: ['When the value matches none of the case labels', 'Always, after the matching case', 'Before any case is tested', 'When the value is 0'], answer: 0, explain: 'default is the "none of the above" entry, like the final else of an if / else if chain.' },
      { q: 'With the lesson program and `code = 0`, what is printed?', options: ['OK, then done', 'unknown code 0, then done', 'OK, then unknown code 0, then done', 'Only done'], answer: 0, explain: 'case 0 matches and prints OK; its break leaves the switch, so default does not run.' },
    ],
    practical: { task: 'Set code to 42 and run the program. What is the first line of output?', accept: ['unknown code 42'], hint: 'No case equals 42.', explain: 'switch goes to default, which prints the value with %d.' },
  }),

  L({
    id: 'm3-switch.3', title: 'Fall-through',
    summary: 'Without break, execution runs on into the next case\'s statements. That is fall-through.',
    prerequisites: ['m3-switch.2'],
    intro: [
      'A case label is a door in, not a wall. It does not end the statements above it. After the matching case\'s statements, execution keeps going DOWN through the following labels until it reaches a `break;` or the end of the switch. This is **fall-through**.',
      'Forgetting a break is a classic bug. Deliberate fall-through is useful, though. Labels stacked directly one above the other, such as `case 1:` and `case 2:`, share the same statements. A case can also do its own work and then continue into the next case.',
      'When a case does some work and then falls through on purpose, put a `// fall through` comment just before the next label. gcc -Wextra warns "this statement may fall through" for an unmarked one. The comment tells gcc and the reader that the missing break is intended.',
    ],
    terms: [
      { term: 'Fall-through', meaning: 'Running on into the next case\'s statements because there was no break.' },
      { term: '// fall through', meaning: 'A comment gcc recognises as "this fall-through is deliberate"; it silences -Wimplicit-fallthrough.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int level = 2;\n    switch (level) {\n    case 3:\n        printf("full access\\n");\n        // fall through\n    case 2:\n        printf("write access\\n");\n        // fall through\n    case 1:\n        printf("read access\\n");\n        break;\n    default:\n        printf("no access\\n");\n    }\n    return 0;\n}\n`, note: 'switch jumps to case 2 and prints write access. There is no break, so execution walks past the case 1 label and prints read access too, then break leaves. Each level grants its own access plus every lower one. The // fall through comments mark the missing breaks as deliberate.' },
    internals: [
      '**Labels are addresses.** In the compiled code a case label is just an address the switch may jump to.',
      '**Code is laid out in order.** The statements of all cases sit one after another, so falling through is just the CPU carrying on to the next instruction.',
      '**break is a jump.** `break` compiles to an unconditional `jmp` to the end of the switch.',
      '**The warning.** -Wimplicit-fallthrough is enabled by -Wextra. At its default level gcc accepts comments such as `// fall through`, `/* FALLTHRU */` or `// falls through` placed right before the next label. C23 adds the attribute `[[fallthrough]];` for the same purpose; in C17, gcc offers `__attribute__((fallthrough));`.',
    ],
    experiments: [
      'Example 1: set `level = 3`. The program prints `full access`, `write access` and `read access`: it enters at case 3 and falls through two labels before the break.',
      'Example 2: `switch (s) { case 1: case 2: printf("low\\n"); break; case 3: printf("high\\n"); break; }` prints `low` for s = 1 and for s = 2. case 1 has no statements, so it falls straight into case 2\'s code. gcc does not warn about stacked labels like this.',
      'Example 3: remove the comment `// fall through` above `case 2:` and compile with `gcc -Wall -Wextra`. The output is the same, but gcc now warns "this statement may fall through", pointing at the printf under case 3.',
    ],
    debug: { brief: 'With state = 0 the program prints two lines, DOWN and UP. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int state = 0;\n    switch (state) {\n    case 0:\n        printf("DOWN\\n");\n    case 1:\n        printf("UP\\n");\n        break;\n    }\n    return 0;\n}\n`, hint: 'What ends a case?', rootCause: 'case 0 has no break, so after printing DOWN execution falls through into case 1 and prints UP. gcc -Wextra warns "this statement may fall through".', fix: 'Add break; after printf("DOWN\\n");' },
    quiz: [
      { q: 'What does this print?', code: `int s = 1;\nswitch (s) {\ncase 0: printf("A");\ncase 1: printf("B");\ncase 2: printf("C");\n    break;\ndefault: printf("D");\n}`, options: ['BC', 'B', 'BCD', 'ABC'], answer: 0, explain: 'switch jumps to case 1 and prints B. With no break it falls through into case 2 and prints C, then the break leaves. Cases before the match (A) are never run, and the break stops it before D.' },
      { q: 'Why do s = 1 and s = 2 print the same line here?', code: `switch (s) {\ncase 1:\ncase 2:\n    printf("TESTING or UP\\n");\n    break;\n}`, options: ['case 1 has no statements and no break, so execution falls through into the code under case 2', 'The compiler merges case labels whose values are next to each other', 'An empty case is ignored, so s = 1 skips the switch', 'switch rounds the value up to the next case label'], answer: 0, explain: 'Writing case 1: directly above case 2: is deliberate fall-through: both labels lead to the same statements.' },
      { q: 'In the lesson program, what does level = 1 print?', options: ['read access', 'write access, then read access', 'no access', 'read access, then no access'], answer: 0, explain: 'switch enters at case 1, prints read access, and the break leaves before default.' },
      { q: 'What does the `// fall through` comment change in the compiled program?', options: ['Nothing: it only tells gcc (and the reader) that the missing break is deliberate, so gcc does not warn', 'It adds a break', 'It makes execution skip the next case', 'It is required, or the program does not compile'], answer: 0, explain: 'Comments do not produce code. gcc reads this one only to decide whether to warn with -Wimplicit-fallthrough.' },
    ],
    practical: { task: 'In the program, set level = 3 and run. How many lines are printed?', accept: ['3', 'three'], hint: 'Count the labels execution passes before the break.', explain: 'Entering at case 3 prints full access, write access and read access; the break after case 1 stops it before default.' },
  }),
];
