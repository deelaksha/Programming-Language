import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

// m8-vfs split into three parts: the file descriptor and what it points to, the filesystem objects
// (inode, names, links), and the VFS layer that gives every kind of file the same calls.
export const parts: Lesson[] = [
  L({
    id: 'm8-vfs.1', title: 'File descriptor',
    summary: 'A file descriptor is an index into the process\'s fd table. Its slot points at an open file description, which holds the offset.',
    prerequisites: ['m8-task-struct'],
    intro: [
      'When open() succeeds it returns a small integer, a **file descriptor** (fd), like a cloakroom ticket. Every later read(), write(), lseek() or close() names the file by that number. 0, 1 and 2 are already open when a program starts: standard input, output and error. **open() always returns the lowest unused number**, so the first file a program opens is usually fd 3. A process that runs out of numbers gets **EMFILE**.',
      'The number is an index into the process\'s **fd table**. Each slot points to an **open file description**, the kernel object that open() creates. It holds the current **offset** (the file position where the next read or write starts), the open flags (read-only, append…) and a reference count.',
      'Two calls make the difference visible. **dup()** creates a second fd pointing to the SAME description, so both share one offset; **dup2()** does the same but lets you choose the number. Calling **open()** again on the same file creates a NEW description with its own offset. fork() copies the fd table, so parent and child share descriptions and offsets too. The program below opens a file in the current directory, writes 11 bytes, then compares the three fds\' offsets.',
    ],
    terms: [
      { term: 'File descriptor (fd)', meaning: 'A small non-negative integer naming an open file within one process.' },
      { term: 'fd table', meaning: 'Per-process array (in files_struct) mapping fd numbers to open file descriptions.' },
      { term: 'Open file description', meaning: 'Kernel object (struct file) created by open(): offset, flags, operations, reference count.' },
      { term: 'Offset (file position)', meaning: 'Where the next read or write starts. Advanced by read and write, set by lseek.' },
      { term: 'dup() / dup2()', meaning: 'Create another fd for the same open file description (dup2 chooses the number).' },
      { term: 'EMFILE', meaning: '"Too many open files": the process reached its fd limit (RLIMIT_NOFILE).' },
    ],
    lab: { id: 'm8-vfs', props: { mode: 'fd' }, caption: 'Run open, read, write, dup, lseek, close and fork and follow every fd through the three tables: fd table → open file description (offset, flags, refcount) → inode → filesystem. Reproduce the program: open rw, write 11, dup, open again, lseek the dup.' },
    program: { realOnly: true, code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int a = open("fd-demo.txt", O_CREAT | O_TRUNC | O_RDWR, 0600);  // new open file description
    if (a < 0) { perror("open"); return 1; }
    if (write(a, "hello, vfs\\n", 11) != 11) return 1;             // a's offset is now 11
    int b = dup(a);                           // a second fd for the SAME description
    int c = open("fd-demo.txt", O_RDONLY);    // a NEW description with its own offset
    printf("a = %d, b = %d, c = %d\\n", a, b, c);
    printf("offsets: a %ld, b %ld, c %ld\\n", (long)lseek(a, 0, SEEK_CUR),
           (long)lseek(b, 0, SEEK_CUR), (long)lseek(c, 0, SEEK_CUR));
    lseek(b, 6, SEEK_SET);                    // move b's offset ...
    printf("after lseek(b, 6): a's offset %ld, c's offset %ld\\n",
           (long)lseek(a, 0, SEEK_CUR), (long)lseek(c, 0, SEEK_CUR));
    close(a);
    close(b);
    close(c);
    unlink("fd-demo.txt");
    return 0;
}
`, note: 'Runs for real, in the current directory. a, b and c are 3, 4 and 5: the lowest free numbers. a and b share one description, so both show offset 11 after the write, and moving b to 6 moves a too. c has its own description and stays at 0. Same output on the course machine and in the sandbox.' },
    internals: [
      '**Look up.** The kernel structures, simplified: task_struct → files (struct files_struct) → fdt (struct fdtable) → an array of struct file pointers. struct file holds f_pos (the offset), f_flags, f_mode and f_op, a table of function pointers for this kind of file. read() looks up the struct file for the fd, checks it was opened for reading, calls the read function and advances f_pos.',
      '**Close.** close() empties the slot and drops one reference to the description. The description itself is freed only when its last reference goes. That is why closing a right after the dup would leave b fully usable.',
      '**Limit (optional).** Each process has a limit on open fds (RLIMIT_NOFILE). On the course machine the shell\'s limit is 1048576; the sandbox runs with 256. Leaked descriptors (opened, never closed) eventually make open, socket and accept fail with EMFILE. `ls -l /proc/<pid>/fd` lists what a running process has open.',
    ],
    experiments: [
      'Example 1: with fds 0–3 open, `close(1);` then `open("x", O_RDONLY)` returns 1, the lowest free slot. (This is how shells redirect standard output: close 1, open the file.)',
      'Example 2: `int b = dup(a);` then reading 5 bytes through a. A read through b now starts at offset 5. The offset lives in the shared description, not in the fd.',
      'Example 3: open a file, write 11 bytes, then fork(). If the child writes 5 more bytes through the same fd, the parent\'s offset is 16 afterwards. fork copied the fd table, not the description.',
      'In the program, close(a) right after the dup and keep using b. The description survives because b still refers to it.',
      'Print the contents of /proc/self/fdinfo/3 from the program. It shows pos (the offset) and flags (in octal) of the description.',
    ],
    debug: {
      brief: 'A server opens /proc/self/stat once per request with `int fd = open("/proc/self/stat", O_RDONLY);`, reads it with read(fd, buf, sizeof buf), and returns. With its fd limit set to 32 by setrlimit(RLIMIT_NOFILE), it prints "server gave up after 29 requests": the 30th open() fails with EMFILE (tested with gcc on the course machine). What is wrong?',
      hint: 'Every open() takes a slot in the fd table. Which call gives it back?',
      rootCause: 'The request handler never calls close(fd): a descriptor leak. With the limit at 32 and fds 0–2 in use, fds 3 … 31 fill up after 29 requests, and the 30th open() fails with EMFILE ("Too many open files"). With the default limit the same server would fail after about a thousand requests, or a million, but it would fail.',
      fix: 'Call close(fd) on every path after the last use, including error paths. valgrind --track-fds=yes reports fds left open at exit.',
    },
    quiz: [
      { q: 'A program has fds 0, 1, 2 and 3 open, closes fd 1, then calls open(). Which fd does it get?', options: ['4', '1', '3', '0'], answer: 1, explain: 'open() returns the lowest unused number: 1.' },
      { q: 'fd 4 = dup(3). The program reads 10 bytes from fd 3. Where will a read from fd 4 start?', options: ['At offset 0', 'At offset 10: they share one open file description', 'At a random offset', 'It fails: only one fd may read'], answer: 1, explain: 'The offset lives in the description, which dup shares.' },
      { q: 'The same file is opened twice with open(). How many open file descriptions are there?', options: ['1', '2', '0', 'One per read'], answer: 1, explain: 'Every successful open() creates a new description with its own offset; the program showed c at offset 0 while a was at 11.' },
      { q: 'After fork(), the child lseeks a shared fd to 0. What happens to the parent\'s offset on that fd?', options: ['It becomes 0 too', 'It does not change', 'It becomes -1', 'The parent\'s fd is closed'], answer: 0, explain: 'fork copies the fd table, so both slots point to the same description and its single offset.' },
    ],
    practical: { task: 'In the program, after a = 3, b = dup(a) and c = open(...), which fd number would the next open() return if nothing is closed?', accept: ['6'], hint: 'fds 0–5 are in use.', explain: 'a = 3, b = 4, c = 5, so the lowest free slot is 6.' },
  }),

  L({
    id: 'm8-vfs.2', title: 'Filesystem',
    summary: 'A filesystem stores each file as an inode. Directories map names to inodes, so one file can have several names.',
    prerequisites: ['m8-vfs.1'],
    intro: [
      'An open file description points to the file itself, which the kernel represents as an **inode**: type, size, owner, permissions, **link count**, and where the data lives. **stat()** (by path) and **fstat()** (by fd) read those fields. A **filesystem** such as ext4 or xfs is the code and on-disk format that stores inodes and their data. Each mounted filesystem is described by a **superblock** object in the kernel.',
      '**The inode has no name.** Names live in directories: a directory is a list of entries, each mapping a name to an inode number. The kernel caches each such entry as a **dentry**. A name is called a **hard link**, and one inode can have several, made with link(), like one house with two street addresses. The link count says how many names it has. Opening the same file twice gives two descriptions but one inode.',
      '**unlink()** removes a name, not the file. The inode and its data are freed only when it has no names left AND no open descriptions. The program below gives a file a second name, checks that both names lead to one inode, removes both names, and still reads the data through its fd.',
    ],
    terms: [
      { term: 'Inode', meaning: 'The kernel object for a file itself: type, size, owner, mode, link count, data location. Identified by an inode number within its filesystem.' },
      { term: 'Filesystem', meaning: 'The format and code that store files on a device (ext4, xfs), in RAM (tmpfs) or elsewhere (nfs).' },
      { term: 'Superblock', meaning: 'The kernel object for one mounted filesystem.' },
      { term: 'Dentry', meaning: 'Directory entry: maps a name in a directory to an inode. Cached in the dcache to speed up path lookups.' },
      { term: 'Hard link, link count', meaning: 'A name for an inode; one inode can have several. The link count (st_nlink) is how many names it has.' },
      { term: 'unlink()', meaning: 'Remove a name. The inode is freed when it has no names left and no open descriptions.' },
      { term: 'stat() / fstat()', meaning: 'Fill a struct stat with an inode\'s fields, by path or by fd.' },
    ],
    program: { realOnly: true, code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>
#include <sys/stat.h>

int main(void) {
    int fd = open("first.txt", O_CREAT | O_TRUNC | O_RDWR, 0600);
    if (fd < 0 || write(fd, "data\\n", 5) != 5) { perror("first.txt"); return 1; }
    if (link("first.txt", "second.txt") != 0) { perror("link"); return 1; }   // a second name
    struct stat s1, s2;
    stat("first.txt", &s1);
    stat("second.txt", &s2);
    printf("both names lead to one inode: %s\\n", s1.st_ino == s2.st_ino ? "yes" : "no");
    printf("link count %lu, size %ld\\n", (unsigned long)s1.st_nlink, (long)s1.st_size);
    unlink("first.txt");
    unlink("second.txt");                     // no names left
    fstat(fd, &s1);
    char buf[8] = {0};
    ssize_t n = pread(fd, buf, 5, 0);         // but the inode is still open
    printf("after both unlinks: link count %lu, read %zd bytes: %s", (unsigned long)s1.st_nlink, n, buf);
    close(fd);                                // last user gone: the inode is freed
    return 0;
}
`, note: 'Runs for real, in the current directory. Inode numbers depend on the filesystem and the machine, so the program only compares them: both names give the same st_ino. The link count is 2 with two names and 0 after both unlinks, yet pread() still returns the 5 bytes, because fd keeps the inode alive until close(). Same output on the course machine and in the sandbox.' },
    internals: [
      '**Look up the path.** Path lookup walks one name at a time from the root or the current directory, looking each name up in the dentry cache (and asking the filesystem on a miss), crossing mount points, and checking search (x) permission on every directory. The result is a dentry pointing to an inode.',
      '**Link.** Hard links work only within one filesystem, because an inode number means something only inside its own filesystem: link() across mount points fails with EXDEV. A symbolic link is different. It is a small file of its own whose content is a path.',
      '**Unlink while open (optional).** Programs create invisible temporary files by opening a file and unlinking it at once. It keeps working through the fd and disappears automatically at the last close. Linux also offers O_TMPFILE to create a file that never has a name. The course machine\'s working directory is on ext4; the sandbox\'s is on overlayfs; the program prints the same on both.',
    ],
    experiments: [
      'Example 1: `link("a.txt", "b.txt");` gives the inode a second name. stat() on either name returns the same st_ino and st_nlink 2. Writing through one name changes what the other shows, because there is only one file.',
      'Example 2: `unlink("a.txt");` with no fd open and no other names. The link count drops to 0 and the inode and its data are freed.',
      'Example 3: open a file, then unlink it. read() and write() through the fd still work and fstat() reports st_nlink 0. The space is given back at close().',
      'In the program, move close(fd) above the pread() and check the return value. pread now fails, because the fd number is no longer valid.',
    ],
    debug: {
      brief: 'A disk is full because a daemon\'s log file grew to 40 GB. An admin runs `rm /var/log/app.log`; the file is gone from `ls`, but `df` shows the disk is still full. Restarting the daemon frees the space at once. Why?',
      hint: 'rm calls unlink(). What else is keeping the inode alive?',
      rootCause: 'rm removed the only name, so the link count became 0, but the daemon still had the log open: its open file description keeps the inode and all its data blocks allocated. The space is freed only at the last close, which happened when the daemon exited.',
      fix: 'Ask the daemon to reopen its log (many reopen on SIGHUP), or truncate the file instead of removing it (`: > /var/log/app.log`), or restart the daemon. `ls -l /proc/<pid>/fd` shows the open file marked "(deleted)".',
    },
    quiz: [
      { q: 'Where is a file\'s name stored?', options: ['In a directory entry that maps the name to the inode', 'In the inode', 'In the open file description', 'In the superblock'], answer: 0, explain: 'The inode has no name; directories map names to inode numbers. That is how one inode can have several names.' },
      { q: 'A file has link count 1. A program calls link() to add a name. What is st_nlink now?', options: ['2', '1', '0', '3'], answer: 0, explain: 'Each hard link is one more name for the same inode.' },
      { q: 'A process unlinks a file while it still has it open. Can it keep reading it?', options: ['No, read fails immediately', 'Yes: the inode lives until the last description is closed', 'Only if it is root', 'Only on ext4'], answer: 1, explain: 'unlink removes the name; the inode is freed when it has no names and no users. The program read 5 bytes after both unlinks.' },
      { q: 'The same file is opened twice with open(). How many inodes are involved?', options: ['1', '2', '0', 'One per fd'], answer: 0, explain: 'Two descriptions, one file: both point to the same inode.' },
    ],
    practical: { task: 'A new file has one name. A program then calls link() twice to add two more names. What does stat() report as st_nlink?', accept: ['3', 'three'], hint: 'Count the names.', explain: 'One original name plus two hard links: 3.' },
  }),

  L({
    id: 'm8-vfs.3', title: 'VFS',
    summary: 'The Virtual File System gives disk files, pipes and devices the same read(), write() and lseek() calls. Each kind of file answers them its own way.',
    prerequisites: ['m8-vfs.2'],
    intro: [
      'Linux supports dozens of filesystems: ext4 and xfs on disks, tmpfs in RAM, nfs over the network. A **pseudo-filesystem** such as proc has no disk at all. Pipes and devices are also reached through fds. The **VFS** (Virtual File System) is the layer that makes all of them look the same to a program, like a universal power socket.',
      'It works like a C struct of function pointers. Each filesystem or driver fills in a table, **file_operations**, with its own read, write, llseek and other functions. **The VFS does the common work, then calls the function from this file\'s table.** The common work is path lookup, permission checks, the fd tables and the page cache.',
      'The program below makes the same read() and lseek() calls on a disk file, a **pipe** and the device /dev/zero. read() works on all three, but each answers its own way. The disk file has an offset. The pipe has none: lseek fails, returns -1 and sets **ESPIPE**. /dev/zero always reports offset 0.',
    ],
    terms: [
      { term: 'VFS', meaning: 'Virtual File System: the common kernel layer that dispatches file operations to the right filesystem or driver.' },
      { term: 'file_operations', meaning: 'A table of function pointers (read_iter, write_iter, llseek, mmap, poll, open, release…) that a filesystem or driver provides.' },
      { term: 'Pipe', meaning: 'A one-way kernel buffer with a read end and a write end, both fds. Data is read in the order written; there is no offset.' },
      { term: 'ESPIPE', meaning: '"Illegal seek": the errno lseek() sets on a pipe, FIFO or socket.' },
      { term: 'Pseudo-filesystem', meaning: 'A filesystem with no disk behind it, whose files are produced by kernel code (proc, sysfs, tmpfs).' },
    ],
    program: { realOnly: true, code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

// The same read() and lseek() calls, answered by three different kinds of file.
static void show(const char *what, int fd) {
    char buf[4] = {0};
    ssize_t n = read(fd, buf, 3);
    off_t off = lseek(fd, 0, SEEK_CUR);
    printf("%-12s read %zd bytes, first byte %3d, offset %ld\\n", what, n, buf[0], (long)off);
}

int main(void) {
    int f = open("vfs-demo.txt", O_CREAT | O_TRUNC | O_RDWR, 0600);
    int p[2];
    if (f < 0 || pipe(p) != 0 || write(f, "abc", 3) != 3 || write(p[1], "xyz", 3) != 3) return 1;
    lseek(f, 0, SEEK_SET);
    show("disk file", f);
    show("pipe", p[0]);
    int z = open("/dev/zero", O_RDONLY);
    show("/dev/zero", z);
    unlink("vfs-demo.txt");
    return 0;
}
`, note: 'Runs for real. The same show() function is called three times. The disk file returns "abc" (first byte 97, \'a\') and its offset moves to 3. The pipe returns "xyz" (120, \'x\'), but lseek fails with -1, because a pipe has no position. /dev/zero returns three zero bytes, and its llseek function always reports 0. Same output on the course machine and in the sandbox.' },
    internals: [
      '**Dispatch.** read(fd, buf, n) becomes, roughly: find the struct file for fd, check it was opened for reading, call file->f_op->read_iter(), add the bytes read to the offset. The pipe\'s read_iter copies from the pipe buffer; ext4\'s copies from the page cache (reading the disk first on a miss); /dev/zero\'s fills the buffer with zeros.',
      '**Seek.** For llseek, the pipe provides no seek function, so lseek always fails with ESPIPE, while /dev/zero has one that sets the offset to 0.',
      '**Names and permissions.** Besides file_operations, a filesystem provides inode_operations (lookup, create, link, unlink, mkdir…) and super_operations (for the superblock). The VFS calls them during path lookup and directory changes. Permissions are checked once, at open; the access mode is stored in the description, so an fd opened read-only cannot be written even if the file\'s mode changes later.',
      '**Pseudo-files (optional).** `cat /proc/filesystems` lists the filesystem types the running kernel knows. The same read() reaches proc files too, whose content is generated by kernel code at the moment of reading.',
    ],
    experiments: [
      'Example 1: `read(fd, buf, 3)` on a regular file containing "abc" returns 3, and `lseek(fd, 0, SEEK_CUR)` then returns 3. ext4\'s functions keep and move an offset.',
      'Example 2: `lseek(p[0], 0, SEEK_CUR)` on the read end of a pipe returns -1 with errno ESPIPE. The pipe\'s table has no seek function, and the VFS reports that.',
      'Example 3: `write(fd, "hello", 5)` on an fd for /dev/null returns 5, and the bytes vanish. The driver\'s write function accepts and discards everything, yet the program used the same write() as for a file.',
      'In the program, add a fourth call: open /dev/null for reading and show it. read() returns 0, which means end of file.',
    ],
    debug: {
      brief: 'A program reads its standard input, then calls lseek(0, 0, SEEK_SET) to rewind and read it again. `./prog < input.txt` works and prints "read 6 bytes, then 6 again". `printf \'hello\\n\' | ./prog` prints "cannot rewind standard input" (tested with gcc on the course machine). Why does the same code behave differently?',
      hint: 'What kind of file is fd 0 in each case, and which llseek function does it have?',
      rootCause: 'With `< input.txt` the shell opens a regular file as fd 0, and its filesystem supports seeking. With a pipe, fd 0 is the read end of a pipe: the pipe\'s file_operations have no seek, so lseek() returns -1 with ESPIPE. Data read from a pipe is gone; there is nothing to rewind to.',
      fix: 'Do not rely on seeking standard input: read everything into a buffer once (or copy it to a temporary file) and work from that copy.',
    },
    quiz: [
      { q: 'What does lseek(fd, 0, SEEK_CUR) return on the read end of a pipe?', options: ['-1, with errno ESPIPE', '0', 'The number of bytes in the pipe', 'The number of bytes read so far'], answer: 0, explain: 'A pipe has no offset; its file_operations refuse seeking.' },
      { q: 'How does read() on an ext4 file and read() on a pipe end up in different code?', options: ['The VFS calls the read function from the file\'s file_operations table', 'glibc has a separate read for each filesystem', 'The program must call ext4_read or pipe_read', 'The CPU chooses by the fd number'], answer: 0, explain: 'One system call, one VFS entry point, then a call through f_op to the filesystem\'s or driver\'s function.' },
      { q: 'Which of these does the VFS layer do for every filesystem?', options: ['Path lookup and permission checks at open', 'Choosing where ext4 stores data blocks', 'Generating the content of /dev/zero', 'Formatting the disk'], answer: 0, explain: 'The common work is done once in the VFS; storage details belong to each filesystem or driver.' },
      { q: 'In the program, what is the first byte read from /dev/zero?', options: ['0', '48', '-1', 'It is undefined'], answer: 0, explain: '/dev/zero fills the buffer with zero bytes (value 0, not the character \'0\', which is 48).' },
    ],
    practical: { task: 'Which errno name does lseek() set when it is called on a pipe?', accept: ['espipe'], hint: 'It means "illegal seek".', explain: 'ESPIPE: pipes, FIFOs and sockets have no file position.' },
    revisitedIn: ['m8-devfiles', 'm8-perms'],
  }),
];
