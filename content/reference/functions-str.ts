import type { RefEntry } from './types';

// <string.h>, <ctype.h>, <math.h> and a few small headers (<assert.h>, <stddef.h>, <errno.h>, <time.h>).

const S = '<string.h>';
const C = '<ctype.h>';
const M = '<math.h>';
const O = 'Other headers';
const LM = ['-lm'];

export const ENTRIES: RefEntry[] = [
  // ───────────────────────────── <string.h> ─────────────────────────────
  {
    id: 'fn-strlen', name: 'strlen', cat: 'function', group: S, header: '<string.h>',
    syntax: 'size_t strlen(const char *s);',
    summary: 'Returns the number of characters in a string, not counting the terminating \'\\0\'.',
    explain: [
      'A C string is just bytes in memory ending at the first `\'\\0\'`. C keeps no length anywhere, so `strlen` has to **walk the bytes** from `s` until it finds the zero and return how many it passed. That makes it **O(n)**: calling it in a loop condition such as `for (i = 0; i < strlen(s); i++)` turns a linear loop into a quadratic one.',
      'The result is a `size_t` (unsigned, 64 bits on x86-64 Linux), so print it with `%zu`. It counts **bytes**, not characters: a UTF-8 string like `"é"` has length 2.',
      'glibc does not loop one byte at a time. Its x86-64 implementation loads 16, 32 or 64 bytes at once into SSE2/AVX2/AVX-512 registers, compares them all against zero in one instruction and uses a bit scan to find the first match. It carefully aligns the loads so it never touches a page the string does not reach.',
      '`strlen` is not `sizeof`: `sizeof` of an array is the size of the whole buffer, fixed at compile time; `strlen` is the length of the text currently in it.',
    ],
    examples: [
      {
        title: 'strlen versus sizeof',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char buf[32] = "hello";
    const char *utf8 = "caf\\xc3\\xa9";   /* "café" in UTF-8 */
    printf("strlen(buf) = %zu\\n", strlen(buf));
    printf("sizeof buf  = %zu\\n", sizeof buf);
    printf("strlen(\\"\\") = %zu\\n", strlen(""));
    printf("utf8 bytes  = %zu\\n", strlen(utf8));
    return 0;
}
`,
        output: 'strlen(buf) = 5\nsizeof buf  = 32\nstrlen("") = 0\nutf8 bytes  = 5\n',
        note: 'sizeof is the buffer, strlen is the text. "café" is 4 characters but 5 bytes.',
      },
      {
        title: 'Trim trailing whitespace',
        code: `#include <stdio.h>
#include <string.h>
#include <ctype.h>

static void rtrim(char *s) {
    size_t n = strlen(s);           /* compute once, not per iteration */
    while (n > 0 && isspace((unsigned char)s[n - 1]))
        s[--n] = '\\0';
}

int main(void) {
    char line[] = "eth0  \\t\\n";
    rtrim(line);
    printf("[%s] len=%zu\\n", line, strlen(line));
    return 0;
}
`,
        output: '[eth0] len=4\n',
        note: 'Checking n > 0 before s[n - 1] avoids reading before the buffer when the string is empty or all spaces.',
      },
      {
        title: 'Embedded zeros and the unsigned length',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char data[] = "ab\\0cd";
    const char *empty = "";
    printf("sizeof data    = %zu\\n", sizeof data);
    printf("strlen(data)   = %zu\\n", strlen(data));
    size_t last = strlen(empty) - 1;
    printf("strlen(\\"\\") - 1 = %zu\\n", last);
    printf("safe check     : %s\\n", strlen(empty) > 0 ? "has a last char" : "empty");
    return 0;
}
`,
        output: 'sizeof data    = 6\nstrlen(data)   = 2\nstrlen("") - 1 = 18446744073709551615\nsafe check     : empty\n',
        note: 'strlen stops at the first \'\\0\', even inside the array. Its result is unsigned, so strlen("") - 1 wraps to SIZE_MAX instead of -1.',
      },
    ],
    behavior: [
      'Returns the count of bytes before the first \'\\0\'; never fails and has no error value.',
      'O(n): it reads every byte of the string each time it is called.',
      'Undefined behavior if `s` is NULL or the bytes are not terminated: it keeps reading past the end until it happens to find a zero or crashes on an unmapped page.',
      'glibc on x86-64 uses SIMD (SSE2/AVX2/EVEX) to test 16–64 bytes per instruction, chosen at load time by IFUNC.',
      'Return type is `size_t`; `strlen(s) - 1` on an empty string wraps to `SIZE_MAX`, not -1.',
    ],
    mistakes: [
      'Calling `strlen` in a loop condition, making the loop O(n²). Compute the length once into a variable.',
      'Using `sizeof p` on a `char *` to get a string\'s length (gives 8). Use `strlen(p)` for the text, `sizeof` only on true arrays for the buffer size.',
      'Allocating `malloc(strlen(s))` for a copy. Add 1 for the terminator: `malloc(strlen(s) + 1)`.',
      'Writing `if (strlen(s) - 1 >= 0)`: the subtraction is unsigned and always true. Compare `strlen(s) > 0` instead.',
    ],
    related: ['fn-strcpy', 'fn-memchr', 'fn-strdup'],
    lessons: ['m6-string', 'm3-strings'],
    aliases: ['string length', 'length of string', 'size_t'],
  },
  {
    id: 'fn-strcpy', name: 'strcpy', cat: 'function', group: S, header: '<string.h>',
    syntax: 'char *strcpy(char *restrict dest, const char *restrict src);',
    summary: 'Copies the string src, including its \'\\0\', into dest and returns dest.',
    explain: [
      '`strcpy` copies bytes from `src` to `dest` up to and including the terminating zero. It has **no idea how big `dest` is**: if `src` is longer than the buffer, it writes past the end. This is the classic buffer overflow behind decades of security bugs.',
      'Only use `strcpy` when you have just proven the source fits, e.g. after checking `strlen(src) < sizeof dest`. For copying into a fixed-size buffer the safest standard tool is `snprintf(dest, sizeof dest, "%s", src)`, which always terminates and tells you how long the full string would have been, so you can detect truncation.',
      'The `restrict` qualifiers mean the buffers must not overlap; copying a string onto a part of itself is undefined. Use `memmove` for that.',
    ],
    examples: [
      {
        title: 'Copy after checking the size, or use snprintf',
        code: `#include <stdio.h>
#include <string.h>

static void set_name(char *name, size_t size, const char *src) {
    if (strlen(src) < size)
        strcpy(name, src);
    else
        printf("too long for strcpy\\n");

    int need = snprintf(name, size, "%s", src);
    printf("name=%s need=%d truncated=%s\\n", name, need,
           need >= (int)size ? "yes" : "no");
}

int main(void) {
    char name[8];
    set_name(name, sizeof name, "Ethernet0");   /* 9 chars + '\\0' */
    set_name(name, sizeof name, "Eth8");
    return 0;
}
`,
        output: 'too long for strcpy\nname=Etherne need=9 truncated=yes\nname=Eth8 need=4 truncated=no\n',
        note: 'snprintf wrote 7 characters plus the terminator and returned 9, the length it wanted to write.',
      },
      {
        title: 'Copy into a buffer that is big enough',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char dst[16];
    const char *src = "Vlan100";
    char *r = strcpy(dst, src);
    printf("dst = %s\\n", dst);
    printf("bytes written = %zu\\n", strlen(src) + 1);
    printf("returns dest  = %s\\n", r == dst ? "yes" : "no");
    return 0;
}
`,
        output: 'dst = Vlan100\nbytes written = 8\nreturns dest  = yes\n',
        note: 'strcpy copies the terminator too and returns dest, so 8 bytes were written for the 7-character string.',
      },
      {
        title: 'Overlapping copy: strip leading spaces with memmove',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char s[] = "    indented";
    size_t skip = strspn(s, " ");
    /* strcpy(s, s + skip) would be undefined: the two ranges overlap */
    memmove(s, s + skip, strlen(s + skip) + 1);
    printf("[%s] len=%zu\\n", s, strlen(s));
    return 0;
}
`,
        output: '[indented] len=8\n',
        note: 'strcpy(s, s + skip) looks natural but the source and destination overlap, which is undefined for strcpy. memmove with strlen + 1 moves the terminator too.',
      },
    ],
    behavior: [
      'Returns `dest` (rarely useful; it does not tell you how many bytes were written).',
      'Copies `strlen(src) + 1` bytes, terminator included.',
      'Undefined behavior if `dest` is too small (buffer overflow), if `src` is not terminated, or if the two regions overlap.',
      'gcc with `-D_FORTIFY_SOURCE=2 -O2` replaces it with `__strcpy_chk` which aborts on overflow when the destination size is known.',
    ],
    mistakes: [
      'Copying user input with `strcpy(buf, input)`. Check the length first or use `snprintf(buf, sizeof buf, "%s", input)`.',
      'Forgetting room for the terminator: a 5-letter word needs a 6-byte buffer.',
      'Copying into an uninitialized pointer (`char *p; strcpy(p, "x");`). Point it at an array or malloc\'d memory first.',
    ],
    related: ['fn-strncpy', 'fn-strcat', 'fn-strlen', 'fn-memmove', 'fn-strdup'],
    lessons: ['m6-string', 'm3-strings'],
    aliases: ['string copy', 'buffer overflow', 'stpcpy'],
  },
  {
    id: 'fn-strncpy', name: 'strncpy', cat: 'function', group: S, header: '<string.h>',
    syntax: 'char *strncpy(char *restrict dest, const char *restrict src, size_t n);',
    summary: 'Copies at most n bytes from src into dest, padding with zeros, and does not terminate dest if src is n bytes or longer.',
    explain: [
      '`strncpy` was designed for **fixed-width, zero-padded fields** (like the 14-byte file names in early Unix directory entries), not as a "safe strcpy". It writes **exactly n bytes** every time:',
      '```\nif strlen(src) < n : copy src, then fill the rest of dest with \'\\0\'\nif strlen(src) >= n: copy the first n bytes, NO terminator at all\n```',
      'So after `strncpy(buf, src, sizeof buf)` with a long `src`, `buf` is **not a string** and printing it reads past the end. And with a short `src` into a big buffer it wastes time zero-filling the whole thing.',
      'If you want a bounded copy that always terminates, use `snprintf(dest, sizeof dest, "%s", src)`. If you must use `strncpy`, copy `sizeof dest - 1` bytes and set the last byte to `\'\\0\'` yourself.',
    ],
    examples: [
      {
        title: 'Zero padding, and terminating by hand',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char field[8];
    memset(field, 'X', sizeof field);
    strncpy(field, "ab", sizeof field);     /* short source: zero-padded */
    for (size_t i = 0; i < sizeof field; i++)
        printf("%d ", field[i]);
    printf("\\n");

    char name[6];
    const char *src = "Vlan1000";
    strncpy(name, src, sizeof name - 1);    /* long source: no '\\0' copied */
    name[sizeof name - 1] = '\\0';           /* so add it yourself */
    printf("%s\\n", name);
    return 0;
}
`,
        output: '97 98 0 0 0 0 0 0 \nVlan1\n',
        note: 'All 8 bytes were written. The second copy would have left name without a terminator if the last line were missing.',
      },
      {
        title: 'Fixed-width record fields',
        code: `#include <stdio.h>
#include <string.h>

struct rec {
    char tag[4] __attribute__((nonstring));   /* fixed-width, not a C string */
    int id;
};

int main(void) {
    struct rec r[2] = { { .id = 1 }, { .id = 2 } };
    strncpy(r[0].tag, "ab", sizeof r[0].tag);      /* "ab\\0\\0" */
    strncpy(r[1].tag, "WXYZ", sizeof r[1].tag);    /* all 4 bytes, no '\\0' */
    for (int i = 0; i < 2; i++)
        printf("%d [%.*s]\\n", r[i].id, (int)sizeof r[i].tag, r[i].tag);
    return 0;
}
`,
        output: '1 [ab]\n2 [WXYZ]\n',
        note: 'A field that is filled completely has no \'\\0\', so print it with %.*s and an explicit width rather than %s. The GCC nonstring attribute documents this and silences -Wstringop-truncation.',
      },
      {
        title: 'Detect truncation by checking the last byte',
        code: `#include <stdio.h>
#include <string.h>

static int copy_name(char *dst, size_t size, const char *src) {
    strncpy(dst, src, size);
    if (dst[size - 1] != '\\0') {        /* source filled the whole buffer */
        dst[size - 1] = '\\0';
        return -1;
    }
    return 0;
}

int main(void) {
    char name[8];
    const char *in[] = { "Eth0", "Ethernet48" };
    for (int i = 0; i < 2; i++) {
        int rc = copy_name(name, sizeof name, in[i]);
        printf("%-10s -> %-7s %s\\n", in[i], name, rc ? "truncated" : "ok");
    }
    return 0;
}
`,
        output: 'Eth0       -> Eth0    ok\nEthernet48 -> Etherne truncated\n',
        note: 'strncpy never reports truncation. If the last byte of the buffer is not \'\\0\' after the copy, the source did not fit.',
      },
    ],
    behavior: [
      'Always writes exactly `n` bytes to `dest`.',
      'If `strlen(src) < n`, the remainder is filled with \'\\0\'.',
      'If `strlen(src) >= n`, `dest` is **not** terminated.',
      'Returns `dest`. Undefined if the regions overlap or `dest` has fewer than `n` bytes.',
      'gcc may warn with `-Wstringop-truncation` when it can see the copy will cut the string without a terminator.',
    ],
    mistakes: [
      '`strncpy(buf, src, sizeof buf); printf("%s", buf);` with a long `src` reads past `buf`. Use `sizeof buf - 1` and set `buf[sizeof buf - 1] = \'\\0\'`, or use `snprintf`.',
      'Passing `strlen(src)` as `n`: that never copies the terminator. Pass the destination size.',
      'Using `strncpy` into a large buffer in a hot loop; the zero padding costs time. Prefer `snprintf` or `memcpy` with a known length.',
    ],
    related: ['fn-strcpy', 'fn-memcpy', 'fn-strcat'],
    lessons: ['m6-string'],
    aliases: ['bounded copy', 'strlcpy', 'safe string copy', 'zero padding'],
  },
  {
    id: 'fn-strcat', name: 'strcat', cat: 'function', group: S, header: '<string.h>',
    syntax: 'char *strcat(char *restrict dest, const char *restrict src);\nchar *strncat(char *restrict dest, const char *restrict src, size_t n);',
    summary: 'Appends src to the end of the string in dest; strncat appends at most n characters and always adds a terminator.',
    explain: [
      '`strcat` first scans `dest` to find its `\'\\0\'` (an O(len) walk, like `strlen`), then copies `src` there including the terminator. `dest` must already be a valid string and must have room for both.',
      '`strncat(dest, src, n)` copies at most `n` characters of `src` **and then always adds a `\'\\0\'`**, so it may write `n + 1` bytes. Unlike `strncpy` it does terminate, but `n` is the number of characters to append, not the size of the buffer. The correct bound is `sizeof dest - strlen(dest) - 1`.',
      'Repeated `strcat` calls in a loop are quadratic ("Schlemiel the painter"): each call rescans everything appended so far. Keep a pointer or offset to the end instead, or build with `snprintf` and its return value.',
    ],
    examples: [
      {
        title: 'Build a path, with strncat respecting the buffer',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char path[16] = "/sys/class";
    strcat(path, "/net");
    printf("%s (%zu)\\n", path, strlen(path));

    strncat(path, "/Ethernet0", sizeof path - strlen(path) - 1);
    printf("%s (%zu)\\n", path, strlen(path));
    return 0;
}
`,
        output: '/sys/class/net (14)\n/sys/class/net/ (15)\n',
        note: 'Only one byte was left before the terminator, so strncat appended just "/" and stopped.',
      },
      {
        title: 'Append to an initialized buffer',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char greeting[32] = "hello";
    strcat(greeting, ", ");
    strcat(greeting, "world");
    printf("%s\\n", greeting);
    printf("used %zu of %zu bytes\\n", strlen(greeting) + 1, sizeof greeting);
    return 0;
}
`,
        output: 'hello, world\nused 13 of 32 bytes\n',
        note: 'strcat looks for the existing \'\\0\' in dest first, so dest must already hold a string (even an empty one).',
      },
      {
        title: 'Join a list without rescanning, and stop when full',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const char *parts[] = { "Ethernet0", "Ethernet4", "Ethernet8" };
    char buf[24] = "";
    size_t len = 0;
    for (int i = 0; i < 3; i++) {
        int n = snprintf(buf + len, sizeof buf - len, "%s%s", i ? "," : "", parts[i]);
        if (n < 0 || (size_t)n >= sizeof buf - len) {
            buf[len] = '\\0';                     /* drop the partial piece */
            printf("no room for %s\\n", parts[i]);
            break;
        }
        len += (size_t)n;
    }
    printf("%s (%zu)\\n", buf, len);
    return 0;
}
`,
        output: 'no room for Ethernet8\nEthernet0,Ethernet4 (19)\n',
        note: 'Each strcat call walks dest from the start, so joining n pieces is O(n²). Keeping the length yourself and using snprintf at the end is linear and catches truncation.',
      },
    ],
    behavior: [
      'Both return `dest`.',
      '`strcat` writes `strlen(src) + 1` bytes starting at `dest + strlen(dest)`.',
      '`strncat` writes at most `n` characters plus one terminator.',
      'Undefined behavior if `dest` is not terminated, too small, or overlaps `src`.',
    ],
    mistakes: [
      'Calling `strcat` on an uninitialized array: it searches garbage for a zero. Initialize with `char buf[N] = "";` or `buf[0] = \'\\0\'`.',
      'Passing `sizeof dest` as the `strncat` limit. Use `sizeof dest - strlen(dest) - 1`.',
      'Appending in a loop with `strcat` (quadratic). Track the end position or use `snprintf(buf + len, sizeof buf - len, ...)`.',
    ],
    related: ['fn-strcpy', 'fn-strncpy', 'fn-strlen'],
    lessons: ['m6-string'],
    aliases: ['strncat', 'append string', 'concatenate'],
  },
  {
    id: 'fn-strcmp', name: 'strcmp', cat: 'function', group: S, header: '<string.h>',
    syntax: 'int strcmp(const char *s1, const char *s2);',
    summary: 'Compares two strings byte by byte and returns a negative, zero or positive int.',
    explain: [
      '`==` on two `char *` compares **addresses**, not text. To compare contents you need `strcmp`, which walks both strings in step until the bytes differ or both end.',
      'The result is **less than zero, zero, or greater than zero**: the sign of the difference between the first differing bytes, compared as `unsigned char`. The standard does **not** promise -1 or 1; glibc often returns the actual difference (such as `\'a\' - \'c\'` = -2) or another value. Always test `< 0`, `== 0`, `> 0`.',
      'The order is by byte value, so it is ASCII order: all uppercase letters sort before lowercase, and `"10"` sorts before `"9"`. It is not a natural or locale-aware ordering (use `strcoll` for locale collation).',
      'Its signature fits `qsort` if you write a small adapter that dereferences the `char **` elements.',
    ],
    examples: [
      {
        title: 'Test the sign, not the value',
        code: `#include <stdio.h>
#include <string.h>

static const char *sign(int r) { return r < 0 ? "<0" : r > 0 ? ">0" : "0"; }

int main(void) {
    printf("abc vs abc : %s\\n", sign(strcmp("abc", "abc")));
    printf("abc vs abd : %s\\n", sign(strcmp("abc", "abd")));
    printf("abc vs ab  : %s\\n", sign(strcmp("abc", "ab")));
    printf("Zebra vs apple: %s\\n", sign(strcmp("Zebra", "apple")));
    printf("10 vs 9    : %s\\n", sign(strcmp("10", "9")));
    return 0;
}
`,
        output: 'abc vs abc : 0\nabc vs abd : <0\nabc vs ab  : >0\nZebra vs apple: <0\n10 vs 9    : <0\n',
        note: '\'Z\' (90) is less than \'a\' (97), and \'1\' is less than \'9\', so byte order is not dictionary or numeric order.',
      },
      {
        title: 'Sorting strings with qsort',
        code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int cmp(const void *a, const void *b) {
    return strcmp(*(const char *const *)a, *(const char *const *)b);
}

int main(void) {
    const char *v[] = { "vlan", "bgp", "acl", "lldp" };
    qsort(v, 4, sizeof v[0], cmp);
    for (int i = 0; i < 4; i++) printf("%s ", v[i]);
    printf("\\n");
    return 0;
}
`,
        output: 'acl bgp lldp vlan \n',
      },
      {
        title: 'fgets keeps the newline',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char line[16];
    if (!fgets(line, sizeof line, stdin)) return 1;
    printf("before strip: %s\\n", strcmp(line, "yes") == 0 ? "match" : "no match");
    line[strcspn(line, "\\n")] = '\\0';
    printf("after strip : %s\\n", strcmp(line, "yes") == 0 ? "match" : "no match");
    return 0;
}
`,
        output: 'before strip: no match\nafter strip : match\n',
        stdin: 'yes\n',
        note: 'The line read by fgets is "yes\\n", so it does not equal "yes" until the newline is removed with strcspn.',
      },
    ],
    behavior: [
      'Returns < 0 if `s1` sorts before `s2`, 0 if equal, > 0 if after. The magnitude is unspecified.',
      'Bytes are compared as `unsigned char`, so 0x80–0xFF sort after ASCII.',
      'A string that is a prefix of the other sorts first ("ab" < "abc"), because its \'\\0\' is smaller than any character.',
      'Undefined behavior if either pointer is NULL or not terminated.',
    ],
    mistakes: [
      'Comparing strings with `==` (compares pointers). Use `strcmp(a, b) == 0`.',
      'Writing `if (strcmp(a, b))` to mean "equal" — it is true when they **differ**. Write `== 0` explicitly.',
      'Checking `strcmp(a, b) == -1`. Only the sign is defined; test `< 0`.',
    ],
    related: ['fn-strncmp', 'fn-memcmp', 'fn-toupper'],
    lessons: ['m6-string', 'm3-strings'],
    aliases: ['compare strings', 'string equality', 'strcoll', 'strcasecmp'],
  },
  {
    id: 'fn-strncmp', name: 'strncmp', cat: 'function', group: S, header: '<string.h>',
    syntax: 'int strncmp(const char *s1, const char *s2, size_t n);',
    summary: 'Compares at most the first n bytes of two strings, stopping early at a \'\\0\'.',
    explain: [
      '`strncmp` behaves like `strcmp` but looks at no more than `n` bytes. Its most common job is a **prefix test**: `strncmp(s, "Ethernet", 8) == 0` asks whether `s` starts with `"Ethernet"`.',
      'It still stops at a terminator, so it is safe when one string is shorter than `n`. Use `strlen(prefix)` rather than a hand-counted number so the length cannot drift out of sync with the literal.',
    ],
    examples: [
      {
        title: 'Prefix matching',
        code: `#include <stdio.h>
#include <string.h>

static int starts_with(const char *s, const char *prefix) {
    return strncmp(s, prefix, strlen(prefix)) == 0;
}

int main(void) {
    const char *ports[] = { "Ethernet0", "PortChannel1", "Ethernet4", "Eth" };
    for (int i = 0; i < 4; i++)
        printf("%-12s %s\\n", ports[i], starts_with(ports[i], "Ethernet") ? "yes" : "no");
    return 0;
}
`,
        output: 'Ethernet0    yes\nPortChannel1 no\nEthernet4    yes\nEth          no\n',
        note: '"Eth" stops at its terminator, which differs from \'e\', so it is not a match.',
      },
      {
        title: 'Compare only the first n characters',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const char *a = "Ethernet0", *b = "Ethernet4";
    printf("n=8: %d\\n", strncmp(a, b, 8));
    printf("n=9: %s\\n", strncmp(a, b, 9) < 0 ? "<0" : ">=0");
    printf("n=0: %d\\n", strncmp(a, "xyz", 0));
    return 0;
}
`,
        output: 'n=8: 0\nn=9: <0\nn=0: 0\n',
        note: 'With n = 8 only "Ethernet" is compared, so the two names are equal; with n = 9 the \'0\' and \'4\' are compared too.',
      },
      {
        title: 'Command abbreviations and the empty-prefix trap',
        code: `#include <stdio.h>
#include <string.h>

static int naive(const char *typed, const char *cmd) {
    return strncmp(typed, cmd, strlen(typed)) == 0;
}

static int safe(const char *typed, const char *cmd) {
    return typed[0] != '\\0' && naive(typed, cmd);
}

int main(void) {
    const char *in[] = { "sh", "show", "shown", "" };
    for (int i = 0; i < 4; i++)
        printf("%-7s naive=%d safe=%d\\n", in[i], naive(in[i], "show"), safe(in[i], "show"));
    return 0;
}
`,
        output: 'sh      naive=1 safe=1\nshow    naive=1 safe=1\nshown   naive=0 safe=0\n        naive=1 safe=0\n',
        note: 'With n = strlen(typed), an empty input compares zero characters and matches every command. Require at least one character.',
      },
    ],
    behavior: [
      'Returns < 0, 0 or > 0 like `strcmp`, considering at most `n` bytes.',
      '`n == 0` always returns 0.',
      'Stops at the first \'\\0\' in either string, so the arrays may be shorter than `n` if they are terminated.',
    ],
    mistakes: [
      'Hard-coding the prefix length (`strncmp(s, "Vlan", 3)` checks only "Vla"). Use `strlen(prefix)` or `sizeof "Vlan" - 1`.',
      'Using `strncmp(a, b, strlen(a)) == 0` as an equality test: it is true when `a` is merely a prefix of `b`. Use `strcmp` for equality.',
    ],
    related: ['fn-strcmp', 'fn-memcmp', 'fn-strstr'],
    lessons: ['m6-string'],
    aliases: ['prefix', 'starts with', 'strncasecmp'],
  },
  {
    id: 'fn-strchr', name: 'strchr', cat: 'function', group: S, header: '<string.h>',
    syntax: 'char *strchr(const char *s, int c);\nchar *strrchr(const char *s, int c);',
    summary: 'Returns a pointer to the first (strchr) or last (strrchr) occurrence of a character in a string, or NULL.',
    explain: [
      '`strchr` scans `s` from the left for the byte `(char)c` and returns a pointer to it; `strrchr` returns the **last** occurrence. Both return `NULL` if it is not there. The terminator counts as part of the string, so `strchr(s, \'\\0\')` returns a pointer to the end.',
      'The returned pointer points **into** the original string, so `p - s` is the index, and `p + 1` is the rest after the character. That is the usual way to split `key=value` or take a file name after the last `/`.',
      'The return type is `char *` even though `s` is `const char *` (a historical wart; C23 makes it return a const pointer when given one). Do not write through the result if the source is a string literal.',
    ],
    examples: [
      {
        title: 'Split key=value and take a basename',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char kv[] = "mtu=9100";
    char *eq = strchr(kv, '=');
    if (eq) {
        *eq = '\\0';                         /* cut the string in two */
        printf("key=%s value=%s index=%td\\n", kv, eq + 1, eq - kv);
    }

    const char *path = "/usr/lib/libc.so.6";
    const char *slash = strrchr(path, '/');
    printf("basename=%s\\n", slash ? slash + 1 : path);
    printf("has '#': %s\\n", strchr(path, '#') ? "yes" : "no");
    return 0;
}
`,
        output: 'key=mtu value=9100 index=3\nbasename=libc.so.6\nhas \'#\': no\n',
      },
      {
        title: 'Find a character and its index',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const char *s = "Ethernet0:up";
    const char *p = strchr(s, ':');
    if (p)
        printf("':' at index %td, rest \\"%s\\"\\n", p - s, p + 1);
    if (strchr(s, '/') == NULL)
        printf("'/' not found\\n");
    return 0;
}
`,
        output: '\':\' at index 9, rest "up"\n\'/\' not found\n',
        note: 'Subtracting the start pointer from the result gives the index. Always check for NULL before using the pointer.',
      },
      {
        title: 'Every match, the last match, and \'\\0\'',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const char *s = "10.0.0.1";
    int dots = 0;
    for (const char *p = strchr(s, '.'); p; p = strchr(p + 1, '.'))
        dots++;
    printf("dots: %d\\n", dots);
    printf("last octet: %s\\n", strrchr(s, '.') + 1);
    const char *end = strchr(s, '\\0');
    printf("strchr(s, '\\\\0') - s = %td, strlen = %zu\\n", end - s, strlen(s));
    return 0;
}
`,
        output: 'dots: 3\nlast octet: 1\nstrchr(s, \'\\0\') - s = 8, strlen = 8\n',
        note: 'Searching for \'\\0\' finds the terminator itself, so strchr(s, \'\\0\') is a pointer to the end of the string, never NULL.',
      },
    ],
    behavior: [
      'Returns a pointer to the matching byte, or NULL if absent.',
      'Searching for \'\\0\' finds the terminator.',
      '`c` is converted to `char` before comparing.',
      'O(n); glibc uses SIMD to test many bytes at a time.',
    ],
    mistakes: [
      'Dereferencing the result without checking for NULL. Always test `if (p)` first.',
      'Modifying the found character in a string literal (`char *p = strchr("a=b", \'=\'); *p = 0;`). Copy into an array first.',
      'Using `strchr` to search for a substring; it finds a single character. Use `strstr` for substrings.',
    ],
    related: ['fn-strstr', 'fn-memchr', 'fn-strtok'],
    lessons: ['m6-string'],
    aliases: ['strrchr', 'find character', 'index', 'rindex', 'basename'],
  },
  {
    id: 'fn-strstr', name: 'strstr', cat: 'function', group: S, header: '<string.h>',
    syntax: 'char *strstr(const char *haystack, const char *needle);',
    summary: 'Finds the first occurrence of the substring needle in haystack and returns a pointer to it, or NULL.',
    explain: [
      '`strstr` searches for a whole substring. The result points to where the match starts inside `haystack`, so `p - haystack` is its offset. An empty `needle` matches at the start and returns `haystack`.',
      'A naive search is O(n·m). glibc uses the **Two-Way** string-matching algorithm for longer needles, which runs in linear time with constant extra memory, and a SIMD fast path for short ones.',
      'To count or replace all occurrences, loop: search again from `p + strlen(needle)` after each hit.',
    ],
    examples: [
      {
        title: 'Find and count occurrences',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const char *log = "link down; link up; link down";
    const char *p = strstr(log, "up");
    printf("\\"up\\" at offset %td\\n", p ? p - log : -1);

    int count = 0;
    for (p = log; (p = strstr(p, "down")) != NULL; p += strlen("down"))
        count++;
    printf("\\"down\\" appears %d times\\n", count);
    printf("\\"flap\\": %s\\n", strstr(log, "flap") ? "found" : "not found");
    return 0;
}
`,
        output: '"up" at offset 16\n"down" appears 2 times\n"flap": not found\n',
      },
      {
        title: 'Does a string contain a word?',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const char *log = "link error on Ethernet8";
    printf("has \\"error\\": %s\\n", strstr(log, "error") ? "yes" : "no");
    printf("has \\"Error\\": %s\\n", strstr(log, "Error") ? "yes" : "no");
    const char *p = strstr(log, "Ethernet");
    if (p) printf("port: %s\\n", p);
    return 0;
}
`,
        output: 'has "error": yes\nhas "Error": no\nport: Ethernet8\n',
        note: 'strstr returns NULL when the needle is absent; it is case-sensitive, so "Error" does not match "error".',
      },
      {
        title: 'Overlapping matches and the empty needle',
        code: `#include <stdio.h>
#include <string.h>

static int count(const char *hay, const char *needle, int overlap) {
    int n = 0;
    size_t step = overlap ? 1 : strlen(needle);
    for (const char *p = strstr(hay, needle); p; p = strstr(p + step, needle))
        n++;
    return n;
}

int main(void) {
    printf("\\"aa\\" in \\"aaaa\\": overlapping=%d, separate=%d\\n",
           count("aaaa", "aa", 1), count("aaaa", "aa", 0));
    const char *s = "abc";
    printf("strstr(s, \\"\\") == s: %s\\n", strstr(s, "") == s ? "yes" : "no");
    return 0;
}
`,
        output: '"aa" in "aaaa": overlapping=3, separate=2\nstrstr(s, "") == s: yes\n',
        note: 'Restarting at p + 1 counts overlapping matches, p + strlen(needle) does not. An empty needle matches at the very start.',
      },
    ],
    behavior: [
      'Returns a pointer to the first match or NULL.',
      'An empty needle returns `haystack`.',
      'Case-sensitive; there is no standard case-insensitive version (glibc has `strcasestr` with `_GNU_SOURCE`).',
      'Undefined if either argument is NULL or unterminated.',
    ],
    mistakes: [
      'Advancing by 1 instead of `strlen(needle)` when counting, so overlapping matches are counted (sometimes wanted, often not). Decide which you need.',
      'Treating the result as a fresh string: it is a pointer into `haystack` and becomes invalid when `haystack` is freed.',
    ],
    related: ['fn-strchr', 'fn-strncmp', 'fn-memchr'],
    lessons: ['m6-string'],
    aliases: ['substring', 'find string', 'search', 'strcasestr'],
  },
  {
    id: 'fn-strtok', name: 'strtok', cat: 'function', group: S, header: '<string.h>',
    syntax: 'char *strtok(char *restrict str, const char *restrict delim);\nchar *strtok_r(char *restrict str, const char *restrict delim, char **restrict saveptr); /* POSIX */',
    summary: 'Splits a string into tokens separated by any of the characters in delim, writing \'\\0\' into the string as it goes.',
    explain: [
      'The first call passes the string; later calls pass `NULL` to continue where the last one stopped. Each call skips leading delimiters, finds the end of the next token, **overwrites the delimiter with `\'\\0\'`**, and returns a pointer to the token. When no tokens remain it returns NULL.',
      'Two consequences follow. First, `strtok` **modifies its input**: it cannot be used on a string literal or on data you still need intact. Second, it remembers its position in a **hidden static variable**, so it is not reentrant: you cannot tokenize two strings in an interleaved way (for example nested loops splitting lines then fields), and it is not thread-safe.',
      'POSIX `strtok_r` fixes the second problem by keeping the position in a `char *` you provide. With `-std=c17` you must `#define _POSIX_C_SOURCE 200809L` before the includes to get its declaration.',
      'Consecutive delimiters are treated as one, so `strtok` **cannot see empty fields**: `"a,,b"` gives `a` and `b`, not three fields. For CSV with empty fields, use `strchr` or POSIX `strsep`.',
    ],
    examples: [
      {
        title: 'Split a CSV line with strtok_r (nested-safe)',
        code: `#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <string.h>

int main(void) {
    char data[] = "Ethernet0:up:9100;Ethernet4:down:1500";
    char *rec_save, *fld_save;
    for (char *rec = strtok_r(data, ";", &rec_save); rec;
         rec = strtok_r(NULL, ";", &rec_save)) {
        int col = 0;
        for (char *f = strtok_r(rec, ":", &fld_save); f;
             f = strtok_r(NULL, ":", &fld_save))
            printf("%s%s", col++ ? " | " : "", f);
        printf("\\n");
    }
    return 0;
}
`,
        output: 'Ethernet0 | up | 9100\nEthernet4 | down | 1500\n',
        note: 'With plain strtok the inner loop would clobber the outer loop\'s saved position.',
      },
      {
        title: 'strtok writes into the string and skips empty fields',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char s[] = "a,,b, c";
    for (char *t = strtok(s, ", "); t; t = strtok(NULL, ", "))
        printf("[%s]", t);
    printf("\\n");
    for (size_t i = 0; i < sizeof s; i++)
        printf("%c", s[i] ? s[i] : '0');
    printf("\\n");
    return 0;
}
`,
        output: '[a][b][c]\na0,b0 c0\n',
        note: 'The second line shows the buffer afterwards: only the one delimiter right after each token became \'\\0\' (shown as 0); the skipped delimiters are untouched.',
      },
      {
        title: 'Split a command into words',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char line[] = "show interface status";
    int n = 0;
    for (char *t = strtok(line, " "); t; t = strtok(NULL, " "))
        printf("word %d: %s\\n", ++n, t);
    return 0;
}
`,
        output: 'word 1: show\nword 2: interface\nword 3: status\n',
        note: 'The first call passes the string, later calls pass NULL to continue where the previous one stopped.',
      },
    ],
    behavior: [
      'Returns a pointer to the next token, or NULL when there are no more.',
      'Writes \'\\0\' into `str` at the end of each token; the original string is destroyed.',
      'Keeps its position in static storage: not reentrant, not thread-safe. Use `strtok_r`.',
      'Runs of delimiters are collapsed; empty fields are never returned.',
      'Undefined behavior if the first call passes a string literal (writes to read-only memory, usually SIGSEGV) or if the first call passes NULL.',
    ],
    mistakes: [
      'Calling `strtok` on a string literal: `strtok("a b", " ")` crashes. Copy into a `char[]` first.',
      'Nesting two `strtok` loops. Use `strtok_r` with separate save pointers.',
      'Expecting empty CSV fields to be returned. Use `strchr`-based splitting or `strsep`.',
      'Getting an implicit-declaration warning for `strtok_r` under `-std=c17`. Add `#define _POSIX_C_SOURCE 200809L` before all includes.',
    ],
    related: ['fn-strchr', 'fn-strdup', 'fn-strstr'],
    lessons: ['m6-string'],
    aliases: ['strtok_r', 'strsep', 'split string', 'tokenize', 'csv'],
  },
  {
    id: 'fn-strdup', name: 'strdup', cat: 'function', group: S, header: '<string.h>',
    syntax: 'char *strdup(const char *s);   /* POSIX; standard in C23 */\nchar *strndup(const char *s, size_t n);',
    summary: 'Allocates a new copy of a string with malloc and returns it; the caller must free it.',
    explain: [
      '`strdup` is shorthand for `malloc(strlen(s) + 1)` followed by `memcpy`. It returns a heap copy that you own and **must `free`**, or `NULL` if memory ran out (with `errno` set to `ENOMEM`). `strndup` copies at most `n` characters and always terminates.',
      'It was POSIX-only until C23 made it standard. Under `gcc -std=c17` it is not declared unless you request POSIX with `#define _POSIX_C_SOURCE 200809L` before the includes; without that you get an implicit-declaration error.',
      'Use it whenever a string must outlive the buffer it came from, e.g. storing tokens from `strtok` (which point into a buffer that will be reused) or keeping a copy of a function argument in a struct.',
    ],
    examples: [
      {
        title: 'Keep tokens after the buffer changes',
        code: `#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char line[] = "bgp ospf";
    char *a = strdup(strtok(line, " "));
    char *b = strndup("isis-level-2", 4);
    if (!a || !b) return 1;
    strcpy(line, "XXX");                     /* reuse the original buffer */
    printf("%s %s %zu\\n", a, b, strlen(b));
    free(a);
    free(b);
    return 0;
}
`,
        output: 'bgp isis 4\n',
      },
      {
        title: 'Make an editable copy of a string literal',
        code: `#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    const char *def = "eth0";
    char *name = strdup(def);
    if (!name) return 1;
    name[0] = 'E';
    printf("%s -> %s\\n", def, name);
    free(name);
    return 0;
}
`,
        output: 'eth0 -> Eth0\n',
        note: 'String literals are read-only; strdup gives a heap copy you can change. Every strdup needs a free.',
      },
      {
        title: 'Copying the pointer is not copying the string',
        code: `#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char buf[16] = "up";
    char *alias = buf;            /* same memory */
    char *copy = strdup(buf);     /* new memory */
    if (!copy) return 1;
    strcpy(buf, "down");
    printf("buf=%s alias=%s copy=%s\\n", buf, alias, copy);
    free(copy);
    return 0;
}
`,
        output: 'buf=down alias=down copy=up\n',
        note: 'alias points at the same bytes as buf, so it sees the change; only the strdup copy keeps the old text.',
      },
    ],
    behavior: [
      'Returns a malloc\'d copy, or NULL with `errno = ENOMEM`.',
      'The copy must be released with `free`; forgetting it leaks memory.',
      'Undefined if `s` is NULL.',
      'Declared only with POSIX feature macros under strict C17; standard in C23.',
    ],
    mistakes: [
      'Leaking the copy. Pair every `strdup` with a `free`.',
      'Using it with `-std=c17` without `#define _POSIX_C_SOURCE 200809L`, then getting an implicit-declaration warning and a truncated pointer.',
      'Not checking for NULL before using the result.',
    ],
    related: ['fn-strcpy', 'fn-strlen', 'fn-memcpy', 'fn-strtok'],
    lessons: ['m6-string', 'm5-lifetime'],
    aliases: ['strndup', 'duplicate string', 'copy string heap'],
  },
  {
    id: 'fn-memcpy', name: 'memcpy', cat: 'function', group: S, header: '<string.h>',
    syntax: 'void *memcpy(void *restrict dest, const void *restrict src, size_t n);',
    summary: 'Copies exactly n bytes from src to dest; the regions must not overlap.',
    explain: [
      '`memcpy` copies raw bytes: it does not care about types or terminators. It is how you copy arrays, structs, packet headers or any object whose size you know. The `restrict` on both parameters is a promise that **the regions do not overlap**, which lets the library copy in any order and with the widest loads available.',
      'If the regions overlap, the behavior is **undefined**. In practice glibc may copy forward, backward or in large blocks depending on the size and CPU, so overlapping copies can corrupt data in ways that change between machines. Use `memmove` whenever overlap is possible.',
      '`memcpy` is also the portable, defined way to reinterpret bytes as another type (type punning): `memcpy(&u, &f, sizeof u)` reads a float\'s bits into a `uint32_t` without breaking strict-aliasing rules. Compilers turn small fixed-size `memcpy` calls into a single move instruction.',
    ],
    examples: [
      {
        title: 'Copy an array and read a float\'s bits',
        code: `#include <stdio.h>
#include <string.h>
#include <stdint.h>
#include <inttypes.h>

int main(void) {
    int a[4] = { 1, 2, 3, 4 }, b[4];
    memcpy(b, a, sizeof a);
    printf("%d %d %d %d\\n", b[0], b[1], b[2], b[3]);

    float f = 1.0f;
    uint32_t bits;
    memcpy(&bits, &f, sizeof bits);       /* defined type punning */
    printf("1.0f = 0x%08" PRIX32 "\\n", bits);
    return 0;
}
`,
        output: '1 2 3 4\n1.0f = 0x3F800000\n',
      },
      {
        title: 'Pack a header into bytes and read it back',
        code: `#include <stdint.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    unsigned char buf[7];
    uint8_t type = 3;
    uint16_t len = 0x0102;
    uint32_t seq = 0x0A0B0C0D;
    memcpy(buf, &type, 1);
    memcpy(buf + 1, &len, 2);           /* offset 1: not 2-byte aligned */
    memcpy(buf + 3, &seq, 4);
    for (size_t i = 0; i < sizeof buf; i++) printf("%02x ", buf[i]);
    uint32_t back;
    memcpy(&back, buf + 3, 4);
    printf("\\nseq back = 0x%08X\\n", (unsigned)back);
    return 0;
}
`,
        output: '03 02 01 0d 0c 0b 0a \nseq back = 0x0A0B0C0D\n',
        note: 'memcpy to and from a byte buffer works at any offset, where casting buf + 1 to uint16_t * would be a misaligned access. Bytes appear in host (little-endian) order.',
      },
      {
        title: 'Why overlapping copies need memmove',
        code: `#include <stdio.h>
#include <string.h>

static void forward_copy(char *d, const char *s, size_t n) {
    for (size_t i = 0; i < n; i++) d[i] = s[i];
}

int main(void) {
    char a[] = "abcdef", b[] = "abcdef";
    forward_copy(a + 2, a, 4);       /* shift right by 2, front to back */
    memmove(b + 2, b, 4);
    printf("forward loop: %s\\n", a);
    printf("memmove     : %s\\n", b);
    return 0;
}
`,
        output: 'forward loop: ababab\nmemmove     : ababcd\n',
        note: 'A forward byte loop, which is what memcpy is allowed to be, reads bytes it has already overwritten. memmove gives the intended result; memcpy on overlapping ranges is undefined, so it is not called here.',
      },
    ],
    behavior: [
      'Returns `dest`.',
      'Copies exactly `n` bytes; `n == 0` copies nothing (pointers must still be valid).',
      'Undefined behavior if the regions overlap, or if either buffer is shorter than `n`.',
      'glibc selects an SSE2/AVX/ERMS (`rep movsb`) implementation at load time for the CPU.',
    ],
    mistakes: [
      'Shifting an array in place with `memcpy(a, a + 1, ...)`: the regions overlap. Use `memmove`.',
      'Passing an element count instead of a byte count: `memcpy(b, a, 4)` copies one `int`. Use `n * sizeof *a`.',
      'Copying a string with `memcpy(dst, s, strlen(s))` and forgetting the terminator. Copy `strlen(s) + 1` bytes.',
    ],
    related: ['fn-memmove', 'fn-memset', 'fn-memcmp', 'fn-strcpy'],
    lessons: ['m6-string', 'm5-voidnull'],
    aliases: ['copy memory', 'copy bytes', 'type punning', 'restrict'],
  },
  {
    id: 'fn-memmove', name: 'memmove', cat: 'function', group: S, header: '<string.h>',
    syntax: 'void *memmove(void *dest, const void *src, size_t n);',
    summary: 'Copies n bytes from src to dest correctly even when the two regions overlap.',
    explain: [
      '`memmove` produces the result as if the bytes were first copied to a temporary buffer and then to `dest`. In practice it checks the addresses: if `dest` is below `src` it copies forward, otherwise backward, so no byte is overwritten before it has been read.',
      'That makes it the tool for **shifting data within one array**: deleting an element (move the tail left), inserting (move the tail right), or consuming bytes from the front of a buffer.',
      'It costs essentially the same as `memcpy` (glibc shares most of the code), so when in doubt about overlap, use `memmove`.',
    ],
    examples: [
      {
        title: 'Remove and insert elements in an array',
        code: `#include <stdio.h>
#include <string.h>

static void show(const int *a, int n) {
    for (int i = 0; i < n; i++) printf("%d ", a[i]);
    printf("\\n");
}

int main(void) {
    int a[8] = { 10, 20, 30, 40, 50 };
    int n = 5;
    /* remove index 1 */
    memmove(&a[1], &a[2], (size_t)(n - 2) * sizeof a[0]);
    n--;
    show(a, n);
    /* insert 99 at index 0 */
    memmove(&a[1], &a[0], (size_t)n * sizeof a[0]);
    a[0] = 99;
    n++;
    show(a, n);
    return 0;
}
`,
        output: '10 30 40 50 \n99 10 30 40 50 \n',
      },
      {
        title: 'Shift bytes inside one buffer',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char s[] = "abcdef";
    memmove(s + 2, s, 4);          /* right by 2 */
    printf("%s\\n", s);
    memmove(s, s + 2, 4);          /* back left by 2 */
    printf("%s\\n", s);
    return 0;
}
`,
        output: 'ababcd\nabcdcd\n',
        note: 'Source [0..4) and destination [2..6) overlap; memmove copies as if through a temporary buffer. Shifting back does not restore the original, because the last two bytes were never overwritten.',
      },
      {
        title: 'Delete part of a string: remember the terminator',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char a[] = "ab--cd", b[] = "ab--cd";
    memmove(a + 2, a + 4, strlen(a + 4));        /* forgot the '\\0' */
    memmove(b + 2, b + 4, strlen(b + 4) + 1);    /* includes the '\\0' */
    printf("without +1: %s\\n", a);
    printf("with +1   : %s\\n", b);
    return 0;
}
`,
        output: 'without +1: abcdcd\nwith +1   : abcd\n',
        note: 'Moving strlen bytes leaves the old terminator in place and the tail appears twice; strlen + 1 moves the \'\\0\' too.',
      },
    ],
    behavior: [
      'Returns `dest`.',
      'Overlapping regions are handled correctly in both directions.',
      'Still undefined if either region is shorter than `n` bytes.',
    ],
    mistakes: [
      'Using `memcpy` for overlapping moves. Use `memmove`.',
      'Getting the count wrong when deleting: move `n - i - 1` elements (those after index `i`), multiplied by the element size.',
    ],
    related: ['fn-memcpy', 'fn-memset', 'fn-strcpy'],
    lessons: ['m6-string'],
    aliases: ['overlap', 'shift array', 'delete element', 'move memory'],
  },
  {
    id: 'fn-memset', name: 'memset', cat: 'function', group: S, header: '<string.h>',
    syntax: 'void *memset(void *s, int c, size_t n);',
    summary: 'Sets each of the first n bytes of s to the byte value (unsigned char)c.',
    explain: [
      '`memset` fills **bytes**, not elements. `memset(a, 0, sizeof a)` zeroes any object, because all-zero bytes mean 0 for integers, 0.0 for IEEE floats and NULL on every mainstream platform. But `memset(ints, 1, sizeof ints)` does not set each int to 1: every byte becomes 0x01, so each int is `0x01010101` = 16843009.',
      'Values that work for whole ints are those whose bytes are all identical: `0` and `-1` (all 0xFF). For anything else, use a loop.',
      'When zeroing secrets (keys, passwords), the compiler may delete a `memset` on a buffer that is never read again ("dead store elimination"). Use `explicit_bzero` (glibc/BSD) or C23 `memset_explicit` for that.',
    ],
    examples: [
      {
        title: 'Bytes, not elements',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    int a[3];
    memset(a, 0, sizeof a);
    printf("%d %d %d\\n", a[0], a[1], a[2]);
    memset(a, -1, sizeof a);
    printf("%d %d %d\\n", a[0], a[1], a[2]);
    memset(a, 1, sizeof a);
    printf("%d 0x%08x\\n", a[0], (unsigned)a[0]);

    char bar[11];
    memset(bar, '#', 10);
    bar[10] = '\\0';
    printf("[%s]\\n", bar);
    return 0;
}
`,
        output: '0 0 0\n-1 -1 -1\n16843009 0x01010101\n[##########]\n',
      },
      {
        title: 'Zero a struct before filling it in',
        code: `#include <stdio.h>
#include <string.h>

struct port { char name[16]; int mtu; int up; };

int main(void) {
    struct port p;
    memset(&p, 0, sizeof p);
    strcpy(p.name, "Ethernet0");
    p.mtu = 9100;
    printf("%s mtu=%d up=%d\\n", p.name, p.mtu, p.up);
    return 0;
}
`,
        output: 'Ethernet0 mtu=9100 up=0\n',
        note: 'memset with sizeof the object clears every member and the padding, so nothing is left uninitialized.',
      },
      {
        title: 'The value is converted to unsigned char',
        code: `#include <math.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    char s[4];
    memset(s, 0x141, 3);           /* low byte 0x41 = 'A' */
    s[3] = '\\0';
    printf("%s\\n", s);
    double d[2];
    memset(d, 0, sizeof d);
    printf("zero bytes: %.1f %.1f\\n", d[0], d[1]);
    memset(d, 0xFF, sizeof d);
    printf("0xFF bytes: isnan=%d\\n", isnan(d[0]) != 0);
    return 0;
}
`,
        output: 'AAA\nzero bytes: 0.0 0.0\n0xFF bytes: isnan=1\n',
        note: 'Only the low byte of the int value is used. All-zero bytes are 0.0 for doubles, but all-0xFF bytes form a NaN.',
      },
    ],
    behavior: [
      'Returns `s`.',
      'Only the low 8 bits of `c` are used.',
      'Undefined if the buffer is shorter than `n`.',
      'A `memset` whose result is never read may be removed by the optimizer.',
    ],
    mistakes: [
      'Expecting `memset(arr, 5, sizeof arr)` to set ints to 5. Loop over the elements.',
      'Swapping the arguments: `memset(buf, sizeof buf, 0)` sets zero bytes. gcc warns with `-Wmemset-transposed-args`.',
      'Using `sizeof ptr` instead of the buffer size when `buf` is a pointer: only 8 bytes are cleared. Pass the real length.',
    ],
    related: ['fn-memcpy', 'fn-memcmp'],
    lessons: ['m6-string'],
    aliases: ['zero memory', 'fill memory', 'bzero', 'explicit_bzero', 'memset_explicit'],
  },
  {
    id: 'fn-memcmp', name: 'memcmp', cat: 'function', group: S, header: '<string.h>',
    syntax: 'int memcmp(const void *s1, const void *s2, size_t n);',
    summary: 'Compares the first n bytes of two memory regions as unsigned char and returns a negative, zero or positive int.',
    explain: [
      '`memcmp` compares raw bytes, so unlike `strcmp` it does **not stop at `\'\\0\'`**. It is right for binary data: MAC addresses, hashes, packet headers, magic numbers at the start of a file.',
      'The sign of the result comes from the first differing byte, compared as `unsigned char`. As with `strcmp`, only the sign is meaningful.',
      'Comparing **structs** with `memcmp` is risky: padding bytes between members have unspecified values, so two structs with equal members can compare unequal. Compare member by member, or zero the whole struct with `memset` before filling it.',
      'For secrets (MACs, password hashes), `memcmp` returns as soon as it finds a difference, which leaks timing. Use a constant-time comparison.',
    ],
    examples: [
      {
        title: 'Check a magic number and compare MAC addresses',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const unsigned char file[] = { 0x7f, 'E', 'L', 'F', 2, 1, 1, 0 };
    const unsigned char elf_magic[4] = { 0x7f, 'E', 'L', 'F' };
    printf("ELF: %s\\n", memcmp(file, elf_magic, 4) == 0 ? "yes" : "no");

    unsigned char m1[6] = { 0x00, 0x1b, 0x21, 0x00, 0x00, 0x01 };
    unsigned char m2[6] = { 0x00, 0x1b, 0x21, 0x00, 0x00, 0x02 };
    int r = memcmp(m1, m2, sizeof m1);
    printf("m1 %s m2\\n", r < 0 ? "<" : r > 0 ? ">" : "==");

    char a[4] = { 'x', 0, 'A', 0 }, b[4] = { 'x', 0, 'B', 0 };
    printf("strcmp=%d memcmp!=0: %d\\n", strcmp(a, b), memcmp(a, b, 4) != 0);
    return 0;
}
`,
        output: 'ELF: yes\nm1 < m2\nstrcmp=0 memcmp!=0: 1\n',
        note: 'strcmp stops at the first zero and calls the arrays equal; memcmp keeps going and sees the difference.',
      },
      {
        title: 'Compare two arrays',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    int a[] = { 1, 2, 3 }, b[] = { 1, 2, 3 }, c[] = { 1, 2, 4 };
    printf("a vs b: %s\\n", memcmp(a, b, sizeof a) == 0 ? "equal" : "different");
    printf("a vs c: %s\\n", memcmp(a, c, sizeof a) == 0 ? "equal" : "different");
    unsigned char x[] = { 0x01, 0x80 }, y[] = { 0x01, 0x7F };
    printf("x vs y: %s\\n", memcmp(x, y, 2) > 0 ? ">0" : "<=0");
    return 0;
}
`,
        output: 'a vs b: equal\na vs c: different\nx vs y: >0\n',
        note: 'memcmp compares bytes, so equality is exact; the sign is only meaningful for byte sequences such as unsigned char arrays.',
      },
      {
        title: 'Structs with padding: equal members, different bytes',
        code: `#include <stdio.h>
#include <string.h>

struct s { char c; int i; };            /* 3 padding bytes after c */

int main(void) {
    struct s a, b;
    memset(&a, 0x00, sizeof a);
    memset(&b, 0xAA, sizeof b);
    a.c = b.c = 'x';
    a.i = b.i = 7;
    printf("members equal: %d\\n", a.c == b.c && a.i == b.i);
    printf("memcmp equal : %d\\n", memcmp(&a, &b, sizeof a) == 0);
    return 0;
}
`,
        output: 'members equal: 1\nmemcmp equal : 0\n',
        note: 'Both structs hold c=\'x\' and i=7, but the 3 padding bytes after c come from the earlier memset. Compare structs member by member.',
      },
    ],
    behavior: [
      'Returns < 0, 0 or > 0; compares bytes as `unsigned char`.',
      'Does not stop at zero bytes.',
      'Not constant-time.',
      'Undefined if either region is shorter than `n`.',
    ],
    mistakes: [
      'Comparing structs that contain padding. Compare members, or `memset` both to zero before assigning members.',
      'Using `memcmp` on strings of different lengths: it can read past the shorter one. Use `strcmp`/`strncmp`.',
      'Comparing floating-point arrays with `memcmp`: `0.0` and `-0.0` differ in bytes but compare equal, and NaN equals itself bytewise.',
    ],
    related: ['fn-strcmp', 'fn-memcpy', 'fn-memset'],
    lessons: ['m6-string'],
    aliases: ['compare memory', 'compare bytes', 'magic number'],
  },
  {
    id: 'fn-memchr', name: 'memchr', cat: 'function', group: S, header: '<string.h>',
    syntax: 'void *memchr(const void *s, int c, size_t n);',
    summary: 'Searches the first n bytes of s for the byte (unsigned char)c and returns a pointer to it, or NULL.',
    explain: [
      '`memchr` is the bounded, binary-safe cousin of `strchr`: it looks at exactly `n` bytes, regardless of zeros. It is ideal for finding a newline in a buffer returned by `read`, which is not terminated.',
      'Because it has an explicit length, `memchr(buf, \'\\0\', sizeof buf)` is the safe way to check that a buffer actually contains a terminator before treating it as a string (it is how `strnlen` works).',
    ],
    examples: [
      {
        title: 'Find a newline in an unterminated buffer',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char buf[] = { 'G', 'E', 'T', ' ', '/', '\\r', '\\n', 'H', 'o' };  /* no '\\0' */
    char *nl = memchr(buf, '\\n', sizeof buf);
    if (nl)
        printf("line has %td bytes\\n", nl - buf + 1);

    char name[4] = { 'a', 'b', 'c', 'd' };
    printf("terminated: %s\\n", memchr(name, '\\0', sizeof name) ? "yes" : "no");
    return 0;
}
`,
        output: 'line has 7 bytes\nterminated: no\n',
      },
      {
        title: 'Find a byte and its index',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const unsigned char pkt[] = { 0x45, 0x00, 0x7e, 0x11, 0x7e };
    const unsigned char *p = memchr(pkt, 0x7e, sizeof pkt);
    if (p) printf("first 0x7e at index %td\\n", p - pkt);
    if (!memchr(pkt, 0xff, sizeof pkt)) printf("0xff not found\\n");
    return 0;
}
`,
        output: 'first 0x7e at index 2\n0xff not found\n',
        note: 'The result points into the buffer; subtract the start to get the index. NULL means the byte is not in the first n bytes.',
      },
      {
        title: 'Binary data with zero bytes: strchr stops early',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const char data[] = { 'a', 'b', '\\0', 'c', 'd', '\\n' };
    const char *s = strchr(data, '\\n');            /* data[2] terminates it */
    const char *m = memchr(data, '\\n', sizeof data);
    printf("strchr: %s\\n", s ? "found" : "not found");
    if (m) printf("memchr: found at %td\\n", m - data);
    return 0;
}
`,
        output: 'strchr: not found\nmemchr: found at 5\n',
        note: 'strchr stops at the \'\\0\' at index 2 and never sees the newline; memchr searches all n bytes regardless of zeros.',
      },
    ],
    behavior: [
      'Returns a pointer to the first matching byte, or NULL.',
      'Examines at most `n` bytes and does not stop at zeros.',
      'Returns `void *`; assign it to the pointer type you need.',
    ],
    mistakes: [
      'Using `strchr` on data from `read()`/`recv()`, which is not terminated. Use `memchr` with the byte count.',
      'Passing a larger `n` than the buffer actually holds. Use the number of valid bytes, not the capacity, if they differ.',
    ],
    related: ['fn-strchr', 'fn-strlen', 'fn-memcmp'],
    lessons: ['m6-string'],
    aliases: ['find byte', 'strnlen', 'memrchr', 'rawmemchr'],
  },
  {
    id: 'fn-strerror', name: 'strerror', cat: 'function', group: S, header: '<string.h>',
    syntax: 'char *strerror(int errnum);',
    summary: 'Returns a pointer to a human-readable message for an errno value.',
    explain: [
      'System calls and library functions report failures by setting `errno` to a code such as `ENOENT` (2). `strerror(errno)` turns that number into text like `"No such file or directory"`, which is what you print in error messages.',
      'The returned string belongs to the library: do not modify or free it. It may be overwritten by a later call (in another thread, or for an unknown number), so it is not strictly thread-safe; POSIX `strerror_r` writes into your own buffer. `perror("msg")` from `<stdio.h>` is a shortcut that prints `msg: <strerror(errno)>` to stderr.',
      'Read `errno` immediately after the failing call: almost any later library call (including `printf`) may change it. Save it to a local variable first if you need it after doing other work.',
    ],
    examples: [
      {
        title: 'Report why fopen failed',
        code: `#include <stdio.h>
#include <string.h>
#include <errno.h>

int main(void) {
    FILE *f = fopen("/no/such/file", "r");
    if (!f) {
        int e = errno;                      /* save it right away */
        printf("open failed: %s (errno %d)\\n", strerror(e), e);
    }
    printf("EACCES: %s\\n", strerror(EACCES));
    printf("EINVAL: %s\\n", strerror(EINVAL));
    return 0;
}
`,
        output: 'open failed: No such file or directory (errno 2)\nEACCES: Permission denied\nEINVAL: Invalid argument\n',
        note: 'Message text is from glibc; other C libraries may word them differently.',
      },
      {
        title: 'errno 0 and unknown numbers',
        code: `#include <errno.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    printf("0     : %s\\n", strerror(0));
    printf("ENOENT: %s\\n", strerror(ENOENT));
    printf("9999  : %s\\n", strerror(9999));
    return 0;
}
`,
        output: '0     : Success\nENOENT: No such file or directory\n9999  : Unknown error 9999\n',
        note: 'glibc formats numbers it does not know as "Unknown error N" instead of returning NULL.',
      },
      {
        title: 'Save errno before calling anything else',
        code: `#include <errno.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    FILE *f = fopen("no/such/file", "r");
    if (f) return 1;
    int saved = errno;
    long v = strtol("99999999999999999999", NULL, 10);   /* sets ERANGE */
    printf("saved errno: %s\\n", strerror(saved));
    printf("errno now  : %s\\n", strerror(errno));
    printf("v == LONG_MAX: %d\\n", v == LONG_MAX);
    return 0;
}
`,
        output: 'saved errno: No such file or directory\nerrno now  : Numerical result out of range\nv == LONG_MAX: 1\n',
        note: 'Any later call that fails, here strtol overflowing, overwrites errno. Copy it into a local right after the failure.',
      },
    ],
    behavior: [
      'Returns a pointer to a message string; never NULL in glibc.',
      'Unknown numbers give "Unknown error N".',
      'The string must not be modified; it may be overwritten by later calls.',
      'Message text is implementation-specific (the numbers are Linux-specific too).',
    ],
    mistakes: [
      'Calling other functions before reading `errno`, then printing the wrong reason. Save `errno` to a local immediately.',
      'Printing `strerror(errno)` when the call did not fail: `errno` is only meaningful after a failure was reported.',
    ],
    related: ['fn-errno'],
    lessons: ['m6-errno-assert', 'm6-string'],
    aliases: ['perror', 'strerror_r', 'error message'],
  },

  // ───────────────────────────── <ctype.h> ─────────────────────────────
  {
    id: 'fn-isdigit', name: 'isdigit', cat: 'function', group: C, header: '<ctype.h>',
    syntax: 'int isdigit(int c);\nint isalpha(int c);  int isalnum(int c);  int isspace(int c);\nint isupper(int c);  int islower(int c);  int isxdigit(int c);  int ispunct(int c);',
    summary: 'Character classification functions: each returns nonzero if c belongs to the class and 0 otherwise.',
    explain: [
      'The `is*` family classifies a single character: `isdigit` (0–9), `isalpha` (letters), `isalnum` (letters or digits), `isspace` (space, `\\t`, `\\n`, `\\v`, `\\f`, `\\r`), `isupper`/`islower`, `isxdigit` (0–9, a–f, A–F) and `ispunct` (printable, not alphanumeric or space). In the default "C" locale they follow ASCII.',
      'The result is "nonzero for true", **not necessarily 1**. glibc returns bit masks like 2048 from a table lookup. Use the result in a condition, or normalize with `!!`.',
      'The argument is an `int` that **must be `EOF` or a value representable as `unsigned char`**. On x86-64 `char` is signed, so a byte such as 0xE9 (`é` in Latin-1, or part of a UTF-8 sequence) is the negative value -23. glibc implements these as an index into a lookup table, so a negative value is **undefined behavior** that may read outside the table. Always cast: `isdigit((unsigned char)c)`.',
    ],
    examples: [
      {
        title: 'Classify characters (cast to unsigned char)',
        code: `#include <stdio.h>
