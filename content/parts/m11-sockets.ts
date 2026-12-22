import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 11, status: 'ready' });

// m11-sockets split into 2 one-idea lessons: Port (simulated: demultiplexing by destination port) and
// Socket (realOnly: one program opens a loopback TCP connection to itself; it binds port 0 and never prints
// the port, so its output is the same on every run).
export const parts: Lesson[] = [
  L({
    id: 'm11-sockets.1', title: 'Port',
    summary: 'An IP address picks the machine; a 16-bit port number in the TCP or UDP header picks the program on it.',
    prerequisites: ['m11-l4'],
    intro: [
      '**An IP address gets a packet to a machine; a port gets it to a program.** Think of a building address and a flat number. A **port** is a 16-bit number (0–65535). The first four bytes of every TCP and UDP header are the source port, then the destination port.',
      'A server must **listen** on a fixed, agreed port so clients know where to find it: SSH 22, DNS 53, HTTP 80, HTTPS 443, BGP 179. A client normally does not choose its own port. The kernel picks a temporary **ephemeral port** for the client\'s side of the conversation.',
      'When a segment arrives, the kernel reads the destination port and hands the data to the program using that port: **demultiplexing**. If no program uses the port, a TCP segment is answered with RST, and UDP gets an ICMP "port unreachable" back (lesson m11-l4.1).',
      'IANA divides the range in three. A **well-known port** is 0–1023, a **registered** port 1024–49151, a **dynamic** port 49152–65535. TCP port 80 and UDP port 80 are different ports: the protocol is part of the address.',
    ],
    terms: [
      { term: 'Port', meaning: 'A 16-bit number in the TCP/UDP header that selects the program on a host.' },
      { term: 'Listen', meaning: 'Wait for incoming data or connections on a fixed port.' },
      { term: 'Ephemeral port', meaning: 'A temporary port the kernel picks for the client side of a conversation.' },
      { term: 'Demultiplexing', meaning: 'Sorting arriving data to the right program by its destination port.' },
      { term: 'Well-known port', meaning: 'A port from 0 to 1023, assigned to standard services such as 22, 53, 80 and 443.' },
    ],
    program: { note: 'A model of what the kernel does with arriving segments: read the destination port from its two header bytes (high byte first), then look for a program using that port. Port 80 has no listener in this table, so its segment is refused.', code: String.raw`#include <stdio.h>
#include <stdint.h>

int ports[3] = {22, 53, 8080};                 // ports that have a listening program
const char *progs[3] = {"sshd", "dns server", "web app"};

const char *range(int p) {
    return p <= 1023 ? "well-known" : p <= 49151 ? "registered" : "dynamic";
}

int main(void) {
    // destination port bytes (header bytes 2 and 3) of four arriving segments
    uint8_t dst[4][2] = {{0x00, 0x16}, {0x1f, 0x90}, {0x00, 0x35}, {0x00, 0x50}};
    for (int i = 0; i < 4; i++) {
        int port = dst[i][0] << 8 | dst[i][1];
        const char *to = "nobody: refused";
        for (int k = 0; k < 3; k++)
            if (ports[k] == port) to = progs[k];
        printf("port %5d (%s) -> %s\n", port, range(port), to);
    }
    return 0;
}` },
    internals: [
      '**Lookup.** The kernel keeps a table of sockets bound to ports and looks up each arriving segment\'s destination port (and address) in it. For UDP that lookup is the whole story: one UDP socket on port 53 receives datagrams from any number of senders.',
      '**Privilege.** On Linux, binding to a port below 1024 needs a privilege (CAP_NET_BIND_SERVICE) by default. The ephemeral range comes from `net.ipv4.ip_local_port_range`: 32768–60999 by default (on this Ubuntu 24.04 machine too). That is not the same as IANA\'s dynamic range.',
      '**Names.** A port number says nothing about the program\'s identity: any program allowed to bind 8080 can serve there. The well-known assignments are IANA\'s registry. On Linux `/etc/services` holds a copy that tools use to print names instead of numbers.',
    ],
    experiments: [
      'Example 1: the destination port bytes `00 16` are 0x0016 = 22: the segment goes to sshd. `1f 90` is 0x1f90 = 8080, a registered port, and goes to the web app.',
      'Example 2: `00 50` is port 80. No program in the table uses it, so the kernel refuses the segment: an RST for TCP, an ICMP port unreachable for UDP.',
      'Example 3: a browser opens two tabs to the same server port 443. Each connection gets its own ephemeral source port, say 51000 and 51001, so the answers come back to the right tab.',
    ],
    debug: {
      brief: 'A packet filter should deliver segments for ports 53 and 8080. Port 53 works, but the 8080 segment is refused as "port 144".',
      code: String.raw`#include <stdio.h>
#include <stdint.h>

int main(void) {
    // destination port bytes of two arriving segments: 53 and 8080
    uint8_t dst[2][2] = {{0x00, 0x35}, {0x1f, 0x90}};
    for (int i = 0; i < 2; i++) {
        int port = dst[i][1];                 // read the destination port
        printf("segment %d: port %d -> %s\n", i, port, port == 53 || port == 8080 ? "delivered" : "refused");
    }
    return 0;
}`,
      hint: 'A port is 16 bits. How many bytes does the code read?',
      rootCause: 'The code reads only the second byte, dst[i][1]. For port 53 (00 35) the high byte is 0, so it happens to work; for 8080 (1f 90) it reads 0x90 = 144. A port is two bytes, high byte first.',
      fix: 'int port = dst[i][0] << 8 | dst[i][1];',
    },
    quiz: [
      { q: 'How many bits is a TCP or UDP port number?', options: ['8', '16', '32', '48'], answer: 1, explain: 'Ports are 16 bits: 0 to 65535.' },
      { q: 'Which port does a client usually use for its own side of a connection?', options: ['The same port as the server', 'Port 0 on the wire', 'An ephemeral port the kernel picks', 'Always port 1024'], answer: 2, explain: 'The kernel picks a free temporary port from the ephemeral range.' },
      { q: 'Which range does IANA call well-known ports?', options: ['0–1023', '1024–49151', '49152–65535', '0–255'], answer: 0, explain: 'Well-known 0–1023, registered 1024–49151, dynamic 49152–65535.' },
      { q: 'A UDP datagram arrives for a port no program uses. What does the host usually send back?', options: ['A TCP RST', 'ICMP port unreachable', 'Nothing, never', 'A UDP datagram with length 0'], answer: 1, explain: 'UDP has no RST, so the host reports it with ICMP type 3 code 3 (unless a firewall suppresses it).' },
    ],
    practical: { task: 'The destination port bytes of a segment are 01 bb. Which port is that? Type the number.', accept: ['443'], hint: 'High byte first: 0x01bb.', explain: '0x01bb = 256 + 187 = 443, HTTPS.' },
  }),

  L({
    id: 'm11-sockets.2', title: 'Socket',
    summary: 'A socket is a file descriptor for one network endpoint. A server binds, listens and accepts; a client connects. Each connection is told apart by its 4-tuple.',
    prerequisites: ['m11-sockets.1'],
    intro: [
      'A **socket** is a program\'s handle to one network endpoint. In C, `socket()` returns an ordinary **file descriptor** (fd), so `read`, `write` and `close` work on it as on a file.',
      'A TCP server makes four calls: socket, then **bind** to choose its local address and port, **listen** to start accepting connections, and **accept** to take one. A client calls socket and **connect**. The kernel picks the client\'s ephemeral port and performs the three-way handshake.',
      'Each `accept()` returns a **new** socket for one connection; the listening socket keeps waiting for more. **The kernel tells connections apart by their 4-tuple**: local IP, local port, remote IP, remote port. Add the protocol and it is the **5-tuple**. Many connections can share the server\'s port because their remote ports differ.',
      'The program opens a connection to itself on 127.0.0.1, the **loopback** address that never leaves the machine. It binds port 0, which asks the kernel for any free port, and reads the chosen port back with **getsockname** (its partner **getpeername** reads the remote end). The line `htonl(INADDR_LOOPBACK)` puts the address into the order the socket API expects; lesson m11-byteorder explains it.',
    ],
    terms: [
      { term: 'Socket', meaning: 'A kernel object for one network endpoint, used through a file descriptor.' },
      { term: 'bind / listen / accept / connect', meaning: 'Choose the local address / mark a socket as accepting connections / take one completed connection / open a connection to a server.' },
      { term: '4-tuple / 5-tuple', meaning: '(local IP, local port, remote IP, remote port) [+ protocol]: what identifies a connection.' },
      { term: 'Loopback', meaning: '127.0.0.1: an address that delivers back to the same machine without a network card.' },
      { term: 'getsockname / getpeername', meaning: 'Read a socket\'s local / remote address and port.' },
    ],
    lab: { id: 'm11-tcp', caption: 'Step through a TCP connection: the sequence diagram shows each segment with seq/ack numbers, the lists on the right show the state of client and server. connect() starts the handshake; accept() returns once it is complete. Try the "first SYN lost" and "refused" scenarios.' },
    program: { realOnly: true, note: 'Runs on the real Linux kernel (loopback only). The fds are 3, 4 and 5 because 0, 1 and 2 are already stdin, stdout and stderr. connect() returns before accept() is called: the kernel finishes the handshake and queues the connection. The client\'s local port (getsockname on c) equals the remote port of the accepted socket (getpeername on s); the port itself changes every run, so the program only compares it. Then 5 bytes go through the connection.', code: String.raw`#include <stdio.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>

int main(void) {
    struct sockaddr_in addr = {0}, cl, sv;
    socklen_t len = sizeof addr;
    char buf[16] = {0};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);     // 127.0.0.1; port 0: the kernel picks
    int ls = socket(AF_INET, SOCK_STREAM, 0);          // a socket is a file descriptor
    bind(ls, (struct sockaddr *)&addr, sizeof addr);
    listen(ls, 8);
    getsockname(ls, (struct sockaddr *)&addr, &len);   // which port did we get?
    int c = socket(AF_INET, SOCK_STREAM, 0);
    connect(c, (struct sockaddr *)&addr, sizeof addr); // the handshake happens here
    int s = accept(ls, NULL, NULL);                    // a new socket for this connection
    printf("listening fd %d, client fd %d, accepted fd %d\n", ls, c, s);
    getsockname(c, (struct sockaddr *)&cl, &len);      // client side: its local address
    getpeername(s, (struct sockaddr *)&sv, &len);      // server side: the remote address
    printf("client's port = remote port the server sees: %s\n", cl.sin_port == sv.sin_port ? "yes" : "no");
    write(c, "hello", 5);
    printf("server read %zd bytes: %s\n", read(s, buf, sizeof buf - 1), buf);
    close(c); close(s); close(ls);
    return 0;
}` },
    internals: [
      '**Handshake.** The kernel completes handshakes by itself. `listen(fd, backlog)` creates a queue: SYNs are answered, and finished connections wait in the **accept queue** until the program calls `accept()`. That is why `connect()` in the program succeeds before `accept()` runs. If the queue is full, new SYNs are dropped and clients retry.',
      '**Lookup.** For an arriving TCP segment the kernel first looks for an established socket with the same 4-tuple. If there is none, it looks for a listening socket on the destination port and address. UDP has no connections, so normally only the local address and port are used.',
      '**Close.** The side that closes first stays in **TIME_WAIT** for 60 s on Linux, so old segments cannot confuse a new connection with the same 4-tuple. A restarted server whose old connections are in TIME_WAIT sets `SO_REUSEADDR` before `bind()`, so it can reuse its port at once. `ss -tan` lists every TCP socket with its state.',
    ],
    experiments: [
      'Example 1: `int ls = socket(AF_INET, SOCK_STREAM, 0);` in a fresh program returns 3, the lowest free fd. AF_INET means IPv4 and SOCK_STREAM means TCP; SOCK_DGRAM would give a UDP socket.',
      'Example 2: two clients connect to the same server 127.0.0.1:8080. Both accepted sockets have local port 8080 and remote IP 127.0.0.1. Only their remote (ephemeral) ports differ, and that is enough to make the 4-tuples different.',
      'Example 3: `connect()` to a loopback port where nothing listens fails at once with errno ECONNREFUSED: the kernel answered the SYN with RST.',
    ],
    debug: {
      brief: 'A developer starts the same server twice by mistake. The second program\'s bind() to the same 127.0.0.1 port returns -1, and perror prints "bind: Address already in use". Why, and would SO_REUSEADDR fix it?',
      hint: 'Two listening sockets cannot own the same address and port.',
      rootCause: 'The first server owns 127.0.0.1 and that port. bind() on a second socket with the same address and port fails with errno EADDRINUSE. SO_REUSEADDR would not help: on Linux it relaxes the rule for old connections in TIME_WAIT, not for a socket that is still listening.',
      fix: 'Stop the old server first, or use another port. (Linux has SO_REUSEPORT for the deliberate case where several processes should share one port and the kernel spreads connections among them; every socket must set it.)',
    },
    quiz: [
      { q: 'What does accept() return?', options: ['The listening socket again', 'A new file descriptor for one connection', 'The client\'s port number', '0 on success'], answer: 1, explain: 'Each accepted connection gets its own socket; the listening socket keeps listening.' },
      { q: 'Two browser tabs connect to the same web server on port 443. How does the server\'s kernel keep the connections apart?', options: ['By the server port', 'By the client IP alone', 'By the 4-tuple: the client\'s ephemeral ports differ', 'It cannot; the second connection replaces the first'], answer: 2, explain: 'Same server IP and port, same client IP, but different client ports, so the 4-tuples differ.' },
      { q: 'A server binds port 0. What happens?', options: ['bind fails: 0 is not a valid port', 'The kernel assigns a free port, readable with getsockname()', 'The server listens on every port', 'The server uses port 80'], answer: 1, explain: 'Port 0 means "any free port"; getsockname() tells you which one you got.' },
      { q: 'Which side of a TCP connection ends up in TIME_WAIT?', options: ['Always the server', 'Always the client', 'The side that closes first', 'Both sides'], answer: 2, explain: 'The side that sends the first FIN waits in TIME_WAIT; the other goes CLOSE_WAIT → LAST_ACK → CLOSED.' },
    ],
    practical: { task: 'Which TCP state is a server socket in after listen() and before any client connects?', accept: ['listen'], hint: 'The state has the same name as the system call.', explain: 'LISTEN. Every accepted connection then gets its own socket that goes through SYN_RECEIVED to ESTABLISHED.' },
  }),
];
