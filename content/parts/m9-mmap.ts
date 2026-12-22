import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

// m9-mmap split into two parts: mapping a file into memory, then removing a mapping with munmap.
export const parts: Lesson[] = [
  L({
    id: 'm9-mmap.1', title: 'Map a file into memory',
    summary: 'mmap makes a range of addresses refer to a file. Ordinary loads and stores then read and change the file.',
    prerequisites: ['m9-fileio', 'm9-fork'],
    intro: [
      '`mmap` asks the kernel to make a range of your **virtual address space** refer to something: a file\'s contents, or fresh zero-filled memory. That range is a **mapping**, a window onto the file. Afterwards you use an ordinary pointer: `p[0]` reads the first byte of the file, and `p[0] = \'H\'` changes it, with no read() or write() call.',
      'The call is `mmap(addr, length, prot, flags, fd, offset)`. `addr` is usually NULL (the kernel chooses). `prot` gives the permissions: `PROT_READ`, `PROT_WRITE`, `PROT_EXEC`. `flags` holds exactly one of **MAP_SHARED / MAP_PRIVATE**. Shared: stores go into the file, seen by everyone who reads or maps it. Private: stores go into a copy nobody else sees. Add **MAP_ANONYMOUS**, with fd -1, for memory backed by no file. **On failure mmap returns MAP_FAILED, not NULL.**',
      'Mappings are made of whole **pages**: 4096 bytes on x86-64 Linux. The offset must be a multiple of the page size, and the length is rounded up to whole pages. Nothing is read at mmap time. The first access to each page causes a **page fault**, and the kernel then fills that page from its **page cache**, its in-RAM copy of the file.',
    ],
    terms: [
      { term: 'Mapping', meaning: 'A range of virtual addresses that refers to a file or to anonymous memory.' },
      { term: 'Page', meaning: 'The unit of mapping: 4096 bytes on x86-64 Linux.' },
      { term: 'MAP_SHARED / MAP_PRIVATE', meaning: 'Shared: stores reach the file and every other user of it. Private: stores go to a copy only this process sees.' },
      { term: 'MAP_ANONYMOUS', meaning: 'Memory not backed by a file; it starts as zeros.' },
      { term: 'MAP_FAILED', meaning: '(void *)-1, the error return of mmap. errno says why.' },
      { term: 'Page cache', meaning: 'The kernel\'s copy of file data in RAM, used by both read() and file mappings.' },
    ],
    program: { realOnly: true, note: 'The program writes "hello mmap" to a file it creates, maps it MAP_SHARED, reads p[0] through the mapping and then stores \'H\' there. read() on the same file at once sees "Hello mmap": the store changed the file. In the System calls tab: mmap(NULL, 11, PROT_READ|PROT_WRITE, MAP_SHARED, 3, 0), then no system call at all for p[0] or the store, then the read.', code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <sys/mman.h>
#include <unistd.h>

int main(void) {
    const char *path = "/tmp/m9-mmap-map.txt";
    int fd = open(path, O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (fd < 0 || write(fd, "hello mmap\n", 11) != 11) { perror("setup"); return 1; }
    char *p = mmap(NULL, 11, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    if (p == MAP_FAILED) { perror("mmap"); return 1; }
    printf("through the mapping: p[0] = '%c'\n", p[0]);
    p[0] = 'H';                                 // a plain store changes the file
    char buf[16];
    lseek(fd, 0, SEEK_SET);
    ssize_t n = read(fd, buf, sizeof buf);      // read() sees the store at once
    printf("read() sees: %.*s", (int)n, buf);
    munmap(p, 11);
    close(fd);
    unlink(path);
    return 0;
}
` },
    internals: [
      '**Record.** The kernel records each mapping as a **VMA** (virtual memory area): start, end, permissions, flags and the backing file. `cat /proc/<pid>/maps` lists a process\'s VMAs. mmap only creates the VMA.',
      '**Fault.** The page-table entries are filled in later, page by page, by the page-fault handler.',
      '**Share.** A shared file mapping and read() use the same page-cache pages. The store through p changes the page in the page cache, and read() copies from that same page. That is why read() sees "Hello" without msync. The kernel writes dirty pages back to the disk later; `msync(p, len, MS_SYNC)` forces it now.',
      '**Copy on write.** With MAP_PRIVATE, the pages start shared with the page cache but read-only in the page tables. The first write faults, the kernel copies the page, and only this process sees the copy. The file is not changed.',
    ],
    experiments: [
      'Example 1: in the program, change MAP_SHARED to MAP_PRIVATE. The store still changes p[0], but read() prints "hello mmap" with a small h. The store went into a private copy of the page, not into the file. Checked with gcc on x86-64 Linux.',
      'Example 2: `mmap(NULL, 100, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0)` succeeds and maps a whole page of zeros, 4096 bytes. The length is rounded up to the page size.',
      'Example 3: mmap with length 0 fails: it returns MAP_FAILED with errno EINVAL. A just-created empty file has nothing to map until something is written to it, or ftruncate gives it a size.',
      'Open the file with O_RDONLY and keep PROT_WRITE with MAP_SHARED. What does mmap return, and with which errno?',
    ],
    debug: {
      brief: 'A program opens a config file with O_RDONLY, maps it with `mmap(NULL, len, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0)`, checks `if (p == NULL) { perror("mmap"); return 1; }`, and then reads p[0]. It never prints an error, but it is killed by SIGSEGV at p[0]. Why does the check not catch the problem?',
      hint: 'What does mmap return on failure, and why did it fail here?',
      rootCause: 'A writable MAP_SHARED mapping needs a file opened for writing, so mmap fails with EACCES (checked with gcc on x86-64 Linux). On failure mmap returns MAP_FAILED, which is (void *)-1, not NULL, so the check passes and p[0] reads the invalid address -1.',
      fix: 'Compare with MAP_FAILED: `if (p == MAP_FAILED) { perror("mmap"); return 1; }`. And ask only for what you need: PROT_READ for a file you only read (or open it O_RDWR if you really must write).',
    },
    quiz: [
      { q: 'What does mmap return when it fails?', options: ['MAP_FAILED, which is (void *)-1', 'NULL', '0', 'It never fails'], answer: 0, explain: 'mmap returns MAP_FAILED on error and sets errno. Comparing with NULL misses the error.' },
      { q: 'A process maps a file with MAP_PRIVATE and stores into it. What does read() on the file then see?', options: ['The original bytes', 'The new bytes', 'Zeros', 'An error'], answer: 0, explain: 'MAP_PRIVATE is copy-on-write: the store goes into a private copy of the page and the file is not changed.' },
      { q: 'On x86-64 Linux, an anonymous mmap of 100 bytes succeeds. How many bytes are mapped?', options: ['4096', '100', '128', '65536'], answer: 0, explain: 'Mappings are whole pages, so the length is rounded up to 4096 bytes.' },
      { q: 'Why does read() see a byte stored through a MAP_SHARED mapping even before msync?', options: ['Both use the same page-cache page', 'mmap copies every store to the disk at once', 'read() always flushes mappings first', 'It does not see it'], answer: 0, explain: 'The mapping and read() share the kernel\'s page-cache copy of the file; msync only controls when it reaches the disk.' },
    ],
    practical: { task: 'Which mmap flag makes stores reach the file, so that other processes see them?', accept: ['map_shared', 'shared'], hint: 'The opposite of MAP_PRIVATE.', explain: 'With MAP_SHARED the mapping uses the file\'s page-cache pages directly, so every reader and mapper sees the same bytes.' },
  }),

  L({
    id: 'm9-mmap.2', title: 'Unmap',
    summary: 'munmap removes a mapping. The addresses become invalid, but data stored through a shared file mapping stays in the file.',
    prerequisites: ['m9-mmap.1'],
    intro: [
      '**munmap**, called as `munmap(addr, length)`, removes the mappings in a range of addresses and returns 0 on success. The address must be **page-aligned**, a multiple of the page size; otherwise it returns -1 with EINVAL. The length is rounded up to whole pages. You can unmap part of a mapping, for example one page out of three; the rest stays usable.',
      'After munmap the pointer still holds the old number, but nothing is mapped there. It is a **dangling pointer**, and touching it kills the process with **SIGSEGV**: a use-after-free with pages instead of heap blocks. Process exit (and exec) unmaps everything automatically.',
      '**A mapping and its fd are independent.** Closing the fd does not remove the mapping, which keeps its own reference to the file, and munmap does not close the fd. What was stored through a MAP_SHARED file mapping stays in the file after munmap.',
    ],
    terms: [
      { term: 'munmap', meaning: 'Removes the mappings in an address range: munmap(addr, length).' },
      { term: 'Page-aligned', meaning: 'A multiple of the page size (4096 on x86-64). munmap needs a page-aligned address.' },
      { term: 'Dangling pointer', meaning: 'A pointer whose memory is gone, here because the range was unmapped.' },
      { term: 'SIGSEGV', meaning: 'The signal for an access to an address that is not mapped, or not allowed (such as a store to a read-only page).' },
    ],
    program: { realOnly: true, note: 'The file gets a size of one page with ftruncate, is mapped, and the fd is closed straight away: the store of "kept" still works. munmap returns 0. msync on the old range never touches the memory; it only asks the kernel about the range, and the answer ENOMEM means nothing is mapped there now. Reading the file afterwards shows "kept": the data outlived the mapping. In the System calls tab: mmap, close(3), munmap(..., 4096) = 0 and msync(...) = -1 ENOMEM.', code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>
#include <unistd.h>
int main(void) {
    const char *path = "/tmp/m9-mmap-unmap.txt";
    int fd = open(path, O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (fd < 0 || ftruncate(fd, 4096) != 0) { perror("setup"); return 1; }
    char *p = mmap(NULL, 4096, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    if (p == MAP_FAILED) { perror("mmap"); return 1; }
    close(fd);                                  // the mapping keeps the file open
    memcpy(p, "kept", 4);                       // still works after close
    printf("munmap returned %d\n", munmap(p, 4096));
    int r = msync(p, 4096, MS_SYNC);            // asks about the range, does not touch it
    printf("msync on the old range: %d, %s\n", r, errno == ENOMEM ? "ENOMEM (nothing mapped)" : "other");
    char buf[5] = {0};
    fd = open(path, O_RDONLY);
    printf("file starts with: %s\n", read(fd, buf, 4) == 4 ? buf : "?");
    close(fd);
    unlink(path);
    return 0;
}
` },
    internals: [
      '**Remove.** munmap removes the VMAs, or the parts of them, in the range and clears their page-table entries.',
      '**Flush the TLB.** The CPU caches translations in the TLB, so the kernel must also flush those entries on the CPUs that may have cached them. That flush is part of why munmap (and mmap with many small regions) is not free.',
      '**Keep or free.** For a shared file mapping, dirty pages are not lost at munmap. They stay in the page cache and are written to the file later, so read() sees them at once. For a private or anonymous mapping, the pages are simply freed.',
      '**malloc.** glibc\'s malloc serves large requests (128 KiB and more by default) with an anonymous mmap, and free() of such a block calls munmap. That is why a use-after-free of a big malloc block often ends in SIGSEGV at once, while a small one silently reads stale data.',
    ],
    experiments: [
      'Example 1: map 3 pages, then `munmap(a + 4096, 4096)`. It returns 0 and only the middle page is gone; a[0] and a[8192] still work. A second munmap of the same range also returns 0: unmapping a range with nothing in it is not an error. Checked with gcc on x86-64 Linux.',
      'Example 2: `munmap(a + 1, 10)` returns -1 with errno EINVAL. The address is not a multiple of the page size.',
      'Example 3: `close(fd);` right after mmap, then `p[0] = \'x\';` works. The mapping holds its own reference to the file, so it outlives the fd. The program does exactly this.',
      'In the program, move close(fd) after munmap. Does the output change?',
    ],
    debug: {
      brief: 'make_greeting() maps one anonymous page, copies "hello" into it, calls munmap(buf, 4096) "to clean up", and returns buf. main prints "got a pointer back", then printf("greeting: %s\\n", g) kills the program with a segmentation fault. Why?',
      hint: 'What does munmap do to the addresses? Is the pointer value itself still meaningful?',
      rootCause: 'munmap removed the mapping before the caller used it. g still holds the old address, but no memory is mapped there, so printf\'s read of the string faults and the process is killed by SIGSEGV. It is a use-after-free with pages instead of heap blocks.',
      fix: 'Unmap only when the data is no longer needed: return the buffer, and let the caller call munmap(g, 4096) after printing. Document which function owns the mapping.',
    },
    quiz: [
      { q: 'A program calls munmap(p, 4096) and then reads p[0]. What happens?', options: ['The process gets SIGSEGV', 'It reads the old byte', 'It reads 0', 'munmap fails because p is still in use'], answer: 0, explain: 'Nothing is mapped at that address any more, so the access faults and the kernel sends SIGSEGV.' },
      { q: 'A program maps a file, then calls close(fd). What happens to the mapping?', options: ['It still works: it holds its own reference to the file', 'It is removed', 'It becomes read-only', 'Its next access gives SIGBUS'], answer: 0, explain: 'Mappings and fds are independent: only munmap (or exit/exec) removes a mapping.' },
      { q: 'What does munmap(p + 1, 10) return when p is page-aligned?', options: ['-1 (EINVAL)', '0', '10', '4095'], answer: 0, explain: 'munmap needs a page-aligned address; p + 1 is not one. Checked with gcc on x86-64 Linux.' },
      { q: 'Data was stored through a MAP_SHARED file mapping, then munmap was called. Is the data in the file?', options: ['Yes', 'No, it is discarded', 'Only after msync', 'Only if the fd is still open'], answer: 0, explain: 'The stores went into the file\'s page-cache pages, which stay after munmap and are written to the disk later.' },
    ],
    practical: { task: 'What does munmap return on success?', accept: ['0', 'zero'], hint: 'The program prints it.', explain: 'munmap returns 0 on success and -1 with errno on error (for example EINVAL for an address that is not page-aligned).' },
  }),
];
