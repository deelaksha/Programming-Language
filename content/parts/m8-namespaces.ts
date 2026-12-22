import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

// m8-namespaces split into 3 one-idea lessons: namespace, control group, container. Namespace IDs, cgroup paths
// and limits differ between the course machine and the sandbox (itself a Docker container), so they appear in
// the text as captured output. Part 1's real program prints only yes/no comparisons; parts 2 and 3 use simulated
// models. Command output was captured on the course machine (Ubuntu 24.04, Linux 7.0.0-43-generic, gcc 13.3)
// and, where marked, by C programs run in the sandbox.
export const parts: Lesson[] = [
  L({
    id: 'm8-namespaces.1', title: 'Namespace',
    summary: 'A namespace gives a group of processes their own copy of one global resource, such as process numbers or the hostname.',
    prerequisites: ['m8-perms', 'm8-linux-boot'],
    intro: [
      'Some things in Linux look global: the list of process IDs, the mounted filesystems, the network interfaces, the hostname. A **namespace** makes one of them per-group instead, like giving a room its own whiteboard. **Processes inside see their own copy of the resource; changes inside are invisible outside.**',
      'Each namespace type isolates one resource. In a **PID namespace**, process numbers start again at 1. A **mount namespace** has a separate list of mounted filesystems. A **network namespace** has its own interfaces, addresses, routes and firewall. A **UTS namespace** has its own hostname (the name comes from the uname structure). **IPC**: its own System V IPC objects and POSIX message queues. A **user namespace** has its own UID mapping and capabilities, so "root" inside can be an ordinary user outside. **cgroup** and **time** complete the list.',
      'Every process is in exactly one namespace of each type, shown as symbolic links in **/proc/<pid>/ns/**. Each link reads like `uts:[4026531838]`: the type, then a number that identifies the namespace. Same number, same namespace. A child made by fork() starts in all of its parent\'s namespaces. New ones are created only on request, with the system calls clone / unshare / setns: flags to clone() or unshare() create them, and setns() joins an existing one.',
      'The program reads its own links and checks, with a child process, that fork() keeps the child in the parent\'s UTS namespace.',
    ],
    terms: [
      { term: 'Namespace', meaning: 'A kernel feature that gives a set of processes their own instance of a global resource (PIDs, mounts, network, hostname…).' },
      { term: 'PID namespace', meaning: 'Its own process numbering; the first process in it is PID 1 there.' },
      { term: 'Mount namespace', meaning: 'Its own list of mounts, so it can have a different root filesystem.' },
      { term: 'Network namespace', meaning: 'Its own network interfaces, IP addresses, routing tables and firewall rules.' },
      { term: 'UTS namespace', meaning: 'Its own hostname and domain name.' },
      { term: 'User namespace', meaning: 'Its own UID/GID mapping and capabilities: root inside can be mapped to an unprivileged UID outside.' },
      { term: '/proc/<pid>/ns/', meaning: 'One symlink per namespace type, reading type:[number]; equal numbers mean the same namespace.' },
      { term: 'clone / unshare / setns', meaning: 'System calls that create a process in new namespaces, move the caller into new ones, or join an existing one.' },
    ],
    program: { realOnly: true, note: 'Runs for real and only reads /proc, so it needs no privileges. It prints only comparisons, because the namespace numbers themselves differ between the course machine and the sandbox. Watch the child: it reads its own /proc/self/ns/uts and reports through its exit status whether the text equals the copy it inherited from the parent.', code: `#define _DEFAULT_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

static void link_of(const char *path, char *out, size_t size) {
    ssize_t n = readlink(path, out, size - 1);   // e.g. "uts:[4026531838]"
    out[n < 0 ? 0 : n] = '\\0';
}

int main(void) {
    char uts[64], pid[64], pid_kids[64], child_uts[64];
    link_of("/proc/self/ns/uts", uts, sizeof uts);
    link_of("/proc/self/ns/pid", pid, sizeof pid);
    link_of("/proc/self/ns/pid_for_children", pid_kids, sizeof pid_kids);
    printf("link starts with \\"uts:[\\": %s\\n", strncmp(uts, "uts:[", 5) == 0 ? "yes" : "no");
    printf("children get my PID namespace: %s\\n", strcmp(pid, pid_kids) == 0 ? "yes" : "no");
    if (fork() == 0) {                           // the child: does it see the same namespace?
        link_of("/proc/self/ns/uts", child_uts, sizeof child_uts);
        _exit(strcmp(uts, child_uts) == 0 ? 0 : 1);
    }
    int status = 0;
    wait(&status);
    printf("child is in my UTS namespace: %s\\n", WEXITSTATUS(status) == 0 ? "yes" : "no");
    return 0;
}
` },
    internals: [
      '**Inspect.** Real output, the same in both places: `link starts with "uts:[": yes`, `children get my PID namespace: yes`, `child is in my UTS namespace: yes`. The numbers behind it differ. On the course machine (the host) `ls -l /proc/self/ns/` shows `mnt:[4026531832]`, `net:[4026531833]`, `pid:[4026531836]`, `user:[4026531837]`, `uts:[4026531838]`. A program run in the sandbox saw, for example, `mnt:[4026532747]`, `pid:[4026533123]`, `uts:[4026532754]`, all different, but `user:[4026531837]`, the same user namespace as the host: Docker does not use user namespaces unless configured to.',
      '**Create and join.** Namespaces are created with flags to clone() (CLONE_NEWPID, CLONE_NEWNS, CLONE_NEWNET, CLONE_NEWUTS, CLONE_NEWIPC, CLONE_NEWUSER, CLONE_NEWCGROUP) or unshare(), and joined with setns() on a /proc/<pid>/ns file. For example (not runnable here):\n```\nunshare(CLONE_NEWUTS);     /* a new UTS namespace for the caller */\nsethostname("box", 3);     /* changes the hostname only inside it */\n```\nThis needs CAP_SYS_ADMIN, so it is shown as a listing: the sandbox holds no capabilities and refuses it.',
      '**Identify (optional).** The number in the link is the inode number of the namespace in the kernel\'s internal nsfs filesystem. pid_for_children names the PID namespace this process\'s future children will be created in; it differs from pid only after unshare(CLONE_NEWPID), because a process never changes its own PID namespace.',
    ],
    experiments: [
      'Example 1: `ls -l /proc/self/ns/` on the course machine lists cgroup, ipc, mnt, net, pid, pid_for_children, time, time_for_children, user and uts, for example `uts -> uts:[4026531838]`. That is the namespace of the ls process itself.',
      'Example 2: in bash, `readlink /proc/$$/ns/uts` (the shell) and `readlink /proc/self/ns/uts` (the readlink command, a child of the shell) both print `uts:[4026531838]`. The child inherited the shell\'s namespace.',
      'Example 3: as root, `unshare --uts sh -c \'hostname box; hostname\'` prints box, while `hostname` in another terminal still prints the machine\'s name. The change happened in a new UTS namespace that only that sh is in.',
      'In the program, compare "/proc/self/ns/net" as well: predict the answer before running.',
    ],
    debug: {
      brief: 'A program calls `unshare(CLONE_NEWPID)` (as root, and it succeeds) and then prints getpid(), expecting 1. It prints its old PID, for example 4242. Its next fork() creates a child that is PID 1.',
      hint: 'Which process is moved into the new PID namespace: the caller, or its future children?',
      rootCause: 'A process\'s PID cannot change while it runs, so unshare(CLONE_NEWPID) does not move the caller. It only sets the namespace in which the caller\'s future children are created (visible as /proc/self/ns/pid_for_children). The first child forked afterwards becomes PID 1 of the new namespace.',
      fix: 'Fork after unshare(CLONE_NEWPID) and do the work in the child, which is PID 1 there (or create the child directly with clone(CLONE_NEWPID)). The tool `unshare --pid --fork` does exactly this.',
    },
    quiz: [
      { q: 'Which namespace gives a group of processes its own hostname?', options: ['PID', 'mount', 'UTS', 'user'], answer: 2, explain: 'UTS (from the struct utsname returned by uname) holds the hostname and domain name.' },
      { q: 'Two processes show net:[4026531833] in /proc/<pid>/ns/net. What does that tell you?', options: ['They are in the same network namespace', 'They have the same PID', 'They are both root', 'Nothing: the number is random per read'], answer: 0, explain: 'The number identifies the namespace; equal numbers mean the same one.' },
      { q: 'A process forks a child. Which namespaces is the child in?', options: ['New ones of every type', 'The same ones as its parent', 'Only the host\'s', 'None until it calls setns'], answer: 1, explain: 'fork() keeps the child in all of its parent\'s namespaces. The real program printed "child is in my UTS namespace: yes".' },
      { q: 'In the sandbox, the user namespace link matched the host\'s (user:[4026531837]). What does that mean?', options: ['The sandbox runs as root on the host', 'UIDs are not remapped: a UID inside is the same UID outside', 'The sandbox has no users', 'User namespaces are disabled in the kernel'], answer: 1, explain: 'Docker uses user namespaces only when configured to (userns-remap or rootless mode).' },
    ],
    practical: { task: 'Which namespace type would you create to let a process change the hostname without affecting the rest of the machine? (one word)', accept: ['uts', 'uts namespace'], hint: 'It is named after the structure uname() fills in.', explain: 'A new UTS namespace has its own hostname; sethostname inside it changes only that copy.' },
  }),

  L({
    id: 'm8-namespaces.2', title: 'Control group',
    summary: 'A control group (cgroup) puts processes in a group. The group\'s files in /sys/fs/cgroup set limits on memory, process count and CPU time.',
    prerequisites: ['m8-namespaces.1'],
    intro: [
      '**Namespaces change what a process can see; cgroups limit how much it can use.** A **cgroup (control group)** is that limit-setter. Version 2, used by current systems, arranges all processes in one tree of groups, mounted at `/sys/fs/cgroup`. Every process is in exactly one group. `/proc/self/cgroup` names it, for example `0::/user.slice/user-1002.slice/session-2910.scope` for a shell on the course machine.',
      'Each kind of resource is handled by a **controller**: memory, pids, cpu, io. A group\'s directory holds the controllers\' files. **memory.max** is the most memory (in bytes) the group may use, and **pids.max** the most processes. **cpu.max** holds two numbers, a **quota** and a **period** in microseconds: "50000 100000" allows 50 ms of CPU time in every 100 ms, half of one CPU. The word **max** in any of them means "no limit".',
      'The kernel enforces the limits. A group over memory.max has its memory reclaimed; if that fails, the **OOM killer** kills a process in it. A fork() that would exceed pids.max fails with EAGAIN. A group that used up its CPU quota waits until the next period.',
      'The program parses the text of these files as a careful program must: a number, or the word max.',
    ],
    terms: [
      { term: 'cgroup (control group)', meaning: 'A group of processes with resource limits and accounting, managed through files in /sys/fs/cgroup.' },
      { term: 'Controller', meaning: 'One kind of cgroup resource: memory, pids, cpu, io, cpuset.' },
      { term: 'memory.max', meaning: 'The group\'s memory limit in bytes, or max.' },
      { term: 'pids.max', meaning: 'The most processes and threads the group may have at once, or max.' },
      { term: 'cpu.max', meaning: '"quota period": CPU time the group may use per period, in microseconds; quota max = no limit.' },
      { term: 'OOM killer', meaning: 'The kernel code that kills a process when memory cannot be reclaimed (OOM = out of memory).' },
    ],
    program: { note: 'A simulated model, so it runs in the browser. The strings are the contents of cgroup files: the first two are what the sandbox\'s own files hold, the cpu.max one is a half-CPU limit, and the last is a group with no limit. Step parse_limit: it handles "max" before trying digits, and stops at the first character that is not a digit, so cpu_max + 6 (the text after "50000 ") gives the period.', code: `#include <stdio.h>
#include <string.h>

// Parse one number from a cgroup v2 file. The word "max" means "no limit": return -1.
static long long parse_limit(const char *text) {
    if (strncmp(text, "max", 3) == 0) return -1;
    long long v = 0;
    for (int i = 0; text[i] >= '0' && text[i] <= '9'; i++) v = v * 10 + (text[i] - '0');
    return v;
}

int main(void) {
    const char *memory_max = "268435456\\n";      // the sandbox's /sys/fs/cgroup files
    const char *pids_max = "64\\n";
    const char *cpu_max = "50000 100000\\n";       // another group: quota and period in us
    const char *host_memory_max = "max\\n";       // a group with no memory limit
    printf("memory.max: %lld MiB\\n", parse_limit(memory_max) / (1024 * 1024));
    printf("pids.max:   %lld processes\\n", parse_limit(pids_max));
    long long quota = parse_limit(cpu_max), period = parse_limit(cpu_max + 6);
    printf("cpu.max:    %lld%% of one CPU\\n", quota * 100 / period);
    long long none = parse_limit(host_memory_max);
    printf("no limit:   %s\\n", none < 0 ? "unlimited" : "limited");
    return 0;
}
` },
    internals: [
      '**Read the limits.** Real files, read by a C program in the sandbox: `/proc/self/cgroup` is `0::/`, `memory.max` is `268435456` (256 MiB), `pids.max` is `64`, `cpu.max` is `100000 100000` (one whole CPU). They match the Docker options the sandbox was started with: --memory 256m, --pids-limit 64, --cpus 1. On the course machine the shell\'s session group has `memory.max` = `max` and `cpu.max` = `max 100000`: no limits.',
      '**Create, move, charge.** The "0::" at the start of a /proc/self/cgroup line means cgroup v2 (hierarchy 0, no controller list). Groups are made with mkdir in /sys/fs/cgroup, a process is moved by writing its PID to the group\'s cgroup.procs file, and limits are set by writing to the files above. The kernel charges the memory a process uses, and every new process, to its group and to each group above it in the tree.',
      '**Group-wide (optional).** Limits apply to the whole group, not to each process: pids.max counts every process and thread in the group. The sandbox showed `0::/` although it is not the root of the host\'s tree: a cgroup namespace makes the container\'s own group look like the root, so the limits sit directly in /sys/fs/cgroup.',
    ],
    experiments: [
      'Example 1: `cat /proc/self/cgroup` on the course machine prints one line, `0::/user.slice/user-1002.slice/session-2910.scope` (the session number changes with each login). The path is the cat process\'s group in the tree under /sys/fs/cgroup.',
      'Example 2: in that session group, `cat cpu.max` prints `max 100000`: quota max, period 100000 µs. "max" means the group may use as much CPU time as it can get.',
      'Example 3: the sandbox\'s memory.max is 268435456. 268435456 / 1048576 = 256, so programs in the sandbox may use at most 256 MiB together. A program that allocates and touches more is killed.',
      'In the program, set cpu_max to "200000 100000" and predict the percentage: a quota larger than the period allows more than one CPU.',
    ],
    debug: {
      brief: 'A service checks its group\'s memory limit before starting and refuses to run: "memory limit 0 bytes". The group has no limit at all.',
      code: `#include <stdio.h>
#include <stdlib.h>

// A service checks its container's memory limit before starting.
// The text is what /sys/fs/cgroup/memory.max contains when no limit is set.
int main(void) {
    const char *memory_max = "max\\n";
    long limit = atol(memory_max);
    if (limit < 64L * 1024 * 1024) {
        printf("memory limit %ld bytes is below 64 MiB: refusing to start\\n", limit);
        return 0;
    }
    printf("memory limit %ld bytes: starting\\n", limit);
    return 0;
}
`,
      hint: 'What does memory.max contain when there is no limit, and what does atol do with text that is not a number?',
      rootCause: 'When no limit is set, cgroup v2 writes the word "max" in memory.max, not a number. atol("max\\n") finds no digits and returns 0 (it cannot report errors), so the service believes its limit is 0 bytes.',
      fix: 'Handle the documented special value first, as parse_limit does: if (strncmp(text, "max", 3) == 0) the limit is unlimited; otherwise parse the digits (strtoll, checking that it consumed some). Also handle the file being absent.',
    },
    quiz: [
      { q: 'Which mechanism enforces the sandbox\'s 256 MiB memory limit?', options: ['A namespace', 'A cgroup (memory.max)', 'The C library', 'The hostname'], answer: 1, explain: 'Namespaces change visibility; cgroups limit resources.' },
      { q: 'A group\'s memory.max contains "max". What does it mean?', options: ['The group uses all memory now', 'No memory limit is set', 'The limit is 0', 'The file is broken'], answer: 1, explain: 'max is cgroup v2\'s word for "unlimited".' },
      { q: 'cpu.max contains "25000 100000". How much CPU may the group use?', options: ['25% of one CPU', '25 CPUs', '4 CPUs', 'No limit'], answer: 0, explain: '25000 µs of CPU time per 100000 µs period is a quarter of one CPU.' },
      { q: 'A group has pids.max 64 and already holds 64 processes. One of them calls fork(). Result?', options: ['fork() fails with EAGAIN', 'The oldest process is killed', 'The child is created in another group', 'pids.max is raised automatically'], answer: 0, explain: 'The pids controller refuses the new process; fork() returns -1 with errno EAGAIN.' },
    ],
    practical: { task: 'The sandbox\'s memory.max contains 268435456. How many MiB is that?', accept: ['256', '256 mib'], hint: '1 MiB = 1048576 bytes.', explain: '268435456 / 1048576 = 256.' },
  }),

  L({
    id: 'm8-namespaces.3', title: 'Container',
    summary: 'A container is a group of ordinary processes on the host kernel. Namespaces give them their own view, a cgroup gives them limits, and an image gives them their own root filesystem.',
    prerequisites: ['m8-namespaces.2'],
    intro: [
      'A **container** is not a small virtual machine. **There is no second kernel: a container\'s processes are ordinary processes of the host kernel.** A **container runtime** (Docker, Podman, the runc program they use) builds one from the pieces of the last two lessons. It adds new namespaces of every type and a cgroup with the configured limits. It adds a root filesystem of its own, the **container image**, drops capabilities and installs a system-call filter, **seccomp**.',
      'Inside, the view is the container\'s own. Its first process is PID 1 in its PID namespace, `ps` shows only the container\'s processes, the hostname is the container\'s (Docker uses the container ID), and `/` is the image. From the host, the same processes show up with ordinary, larger PIDs: one process, two numbers.',
      'The sandbox that runs this course\'s real programs is such a container. A C program run there sees a hostname like `e2b33c8a9dc3` and `run.sh` as PID 1, where the course machine has `systemd`. But `uname()` reports the same kernel release in both, 7.0.0-43-generic. There is only one kernel.',
      'The program models the kernel\'s process table for a host with one container: the view from inside, the view from the host, and what happens when the container\'s PID 1 exits.',
    ],
    terms: [
      { term: 'Container', meaning: 'A group of processes isolated with namespaces, limited with a cgroup and given their own root filesystem; they share the host kernel.' },
      { term: 'Container runtime', meaning: 'The program that creates containers from these kernel features: runc, used by Docker and Podman, or crun.' },
      { term: 'Container image', meaning: 'The files of the container\'s root filesystem, usually stacked layers mounted with overlayfs.' },
      { term: 'seccomp', meaning: 'A filter that restricts which system calls a process may make; Docker applies a default one to containers.' },
    ],
    program: { note: 'A simulated model of one kernel\'s process table, so it runs in the browser. Each process has its host PID, the PID namespace it is in, and its PID inside that namespace. Step the first loop: "ps inside the container" lists only namespace 1, with its own numbers. The second loop marks the whole namespace dead when its PID 1 exits; the host\'s processes are untouched.', code: `#include <stdio.h>

// The kernel's process table, simplified: each process is in one PID namespace.
struct proc { const char *name; int host_pid; int pidns; int pid_inside; int alive; };

int main(void) {
    struct proc t[] = {
        {"systemd", 1, 0, 1, 1}, {"bash", 2310, 0, 2310, 1},   // the host: namespace 0
        {"sh", 4242, 1, 1, 1}, {"app", 4250, 1, 2, 1},         // a container: namespace 1
    };
    printf("ps inside the container:\\n");
    for (int i = 0; i < 4; i++)
        if (t[i].pidns == 1)
            printf("  pid %d %-4s (the host calls it pid %d)\\n", t[i].pid_inside, t[i].name, t[i].host_pid);
    printf("the container's pid 1 exits: the kernel kills its whole namespace\\n");
    for (int i = 0; i < 4; i++)
        if (t[i].pidns == 1) t[i].alive = 0;
    printf("ps on the host:\\n");
    for (int i = 0; i < 4; i++)
        if (t[i].alive) printf("  pid %d %s\\n", t[i].host_pid, t[i].name);
    return 0;
}
` },
    internals: [
      '**Build.** What a runtime such as runc does, in order: create the namespaces, put the new process in a cgroup with the configured limits, mount the image layers with overlayfs and switch its root to them (pivot_root), mount /proc, /sys (often read-only) and /dev, drop capabilities, set no_new_privs and a seccomp filter, switch to the configured user, and finally execve the container\'s first program, which becomes PID 1 in its PID namespace.',
      '**Stop.** If PID 1 of a PID namespace exits, the kernel sends SIGKILL to every other process in that namespace: the container stops. PID 1 also inherits orphaned processes inside the container and must reap them with wait(), the job systemd does on the host.',
      '**Leaks (optional).** What namespaces do not isolate: the kernel itself (same version, same bugs), most sysctls, and parts of /proc: in the sandbox, /proc/meminfo reports the host\'s 102995892 kB of RAM although the container may use 256 MiB. The sandbox also shows `/proc/self/uid_map` as `0 0 4294967295`, the identity mapping: no user namespace remapping, so its UID 10001 is UID 10001 on the host.',
    ],
    experiments: [
      'Example 1: `uname -r` prints 7.0.0-43-generic on the course machine, and a C program calling uname() in the sandbox printed the same release. Containers share the host kernel, so a kernel bug affects every container on the machine.',
      'Example 2: `cat /proc/1/comm` on the course machine prints `systemd`. A C program reading /proc/1/comm in the sandbox printed `run.sh`. Same file name, different PID namespaces, different PID 1.',
      'Example 3: `systemd-detect-virt -c` on the course machine prints `none`: the shell is not running in a container.',
      'In the program, add a third container process {"worker", 4300, 1, 3, 1} (and change the loop bounds to 5): where does it appear in each listing?',
    ],
    debug: {
      brief: 'A service sizes its cache to a quarter of the machine\'s memory. On a laptop it runs fine; in a container limited to 256 MiB it is killed by the OOM killer soon after starting.',
      code: `#include <stdio.h>

// A service sizes its cache to a quarter of the machine's memory.
// The numbers are what it reads inside a container limited to 256 MiB.
int main(void) {
    long long memtotal_kb = 102995892;          // MemTotal from /proc/meminfo
    long long memory_max = 268435456;           // /sys/fs/cgroup/memory.max
    long long cache = memtotal_kb * 1024 / 4;   // a quarter of "the machine"
    printf("cache: %lld MiB, container limit: %lld MiB\\n", cache / 1048576, memory_max / 1048576);
    printf("cache fits in the limit: %s\\n", cache < memory_max ? "yes" : "no");
    return 0;
}
`,
      hint: 'Whose memory does /proc/meminfo describe inside a container?',
      rootCause: '/proc/meminfo is not isolated: inside the container it still reports the host\'s RAM (102995892 kB in the sandbox). A quarter of that is about 25145 MiB, far above the cgroup\'s 256 MiB limit, so the group runs out of memory and the OOM killer ends the service.',
      fix: 'Read the cgroup limit (/sys/fs/cgroup/memory.max, handling "max") and size the cache from the smaller of that and MemTotal.',
    },
    quiz: [
      { q: 'Inside a container, uname -r prints the kernel version. Compared with the host it is…', options: ['Always older', 'The same: containers share the host kernel', 'The version of the container image', 'Different on every run'], answer: 1, explain: 'The sandbox and the course machine both reported 7.0.0-43-generic.' },
      { q: 'What is the main difference between a container and a virtual machine?', options: ['A container has no files', 'A container\'s processes run on the host\'s kernel; there is no second kernel', 'A container cannot use the network', 'A container always runs as root'], answer: 1, explain: 'Namespaces and cgroups isolate ordinary processes of one kernel.' },
      { q: 'The container\'s PID 1 exits. What happens to the other processes in its PID namespace?', options: ['They keep running', 'The kernel kills them', 'They move to the host\'s namespace', 'One of them becomes PID 1'], answer: 1, explain: 'The kernel sends SIGKILL to the rest of the namespace; the container stops. The model shows the same.' },
      { q: 'In the program, which PID does the host use for the process the container calls pid 2?', options: ['2', '4242', '4250', '2310'], answer: 2, explain: 'app is pid 2 inside namespace 1 and pid 4250 in the host\'s view.' },
    ],
    practical: { task: 'In the program, what PID does the host give the container\'s pid 1?', accept: ['4242'], hint: 'Look at the first listing.', explain: 'sh is pid 1 inside the container and pid 4242 on the host.' },
  }),
];
