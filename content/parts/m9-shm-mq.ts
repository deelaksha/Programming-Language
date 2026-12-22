import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

// m9-shm-mq split into 2 one-idea lessons: POSIX shared memory and POSIX message queues.
// Both programs are real (shm_open and mq_open work in the sandbox: glibc 2.36 has them in libc, and
// /dev/shm and /dev/mqueue exist). The parent waits for the child before it reads, so the output is fixed.
export const parts: Lesson[] = [
  L({
    id: 'm9-shm-mq.1', title: 'Shared memory',
    summary: 'shm_open, ftruncate and mmap with MAP_SHARED put the same physical pages into two processes. A store by one is seen by the other.',
    prerequisites: ['m9-fork', 'm9-pipes', 'm3-struct'],
    intro: [
      'A pipe copies every byte twice: from the writer into the kernel, and from the kernel into the reader. **Shared memory** avoids the copies. Two processes map the **same physical pages** into their address spaces, like two people writing on one whiteboard: a value one process stores is there when the other loads it. It is the fastest way for processes to exchange data.',
      'The POSIX API takes three steps. With **shm_open / shm_unlink** you create (or open) and later remove a named **shared memory object**: `shm_open("/name", O_CREAT | O_RDWR, 0600)` returns a file descriptor. **ftruncate(fd, size)** gives it a size, because a new object is 0 bytes long. Then **mmap / munmap** map it and unmap it: `mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0)` returns a pointer. **MAP_SHARED** is what makes stores reach the object, and so the other process.',
      '**Shared memory gives no synchronization.** The kernel does not know when the data is complete, so the processes must agree on that themselves. In the program the parent simply waits for the child to end before it reads. m9-shm-mq.2 and the internals below show other ways.',
    ],
    terms: [
      { term: 'Shared memory object', meaning: 'A named block of memory that several processes can map; on Linux a file in /dev/shm.' },
      { term: 'shm_open / shm_unlink', meaning: 'Create or open / remove the name of a POSIX shared memory object.' },
      { term: 'ftruncate(fd, size)', meaning: 'Sets the size of a file or shared memory object.' },
      { term: 'mmap / munmap', meaning: 'Map a file or object into the address space and get a pointer to it / remove the mapping.' },
      { term: 'MAP_SHARED', meaning: 'mmap flag: stores go to the object itself and are seen by every process that maps it.' },
    ],
    program: { realOnly: true, code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <sys/mman.h>
#include <sys/wait.h>
#include <unistd.h>

struct shared { int values[3]; };         // the layout both processes agree on

int main(void) {
    const char *name = "/m9-demo-shm";
    int fd = shm_open(name, O_CREAT | O_RDWR, 0600);    // a named object (in /dev/shm on Linux)
    if (fd < 0) { perror("shm_open"); return 1; }
    ftruncate(fd, sizeof(struct shared));               // a new object is 0 bytes: give it a size
    struct shared *sh = mmap(NULL, sizeof *sh, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    close(fd);                                          // the mapping stays valid after close
    if (sh == MAP_FAILED) { perror("mmap"); return 1; }
    int plain = 0;                                      // an ordinary variable, for comparison
    pid_t pid = fork();
    if (pid == 0) {                                     // child: write into both
        for (int i = 0; i < 3; i++) sh->values[i] = (i + 1) * 10;
        plain = 99;
        _exit(0);
    }
    waitpid(pid, NULL, 0);                              // the child has finished writing
    printf("shared memory: %d %d %d; plain variable: %d\n", sh->values[0], sh->values[1], sh->values[2], plain);
    munmap(sh, sizeof *sh);
    shm_unlink(name);                                   // remove the name
    return 0;
}
`, note: 'Runs for real. The child writes 10, 20, 30 into the shared struct and 99 into plain. After waitpid the parent reads both: the shared values arrived, because both processes map the same pages; plain is still 0, because fork gave the child its own copy of ordinary memory. waitpid is the synchronization here: once the child has ended, all its stores are done. In the System calls tab, shm_open appears as openat of "/dev/shm/m9-demo-shm".' },
    internals: [
      '**Name.** On Linux `shm_open` is a library function: it opens a file in `/dev/shm`, a tmpfs (RAM-backed) file system, so `ls -l /dev/shm` shows the object while it exists. Because it is a file, its size, permissions and lifetime follow file rules. It stays until `shm_unlink` (or a reboot), even after every process has exited. glibc 2.34 and later have shm_open in libc itself; older systems needed `-lrt`.',
      '**Map.** The processes map the same pages, but usually at **different virtual addresses**. Never store raw pointers inside shared memory; store offsets or array indexes instead. The program\'s `struct shared` holds only plain ints, so it works at any address.',
      '**Synchronize.** When the processes run at the same time, waiting for the writer to end is not an option. They put a **process-shared semaphore** in the shared region (`sem_init(&sem, 1, 0)`, where 1 means "shared between processes"). The writer calls `sem_post` when the data is complete, and the reader `sem_wait`s for it. Without such a signal the reader can see half-written data.',
      '**System V (optional).** The older System V calls `shmget` and `shmat` do the same job with numeric keys; `ipcs -m` lists them.',
    ],
    experiments: [
      'Example 1: after `int fd = shm_open("/x", O_CREAT | O_RDWR, 0600);`, `fstat` reports size 0 and the file `/dev/shm/x` exists. `ftruncate(fd, 4096)` makes it 4096 bytes.',
      'Example 2: map the object with MAP_PRIVATE instead of MAP_SHARED and let the child store 5 into it. After waitpid the parent reads 0: a private mapping gives each process its own copy as soon as it writes.',
      'Example 3: `close(fd)` right after `mmap` does not remove the mapping; the pointer stays valid until `munmap`. The descriptor is only needed to create the mapping.',
      'Remove the shm_unlink line, run the program, then `ls /dev/shm`. What is left behind, and how do you remove it?',
    ],
    debug: {
      brief: 'shm_open and mmap both succeed, yet the first store kills the program with "Bus error".\n```\nint fd = shm_open("/m9-counter", O_CREAT | O_RDWR, 0600);\nint *counter = mmap(NULL, sizeof(int), PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);\nclose(fd);\nprintf("mmap returned %s\\n", counter == MAP_FAILED ? "MAP_FAILED" : "a valid address");\n*counter = 1;\n```',
      hint: 'How big is a shared memory object right after shm_open creates it?',
      rootCause: 'A new shared memory object has size 0. mmap still creates the mapping, but the page lies beyond the end of the object, so there is nothing behind it. Touching it raises the signal SIGBUS, which ends the process ("Bus error"; a shell reports status 135 = 128 + 7).',
      fix: 'Call `ftruncate(fd, sizeof(int))` after shm_open and before using the mapping, and check the results of shm_open, ftruncate and mmap.',
    },
    quiz: [
      { q: 'After shm_open creates a new object, why must you call ftruncate before using the mapping?', options: ['The object is 0 bytes long; touching a page beyond its end raises SIGBUS', 'ftruncate clears old data that shm_open leaves behind', 'mmap fails unless ftruncate was called', 'ftruncate gives the object a name'], answer: 0, explain: 'A new object is empty. mmap does not check the size, but a store into a page past the end gets SIGBUS.' },
      { q: 'A child stores 10 into a MAP_SHARED region and into an ordinary local variable, then exits. What does the parent see after waitpid?', options: ['10 in the shared region; the old value in its variable', '10 in both', 'The old value in both', '10 in its variable; the old value in the region'], answer: 0, explain: 'Only the shared mapping is the same memory in both processes. The ordinary variable was copied by fork.' },
      { q: 'Why should you store offsets rather than pointers inside a shared memory region?', options: ['The region may be mapped at a different virtual address in each process', 'Pointers are 8 bytes and offsets 4', 'mmap forbids pointers', 'Offsets are faster to follow'], answer: 0, explain: 'A pointer is only meaningful in the address space that made it. An offset from the start of the region works in every process.' },
      { q: 'Two processes run at the same time and share a region. Process A stores 42. When can B rely on reading 42?', options: ['Only after A signals it, for example with a process-shared semaphore', 'Only after A calls munmap', 'Never: each process has a private copy', 'Only after B maps the region again'], answer: 0, explain: 'The store lands in the shared pages at once, but B cannot know when that has happened without some synchronization.' },
    ],
    practical: { task: 'Which function must you call after shm_open and before mmap to give a new shared memory object a size?', accept: ['ftruncate', 'ftruncate()'], hint: 'It is the same call that shortens or extends a file.', explain: 'ftruncate(fd, size) sets the object\'s size. Without it the object is 0 bytes long and touching the mapping raises SIGBUS.' },
  }),

  L({
    id: 'm9-shm-mq.2', title: 'Message queue',
    summary: 'A POSIX message queue keeps whole messages in the kernel. mq_receive returns the oldest message with the highest priority.',
    prerequisites: ['m9-shm-mq.1'],
    intro: [
      'A POSIX **message queue** sits between a pipe and shared memory. Like a pipe, the data goes through the kernel, and the kernel handles the waiting. Unlike a pipe, it keeps **whole messages**, like letters in a mailbox: each `mq_send` puts one message in, and each `mq_receive` takes exactly one out, never half of one and never two glued together.',
      'Every message has a **priority**, a small unsigned number. **mq_receive always returns the message with the highest priority; among equal priorities, the oldest first.** So a queue can let urgent messages overtake ordinary ones.',
      'The calls: `mq_open("/name", O_CREAT | O_RDWR, 0600, &attr)` creates or opens a queue and returns a descriptor of type **mqd_t**. The attributes **mq_maxmsg / mq_msgsize** set the most messages it can hold and the largest message. `mq_send(q, data, len, prio)` adds a message, `mq_receive(q, buf, bufsize, &prio)` removes one, `mq_close` closes the descriptor and `mq_unlink` removes the name. mq_receive sleeps when the queue is empty, and mq_send sleeps when it is full.',
    ],
    terms: [
      { term: 'Message queue', meaning: 'A kernel queue of separate messages, each with a priority: mq_open, mq_send, mq_receive.' },
      { term: 'mqd_t', meaning: 'The descriptor type returned by mq_open; (mqd_t)-1 means failure.' },
      { term: 'Priority', meaning: 'A number attached to each message; higher numbers are received first.' },
      { term: 'mq_maxmsg / mq_msgsize', meaning: 'The queue\'s capacity in messages, and the largest message size in bytes, set when it is created.' },
    ],
    program: { realOnly: true, code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <mqueue.h>
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    const char *qname = "/m9-demo-mq";
    struct mq_attr attr = {.mq_maxmsg = 4, .mq_msgsize = 32};   // at most 4 messages of 32 bytes
    mq_unlink(qname);                                  // remove a leftover from an earlier run
    mqd_t q = mq_open(qname, O_CREAT | O_RDWR, 0600, &attr);
    if (q == (mqd_t)-1) { perror("mq_open"); return 1; }
    pid_t pid = fork();
    if (pid == 0) {                                    // child: send three messages, then exit
        mq_send(q, "low", 4, 1);                       // 4 bytes including the '\0', priority 1
        mq_send(q, "high", 5, 9);
        mq_send(q, "medium", 7, 5);
        _exit(0);
    }
    waitpid(pid, NULL, 0);                             // all three are in the queue now
    char buf[32];
    unsigned prio;
    for (int i = 0; i < 3; i++) {
        ssize_t n = mq_receive(q, buf, sizeof buf, &prio);
        printf("received \"%s\" (%zd bytes, priority %u)\n", buf, n, prio);
    }
    mq_close(q);
    mq_unlink(qname);                                  // remove the queue's name
    return 0;
}
`, note: 'Runs for real. The child sends low, high, medium in that order and exits; the parent waits, so all three messages are queued before it receives. They come out by priority (9, 5, 1), not in the order they were sent, and each mq_receive returns one whole message with its own length. In the System calls tab: mq_open, then mq_timedsend and mq_timedreceive (glibc implements mq_send and mq_receive with them).' },
    internals: [
      '**Object.** POSIX message queues are kernel objects, visible as files under `/dev/mqueue` when that file system is mounted. `cat /dev/mqueue/m9-demo-mq` shows a line with the number of bytes queued. A queue stays until `mq_unlink`, even when no process has it open.',
      '**Limits.** The limits come from `/proc/sys/fs/mqueue`. On the machine used for this course (gcc 13.3 on x86-64 Ubuntu), `msg_max` is 10 and `msgsize_max` is 8192, so an unprivileged mq_open asking for mq_maxmsg = 11 fails with EINVAL. mq_receive fails with `EMSGSIZE` ("Message too long") if its buffer is smaller than the queue\'s mq_msgsize, even when the waiting message is short.',
      '**Non-blocking.** Opened with `O_NONBLOCK`, mq_send on a full queue and mq_receive on an empty one fail at once with `EAGAIN` instead of sleeping.',
      '**Choose.** A pipe is simplest. A message queue adds message boundaries and priorities. Shared memory is fastest for large data but leaves the synchronization to you. glibc 2.34 and later have the mq functions in libc; older systems needed `-lrt`. Details (optional): the older System V calls `msgget`, `msgsnd` and `msgrcv` give a similar service.',
    ],
    experiments: [
      'Example 1: send "a" with priority 3 and then "b" with priority 3. mq_receive returns "a" first: with equal priorities, the oldest message comes first.',
      'Example 2: a queue created with mq_maxmsg = 2 and opened with O_NONBLOCK holds two messages. A third mq_send returns -1 with errno EAGAIN. Without O_NONBLOCK, that mq_send would sleep until a message is received.',
      'Example 3: the queue\'s mq_msgsize is 32 and you call `mq_receive(q, small, 8, NULL)`. It returns -1 with errno EMSGSIZE, even if the waiting message is only 2 bytes: the buffer must be at least mq_msgsize.',
      'In the program, give "medium" priority 9 as well. In which order are the three messages received now?',
    ],
    debug: {
      brief: 'mq_open succeeds with attr.mq_msgsize = 32 and a 5-byte message is waiting, but mq_receive keeps failing with "Message too long".\n```\nchar buf[8];\nunsigned prio;\nssize_t n = mq_receive(q, buf, sizeof buf, &prio);\nif (n < 0) perror("mq_receive");\n```',
      hint: 'Compare the buffer size with the queue\'s mq_msgsize, not with the message.',
      rootCause: 'mq_receive requires a buffer at least as large as the queue\'s mq_msgsize (32), whatever the size of the waiting message. With an 8-byte buffer it fails with EMSGSIZE and leaves the message in the queue.',
      fix: 'Make the buffer at least mq_msgsize bytes (`char buf[32];`), or read the size with mq_getattr and allocate that much.',
    },
    quiz: [
      { q: 'A queue holds "low" (priority 1), then "high" (priority 9). What does mq_receive return first?', options: ['"high", because its priority is higher', '"low", because it was sent first', 'Whichever is shorter', 'Both, joined together'], answer: 0, explain: 'Messages are ordered by priority first, then by age within the same priority.' },
      { q: 'The sender calls mq_send twice with 10-byte messages. What does one mq_receive return?', options: ['One 10-byte message', '20 bytes: both messages', 'As many bytes as fit in the buffer', 'Only the first byte'], answer: 0, explain: 'A message queue keeps message boundaries: one receive, one whole message. A pipe would not.' },
      { q: 'A queue opened without O_NONBLOCK is empty. What does mq_receive do?', options: ['Sleeps until a message arrives', 'Returns 0', 'Returns -1 with EAGAIN', 'Returns an empty message'], answer: 0, explain: 'Blocking is the default. With O_NONBLOCK it would fail at once with EAGAIN.' },
      { q: 'mq_receive fails with EMSGSIZE. What is the usual cause?', options: ['The buffer is smaller than the queue\'s mq_msgsize', 'The queue is empty', 'The message has priority 0', 'The queue name does not start with /'], answer: 0, explain: 'The buffer must be at least mq_msgsize bytes, whatever the length of the waiting message.' },
    ],
    practical: { task: 'Messages are sent in this order: "x" with priority 2, "y" with priority 7, "z" with priority 7. Which message does the first mq_receive return?', accept: ['y', '"y"'], hint: 'Highest priority first; among equal priorities, the oldest first.', explain: 'y and z share the highest priority, 7, and y was sent first.' },
  }),
];