#include <ctype.h>

int main(void) {
    const char *s = "a1 Z?f";
    for (const char *p = s; *p; p++) {
        unsigned char c = (unsigned char)*p;
        printf("'%c' digit=%d alpha=%d space=%d upper=%d xdigit=%d punct=%d\\n",
               c, !!isdigit(c), !!isalpha(c), !!isspace(c),
               !!isupper(c), !!isxdigit(c), !!ispunct(c));
    }
    return 0;
}
`,
        output: "'a' digit=0 alpha=1 space=0 upper=0 xdigit=1 punct=0\n'1' digit=1 alpha=0 space=0 upper=0 xdigit=1 punct=0\n' ' digit=0 alpha=0 space=1 upper=0 xdigit=0 punct=0\n'Z' digit=0 alpha=1 space=0 upper=1 xdigit=0 punct=0\n'?' digit=0 alpha=0 space=0 upper=0 xdigit=0 punct=1\n'f' digit=0 alpha=1 space=0 upper=0 xdigit=1 punct=0\n",
      },
      {
        title: 'Parse an unsigned number and trim leading spaces',
        code: `#include <stdio.h>
#include <ctype.h>

int main(void) {
    const char *s = "   4096 bytes";
    while (isspace((unsigned char)*s)) s++;
    long v = 0;
    while (isdigit((unsigned char)*s))
        v = v * 10 + (*s++ - '0');
    printf("value=%ld rest=\\"%s\\"\\n", v, s);
    return 0;
}
`,
        output: 'value=4096 rest=" bytes"\n',
      },
      {
        title: 'Why the unsigned char cast matters',
        code: `#include <ctype.h>
