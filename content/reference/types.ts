// The programming reference: one entry per keyword, operator, type, format specifier, library function or
// system call. Every example is a complete program whose stdout is checked against gcc by
// tests/reference.test.ts, so the outputs shown on the site are real.

export type RefCat = 'keyword' | 'operator' | 'type' | 'format' | 'function' | 'syscall';

export interface RefExample {
  /** short heading, e.g. "Copy a struct" */
  title?: string;
  /** a complete C17 program; compiled with gcc -std=c17 -Wall -Wextra and must produce no warnings */
  code: string;
  /** its exact standard output */
  output: string;
  /** text given to the program's standard input */
  stdin?: string;
  /** one or two sentences on what to notice */
  note?: string;
  /** extra gcc flags, e.g. ['-lm'] or ['-pthread'] */
  flags?: string[];
}

export interface RefEntry {
  /** URL slug: kw-static, op-bitwise-and, type-int, fmt-d, fn-memcpy, sys-read */
  id: string;
  /** what the learner searches for and sees as the title: static, &, int, %d, memcpy, read */
  name: string;
  cat: RefCat;
  /** sub-group shown in the index, e.g. "Storage class", "Bitwise", "<string.h>", "Files" */
  group: string;
  /** header to include, for functions and system calls */
  header?: string;
  /** grammar or prototype, as it would appear in code */
  syntax: string;
  /** one sentence: what it is or does */
  summary: string;
  /** explanation paragraphs; `code` and **bold** are rendered */
  explain: string[];
  examples: RefExample[];
  /** important behavior: return values, errno, edge cases, undefined behavior, x86-64 Linux specifics */
  behavior: string[];
  /** common mistakes, each with what to do instead */
  mistakes: string[];
  /** other entry ids */
  related?: string[];
  /** lesson ids that teach it */
  lessons?: string[];
  /** extra search words */
  aliases?: string[];
}

export const CAT_LABEL: Record<RefCat, string> = {
  keyword: 'Keywords', operator: 'Operators', type: 'Data types', format: 'Format specifiers', function: 'Library functions', syscall: 'System calls',
};
