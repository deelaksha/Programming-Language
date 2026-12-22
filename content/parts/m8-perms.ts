import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

// m8-perms split into 2 one-idea lessons: permission bits, then capabilities. Part 1 runs for real (it creates
// and chmods its own file; the sandbox runs as an ordinary user, uid 10001, so the checks apply there too).
// Part 2's program is a simulated model of the kernel's check, because real capability sets differ between the
// course machine and the sandbox. Command output was captured on the course machine (Ubuntu 24.04, Linux
// 7.0.0-43-generic, gcc 13.3).
export const parts: Lesson[] = [
  L({
    id: 'm8-perms.1', title: 'Permissions',
    summary: 'Every file has an owner, a group and nine rwx bits. When a process opens it, the kernel checks exactly one class of those bits.',
    prerequisites: ['m8-vfs', 'm1-octal-hex'],
    intro: [
      'Every process runs as a user and a group, identified by numbers: the **UID** and **GID**. Names like "root" are looked up in /etc/passwd only for display. UID 0 is **root**. Every file has an owner UID, a group GID and a **mode**. The mode bits are nine permission bits: read (r), write (w) and execute (x), for three classes. The classes are the **owner**, the **group**, and everyone else (**other**).',
      'An **octal mode** writes one digit per class, because three bits make one octal digit: r = 4, w = 2, x = 1. 0644 is rw-r--r-- (owner reads and writes, others read), 0600 is rw------- (private), 0755 is rwxr-xr-x (a typical program). In C, the leading 0 is what makes the constant octal. A fourth leading digit holds special bits such as **setuid** and the **sticky bit**, and a new file loses the bits in the process\'s **umask**.',
      'The kernel checks permissions when a file is opened. **The rule picks ONE class: owner if your UID owns the file, else group if you are in its group, else other.** Only that class\'s bits count. So a file with mode 0044 is unreadable to its own owner, even though everyone else may read it. A refused check makes the call fail with **EACCES**, "Permission denied".',
      'The program creates a file it owns. It then changes the mode with **chmod()** twice and tries to open the file after each change.',
    ],
    terms: [
      { term: 'UID / GID', meaning: 'Numeric user and group identity of a process or a file owner. 0 = root.' },
      { term: 'Owner / group / other', meaning: 'The three classes a file\'s permission bits are given for.' },
      { term: 'Mode bits (rwx)', meaning: 'Read, write, execute for each class. On a directory: list names, create/delete entries, enter/search.' },
      { term: 'Octal mode', meaning: 'Permissions written as octal digits, one per class: 0640 = rw-r-----. A leading 0 marks octal in C.' },
      { term: 'chmod()', meaning: 'Changes a file\'s mode bits. Only the owner (or a privileged process) may do it.' },
      { term: 'EACCES', meaning: 'The error "Permission denied": the permission bits refuse the access.' },
      { term: 'umask', meaning: 'Bits removed from the mode of newly created files: open(…, 0666) with umask 022 gives 0644.' },
      { term: 'setuid, sticky bit', meaning: 'Special bits in a fourth leading octal digit: setuid (4) runs a program with its owner\'s UID; sticky (1) on a directory lets only a file\'s owner delete it.' },
    ],
    lab: { id: 'm8-vfs', props: { mode: 'perms' }, caption: 'Set the caller\'s UID and GID, the file\'s owner, group and mode bits (click a bit to flip it), and the access wanted. Step through the kernel\'s check: pick one class, then test one bit. Try mode 0044 with the caller as the owner.' },
    program: { realOnly: true, note: 'Runs for real as an ordinary user, on the course machine and in the sandbox, with the same output. Each line shows the mode just set and what open() answered. The first open succeeds (owner, r bit set); after chmod 0400 the owner may not write; after chmod 0044 the owner may not even read, although group and other may: the owner class was chosen, and its bits are ---.', code: `#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/stat.h>

static void try_open(const char *path, int flags, const char *how) {
    struct stat st;
    stat(path, &st);
    int fd = open(path, flags);
    printf("mode %04o, owner opens for %-5s -> %s\\n", (unsigned)(st.st_mode & 0777), how,
           fd >= 0 ? "ok" : strerror(errno));
    if (fd >= 0) close(fd);
}

int main(void) {
    const char *path = "/tmp/m8-perms-demo.txt";
    close(open(path, O_CREAT | O_TRUNC | O_WRONLY, 0600));   // rw------- : owner only
    try_open(path, O_RDONLY, "read");
    chmod(path, 0400);                     // r-------- : owner may only read
    try_open(path, O_WRONLY, "write");
    chmod(path, 0044);                     // ---r--r-- : group and other may read
    try_open(path, O_RDONLY, "read");      // but the owner class is chosen first
    unlink(path);
    return 0;
}
` },
    internals: [
      '**Run.** Real output: `mode 0600, owner opens for read  -> ok`, `mode 0400, owner opens for write -> Permission denied`, `mode 0044, owner opens for read  -> Permission denied`.',
      '**Pick a class, test a bit.** The kernel function is generic_permission(). If the caller\'s filesystem UID equals the inode\'s owner, it uses the owner bits; else if the caller belongs to the inode\'s group, the group bits; else the other bits. (POSIX ACLs, if a file has them, extend this with named users and groups.) The check happens at open(): a file descriptor that is already open keeps working after a chmod.',
      '**Directories.** Directory bits mean something different: r lists the names, w creates, deletes and renames entries, x lets you use names inside it (search). Deleting a file needs write permission on the DIRECTORY, not on the file. The sticky bit on /tmp (mode 1777, shown as drwxrwxrwt) stops users from deleting each other\'s files there.',
      '**Create (optional).** The umask is applied only when a file is created. The program asks for 0600, which the usual umasks (0002 on the course machine, 0022 in the sandbox) do not change. chmod() is not affected by the umask at all.',
    ],
    experiments: [
      'Example 1: `ls -l /etc/shadow` on the course machine prints `-rw-r----- 1 root shadow`: mode 0640. Owner root reads and writes (6 = 4 + 2), group shadow reads (4), other gets nothing (0). An ordinary user who is not in group shadow falls into "other" and gets EACCES.',
      'Example 2: a file you own with mode 0044 (---r--r--): your open() for reading fails with EACCES. The kernel chose the owner class and found ---. It never looks at the group or other bits for you.',
      'Example 3: `ls -l /usr/bin/passwd` prints `-rwsr-xr-x 1 root root`, mode 4755. The s in the owner\'s x position is the setuid bit. Whoever runs passwd, it runs with root as its effective UID, so it can update /etc/shadow.',
      'In the program, change the last chmod to 0200 (write only) and open for reading. Predict the result before running.',
      'In the lab, set mode 0044 with the caller as owner and try to read. Then make the caller a different user in the file\'s group.',
    ],
    debug: {
      brief: 'The program should print `0644 rw-r--r--` for the report\'s mode. It prints `1204 -w----r--`.',
      code: `#include <stdio.h>

// Print a mode as octal and as ls -l style rwx letters.
static void show(unsigned mode) {
    const char *letters = "rwxrwxrwx";
    char s[10];
    for (int i = 0; i < 9; i++) s[i] = (mode & (0400u >> i)) ? letters[i] : '-';
    s[9] = '\\0';
    printf("%04o %s\\n", mode, s);
}

int main(void) {
    unsigned report_mode = 644;        // meant: owner rw, group r, other r
    show(report_mode);
    return 0;
}
`,
      hint: 'In C, how is 644 different from 0644?',
      rootCause: 'report_mode = 644 is the DECIMAL number 644, which is 01204 in octal: the sticky bit (01000), w for the owner (0200) and r for others (004). Passed to chmod(path, 644), it gives the owner -w-, so the owner cannot even read the file while "other" can.',
      fix: 'Write octal constants with a leading zero: unsigned report_mode = 0644; (and chmod(path, 0644)). Or use the names from <sys/stat.h>: S_IRUSR | S_IWUSR | S_IRGRP | S_IROTH.',
    },
    quiz: [
      { q: '/etc/shadow is owned by root, group shadow, mode 0640. A normal user (not in group shadow, no special privileges) opens it for reading. Result?', options: ['Allowed', 'EACCES: the "other" class has no bits', 'Allowed, because group may read', 'ENOENT'], answer: 1, explain: 'The user is neither owner nor in the group, so the other bits (---) are checked.' },
      { q: 'You own a file with mode 0044. Can you read it?', options: ['Yes, other has r', 'No: as the owner, only the owner bits (---) are checked', 'Yes, owners can always read', 'Only through a symlink'], answer: 1, explain: 'One class is chosen; there is no fallback to group or other. The real program printed "Permission denied".' },
      { q: 'What is mode 0750 in rwx form?', options: ['rwxr-x---', 'rwxrw----', 'rw-r-x---', 'rwxr-xr-x'], answer: 0, explain: '7 = rwx, 5 = r-x, 0 = ---.' },
      { q: 'What does printf("%04o\\n", 644u) print?', options: ['0644', '1204', '644', '0284'], answer: 1, explain: 'Decimal 644 is 1204 in octal. Without the leading 0, a mode constant is decimal.' },
    ],
    practical: { task: 'Write the octal mode (as you would pass to chmod in C) for rw-r----- .', accept: ['0640', '640'], hint: 'rw- = 4 + 2, r-- = 4, --- = 0.', explain: '0640: owner read/write, group read, others nothing.' },
  }),

  L({
    id: 'm8-perms.2', title: 'Capabilities',
    summary: 'Linux splits root\'s power into about 40 separate capabilities. The permission check consults them only after the mode bits have said no.',
    prerequisites: ['m8-perms.1'],
    intro: [
      'Root can open a file with mode 0000, yet the check of the previous lesson would refuse it. Root is not magic. **When the mode bits say no, the kernel asks one more question: does this process hold a capability that overrides the check?** A **capability** is one piece of root\'s traditional power, like one key cut from a master key ring. Linux has about 40. **CAP_DAC_OVERRIDE** bypasses file permission checks, **CAP_DAC_READ_SEARCH** bypasses them for reading only, CAP_NET_BIND_SERVICE allows binding ports below 1024, CAP_NET_RAW allows raw sockets, CAP_SYS_ADMIN covers many administrative operations.',
      'Each capability has a number. A process stores its **capability sets** as 64-bit masks, one bit per capability: bit 1 is CAP_DAC_OVERRIDE, so a mask holding only it is 0x2. `grep Cap /proc/self/status` shows the sets as hex masks. The one that counts for checks is the **effective** set, CapEff. On the course machine an ordinary shell shows `CapEff: 0000000000000000`.',
      'A process running as UID 0 normally holds all capabilities. A container can run as root with most of them removed. An ordinary program can be given just the one it needs through **file capabilities** stored on its executable. A refused privileged operation fails with **EPERM** ("Operation not permitted"); a refusal by the mode bits is EACCES.',
      'The program models the kernel\'s check: first the mode bits, then the two capabilities, each tested as one bit of the effective mask.',
    ],
    terms: [
      { term: 'Capability', meaning: 'One separately grantable piece of root\'s privileges, such as CAP_DAC_OVERRIDE.' },
      { term: 'CAP_DAC_OVERRIDE', meaning: 'Capability 1: bypass read/write permission checks (DAC = discretionary access control, the mode bits).' },
      { term: 'CAP_DAC_READ_SEARCH', meaning: 'Capability 2: bypass permission checks for reading files and searching directories only.' },
      { term: 'Capability sets', meaning: 'Per process: permitted, effective, inheritable, bounding and ambient (CapPrm, CapEff, CapInh, CapBnd, CapAmb in /proc/<pid>/status).' },
      { term: 'File capabilities', meaning: 'Capabilities stored on an executable (setcap) that a process gains when it runs it.' },
      { term: 'EACCES vs EPERM', meaning: 'EACCES: permission bits deny access. EPERM: the operation needs a privilege (capability) the process lacks.' },
    ],
    program: { note: 'A simulated model, so it runs in the browser. Step check() for each line: bits picks one class with a shift and & 7, exactly as in the previous lesson. Only if those bits refuse does it test capabilities, with 1ULL << number. Watch the fourth line: UID 0 with no capabilities is refused like anyone else, and the last two lines: CAP_DAC_READ_SEARCH helps for reading only.', code: `#include <stdio.h>

#define CAP_DAC_OVERRIDE    1        // capability numbers are bit positions
#define CAP_DAC_READ_SEARCH 2
#define R 4
#define W 2

// A model of the kernel's check (no groups): first the mode bits, then capabilities.
static const char *check(unsigned uid, unsigned long long caps, unsigned owner, unsigned mode, unsigned want) {
    unsigned bits = (uid == owner) ? (mode >> 6) & 7 : mode & 7;
    if ((bits & want) == want) return "allowed by mode bits";
    if (caps & (1ULL << CAP_DAC_OVERRIDE)) return "allowed by CAP_DAC_OVERRIDE";
    if (want == R && (caps & (1ULL << CAP_DAC_READ_SEARCH))) return "allowed by CAP_DAC_READ_SEARCH";
    return "denied (EACCES)";
}

int main(void) {
    unsigned long long all = (1ULL << 41) - 1, none = 0, rs = 1ULL << CAP_DAC_READ_SEARCH;
    printf("user 1000, no caps,      read  -> %s\\n", check(1000, none, 0, 0640, R));
    printf("root, all caps,          read  -> %s\\n", check(0, all, 0, 0640, R));
    printf("root, all caps,          write -> %s\\n", check(0, all, 1000, 0600, W));
    printf("root, no caps,           write -> %s\\n", check(0, none, 1000, 0600, W));
    printf("user 1000, READ_SEARCH,  read  -> %s\\n", check(1000, rs, 0, 0640, R));
    printf("user 1000, READ_SEARCH,  write -> %s\\n", check(1000, rs, 0, 0640, W));
    return 0;
}
` },
    internals: [
      '**Mode bits, then capabilities.** In the kernel, generic_permission() first checks the chosen class of mode bits. Only if they refuse does it test capabilities in the effective set: CAP_DAC_READ_SEARCH, which grants a pure read of a file or a search of a directory, and CAP_DAC_OVERRIDE, which grants read and write, and execute only if at least one x bit is set on the file (even root cannot run a file nobody may execute). The model leaves out groups and execute, and the yes/no answer does not depend on the order it tests the two capabilities in.',
      '**The five sets.** **Permitted** (what the process may use), **effective** (what is used in checks now), **inheritable** and **ambient** (what may pass through execve), and **bounding** (an upper limit that can only shrink). On the course machine CapBnd is 000001ffffffffff: bits 0 to 40, the 41 capabilities this kernel knows (the highest, CAP_CHECKPOINT_RESTORE, is number 40).',
      '**Other layers (optional).** The sandbox that runs this course\'s real programs shows all five sets as 0000000000000000, including the bounding set (Docker started it with every capability dropped). It also shows NoNewPrivs: 1, which stops it from gaining capabilities from setuid or setcap programs. Capabilities are one layer among several: Linux Security Modules (AppArmor on Ubuntu, SELinux on Fedora and RHEL) and seccomp filters can deny an operation even when the mode bits and capabilities allow it.',
    ],
    experiments: [
      'Example 1: `grep Cap /proc/self/status` in an ordinary shell on the course machine prints CapInh, CapPrm, CapEff and CapAmb as 0000000000000000 and `CapBnd: 000001ffffffffff`. The process holds nothing. The bounding set only says what it could still be given.',
      'Example 2: `capsh --decode=0000000000000002` prints `0x0000000000000002=cap_dac_override`. 0x2 is 1 << 1, and CAP_DAC_OVERRIDE is capability number 1.',
      'Example 3: `getcap /usr/bin/ping` prints `/usr/bin/ping cap_net_raw=ep`. ping is not setuid root. The file carries just CAP_NET_RAW (number 13, mask 0x2000), which it gains when run: e = effective, p = permitted.',
      'In the program, give the user in the last two lines all capabilities (all instead of rs) and predict both results.',
    ],
    debug: {
      brief: 'The program says a process holding only CAP_CHOWN can bypass permission checks, and one holding only CAP_DAC_OVERRIDE cannot. It should be the other way round.',
      code: `#include <stdio.h>

#define CAP_CHOWN        0
#define CAP_DAC_OVERRIDE 1

// Does a process with this effective set bypass file permission checks?
static const char *can_override(unsigned long long cap_eff) {
    return (cap_eff & CAP_DAC_OVERRIDE) ? "yes" : "no";
}

int main(void) {
    printf("holds only CAP_CHOWN:        %s\\n", can_override(1ULL << CAP_CHOWN));
    printf("holds only CAP_DAC_OVERRIDE: %s\\n", can_override(1ULL << CAP_DAC_OVERRIDE));
    return 0;
}
`,
      hint: 'CAP_DAC_OVERRIDE is 1. Is that a bit position or a mask?',
      rootCause: 'Capability constants are bit NUMBERS, but cap_eff is a MASK. cap_eff & CAP_DAC_OVERRIDE tests mask bit 0 (value 1), which is CAP_CHOWN. With only CAP_CHOWN, cap_eff is 1 and the test is true; with only CAP_DAC_OVERRIDE, cap_eff is 2 and 2 & 1 is 0.',
      fix: 'Shift first: return (cap_eff & (1ULL << CAP_DAC_OVERRIDE)) ? "yes" : "no";',
    },
    quiz: [
      { q: 'Which capability lets a process read a file whose mode is 0000?', options: ['CAP_NET_ADMIN', 'CAP_DAC_OVERRIDE (or CAP_DAC_READ_SEARCH for reading)', 'CAP_SYS_NICE', 'None: 0000 is unreadable for everyone'], answer: 1, explain: 'DAC = discretionary access control, the mode bits. Root reads such files because it holds these capabilities.' },
      { q: 'A process\'s CapEff line is 0000000000000002. Which capability does it hold?', options: ['CAP_CHOWN (number 0)', 'CAP_DAC_OVERRIDE (number 1)', 'CAP_DAC_READ_SEARCH (number 2)', 'Two capabilities'], answer: 1, explain: '0x2 = 1 << 1: only bit 1 is set, and bit 1 is CAP_DAC_OVERRIDE.' },
      { q: 'A process runs as UID 0 but its effective capability set is empty. It opens for writing a file owned by UID 1000 with mode 0600. Result?', options: ['Allowed: UID 0 is root', 'EACCES: it falls into "other", whose bits are ---, and no capability overrides', 'EPERM', 'Allowed for reading only'], answer: 1, explain: 'The kernel checks capabilities, not the number 0. The model\'s line "root, no caps, write" shows the same.' },
      { q: 'What does the model print for user 1000 holding only CAP_DAC_READ_SEARCH, asking to write a root-owned 0640 file?', options: ['allowed by mode bits', 'allowed by CAP_DAC_OVERRIDE', 'allowed by CAP_DAC_READ_SEARCH', 'denied (EACCES)'], answer: 3, explain: 'The other bits are ---, the process lacks CAP_DAC_OVERRIDE, and CAP_DAC_READ_SEARCH only helps for reading.' },
    ],
    practical: { task: 'CAP_NET_RAW is capability number 13. Write the mask with only that bit set in hex, as /proc/self/status would show it (or as a 0x constant).', accept: ['0000000000002000', '0x2000', '2000'], hint: '1 << 13 = 8192.', explain: '1 << 13 = 0x2000; capsh --decode=0000000000002000 prints cap_net_raw.' },
  }),
];
