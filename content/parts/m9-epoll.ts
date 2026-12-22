import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 9, status: 'ready' });

// m9-epoll split into 3 one-idea lessons: select, poll, epoll. Every program creates pipes and writes
// to them itself, so readiness is the same on every run; the programs print pipe numbers, not fds.
// All three are realOnly (system calls); the debug exercises are brief-only because the simulator
// has no fd_set, struct pollfd or struct epoll_event.
export const parts: Lesson[] = [
  L({
    id: 'm9-epoll.1', title: 'select',
    summary: 'select takes bit sets of fd numbers, sleeps until at least one fd is ready (or a timeout), and overwrites the sets with the ready ones.',
    prerequisites: ['m9-nonblock'],
    intro: [
      'An event-driven program asks the kernel one question: "of these file descriptors, which can I use without blocking? Sleep until at least one can." This is **I/O multiplexing**: one thread waits on many fds and handles whichever becomes ready. An fd is **ready** for reading (readable) when a read would not block. **select** is the oldest call for it.',
      'You describe the fds with an **fd_set**: a bit set with one bit per fd number. `FD_ZERO(&set)` clears it, `FD_SET(fd, &set)` sets fd\'s bit, and after the call `FD_ISSET(fd, &set)` tests it. `select(nfds, &readset, &writeset, &exceptset, &timeout)` takes up to three sets; pass NULL for the ones you do not need. The first argument, **nfds**, is the highest fd number in any set **plus one**.',
      'select returns the number of ready fds and **overwrites each set: only the bits of ready fds stay set.** The timeout is a `struct timeval`. `{0, 0}` means check and return at once; NULL means wait as long as it takes. An fd_set only covers fd numbers below **FD_SETSIZE**, which is 1024 in glibc.',
    ],
    terms: [
      { term: 'I/O multiplexing', meaning: 'One thread waiting on many fds at once and handling whichever becomes ready.' },
      { term: 'Ready (readable)', meaning: 'A read on the fd would not block: data is waiting, or end of file has been reached.' },
      { term: 'fd_set', meaning: 'A bit set with one bit per fd number, used by select.' },
      { term: 'FD_SETSIZE', meaning: 'The number of bits in an fd_set: 1024 in glibc, so select can only watch fds 0 to 1023.' },
      { term: 'nfds', meaning: 'select\'s first argument: the highest fd number in the sets, plus one.' },
    ],
    program: { realOnly: true, note: 'The program makes three pipes and writes into pipes 0 and 2 itself, so the answer is the same on every run. select gets one bit per read end, returns 2 and clears the bit of pipe 1, which has no data. In the System calls tab glibc\'s select appears as pselect6(8, [3 5 7], NULL, NULL, {tv_sec=0, tv_nsec=0}, NULL) = 2 (in [3 7]): fds 3, 5 and 7 are the read ends, and 8 is the highest fd plus one.', code: String.raw`#include <stdio.h>
#include <sys/select.h>
#include <unistd.h>

int main(void) {
    int p[3][2];                                 // three pipes: p[i][0] read end, p[i][1] write end
    for (int i = 0; i < 3; i++) pipe(p[i]);
    write(p[0][1], "a", 1);                      // data waits in pipe 0 and pipe 2 only
    write(p[2][1], "cc", 2);

    fd_set rset;                                 // a bit set: one bit per fd number
    FD_ZERO(&rset);
    int maxfd = -1;
    for (int i = 0; i < 3; i++) {
        FD_SET(p[i][0], &rset);                  // "tell me when this read end is readable"
        if (p[i][0] > maxfd) maxfd = p[i][0];
    }
    struct timeval tv = {0, 0};                  // timeout 0: check and return at once
    int n = select(maxfd + 1, &rset, NULL, NULL, &tv);
    printf("select returned %d\n", n);
    for (int i = 0; i < 3; i++)                  // select left only the ready bits set
        printf("pipe %d: %s\n", i, FD_ISSET(p[i][0], &rset) ? "readable" : "not ready");
    return 0;
}
` },
    internals: [
      '**Copy in.** On every call the whole bit set is copied into the kernel.',
      '**Check each fd.** The kernel asks each listed file whether it is ready; each file type has a `poll` method for this. If none is ready, the thread sleeps on all of their wait queues. When one wakes it, the kernel checks the files again and copies the result sets back. The work grows with the number of fds watched, even if only one is ready.',
      '**Rebuild.** The sets come back overwritten, so a loop must rebuild them before every call. On Linux, select also writes the time left into a timeval timeout, so reset that too. FD_SET with an fd of 1024 or more writes outside the fd_set: memory corruption, not an error message.',
      '**System call (optional).** On x86-64, glibc implements select with the pselect6 system call (seen in the System calls tab). `pselect` also takes a signal mask that applies only while waiting. That closes a race between checking a flag set by a signal handler and going to sleep.',
    ],
    experiments: [
      'Example 1: pipes 0, 1 and 2 have read ends 3, 5 and 7, and only pipes 0 and 2 hold data. select(8, {3, 5, 7}, NULL, NULL, {0, 0}) returns 2 and leaves {3, 7} in the set. FD_ISSET is true for pipes 0 and 2 and false for pipe 1.',
      'Example 2: add `write(p[1][1], "b", 1);` before the select call. All three read ends are now readable, so select returns 3 and the program prints readable for every pipe.',
      'Example 3: with `NULL` instead of `&tv` and no data in any pipe, select sleeps until some fd becomes ready. If nothing will ever write, it sleeps forever. A timeout of `{1, 0}` makes it return 0 after one second instead.',
    ],
    debug: {
      brief: 'A loop builds an fd_set with the read ends of pipe 0 and pipe 1 once, before the loop. The first select reports pipe 0, which is read. Then data is written into pipe 1, but the second select (same set, timeout 0) returns 0, and FD_ISSET for pipe 1 is false. Why is pipe 1 not reported?',
      hint: 'What did the first select do to the set you passed in?',
      rootCause: 'select overwrites the set with the ready fds. After the first call only pipe 0\'s bit was left; pipe 1\'s bit had been cleared because it was not ready then. The second call therefore did not watch pipe 1 at all. (Tested on the course machine: the second call returned 0 although pipe 1 held a byte.)',
      fix: 'Rebuild the set (FD_ZERO and FD_SET for every fd) before every select call, or keep a master copy and assign it to a working fd_set each time. Reset the timeout too.',
    },
    quiz: [
      { q: 'What is the largest fd number select can watch with glibc\'s default fd_set?', options: ['1023', '255', '65535', 'There is no limit'], answer: 0, explain: 'FD_SETSIZE is 1024, so fds 0..1023. FD_SET with a larger fd writes outside the set.' },
      { q: 'The fds to watch are 3, 5 and 7. What must the first argument of select be?', options: ['8', '3', '7', '1024'], answer: 0, explain: 'nfds is the highest fd number plus one: 7 + 1 = 8.' },
      { q: 'select is called with timeout {0, 0} and none of the fds is ready. What happens?', options: ['It returns 0 at once', 'It sleeps until one fd is ready', 'It returns -1 with EAGAIN', 'It sleeps for one second'], answer: 0, explain: 'A zero timeout means poll the fds once and return; 0 means nothing was ready.' },
    ],
    practical: { task: 'Which macro tests, after select returns, whether fd is still set in the fd_set (that is, whether it is ready)?', accept: ['fd_isset', 'fd_isset()', 'fd_isset(fd, &rset)', 'fd_isset(fd,&rset)'], hint: 'FD_ZERO clears, FD_SET sets, FD_... tests.', explain: 'FD_ISSET(fd, &set) is non-zero when select left that bit set, meaning the fd is ready.' },
  }),

  L({
    id: 'm9-epoll.2', title: 'poll',
    summary: 'poll takes an array of {fd, events, revents}. You say what you want per fd, the kernel fills in what happened, and there is no fd-number limit.',
    prerequisites: ['m9-epoll.1'],
    intro: [
      '**poll** fixes select\'s awkward parts. Instead of bit sets it takes an array of **struct pollfd**: `{ int fd; short events; short revents; }`. For each entry you set `fd` and `events`, the conditions you want: **POLLIN / POLLOUT**, readable / writable. **The kernel writes only revents and leaves events alone**, so the same array works for the next call without rebuilding.',
      'The call is `poll(array, count, timeout_ms)`. The timeout is in milliseconds: 0 means check and return at once, -1 means wait as long as it takes. It returns the number of entries whose revents is non-zero. There is no FD_SETSIZE limit: any fd number works.',
      'revents can also hold bits you never asked for. **POLLHUP** means hang-up: for a pipe, all write ends are closed. `POLLERR` reports an error, and **POLLNVAL** means the fd is not open. Several bits can be set at once, so test revents with `&`, not `==`.',
    ],
    terms: [
      { term: 'struct pollfd', meaning: 'One poll entry: fd, events (what you want) and revents (what the kernel reports).' },
      { term: 'POLLIN / POLLOUT', meaning: 'Readable / writable without blocking.' },
      { term: 'POLLHUP', meaning: 'Hang-up: the other side is gone (for a pipe, no write end is open). Always reported, even if not requested.' },
      { term: 'POLLNVAL', meaning: 'The fd in this entry is not an open file descriptor.' },
    ],
    program: { realOnly: true, note: 'Pipe 0 holds one byte, pipe 1 is empty, and pipe 2\'s only write end has been closed. poll returns 2: pipe 0 reports POLLIN, pipe 1 reports nothing, and pipe 2 reports only POLLHUP (it has no data, so no POLLIN, but a read would return 0 at once). In the System calls tab: poll([{fd=3, events=POLLIN}, {fd=5, events=POLLIN}, {fd=7, events=POLLIN}], 3, 0) = 2 ([{fd=3, revents=POLLIN}, {fd=7, revents=POLLHUP}]).', code: String.raw`#include <poll.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int p[3][2];
    for (int i = 0; i < 3; i++) pipe(p[i]);
    write(p[0][1], "a", 1);                      // data waits in pipe 0 only
    close(p[2][1]);                              // pipe 2: its only writer is gone

    struct pollfd pfd[3];                        // one entry per fd: what we want, what we got
    for (int i = 0; i < 3; i++)
        pfd[i] = (struct pollfd){.fd = p[i][0], .events = POLLIN};
    int n = poll(pfd, 3, 0);                     // timeout 0 ms: check and return at once
    printf("poll returned %d\n", n);
    for (int i = 0; i < 3; i++)
        printf("pipe %d: revents =%s%s%s\n", i,
               pfd[i].revents & POLLIN ? " POLLIN" : "",
               pfd[i].revents & POLLHUP ? " POLLHUP" : "",
               pfd[i].revents == 0 ? " 0 (not ready)" : "");
    return 0;
}
` },
    internals: [
      '**Scan.** Inside the kernel poll works like select. The array is copied in and every file\'s poll method is called. If nothing is ready the thread sleeps on all their wait queues, then everything is checked again. With 10 000 watched fds, each call examines 10 000 entries even if only one is ready. epoll removes that linear cost.',
      '**Report.** POLLHUP, POLLERR and POLLNVAL are output-only: the kernel reports them whether or not you put them in events. For a pipe with data and no writers, revents is POLLIN | POLLHUP (0x11 on Linux). Read the remaining data; the read after that returns 0.',
      '**Skip.** An entry whose fd is negative is ignored: its revents is set to 0 and it is not counted. That is a cheap way to switch an entry off for a while without rebuilding the array.',
    ],
    experiments: [
      'Example 1: pipe 0 holds a byte, pipe 1 is empty. With events = POLLIN for both, poll(pfd, 2, 0) returns 1: pfd[0].revents is POLLIN and pfd[1].revents is 0. events is unchanged, so the same array can be passed again.',
      'Example 2: close a pipe\'s only write end without writing anything. poll reports POLLHUP for its read end, without POLLIN, because there is no data. read returns 0 (end of file) at once.',
      'Example 3: set an entry\'s fd to -1. poll ignores it: revents is 0 and it is not counted in the return value. An fd number that is not open instead gives revents = POLLNVAL and is counted.',
      'Write one byte into pipe 2 before closing its write end. Pipe 2 now reports POLLIN POLLHUP, and poll still returns 2.',
    ],
    debug: {
      brief: 'A loop polls a pipe with events = POLLIN and handles data with `if (pfd.revents == POLLIN) read_data();`. It works until the writer sends its last message and closes the pipe: from then on the last message is never read and the loop spins, because poll keeps returning 1 at once.',
      hint: 'Print revents in hex when the writer has closed but data is still waiting.',
      rootCause: 'With data waiting and no writers left, revents is POLLIN | POLLHUP (0x11 on the course machine), which is not equal to POLLIN (0x1). The == test fails, the data is never read, and because the fd stays ready poll returns immediately every time.',
      fix: 'Test bits with &: `if (pfd.revents & POLLIN) read_data();` and when read returns 0, or revents has POLLHUP without POLLIN, close the fd and remove it from the array (or set its fd to -1).',
    },
    quiz: [
      { q: 'Which field of struct pollfd does the kernel write?', options: ['revents', 'events', 'fd', 'All three'], answer: 0, explain: 'You fill in fd and events; the kernel writes the result into revents and leaves the other two alone.' },
      { q: 'A pipe has no data and its only write end has been closed. What does poll report for the read end with events = POLLIN on Linux?', options: ['POLLHUP', 'POLLIN', 'POLLNVAL', 'Nothing: revents is 0'], answer: 0, explain: 'No writers left is a hang-up. There is no data, so POLLIN is not set; a read would return 0.' },
      { q: 'What does the timeout argument -1 mean for poll?', options: ['Wait until at least one fd is ready, however long', 'Return at once', 'Wait one millisecond', 'It is an error'], answer: 0, explain: 'A negative timeout means no time limit; 0 means return at once; a positive value is in milliseconds.' },
      { q: 'A program watches 10 000 fds with poll and one becomes ready. Roughly how many fds does the kernel examine for that call?', options: ['About 10 000', '1', 'About 100', '1024'], answer: 0, explain: 'poll checks every entry of the array it is given on every call: the cost grows with the number of watched fds.' },
    ],
    practical: { task: 'Which revents bit does poll set for the read end of a pipe whose write ends have all been closed?', accept: ['pollhup'], hint: 'Hang-up.', explain: 'POLLHUP. It is reported even if you did not ask for it in events.' },
  }),

  L({
    id: 'm9-epoll.3', title: 'epoll',
    summary: 'epoll registers fds once in a kernel interest list and returns only the ready ones. Its cost depends on how many fds are ready, not how many are watched.',
    prerequisites: ['m9-epoll.2'],
    intro: [
      'select and poll pass the whole fd list into the kernel on every call, and the kernel checks every entry. **epoll** (Linux only) splits the job in two. `epoll_create1(0)` creates an **epoll instance**, which is itself an fd. `epoll_ctl(ep, EPOLL_CTL_ADD, fd, &ev)` registers an fd **once** in the instance\'s **interest list**, with the events wanted (`EPOLLIN`, `EPOLLOUT`) and a `data` field that is yours to fill.',
      'From then on the fd itself tells the instance when it becomes ready, and the kernel keeps a **ready list**. `epoll_wait(ep, events, max, timeout_ms)` hands out up to max ready entries, each with the `data` you registered. **Its cost depends on the number of ready fds, not the number watched.** With 10 000 mostly idle connections, that difference is everything.',
      'By default epoll is **level-triggered** (LT), like poll: an fd is reported on every call as long as it is readable. With the EPOLLET flag it is **edge-triggered** (ET): reported only when its state changes, such as when new data arrives. Edge-triggered wakes the program less often, but you must then read until `EAGAIN` after every event, or the rest of the data waits unnoticed.',
      'A hang-up shows up as **EPOLLHUP**: for a pipe, all write ends are closed.',
    ],
    terms: [
      { term: 'epoll instance', meaning: 'A kernel object, itself an fd, holding an interest list and a ready list.' },
      { term: 'Interest list', meaning: 'The fds registered with epoll_ctl, with the events wanted for each.' },
      { term: 'Ready list', meaning: 'The registered fds that are currently ready. epoll_wait returns them.' },
      { term: 'Level-triggered (LT)', meaning: 'Report the fd as long as the condition holds (data waiting). The default.' },
      { term: 'Edge-triggered (ET, EPOLLET)', meaning: 'Report the fd only when its state changes. You must drain it until EAGAIN.' },
      { term: 'EPOLLHUP', meaning: 'Hang-up: for a pipe, all write ends are closed.' },
    ],
    lab: { id: 'm9-epoll', props: { preset: 'level' }, caption: 'Register fds, let connections and data arrive, and call wait. The panels show the interest list, the kernel\'s ready list and what epoll_wait returned, plus how many fds poll() would have to check (raise "extra idle connections"). Try the "Edge-triggered trap" and "Forgot to close on EOF" examples.' },
    program: { realOnly: true, note: 'Each read end is registered once, with its pipe number in data.u32. Data then arrives in pipes 0 and 2, and epoll_wait returns exactly those two entries, in the order they became ready. After pipe 0 is drained, the next epoll_wait returns only pipe 2: level-triggered readiness follows the data. In the System calls tab: epoll_create1, three epoll_ctl(…, EPOLL_CTL_ADD, …) calls, then each epoll_wait listing only the ready entries.', code: String.raw`#include <stdio.h>
#include <sys/epoll.h>
#include <unistd.h>

int main(void) {
    int p[3][2];
    for (int i = 0; i < 3; i++) pipe(p[i]);
    int ep = epoll_create1(0);                       // the epoll instance is an fd too
    for (int i = 0; i < 3; i++) {                    // register each read end ONCE
        struct epoll_event ev = {.events = EPOLLIN, .data.u32 = (unsigned)i};
        epoll_ctl(ep, EPOLL_CTL_ADD, p[i][0], &ev);
    }
    write(p[0][1], "a", 1);                          // data arrives in pipes 0 and 2
    write(p[2][1], "cc", 2);
    struct epoll_event ready[3];
    int n = epoll_wait(ep, ready, 3, 0);             // only ready entries come back
    printf("epoll_wait returned %d:", n);
    for (int i = 0; i < n; i++) printf(" pipe %u", ready[i].data.u32);
    char buf[8];
    read(p[0][0], buf, sizeof buf);                  // drain pipe 0
    n = epoll_wait(ep, ready, 3, 0);
    printf("\nafter draining pipe 0: %d ready, pipe %u\n", n, ready[0].data.u32);
    close(ep);
    return 0;
}
` },
    internals: [
      '**Register.** When you add an fd, the kernel calls the file\'s poll method once and hooks a callback (`ep_poll_callback`) into the file\'s wait queue. This is how epoll avoids scanning.',
      '**Wake.** When data arrives, the file wakes its wait queue. The callback puts the item on the epoll ready list and wakes epoll_wait.',
      '**Collect.** epoll_wait walks only the ready list, re-checking each entry. Level-triggered entries that are still ready go back on the list for the next call.',
      '**Read.** Readiness is a hint, not a promise. Between epoll_wait and your read another thread or process may consume the data, so real loops use non-blocking fds and handle EAGAIN. Closing an fd removes it from every interest list, but only when the last fd referring to that open file description is closed. A dup\'d copy keeps it registered.',
      '**Extras (optional).** `EPOLLONESHOT` disables an fd after one event until it is re-armed with EPOLL_CTL_MOD, useful when several threads share one instance. Timers, signals and wake-ups can join an epoll loop as fds through timerfd, signalfd and eventfd. BSD and macOS have kqueue instead; nginx, Redis and libuv (Node.js) use epoll on Linux.',
    ],
    experiments: [
      'Example 1: pipes 0, 1 and 2 are registered and data arrives in pipes 0 and 2. epoll_wait(ep, ready, 3, 0) returns 2, and ready[0].data.u32 and ready[1].data.u32 are 0 and 2. The data field brings back whatever you stored at registration, here the pipe number.',
      'Example 2: level-triggered, 10 bytes waiting, the program reads 4 and calls epoll_wait again. The fd is reported again, because 6 bytes are still readable.',
      'Example 3: the same with `EPOLLIN | EPOLLET`. The first epoll_wait reports the fd: the 10 bytes arriving is the edge. After reading 4 bytes, the next epoll_wait with a 100 ms timeout returns 0, because no new data arrived. The 6 bytes stay in the pipe until more data comes.',
      'Close the write end of pipe 1 before the second epoll_wait. Pipe 1 now appears too, with EPOLLHUP set in its events.',
    ],
    debug: {
      brief: 'An edge-triggered loop registers a pipe with `EPOLLIN | EPOLLET`. 10 bytes arrive. Round 1: epoll_wait reports the fd and the handler does one `read(fd, buf, 4)`. Rounds 2 and 3: epoll_wait (100 ms timeout) times out both times. Afterwards a read finds 6 bytes still in the pipe. Why did epoll not report them?',
      hint: 'In edge-triggered mode, what makes epoll report the fd again?',
      rootCause: 'EPOLLET reports a change of state, here the arrival of the 10 bytes. The handler read only one 4-byte chunk. No new data arrived afterwards, so there was no new edge, and epoll stayed silent while 6 bytes sat in the pipe. (Run on the course machine: "round 1: event, read 4 bytes", two timeouts, then "bytes still in the pipe: 6".) In a server this looks like a client whose request is stuck until it sends something else.',
      fix: 'With EPOLLET, make the fd non-blocking and read in a loop after every event until read returns -1 with EAGAIN (or 0 for end of file). Or drop EPOLLET and use level-triggered mode, which reports the fd again while data remains.',
    },
    quiz: [
      { q: 'A program watches 10 000 sockets and 3 have data. Roughly how many sockets does the kernel examine for one poll() call and for one epoll_wait() call?', options: ['10 000 and about 3', '10 000 and 10 000', '3 and 3', '3 and 10 000'], answer: 0, explain: 'poll checks every entry it is given. epoll_wait hands out the ready list, which the sockets\' callbacks have already filled.' },
      { q: 'An fd is registered level-triggered and has 100 bytes waiting. The program reads 10 bytes and calls epoll_wait again. What happens?', options: ['The fd is reported again', 'epoll_wait sleeps until new data arrives', 'epoll_wait returns an error', 'The 90 bytes are discarded'], answer: 0, explain: 'Level-triggered reports the fd while data remains. Edge-triggered would not report it until more data arrived.' },
      { q: 'How often must you call epoll_ctl(EPOLL_CTL_ADD) for an fd you watch in a loop?', options: ['Once', 'Before every epoll_wait', 'After every event', 'Never: epoll finds fds by itself'], answer: 0, explain: 'The interest list lives in the kernel; an fd stays registered until you remove it with EPOLL_CTL_DEL or close its last reference.' },
    ],
    practical: { task: 'Which flag do you add to the events of epoll_ctl to make a registration edge-triggered?', accept: ['epollet'], hint: 'EPOLL + E + T.', explain: 'EPOLLET. Remember the rule that comes with it: drain the fd until EAGAIN on every event.' },
  }),
];
