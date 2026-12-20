// REAL data captured for the module 5 memory-map lab. Do not edit by hand: re-run the program and paste.
// Machine: x86-64, Ubuntu 24.04, Linux 7.0.0-43-generic, gcc 13.3.0, glibc 2.39; built with gcc -std=c17 -g -O0 -Wall -Wextra.
// The program's path in the maps lines was shortened to ./maps. ASLR (randomize_va_space = 2) was on.

export const MAPS_SOURCE = `#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <sys/mman.h>

int counter = 42;            /* .data: initialized global          */
int zeroed[1000];            /* .bss: zero-initialized global      */
const char banner[] = "hi";  /* .rodata: read-only constant        */

int main(void) {
    int local = 7;                                   /* stack */
    int *heap = malloc(64);                          /* heap (brk) */
    void *big = mmap(NULL, 1 << 20, PROT_READ | PROT_WRITE,
                     MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);   /* anonymous mmap */
    printf("main    (text)   %p\\n", (void *)main);
    printf("banner  (rodata) %p\\n", (void *)banner);
    printf("counter (data)   %p\\n", (void *)&counter);
    printf("zeroed  (bss)    %p\\n", (void *)zeroed);
    printf("heap    (heap)   %p\\n", (void *)heap);
    printf("big     (mmap)   %p\\n", big);
    printf("printf  (libc)   %p\\n", (void *)printf);
    printf("local   (stack)  %p\\n", (void *)&local);
    fflush(stdout);
    FILE *f = fopen("/proc/self/maps", "r");
    char line[512];
    while (fgets(line, sizeof line, f)) fputs(line, stdout);
    fclose(f);
    free(heap);
    munmap(big, 1 << 20);
    return 0;
}
`;

export const MAPS_RUN1 = `main    (text)   0x557156b43279
banner  (rodata) 0x557156b44004
counter (data)   0x557156b46010
zeroed  (bss)    0x557156b46040
heap    (heap)   0x557169ad72a0
big     (mmap)   0x7f421ec72000
printf  (libc)   0x7f421ea60100
local   (stack)  0x7ffcd6eea594
557156b42000-557156b43000 r--p 00000000 fd:02 89526481                   ./maps
557156b43000-557156b44000 r-xp 00001000 fd:02 89526481                   ./maps
557156b44000-557156b45000 r--p 00002000 fd:02 89526481                   ./maps
557156b45000-557156b46000 r--p 00002000 fd:02 89526481                   ./maps
557156b46000-557156b47000 rw-p 00003000 fd:02 89526481                   ./maps
557169ad7000-557169af8000 rw-p 00000000 00:00 0                          [heap]
7f421ea00000-7f421ea28000 r--p 00000000 fd:02 75522967                   /usr/lib/x86_64-linux-gnu/libc.so.6
7f421ea28000-7f421ebb0000 r-xp 00028000 fd:02 75522967                   /usr/lib/x86_64-linux-gnu/libc.so.6
7f421ebb0000-7f421ebff000 r--p 001b0000 fd:02 75522967                   /usr/lib/x86_64-linux-gnu/libc.so.6
7f421ebff000-7f421ec03000 r--p 001fe000 fd:02 75522967                   /usr/lib/x86_64-linux-gnu/libc.so.6
7f421ec03000-7f421ec05000 rw-p 00202000 fd:02 75522967                   /usr/lib/x86_64-linux-gnu/libc.so.6
7f421ec05000-7f421ec12000 rw-p 00000000 00:00 0 
7f421ec72000-7f421ed75000 rw-p 00000000 00:00 0 
7f421ed85000-7f421ed87000 rw-p 00000000 00:00 0 
7f421ed87000-7f421ed8b000 r--p 00000000 00:00 0                          [vvar]
7f421ed8b000-7f421ed8d000 r--p 00000000 00:00 0                          [vvar_vclock]
7f421ed8d000-7f421ed8f000 r-xp 00000000 00:00 0                          [vdso]
7f421ed8f000-7f421ed90000 r--p 00000000 fd:02 75522950                   /usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2
7f421ed90000-7f421edbb000 r-xp 00001000 fd:02 75522950                   /usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2
7f421edbb000-7f421edc5000 r--p 0002c000 fd:02 75522950                   /usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2
7f421edc5000-7f421edc7000 r--p 00036000 fd:02 75522950                   /usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2
7f421edc7000-7f421edc9000 rw-p 00038000 fd:02 75522950                   /usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2
7ffcd6ecb000-7ffcd6eec000 rw-p 00000000 00:00 0                          [stack]
ffffffffff600000-ffffffffff601000 --xp 00000000 00:00 0                  [vsyscall]
`;

// The first lines of a second run of the same binary, a moment later.
export const MAPS_RUN2_VARS = `main    (text)   0x55b9b005c279
banner  (rodata) 0x55b9b005d004
counter (data)   0x55b9b005f010
zeroed  (bss)    0x55b9b005f040
heap    (heap)   0x55b9ec2d42a0
big     (mmap)   0x7fb4f842d000
printf  (libc)   0x7fb4f8260100
local   (stack)  0x7ffc82e115c4
`;