#include <stdio.h>

int main(void) {
    const char s[] = "caf\\xe9";             /* Latin-1 e-acute */
    char c = s[3];
    printf("as char         : %d\\n", c);
    printf("as unsigned char: %d\\n", (unsigned char)c);
    printf("isalpha (C locale): %d\\n", isalpha((unsigned char)c) != 0);
    return 0;
}
`,
        output: 'as char         : -23\nas unsigned char: 233\nisalpha (C locale): 0\n',
        note: 'char is signed on x86-64, so byte 0xE9 is -23. Passing a negative value other than EOF to isalpha is undefined; the cast turns it into 233.',
      },
    ],
    behavior: [
      'Return nonzero (any value) for true, 0 for false.',
      'The argument must be EOF (-1) or 0–255; anything else, such as a negative `char`, is undefined behavior.',
      'Results depend on the current locale (set by `setlocale`); a program starts in the "C" locale.',
      'They handle single bytes only; they cannot classify multibyte UTF-8 characters (use `<wctype.h>`).',
    ],
    mistakes: [
      'Passing a plain `char` from a string: negative for bytes ≥ 0x80. Write `isdigit((unsigned char)c)`.',
      'Comparing the result with 1 (`if (isalpha(c) == 1)`). Just use `if (isalpha(c))`.',
      'Assuming `isdigit` accepts a sign or a decimal point. Handle `-` and `.` separately, or use `strtol`/`strtod`.',
    ],
    related: ['fn-toupper', 'fn-strlen'],
    lessons: ['m6-ctype'],
    aliases: ['isalpha', 'isalnum', 'isspace', 'isupper', 'islower', 'isxdigit', 'ispunct', 'isprint', 'iscntrl', 'isgraph', 'isblank', 'character class'],
  },
  {
    id: 'fn-toupper', name: 'toupper', cat: 'function', group: C, header: '<ctype.h>',
    syntax: 'int toupper(int c);\nint tolower(int c);',
    summary: 'Converts a lowercase letter to uppercase (toupper) or uppercase to lowercase (tolower); other values are returned unchanged.',
    explain: [
      '`toupper(\'a\')` returns `\'A\'`; for anything that is not a lowercase letter it returns the argument unchanged, so you can call it on every byte of a string without checking first. `tolower` is the reverse.',
      'They take and return an `int`. The same rule as the `is*` family applies: the argument must be `EOF` or an `unsigned char` value, so cast `char` values with `(unsigned char)` first. Assign the result back to a `char`.',
      'They work one character at a time. To compare two strings ignoring case, lower both characters inside the comparison loop. (POSIX also offers `strcasecmp` in `<strings.h>`.)',
    ],
    examples: [
      {
        title: 'Uppercase a string and compare case-insensitively',
        code: `#include <stdio.h>
#include <ctype.h>

static int ci_equal(const char *a, const char *b) {
    while (*a && tolower((unsigned char)*a) == tolower((unsigned char)*b))
        a++, b++;
    return tolower((unsigned char)*a) == tolower((unsigned char)*b);
}

int main(void) {
    char s[] = "admin-up 100g";
    for (char *p = s; *p; p++)
        *p = (char)toupper((unsigned char)*p);
    printf("%s\\n", s);
    printf("%d %d\\n", ci_equal("Ethernet0", "ETHERNET0"), ci_equal("eth", "ethernet"));
    return 0;
}
`,
        output: 'ADMIN-UP 100G\n1 0\n',
      },
      {
        title: 'One character at a time',
        code: `#include <ctype.h>
#include <stdio.h>

int main(void) {
    const char in[] = "a1Q-z";
    for (int i = 0; in[i]; i++) {
        unsigned char c = (unsigned char)in[i];
        printf("%c -> %c %c\\n", c, toupper(c), tolower(c));
    }
    return 0;
}
`,
        output: 'a -> A a\n1 -> 1 1\nQ -> Q q\n- -> - -\nz -> Z z\n',
        note: 'Characters that are not letters come back unchanged, and the result is an int, so cast it when storing into a char.',
      },
      {
        title: 'toupper returns the result, it does not change the string',
        code: `#include <ctype.h>
#include <stdio.h>

static void title_case(char *s) {
    int start = 1;
    for (; *s; s++) {
        if (start)
            *s = (char)toupper((unsigned char)*s);
        start = isspace((unsigned char)*s) != 0;
    }
}

int main(void) {
    char a[] = "hello world", b[] = "hello world";
    int r = toupper((unsigned char)a[0]);    /* a itself is unchanged */
    title_case(b);
    printf("r=%c a=%s\\nb=%s\\n", r, a, b);
    return 0;
}
`,
        output: 'r=H a=hello world\nb=Hello World\n',
        note: 'toupper takes a value and returns a new one; the string changes only when you assign the result back. Title case combines it with isspace.',
      },
    ],
    behavior: [
      'Returns the converted letter, or `c` unchanged if there is no conversion.',
      'Argument must be EOF or 0–255; a negative `char` is undefined behavior.',
      'Locale-dependent; in the "C" locale only ASCII a–z/A–Z change.',
    ],
    mistakes: [
      'Calling `toupper(s)` on a whole string. It converts one character; loop over the string.',
      'Ignoring the return value (`toupper(c);`). It does not modify its argument; assign `c = toupper(c)`.',
      'Passing a signed `char`. Cast to `unsigned char`.',
    ],
    related: ['fn-isdigit', 'fn-strcmp'],
    lessons: ['m6-ctype'],
    aliases: ['tolower', 'uppercase', 'lowercase', 'case insensitive', 'strcasecmp'],
  },

  // ───────────────────────────── <math.h> ─────────────────────────────
  {
    id: 'fn-sqrt', name: 'sqrt', cat: 'function', group: M, header: '<math.h>',
    syntax: 'double sqrt(double x);\nfloat sqrtf(float x);\nlong double sqrtl(long double x);',
    summary: 'Returns the non-negative square root of x.',
    explain: [
      '`sqrt` works on `double`; the `f` and `l` suffixed versions take `float` and `long double`. On x86-64 it compiles to a single `sqrtsd` instruction, which IEEE 754 requires to be **correctly rounded** (the nearest representable double).',
      'For a negative argument the result is NaN and a **domain error** occurs (`errno` may be set to `EDOM`). `sqrt(-0.0)` is `-0.0`.',
      'On Linux the math functions live in libm, so link with **`-lm`** (put it after the source file). gcc sometimes inlines `sqrt` and links fine without it, which hides the missing flag until another function is used.',
    ],
    examples: [
      {
        title: 'Distance between two points',
        flags: LM,
        code: `#include <stdio.h>
#include <math.h>

struct pt { double x, y; };

static double dist(struct pt a, struct pt b) {
    double dx = b.x - a.x, dy = b.y - a.y;
    return sqrt(dx * dx + dy * dy);
}

int main(void) {
    struct pt a = { 0, 0 }, b = { 3, 4 }, c = { 1, 1 };
    printf("%.1f\\n", dist(a, b));
    printf("%.6f\\n", dist(a, c));
    printf("%.0f\\n", sqrt(1e6));
    printf("%f\\n", sqrt(-1.0));
    return 0;
}
`,
        output: '5.0\n1.414214\n1000\n-nan\n',
        note: 'sqrt of a negative number is NaN; glibc prints this particular NaN as "-nan" because its sign bit is set.',
      },
      {
        title: 'Roots of a quadratic equation',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

static void solve(double a, double b, double c) {
    double d = b * b - 4 * a * c;
    if (d < 0) { printf("no real roots\\n"); return; }
    double r = sqrt(d);
    printf("x = %g, %g\\n", (-b + r) / (2 * a), (-b - r) / (2 * a));
}

int main(void) {
    solve(1, -3, 2);     /* (x-1)(x-2) */
    solve(1, 2, 5);
    return 0;
}
`,
        output: 'x = 2, 1\nno real roots\n',
        note: 'Check the discriminant before calling sqrt; a negative one means there are no real roots.',
      },
      {
        title: 'Integer square root of a large number',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

int main(void) {
    long long n = 999999999999999999LL;
    long long r = (long long)sqrt((double)n);
    printf("from sqrt: %lld (r*r <= n: %s)\\n", r, r * r <= n ? "yes" : "no");
    while (r * r > n) r--;
    while ((r + 1) * (r + 1) <= n) r++;
    printf("corrected: %lld\\n", r);
    return 0;
}
`,
        output: 'from sqrt: 1000000000 (r*r <= n: no)\ncorrected: 999999999\n',
        note: '999999999999999999 is not representable as a double, so sqrt sees 1e18 and returns exactly 1e9, one too many. Correct the estimate with integer arithmetic.',
      },
    ],
    behavior: [
      'Returns √x, correctly rounded.',
      'x < 0: returns NaN and raises a domain error (FE_INVALID).',
      '`sqrt(INFINITY)` is infinity; `sqrt(NAN)` is NaN.',
      'Link with `-lm`.',
    ],
    mistakes: [
      'Forgetting `-lm`: "undefined reference to `sqrt`". Add `-lm` after the source files.',
      'Passing an int expression that overflowed before conversion (`sqrt(a * a + b * b)` with big ints). Do the arithmetic in `double`.',
      'Comparing distances with `sqrt` when you only need ordering. Compare squared distances and skip the call.',
    ],
    related: ['fn-pow', 'fn-fabs', 'fn-isnan'],
    lessons: ['m6-math'],
    aliases: ['square root', 'sqrtf', 'sqrtl', 'hypot', 'distance', '-lm'],
  },
  {
    id: 'fn-pow', name: 'pow', cat: 'function', group: M, header: '<math.h>',
    syntax: 'double pow(double x, double y);',
    summary: 'Returns x raised to the power y as a double.',
    explain: [
      'C has no exponent operator (`^` is bitwise XOR). `pow(x, y)` computes x^y in floating point and always returns a **double**, even for integer arguments.',
      'Because the result is floating point, converting it back to an integer needs care. glibc\'s `pow` is correctly rounded in most cases, so `pow(10, 2)` is exactly 100.0, but some older or other libraries return 99.99999999999999, and `(int)` truncation then gives 99. Use `lround(pow(...))`, or for integer powers write a loop or a shift (`1u << n` for powers of two).',
      'Large results overflow to `HUGE_VAL` (infinity) with a range error. A negative base with a non-integer exponent (`pow(-8, 1.0/3)`) is a domain error and returns NaN; use `cbrt` for cube roots.',
    ],
    examples: [
      {
        title: 'Powers, roots and compound interest',
        flags: LM,
        code: `#include <stdio.h>
#include <math.h>

int main(void) {
    printf("2^10 = %.0f\\n", pow(2, 10));
    printf("2^-1 = %g\\n", pow(2, -1));
    printf("9^0.5 = %g\\n", pow(9, 0.5));
    printf("0.1^2 = %.17g\\n", pow(0.1, 2));
    printf("1000 at 5%% for 10 years = %.2f\\n", 1000 * pow(1.05, 10));
    printf("(-8)^(1/3) = %f, cbrt = %g\\n", pow(-8, 1.0 / 3), cbrt(-8));
    printf("rounded int: %ld\\n", lround(pow(10, 3)));
    return 0;
}
`,
        output: '2^10 = 1024\n2^-1 = 0.5\n9^0.5 = 3\n0.1^2 = 0.010000000000000002\n1000 at 5% for 10 years = 1628.89\n(-8)^(1/3) = -nan, cbrt = -2\nrounded int: 1000\n',
        note: '0.1 is not exactly representable, so its square is not exactly 0.01.',
      },
      {
        title: 'Decibels to a power ratio and back',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

int main(void) {
    double db[] = { 3, 10, -20 };
    for (int i = 0; i < 3; i++) {
        double ratio = pow(10.0, db[i] / 10.0);
        printf("%5.1f dB = x%.3f (back: %.1f dB)\\n", db[i], ratio, 10 * log10(ratio));
    }
    return 0;
}
`,
        output: '  3.0 dB = x1.995 (back: 3.0 dB)\n 10.0 dB = x10.000 (back: 10.0 dB)\n-20.0 dB = x0.010 (back: -20.0 dB)\n',
        note: 'A ratio of 10^(dB/10); log10 undoes it. Both come from <math.h> and need -lm.',
      },
      {
        title: 'Large integer powers lose precision',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

int main(void) {
    long long exact = 1;
    for (int i = 0; i < 39; i++) exact *= 3;
    long long viapow = (long long)pow(3, 39);
    printf("loop: %lld\\n", exact);
    printf("pow : %lld\\n", viapow);
    printf("1 << 10 = %d, pow(2, 10) = %.0f\\n", 1 << 10, pow(2, 10));
    return 0;
}
`,
        output: 'loop: 4052555153018976267\npow : 4052555153018976256\n1 << 10 = 1024, pow(2, 10) = 1024\n',
        note: '3^39 needs 62 bits but a double has 53, so pow returns a rounded value. Multiply in an integer type when you need every digit.',
      },
    ],
    behavior: [
      'Returns a double; `pow(x, 0)` is 1 for any x, even NaN.',
      'Overflow returns ±HUGE_VAL with a range error (`errno = ERANGE` on glibc).',
      'Negative finite x with non-integer y: domain error, NaN.',
      '`pow(0, negative)` is a pole error returning infinity.',
      'Link with `-lm`.',
    ],
    mistakes: [
      'Writing `2 ^ 8` for a power: that is XOR (10). Use `pow(2, 8)` or `1 << 8`.',
      'Casting `(int)pow(10, n)` and trusting the result on every libc. Use `lround`, or an integer loop for integer powers.',
      'Using `pow(x, 2)` in hot loops where `x * x` is clearer and cheaper.',
    ],
    related: ['fn-sqrt', 'fn-floor', 'fn-isnan'],
    lessons: ['m6-math', 'm1-float'],
    aliases: ['power', 'exponent', 'powf', 'exp', 'cbrt'],
  },
  {
    id: 'fn-fabs', name: 'fabs', cat: 'function', group: M, header: '<math.h>',
    syntax: 'double fabs(double x);',
    summary: 'Returns the absolute value of a floating-point number.',
    explain: [
      '`fabs` clears the sign bit of a double, so it is exact and cheap (one `andpd` instruction on x86-64). `abs` and `labs` in `<stdlib.h>` are for integers; passing a double to `abs` converts it to int and truncates.',
      'Its most important use is **comparing floating-point values with a tolerance**. Because most decimal fractions are not exact in binary, `0.1 + 0.2 == 0.3` is false. Compare `fabs(a - b) < eps` instead, choosing `eps` relative to the size of the numbers.',
    ],
    examples: [
      {
        title: 'Tolerance comparison and abs vs fabs',
        flags: LM,
        code: `#include <stdio.h>
#include <math.h>

int main(void) {
    double a = 0.1 + 0.2, b = 0.3;
    printf("a == b: %d\\n", a == b);
    printf("close : %d\\n", fabs(a - b) < 1e-9);
    printf("fabs(-2.5) = %.1f\\n", fabs(-2.5));
    printf("fabs(-0.0) = %.1f\\n", fabs(-0.0));
    return 0;
}
`,
        output: 'a == b: 0\nclose : 1\nfabs(-2.5) = 2.5\nfabs(-0.0) = 0.0\n',
      },
      {
        title: 'How far off is a measurement?',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

int main(void) {
    double expected = 20.0;
    double readings[] = { 19.6, 20.3, 18.9 };
    for (int i = 0; i < 3; i++) {
        double err = fabs(readings[i] - expected);
        printf("%.1f off by %.1f%s\\n", readings[i], err, err > 1.0 ? " (too far)" : "");
    }
    return 0;
}
`,
        output: '19.6 off by 0.4\n20.3 off by 0.3\n18.9 off by 1.1 (too far)\n',
        note: 'fabs of the difference is the distance between two values, whichever is larger.',
      },
      {
        title: 'INT_MIN has no positive int',
        flags: LM,
        code: `#include <limits.h>
#include <math.h>
#include <stdio.h>

int main(void) {
    int v = INT_MIN;
    printf("INT_MIN       = %d\\n", v);
    printf("INT_MAX       = %d\\n", INT_MAX);
    printf("fabs(INT_MIN) = %.0f\\n", fabs((double)v));
    long long safe = -(long long)v;       /* widen before negating */
    printf("as long long  = %lld\\n", safe);
    return 0;
}
`,
        output: 'INT_MIN       = -2147483648\nINT_MAX       = 2147483647\nfabs(INT_MIN) = 2147483648\nas long long  = 2147483648\n',
        note: 'abs(INT_MIN) would overflow (undefined), so it is not called. Converting to double first makes the magnitude representable.',
      },
    ],
    behavior: [
      'Returns |x|; exact, never fails.',
      '`fabs(-0.0)` is +0.0; `fabs(-INFINITY)` is infinity; `fabs(NaN)` is NaN.',
      'Link with `-lm` (often inlined, but do not rely on it).',
    ],
    mistakes: [
      'Calling `abs(x)` on a double: it truncates to int. Use `fabs`.',
      'Comparing floats with `==` after arithmetic. Use `fabs(a - b) < eps`.',
      'Using a fixed epsilon like 1e-9 for very large or tiny values. Scale it: `fabs(a - b) <= eps * fmax(fabs(a), fabs(b))`.',
    ],
    related: ['fn-floor', 'fn-sqrt', 'fn-isnan'],
    lessons: ['m6-math', 'm1-float'],
    aliases: ['absolute value', 'abs', 'labs', 'fabsf', 'epsilon', 'float compare'],
  },
  {
    id: 'fn-floor', name: 'floor', cat: 'function', group: M, header: '<math.h>',
    syntax: 'double floor(double x);\ndouble ceil(double x);\ndouble round(double x);\ndouble trunc(double x);',
    summary: 'Rounding functions: floor rounds down, ceil rounds up, round rounds to nearest (halves away from zero), trunc rounds toward zero.',
    explain: [
      'All four return a **double** holding an integral value; convert explicitly if you need an integer type (or use `lround`/`llround`, which return `long`/`long long`).',
      '```\nx       floor  ceil  round  trunc  (int)x\n 2.5      2      3     3      2      2\n-2.5     -3     -2    -3     -2     -2\n```',
      'A cast to int **truncates** toward zero, which is not the same as `floor` for negative numbers. `round` rounds halfway cases **away from zero**; `printf("%.0f")` instead uses the current rounding mode, round-half-to-even, so `printf("%.0f", 2.5)` prints 2.',
      'For money, binary doubles cannot represent most cents exactly (1.005 is really 1.00499999...). Round to cents with `round(x * 100) / 100` for display, but prefer storing whole cents in an integer.',
    ],
    examples: [
      {
        title: 'Compare the four, and round money',
        flags: LM,
        code: `#include <stdio.h>
#include <math.h>

int main(void) {
    double v[] = { 2.5, -2.5, 2.7, -2.2 };
    for (int i = 0; i < 4; i++)
        printf("%5.1f floor=%3.0f ceil=%3.0f round=%3.0f trunc=%3.0f int=%d\\n",
               v[i], floor(v[i]), ceil(v[i]), round(v[i]), trunc(v[i]), (int)v[i]);

    double price = 19.99 * 3;            /* 59.97 */
    long cents = lround(price * 100);
    printf("total %ld.%02ld\\n", cents / 100, cents % 100);
    printf("pages for 101 items, 20 per page: %.0f\\n", ceil(101 / 20.0));
    return 0;
}
`,
        output: '  2.5 floor=  2 ceil=  3 round=  3 trunc=  2 int=2\n -2.5 floor= -3 ceil= -2 round= -3 trunc= -2 int=-2\n  2.7 floor=  2 ceil=  3 round=  3 trunc=  2 int=2\n -2.2 floor= -3 ceil= -2 round= -2 trunc= -2 int=-2\ntotal 59.97\npages for 101 items, 20 per page: 6\n',
      },
      {
        title: 'Buckets and page counts',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

int main(void) {
    double latency[] = { 3.2, 17.9, 20.0, 29.99 };
    for (int i = 0; i < 4; i++)
        printf("%5.2f ms -> bucket %2.0f-%2.0f\\n", latency[i],
               floor(latency[i] / 10) * 10, floor(latency[i] / 10) * 10 + 10);
    double items = 25, per_page = 10;
    printf("pages: %.0f\\n", ceil(items / per_page));
    return 0;
}
`,
        output: ' 3.20 ms -> bucket  0-10\n17.90 ms -> bucket 10-20\n20.00 ms -> bucket 20-30\n29.99 ms -> bucket 20-30\npages: 3\n',
        note: 'floor maps a value to the start of its bucket; ceil counts the pages needed for the last partial page.',
      },
      {
        title: 'Integer division happens first',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

int main(void) {
    int items = 25, per_page = 10;
    printf("ceil(25 / 10)       = %.0f\\n", ceil(items / per_page));
    printf("ceil(25 / 10.0)     = %.0f\\n", ceil(items / (double)per_page));
    printf("integer (a+b-1)/b   = %d\\n", (items + per_page - 1) / per_page);
    double x = (0.7 + 0.1) * 10;
    printf("floor(%.17g) = %.0f\\n", x, floor(x));
    return 0;
}
`,
        output: 'ceil(25 / 10)       = 2\nceil(25 / 10.0)     = 3\ninteger (a+b-1)/b   = 3\nfloor(7.9999999999999991) = 7\n',
        note: '25 / 10 is integer division and already gives 2 before ceil sees it. Also, (0.7 + 0.1) * 10 is just below 8, so floor gives 7.',
      },
    ],
    behavior: [
      'All return a double; values already integral (and NaN/infinity) are returned unchanged.',
      '`round` rounds halves away from zero; `rint`/`nearbyint` use the current rounding mode (half-to-even by default).',
      '`lround`/`llround` return integer types; out-of-range results are a domain error.',
      'Converting a double to an int type when the value does not fit is undefined behavior.',
    ],
    mistakes: [
      'Using `(int)x` to floor negative numbers: `(int)-2.5` is -2. Use `floor`.',
      'Writing `ceil(a / b)` with ints: the integer division has already truncated. Use `ceil(a / (double)b)` or `(a + b - 1) / b`.',
      'Expecting `printf("%.0f", 0.5)` to print 1: it prints 0 (half-to-even). Call `round` first.',
    ],
    related: ['fn-fmod', 'fn-fabs', 'fn-pow'],
    lessons: ['m6-math', 'm3-conversions'],
    aliases: ['ceil', 'round', 'trunc', 'lround', 'rint', 'nearbyint', 'rounding', 'round money'],
  },
  {
    id: 'fn-fmod', name: 'fmod', cat: 'function', group: M, header: '<math.h>',
    syntax: 'double fmod(double x, double y);',
    summary: 'Returns the floating-point remainder of x / y, with the same sign as x.',
    explain: [
      'The `%` operator works only on integers. `fmod(x, y)` computes `x - n*y` where `n` is `x/y` **truncated toward zero**, so the result has the **sign of x** and magnitude less than `|y|`. This matches what `%` does for negative ints in C.',
      'The result is computed exactly (no rounding error in the subtraction), but the inputs themselves may not be what you typed: `fmod(1.0, 0.1)` is about 0.0999999, not 0, because 0.1 in binary is slightly more than one tenth.',
      'To wrap an angle or index into `[0, y)` you need to fix negative results: `r = fmod(x, y); if (r < 0) r += y;`. `remainder()` is a different function that rounds `n` to nearest and can return negative values for positive x.',
    ],
    examples: [
      {
        title: 'Sign of the result and wrapping angles',
        flags: LM,
        code: `#include <stdio.h>
#include <math.h>

static double wrap360(double deg) {
    double r = fmod(deg, 360.0);
    return r < 0 ? r + 360.0 : r;
}

int main(void) {
    printf("%g %g %g %g\\n", fmod(7, 3), fmod(-7, 3), fmod(7, -3), fmod(5.5, 2));
    printf("int: %d %d\\n", 7 % 3, -7 % 3);
    printf("wrap: %g %g %g\\n", wrap360(370), wrap360(-90), wrap360(720));
    printf("fmod(1, 0.1) = %.17g\\n", fmod(1.0, 0.1));
    return 0;
}
`,
        output: '1 -1 1 1.5\nint: 1 -1\nwrap: 10 270 0\nfmod(1, 0.1) = 0.09999999999999995\n',
      },
      {
        title: 'Split a duration into minutes and seconds',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

int main(void) {
    double t = 125.75;                       /* seconds */
    double minutes = floor(t / 60);
    double seconds = fmod(t, 60);
    printf("%.2f s = %.0f min %.2f s\\n", t, minutes, seconds);
    printf("fmod(7.5, 2) = %g\\n", fmod(7.5, 2));
    return 0;
}
`,
        output: '125.75 s = 2 min 5.75 s\nfmod(7.5, 2) = 1.5\n',
        note: 'fmod works on fractional values where % only accepts integers.',
      },
      {
        title: 'fmod versus remainder, and a zero divisor',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

int main(void) {
    printf("fmod(7, 4)      = %g\\n", fmod(7, 4));
    printf("remainder(7, 4) = %g\\n", remainder(7, 4));
    printf("fmod(5, 4)      = %g\\n", fmod(5, 4));
    printf("remainder(5, 4) = %g\\n", remainder(5, 4));
    double zero = 0.0;
    printf("isnan(fmod(5, 0)) = %d\\n", isnan(fmod(5, zero)) != 0);
    return 0;
}
`,
        output: 'fmod(7, 4)      = 3\nremainder(7, 4) = -1\nfmod(5, 4)      = 1\nremainder(5, 4) = 1\nisnan(fmod(5, 0)) = 1\n',
        note: 'fmod truncates the quotient, remainder rounds it to nearest, so remainder(7, 4) is -1. A zero divisor gives NaN, not a crash.',
      },
    ],
    behavior: [
      'Returns x − trunc(x/y)·y, exact, with the sign of x.',
      '`fmod(x, 0)` returns NaN with a domain error (unlike `%` by zero, it is not undefined).',
      '`fmod(±inf, y)` is NaN; `fmod(x, ±inf)` is x for finite x.',
      'Link with `-lm`.',
    ],
    mistakes: [
      'Using `%` on doubles: a compile error. Use `fmod`.',
      'Assuming the result is always non-negative. Add `y` when it is negative if you need a range `[0, y)`.',
      'Expecting `fmod(1.0, 0.1) == 0`. Decimal fractions are inexact; compare with a tolerance or work in integers.',
    ],
    related: ['fn-floor', 'fn-fabs'],
    lessons: ['m6-math'],
    aliases: ['modulo', 'remainder', 'float mod', 'fmodf'],
  },
  {
    id: 'fn-isnan', name: 'isnan', cat: 'function', group: M, header: '<math.h>',
    syntax: 'int isnan(real-floating x);   /* macro */\nint isinf(real-floating x);   /* macro */\nNAN  INFINITY  HUGE_VAL       /* macros */',
    summary: 'Macros that test whether a floating-point value is NaN or infinite, plus the NAN and INFINITY constants.',
    explain: [
      'IEEE 754 doubles have special values: **±infinity** (from overflow or `1.0 / 0.0`) and **NaN**, "not a number" (from `0.0 / 0.0`, `sqrt(-1)`, `inf - inf`). `INFINITY` and `NAN` are macros for them. `isnan` and `isinf` are type-generic macros that work on `float`, `double` and `long double`.',
      'NaN is **unequal to everything, including itself**: `x == NAN` is always false, and `x != x` is true only for NaN. That is why you need `isnan`. Comparisons `<`, `>` with NaN are also false, so a NaN can silently pass through `if (x > max)` checks.',
      'NaN propagates: any arithmetic with a NaN gives NaN, so one bad input can poison a whole calculation. Check inputs with `isnan`/`isfinite` at the boundary. Note that `-ffast-math` lets gcc assume NaNs never occur, which can turn `isnan` into a constant 0.',
    ],
    examples: [
      {
        title: 'Detecting NaN and infinity',
        flags: LM,
        code: `#include <stdio.h>
#include <math.h>

int main(void) {
    double zero = 0.0;
    double inf = 1.0 / zero, nan = zero / zero;
    printf("%f %f %f\\n", inf, -inf, INFINITY);
    printf("isinf=%d isnan=%d\\n", isinf(inf) != 0, isnan(nan) != 0);
    printf("NAN == NAN: %d, x != x: %d\\n", NAN == NAN, nan != nan);
    printf("isnan(inf - inf) = %d\\n", isnan(inf - inf) != 0);
    printf("isfinite(1e308 * 10) = %d\\n", isfinite(1e308 * 10) != 0);
    return 0;
}
`,
        output: 'inf -inf inf\nisinf=1 isnan=1\nNAN == NAN: 0, x != x: 1\nisnan(inf - inf) = 1\nisfinite(1e308 * 10) = 0\n',
      },
      {
        title: 'Skip missing samples marked as NaN',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

int main(void) {
    double v[] = { 1.5, NAN, 2.5, NAN, 5.0 };
    double sum = 0, naive = 0;
    int n = 0;
    for (int i = 0; i < 5; i++) {
        naive += v[i];
        if (isnan(v[i])) continue;
        sum += v[i];
        n++;
    }
    printf("naive sum: %f\\n", naive);
    printf("average of %d: %.2f\\n", n, sum / n);
    return 0;
}
`,
        output: 'naive sum: nan\naverage of 3: 3.00\n',
        note: 'One NaN in a sum makes the whole sum NaN, so filter with isnan before adding.',
      },
      {
        title: 'NaN poisons comparisons: a > b ? a : b vs fmax',
        flags: LM,
        code: `#include <math.h>
#include <stdio.h>

static double max2(double a, double b) { return a > b ? a : b; }

int main(void) {
    double n = NAN;
    printf("max2(NaN, 3) = %g\\n", max2(n, 3));
    printf("max2(3, NaN) = %g\\n", max2(3, n));
    printf("fmax(NaN, 3) = %g\\n", fmax(n, 3));
    printf("NaN < 3: %d, NaN >= 3: %d\\n", n < 3, n >= 3);
    return 0;
}
`,
        output: 'max2(NaN, 3) = 3\nmax2(3, NaN) = nan\nfmax(NaN, 3) = 3\nNaN < 3: 0, NaN >= 3: 0\n',
        note: 'Every comparison with NaN is false, so the result of the ternary depends on argument order. fmax ignores a NaN argument.',
      },
    ],
    behavior: [
      '`isnan(x)` is nonzero only for NaN; `isinf(x)` is nonzero for ±infinity (glibc\'s `isinf` returns -1 for -inf with some versions; test `!= 0`).',
      '`isfinite`, `isnormal` and `fpclassify` are related macros.',
      'NaN compares unequal to everything, itself included.',
      '`printf` prints infinity as `inf` and NaN as `nan` or `-nan`.',
      'Floating-point division by zero is not undefined on IEEE platforms like x86-64: it gives ±inf or NaN.',
    ],
    mistakes: [
      'Testing `if (x == NAN)`: always false. Use `isnan(x)`.',
      'Compiling with `-ffast-math` and expecting `isnan` to work. Do not use fast-math where NaN checks matter.',
      'Assuming integer division by zero gives infinity like floating point. Integer `/ 0` is undefined behavior (SIGFPE on x86-64).',
    ],
    related: ['fn-sqrt', 'fn-pow', 'fn-fabs'],
    lessons: ['m6-math', 'm1-float'],
    aliases: ['isinf', 'isfinite', 'NAN', 'INFINITY', 'HUGE_VAL', 'fpclassify', 'not a number', 'infinity'],
  },

  // ───────────────────────────── Other headers ─────────────────────────────
  {
    id: 'fn-assert', name: 'assert', cat: 'function', group: O, header: '<assert.h>',
    syntax: 'void assert(scalar expression);   /* macro */\nstatic_assert(constant-expression, "message");   /* C11 keyword macro */',
    summary: 'A macro that aborts the program with a diagnostic if expression is false, unless NDEBUG is defined.',
    explain: [
      '`assert(cond)` checks an assumption that must be true if the program is correct. If `cond` is 0 it prints something like `prog: file.c:12: main: Assertion \'n > 0\' failed.` to stderr and calls `abort()`, which raises SIGABRT (exit status 134 in a shell, and a core dump if enabled).',
      'If the macro `NDEBUG` is defined **before** `<assert.h>` is included (for example `-DNDEBUG` in release builds), `assert` expands to nothing and **the expression is not evaluated at all**. So never put needed side effects inside: `assert(fclose(f) == 0)` would not close the file in a release build.',
      'Asserts are for programmer errors (invariants, preconditions), not for runtime conditions like a missing file or bad user input, which need real error handling. For conditions known at compile time, `static_assert` (C11) checks during compilation, e.g. `static_assert(sizeof(int) == 4, "need 32-bit int");`.',
    ],
    examples: [
      {
        title: 'Preconditions and a compile-time check',
        code: `#include <stdio.h>
#include <assert.h>

static_assert(sizeof(int) == 4, "this code assumes 32-bit int");

static int average(const int *v, int n) {
    assert(v != NULL);
    assert(n > 0 && "average of an empty array");
    long sum = 0;
    for (int i = 0; i < n; i++) sum += v[i];
    return (int)(sum / n);
}

int main(void) {
    int v[] = { 10, 20, 30, 41 };
    printf("avg = %d\\n", average(v, 4));
    return 0;
}
`,
        output: 'avg = 25\n',
        note: 'The && "message" trick puts a readable message into the failure text, because a string literal is always true.',
      },
      {
        title: 'NDEBUG removes the whole expression',
        code: `#define NDEBUG
#include <stdio.h>
#include <assert.h>

int main(void) {
    int calls = 0;
    assert(++calls == 1);          /* not evaluated: NDEBUG is defined */
    assert(0);                     /* would abort, but compiled out */
    printf("calls = %d\\n", calls);
    return 0;
}
`,
        output: 'calls = 0\n',
      },
      {
        title: 'A failed assert aborts without flushing stdout',
        code: `#include <assert.h>
#include <stdio.h>

static int count = 0;

int main(void) {
    printf("checking...\\n");
    fflush(stdout);                 /* without this the line is lost */
    printf("this line is never flushed\\n");
    assert(count > 0);
    printf("not reached\\n");
    return 0;
}
`,
        output: 'checking...\n',
        note: 'The message "Assertion `n > 0\' failed" goes to stderr and abort() skips stdio flushing, so only output flushed before the assert reaches the pipe.',
      },
    ],
    behavior: [
      'Failing assertion: message to stderr with file, line, function and expression, then `abort()` (SIGABRT).',
      'With `NDEBUG` defined before including `<assert.h>`, expands to `((void)0)`; the argument is not evaluated.',
      'Output buffered in stdout is not flushed by `abort()`.',
      '`static_assert` fails at compile time and costs nothing at run time.',
    ],
    mistakes: [
      'Putting side effects in an assert (`assert(p = malloc(n))`). Do the work first, then `assert(p)`.',
      'Using assert to validate user input or I/O results. Use `if` and real error handling; asserts vanish under `-DNDEBUG`.',
      'Defining `NDEBUG` after `#include <assert.h>`: it has no effect. Define it first or on the command line.',
    ],
    related: ['fn-errno', 'fn-offsetof'],
    lessons: ['m6-errno-assert'],
    aliases: ['static_assert', '_Static_assert', 'NDEBUG', 'abort', 'invariant'],
  },
  {
    id: 'fn-offsetof', name: 'offsetof', cat: 'function', group: O, header: '<stddef.h>',
    syntax: 'size_t offsetof(type, member);   /* macro */',
    summary: 'A macro that gives the byte offset of a member from the start of a struct type.',
    explain: [
      '`offsetof(struct s, field)` is a compile-time constant of type `size_t`: how many bytes from the start of the struct the member begins. It reveals the **padding** the compiler inserts to keep each member aligned (on x86-64, an `int` at a multiple of 4, a `double` or pointer at a multiple of 8).',
      'Its classic systems use is **`container_of`**: given a pointer to a member embedded inside a larger struct, subtract the member\'s offset to get back the address of the whole struct. The Linux kernel\'s intrusive linked lists (`struct list_head`) are built on this.',
      '```\n#define container_of(ptr, type, member) \\\n    ((type *)((char *)(ptr) - offsetof(type, member)))\n```',
      'It is used on types, not objects, and works only on struct/union members (not bit-fields).',
    ],
    examples: [
      {
        title: 'See the padding',
        code: `#include <stdio.h>
#include <stddef.h>
#include <stdint.h>

struct pkt {
    uint8_t  type;     /* 1 byte, then 3 bytes padding */
    uint32_t len;
    uint8_t  flags;    /* 1 byte, then 7 bytes padding */
    uint64_t seq;
};

int main(void) {
    printf("type  %zu\\n", offsetof(struct pkt, type));
    printf("len   %zu\\n", offsetof(struct pkt, len));
    printf("flags %zu\\n", offsetof(struct pkt, flags));
    printf("seq   %zu\\n", offsetof(struct pkt, seq));
    printf("size  %zu\\n", sizeof(struct pkt));
    return 0;
}
`,
        output: 'type  0\nlen   4\nflags 8\nseq   16\nsize  24\n',
        note: 'Reordering the members largest-first would shrink the struct to 16 bytes.',
      },
      {
        title: 'container_of: from a member back to its struct',
        code: `#include <stdio.h>
#include <stddef.h>

#define container_of(ptr, type, member) \\
    ((type *)((char *)(ptr) - offsetof(type, member)))

struct node { struct node *next; };
struct iface { int ifindex; char name[16]; struct node link; };

int main(void) {
    struct iface a = { 1, "Ethernet0", { NULL } };
    struct iface b = { 2, "Ethernet4", { &a.link } };
    for (struct node *n = &b.link; n; n = n->next) {
        struct iface *i = container_of(n, struct iface, link);
        printf("%d %s\\n", i->ifindex, i->name);
    }
    return 0;
}
`,
        output: '2 Ethernet4\n1 Ethernet0\n',
      },
      {
        title: 'Table-driven field access',
        code: `#include <stddef.h>
#include <stdio.h>
#include <string.h>

struct port { char name[12]; int mtu; int speed; };

static const struct { const char *key; size_t off; } fields[] = {
    { "mtu", offsetof(struct port, mtu) },
    { "speed", offsetof(struct port, speed) },
};

int main(void) {
    struct port p = { "Ethernet0", 9100, 100000 };
    for (size_t i = 0; i < sizeof fields / sizeof fields[0]; i++) {
        int v;
        memcpy(&v, (char *)&p + fields[i].off, sizeof v);
        printf("%-5s @%zu = %d\\n", fields[i].key, fields[i].off, v);
    }
    return 0;
}
`,
        output: 'mtu   @12 = 9100\nspeed @16 = 100000\n',
        note: 'Storing offsetof values in a table lets one loop print any int field without naming it in code, the way config parsers map keys to struct members.',
      },
    ],
    behavior: [
      'Expands to an integer constant expression of type `size_t`.',
      'Offsets and padding are determined by the ABI (System V x86-64 on Linux).',
      'Undefined if `member` is a bit-field or if `type` is not a struct/union.',
    ],
    mistakes: [
      'Assuming a struct\'s size is the sum of its members\' sizes. Check `sizeof` and `offsetof`; padding is added for alignment.',
      'Doing `container_of` arithmetic on a typed pointer instead of `char *`, which scales the subtraction by the element size. Cast to `char *` first.',
      'Writing your own `&((type *)0)->member` hack. Use the standard `offsetof`.',
    ],
    related: ['fn-memcpy', 'fn-assert'],
    lessons: ['m7-containerof', 'm3-struct'],
    aliases: ['container_of', 'struct padding', 'alignment', 'member offset', 'stddef.h'],
  },
  {
    id: 'fn-errno', name: 'errno', cat: 'function', group: O, header: '<errno.h>',
    syntax: 'extern int errno;   /* really a macro: (*__errno_location()) */\nEDOM  ERANGE  EILSEQ  ENOENT  EACCES  EINVAL  ENOMEM  EINTR ...',
    summary: 'A thread-local int that library functions and system calls set to a positive error code when they fail.',
    explain: [
      'Many functions report failure with a special return value (`-1`, `NULL`, `EOF`) and store the **reason** in `errno`. The codes are positive constants from `<errno.h>`: `ENOENT` (no such file), `EACCES` (permission denied), `ENOMEM`, `ERANGE` (result out of range), and so on. `strerror(errno)` converts a code to text.',
      'Two rules matter. First, **check the return value first**: `errno` is only meaningful after a function has told you it failed. Successful calls are allowed to change `errno` to anything, and nothing ever resets it to 0. Second, **read it immediately**: a later `printf` or other call may overwrite it.',
      'Some functions, notably `strtol`/`strtoul`/`strtod`, have no distinct error return value. For them the pattern is: set `errno = 0` before the call, then check `errno == ERANGE` afterwards.',
      '`errno` is not a plain global: in glibc it is a macro for `(*__errno_location())`, which returns a pointer to a **thread-local** variable, so each thread has its own. Never declare `extern int errno;` yourself; include `<errno.h>`.',
    ],
    examples: [
      {
        title: 'strtol overflow: zero errno, call, then check',
        code: `#include <stdio.h>
#include <stdlib.h>
#include <errno.h>
#include <string.h>

static void parse(const char *s) {
    char *end;
    errno = 0;
    long v = strtol(s, &end, 10);
    if (errno == ERANGE)
        printf("%s: %s\\n", s, strerror(errno));
    else if (end == s)
        printf("%s: not a number\\n", s);
    else
        printf("%s: %ld\\n", s, v);
}

int main(void) {
    parse("1500");
    parse("99999999999999999999");
    parse("abc");
    return 0;
}
`,
        output: '1500: 1500\n99999999999999999999: Numerical result out of range\nabc: not a number\n',
      },
      {
        title: 'Check the return value, then errno',
        code: `#include <stdio.h>
#include <errno.h>

int main(void) {
    FILE *f = fopen("/definitely/missing.txt", "r");
    if (f == NULL) {
        if (errno == ENOENT)
            printf("missing file (ENOENT = %d)\\n", ENOENT);
        else
            printf("other error %d\\n", errno);
        return 1;
    }
    fclose(f);
    return 0;
}
`,
        output: 'missing file (ENOENT = 2)\n',
      },
      {
        title: 'Successful calls do not clear errno',
        code: `#include <errno.h>
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    FILE *f = fopen("missing.txt", "r");
    if (f) return 1;
    printf("after failed fopen     : errno=%d\\n", errno);
    long v = strtol("42", NULL, 10);
    printf("after strtol(\\"42\\")=%ld : errno=%d (stale)\\n", v, errno);
    return 0;
}
`,
        output: 'after failed fopen     : errno=2\nafter strtol("42")=42 : errno=2 (stale)\n',
        note: 'No library function sets errno to 0, so after a success errno can still hold an old value. Only read it after a call reports failure.',
      },
    ],
    behavior: [
      'Set to a positive value on failure by functions documented to do so; never set to 0 by any library function.',
      'Its value after a successful call is unspecified.',
      'Thread-local: each thread sees its own `errno`.',
      'Linux system call wrappers in glibc set `errno` from the negative value the kernel returns and make the call return -1.',
      'Error numbers (ENOENT = 2, EACCES = 13, ...) are Linux-specific values; always use the names.',
    ],
    mistakes: [
      'Checking `errno` without checking the return value first. Test the return value; consult `errno` only on failure.',
      'Forgetting `errno = 0` before `strtol`/`strtod`, then seeing a stale ERANGE from earlier. Reset it right before the call.',
      'Calling `printf` (or anything) before saving `errno`. Copy it to a local variable immediately.',
      'Declaring `extern int errno;` by hand. Include `<errno.h>`.',
    ],
    related: ['fn-strerror', 'fn-assert'],
    lessons: ['m6-errno-assert'],
    aliases: ['ENOENT', 'EACCES', 'EINVAL', 'ERANGE', 'EDOM', 'ENOMEM', 'EINTR', 'EAGAIN', 'error code', 'perror', '__errno_location'],
  },
  {
    id: 'fn-time', name: 'time', cat: 'function', group: O, header: '<time.h>',
    syntax: 'time_t time(time_t *tloc);\nclock_t clock(void);',
    summary: 'time returns the current calendar time in seconds since the Unix epoch; clock returns processor time used by the program.',
    explain: [
      '`time(NULL)` returns the number of seconds since 1970-01-01 00:00:00 UTC as a `time_t` (a 64-bit signed integer on x86-64 Linux, so no year-2038 problem there). If `tloc` is not NULL the value is also stored through it. It returns `(time_t)-1` on failure. Convert to broken-down fields with `localtime`/`gmtime` and format with `strftime`.',
      '`clock()` returns **CPU time** consumed by the process, in units of `CLOCKS_PER_SEC` (1,000,000 on POSIX). It is not wall-clock time: a program sleeping or waiting on I/O uses almost no CPU. Divide the difference of two readings by `CLOCKS_PER_SEC` to get seconds.',
      'For benchmarking wall time, POSIX `clock_gettime(CLOCK_MONOTONIC, ...)` is better: it has nanosecond resolution and does not jump when the system clock is adjusted. On Linux both `time` and `clock_gettime` are served by the vDSO without entering the kernel.',
    ],
    examples: [
      {
        title: 'Basic checks (deterministic)',
        code: `#include <stdio.h>
#include <time.h>

int main(void) {
    time_t now = time(NULL), copy;
    time(&copy);
    clock_t c0 = clock();
    volatile unsigned long sum = 0;
    for (unsigned long i = 0; i < 1000000; i++) sum += i;
    clock_t c1 = clock();

    printf("time_t is %zu bytes\\n", sizeof(time_t));
    printf("after 2020: %s\\n", now > 1577836800 ? "ok" : "no");
    printf("copy >= now: %s\\n", copy >= now ? "ok" : "no");
    printf("clock ok: %s\\n", c0 >= 0 && c1 >= c0 ? "ok" : "no");
    printf("CLOCKS_PER_SEC = %ld\\n", (long)CLOCKS_PER_SEC);
    return 0;
}
`,
        output: 'time_t is 8 bytes\nafter 2020: ok\ncopy >= now: ok\nclock ok: ok\nCLOCKS_PER_SEC = 1000000\n',
        note: 'Real programs print (c1 - c0) / (double)CLOCKS_PER_SEC; it is left out here because it changes every run.',
      },
      {
        title: 'Format a fixed timestamp with gmtime and strftime',
        code: `#include <stdio.h>
#include <time.h>

int main(void) {
    time_t t = 0;                 /* the epoch */
    char buf[64];
    strftime(buf, sizeof buf, "%Y-%m-%d %H:%M:%S UTC", gmtime(&t));
    printf("%s\\n", buf);
    t = 1700000000;
    strftime(buf, sizeof buf, "%Y-%m-%d %H:%M:%S UTC", gmtime(&t));
    printf("%s\\n", buf);
    return 0;
}
`,
        output: '1970-01-01 00:00:00 UTC\n2023-11-14 22:13:20 UTC\n',
      },
      {
        title: 'mktime normalizes out-of-range fields',
        code: `#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

int main(void) {
    if (setenv("TZ", "UTC", 1) != 0) return 1;
    tzset();
    struct tm t = { .tm_year = 2024 - 1900, .tm_mon = 0, .tm_mday = 32, .tm_hour = 12 };
    time_t when = mktime(&t);
    if (when == (time_t)-1) return 1;
    char buf[32];
    strftime(buf, sizeof buf, "%Y-%m-%d %A", &t);
    printf("%s, epoch %lld\\n", buf, (long long)when);
    return 0;
}
`,
        output: '2024-02-01 Thursday, epoch 1706788800\n',
        note: 'January 32 becomes February 1 and tm_wday is filled in. TZ is set to UTC so local time cannot change the result.',
      },
    ],
    behavior: [
      '`time` returns seconds since the epoch (UTC), or `(time_t)-1` on error.',
      '`clock` returns CPU time in `CLOCKS_PER_SEC` units, or `(clock_t)-1` if unavailable; it wraps on systems with 32-bit `clock_t`.',
      '`time_t` is 64-bit on x86-64 Linux.',
      '`gmtime` and `localtime` return pointers to static storage that the next call overwrites; use `gmtime_r`/`localtime_r` in threaded code.',
    ],
    mistakes: [
      'Measuring elapsed wall time with `clock()`; it counts CPU time only. Use `clock_gettime(CLOCK_MONOTONIC, ...)`.',
      'Doing integer division `(c1 - c0) / CLOCKS_PER_SEC`, which truncates to 0 for short runs. Divide by `(double)CLOCKS_PER_SEC`.',
      'Seeding `srand(time(NULL))` repeatedly in a loop: within one second you get the same sequence. Seed once.',
    ],
    related: ['fn-errno'],
    lessons: ['m6-time-signal'],
    aliases: ['clock', 'time_t', 'clock_t', 'CLOCKS_PER_SEC', 'epoch', 'gmtime', 'localtime', 'strftime', 'clock_gettime', 'difftime'],
  },
];
