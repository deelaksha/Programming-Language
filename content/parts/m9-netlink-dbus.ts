import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 9, status: 'ready' });

// m9-netlink-dbus split into 2 one-idea lessons: netlink and D-Bus.
// The netlink program is realOnly and prints only facts true in every container (the dump ends with
// NLMSG_DONE; a loopback link exists). The sandbox has no D-Bus, so the D-Bus part's program is a
// simulated model of the message format: it splits a type signature into its complete types.
// busctl / dbus-send output quoted in the text was produced on the course machine (systemd 255).
export const parts: Lesson[] = [
  L({
    id: 'm9-netlink-dbus.1', title: 'Netlink',
    summary: 'Netlink is a socket family whose other end is the kernel. A program sends request messages such as RTM_GETLINK and reads replies made of headers and attributes.',
    prerequisites: ['m9-unix-sockets'],
    intro: [
      '**Netlink** is a socket family, `AF_NETLINK`, whose other end is the **kernel**, not another program. It is a mail slot into the kernel: instead of many special ioctls, a program sends request messages and receives replies and change notifications. **rtnetlink (NETLINK_ROUTE)** manages network interfaces ("links"), addresses, routes and neighbours. When you run `ip link`, `ip addr` or `ip route`, iproute2 talks rtnetlink.',
      'Every netlink message starts with a 16-byte **nlmsghdr**: total length, message **type** (such as `RTM_GETLINK`), **flags** (`NLM_F_REQUEST`, `NLM_F_DUMP`), a sequence number and a port ID. Next comes a family-specific header. For links it is `struct ifinfomsg`, with the interface index and flags such as `IFF_UP` and **IFF_LOOPBACK**. Last come the attributes: each **attribute (rtattr)** is a small (length, type, value) record, such as `IFLA_IFNAME` = "lo".',
      'A request with **NLM_F_DUMP** asks for every object of that kind. The kernel answers with a series of messages, one per object (for links, type `RTM_NEWLINK`), possibly spread over several `recv` calls. **A message of type NLMSG_DONE ends the series.** Reading needs no privileges; changing interfaces or routes needs the `CAP_NET_ADMIN` capability.',
    ],
    terms: [
      { term: 'Netlink', meaning: 'AF_NETLINK sockets: a message-based interface between user space and kernel subsystems.' },
      { term: 'rtnetlink (NETLINK_ROUTE)', meaning: 'The netlink family for links, addresses, routes and neighbours.' },
      { term: 'nlmsghdr', meaning: 'The 16-byte header of every netlink message: length, type, flags, sequence number, port ID.' },
      { term: 'NLM_F_DUMP', meaning: 'Request flag: return all objects of this kind, as a multi-part reply ending in NLMSG_DONE.' },
      { term: 'NLMSG_DONE', meaning: 'The message type that ends a dump.' },
      { term: 'Attribute (rtattr)', meaning: 'A (length, type, value) record inside a netlink message, such as IFLA_IFNAME or IFLA_MTU.' },
      { term: 'IFF_LOOPBACK', meaning: 'Interface flag set only on the loopback interface, lo.' },
    ],
    program: { realOnly: true, note: 'The program asks the kernel to dump all links and walks every reply message with NLMSG_OK / NLMSG_NEXT until NLMSG_DONE. It prints only facts that are true on any Linux system, because the list of interfaces differs between machines; even a container with no network has the loopback interface lo. In the System calls tab the request is sendto(3, [{nlmsg_len=32, nlmsg_type=0x12 ...}]): strace does not name it, but 0x12 is RTM_GETLINK and the flag bits 0x300 are NLM_F_DUMP. The replies are recvfrom(...) calls holding RTM_NEWLINK messages flagged NLM_F_MULTI, and a last 20-byte NLMSG_DONE.', code: String.raw`#define _GNU_SOURCE
#include <linux/rtnetlink.h>
#include <net/if.h>
#include <stdio.h>
#include <sys/socket.h>

int main(void) {
    int fd = socket(AF_NETLINK, SOCK_RAW, NETLINK_ROUTE);   // the other end is the kernel
    struct { struct nlmsghdr nh; struct ifinfomsg ifi; } req = {
        .nh = {.nlmsg_len = sizeof req, .nlmsg_type = RTM_GETLINK,
               .nlmsg_flags = NLM_F_REQUEST | NLM_F_DUMP, .nlmsg_seq = 1}, .ifi = {.ifi_family = AF_UNSPEC}};
    send(fd, &req, sizeof req, 0);                           // "dump all links"
    char buf[16384];
    int done = 0, loopback = 0;
    while (!done) {                                          // one recv may hold many messages
        ssize_t len = recv(fd, buf, sizeof buf, 0);
        if (len <= 0) break;
        for (struct nlmsghdr *h = (struct nlmsghdr *)buf; NLMSG_OK(h, len); h = NLMSG_NEXT(h, len)) {
            struct ifinfomsg *ifi = NLMSG_DATA(h);            // the link header after nlmsghdr
            if (h->nlmsg_type == NLMSG_DONE) done = 1;
            else if (h->nlmsg_type == RTM_NEWLINK && (ifi->ifi_flags & IFF_LOOPBACK)) loopback = 1;
        }
    }
    printf("dump ended with NLMSG_DONE: %s\nloopback link (IFF_LOOPBACK) found: %s\n",
           done ? "yes" : "no", loopback ? "yes" : "no");
}
` },
    internals: [
      '**Align.** Messages are aligned to 4 bytes (`NLMSG_ALIGN`), and so are attributes (`RTA_ALIGN`).',
      '**Walk.** `NLMSG_OK` checks that a whole header fits in the bytes left and that its length field does not run past them. `NLMSG_NEXT` steps to the next message and subtracts its aligned length. `RTA_OK` / `RTA_NEXT` do the same for the attributes after the ifinfomsg. The lengths come from the other side, so always check before you dereference.',
      '**Reply.** Errors and acknowledgements come back as `NLMSG_ERROR` messages carrying a negative errno (0 means "ACK"). The kernel is port 0; an unbound socket that calls `send` addresses the kernel.',
      '**Notify.** A program that binds to multicast groups (for example `RTMGRP_LINK`) also receives a message whenever an interface goes up or down or a route changes; `ip monitor` shows these. In SONiC, daemons in the swss container such as portsyncd and neighsyncd listen to these notifications and copy kernel state into Redis.',
      '**Overflow.** Netlink is a datagram protocol. If a program does not read notifications fast enough, the socket buffer overflows and recv fails with `ENOBUFS`. The program must then dump the whole state again to resynchronize.',
      '**Other families.** `NETLINK_GENERIC` is used by Wi-Fi\'s nl80211, and `NETLINK_KOBJECT_UEVENT` carries device hot-plug events for udev. Real projects usually use libnl or libmnl instead of the raw macros.',
    ],
    experiments: [
      'Example 1: the request is 32 bytes: a 16-byte nlmsghdr plus a 16-byte ifinfomsg. Its type is RTM_GETLINK (18, shown by strace as 0x12), and its flags are NLM_F_REQUEST | NLM_F_DUMP (0x1 | 0x300).',
      'Example 2: the kernel answers with one RTM_NEWLINK message per interface. On the loopback interface ifi_flags has IFF_LOOPBACK set (strace on the course machine showed IFF_UP|IFF_LOOPBACK|IFF_RUNNING|IFF_LOWER_UP), and its IFLA_IFNAME attribute is "lo".',
      'Example 3: after the last interface comes a 20-byte message of type NLMSG_DONE: a 16-byte header plus a 4-byte status. That is how the program knows the dump is complete. recv returning 0 is not used for this.',
      'On your own Linux machine, run `ip -d monitor link` in one terminal and bring an interface up or down in another. Each line printed is a netlink notification.',
    ],
    debug: {
      brief: 'A program sends RTM_GETLINK with `nlmsg_flags = NLM_F_REQUEST` (no NLM_F_DUMP) and ifi_index left at 0, expecting the list of interfaces. Instead it receives a single 52-byte message of type 2. Decoded as `struct nlmsgerr`, its error field is -22.',
      hint: 'Without NLM_F_DUMP, which interface is the request asking about? Look at ifi_index.',
      rootCause: 'Without NLM_F_DUMP, RTM_GETLINK asks for ONE interface, identified by ifi_index or by a name attribute. The request names neither, so the kernel answers with NLMSG_ERROR (type 2) carrying -EINVAL (-22, "Invalid argument"). This was the result on the course machine and in the sandbox. The program also never checked recv\'s return value before reading the header.',
      fix: 'Set `NLM_F_REQUEST | NLM_F_DUMP` to list all links and loop until NLMSG_DONE, or put the wanted interface index in req.ifi.ifi_index to get just that one. Always handle NLMSG_ERROR.',
    },
    quiz: [
      { q: 'Which command-line tool uses rtnetlink to show and change network interfaces?', options: ['ip (iproute2)', 'busctl', 'netstat', 'strace'], answer: 0, explain: 'iproute2\'s ip talks NETLINK_ROUTE. (The old ifconfig uses ioctls such as SIOCGIFFLAGS.)' },
      { q: 'How does a netlink dump reply tell you it is complete?', options: ['A message of type NLMSG_DONE', 'The socket is closed', 'recv returns 0', 'A message with length 0'], answer: 0, explain: 'A dump is a sequence of messages terminated by NLMSG_DONE, possibly across several recv calls.' },
      { q: 'How large is struct nlmsghdr, the header at the start of every netlink message?', options: ['16 bytes', '4 bytes', '8 bytes', '32 bytes'], answer: 0, explain: 'Length (4), type (2), flags (2), sequence (4) and port ID (4): 16 bytes. The program\'s 32-byte request adds a 16-byte ifinfomsg.' },
      { q: 'An unprivileged program sends an RTM_GETLINK dump request. What happens?', options: ['It works: reading link information needs no capability', 'It fails with EPERM: netlink needs root', 'It fails unless the program has CAP_NET_ADMIN', 'The kernel ignores it silently'], answer: 0, explain: 'Reading is allowed; changing state (RTM_NEWLINK, RTM_NEWROUTE...) needs CAP_NET_ADMIN. The unprivileged sandbox runs this program fine.' },
    ],
    practical: { task: 'Which netlink protocol constant do you pass to socket() to manage links, addresses and routes?', accept: ['netlink_route'], hint: 'socket(AF_NETLINK, SOCK_RAW, ...).', explain: 'NETLINK_ROUTE (rtnetlink). Message types such as RTM_GETLINK, RTM_NEWROUTE and RTM_GETNEIGH belong to it.' },
  }),

  L({
    id: 'm9-netlink-dbus.2', title: 'D-Bus',
    summary: 'D-Bus is a message bus for user-space services. A bus daemon routes typed method calls, replies and signals between programs over a Unix socket.',
    prerequisites: ['m9-netlink-dbus.1'],
    intro: [
      'Netlink connects a program with the kernel. **D-Bus** solves a different problem: **user-space services** calling each other. A **bus daemon** (dbus-daemon or dbus-broker) listens on a Unix socket and routes messages between the programs connected to it, like a switchboard. The **system bus** (on the course machine `/run/dbus/system_bus_socket`) carries system services; each login session has its own **session bus**. systemd\'s **busctl** tool lets you explore it from the shell.',
      'Every connection gets a unique name such as `:1.42`, and a service can also claim a well-known name such as `org.freedesktop.hostname1`: hence the pair **unique / well-known name**. A service exports objects at an **object path** like `/org/freedesktop/hostname1`. Each object has interfaces, and an interface offers three things, **method / property / signal**. A method is called and answered. A property is a value read and written through the standard `org.freedesktop.DBus.Properties` interface. A signal is a notification broadcast to whoever subscribed.',
      'Arguments are typed, and a **type signature** spells out their types. Each basic type is one character: `s` string, `i` 32-bit int, `u` unsigned, `b` boolean, `o` object path, `v` variant (a value that carries its own type). `a` means "array of the next type", `(...)` is a struct and `{...}` a dictionary entry. One whole type is a **complete type**: `a{sv}`, a dictionary from strings to variants, is one. The program splits a signature into its complete types, one per argument.',
    ],
    terms: [
      { term: 'D-Bus', meaning: 'A user-space message bus: services expose objects with methods, properties and signals; a daemon routes messages over a Unix socket.' },
      { term: 'Bus daemon', meaning: 'The program (dbus-daemon or dbus-broker) that accepts connections and forwards messages between them.' },
      { term: 'Unique / well-known name', meaning: 'The bus-assigned name of a connection (:1.42) / a stable name a service claims (org.freedesktop.hostname1).' },
      { term: 'Object path', meaning: 'The name of an object inside a service, such as /org/freedesktop/hostname1.' },
      { term: 'Method / property / signal', meaning: 'A call with a reply / a named value read through the Properties interface / a broadcast notification.' },
      { term: 'Type signature', meaning: 'A string describing argument types, such as ss or a{sv}.' },
      { term: 'Complete type', meaning: 'One whole type in a signature: s, as, a{sv} and (ii) are each one complete type.' },
      { term: 'busctl', meaning: 'systemd\'s command-line D-Bus client: list services, introspect objects, call methods, read properties.' },
    ],
    program: { note: 'type_len returns the length of the one complete type that starts at sig[i]: a basic type is 1 character, an a is 1 plus the type that follows, and a struct or dictionary entry runs to its matching bracket. main walks the signature "sa{sv}as" (the arguments of the PropertiesChanged signal) one complete type at a time. Watch the recursion when i points at the a of a{sv}: type_len calls itself for {sv}, which calls itself for s and v.', code: String.raw`#include <stdio.h>

static int type_len(const char *sig, int i) {             // length of the complete type at sig[i]
    if (sig[i] == 'a') return 1 + type_len(sig, i + 1);     // array of the next complete type
    if (sig[i] == '(' || sig[i] == '{') {                    // struct (...) or dict entry {...}
        char close = sig[i] == '(' ? ')' : '}';
        int j = i + 1;
        while (sig[j] != close) j += type_len(sig, j);       // skip each member type
        return j - i + 1;
    }
    return 1;                                                // basic type: s, i, u, b, o, g, v ...
}

int main(void) {
    const char *sig = "sa{sv}as";        // the body signature of PropertiesChanged
    int i = 0, n = 0;
    while (sig[i] != '\0') {
        int len = type_len(sig, i);
        printf("argument %d: ", ++n);
        for (int k = 0; k < len; k++) putchar(sig[i + k]);
        putchar('\n');
        i += len;
    }
    printf("%d arguments\n", n);
}
` },
    internals: [
      '**Header.** A D-Bus message is binary. Its fixed part holds a byte for the byte order (`l` little-endian, `B` big-endian), the message type (1 method call, 2 method return, 3 error, 4 signal), a flags byte, the protocol version (1), the body length and a serial number.',
      '**Fields.** Next comes an array of header fields, each a code and a variant: 1 PATH, 2 INTERFACE, 3 MEMBER (the method or signal name), 4 ERROR_NAME, 5 REPLY_SERIAL, 6 DESTINATION, 7 SENDER, 8 SIGNATURE (the body\'s type signature). The body follows, padded to start at a multiple of 8.',
      '**Route.** The bus daemon fills in SENDER, checks its security policy and forwards the message. The kernel only sees bytes on a Unix socket.',
      '**Try it.** Real output from the course machine (systemd 255; the sandbox has no D-Bus bus, so this cannot be run there). `busctl introspect org.freedesktop.hostname1 /org/freedesktop/hostname1 org.freedesktop.DBus.Properties` lists `.Get method ss v` (two strings in, a variant out), `.GetAll method s a{sv}` and `.PropertiesChanged signal sa{sv}as`. Calling Get with `busctl call org.freedesktop.hostname1 /org/freedesktop/hostname1 org.freedesktop.DBus.Properties Get ss org.freedesktop.hostname1 KernelName` printed `v s "Linux"`: a variant holding a string. `busctl get-property` with the same names printed `s "Linux"`.',
      '**Libraries.** Programs use a library rather than the raw protocol: sd-bus (part of libsystemd), libdbus or GDBus (GLib). systemd, logind, NetworkManager and udisks are controlled over the system bus. In short: **netlink is how user space talks to the kernel\'s networking; D-Bus is how user-space services talk to each other.**',
    ],
    experiments: [
      'Example 1: "ss" is two complete types, s and s: the Get method takes an interface name and a property name. type_len returns 1 at each position, so main prints two arguments.',
      'Example 2: "a{sv}" is ONE complete type, a dictionary from string to variant (each {sv} is one entry). type_len at the a returns 1 + type_len of {sv}, which is 4 ({, s, v, }), so 5 characters in all.',
      'Example 3: "a(ii)" is one complete type, an array of structs of two int32 values. "aai" is one complete type, an array of arrays of int32. Change sig in the program to "a(ii)aai" and it prints two arguments.',
      'Change sig to "ssv", the signature of the Properties.Set method: interface name, property name, and the new value as a variant.',
    ],
    debug: {
      brief: 'This signature splitter should print 3 arguments for "sa{sv}as" (s, a{sv}, as). It prints 5: s, a, {sv}, a, s. Find the bug.',
      code: String.raw`#include <stdio.h>

static int type_len(const char *sig, int i) {
    if (sig[i] == '(' || sig[i] == '{') {
        char close = sig[i] == '(' ? ')' : '}';
        int j = i + 1;
        while (sig[j] != close) j += type_len(sig, j);
        return j - i + 1;
    }
    return 1;
}

int main(void) {
    const char *sig = "sa{sv}as";
    int i = 0, n = 0;
    while (sig[i] != '\0') {
        int len = type_len(sig, i);
        printf("argument %d: ", ++n);
        for (int k = 0; k < len; k++) putchar(sig[i + k]);
        putchar('\n');
        i += len;
    }
    printf("%d arguments\n", n);
}
`,
      hint: 'Which character in a signature is never a complete type on its own?',
      rootCause: 'type_len treats a as a basic type of length 1. But a is not a type by itself: it means "array of the next complete type", so a{sv} and as are each one argument. Splitting them changes the meaning completely, and a real D-Bus library would reject such a message.',
      fix: 'Add the array case first: `if (sig[i] == \'a\') return 1 + type_len(sig, i + 1);`',
    },
    quiz: [
      { q: 'What is D-Bus mainly used for?', options: ['Calling methods and receiving signals between user-space services through a bus daemon', 'Transferring packets between network namespaces', 'Talking to the kernel\'s routing table', 'Replacing pipes in shell pipelines'], answer: 0, explain: 'D-Bus is a user-space IPC bus (systemd, NetworkManager, logind...). Kernel networking state is netlink\'s job.' },
      { q: 'How many arguments does the signature "sa{sv}as" describe?', options: ['3', '5', '8', '2'], answer: 0, explain: 's, a{sv} and as. An a always belongs to the complete type after it.' },
      { q: 'busctl introspect shows `.Get method ss v`. What does Get take and return?', options: ['Two strings in, one variant out', 'Two signals in, nothing out', 'A struct of two strings, returning a string', 'One string in, two variants out'], answer: 0, explain: 'The first signature column is the input arguments (two strings: interface and property name), the result column is the output: v, a variant that carries its own type.' },
      { q: 'Which part of a D-Bus message names the method being called?', options: ['The MEMBER header field', 'The object path', 'The body signature', 'The serial number'], answer: 0, explain: 'Header field 3, MEMBER, holds the method (or signal) name; PATH and INTERFACE say on which object and interface.' },
    ],
    practical: { task: 'Run the program with sig = "a(ii)s". How many arguments does it report? (Type the number.)', accept: ['2', 'two'], hint: 'a(ii) is one complete type.', explain: 'a(ii) (an array of structs of two int32) and s: 2 arguments.' },
  }),
];
