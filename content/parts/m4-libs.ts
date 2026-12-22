import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 4, status: 'ready' });
const C = String.raw;

// m4-libs split into two parts. Every transcript quoted here was captured on x86-64 Ubuntu 24.04 with
// gcc 13.3.0 (Ubuntu 13.3.0-6ubuntu2~24.04.2), GNU binutils 2.42 and glibc 2.39, compiling with -std=c17 and
// no optimisation. Files: util.c (int counter; int add(int, int)), mul.c (int mul(int, int)) and main.c,
// which calls add(2, 3) and prints r=5 counter=1 (the same files as m4-linking.1, plus mul.c).
export const parts: Lesson[] = [
  L({
    id: 'm4-libs.1', title: 'Archive',
    summary: 'A static library is an ar archive of object files. The linker copies in only the members that resolve undefined symbols.',
    prerequisites: ['m4-linking'],
    intro: [
      "A **library** is a package of compiled code that many programs reuse. The simplest kind is a **static library (.a)**, a file named `libname.a`. It is an **archive**: a bundle of `.o` files plus an index of the symbols they define, like a toolbox with a contents list taped to the lid. The archiver **ar** builds it: `ar rcs libutil.a util.o mul.o`.",
      "A program names a library with the options **-L / -l**. `-lutil` means \"look for libutil\", and `-L dir` adds a directory to search. So `gcc main.c -L. -lutil -o prog` links main.c with ./libutil.a.",
      "The linker does not copy the whole archive. A **member** is one of the .o files inside it, and **a member is copied only if it defines a symbol that is still undefined.** If main.c calls only add, util.o is copied in and mul.o is left out. The linker also reads its inputs left to right, so a library must come after the files that use it.",
    ],
    terms: [
      { term: 'Static library (.a)', meaning: 'An ar archive of object files plus a symbol index. Needed members are copied into the program at link time.' },
      { term: 'ar', meaning: 'The archiver. ar rcs libx.a a.o b.o creates or updates an archive (r insert, c create, s write the index); ar t lists its members.' },
      { term: 'Member', meaning: 'One object file stored inside an archive.' },
      { term: '-L / -l', meaning: '-Ldir adds a library search directory; -lname looks for libname.so or libname.a.' },
    ],
    program: {
      code: C`#include <stdio.h>

/* ---- member util.o of libutil.a ---- */
int counter = 0;
int add(int a, int b) { counter++; return a + b; }

/* ---- member mul.o of libutil.a ---- */
int mul(int a, int b) { return a * b; }

/* ---- main.c: uses add only ---- */
int main(void) {
    int r = add(2, 3);
    printf("r=%d counter=%d\n", r, counter);
    return 0;
}
`,
      note: 'One file standing for three: util.c, mul.c and main.c. In the real build util.o and mul.o go into libutil.a, and main.c is linked against it. main calls add and reads counter, both from util.o, and never calls mul, so from the archive only util.o would be copied. The output, r=5 counter=1, is the same either way; nm shows the difference (see the examples).',
    },
    internals: [
      "**Pack.** `$ gcc -std=c17 -c util.c mul.c` · `$ ar rcs libutil.a util.o mul.o` · `$ ar t libutil.a` → `util.o`, `mul.o` · `$ nm -A libutil.a` → `libutil.a:util.o:0000000000000000 T add`, `libutil.a:util.o:0000000000000000 B counter`, `libutil.a:mul.o:0000000000000000 T mul`. The `s` in `rcs` writes the symbol index the linker uses to find which member defines a name.",
      "**Scan.** ld reads its inputs once, left to right, keeping a list of undefined symbols. When it reaches an archive it pulls out the members that define names on that list, then moves on. An archive placed before the objects that need it is passed while the list is still empty. Details (optional): for libraries that depend on each other in a cycle, list one twice or wrap them in `-Wl,--start-group ... -Wl,--end-group`.",
      "**Copy.** `$ gcc -std=c17 main.c -L. -lutil -o prog_static_lib` · `$ ./prog_static_lib` → `r=5 counter=1` · `$ nm prog_static_lib` shows `000000000000118d T add` and `0000000000004014 B counter` and no mul. Members are copied whole: counter came along because it is in util.o with add, whether or not main used it.",
    ],
    experiments: [
      'Example 1: linking the objects directly, `gcc -std=c17 main.c util.o mul.o -o prog_objs`, copies every object. `nm prog_objs` shows add, counter and `00000000000011b4 T mul`, and the file is 16 112 bytes against 16 056 for prog_static_lib (gcc 13.3). Through the archive, the unused mul.o was left out.',
      'Example 2: `ar t libutil.a` prints the member names, `util.o` and `mul.o`, one per line. An archive is only a container: nothing in it is linked yet.',
      'Example 3: `gcc -std=c17 -lutil main.c -L. -o bad` (library first) fails with `main.c:(.text+0x17): undefined reference to \'add\'` and `undefined reference to \'counter\'`, although nm shows add in the archive. Moving `-lutil` after main.c fixes it.',
      'In the program, call mul(2, 3) as well. Which members would the archive link copy now?',
    ],
    debug: {
      brief: 'The build `gcc -O2 -lutil main.c -L. -o prog` (libutil.a in the current directory defines add and counter) fails with `undefined reference to \'add\'` and `undefined reference to \'counter\'`. The library clearly contains add (`nm -A libutil.a` shows `libutil.a:util.o:0000000000000000 T add`). Why does the link fail?',
      hint: 'ld processes its inputs left to right. When it reads libutil.a, which symbols are undefined so far?',
      rootCause: 'When ld scans libutil.a, no object has been read yet, so nothing is undefined and no member is pulled out. Then main.o arrives with U add and U counter, but the archive has already been passed.',
      fix: 'Put libraries after the objects that use them: gcc -O2 main.c -L. -lutil -o prog.',
    },
    quiz: [
      { q: 'libutil.a contains util.o and mul.o. main.c only calls add (in util.o). What is copied into the program?', options: ['util.o only', 'Both members', 'Nothing: archives are loaded at run time', 'Only the add function, not counter'], answer: 0, explain: 'The linker extracts whole members that resolve undefined symbols. util.o comes with everything in it, including counter.' },
      { q: 'Which command order links main.c with libutil.a in the current directory?', options: ['gcc main.c -L. -lutil', 'gcc -lutil main.c -L.', 'gcc -L. -lutil main.c', 'gcc -lutil -L. main.c'], answer: 0, explain: 'The library must come after main.c, so that add is already undefined when ld reads the archive. -L. may come anywhere before it.' },
      { q: 'In `ar rcs libutil.a util.o mul.o`, what does the s do?', options: ['Writes the symbol index', 'Strips debug information', 'Makes a shared library', 'Sorts the members'], answer: 0, explain: 'r inserts members, c creates the archive without a warning, s writes the index of defined symbols.' },
      { q: 'What does `-lutil` tell gcc?', options: ['Link with a library named libutil (.so or .a)', 'Compile util.c', 'Add the directory util to the search path', 'Load util at run time with dlopen'], answer: 0, explain: '-lname searches the -L directories and then the default ones for libname.so or libname.a.' },
    ],
    practical: { task: 'Which ar command lists the members of libutil.a?', accept: ['ar t libutil.a', 'ar -t libutil.a', 'ar tv libutil.a'], hint: 'ar uses one-letter operations: r to insert, t to list.', explain: 'ar t prints one member name per line: util.o and mul.o.' },
  }),

  L({
    id: 'm4-libs.2', title: 'Shared library',
    summary: 'A shared library is position-independent code linked with -shared. The dynamic loader must find it every time the program starts.',
    prerequisites: ['m4-libs.1'],
    intro: [
      "A **shared library (.so)**, a file named `libname.so`, is built from the same sources as an archive. It is compiled with **-fPIC** (position-independent code) and linked with **-shared**: `gcc -fPIC -shared util.c mul.c -o libutil.so`. A program linked against it does not copy the code; it records `NEEDED libutil.so`, just as it records libc.so.6. An archive is a photocopy; a shared library is a library card.",
      "**-L only helps the linker.** When the program runs, the dynamic loader searches its own list of directories, and the current directory is not on it. So a freshly built program fails before main: `./prog_shared: error while loading shared libraries: libutil.so: cannot open shared object file: No such file or directory`. Setting **LD_LIBRARY_PATH**=. adds the directory for that run. An **rpath / runpath** stored inside the executable (`-Wl,-rpath,dir`) does the same job permanently.",
      "Real libraries also carry a **SONAME**, the name they declare for themselves (libc.so.6). A program records that name in NEEDED.",
      "If both libutil.so and libutil.a are in a search directory, `-lutil` picks the .so unless you pass `-static`. A program can also load a library while it runs and look a function up by name, with **dlopen / dlsym**. Plug-in systems work this way; the program below does it with the maths library.",
    ],
    terms: [
      { term: 'Shared library (.so)', meaning: 'A shared object: an ELF file mapped into processes at run time and shared between them.' },
      { term: '-fPIC', meaning: 'Generate position-independent code, which works at any load address. Required for shared library code.' },
      { term: '-shared', meaning: 'Tell the linker to produce a shared library instead of an executable.' },
      { term: 'LD_LIBRARY_PATH', meaning: 'Environment variable listing extra directories for the dynamic loader to search.' },
      { term: 'rpath / runpath', meaning: 'Search directories stored inside the executable (-Wl,-rpath,dir).' },
      { term: 'SONAME', meaning: 'The name a shared library declares for itself (e.g. libc.so.6); programs record it in NEEDED.' },
      { term: 'dlopen / dlsym', meaning: 'Load a shared library while the program runs, and look up a symbol in it by name.' },
    ],
    program: {
      realOnly: true,
      code: C`#define _GNU_SOURCE
#include <stdio.h>
#include <dlfcn.h>

int main(void) {
    void *lib = dlopen("libm.so.6", RTLD_NOW);     // map the maths library now
    if (!lib) { printf("dlopen failed\n"); return 1; }

    double (*f)(double);
    *(void **)&f = dlsym(lib, "sqrt");             // look sqrt up by name (POSIX idiom)
    if (!f) { printf("dlsym failed\n"); return 1; }
    printf("sqrt(2) via dlsym = %.6f\n", f(2.0));

    printf("lookup of \"sqrtx\": %s\n", dlsym(lib, "sqrtx") ? "found" : "not found");
    printf("dlopen of libm.so.99: %s\n", dlopen("libm.so.99", RTLD_NOW) ? "loaded" : "failed");
    dlclose(lib);
    return 0;
}
`,
      note: 'Runs with real gcc (the simulator cannot load libraries). dlopen asks the dynamic loader to map libm.so.6 while the program is running; dlsym returns the address of sqrt in it, or NULL for a name it does not define (sqrtx). A library that does not exist (libm.so.99) makes dlopen return NULL. dlopen is POSIX, not ISO C; since glibc 2.34 it is in libc itself, so no -ldl is needed. The *(void **)&f form stores dlsym\'s result in a function pointer without the cast that gcc -Wpedantic warns about.',
    },
    internals: [
      "**Compile.** Why -fPIC? A shared library is mapped at a different address in each process, but its code pages should be identical so they can be shared in physical memory. PIC code reaches its own functions and data relative to the instruction pointer, and other modules' symbols through a table the loader fills in. Without -fPIC, `gcc -shared util.c` failed here: `relocation R_X86_64_PC32 against symbol 'counter' can not be used when making a shared object; recompile with -fPIC`.",
      "**Link and run.** Transcript (gcc 13.3): `$ gcc -std=c17 -fPIC -shared util.c mul.c -o libutil.so` · `$ gcc -std=c17 main.c -L. -lutil -o prog_shared` · `$ ./prog_shared` → `error while loading shared libraries: libutil.so: cannot open shared object file: No such file or directory` (exit status 127) · `$ LD_LIBRARY_PATH=. ./prog_shared` → `r=5 counter=1`. `readelf -d prog_shared` shows `(NEEDED) Shared library: [libutil.so]` and `[libc.so.6]`; `nm -D libutil.so` lists the exported symbols add, counter and mul.",
      "**Search.** The loader searches, in order: the executable's DT_RPATH (only if it has no DT_RUNPATH), `LD_LIBRARY_PATH`, DT_RUNPATH, the cache `/etc/ld.so.cache` (built by `ldconfig`), then the default directories (on Ubuntu x86-64 the system libraries live in `/lib/x86_64-linux-gnu`). Linking with `-Wl,-rpath,'$ORIGIN'` stored `(RUNPATH) Library runpath: [$ORIGIN]`, meaning \"the executable's own directory\", and that program ran without LD_LIBRARY_PATH.",
      "**Name.** Details (optional): real libraries carry a SONAME (`readelf -d` on libc.so.6 shows `Library soname: [libc.so.6]`). Our test libutil.so has none, so programs record its file name.",
    ],
    experiments: [
      'Example 1: `ldd prog_shared` without LD_LIBRARY_PATH lists `libutil.so => not found`, then libc.so.6 and the loader. With `LD_LIBRARY_PATH=. ldd prog_shared` the line becomes `libutil.so => ./libutil.so`. ldd shows the loader\'s search result before you run anything.',
      'Example 2: `gcc -std=c17 main.c -L. -lutil -Wl,-rpath,\'$ORIGIN\' -o prog_rpath` stores the search directory in the program. `./prog_rpath` prints `r=5 counter=1` with no environment variable, and keeps working if the program and libutil.so move together.',
      'Example 3: in the program, `dlsym(lib, "sqrtx")` returns NULL because libm.so.6 defines no symbol named sqrtx, so the program prints `lookup of "sqrtx": not found`. dlerror() would give the reason as text.',
      'Change "sqrt" to "cos" and print f(0.0). What value do you expect?',
    ],
    debug: {
      brief: 'A program was linked with `gcc main.c -L/opt/netlib/lib -lnet -o netd` and links without error. On the same machine, `./netd` fails at once: `error while loading shared libraries: libnet.so: cannot open shared object file: No such file or directory`. The file /opt/netlib/lib/libnet.so exists. Why?',
      hint: 'Which program uses the -L option, and which program loads libnet.so when netd starts?',
      rootCause: '-L tells only the linker where to find libraries at build time. At run time the dynamic loader searches its own list (rpath, LD_LIBRARY_PATH, runpath, /etc/ld.so.cache, the default directories), and /opt/netlib/lib is on none of them.',
      fix: 'Link with -Wl,-rpath,/opt/netlib/lib, or run with LD_LIBRARY_PATH=/opt/netlib/lib, or add the directory to /etc/ld.so.conf and run ldconfig.',
    },
    quiz: [
      { q: 'A program linked with `-L/opt/mylib -lfoo` fails at run time with "cannot open shared object file". Why?', options: ['-L only affects the linker, not the run-time loader', '-L was ignored by ld', 'libfoo.so must be renamed libfoo.a', 'Shared libraries need -static'], answer: 0, explain: 'Use an rpath, LD_LIBRARY_PATH, or install the library where the loader searches.' },
      { q: 'Both libfoo.a and libfoo.so are in the search directory. What does `gcc main.c -L. -lfoo` use by default?', options: ['libfoo.so', 'libfoo.a', 'Both', 'Neither: it is an error'], answer: 0, explain: 'ld prefers the shared library unless -static (or -Bstatic) is given.' },
      { q: 'Why is code for a shared library compiled with -fPIC?', options: ['It is mapped at a different address in each process, so it must work at any address', 'It makes the code run faster', 'It copies the library into the program', 'It adds the library to LD_LIBRARY_PATH'], answer: 0, explain: 'Position-independent code uses no absolute addresses, so the same code pages work wherever the library is mapped.' },
      { q: 'What does dlsym return for a name the library does not define?', options: ['NULL', 'The address of the first function in the library', '-1', 'It stops the program'], answer: 0, explain: 'dlsym returns NULL and dlerror() describes the failure. Calling through that NULL pointer would be undefined behaviour.' },
    ],
    practical: { task: 'Which environment variable lets ./prog_shared find libutil.so in the current directory? (name only)', accept: ['ld_library_path'], hint: 'It was used in the transcript: ...=. ./prog_shared', explain: 'LD_LIBRARY_PATH=. adds the current directory to the loader\'s search for that run.' },
    revisitedIn: ['m4-gotplt'],
  }),
];
