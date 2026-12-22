import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

// m8-devfiles split into 3 one-idea lessons: device nodes, procfs, sysfs. All three programs are realOnly
// (system calls on /dev, /proc and /sys) and print only what is the same on the course machine and in the
// sandbox. Command output quoted in the text was captured on the course machine (Ubuntu 24.04, Linux
// 7.0.0-43-generic, gcc 13.3).
export const parts: Lesson[] = [
  L({
    id: 'm8-devfiles.1', title: 'Device node',
    summary: 'A device file in /dev stores no data. Its inode holds a type and a major/minor number pair, and those route open(), read() and write() to a driver.',
    prerequisites: ['m8-vfs'],
    intro: [
      'Unix gives programs one interface for almost everything: open, read, write, close. Devices join in through a **device file (device node)** in `/dev`. A device file is a signpost, not a container: it stores no data. Its inode records a type and a pair of numbers, the **major / minor number**, and nothing else. **The major picks the driver; the minor picks the device.**',
      'There are two types. A **character device** is a stream of bytes: terminals, serial ports, /dev/null. A **block device** is storage read in fixed-size blocks through the page cache: a disk or a partition. When you open a device file, the kernel uses the major number to find the **driver**, the kernel code for that kind of device, and hands it the minor number. From then on, read() and write() on that file descriptor call the driver\'s functions.',
      '`ls -l` shows the two numbers where a regular file shows its size. On the course machine `ls -l /dev/null` prints `crw-rw-rw- 1 root root 1, 3`: c for character device, major 1 (the "mem" driver), minor 3. Its disk is `brw-rw---- 1 root disk 253, 0 /dev/vda`: b for block device, handled by the virtio_blk driver. Nobody makes these nodes by hand; two helpers keep /dev filled (devtmpfs, udev).',
      'The program asks the kernel about three tiny character devices of the mem driver and uses them: /dev/zero (reads give zero bytes), /dev/null (writes are thrown away) and /dev/full (writes always fail as if the disk were full). It checks the type with S_ISCHR / st_rdev from stat().',
    ],
    terms: [
      { term: 'Device file (device node)', meaning: 'A special file whose inode holds a device type and major/minor numbers instead of data.' },
      { term: 'Character device', meaning: 'A device accessed as a stream of bytes, without the page cache (c in ls -l).' },
      { term: 'Block device', meaning: 'A device accessed in fixed-size blocks through the page cache, usually storage (b in ls -l).' },
      { term: 'Major / minor number', meaning: 'Major selects the driver; minor selects which device that driver handles.' },
      { term: 'Driver', meaning: 'Kernel code that operates one kind of hardware (or virtual device) and implements its file operations.' },
      { term: 'S_ISCHR / st_rdev', meaning: 'A macro that tests st_mode for "character device", and the stat field holding the device number; major() and minor() split it.' },
      { term: 'devtmpfs, udev', meaning: 'The kernel-maintained filesystem on /dev, and the user-space daemon that adjusts names, permissions and symlinks in it.' },
    ],
    lab: { id: 'm8-vfs', props: { mode: 'devices' }, caption: 'Open /dev/null and /dev/zero, then read and write them. The file descriptor and open-file tables look the same as for a disk file; what changes is which driver answers, and what read() returns.' },
    program: { realOnly: true, note: 'Runs for real, and prints the same on the course machine and in the sandbox: the numbers of these devices are fixed by the kernel. Watch three things: stat() reports a character device with major 1 for all three; read() on /dev/zero overwrites the 9s with zeros and returns 4; write() on /dev/null "succeeds" (returns 3) and on /dev/full fails with -1 and errno ENOSPC.', code: `#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/sysmacros.h>

int main(void) {
    const char *devs[] = {"/dev/null", "/dev/zero", "/dev/full"};
    for (int i = 0; i < 3; i++) {
        struct stat st;
        stat(devs[i], &st);              // the inode holds a type and (major, minor)
        printf("%-9s char device: %s, major %u, minor %u\\n", devs[i],
               S_ISCHR(st.st_mode) ? "yes" : "no", major(st.st_rdev), minor(st.st_rdev));
    }
    unsigned char z[4] = {9, 9, 9, 9};
    int zero = open("/dev/zero", O_RDONLY), null = open("/dev/null", O_WRONLY), full = open("/dev/full", O_WRONLY);
    ssize_t got = read(zero, z, sizeof z);   // the (1, 5) driver fills the buffer with zeros
    printf("read /dev/zero: %zd bytes: %d %d %d %d\\n", got, z[0], z[1], z[2], z[3]);
    printf("write /dev/null: %zd\\n", write(null, "bye", 3));   // accepted and thrown away
    ssize_t w = write(full, "x", 1);         // the (1, 7) driver always reports "disk full"
    printf("write /dev/full: %zd, errno is ENOSPC: %s\\n", w, errno == ENOSPC ? "yes" : "no");
    close(zero); close(null); close(full);
    return 0;
}
` },
    internals: [
      '**Run.** Real output: `/dev/null char device: yes, major 1, minor 3`, `/dev/zero … major 1, minor 5`, `/dev/full … major 1, minor 7`, `read /dev/zero: 4 bytes: 0 0 0 0`, `write /dev/null: 3`, `write /dev/full: -1, errno is ENOSPC: yes`.',
      '**Open.** How open() reaches a driver: the inode of a character device has i_rdev = (major, minor). The VFS calls chrdev_open(), which looks up the driver registered for that number range and replaces the open file\'s operations with the driver\'s. The skeleton of a tiny character driver (kernel code, not runnable here):\n```\nstatic ssize_t hello_read(struct file *f, char __user *buf, size_t len, loff_t *off)\n{\n    return simple_read_from_buffer(buf, len, off, \"hello\\n\", 6);\n}\nstatic const struct file_operations hello_fops = { .owner = THIS_MODULE, .read = hello_read };\nstatic struct miscdevice hello_dev = {\n    .minor = MISC_DYNAMIC_MINOR, .name = \"hello\", .fops = &hello_fops,\n};\nmodule_misc_device(hello_dev);\n```\nLoading it creates /dev/hello, and cat /dev/hello prints hello.',
      '**Create and control (optional).** The files in /dev are created automatically. The kernel\'s **devtmpfs** makes a node for each device it registers, and **udev** then adjusts names, permissions and symlinks. Block devices go through the block layer: requests are queued, merged and scheduled before the driver sees them. Commands that do not fit read/write go through **ioctl()**: a terminal\'s size (TIOCGWINSZ), a disk\'s size (BLKGETSIZE64).',
    ],
    experiments: [
      'Example 1: `read(fd, buf, 4)` on /dev/zero returns 4 and leaves 0 0 0 0 in buf, whatever was there before. Ask for 1000 bytes and you get 1000 zeros. The driver makes as many as you ask for and never reaches end of file.',
      'Example 2: `write(fd, "bye", 3)` on /dev/null returns 3. The driver reports every byte as written and throws them away. `read()` on /dev/null returns 0 at once, which means end of file, so `cat /dev/null` prints nothing.',
      'Example 3: `echo hi > /dev/full` in bash prints `echo: write error: No space left on device`. The (1, 7) driver fails every write with ENOSPC. That makes it a handy way to test how a program handles a full disk.',
      'Run `ls -l /dev/null /dev/zero /dev/full` and find the "1, 3", "1, 5" and "1, 7" where a regular file would show its size.',
      'In the lab, read 50 bytes from /dev/zero, then read from /dev/null: compare what each driver returns.',
    ],
    debug: {
      brief: 'A copy tool reads its input with `while ((n = read(in, buf, sizeof buf)) > 0) write(out, buf, n);`. It copies text files correctly, but `copytool /dev/zero out.bin` never finishes and fills the disk.',
      hint: 'When does that loop stop, and when does the /dev/zero driver return 0?',
      rootCause: 'The loop stops only at end of file, when read() returns 0. The /dev/zero driver never returns 0: every read is filled with zeros, so the loop runs until the output disk is full. A device file has no size and no end unless its driver gives it one.',
      fix: 'Check what was opened before treating it as a file of fixed length: after fstat(), refuse (or require an explicit byte count) when S_ISREG(st.st_mode) is false. Tools such as dd take a count= argument for exactly this reason.',
    },
    quiz: [
      { q: 'ls -l prints crw-rw-rw- 1 root root 1, 3 /dev/null. What do the first letter and "1, 3" mean?', options: ['c = compressed; 1 KiB used of 3', 'c = character device; major 1 selects the driver, minor 3 the device', 'c = created by root; 1 link, 3 users', 'c = cache; 1 page, 3 hits'], answer: 1, explain: 'Device files show major, minor where a regular file shows its size.' },
      { q: 'A program reads 4 bytes from /dev/zero into a buffer holding 9 9 9 9. What does read() return, and what is in the buffer?', options: ['4; 0 0 0 0', '0; 9 9 9 9', '-1; 9 9 9 9', '4; 9 9 9 9'], answer: 0, explain: 'The driver fills the buffer with zero bytes and reports 4 bytes read. The real program printed "read /dev/zero: 4 bytes: 0 0 0 0".' },
      { q: 'write(fd, "x", 1) on /dev/full returns…', options: ['1', '0', '-1, with errno ENOSPC', '-1, with errno EACCES'], answer: 2, explain: 'The /dev/full driver fails every write with "No space left on device".' },
      { q: 'What is stored in the data blocks of /dev/vda, the device file for the course machine\'s disk?', options: ['A copy of the disk\'s first sector', 'Nothing: the device file has no data, only a type and (253, 0)', 'The partition table', 'The driver\'s code'], answer: 1, explain: 'A device node is only a name plus a type and a major/minor pair. Reading it goes to the driver, which reads the real disk.' },
    ],
    practical: { task: 'What minor number does /dev/zero have on Linux?', accept: ['5'], hint: 'See the program output.', explain: '/dev/zero is character device 1, 5 (the mem driver).' },
  }),

  L({
    id: 'm8-devfiles.2', title: 'procfs',
    summary: '/proc is a pseudo-filesystem. Its files are stored nowhere: the kernel writes their text at the moment you read them.',
    prerequisites: ['m8-devfiles.1'],
    intro: [
      '**procfs (/proc)** is a **pseudo-filesystem**: nothing in it is stored on a disk. Think of a vending machine, not a shelf. **Reading a /proc file runs a kernel function that prints current values into your buffer.** Two reads a moment apart can give different text.',
      'It has a directory per process, named by its PID: `/proc/<pid>/status` (name, state, IDs, memory), `/proc/<pid>/maps` (the memory areas), `/proc/<pid>/fd/` (the open file descriptors). **/proc/self** is a symbolic link that the kernel resolves to the directory of whichever process reads it. A program can always find its own information there.',
      'Other files describe the whole system: `/proc/meminfo`, `/proc/cpuinfo`, `/proc/interrupts`. Under `/proc/sys/` are the tunable kernel settings. Each one is a **sysctl**, such as `/proc/sys/kernel/pid_max` (4194304 on the course machine). Most can be read by everyone; writing needs root.',
      'The program names itself with prctl(PR_SET_NAME), passing "demo", then reads /proc/self/status and finds that name in it. It also shows something odd: stat() says the file is 0 bytes long, yet reading it returns text.',
    ],
    terms: [
      { term: 'Pseudo-filesystem', meaning: 'A filesystem whose files are generated by the kernel on access instead of being stored (proc, sysfs).' },
      { term: 'procfs (/proc)', meaning: 'Process and kernel information as text files, plus sysctls under /proc/sys.' },
      { term: '/proc/self', meaning: 'A symlink the kernel resolves to the reading process\'s own /proc/<pid> directory.' },
      { term: 'sysctl', meaning: 'A tunable kernel parameter, readable (and, as root, writable) under /proc/sys.' },
      { term: 'prctl(PR_SET_NAME)', meaning: 'Sets the calling thread\'s name (at most 15 characters), shown in /proc/self/status and /proc/self/comm.' },
    ],
    program: { realOnly: true, note: 'Runs for real. The program prints only lines it controls, so the output is the same on the course machine and in the sandbox: the Name line shows "demo" (a tab follows "Name:"), State is R because the process is running while it reads its own status, and /proc/sys/kernel/ostype holds "Linux". Watch the first line: stat() reports size 0 for a file that clearly has text in it.', code: `#include <stdio.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/stat.h>

int main(void) {
    prctl(PR_SET_NAME, "demo");             // set this process's name in the kernel
    struct stat st;
    stat("/proc/self/status", &st);
    printf("stat size of /proc/self/status: %lld\\n", (long long)st.st_size);
    char line[256];
    long total = 0;
    FILE *f = fopen("/proc/self/status", "r");   // the text is generated now
    while (fgets(line, sizeof line, f) != NULL) {
        total += (long)strlen(line);
        if (strncmp(line, "Name:", 5) == 0 || strncmp(line, "State:", 6) == 0)
            fputs(line, stdout);
    }
    fclose(f);
    printf("read it to the end: more than 0 bytes: %s\\n", total > 0 ? "yes" : "no");
    f = fopen("/proc/sys/kernel/ostype", "r");    // a sysctl, also a /proc file
    fputs(fgets(line, sizeof line, f), stdout);
    fclose(f);
    return 0;
}
` },
    internals: [
      '**Run.** Real output: `stat size of /proc/self/status: 0`, `Name:\tdemo`, `State:\tR (running)`, `read it to the end: more than 0 bytes: yes`, `Linux`.',
      '**Generate on read.** procfs files are generated on every read, usually with the kernel\'s seq_file helpers, which print into a buffer page by page. The length is not known until the text exists, so stat() reports 0 for most of them. Always read such files in a loop until read() returns 0 (or with fgets/getline until NULL), never by asking for st_size bytes.',
      '**Resolve /proc/self (optional).** /proc/self is resolved at lookup time by the kernel, so in the shell `head -1 /proc/self/status` prints `Name:\thead`: the process reading it is head, not the shell. Not everything in /proc is isolated in containers: inside the sandbox (a container limited to 256 MiB) /proc/meminfo still reports the host machine\'s total RAM.',
    ],
    experiments: [
      'Example 1: `head -1 /proc/self/status` prints `Name:\thead`, and `cat /proc/self/comm` prints `cat`. /proc/self points at whoever is reading, so each command sees its own name.',
      'Example 2: `stat -c %s /proc/meminfo` prints 0, but `wc -c /proc/meminfo` printed 1673 on the course machine. wc reads to the end and counts; stat only asks for the (unknown) size.',
      'Example 3: `cat /proc/sys/kernel/pid_max` prints 4194304 on the course machine. That sysctl is the highest PID the kernel will hand out. Writing a new number there as root changes the setting at once; nothing is saved to disk.',
      'In the program, change "demo" to another name and run it again. Then try a name longer than 15 characters: the Name line shows only the first 15.',
    ],
    debug: {
      brief: 'A helper reads a whole file by asking stat() for its size and then calling read(fd, buf, st.st_size) once. For /proc/self/status it prints "stat says /proc/self/status is 0 bytes" and "read 0 bytes".',
      hint: 'Where would the size of a file that does not exist until you read it come from?',
      rootCause: 'procfs generates the text when it is read, so it cannot know the size beforehand and reports st_size = 0. The helper asks read() for 0 bytes and gets 0. The same assumption breaks for pipes, sockets, terminals and sysfs files.',
      fix: 'Read in a loop into a buffer (growing it if needed) until read() returns 0 (end of file) or -1 (error). For text, fgets or getline in a loop is fine. Use st_size only as a hint, and only for regular files.',
    },
    quiz: [
      { q: 'Where does the text of /proc/self/status come from?', options: ['A file on disk updated every second', 'A kernel function that formats the reader\'s process data at the moment of the read', 'A daemon process', 'The C library'], answer: 1, explain: 'procfs files are generated on demand; nothing is stored.' },
      { q: 'What does stat() report as the size of /proc/self/status?', options: ['The real length', '0', '4096', '-1'], answer: 1, explain: 'The size is unknown until the text is generated. The real program printed "stat size of /proc/self/status: 0".' },
      { q: 'You type `cat /proc/self/comm` in bash. What does it print?', options: ['bash', 'cat', 'self', 'comm'], answer: 1, explain: '/proc/self resolves to the process doing the reading, which is cat.' },
      { q: 'Which path holds a tunable kernel setting (a sysctl)?', options: ['/proc/sys/kernel/pid_max', '/proc/self/maps', '/dev/zero', '/proc/self/status'], answer: 0, explain: 'Sysctls live under /proc/sys/. maps and status describe one process.' },
    ],
    practical: { task: 'What does `stat -c %s /proc/self/status` print?', accept: ['0'], hint: 'The text does not exist until someone reads it.', explain: 'procfs cannot know the length in advance and reports 0.' },
  }),

  L({
    id: 'm8-devfiles.3', title: 'sysfs',
    summary: '/sys mirrors the kernel\'s device model as directories. Each file holds one value of one attribute.',
    prerequisites: ['m8-devfiles.2'],
    intro: [
      '**sysfs (/sys)** is another pseudo-filesystem, newer and more structured than /proc. It mirrors the kernel\'s **device model**: every device, driver, bus and **class** of device is a directory. **One file = one value of one attribute.** Each such property is an **attribute**.',
      'The devices of the previous lessons are there too. `/sys/class/mem/` lists the mem driver\'s devices, and `/sys/class/mem/null/dev` contains the text `1:3`: the same major and minor number as the /dev/null device file. This is how the system learns which nodes to create. When the kernel registers a device, the numbers are published in sysfs, and udev makes or adjusts the node in /dev.',
      'One value per file makes sysfs easy to script: `cat /sys/class/net/lo/mtu` prints 65536. Some attributes are settings: writing to them (as root) changes the kernel\'s behaviour, for example `/sys/kernel/mm/transparent_hugepage/enabled`. Others, like `dev`, are read-only (mode 0444).',
    ],
    terms: [
      { term: 'sysfs (/sys)', meaning: 'The kernel\'s device model as directories, one attribute value per file.' },
      { term: 'Device model', meaning: 'The kernel\'s tree of devices, drivers, buses and classes.' },
      { term: 'Attribute', meaning: 'One property of a kernel object, exposed as one sysfs file holding one value.' },
      { term: 'Class', meaning: 'A grouping of devices by what they do (net, block, mem, tty), under /sys/class.' },
    ],
    program: { realOnly: true, note: 'Runs for real, with the same output on the course machine and in the sandbox. Watch the three dev attributes (each file holds one short line), the size stat() reports for a sysfs file (4096, not the real length of "1:3\\n"), the refused open for writing, and the last line: the numbers in /dev/null\'s inode match the text in sysfs.', code: `#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/sysmacros.h>

int main(void) {
    const char *names[] = {"null", "zero", "full"};
    for (int i = 0; i < 3; i++) {
        char path[64], text[32] = "";
        snprintf(path, sizeof path, "/sys/class/mem/%s/dev", names[i]);
        FILE *f = fopen(path, "r");               // one attribute, one value
        fgets(text, sizeof text, f);
        fclose(f);
        printf("%s -> %s", path, text);
    }
    struct stat st;
    stat("/sys/class/mem/null/dev", &st);
    printf("stat size of a sysfs file: %lld\\n", (long long)st.st_size);
    int fd = open("/sys/class/mem/null/dev", O_WRONLY);  // mode 0444: read-only
    printf("open for writing allowed: %s\\n", fd >= 0 ? "yes" : "no");
    stat("/dev/null", &st);
    printf("/dev/null says %u:%u\\n", major(st.st_rdev), minor(st.st_rdev));
    return 0;
}
` },
    internals: [
      '**Run.** Real output: `/sys/class/mem/null/dev -> 1:3`, `/sys/class/mem/zero/dev -> 1:5`, `/sys/class/mem/full/dev -> 1:7`, `stat size of a sysfs file: 4096`, `open for writing allowed: no`, `/dev/null says 1:3`.',
      '**Show and store.** sysfs is built from kobjects, the kernel\'s reference-counted objects for devices, drivers and buses. Each attribute file has a show() function, which formats the value when the file is read, and optionally a store() function, which parses what is written. The value must fit in one page, which is why stat() reports 4096 (the page size) for every text attribute, whatever its real length.',
      '**Views (optional).** /sys/class/mem/null is a symlink to ../../devices/virtual/mem/null, its real place in the device tree; the class directories are just convenient views. The `uevent` file next to `dev` holds MAJOR=1, MINOR=3, DEVNAME=null and DEVMODE=0666, the data udev uses for the node. Containers usually get /sys mounted read-only, as in the sandbox.',
    ],
    experiments: [
      'Example 1: `cat /sys/class/net/lo/mtu` prints 65536. One attribute (the maximum packet size) of one device (the loopback interface), one value in the file.',
      'Example 2: `ls -l /sys/class/mem/null` shows a symlink to `../../devices/virtual/mem/null`. The same device appears in the class view and in the device tree; both lead to the same directory.',
      'Example 3: `cat /sys/kernel/mm/transparent_hugepage/enabled` prints `always [madvise] never` on the course machine. This attribute lists the choices and brackets the current one. As root, `echo never > …/enabled` selects another.',
      'Add "random" and "urandom" to the names in the program (and raise the loop bound to 5), and predict their minor numbers before running it (ls -l /dev/random /dev/urandom tells you).',
    ],
    debug: {
      brief: 'The program reads /sys/class/mem/null/dev and checks whether it holds "1:3". The file does hold 1:3, yet the program prints "unknown device: 1:3".',
      code: `#include <stdio.h>
#include <string.h>

// Is this device /dev/null? The text is what fgets() read from /sys/class/mem/null/dev.
int main(void) {
    char text[32] = "1:3\\n";
    if (strcmp(text, "1:3") == 0) {
        printf("it is /dev/null (1:3)\\n");
    } else {
        printf("unknown device: %s", text);
    }
    return 0;
}
`,
      hint: 'Print the length of text. What does fgets keep at the end of a line?',
      rootCause: 'sysfs values end with a newline, and fgets keeps it, so text is "1:3\\n" (4 characters), and strcmp with "1:3" finds them different. The same trap applies to every /proc and /sys file read line by line.',
      fix: 'Remove the newline before comparing: text[strcspn(text, "\\n")] = \'\\0\'; then strcmp(text, "1:3") == 0 is true.',
    },
    quiz: [
      { q: 'What does /sys/class/mem/zero/dev contain?', options: ['1:5', 'The bytes of /dev/zero', '0', 'zero'], answer: 0, explain: '/dev/zero is character device major 1, minor 5; the dev attribute publishes those numbers.' },
      { q: 'What is the rule for a sysfs attribute file?', options: ['One value of one attribute per file', 'Many lines of key: value pairs, like /proc/self/status', 'Binary data only', 'It holds the driver\'s source code'], answer: 0, explain: 'sysfs keeps one value per file, so scripts can read it with cat.' },
      { q: 'What does stat() report as the size of /sys/class/mem/null/dev?', options: ['4', '0', '4096', '3'], answer: 2, explain: 'A sysfs text attribute reports one page (4096 bytes on x86-64), the most its show() function may write. The real program printed 4096.' },
      { q: 'fgets reads "1:3\\n" from a sysfs file into text. What does strcmp(text, "1:3") return?', options: ['0', 'A non-zero value', 'It crashes', '3'], answer: 1, explain: 'The newline makes the strings different, so strcmp does not return 0 (with gcc and glibc on x86-64 Linux it returned 10, the code of \'\\n\').' },
    ],
    practical: { task: 'What text does /sys/class/mem/full/dev contain?', accept: ['1:7'], hint: 'ls -l /dev/full shows the same pair.', explain: '/dev/full is major 1, minor 7; sysfs writes it as 1:7.' },
  }),
];
