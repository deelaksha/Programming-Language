import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-printf split into 3 one-idea lessons. Part 1 is taught straight after m3-vars.4 (only int is known
// then); part 2 needs the floating types of m3-vars.8.
export const parts: Lesson[] = [
  L({
    id: 'm3-printf.1', title: 'Print an integer',
    summary: '%d prints an int. A width, with the - or 0 flag, lines numbers up in columns.',
    prerequisites: ['m3-vars.4'],
    intro: [
      'printf\'s first argument is the format string: a template with blanks. It is printed as written, except that each format specifier, a `%` sequence, is a blank filled by the next argument. `%d` prints an int in decimal. **The first `%d` takes the first value after the string, the second `%d` the second, and so on.**',
      'A number between `%` and `d` is a width: the minimum number of characters to print. `%5d` pads 42 with spaces on the left to `   42`. A `-` flag puts the padding on the right (`%-5d` gives `42   `). A `0` flag pads with zeros (`%05d` gives `00042`).',
      '**A width is a minimum, never a limit.** `%2d` still prints 8080 in full.',
      'To print a percent sign itself, write `%%`. It uses no argument.',
    ],
    terms: [
      { term: 'Format string', meaning: 'printf\'s first argument: text with % placeholders that controls the output.' },
      { term: 'Format specifier', meaning: 'A % sequence such as %d that says how to print the next argument.' },
      { term: 'Argument', meaning: 'A value passed to a function, between its parentheses, separated by commas.' },
      { term: 'Width', meaning: 'The minimum number of characters a value is printed in.' },
      { term: 'Flag', meaning: 'A character after % that changes the padding: - (left-align) or 0 (pad with zeros).' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int port = 8080;\n    int vlan = 42;\n    printf("port %d, vlan %d\\n", port, vlan);   // two values, in order\n    printf("[%5d]\\n", vlan);                     // width 5\n    printf("[%-5d]\\n", vlan);                    // left-aligned\n    printf("[%05d]\\n", vlan);                    // zero-padded\n    printf("load: %d%%\\n", 75);                  // %% prints %\n    return 0;\n}\n`, note: 'The brackets show exactly where the padding goes. Step each printf: the first fills two %d in order; the next three print 42 in a width of 5, padded on the left, on the right and with zeros; the last prints a literal %.' },
    internals: [
      '**Check.** gcc checks a literal format string at compile time. -Wall (which includes -Wformat) warns when an argument is missing or has the wrong type.',
      '**Walk.** At run time printf walks the format string one character at a time and copies it to the output.',
      '**Fetch.** At each `%` it reads the specifier and fetches the next argument as the type the specifier names: %d means "an int". printf itself cannot check. A missing or wrong-typed argument is undefined behaviour.',
      '**Count.** printf returns the number of characters it printed: `printf("[%5d]\\n", 42)` returns 8 (two brackets, five characters of number, one newline).',
      '**Other bases (optional).** `%x` prints a value in hexadecimal and `%o` in octal, so `printf("%x\\n", 255)` prints `ff`.',
    ],
    experiments: [
      'Example 1: `int a = 3, b = 7;` then `printf("%d + %d\\n", a, b);` prints `3 + 7`. The first %d takes a, the second takes b.',
      'Example 2: `printf("[%4d]\\n", -5);` prints `[  -5]`: the minus sign counts toward the width. `printf("[%05d]\\n", -42);` prints `[-0042]`: the zeros go after the sign.',
      'Example 3: `printf("[%2d]\\n", 8080);` prints `[8080]`. The width is a minimum, so a longer number prints in full.',
      'Change %5d to %10d and run. How many spaces appear before 42?',
    ],
    debug: { brief: 'The program should print three numbers, but the third shows "?" in the simulator and gcc -Wall warns. Find the mismatch.', code: `#include <stdio.h>\n\nint main(void) {\n    int vlan = 100;\n    int port = 5;\n    printf("vlan %d on port %d, speed %d\\n", vlan, port);\n    return 0;\n}\n`, hint: 'Count the % placeholders and the arguments after the format string.', rootCause: 'There are three %d but only two arguments. printf still fetches a third int, reading whatever happens to be where it would have been: undefined behaviour. gcc warns "format \'%d\' expects a matching \'int\' argument".', fix: 'Pass the missing value (for example int speed = 100; and add speed as the last argument), or remove the third %d.' },
    quiz: [
      { q: 'What does this print?', code: `printf("[%04d]\\n", 7);`, options: ['[0007]', '[   7]', '[7000]', '[7   ]'], answer: 0, explain: 'Width 4, and the 0 flag pads on the left with zeros.' },
      { q: 'What does this print?', code: `printf("[%-4d|%4d]\\n", 42, 42);`, options: ['[42  |  42]', '[  42|42  ]', '[0042|0042]', '[42|42]'], answer: 0, explain: 'Width 4 pads 42 with two spaces. - puts the padding on the right; without it the number is right-aligned.' },
      { q: 'What does this print?', code: `printf("%d%%\\n", 50);`, options: ['50%', '50%%', '50', '50 followed by garbage'], answer: 0, explain: '%% prints one % and uses no argument.' },
      { q: 'What happens with `printf("%d %d\\n", 5);`?', options: ['Undefined behaviour: printf reads a second int that was never passed (gcc -Wall warns)', 'It prints `5 0`', 'It prints `5` and ignores the extra %d', 'It does not compile'], answer: 0, explain: 'printf fetches an argument for every %d. It compiles; -Wformat only warns.' },
    ],
    practical: { task: 'What does printf("%03d", 7) print?', accept: ['007'], hint: 'Width 3, padded with zeros.', explain: 'The 0 flag pads 7 to three characters with zeros: 007.' },
  }),

  L({
    id: 'm3-printf.2', title: 'Print a decimal',
    summary: '%f prints a double. A precision such as %.2f sets the digits after the point; a width lines it up.',
    prerequisites: ['m3-printf.1', 'm3-vars.8'],
    intro: [
      '`%f` prints a floating value (a double) with **6 digits after the decimal point** by default: 4.5 prints as `4.500000`.',
      'A precision, written as `.` and a number, sets how many digits come after the point: `%.2f` prints `4.50`, and `%.0f` prints no point at all. The last digit kept is rounded, not cut: 3.14159 with `%.3f` prints `3.142`. Rounding picks the nearest value with that many digits.',
      'Width works as it does for `%d`, and **counts every character, including the point**: `%8.2f` prints 3.14159 as `    3.14` (8 characters). The `-` and `0` flags work too.',
    ],
    terms: [
      { term: '%f', meaning: 'Prints a double in decimal notation, 6 digits after the point by default.' },
      { term: 'Precision', meaning: 'For %f, the number of digits after the point: %.2f.' },
      { term: 'Rounding', meaning: 'Choosing the nearest value with fewer digits: 3.14159 to 3 digits is 3.142.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    double price = 4.5;\n    double pi = 3.14159265;\n    printf("%f\\n", price);          // 6 digits after the point\n    printf("%.2f\\n", price);        // precision 2\n    printf("%.3f\\n", pi);           // rounded to 3 digits\n    printf("%.0f\\n", pi);           // no point at all\n    printf("[%8.2f]\\n", pi);        // width 8, precision 2\n    printf("[%-8.1f]\\n", price);     // left-aligned\n    return 0;\n}\n`, note: 'The two doubles come from m3-vars.8; the new idea is the precision and width between % and f. Compare each output line with its comment, and count the characters inside the brackets: always 8.' },
    internals: [
      '**Pass.** A float argument is converted to double when passed to printf, so %f prints both.',
      '**Round.** printf rounds the exact binary value it was given. 2.675 is stored as slightly less than 2.675, so `printf("%.2f\\n", 2.675)` prints `2.67`, not 2.68.',
      '**Tie-break.** When a value lies exactly halfway, glibc rounds to the even digit: `%.0f` prints 0.5 as `0`, 1.5 as `2` and 2.5 as `2`. Other C libraries may differ; the C standard does not fix this.',
      '**Other styles (optional).** `%e` prints in scientific notation (`1.500000e+00`). `%g` picks %f or %e, whichever is shorter.',
    ],
    experiments: [
      'Example 1: `printf("%f\\n", 2.0);` prints `2.000000`. %f always shows the full precision, 6 by default, even when the digits are zeros.',
      'Example 2: `printf("%.1f\\n", 3.14159);` prints `3.1`, and `printf("%.2f\\n", 3.14159);` prints `3.14`. Each precision keeps that many digits and rounds the last one.',
      'Example 3: `printf("[%6.2f]\\n", 1.5);` prints `[  1.50]`. Precision makes `1.50` first (4 characters); then width 6 adds 2 spaces on the left.',
      'Change [%8.2f] to [%08.2f] and run. Where do the zeros go?',
    ],
    debug: { brief: 'Challenge (compiler warning): the program should print `price: 4.50`. gcc -Wall warns about the printf line, and the output cannot be trusted.', code: `#include <stdio.h>\n\nint main(void) {\n    double price = 4.5;\n    printf("price: %d\\n", price);\n    return 0;\n}\n`, hint: 'Which specifier matches a double?', rootCause: '%d expects an int, but price is a double. A mismatched specifier is undefined behaviour; on x86-64 a double is passed in a different register from an int, so printf prints whatever int happens to be where it looks. gcc warns "format \'%d\' expects argument of type \'int\', but argument 2 has type \'double\'".', fix: 'printf("price: %.2f\\n", price);' },
    quiz: [
      { q: 'What does this print?', code: `printf("%.1f\\n", 3.14159);`, options: ['3.1', '3.14159', '3.141590', '3'], answer: 0, explain: 'Precision 1 keeps one digit after the point.' },
      { q: 'What does this print?', code: `printf("[%6.2f]\\n", 1.5);`, options: ['[  1.50]', '[1.50  ]', '[1.5]', '[001.50]'], answer: 0, explain: '1.5 to 2 digits is 1.50 (4 characters); width 6 adds 2 spaces on the left.' },
      { q: 'What does this print?', code: `printf("%f\\n", 2.0);`, options: ['2.000000', '2.0', '2', '2.00'], answer: 0, explain: 'Without a precision, %f prints 6 digits after the point.' },
      { q: 'What does `printf("%f\\n", 7);` print, with the int 7?', options: ['Undefined: %f expects a double, and gcc -Wall warns', '7.000000', '7', '0.000000, always'], answer: 0, explain: 'printf does not convert the int. A mismatched specifier is undefined behaviour; write 7.0, or use %d.' },
    ],
    practical: { task: 'What does printf("%.3f", 2.5) print?', accept: ['2.500'], hint: 'Precision 3 means three digits after the point.', explain: '2.5 with three digits after the point is 2.500.' },
  }),

  L({
    id: 'm3-printf.3', title: 'Escape sequences',
    summary: 'A backslash in a string starts an escape sequence: two typed characters that stand for one special character, such as \\n or \\t.',
    prerequisites: ['m3-printf.2'],
    intro: [
      'Some characters cannot be typed straight into a string. An escape sequence is a backslash followed by a letter or symbol, and **it stands for exactly one character**: `\\n` newline, `\\t` tab, `\\\\` a backslash, `\\"` a double quote, `\\\'` a single quote.',
      'The double quote needs one because a plain `"` would end the string. The backslash needs one because a single `\\` starts an escape sequence. To print one backslash, write two.',
      'A tab moves the output to the next tab stop. In a terminal that is usually every 8 columns, so tabs line up short labels in columns.',
      'Escape sequences are not format specifiers. `%%` is read by printf when the program runs. `\\n` is turned into one character by the compiler, before printf ever sees the string.',
    ],
    terms: [
      { term: 'Escape sequence', meaning: 'A backslash plus a character, in a string or character constant, standing for one special character.' },
      { term: 'Tab (\\t)', meaning: 'A character that moves the output to the next tab stop.' },
      { term: 'Tab stop', meaning: 'A column where a tab ends; in a terminal usually every 8 columns.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    printf("name:\\tEthernet0\\n");      // \\t = tab\n    printf("speed:\\t100G\\n");\n    printf("say \\"hi\\"\\n");           // \\" = quote\n    printf("path: C:\\\\temp\\n");       // \\\\ = one backslash\n    printf("it\\'s here\\n");            // \\' = single quote\n    printf("line one\\nline two\\n");    // two lines\n    return 0;\n}\n`, note: 'The printf calls are the usual output shell; the new idea is the backslash sequences inside the strings. Compare each line of code with its output: every escape sequence becomes exactly one character.' },
    internals: [
      '**Translate.** When the compiler builds the string, it replaces each escape sequence with one byte: \\n is 10, \\t is 9, \\\\ is 92 and \\" is 34. The string "a\\tb" is 3 characters long, not 4.',
      '**Terminate.** \\0 is the zero byte, which marks the end of a string. `printf("ab\\0cd\\n")` prints only `ab`, and gcc warns "embedded \'\\0\' in format".',
      '**Reject.** An unknown escape such as \\q is a mistake. gcc warns "unknown escape sequence: \'\\q\'" and keeps just the q.',
      '**Single quote (optional).** \\\' is only required inside a character constant (\'\\\'\'). In a string a plain \' works too.',
    ],
    experiments: [
      'Example 1: `printf("a\\tb\\n");` prints a, then a tab, then b. In a terminal b appears in column 9, the first tab stop after a.',
      'Example 2: `printf("\\"ok\\"\\n");` prints `"ok"` with the quotes. Each \\" is one quote character inside the string.',
      'Example 3: `printf("C:\\\\new\\n");` prints `C:\\new`. Written as `"C:\\new"`, the \\n becomes a newline and prints `C:` and `ew` on two lines.',
      'Add a line that prints a table row: name, a tab, a number. Then print a second row and see the columns line up.',
    ],
    debug: { brief: 'The program should print the folder `C:\\temp`, but it prints `C:` followed by a gap and `emp`.', code: `#include <stdio.h>\n\nint main(void) {\n    printf("folder: C:\\temp\\n");\n    return 0;\n}\n`, hint: 'What does a backslash followed by t mean inside a string?', rootCause: '\\t in the string is the tab escape sequence, so the compiler stores a tab character instead of a backslash and a t. gcc gives no warning, because \\t is a valid escape.', fix: 'Write two backslashes: printf("folder: C:\\\\temp\\n");' },
    quiz: [
      { q: 'What does this print?', code: `printf("\\"ok\\"\\n");`, options: ['"ok"', 'ok', '\\"ok\\"', 'It does not compile'], answer: 0, explain: 'Each \\" is a quote character inside the string, so the quotes are printed.' },
      { q: 'How many characters long is the string "a\\tb"?', options: ['3', '4', '2', '9'], answer: 0, explain: 'a, one tab character and b. The escape sequence \\t is one character.' },
      { q: 'Which string prints exactly one backslash?', options: ['"\\\\"', '"\\"', '"%\\"', '"/"'], answer: 0, explain: 'A backslash starts an escape sequence, so one backslash is written as two. "\\" is not even a complete string: \\" is a quote inside it.' },
      { q: 'What does this print?', code: `printf("ab\\0cd\\n");`, options: ['ab (and no newline)', 'abcd', 'ab0cd', 'ab, then cd on a new line'], answer: 0, explain: '\\0 is the zero byte, which ends the string, so printf never sees cd or the \\n. gcc warns "embedded \'\\0\' in format".' },
    ],
    practical: { task: 'What escape sequence do you write in a string to print one backslash?', accept: ['\\\\'], hint: 'A single backslash starts an escape sequence.', explain: 'Two backslashes, \\\\, stand for one backslash character.' },
  }),
];
