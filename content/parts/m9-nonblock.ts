import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

// m9-nonblock split into two parts: blocking mode (the default), then non-blocking mode with O_NONBLOCK and EAGAIN.
export const parts: Lesson[] = [
  L({
    id: 'm9-nonblock.1', title: 'Blocking mode',
    summary: 'By default read waits until there is data or end of file, and write waits until there is room. The waiting thread sleeps and uses no CPU.',
    prerequisites: ['m9-pipes', 'm9-ioctl-fcntl'],
    intro: [
      'Most fds start in **blocking** mode. A **blocking call** sleeps until it can make progress, like waiting at a closed shop door. `read` on an empty pipe or socket puts the calling thread to sleep until data arrives. `write` to a full pipe sleeps until a reader makes room. The sleeping thread waits on a kernel **wait queue** and uses no CPU. For a program that does one thing at a time, this is simple and efficient.',
      'A blocking read does not wait for the whole buffer. It returns as soon as **some** data is there, with the number of bytes it got: asking for 16 bytes when 4 are waiting returns 4, a **short read**. It returns **0**, **end of file (EOF)**, only when the pipe is empty and every write end is closed. So the reader keeps waiting as long as any process, including itself, still holds a write end.',
      'The problem appears when one thread must serve several fds. If it sleeps in `read` on client A, it cannot notice that client B has sent a request. The next part shows the other mode, where such a call returns at once instead.',
    ],
    terms: [
      { term: 'Blocking call', meaning: 'A call that sleeps until it can make progress: data to read, room to write, a connection to accept.' },
      { term: 'Short read', meaning: 'A read that returns fewer bytes than asked for, because only that many were available.' },
      { term: 'End of file (EOF)', meaning: 'For a pipe: read returns 0 because it is empty and no write end is open any more.' },
      { term: 'Wait queue', meaning: 'The kernel\'s list of tasks sleeping until something happens, such as data arriving in a pipe.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'pipeleak' }, caption: 'The "Pipe: forgotten write end" example: a reader waits for end of file, but a write end is still open somewhere, so its last read blocks forever. Close the forgotten end and step again.' },
    program: { realOnly: true, note: 'The parent\'s first read sleeps until the child writes "late" about 200 ms later, then returns 4 bytes, not the 16 it asked for. The second read sleeps again until the child exits and no write end is left (the parent closed its own), then returns 0: end of file. The output does not depend on the timing: the reads simply wait. In the System calls tab the reads take visibly long.', code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) != 0) { perror("pipe"); return 1; }
    pid_t pid = fork();
    if (pid == 0) {                             // child: the writer
        close(p[0]);
        usleep(200 * 1000);                     // data arrives later
        write(p[1], "late", 4);
        _exit(0);                               // exiting closes the child's write end
    }
    close(p[1]);                                // parent keeps only the read end
    char buf[16];
    ssize_t n = read(p[0], buf, sizeof buf);    // blocks until the child writes
    printf("first read returned %zd bytes: %.*s\n", n, (int)n, buf);
    n = read(p[0], buf, sizeof buf);            // blocks until no writer is left
    printf("second read returned %zd: end of file\n", n);
    waitpid(pid, NULL, 0);
    close(p[0]);
    return 0;
}
` },
    internals: [
      '**Sleep.** A blocking read on an empty pipe adds the task to the pipe\'s **wait queue** and calls the scheduler. The task is not runnable and uses no CPU.',
      '**Wake.** When a writer adds data, or the last write end is closed, the kernel wakes the tasks on the wait queue, and the read continues.',
      '**Write side.** A blocking write to a pipe sleeps while the pipe is full (65536 bytes by default on Linux). If no read end is open at all, write does not sleep: it fails with EPIPE and the process gets SIGPIPE.',
      '**Signals (optional).** A signal arriving during a blocking read interrupts it. With a handler installed without SA_RESTART, the read fails with EINTR and the caller retries. With SA_RESTART the kernel restarts it automatically.',
    ],
    experiments: [
      'Example 1: `read(p[0], buf, 16)` on a pipe holding "hi" returns 2 at once. A blocking read waits only when there is nothing at all to read.',
      'Example 2: in the program, delete `close(p[1]);` in the parent. The first read still returns "late", but the second read never returns. The parent itself still holds a write end, so end of file never comes. (The sandbox stops it after a few seconds.)',
      'Example 3: a program writes 100000 bytes to a pipe in one blocking write while nobody reads. The write sleeps once the pipe holds 65536 bytes, and continues only when a reader takes data out.',
      'Change the child to write "late" twice, with a short sleep between. How many reads return data before the read that returns 0?',
    ],
    debug: {
      brief: 'A parent creates a pipe, forks a child that writes three lines and exits, and then reads in a loop `while ((n = read(p[0], buf, sizeof buf)) > 0)` to print everything. All three lines are printed, but the program never exits; top shows it using no CPU. What is it waiting for?',
      hint: 'When does read on a pipe return 0? Who still holds a write end?',
      rootCause: 'The parent never closed its own copy of the write end p[1]. read returns 0 only when the pipe is empty and every write end is closed. After the child exits, the parent\'s own write end is still open, so the final read sleeps on the pipe\'s wait queue forever.',
      fix: 'Close the unused end right after fork: in the parent, `close(p[1]);` before the read loop (and in the child, close(p[0])).',
    },
    quiz: [
      { q: 'A blocking read asks for 100 bytes from a pipe holding 10 bytes. What does it return?', options: ['10', '100, after waiting for 90 more bytes', '0', '-1 with EAGAIN'], answer: 0, explain: 'A blocking read waits only when there is nothing at all; otherwise it returns what is available.' },
      { q: 'When does read on a pipe return 0?', options: ['When the pipe is empty and every write end is closed', 'When the pipe is empty', 'When the buffer is full', 'Never: it returns -1 at the end'], answer: 0, explain: 'An empty pipe with a writer still open means "no data yet", so a blocking read waits. 0 means no more data can ever come.' },
      { q: 'How much CPU does a thread use while it is blocked in read on an empty pipe?', options: ['None: it sleeps on a wait queue until woken', 'One full core, checking in a loop', 'Half a core', 'It depends on the buffer size'], answer: 0, explain: 'The kernel takes the task off the run queue; a writer wakes it.' },
    ],
    practical: { task: 'What does read on a pipe return to signal end of file? (Type the number.)', accept: ['0', 'zero'], hint: 'It is not -1.', explain: 'read returns 0 when the pipe is empty and no write end is open any more; -1 means an error.' },
  }),

  L({
    id: 'm9-nonblock.2', title: 'Non-blocking mode',
    summary: 'With O_NONBLOCK, a call that would have to wait fails at once with EAGAIN. The program can do other work and try again later.',
    prerequisites: ['m9-nonblock.1'],
    intro: [
      'With the status flag **O_NONBLOCK** set, a call that would have to sleep fails at once instead. It returns -1 with errno **EAGAIN / EWOULDBLOCK** (two spellings, the same value on Linux). **EAGAIN is not an error: it means "nothing to do right now, try later".** Set the flag with fcntl\'s read-modify-write, or when creating the fd: `pipe2(p, O_NONBLOCK)`, `open(path, flags | O_NONBLOCK)`.',
      'A non-blocking read on an empty pipe gives EAGAIN while a writer still exists. When every write end is closed it still returns 0, end of file. A non-blocking write to a full pipe gives EAGAIN. A write that only partly fits may be a **partial write**: it returns how many bytes were accepted, and the caller must keep the rest and write it later.',
      'Calling a non-blocking read over and over until it stops saying EAGAIN is **busy-waiting**: it burns a whole CPU doing nothing. Real programs combine non-blocking fds with a call that sleeps until some fd is ready, the topic of the next lesson.',
    ],
    terms: [
      { term: 'O_NONBLOCK', meaning: 'Status flag: calls that would sleep fail with EAGAIN instead.' },
      { term: 'EAGAIN / EWOULDBLOCK', meaning: '"Resource temporarily unavailable": the operation would block. The same value on Linux.' },
      { term: 'Partial write', meaning: 'A non-blocking write that accepted only part of the data; the return value says how much.' },
      { term: 'Busy-waiting', meaning: 'Retrying a non-blocking call in a loop; it wastes CPU.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'nonblock' }, caption: 'The "Pipe full, non-blocking" example: the model pipe holds 16 bytes. Watch a full write, a partial write, EAGAIN on a full pipe, EAGAIN on an empty pipe, and finally EPIPE + SIGPIPE when the reader is gone.' },
    program: { realOnly: true, note: 'pipe2 creates both ends with O_NONBLOCK. The read on the empty pipe returns -1 with EAGAIN at once. The write loop then fills the pipe 4096 bytes at a time until write fails with EAGAIN: 65536 bytes, the default pipe capacity on Linux. Reading 4096 bytes makes room, and the next write succeeds. In the System calls tab: read(3, ...) = -1 EAGAIN, 16 writes of 4096 and a 17th = -1 EAGAIN.', code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe2(p, O_NONBLOCK) != 0) { perror("pipe2"); return 1; }   // both ends non-blocking
    char buf[4096];
    ssize_t n = read(p[0], buf, sizeof buf);    // empty pipe: no data yet
    printf("read on empty pipe: %zd, %s\n", n, errno == EAGAIN ? "EAGAIN" : "other");
    memset(buf, 'x', sizeof buf);
    long total = 0;
    while ((n = write(p[1], buf, sizeof buf)) > 0)  // fill the pipe
        total += n;
    printf("pipe accepted %ld bytes, then write: %s\n", total, errno == EAGAIN ? "EAGAIN" : "other");
    n = read(p[0], buf, sizeof buf);            // make room
    printf("read %zd bytes, now write returns %zd\n", n, write(p[1], "y", 1));
    close(p[0]);
    close(p[1]);
    return 0;
}
` },
    internals: [
      '**Check.** In the kernel the only difference is one check. Where a blocking read would add the task to the wait queue and sleep, a read on an O_NONBLOCK file returns -EAGAIN at once.',
      '**Return.** glibc turns -EAGAIN into -1 with errno = EAGAIN.',
      '**Shared flag.** O_NONBLOCK lives in the open file description, so every dup\'d or inherited copy of the fd shares it. Making stdin non-blocking in your program also makes it non-blocking for the shell that shares that terminal, which can confuse the shell after your program exits.',
      '**Regular files.** O_NONBLOCK has no effect on regular files on disk. A read of a file is always considered ready, even if the data must come from a slow disk.',
    ],
    experiments: [
      'Example 1: `n = read(fd, buf, sizeof buf);` on a non-blocking empty pipe gives n = -1 and errno == EAGAIN. Code must test errno: `if (n < 0 && errno == EAGAIN) { /* no data yet */ }`.',
      'Example 2: a non-blocking pipe that is empty and whose write end is closed: read returns 0, not EAGAIN. End of file is still end of file. Checked with gcc on x86-64 Linux.',
      'Example 3: a non-blocking pipe holding "hi": `read(fd, buf, 4)` returns 2 at once, as a blocking read would. O_NONBLOCK changes only what happens when the call would have to wait.',
      'In the program, add fcntl(p[1], F_SETPIPE_SZ, 4096) after pipe2. How many bytes does the pipe accept now?',
    ],
    debug: {
      brief: 'A program made its pipe non-blocking "so the UI never freezes". Its data comes from a child that writes after 100 ms. Now it always exits at once with "read failed: Resource temporarily unavailable", because its code is `if (n < 0) { printf("read failed: %s\\n", strerror(errno)); return 1; }`. What is wrong?',
      hint: 'Which errno values mean "error" and which mean "not yet"?',
      rootCause: 'With O_NONBLOCK, a read of an empty pipe returns -1 with errno EAGAIN ("Resource temporarily unavailable"). That is the normal "no data yet" answer, but the code treats every negative return as fatal.',
      fix: 'Handle EAGAIN (and EINTR) separately: wait until the fd is readable (poll or epoll, next lesson) and read again, or leave the fd blocking if the program has nothing else to do. Only other errno values are real errors.',
    },
    quiz: [
      { q: 'A non-blocking pipe is empty and its write end is still open. What does read return?', options: ['-1 with errno EAGAIN', '0', 'It waits anyway', '-1 with errno EPIPE'], answer: 0, explain: 'EAGAIN means "would block". 0 would mean end of file, which needs every write end closed.' },
      { q: 'What is the default capacity of a pipe on Linux?', options: ['64 KiB (65536 bytes)', '4 KiB', '16 KiB', '1 MiB'], answer: 0, explain: '16 pages of 4096 bytes, as the program measures. F_SETPIPE_SZ can change it.' },
      { q: 'A program retries a non-blocking read in a tight loop until it gets data. What is wrong with that?', options: ['It busy-waits, using a whole CPU while there is nothing to do', 'Nothing, that is the recommended pattern', 'The second read always fails with EBADF', 'It turns the fd back to blocking'], answer: 0, explain: 'Each retry fails at once, so the loop spins. A readiness call (poll, epoll) sleeps until data arrives.' },
      { q: 'On Linux, how do EAGAIN and EWOULDBLOCK compare?', options: ['They are the same value', 'EWOULDBLOCK is for sockets only and has a different value', 'EAGAIN is for writes, EWOULDBLOCK for reads', 'EWOULDBLOCK does not exist on Linux'], answer: 0, explain: 'On Linux EWOULDBLOCK is defined as EAGAIN, so one comparison catches both.' },
    ],
    practical: { task: 'Which errno value does a non-blocking read return when there is no data yet? (Either name is fine.)', accept: ['eagain', 'ewouldblock'], hint: 'Try ... again.', explain: 'EAGAIN (= EWOULDBLOCK on Linux): the operation would block. Wait for readiness and retry.' },
  }),
];
