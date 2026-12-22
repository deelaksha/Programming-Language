import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 11, status: 'ready' });

// m11-tcpudp split into 3 one-idea lessons: TCP server, TCP client, UDP endpoint. All three programs are
// realOnly (real sockets on 127.0.0.1): they bind to port 0, read the port back with getsockname and never
// print it; the TCP programs fork, and only one process prints at a time (the other waits), so the output
// order is fixed. Debug exercises are brief-only: the simulator has no sockets.
export const parts: Lesson[] = [
  L({
    id: 'm11-tcpudp.1', title: 'A TCP server',
    summary: 'A TCP server calls socket, bind, listen and accept. It reads from the new socket until recv returns 0, then closes both sockets.',
    prerequisites: ['m11-sockets', 'm11-byteorder'],
    intro: [
      'A TCP server follows a fixed recipe. `socket(AF_INET, SOCK_STREAM, 0)` creates a TCP socket. `bind()` gives it a local address, a **struct sockaddr_in**: the family, the IP address and the port, both in network byte order. `listen()` turns it into a **listening socket** that accepts connections.',
      '`accept()` waits for a client and returns a **new** socket for that one connection. The listening socket stays open for further clients. The server reads from the new socket with `recv()` until **recv() returns 0: the client has closed its side**. Then it calls `close()` on the sockets it no longer needs.',
      'The program runs on the real kernel over **loopback** (127.0.0.1, an address that never leaves the machine), given as the constant **INADDR_LOOPBACK**. It binds to port 0, which asks the kernel to pick a free **ephemeral port**, and reads the chosen port back with `getsockname()`.',
      'It then calls **fork()**. The child process is a tiny client that connects and sends 14 bytes (the next part looks at the client); the parent is the server.',
    ],
    terms: [
      { term: 'struct sockaddr_in', meaning: 'An IPv4 socket address: sin_family = AF_INET, sin_port and sin_addr in network byte order.' },
      { term: 'Listening socket', meaning: 'A socket after listen(). It carries no data; it only hands out new connections through accept().' },
      { term: 'Loopback', meaning: 'The virtual interface lo with address 127.0.0.1. Traffic to it never leaves the host.' },
      { term: 'INADDR_LOOPBACK', meaning: 'The address 127.0.0.1 as a host-order constant. Pass it through htonl().' },
      { term: 'Ephemeral port', meaning: 'A free port number the kernel picks when a program binds to port 0 or connects without binding.' },
      { term: 'fork()', meaning: 'Creates a child process that copies the caller. Returns 0 in the child and the child\'s process ID in the parent.' },
    ],
    program: { realOnly: true, note: 'Runs on the real kernel, loopback only. Steps 1–6 in the comments are the server recipe. The port is never printed because it changes on every run; the program only checks that the kernel chose one. Every call is checked: check() prints the error with perror and exits. recv runs in a loop, adding to total, until it returns 0, so the program does not depend on how the 14 bytes are split. The parent prints only, and fflush empties the stdio buffer before fork so the child cannot print a copy of it.', code: String.raw`#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <netinet/in.h>
#include <arpa/inet.h>

static void check(int ok, const char *what) { if (!ok) { perror(what); exit(1); } }

int main(void) {
    int ls = socket(AF_INET, SOCK_STREAM, 0);              // 1. a TCP socket
    check(ls >= 0, "socket");
    struct sockaddr_in addr = {0};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);         // 127.0.0.1
    addr.sin_port = htons(0);                              // 0: the kernel picks a free port
    check(bind(ls, (struct sockaddr *)&addr, sizeof addr) == 0, "bind");   // 2. give it an address
    check(listen(ls, 8) == 0, "listen");                   // 3. start accepting connections
    socklen_t alen = sizeof addr;
    check(getsockname(ls, (struct sockaddr *)&addr, &alen) == 0, "getsockname");
    printf("server: listening, port chosen by the kernel: %s\n", addr.sin_port != 0 ? "yes" : "no");
    fflush(stdout);                                        // empty the stdio buffer before fork

    pid_t pid = fork();
    check(pid >= 0, "fork");
    if (pid == 0) {                                        // child: a tiny client (next part)
        close(ls);
        int c = socket(AF_INET, SOCK_STREAM, 0);
        if (c < 0 || connect(c, (struct sockaddr *)&addr, sizeof addr) != 0) _exit(1);
        if (send(c, "hello over TCP", 14, 0) != 14) _exit(1);
        _exit(close(c) == 0 ? 0 : 1);                      // close sends FIN
    }
    int s = accept(ls, NULL, NULL);                        // 4. a new socket for this client
    check(s >= 0, "accept");
    char buf[64];
    ssize_t n, total = 0;
    while ((n = recv(s, buf + total, sizeof buf - 1 - (size_t)total, 0)) > 0)
        total += n;                                        // 5. read until recv returns 0
    check(n == 0, "recv");
    buf[total] = '\0';
    printf("server: received %zd bytes: \"%s\", then recv returned 0\n", total, buf);
    check(close(s) == 0 && close(ls) == 0, "close");       // 6. close both sockets
    check(waitpid(pid, NULL, 0) == pid, "waitpid");
    return 0;
}
` },
    internals: [
      '**Trace.** strace -f on this program (gcc 13.3, x86-64 Ubuntu) shows the server\'s calls in order: `socket(AF_INET, SOCK_STREAM, IPPROTO_IP) = 3`, `bind(3, {…sin_port=htons(0), sin_addr=inet_addr("127.0.0.1")}, 16) = 0`, `listen(3, 8) = 0`, `getsockname(3, …)` reporting the chosen port, then `clone(…)` (fork), `accept(3, NULL, NULL) = 4`, `recvfrom(4, "hello over TCP", 63, 0, NULL, NULL) = 14` and finally `recvfrom(4, "", 49, …) = 0`. glibc implements recv with the recvfrom system call and fork with clone.',
      '**Queue.** The listening socket is created **before** fork, so the child can connect at once. After listen(), the kernel completes the TCP handshake by itself and queues the new connection until the server calls accept(). listen()\'s second argument (8 here) is the length of that queue.',
      '**Accept.** accept() returns a different fd (4) from the listening socket (3). A real server loops on accept() and handles each connection socket separately: in a child process, a thread, or an event loop. Closing the connection socket ends one conversation; closing the listening socket stops new ones.',
    ],
    experiments: [
      'Example 1: binding to `htons(0)` leaves the choice to the kernel. getsockname() then reports a port from the ephemeral range (32768–60999 by default on Linux), different on each run. That is why the program prints only "port chosen by the kernel: yes".',
      'Example 2: the client sends "hello over TCP" (14 bytes) and closes. The server\'s first recv returns 14 and the next returns 0: the client\'s FIN arrived, so no more data will come. The loop stops and the program prints `received 14 bytes`.',
      'Example 3: accept() returns a **new** fd for the connection (4 in the strace output), while the listening socket keeps fd 3. recv is called on the new fd, never on the listening one.',
      'Remove the listen() call and run. Which call fails now, and with which message?',
    ],
    debug: {
      brief: 'A server creates its socket and binds it to 127.0.0.1, port 0, then goes straight to accept(). It stops at once with `accept: Invalid argument`. Which step of the recipe is missing?',
      hint: 'What turns a bound socket into one that accepts connections?',
      rootCause: 'listen() was never called. accept() on a socket that is not listening fails with EINVAL, and perror prints "Invalid argument" (tested on the course machine). A bound socket only has an address; listen() is what makes the kernel accept connections for it.',
      fix: 'Call listen(ls, 8) after bind() and before accept(), and check its return value.',
    },
    quiz: [
      { q: 'What does recv() return on a TCP socket when the client has closed its side and all its data has been read?', options: ['0', '-1', 'The total number of bytes received', 'It blocks forever'], answer: 0, explain: '0 means end of stream: the peer sent FIN. -1 means an error.' },
      { q: 'What does accept() return?', options: ['A new socket fd for one connection', 'The listening socket\'s fd again', 'The client\'s port number', '0 on success, -1 on failure'], answer: 0, explain: 'Each accepted connection gets its own socket; the listening socket stays open for more clients.' },
      { q: 'Why does the program bind to port 0?', options: ['So the kernel picks a free port, and the program cannot clash with another one', 'Port 0 means "every port"', 'Port 0 is reserved for loopback', 'So that no client can connect'], answer: 0, explain: 'Port 0 asks for an ephemeral port. getsockname() tells the program which one it got.' },
      { q: 'A server calls accept() on a bound socket without calling listen(). What happens on Linux?', options: ['accept() fails with EINVAL', 'accept() waits for a client as usual', 'accept() returns 0', 'bind() fails afterwards'], answer: 0, explain: 'Only a listening socket can accept connections; perror prints "Invalid argument".' },
    ],
    practical: { task: 'Which call turns a bound TCP socket into one that accepts connections? Type its name.', accept: ['listen', 'listen()'], hint: 'It comes between bind() and accept().', explain: 'listen(ls, backlog) makes the socket a listening socket; the kernel then queues incoming connections for accept().' },
  }),

  L({
    id: 'm11-tcpudp.2', title: 'A TCP client',
    summary: 'A TCP client calls socket and connect, then sends. It marks the end of its data with shutdown and reads the reply until recv returns 0.',
    prerequisites: ['m11-tcpudp.1'],
    intro: [
      'A TCP client is shorter than a server. It calls `socket()`, then **connect()** with the server\'s address and port. connect() performs the TCP handshake. The client usually does not call bind(): the kernel picks a free local port for it during connect().',
      'After connect(), the client uses `send()` and `recv()` like the server. **TCP is a byte stream, not a message service.** One send() of 14 bytes may arrive as one recv() of 14, two of 7, or together with the next send(). A call that moves fewer bytes than asked is a **short read** (or, for send(), a **short write**). So a program that needs all the bytes loops until it has them, or until recv() returns 0.',
      '`shutdown(fd, SHUT_WR)` tells the other side "no more data from me": it sends a **FIN**, but keeps the socket open for reading. After **shutdown(SHUT_WR)** the server\'s recv() returns 0, so the server knows the request is complete, and the client can still read the reply. In the program the child is the client; the parent is an echo server that sends back whatever it receives.',
    ],
    terms: [
      { term: 'connect()', meaning: 'Connects a socket to a remote address; for TCP it performs the three-way handshake.' },
      { term: 'Byte stream', meaning: 'TCP\'s service: an ordered sequence of bytes with no message boundaries.' },
      { term: 'Short read / short write', meaning: 'recv() or send() moving fewer bytes than requested. The caller must loop.' },
      { term: 'shutdown(SHUT_WR)', meaning: 'Closes the sending direction only: the peer sees end of stream, but this side can still receive.' },
      { term: 'FIN', meaning: 'The TCP flag a side sends when it has no more data to send.' },
    ],
    lab: { id: 'm11-tcp', caption: 'The program\'s TCP exchange, segment by segment: the handshake from connect(), the client\'s 14 bytes, the echo, and the two FINs. Set data bytes to 14 to match the program and predict the acknowledgment numbers.' },
    program: { realOnly: true, note: 'Runs on the real kernel, loopback only. The top part is the server setup from the previous part. The child is the client (steps 1–6). The parent echoes every byte back and prints only after waitpid() has seen the child finish, so the client\'s line always comes first. Both sides read in a loop until recv returns 0. The child calls fflush before _exit because _exit does not flush stdio buffers.', code: String.raw`#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <netinet/in.h>
#include <arpa/inet.h>

static void check(int ok, const char *what) { if (!ok) { perror(what); exit(1); } }

int main(void) {
    // server setup from the previous part: listen on 127.0.0.1, port chosen by the kernel
    int ls = socket(AF_INET, SOCK_STREAM, 0);
    check(ls >= 0, "socket");
    struct sockaddr_in srv = {0};
    srv.sin_family = AF_INET;
    srv.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    socklen_t alen = sizeof srv;
    check(bind(ls, (struct sockaddr *)&srv, sizeof srv) == 0 && listen(ls, 8) == 0, "bind/listen");
    check(getsockname(ls, (struct sockaddr *)&srv, &alen) == 0, "getsockname");
    pid_t pid = fork();
    check(pid >= 0, "fork");
    if (pid == 0) {                                        // child: the TCP client
        close(ls);
        int c = socket(AF_INET, SOCK_STREAM, 0);           // 1. a TCP socket, no bind
        check(c >= 0, "socket");
        check(connect(c, (struct sockaddr *)&srv, sizeof srv) == 0, "connect");  // 2. handshake
        const char *msg = "hello over TCP";
        check(send(c, msg, strlen(msg), 0) == (ssize_t)strlen(msg), "send");    // 3. send
        check(shutdown(c, SHUT_WR) == 0, "shutdown");     // 4. "no more data from me" (FIN)
        char buf[64];
        ssize_t n, total = 0;
        while ((n = recv(c, buf + total, sizeof buf - 1 - (size_t)total, 0)) > 0)
            total += n;                                    // 5. read the echo until 0
        check(n == 0, "recv");
        buf[total] = '\0';
        printf("client: sent %zu bytes, got back %zd: \"%s\"\n", strlen(msg), total, buf);
        check(close(c) == 0, "close");                     // 6. release the socket
        fflush(stdout);                                    // _exit does not flush stdio
        _exit(0);
    }
    int s = accept(ls, NULL, NULL);                        // parent: echo server
    check(s >= 0, "accept");
    char buf[64];
    ssize_t n;
    while ((n = recv(s, buf, sizeof buf, 0)) > 0)
        check(send(s, buf, (size_t)n, 0) == n, "send");
    check(n == 0 && close(s) == 0 && close(ls) == 0, "server");
    check(waitpid(pid, NULL, 0) == pid, "waitpid");
    printf("server: echoed everything, client finished\n");
    return 0;
}
` },
    internals: [
      '**Trace.** strace -f (gcc 13.3, x86-64 Ubuntu) shows the client\'s calls: `socket(…) = 3`, `connect(3, {sa_family=AF_INET, sin_port=htons(…), sin_addr=inet_addr("127.0.0.1")}, 16) = 0`, `sendto(3, "hello over TCP", 14, 0, NULL, 0)`, `shutdown(3, SHUT_WR) = 0`, `recvfrom(3, "hello over TCP", 63, 0, NULL, NULL) = 14`, then a recvfrom that returns 0 when the server closes. The client never calls bind; its local port appears only as the source port of the connection.',
      '**Half-close.** Without shutdown() there would be a deadlock. The server would wait in recv() for more data or end of stream, and the client would wait in recv() for the echo. Neither would ever return. close() instead of shutdown() would end the deadlock, but also stop the client from reading the reply.',
      '**Loop.** The receive loops make the program correct for any way TCP splits the data. On loopback, 14 bytes nearly always arrive in one piece, which hides a missing loop until the code meets a real network. Protocols mark message ends with a length prefix, a delimiter (such as a newline), or by closing the stream, as here.',
    ],
    experiments: [
      'Example 1: the client never calls bind(). During connect(), the kernel gives it a free local port (from 32768–60999 by default on Linux) and 127.0.0.1 as its source address.',
      'Example 2: send() returns the number of bytes it accepted. The program checks that it equals strlen(msg), 14. A smaller number would be a short write, and the rest would need another call.',
      'Example 3: after shutdown(c, SHUT_WR), the server\'s recv() returns 14 and then 0, so its echo loop ends and it closes the connection. The client\'s recv() returns 14 (the echo) and then 0, and it prints `got back 14`.',
      'Connect to a port where nothing listens (for example, close the listening socket before fork). Which error does connect() report?',
    ],
    debug: {
      brief: 'A server listens on 127.0.0.1 port 5000. A client in the same program fills its address with `dst.sin_port = 5000;` and connect() fails with "Connection refused". strace shows `connect(…, sin_port=htons(34835), …) = -1 ECONNREFUSED`. Why 34835?',
      hint: 'Compare how the server and the client store the port in sin_port.',
      rootCause: 'The client stores 5000 without htons(). On little-endian x86-64, 5000 = 0x1388 is stored as the bytes 88 13; the kernel reads sin_port in network byte order as 0x8813 = 34835. Nothing listens on 34835, so the kernel answers the SYN with a reset and connect() fails with ECONNREFUSED.',
      fix: 'dst.sin_port = htons(5000); Every port and address put into a sockaddr must be in network byte order.',
    },
    quiz: [
      { q: 'A client sends 1000 bytes with one send(). The server calls recv(s, buf, 1000, 0). What is guaranteed?', options: ['It returns between 1 and 1000 bytes (or 0 or -1); the rest may come in later calls', 'It returns exactly 1000', 'It returns 1000 or fails', 'It returns the bytes of exactly one send()'], answer: 0, explain: 'TCP is a byte stream; message boundaries are not kept. Loop until you have what you need.' },
      { q: 'What does shutdown(fd, SHUT_WR) do?', options: ['Sends a FIN, so the peer reads end of stream, while this side can still receive', 'Closes the socket in both directions and frees the fd', 'Discards data the peer has sent', 'Resets the connection'], answer: 0, explain: 'It closes only the sending direction; close() would release the whole socket.' },
      { q: 'How does a client that never calls bind() get a local port?', options: ['The kernel picks a free ephemeral port during connect()', 'It uses the server\'s port', 'It uses port 0 for the whole connection', 'connect() fails without bind()'], answer: 0, explain: 'connect() binds the socket implicitly to a free local port.' },
      { q: 'A client connects to 127.0.0.1 on a port where nothing listens. What does connect() return?', options: ['-1 with errno ECONNREFUSED', '0, and the first send() fails', 'It blocks until a server starts', '-1 with errno EADDRINUSE'], answer: 0, explain: 'The kernel answers the SYN with a reset; perror prints "Connection refused" (tested on the course machine).' },
    ],
    practical: { task: 'Which function do you call to convert the port 9000 before storing it in sin_port? Type its name.', accept: ['htons', 'htons()'], hint: 'Host to network, 16 bits.', explain: 'addr.sin_port = htons(9000);' },
  }),

  L({
    id: 'm11-tcpudp.3', title: 'A UDP endpoint',
    summary: 'A UDP socket sends and receives whole datagrams with sendto and recvfrom. There is no connection: each datagram names its destination, and recvfrom reports the sender.',
    prerequisites: ['m11-tcpudp.2'],
    intro: [
      'UDP has no connections: no listen(), no accept(), no handshake. A UDP socket is created with `socket(AF_INET, SOCK_DGRAM, 0)`. **sendto()** sends one **datagram** and names its destination each time. **recvfrom()** receives one datagram and fills in the **sender\'s** address.',
      '**UDP keeps message boundaries.** One sendto() is one datagram, and one recvfrom() returns exactly one whole datagram: never half of one, never two together. If the buffer is too small, the end of the datagram is thrown away.',
      'Each socket is one **endpoint**: an IP address and a port. A program that receives at a known address binds its socket. A socket that only sends gets a port from the kernel on its first sendto(). The program has two UDP sockets, a and b, in one process. a sends two datagrams to b; b replies to the address recvfrom() reported, which is a\'s.',
    ],
    terms: [
      { term: 'Datagram', meaning: 'One UDP message: sent by one sendto(), received whole by one recvfrom().' },
      { term: 'sendto()', meaning: 'Sends one datagram to the address given in its arguments.' },
      { term: 'recvfrom()', meaning: 'Receives one datagram and stores the sender\'s address in the struct passed to it.' },
      { term: 'Endpoint', meaning: 'One end of a communication: an IP address and a port, here owned by one socket.' },
    ],
    program: { realOnly: true, note: 'Runs on the real kernel, loopback only, in one process: no fork is needed because sendto() never waits for the receiver. b binds to 127.0.0.1 port 0, and getsockname() tells a where to send. The two datagrams are received separately, 4 and 6 bytes, though both were waiting. b answers to the address recvfrom() filled in, so the reply reaches a without a ever binding. Every call is checked.', code: String.raw`#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>

static void check(int ok, const char *what) { if (!ok) { perror(what); exit(1); } }

int main(void) {
    int a = socket(AF_INET, SOCK_DGRAM, 0), b = socket(AF_INET, SOCK_DGRAM, 0);
    check(a >= 0 && b >= 0, "socket");
    struct sockaddr_in ba = {0};                           // b: bound to 127.0.0.1, port from kernel
    ba.sin_family = AF_INET;
    ba.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    socklen_t len = sizeof ba;
    check(bind(b, (struct sockaddr *)&ba, sizeof ba) == 0, "bind");
    check(getsockname(b, (struct sockaddr *)&ba, &len) == 0, "getsockname");

    // a: two datagrams, each names its destination; a gets a port on its first sendto
    check(sendto(a, "ping", 4, 0, (struct sockaddr *)&ba, sizeof ba) == 4, "sendto");
    check(sendto(a, "hello!", 6, 0, (struct sockaddr *)&ba, sizeof ba) == 6, "sendto");
    char buf[64];
    struct sockaddr_in from;
    for (int i = 0; i < 2; i++) {                          // one recvfrom = one whole datagram
        socklen_t flen = sizeof from;
        ssize_t n = recvfrom(b, buf, sizeof buf, 0, (struct sockaddr *)&from, &flen);
        check(n >= 0, "recvfrom");
        printf("b: datagram %d: %zd bytes \"%.*s\"\n", i + 1, n, (int)n, buf);
    }
    // reply to the address recvfrom reported: that is a's address
    check(sendto(b, "pong", 4, 0, (struct sockaddr *)&from, sizeof from) == 4, "sendto");
    ssize_t n = recvfrom(a, buf, sizeof buf, 0, NULL, NULL);
    check(n >= 0, "recvfrom");
    printf("a: reply %zd bytes \"%.*s\"\n", n, (int)n, buf);
    check(close(a) == 0 && close(b) == 0, "close");
    return 0;
}
` },
    internals: [
      '**Queue.** Each UDP socket has a receive queue of whole datagrams. sendto() on loopback puts the datagram straight into b\'s queue; recvfrom() takes the first one off. Nothing guarantees delivery: if the queue is full, the kernel drops the datagram and no one is told. On loopback with a few small datagrams that does not happen, which is why the program\'s output is the same on every run.',
      '**Truncate.** If the buffer passed to recvfrom() is smaller than the datagram, recvfrom() returns only as many bytes as fit, and the rest of that datagram is discarded. The next call returns the next datagram. Passing the flag MSG_TRUNC on Linux makes it return the real length instead.',
      '**Connect.** A UDP socket can also call connect(). That sends no packets. It only fixes the default destination, so send() and recv() can be used, and datagrams from other addresses are filtered out.',
    ],
    experiments: [
      'Example 1: a sends "ping" (4 bytes) and "hello!" (6 bytes). b\'s first recvfrom() returns 4 and its second returns 6. Each call gets exactly one datagram; over TCP the 10 bytes could arrive in any split.',
      'Example 2: a never calls bind(). Its first sendto() gives it a free local port, and recvfrom() on b reports 127.0.0.1 and that port as the sender. b sends "pong" to that address, and a receives it.',
      'Example 3: with a 2-byte buffer, recvfrom() on b returns 2 and the buffer holds "he" from "hello!". The other 4 bytes are discarded. The next recvfrom() returns the next datagram whole (tested on the course machine).',
      'Make a send an empty datagram: sendto(a, "", 0, …). What does b\'s recvfrom() return?',
    ],
    debug: {
      brief: 'A UDP receiver uses `char buf[4];` and calls recvfrom(b, buf, sizeof buf, …). The sender sends "hello!". The receiver prints `4 bytes "hell"`, and the "o!" never shows up in any later call. Where did it go?',
      hint: 'How many datagrams does one recvfrom() take from the queue, and what happens to what does not fit?',
      rootCause: 'recvfrom() takes one whole datagram off the queue. Only 4 bytes fit in the buffer; the rest of that datagram is discarded, not kept for the next call. Unlike TCP, UDP does not continue a message in the next recv.',
      fix: 'Use a buffer as large as the largest datagram the protocol allows (up to 65507 bytes for UDP over IPv4), or call recv with MSG_PEEK | MSG_TRUNC first to learn the length.',
    },
    quiz: [
      { q: 'Which call does a UDP receiver use to learn who sent a datagram?', options: ['recvfrom()', 'accept()', 'getsockname()', 'listen()'], answer: 0, explain: 'recvfrom() fills in the sender\'s address; UDP has no connections to accept.' },
      { q: 'A sends two datagrams of 4 and 6 bytes to B. B calls recvfrom() with a 64-byte buffer. What does the first call return?', options: ['4', '10', '6', 'Any number from 1 to 10'], answer: 0, explain: 'One recvfrom() returns exactly one datagram: the first one, 4 bytes.' },
      { q: 'A 6-byte datagram arrives and recvfrom() is called with a 2-byte buffer (no flags). What does it return?', options: ['2, and the other 4 bytes are discarded', '6', '-1 with an error', '2, and the next call returns the other 4 bytes'], answer: 0, explain: 'The datagram is truncated to the buffer; the rest is lost (tested on the course machine).' },
      { q: 'Which of these calls does a UDP program NOT use?', options: ['accept()', 'socket()', 'sendto()', 'bind()'], answer: 0, explain: 'accept() is for connection-based (stream) sockets. A UDP receiver binds; a UDP sender may skip bind.' },
    ],
    practical: { task: 'In the program, the second datagram is "hello!". If b\'s buffer were 2 bytes long, what would recvfrom() return for that datagram? Type the number.', accept: ['2'], hint: 'One call, one datagram, cut to the buffer size.', explain: 'recvfrom() returns 2 ("he"); the other 4 bytes of that datagram are discarded.' },
  }),
];
