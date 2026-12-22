import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

// m6-misc-headers split into four one-idea lessons: inttypes.h, wchar.h, locale.h, setjmp.h.
export const parts: Lesson[] = [
  L({
    id: 'm6-misc-headers.1', title: 'Integer macros: printing fixed-width types with inttypes.h',
    summary: 'The PRI and SCN macros from <inttypes.h> give the right printf and scanf conversion for each fixed-width integer type, on every platform.',
    prerequisites: ['m3-fixedwidth', 'm3-printf', 'm3-strings', 'm1-text'],
    intro: [
      '`int64_t` is `long` on x86-64 Linux but `long long` on 32-bit Linux and on Windows. No single `%ld` or `%lld` is right everywhere. `<inttypes.h>` fixes this with string macros, the **PRId64, PRIx32, SCNd64…** family, each holding the right length modifier and conversion for one fixed-width type. PRI macros are for printf, SCN macros for scanf.',
      'You glue them in with **string literal concatenation**: adjacent string literals are joined at compile time. `"rx = %" PRId64 "\\n"` becomes `"rx = %ld\\n"` on x86-64 Linux and `"rx = %lld\\n"` where int64_t is long long. **You write the %; the macro supplies the rest.**',
      'The header also includes `<stdint.h>` and adds helpers for the widest signed integer type, **intmax_t / %jd**: `strtoimax` converts text to it, and the `j` length modifier prints it.',
    ],
    terms: [
      { term: 'PRId64, PRIx32, SCNd64…', meaning: 'Macros from <inttypes.h> that expand to the printf/scanf conversion text for a fixed-width type. PRId64 is "ld" on x86-64 Linux.' },
      { term: 'String literal concatenation', meaning: 'Adjacent string literals are joined at compile time: "%" "ld" becomes "%ld".' },
      { term: 'intmax_t / %jd', meaning: 'The widest signed integer type, printed with the j length modifier.' },
    ],
    lab: { id: 'm6-printf', props: { fmt: 'big = %ld, mask = 0x%08x', args: '-9000000000, 4294967040u' }, caption: 'This is the program\'s second format string after the preprocessor expands PRId64 to "ld" and PRIx32 to "x" (their values on x86-64 Linux, printed by the program). Step through it: the l length modifier makes printf fetch a long, plain %x an unsigned int. On 32-bit Linux PRId64 would expand to "lld" instead.' },
    program: { code: `#include <stdio.h>
#include <inttypes.h>

int main(void) {
    int64_t big = -9000000000;
    uint32_t mask = 0xFFFFFF00u;
    uint64_t total = 18446744073709551615u;
    printf("PRId64 expands to \\"%s\\", PRIx32 to \\"%s\\"\\n", PRId64, PRIx32);
    printf("big = %" PRId64 ", mask = 0x%08" PRIx32 "\\n", big, mask);
    printf("total = %" PRIu64 "\\n", total);
    int64_t parsed = 0;
    int got = sscanf("123456789012", "%" SCNd64, &parsed);
    printf("sscanf matched %d item: %" PRId64 "\\n", got, parsed);
    return 0;
}
`, note: 'The first line prints the macros themselves: on x86-64 Linux PRId64 is "ld" and PRIx32 is "x". Every other printf glues a "%" (and a width, as in %08) to a macro, so the compiler sees one ordinary format string. SCNd64 does the same job for sscanf, which stores 123456789012 into the int64_t.' },
    internals: [
      '**Expand.** The PRI macros are plain string literals chosen by the C library to match its own type definitions. On x86-64 glibc `int64_t` is `long`, so PRId64 is "ld"; on 32-bit x86 it is `long long` and the macro is "lld". For the 8-, 16- and 32-bit types the printf macros need no length modifier (PRId32 is "d"), because those arguments are promoted to int or unsigned int. The scanf macros do need one (SCNd16 is "hd"), because scanf stores through a pointer.',
      '**Check.** A conversion that does not match the argument\'s type is undefined behaviour even where the sizes happen to match. -Wall (-Wformat) reports a length-modifier mismatch such as %lld for int64_t, as the debug exercise shows. Details (optional): gcc does not warn about a signedness mismatch such as PRId64 for a uint64_t unless you add -Wformat-signedness.',
    ],
    experiments: [
      'Example 1: `printf("%" PRId64 "\\n", (int64_t)-5);` The three literals "%", "ld" and "\\n" are joined at compile time into "%ld\\n". It prints -5.',
      'Example 2: the program\'s `uint64_t total = 18446744073709551615u;` printed with `"%" PRIu64` shows 18446744073709551615. With `"%" PRId64` it shows -1: the same 64 bits read as signed. gcc -Wall -Wformat=2 does not warn here; -Wformat-signedness does.',
      'Example 3: `intmax_t im = strtoimax("-42", NULL, 10); printf("%jd %jd\\n", im, INTMAX_MAX);` prints `-42 9223372036854775807` on x86-64 Linux, where intmax_t is 64 bits. (Real gcc: the simulator does not know intmax_t.)',
    ],
    debug: {
      brief: 'The counters print correctly on this x86-64 machine, but gcc -Wall reports two warnings, and the same code prints wrong values on some other platforms. Read the warnings.',
      code: `#include <stdio.h>
#include <stdint.h>

int main(void) {
    int64_t rx_bytes = 5000000000;           // more than 32 bits
    uint64_t tx_bytes = 7000000000u;
    printf("rx=%lld tx=%llu\\n", rx_bytes, tx_bytes);   // BUG: wrong length modifier for int64_t
    return 0;
}
`,
      hint: 'What type is int64_t on x86-64 Linux, and what type does %lld expect?',
      rootCause: "int64_t is long on x86-64 Linux, but %lld expects long long and %llu expects unsigned long long. gcc 13.3 warns: format '%lld' expects argument of type 'long long int', but argument 2 has type 'int64_t' {aka 'long int'}. The mismatch is undefined behaviour; it prints the right numbers here only because long and long long are both 64-bit on this ABI. Changing to %ld would just move the bug to 32-bit systems, where int64_t is long long.",
      fix: 'Use the inttypes.h macros: `printf("rx=%" PRId64 " tx=%" PRIu64 "\\n", rx_bytes, tx_bytes);` (and #include <inttypes.h>). They expand to the correct modifier on every platform.',
    },
    quiz: [
      { q: 'What does "%" PRId64 "\\n" become on x86-64 Linux with glibc?', options: ['"%lld\\n"', '"%ld\\n"', '"%d\\n"', '"%I64d\\n"'], answer: 1, explain: 'int64_t is long there, so PRId64 is "ld" (the program prints it), and the literals are joined at compile time.' },
      { q: 'Which macro reads an int64_t with sscanf?', options: ['SCNd64', 'PRId64', 'PRIu64', 'INT64_MAX'], answer: 0, explain: 'SCN macros are for the scanf family, PRI macros for the printf family. INT64_MAX is a value, not a conversion.' },
      { q: 'What does this print?', code: `printf("%" "d" "\\n", 5);`, options: ['5', '%d', 'd5', 'It does not compile'], answer: 0, explain: 'The three literals are joined into "%d\\n" before printf ever sees them, so it prints 5. That is exactly how the PRI macros are used.' },
      { q: 'Which length modifier prints an intmax_t?', options: ['j', 'l', 'z', 'll'], answer: 0, explain: 'j is for intmax_t and uintmax_t (%jd, %ju). z is for size_t; l and ll are for long and long long.' },
    ],
    practical: { task: 'What does PRId64 expand to on x86-64 Linux, as the program prints it?', accept: ['ld', '"ld"', '%ld'], hint: 'Look at the first line of output.', explain: 'int64_t is long on x86-64 Linux, so PRId64 is the string "ld".' },
  }),

  L({
    id: 'm6-misc-headers.2', title: 'Wide characters: wchar_t and L"…"',
    summary: 'A wchar_t holds one whole character code, so a wide string has one element per character. UTF-8 char text may use several bytes per character.',
    prerequisites: ['m6-misc-headers.1'],
    intro: [
      'Ordinary `char` text on Linux is usually **UTF-8**, so it is a **multibyte string**: one character may take several bytes. In "caf\\u00e9", c, a and f take one byte each, but é takes two, C3 A9. So `strlen` counts **bytes**, 5, not characters.',
      '`<wchar.h>` handles text as **wide characters**. A wchar_t holds one whole character code: 4 bytes on Linux (UTF-32), 2 bytes (UTF-16) on Windows. **One wchar_t, one character.** A **wide string, L"…"**, is an array of wchar_t with one element per character, ending with L\'\\0\'. `wcslen(L"caf\\u00e9")` counts characters: 4.',
      'Each character has a **code point**, its Unicode number: U+00E9 for é. The escape `\\u00e9` is a **universal character name**: it names that code point, so the source file can stay plain ASCII. In a "…" literal gcc stores it as UTF-8 bytes; in an L"…" literal, as one wchar_t with the value 0xE9.',
    ],
    terms: [
      { term: 'Multibyte string', meaning: 'char text where one character may occupy several bytes (UTF-8).' },
      { term: 'wchar_t', meaning: 'An integer type that can hold any character code of the supported locales; 32 bits on Linux.' },
      { term: 'Wide string, L"…"', meaning: 'An array of wchar_t, one element per character, ending with L\'\\0\'.' },
      { term: 'Code point', meaning: 'The number Unicode gives a character, written U+00E9 for é.' },
      { term: 'Universal character name', meaning: 'An escape such as \\u00e9 that names a character by its code point.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <string.h>
#include <wchar.h>

int main(void) {
    const char *utf8 = "caf\\u00e9";       // multibyte: e-acute is 2 bytes in UTF-8
    const wchar_t *wide = L"caf\\u00e9";   // wide: one wchar_t per character
    printf("sizeof(wchar_t) = %zu\\n", sizeof(wchar_t));
    printf("strlen(utf8) = %zu bytes\\n", strlen(utf8));
    printf("wcslen(wide) = %zu characters\\n", wcslen(wide));
    printf("sizeof L\\"caf\\\\u00e9\\" = %zu bytes\\n", sizeof L"caf\\u00e9");
    printf("bytes of utf8:");
    for (size_t i = 0; utf8[i] != '\\0'; i++) printf(" %02X", (unsigned)(unsigned char)utf8[i]);
    printf("\\nwide[3] = U+%04X\\n", (unsigned)wide[3]);
    return 0;
}
`, note: 'Runs for real (the simulator does not model wide characters). The same word is stored twice: as UTF-8 bytes in a char string (5 bytes: 63 61 66 C3 A9) and as a wide string (4 wchar_t). sizeof the wide literal is 20 bytes: 5 elements, counting the terminating L\'\\0\', times 4 bytes each. wide[3] holds the code point of é, U+00E9.' },
    internals: [
      '**Encode.** On x86-64 Linux, wchar_t is a 32-bit int, and glibc stores Unicode code points in it (it defines `__STDC_ISO_10646__` to say so). gcc encodes "…" literals in UTF-8 and L"…" literals in UTF-32 by default; the -fexec-charset and -fwide-exec-charset options change that.',
      '**Output.** Wide and byte output must not be mixed on one stream. A FILE gets an **orientation** with its first I/O operation, and once printf has made stdout byte-oriented, wprintf on it fails (with gcc 13.3 and glibc 2.39, wprintf printed nothing and returned -1). Most Linux programs therefore keep UTF-8 in char strings and convert to wide characters only where they must count or classify characters.',
    ],
    experiments: [
      'Example 1: `sizeof L"caf\\u00e9"` is 20. Four characters plus the terminating L\'\\0\' make 5 wchar_t elements of 4 bytes each.',
      'Example 2: `strlen("caf\\u00e9")` is 5. c, a, f are one byte each, and é is the two bytes C3 A9 in UTF-8. strlen counts bytes up to the terminating 0.',
      'Example 3: `const wchar_t *w = L"caf\\u00e9";` then `(unsigned)w[3]` is 0xE9 = 233: the code point of é, held in one element.',
      'Add `printf("%zu\\n", wcslen(L"\\u20ac5"));` (U+20AC is the euro sign, three bytes in UTF-8). It prints 2: two wide characters.',
    ],
    debug: {
      brief: 'The program should report that "café" has 4 characters, but it prints `characters: 5`.',
      code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const char *name = "caf\\xC3\\xA9";     // "cafe" with an accented e, as UTF-8 bytes
    printf("characters: %zu\\n", strlen(name));
    return 0;
}
`,
      hint: 'What does strlen count: characters or bytes? How many bytes is é in UTF-8?',
      rootCause: 'strlen counts bytes up to the terminating 0. The string is UTF-8, where é is the two bytes C3 A9, so there are 5 bytes for 4 characters.',
      fix: 'Count characters, not bytes: keep the text as a wide string, `const wchar_t *name = L"caf\\u00e9";`, and use `wcslen(name)` (4). Text that arrives as UTF-8 bytes has to be decoded first, which needs a UTF-8 locale.',
    },
    quiz: [
      { q: 'What is sizeof(wchar_t) on x86-64 Linux?', options: ['4', '2', '1', '8'], answer: 0, explain: 'glibc uses a 32-bit wchar_t holding UTF-32 code points. On Windows it is 2 bytes (UTF-16).' },
      { q: 'With gcc on Linux, what is strlen("caf\\u00e9")?', options: ['5', '4', '8', '20'], answer: 0, explain: 'The literal is stored as UTF-8: c, a, f plus the two bytes of é. strlen counts bytes.' },
      { q: 'What is wcslen(L"caf\\u00e9")?', options: ['4', '5', '16', '20'], answer: 0, explain: 'A wide string has one wchar_t per character, so wcslen counts 4 characters.' },
      { q: 'What is sizeof L"abc" on x86-64 Linux?', options: ['16', '4', '3', '12'], answer: 0, explain: 'Three characters plus L\'\\0\' make 4 elements of 4 bytes each: 16 bytes.' },
    ],
    practical: { task: 'What is sizeof(wchar_t) in bytes on x86-64 Linux, as printed by the program?', accept: ['4', 'four'], hint: 'See the first line of output.', explain: 'glibc uses 32-bit wchar_t holding UTF-32 code points. On Windows it is 2 bytes (UTF-16), one reason wide-character code is hard to make portable.' },
  }),

  L({
    id: 'm6-misc-headers.3', title: 'Locale: setlocale and multibyte conversion',
    summary: 'A program starts in the "C" locale. setlocale selects another, which changes how bytes decode into characters and how numbers are written.',
    prerequisites: ['m6-misc-headers.2'],
    intro: [
      'A **locale** is a rulebook for a language and region: which bytes form a character (the multibyte encoding), which characters are letters, the decimal point, currency, date names and sort order. Each **locale category** covers one part: LC_CTYPE for characters, LC_NUMERIC for the decimal point, and so on; LC_ALL means all. `<locale.h>` provides `setlocale(category, name)` to choose.',
      '**Every program starts in the "C" locale.** `setlocale(LC_ALL, NULL)` only asks for the current name. `setlocale(LC_ALL, "")` adopts the user\'s environment (the LANG and LC_* variables). `setlocale(LC_ALL, "C.UTF-8")` asks for a specific locale; if it is not installed, it returns NULL and changes nothing.',
      'mbstowcs(dst, src, n), from `<stdlib.h>`, decodes a multibyte string into wide characters with the current locale\'s encoding. It returns how many it produced, or `(size_t)-1` on an invalid byte sequence. glibc\'s "C" locale treats bytes from 0x80 upwards as invalid, so UTF-8 text decodes only after switching to a UTF-8 locale.',
    ],
    terms: [
      { term: 'Locale', meaning: 'The language- and region-dependent rules a program uses for characters, numbers, money, dates and sorting.' },
      { term: '"C" locale', meaning: 'The minimal locale every program starts in: ASCII characters, "." as decimal point.' },
      { term: 'Locale category', meaning: 'Part of the locale: LC_CTYPE (characters), LC_NUMERIC (decimal point), LC_TIME, LC_COLLATE, LC_MONETARY; LC_ALL means all.' },
      { term: 'mbstowcs', meaning: 'Converts a multibyte string to a wide string using the current locale. Returns the count, or (size_t)-1 on an invalid sequence.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdlib.h>
#include <locale.h>

int main(void) {
    const char *utf8 = "caf\\xC3\\xA9";          // "café" as UTF-8 bytes
    wchar_t wide[16];
    printf("startup locale: %s\\n", setlocale(LC_ALL, NULL));
    size_t nw = mbstowcs(wide, utf8, 16);       // decode using the current locale
    printf("in \\"C\\": mbstowcs returned %s\\n", nw == (size_t)-1 ? "(size_t)-1, an error" : "a count");

    const char *loc = setlocale(LC_ALL, "C.UTF-8");
    printf("setlocale(LC_ALL, \\"C.UTF-8\\") -> %s\\n", loc ? loc : "NULL (not available)");
    nw = mbstowcs(wide, utf8, 16);
    if (nw != (size_t)-1) printf("in C.UTF-8: %zu wide characters, wide[3] = U+%04X\\n", nw, (unsigned)wide[3]);
    printf("decimal point: \\"%s\\"\\n", localeconv()->decimal_point);
    return 0;
}
`, note: 'Runs for real (the simulator has no locales). In the "C" locale mbstowcs rejects the bytes C3 A9. After setlocale(LC_ALL, "C.UTF-8") succeeds (glibc has C.UTF-8 built in since 2.35), the same call decodes 4 characters and wide[3] is U+00E9. C.UTF-8 keeps "." as the decimal point.' },
    internals: [
      '**Global state.** `setlocale` changes the whole process. A changed LC_NUMERIC affects printf, scanf and strtod: in a German locale such as de_DE.UTF-8, `printf("%.1f", 1.5)` prints "1,5", which breaks configuration files and network protocols that expect ".". So libraries must not call setlocale themselves, and programs that need locale-independent numbers keep LC_NUMERIC at "C" (for example with `setlocale(LC_CTYPE, "")` instead of LC_ALL).',
      '**System.** Which named locales exist depends on the system: `locale -a` lists them, and a minimal container may have only C, POSIX and C.UTF-8. On glibc 2.39, mbstowcs in the "C" locale fails on the byte C3 and sets errno to EILSEQ, one of the three error codes ISO C defines.',
    ],
    experiments: [
      'Example 1: `printf("%s\\n", setlocale(LC_ALL, NULL));` as the first line of main prints C. NULL as the name means "just tell me"; every program starts in "C".',
      'Example 2: in the "C" locale, `mbstowcs(wide, "caf\\xC3\\xA9", 16)` returns (size_t)-1 and errno is EILSEQ. After `setlocale(LC_ALL, "C.UTF-8")` the same call returns 4.',
      'Example 3: `localeconv()->decimal_point` is "." in "C" and in C.UTF-8. In a locale such as de_DE.UTF-8, where installed, it is "," and `printf("%.1f", 1.5)` prints 1,5.',
      'Change the setlocale argument to a locale that is not installed, such as "xx_XX.UTF-8". setlocale returns NULL, the program stays in "C", and the second mbstowcs fails too, so its line is not printed.',
    ],
    debug: {
      brief: 'A tool calls `setlocale(LC_ALL, "")` at start-up so that it can handle UTF-8 file names. It also saves its settings with `fprintf(f, "ratio=%.2f\\n", ratio);` and reads them back with strtod. On a German user\'s machine the saved file says ratio=0,75, and other programs that read it reject the line.',
      hint: 'Which locale category controls the decimal point, and did the tool mean to change it?',
      rootCause: 'setlocale(LC_ALL, "") adopted every category from the environment, including LC_NUMERIC. In a German locale the decimal point is ",", so fprintf writes 0,75; programs that expect "." cannot parse it.',
      fix: 'Change only what you need: `setlocale(LC_CTYPE, "");` for character handling, leaving LC_NUMERIC at "C". Or switch LC_NUMERIC back with `setlocale(LC_NUMERIC, "C");` before writing machine-readable numbers.',
    },
    quiz: [
      { q: 'A program starts. Which locale is in effect before it calls setlocale?', options: ['The one in the LANG environment variable', '"C"', '"C.UTF-8"', 'None: locale functions fail until setlocale is called'], answer: 1, explain: 'C17 7.11.1.1: at program startup the equivalent of setlocale(LC_ALL, "C") is executed. Only setlocale(LC_ALL, "") adopts the environment.' },
      { q: 'setlocale(LC_ALL, "de_DE.UTF-8") returns NULL. What does that mean?', options: ['The locale is not available, and the current locale is unchanged', 'The locale was set, and NULL means success', 'The program is now in no locale at all', 'The call will succeed on the next try'], answer: 0, explain: 'NULL means the request could not be honoured. Nothing changed, so the program is still in its previous locale.' },
      { q: 'On glibc, in the "C" locale, what does mbstowcs return for the UTF-8 bytes 63 61 66 C3 A9?', options: ['(size_t)-1', '4', '5', '0'], answer: 0, explain: 'glibc\'s "C" locale accepts only bytes below 0x80, so C3 is an invalid sequence: (size_t)-1, with errno = EILSEQ. The program shows it.' },
      { q: 'Which locale category decides the decimal point printf uses?', options: ['LC_NUMERIC', 'LC_CTYPE', 'LC_MONETARY', 'LC_TIME'], answer: 0, explain: 'LC_NUMERIC controls the decimal point for printf, scanf and strtod. LC_MONETARY covers money formatting reported by localeconv, which printf does not use.' },
    ],
    practical: { task: 'In C.UTF-8, how many wide characters does mbstowcs produce for "café", as the program prints it?', accept: ['4', 'four'], hint: 'Look at the line starting with "in C.UTF-8".', explain: 'c, a, f and é: C3 A9 together decode to one character, U+00E9.' },
  }),

  L({
    id: 'm6-misc-headers.4', title: 'Nonlocal jumps: setjmp and longjmp',
    summary: 'setjmp saves a point in the program and returns 0. longjmp jumps back there from deep inside nested calls, and setjmp returns again with a nonzero value.',
    prerequisites: ['m6-misc-headers.3'],
    intro: [
      '`<setjmp.h>` provides a **non-local jump**: a transfer of control across function calls. Think of a bookmark. `setjmp(env)` saves the current execution context in a jmp_buf and returns 0. Later, possibly deep in nested calls, `longjmp(env, val)` restores that context.',
      '**setjmp / longjmp: setjmp returns twice.** First with 0, then again after the longjmp, now with val (never 0). The functions in between never return normally; they are abandoned. That makes the pair C\'s closest thing to throwing an exception, used for error recovery in parsers, interpreters (Lua) and libraries such as libpng.',
      'Typical shape: `if (setjmp(env) == 0) { /* normal work, which may call longjmp */ } else { /* we got here via longjmp */ }`. The first time through, the if branch runs; after a longjmp, the else branch does.',
    ],
    terms: [
      { term: 'Non-local jump', meaning: 'A transfer of control across function calls, skipping the normal returns of every function in between.' },
      { term: 'jmp_buf', meaning: 'An array type holding a saved execution context (200 bytes on x86-64 glibc).' },
      { term: 'setjmp / longjmp', meaning: 'Save the context / jump back to it, making setjmp return again with a nonzero value.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <setjmp.h>

static jmp_buf on_error;             // where to jump back to when parsing fails
static char bad_char;                // which character caused the failure

static int parse_digit(char c) {
    if (c < '0' || c > '9') { bad_char = c; longjmp(on_error, 1); }   // never returns
    return c - '0';
}
static int parse_number(const char *s) {
    int v = 0;
    for (; *s != '\\0'; s++) v = v * 10 + parse_digit(*s);
    return v;
}

int main(void) {
    const char *inputs[] = {"2024", "12x4"};
    for (int i = 0; i < 2; i++)
        if (setjmp(on_error) == 0)   // 0 the first time; 1 when longjmp lands here
            printf("parse(\\"%s\\") = %d\\n", inputs[i], parse_number(inputs[i]));
        else
            printf("parse(\\"%s\\") failed at '%c': longjmp came back here\\n", inputs[i], bad_char);
    return 0;
}
`, note: 'Runs for real (the simulator does not support setjmp). "2024" parses normally, so setjmp returns only once, with 0. For "12x4", parse_digit sees x and calls longjmp: parse_digit and parse_number never return, and control lands back on the setjmp line in main, which now returns 1. The failing character travels in the global bad_char.' },
    internals: [
      '**Save.** On x86-64, setjmp stores the callee-saved registers (rbx, rbp, r12–r15), the stack pointer and the return address into the jmp_buf. glibc also scrambles the saved stack and instruction pointers ("pointer mangling") to make a corrupted jmp_buf harder to exploit.',
      '**Jump.** longjmp reloads them and returns into setjmp\'s caller. Nothing between is unwound: skipped functions never return, their cleanup code never runs, and memory they allocated leaks unless you track it.',
      '**Where setjmp may appear.** C17 7.13 allows setjmp only in a few contexts: the whole controlling expression of an if/switch/loop, one operand of a comparison with an integer constant in such an expression, the operand of `!`, or a whole expression statement. `int r = setjmp(env);` is therefore not allowed (gcc accepts it without a warning, but the standard gives it no meaning). That is why the program tests `if (setjmp(on_error) == 0)` and passes the bad character in a global.',
      '**Afterwards.** Two more rules: longjmp to a function that has already returned is undefined, and a non-volatile local variable of the function containing setjmp that is changed between setjmp and longjmp has an indeterminate value afterwards (it may have been kept in a register). Declare such variables volatile.',
    ],
    experiments: [
      'Example 1: with the input "2024", setjmp returns 0, parse_number returns 2024, and the program prints parse("2024") = 2024. setjmp returned only once.',
      'Example 2: with "12x4", parse_digit(\'x\') calls longjmp(on_error, 1). setjmp in main returns a second time, with 1, so the else branch prints parse("12x4") failed at \'x\'. parse_number\'s loop never finishes and returns nothing.',
      'Example 3: `longjmp(env, 0)` cannot make setjmp return 0, because 0 means "first time". setjmp returns 1 instead.',
      'Make parse_digit print each digit before returning it. With "12x4" the output shows 1 and 2, then the jump: no line for 4.',
    ],
    debug: {
      brief: 'A library sets its recovery point in a helper: `static jmp_buf env; void set_recovery(void) { if (setjmp(env) != 0) puts("recovered"); }`. main calls set_recovery() once at start-up, and later error paths call longjmp(env, 1). A reviewer says every one of those longjmp calls is undefined behaviour.',
      hint: 'When longjmp is called, is the function that called setjmp still running?',
      rootCause: 'longjmp restores the stack frame of the function that called setjmp. set_recovery has already returned, so its frame no longer exists and may have been reused by other calls. Jumping back into it is undefined: in practice the program may crash or run with corrupted data.',
      fix: 'Call setjmp in a function that is still active when longjmp happens, normally the outer function that contains the work: `if (setjmp(env) == 0) run(); else puts("recovered");` directly in main.',
    },
    quiz: [
      { q: 'What does setjmp return the first time it is called?', options: ['0', '1', '-1', 'The address of the jmp_buf'], answer: 0, explain: 'A direct call returns 0. It returns nonzero only when control comes back through longjmp.' },
      { q: 'longjmp(env, 0) is called. What does the matching setjmp return?', options: ['0', '1', '-1', 'It never returns'], answer: 1, explain: 'setjmp returning 0 means "first time", so longjmp with 0 is turned into 1. Any nonzero value is passed through unchanged.' },
      { q: 'f calls g, g calls h, and h calls longjmp to a setjmp in f. What happens to g and h?', options: ['They never return; any cleanup code after the calls in them does not run', 'They return normally first, then the jump happens', 'Their local variables are copied into f', 'The program aborts'], answer: 0, explain: 'longjmp restores f\'s saved context directly. The frames of g and h are abandoned without returning, so their cleanup never runs.' },
      { q: 'A non-volatile local variable of main is changed after setjmp and before the longjmp back to it. What is its value after the jump?', options: ['Indeterminate', 'Always the new value', 'Always the value it had at setjmp', '0'], answer: 0, explain: 'C17 7.13.2.1: such a variable has an indeterminate value; it may have lived in a register that longjmp restored. Declare it volatile.' },
    ],
    practical: { task: 'Change the input "12x4" to "12-4" and run. What character does the second line say parsing failed at?', accept: ['-', "'-'", 'minus', 'the minus sign', 'hyphen'], hint: 'parse_digit stops at the first byte that is not 0–9.', explain: 'The second line is parse("12-4") failed at \'-\': longjmp came back here.' },
  }),
];
