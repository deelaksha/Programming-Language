import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 12, status: 'ready' });

// m12-kconfig split into two parts: Configuration -> Build.
// .config lines and counts were read from /boot/config-7.0.0-43-generic on the course machine (x86-64 Ubuntu 24.04).
// Kconfig and Makefile excerpts (net/8021q, net/802) were checked against mainline Linux v6.6;
// IS_ENABLED/IS_BUILTIN/IS_MODULE against include/linux/kconfig.h of the 7.0 headers.
export const parts: Lesson[] = [
  L({
    id: 'm12-kconfig.1', title: 'Configuration: Kconfig options and .config',
    summary: 'Every kernel feature is a CONFIG_ option answered y, m or n. Kconfig files declare the options; .config records the answers.',
    prerequisites: ['m12-arch'],
    intro: [
      'The Linux source supports thousands of devices and features. No machine needs them all. So before building, you **configure** the kernel, one question per feature. Each question is a **CONFIG_ option**, and **every option is answered y (built into the kernel image), m (built as a loadable module) or n (left out)**.',
      'The answers live in **.config** at the top of the source tree, one line per option. `CONFIG_EXT4_FS=y` means built in. `CONFIG_VLAN_8021Q=m` means module. An option left out is written as a comment: `# CONFIG_KASAN is not set`. Some options hold a number or a string instead, as in `CONFIG_HZ=1000`. Any other line starting with `#` is a heading for people, such as `# Networking options`.',
      'The options are declared in **Kconfig** files, next to the code they control. Each declaration gives a type: `bool` for y/n, **tristate** for y/m/n, `int` or `string`. It also gives a prompt, a default, help text and links to other options. In **depends on / select**, `depends on X` means the option can be enabled only when X is; `select X` means enabling this option forces X on.',
      'You rarely answer every question by hand. **defconfig / olddefconfig** are the usual starting points: one takes the architecture\'s default answers, the other keeps the answers already in .config and fills the gaps with defaults.',
    ],
    terms: [
      { term: 'CONFIG_ option', meaning: 'A named build-time switch, such as CONFIG_EXT4_FS, declared in a Kconfig file.' },
      { term: '.config', meaning: 'The file holding the answer to every option for one kernel build.' },
      { term: 'Kconfig', meaning: 'The language and files that declare options, their types, defaults and dependencies.' },
      { term: 'tristate', meaning: 'An option type with three answers: y (built in), m (module), n (left out).' },
      { term: 'depends on / select', meaning: 'depends on X hides the option unless X is enabled; select X turns X on whenever this option is on.' },
      { term: 'defconfig / olddefconfig', meaning: 'Make targets: start from the architecture\'s default config / keep the answers in .config and give every unanswered option its default.' },
    ],
    program: {
      code: `#include <stdio.h>
#include <string.h>

// Five lines copied from /boot/config-7.0.0-43-generic.
static const char *cfg[] = {"# Networking options", "CONFIG_EXT4_FS=y",
    "CONFIG_VLAN_8021Q=m", "# CONFIG_KASAN is not set", "CONFIG_HZ=1000"};

int main(void) {
    for (int k = 0; k < 5; k++) {
        const char *s = cfg[k];
        char name[40];
        int i = 0, start = (strncmp(s, "# CONFIG_", 9) == 0) ? 2 : 0;
        if (start == 0 && strncmp(s, "CONFIG_", 7) != 0) {
            printf("%-18s (heading, ignored)\\n", s);
            continue;
        }
        while (s[start + i] != '=' && s[start + i] != ' ') { name[i] = s[start + i]; i++; }
        name[i] = '\\0';
        const char *v = (start == 2) ? "n" : s + i + 1;   // the text after '='
        printf("%-18s %-4s %s\\n", name, v, strcmp(v, "y") == 0 ? "built in" :
               strcmp(v, "m") == 0 ? "module" : strcmp(v, "n") == 0 ? "left out" : "a value");
    }
    return 0;
}
`,
      note: 'Each line of .config is one of three shapes. The program copies the option name up to the "=" (or up to the space in a "# CONFIG_… is not set" line) and classifies the answer. Step the "# Networking options" line: it is neither shape, so it is reported as a heading and skipped.',
    },
    internals: [
      '**Declare.** A real example from mainline Linux 6.6. `net/8021q/Kconfig` declares `config VLAN_8021Q` as `tristate`, and `config VLAN_8021Q_GVRP` as `bool` with `depends on VLAN_8021Q` and `select GARP`. `net/802/Kconfig` declares `GARP` with `select STP`, and `STP` with `select LLC`. So GVRP pulls in GARP, GARP pulls in STP, and STP pulls in LLC. The course machine\'s config shows the result: `CONFIG_VLAN_8021Q=m`, `CONFIG_VLAN_8021Q_GVRP=y`, `CONFIG_GARP=m`, `CONFIG_STP=m`, `CONFIG_LLC=m`.',
      '**Enforce.** Dependencies are enforced, not just displayed. `make menuconfig` hides an option whose `depends on` is false. `make olddefconfig` keeps every answer it can and gives each unanswered option its default. It also quietly sets to n any option whose dependencies are not met, even one you typed as `=y` into .config by hand. Always check the result with `grep CONFIG_FOO .config` afterwards.',
      '**Ship.** A distribution config tries to support every machine, so most drivers become modules. `/boot/config-7.0.0-43-generic` on the course machine (readable by any user) has 13,332 lines: 3,343 options set to y, 6,707 set to m, and 865 marked "is not set". The headers package keeps the same file as `/lib/modules/$(uname -r)/build/.config`.',
    ],
    experiments: [
      'Example 1: `CONFIG_VLAN_8021Q=m` answers m, so the 802.1Q VLAN code is built as a module, 8021q.ko. The program prints `CONFIG_VLAN_8021Q  m    module`.',
      'Example 2: `# CONFIG_KASAN is not set` is how .config records n. It looks like a comment, but the configuration tools read it as a real answer: KASAN was considered and turned off.',
      'Example 3: with `CONFIG_VLAN_8021Q_GVRP=y`, `select GARP` forces GARP on. GARP\'s `select STP` forces STP on, and STP\'s `select LLC` forces LLC on. One answer switched on three other options.',
      'Add the line "CONFIG_BONDING=m" as a sixth entry (change the loop bound to 6), and predict the line the program prints.',
    ],
    debug: {
      brief: 'To build a demo driver into the kernel, someone appends `CONFIG_B2H_DEMO=y` to .config on a build where PCI support is turned off, runs `make olddefconfig` and then `make`. The build succeeds, but the driver is nowhere. `grep B2H .config` now shows `# CONFIG_B2H_DEMO is not set`. The (made-up) Kconfig entry is: `config B2H_DEMO` / `tristate "Binary-to-Hardware demo device"` / `depends on PCI`.',
      hint: 'What does olddefconfig do with an option whose `depends on` is false?',
      rootCause: 'B2H_DEMO `depends on PCI`. With CONFIG_PCI off, the option cannot be enabled, and olddefconfig silently rewrote the hand-edited line to "is not set". The build then had nothing to compile for it.',
      fix: 'Enable the dependency first (or remove it if it is wrong), for example with `make menuconfig` (press / to search: it shows the option\'s dependencies and why it is hidden) or `scripts/config --enable PCI --enable B2H_DEMO`, then run olddefconfig and confirm with grep before building.',
    },
    quiz: [
      { q: 'Which .config line means the option is left out?', options: ['# CONFIG_KASAN is not set', 'CONFIG_KASAN=m', 'CONFIG_KASAN=y', 'CONFIG_KASAN=1000'], answer: 0, explain: 'n is written as a special comment, "# CONFIG_… is not set". =m means module and =y means built in.' },
      { q: 'An option is declared `bool`. Which answers can it have?', options: ['y or n', 'y, m or n', 'm or n', 'any number'], answer: 0, explain: 'bool is y/n; only tristate options can also be m (module).' },
      { q: 'VLAN_8021Q_GVRP has `select GARP`. What happens to GARP when GVRP is enabled?', options: ['GARP is forced on', 'GARP is forced off', 'Nothing unless you also enable GARP by hand', 'GVRP is hidden until GARP is enabled'], answer: 0, explain: 'select turns the selected option on. "Hidden until X is enabled" describes depends on, not select.' },
      { q: 'You type `CONFIG_B2H_DEMO=y` into .config, but B2H_DEMO `depends on PCI` and PCI is off. After `make olddefconfig`, what does .config say?', options: ['# CONFIG_B2H_DEMO is not set', 'CONFIG_B2H_DEMO=y', 'CONFIG_B2H_DEMO=m', 'CONFIG_PCI=y'], answer: 0, explain: 'olddefconfig cannot honour an option whose dependency is off, so it sets it to n without asking.' },
    ],
    practical: { task: 'Write the .config line that means "CONFIG_KASAN is turned off", exactly as the kernel tools write it.', accept: ['# config_kasan is not set'], hint: 'It starts with # and ends with "is not set".', explain: 'n is recorded as the comment "# CONFIG_KASAN is not set"; the configuration tools read it back as an answer.' },
  }),

  L({
    id: 'm12-kconfig.2', title: 'Build: from .config to vmlinux and modules',
    summary: 'Kbuild turns each option\'s answer into obj-y (linked into vmlinux), obj-m (built as a .ko module) or nothing.',
    prerequisites: ['m12-kconfig.1'],
    intro: [
      'The kernel\'s build system, **Kbuild**, reads .config and the Makefile in each directory. Its central trick is one line per object: `obj-$(CONFIG_VLAN_8021Q) += 8021q.o` (from net/8021q/Makefile). make pastes the option\'s answer into the list name, and the list decides the object\'s fate.',
      '**=y gives obj-y: linked into vmlinux. =m gives obj-m: built as a .ko module. Not set gives obj-: never built.** The lists **obj-y / obj-m** are the two that matter. **vmlinux** is the kernel itself; the module here would be `8021q.ko`; `obj-` is a list nothing reads.',
      'A full build (`make -j$(nproc)`) produces vmlinux, a compressed bootable image (**bzImage**, at `arch/x86/boot/bzImage` on x86) and every module. `make modules_install` copies the modules to `/lib/modules/<release>/`. Build and boot your own kernel in a throwaway virtual machine, never on a machine you depend on. A module built outside the source tree, against an installed kernel\'s headers, is an **out-of-tree module**.',
      'C code sees the configuration too. During the build, .config becomes a generated header, `include/generated/autoconf.h`. An option set to y becomes `#define CONFIG_FOO 1`. An option set to m becomes `#define CONFIG_FOO_MODULE 1`. That is the job of **autoconf.h**.',
    ],
    terms: [
      { term: 'Kbuild', meaning: 'The kernel\'s Makefile-based build system, including the obj-y / obj-m conventions.' },
      { term: 'obj-y / obj-m', meaning: 'Kbuild lists of objects to link into vmlinux / to build as modules.' },
      { term: 'vmlinux', meaning: 'The kernel itself as an ELF executable, the output of the main kernel build.' },
      { term: 'bzImage', meaning: 'The compressed, bootable kernel image on x86, with a small decompressor in front.' },
      { term: 'autoconf.h', meaning: 'A generated header that turns .config into C macros: CONFIG_FOO defined as 1 for y, CONFIG_FOO_MODULE as 1 for m.' },
      { term: 'Out-of-tree module', meaning: 'A module built outside the kernel source tree, against the headers of an installed kernel.' },
    ],
    lab: { id: 'm12-kcode', props: { listings: ['kconfig', 'build'], title: 'Kconfig, Kbuild and the build commands', objective: 'Step through a Kconfig entry and the matching Makefile line, then through the commands that configure, build and install a kernel.' }, caption: 'The Kconfig entry is a made-up example; the commands are the standard ones for Linux 6.x/7.0 and are meant for a throwaway VM, not this sandbox.' },
    program: {
      code: `#include <stdio.h>

// A model of how kbuild turns CONFIG_ answers into what gets built.
// obj-$(CONFIG_FOO) += foo.o  becomes obj-y, obj-m or "obj-" (ignored).
// A directory (ext4/) means: descend into it and use its Makefile.
#define N 5

int main(void) {
    const char *name[N]  = {"CONFIG_EXT4_FS", "CONFIG_VLAN_8021Q", "CONFIG_BONDING", "CONFIG_KASAN", "CONFIG_DEBUG_FS"};
    const char *file[N]  = {"ext4/", "8021q.o", "bonding.o", "kasan/", "debugfs/"};
    char answer[N]       = {'y', 'm', 'm', 'n', 'y'};   // as in Ubuntu's 7.0 config
    int in_image = 0, modules = 0, left_out = 0;

    for (int i = 0; i < N; i++) {
        if (answer[i] == 'y') {
            printf("%-18s=y  obj-y += %-10s -> linked into vmlinux\\n", name[i], file[i]);
            in_image++;
        } else if (answer[i] == 'm') {
            printf("%-18s=m  obj-m += %-10s -> built as a .ko module\\n", name[i], file[i]);
            modules++;
        } else {
            printf("%-18s is not set  (obj- += %s, never built)\\n", name[i], file[i]);
            left_out++;
        }
    }
    printf("built in: %d, modules: %d, left out: %d\\n", in_image, modules, left_out);
    return 0;
}
`,
      note: 'A model of how Kbuild turns each option\'s answer into obj-y, obj-m or nothing. The answers match Ubuntu\'s 7.0 config; the object and directory names are simplified to one per option. Step the loop and watch which branch each answer takes and which counter grows.',
    },
    internals: [
      '**Compile.** Kbuild descends into the directories named in lines such as `obj-y += ext4/` and compiles each object. Built-in objects are archived into `built-in.a` files, which are finally linked into vmlinux.',
      '**Check modules.** Module objects go through **modpost**. It checks every undefined symbol against vmlinux and the other modules, and writes `Module.symvers`: each exported symbol with a checksum of its prototype. It also generates a small `.mod.c` per module with its metadata. Then the `.ko` is linked.',
      '**Test in C.** Use the macros from include/linux/kconfig.h: `IS_BUILTIN(CONFIG_FOO)` is 1 for y, `IS_MODULE(CONFIG_FOO)` is 1 for m, and `IS_ENABLED(CONFIG_FOO)` is 1 for either. A plain `#ifdef CONFIG_FOO` misses the m case, because then only CONFIG_FOO_MODULE is defined.',
      '**Build out of tree.** An out-of-tree module needs only the running kernel\'s headers package: .config, the generated headers, Module.symvers and the Kbuild makefiles. Build modules with the same compiler as the kernel. The headers record it (on the course machine `x86_64-linux-gnu-gcc-13 (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0`), and Kbuild warns `the compiler differs from the one used to build the kernel` when yours is a different build.',
      '**Boot.** Details (optional): bootloaders load bzImage, which decompresses the kernel into memory. Drivers needed to reach the root filesystem (a disk controller, or a filesystem built as =m) must be there before the disk is mounted. So distributions pack them into an **initramfs**, a small archive loaded together with the kernel.',
    ],
    experiments: [
      'Example 1: with `CONFIG_VLAN_8021Q=m`, the line `obj-$(CONFIG_VLAN_8021Q) += 8021q.o` becomes `obj-m += 8021q.o`, so make builds 8021q.ko. The program takes the `=m` branch and counts it as a module.',
      'Example 2: with `# CONFIG_KASAN is not set`, `$(CONFIG_KASAN)` is empty and the line becomes `obj- += kasan/`. No rule reads the `obj-` list, so nothing in kasan/ is compiled.',
      'Example 3: for CONFIG_VLAN_8021Q=m, autoconf.h on the course machine contains `#define CONFIG_VLAN_8021Q_MODULE 1` and no CONFIG_VLAN_8021Q line. For CONFIG_EXT4_FS=y it contains `#define CONFIG_EXT4_FS 1`. IS_ENABLED() is 1 for both.',
      'In the program, change KASAN\'s answer to \'y\', and predict the new totals before running.',
    ],
    debug: {
      brief: 'Driver code must include support for a demo feature whenever CONFIG_B2H_DEMO is enabled. The kernel was configured with CONFIG_B2H_DEMO=m, and the program below stands in for the code after autoconf.h. It prints "demo support: off".',
      code: `#include <stdio.h>

#define CONFIG_B2H_DEMO_MODULE 1      // what autoconf.h holds for =m

int main(void) {
#ifdef CONFIG_B2H_DEMO
    printf("demo support: on\\n");
#else
    printf("demo support: off\\n");
#endif
    return 0;
}
`,
      hint: 'Which macro does autoconf.h define for an option set to m?',
      rootCause: 'For =m, autoconf.h defines only CONFIG_B2H_DEMO_MODULE. CONFIG_B2H_DEMO itself is not defined, so #ifdef CONFIG_B2H_DEMO is false and the support code is compiled out.',
      fix: 'In kernel code use `#if IS_ENABLED(CONFIG_B2H_DEMO)`, which is true for both y and m. (In this stand-alone program, `#if defined(CONFIG_B2H_DEMO) || defined(CONFIG_B2H_DEMO_MODULE)` does the same.)',
    },
    quiz: [
      { q: 'An option is `tristate` and set to `m`. What does `obj-$(CONFIG_X) += x.o` become?', options: ['obj-m += x.o', 'obj-y += x.o', 'obj- += x.o', 'A build error'], answer: 0, explain: 'make substitutes the value: CONFIG_X=m gives obj-m, so x.o is built as x.ko.' },
      { q: 'Where do `.ko` files go after `sudo make modules_install`?', options: ['/lib/modules/<release>/', '/boot', '/usr/lib/', '/proc/modules'], answer: 0, explain: 'They are installed under /lib/modules/<release>/, where the module tools look for them.' },
      { q: 'C code needs to know whether CONFIG_FOO is enabled as y or m. What should it use?', options: ['IS_ENABLED(CONFIG_FOO)', '#ifdef CONFIG_FOO', 'getenv("CONFIG_FOO")', 'It cannot know'], answer: 0, explain: 'With =m only CONFIG_FOO_MODULE is defined, so #ifdef CONFIG_FOO misses that case. IS_ENABLED() checks both.' },
      { q: 'Ubuntu\'s config sets 6,707 options to m and 3,343 to y. Why so many modules?', options: ['A distribution must support almost any hardware but should load only the drivers a machine actually has', 'Modules run faster than built-in code', 'Built-in code cannot allocate memory', 'vmlinux is limited to 3,343 options'], answer: 0, explain: 'Modules keep the image small: only the drivers for devices that are really present get loaded.' },
    ],
    practical: { task: 'In Kbuild, what does `obj-$(CONFIG_FOO)` become when CONFIG_FOO=m?', accept: ['obj-m'], hint: 'Substitute m for $(CONFIG_FOO).', explain: 'obj-m: the object is built as a loadable module.' },
  }),
];
