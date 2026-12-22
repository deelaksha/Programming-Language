import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

// m13-netfilter split into three one-idea parts: Hook -> Priority -> Verdict.
// Programs are user-space MODELS that the simulator runs. Values were checked against the Linux 7.0 UAPI
// headers (linux/netfilter.h: NF_* verdicts and enum nf_inet_hooks; linux/netfilter_ipv4.h: NF_IP_PRI_*),
// and behaviour against Linux 6.12 net/netfilter/core.c (nf_hook_slow, nf_hook_entries_grow).
export const parts: Lesson[] = [
  L({
    id: 'm13-netfilter.1', title: 'Hooks: the five places netfilter runs',
    summary: 'Netfilter defines five IPv4 hook points around the routing decision. Which of them a packet passes depends on where it comes from and where it is going.',
    prerequisites: ['m13-fib'],
    intro: [
      '**Netfilter** is the kernel framework under every Linux firewall and NAT. Each **hook point** is a fixed place on the packet path, like a checkpoint on a road. Kernel code can register a function at a hook, and every packet that passes that point is handed to it. iptables, nftables, connection tracking and NAT all work through these hooks.',
      'IPv4 has five hooks, placed around the routing decision you met in m13-fib. **PREROUTING** sees every packet that arrives, before routing. If routing says "for this host", the packet passes **INPUT** and is delivered to a socket. If it says "for another host", the packet passes **FORWARD** and then **POSTROUTING** on its way out. A packet created by a local process is routed first, then passes **OUTPUT** and POSTROUTING.',
      'So a packet never meets all five hooks. That matters, because **a rule only sees the packets that pass its hook**. A rule in FORWARD never sees a packet addressed to this host.',
    ],
    terms: [
      { term: 'Netfilter', meaning: 'The kernel framework of packet hooks used by iptables, nftables, conntrack and NAT.' },
      { term: 'Hook point', meaning: 'A fixed place on the packet path where registered functions run.' },
      { term: 'PREROUTING / INPUT / FORWARD / OUTPUT / POSTROUTING', meaning: 'The five IPv4 hooks: NF_INET_PRE_ROUTING 0, NF_INET_LOCAL_IN 1, NF_INET_FORWARD 2, NF_INET_LOCAL_OUT 3, NF_INET_POST_ROUTING 4.' },
      { term: 'iptables / nftables', meaning: 'User-space tools whose rules are evaluated by functions registered at these hooks.' },
    ],
    lab: { id: 'm13-netfilter', caption: 'Pick a destination and a place for a DROP rule. Step to see the hooks in order and the routing decision between them. Put the rule in FORWARD and send a packet to this host: the rule never sees it. Then move the rule to INPUT.' },
    program: { code: `#include <stdio.h>

// A user-space MODEL of where the five IPv4 netfilter hooks sit on the packet path.
// Hook numbers are the real enum nf_inet_hooks values from <linux/netfilter.h>.
enum { PRE_ROUTING, LOCAL_IN, FORWARD, LOCAL_OUT, POST_ROUTING };
const char *hook_name[] = { "PREROUTING", "INPUT", "FORWARD", "OUTPUT", "POSTROUTING" };

void hook(int h) { printf(" %s", hook_name[h]); }

// arrived = 1: the packet came in on an interface; 0: a local process sent it
void path(const char *what, int arrived, int for_me) {
    printf("%-22s:", what);
    if (arrived) {
        hook(PRE_ROUTING);
        printf(" [route]");                  // routing decision: local or forward?
        if (for_me) { hook(LOCAL_IN); printf(" -> socket\\n"); return; }
        hook(FORWARD);
    } else {
        printf(" [route]");                  // a locally created packet is routed first
        hook(LOCAL_OUT);
    }
    hook(POST_ROUTING);
    printf(" -> wire\\n");
}

int main(void) {
    path("arrives, for this host", 1, 1);
    path("arrives, for another", 1, 0);
    path("sent by this host", 0, 0);
    return 0;
}
`, note: 'A user-space MODEL of the IPv4 path: path() prints each hook a packet passes, and [route] marks the routing decision. Step the three calls and compare the lines: an arriving packet for this host takes the INPUT branch and returns early; a forwarded one takes FORWARD; a locally sent one skips PREROUTING and starts at OUTPUT.' },
    internals: [
      '**Calling a hook.** The protocol code calls the hooks with the `NF_HOOK()` macro. In `net/ipv4/ip_input.c`, `ip_rcv()` ends with `NF_HOOK(NFPROTO_IPV4, NF_INET_PRE_ROUTING, net, NULL, skb, dev, NULL, ip_rcv_finish)`. That runs the PREROUTING functions and, if they all accept, calls `ip_rcv_finish()`, which does the routing lookup. `ip_local_deliver()` calls the LOCAL_IN hook, `ip_forward()` the FORWARD hook, `__ip_local_out()` the LOCAL_OUT hook and `ip_output()` the POST_ROUTING hook.',
      '**Empty hooks.** If no function is registered at a hook, `NF_HOOK()` calls the continuation function directly; a static key makes the check almost free. Registration is per network namespace (`nf_register_net_hook(net, &ops)`), so each container has its own hooks.',
      '**Other families.** Details (optional): other families have their own hooks: IPv6 (the same five), ARP, bridge (for frames switched by a Linux bridge) and netdev (ingress and egress of one device, the earliest and latest points). Forwarding at all needs `net.ipv4.ip_forward = 1`. It is 1 on the course machine because Docker enables it.',
    ],
    experiments: [
      'Example 1: a packet arrives for this host: `PREROUTING [route] INPUT -> socket`. It passes exactly two hooks. A rule in INPUT can block it. A rule in FORWARD or OUTPUT cannot.',
      'Example 2: a packet arrives for another host (this machine is a router): `PREROUTING [route] FORWARD POSTROUTING -> wire`. It never passes INPUT, so a firewall rule in INPUT does not protect the hosts behind the router.',
      'Example 3: a local process sends a packet: `[route] OUTPUT POSTROUTING -> wire`. It never passes PREROUTING, so a rule there does not see this host\'s own outgoing traffic.',
      'Add a fourth call for a packet a local process sends to itself (over lo): which hooks does it pass on the way out, and which on the way back in?',
    ],
    debug: {
      brief: 'An administrator wants to block telnet (port 23) to this machine and adds a DROP rule. Telnet to the machine still connects. Run the model.',
      code: `#include <stdio.h>

// MODEL of netfilter hooks (see the lesson program). Goal: block telnet (port 23)
// to THIS host, so a drop-port-23 rule is attached to one hook.
enum { PRE_ROUTING, LOCAL_IN, FORWARD, LOCAL_OUT, POST_ROUTING };
int drop23[5];                               // 1 = a "drop port 23" rule is on this hook

int passes(int h, int port) { return !(drop23[h] && port == 23); }

void ip_rcv(int for_me, int port) {
    if (!passes(PRE_ROUTING, port)) { printf("port %d: dropped in PREROUTING\\n", port); return; }
    if (for_me) {
        if (!passes(LOCAL_IN, port)) { printf("port %d: dropped in INPUT\\n", port); return; }
        printf("port %d: delivered to a local socket\\n", port);
    } else {
        if (!passes(FORWARD, port)) { printf("port %d: dropped in FORWARD\\n", port); return; }
        printf("port %d: forwarded\\n", port);
    }
}

int main(void) {
    drop23[FORWARD] = 1;                     // like: iptables -A FORWARD -p tcp --dport 23 -j DROP
    ip_rcv(1, 22);
    ip_rcv(1, 23);
    return 0;
}
`,
      hint: 'Which hooks does a packet addressed to this host pass?',
      rootCause: 'The rule is on FORWARD. A packet addressed to this host goes PREROUTING → routing → INPUT and never reaches FORWARD, so the rule never runs. (It would block telnet passing through the machine to other hosts.)',
      fix: 'Put the rule on INPUT: `drop23[LOCAL_IN] = 1;`, which is `iptables -A INPUT -p tcp --dport 23 -j DROP` (or an nftables chain with `hook input`).',
    },
    quiz: [
      { q: 'A packet arrives and is addressed to this host. Which hooks does it pass?', options: ['PREROUTING, then INPUT', 'PREROUTING, FORWARD, POSTROUTING', 'INPUT only', 'OUTPUT, then POSTROUTING'], answer: 0, explain: 'PREROUTING for every arriving packet, then INPUT after the routing decision says "local".' },
      { q: 'Which hook does a packet sent by a local process pass first?', options: ['OUTPUT', 'PREROUTING', 'INPUT', 'FORWARD'], answer: 0, explain: 'A locally created packet is routed, then passes OUTPUT (NF_INET_LOCAL_OUT) and POSTROUTING.' },
      { q: 'Which hook do both forwarded and locally sent packets pass last?', options: ['POSTROUTING', 'FORWARD', 'OUTPUT', 'INPUT'], answer: 0, explain: 'Every packet leaving through an interface passes POSTROUTING, the last IPv4 hook.' },
      { q: 'What is the numeric value of NF_INET_FORWARD in enum nf_inet_hooks?', options: ['2', '0', '1', '4'], answer: 0, explain: 'PRE_ROUTING 0, LOCAL_IN 1, FORWARD 2, LOCAL_OUT 3, POST_ROUTING 4.' },
    ],
    practical: { task: 'Which netfilter hook does a packet pass when the routing decision says it is for another host? (iptables chain name)', accept: ['forward', 'nf_inet_forward', 'the forward chain', 'forward chain'], hint: 'Neither INPUT nor OUTPUT.', explain: 'FORWARD (NF_INET_FORWARD), followed by POSTROUTING.' },
  }),

  L({
    id: 'm13-netfilter.2', title: 'Priority: the order of functions at one hook',
    summary: 'Every function registered at a hook has a priority, and the kernel keeps them sorted: lower priorities run first. raw -300, conntrack -200, mangle -150, DNAT -100, filter 0, SNAT 100.',
    prerequisites: ['m13-netfilter.1'],
    intro: [
      'Several functions can be registered at the same hook. At PREROUTING there may be connection tracking, NAT and an nftables chain all at once. The order matters, so each registration carries a **priority**, an int, like a ticket number in a queue. **Lower runs first.**',
      'The standard IPv4 priorities are in `include/uapi/linux/netfilter_ipv4.h`: raw -300, **conntrack -200**, mangle -150, **DNAT -100**, **filter 0**, security 50, **SNAT 100**. They are chosen so that each step finds what it needs. Conntrack (connection tracking, which records every flow) runs before NAT, because NAT stores its decision in the conntrack entry. Filtering runs after DNAT, so filter rules see the real destination.',
      'Each registration is a **struct nf_hook_ops**. The kernel keeps the functions of each hook in an array sorted by priority, inserting each new registration in its place. The order in which modules register does not matter; only the priority does. An nftables chain states its own: `type filter hook prerouting priority 0`.',
    ],
    terms: [
      { term: 'Priority', meaning: 'An int in each registration; at one hook, functions run in ascending priority.' },
      { term: 'struct nf_hook_ops', meaning: 'A registration: hook function, protocol family, hook number and priority.' },
      { term: 'conntrack', meaning: 'Connection tracking: records each flow so rules can match "new" or "established" and NAT can be applied consistently.' },
      { term: 'DNAT / SNAT', meaning: 'Destination / source NAT: rewrite the destination (PREROUTING, OUTPUT) or source (POSTROUTING, INPUT) address and port.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space MODEL of registering functions at one hook (PREROUTING).
// Like nf_hook_entries_grow(), each new entry goes in front of the first entry whose
// priority is >= its own, so the array stays sorted: lower priority runs first.
// The priorities are the real NF_IP_PRI_* values from <linux/netfilter_ipv4.h>.
const char *name[8];
int prio[8], n = 0;

void nf_register(const char *who, int priority) {
    int at = 0;
    while (at < n && prio[at] < priority) at++;          // find the slot
    for (int i = n; i > at; i--) { name[i] = name[i - 1]; prio[i] = prio[i - 1]; }
    name[at] = who; prio[at] = priority; n++;
}

int main(void) {
    nf_register("nft chain", 0);             // registered in this order...
    nf_register("nat dst", -100);
    nf_register("conntrack", -200);
    nf_register("mangle", -150);
    nf_register("raw", -300);
    for (int i = 0; i < n; i++)              // ...but run in this order
        printf("%d. %-9s priority %4d\\n", i + 1, name[i], prio[i]);
    return 0;
}
`, note: 'A user-space MODEL of one hook\'s sorted array. Step nf_register: the while loop finds the first entry whose priority is not lower, the for loop shifts the rest one place right, and the new entry goes in the gap. The five registrations arrive in a mixed order; the printed order is purely by priority.' },
    internals: [
      '**Registration.** The registration struct (Linux 7.0 `include/linux/netfilter.h`, excerpt, not runnable here):\n```\nstruct nf_hook_ops {\n\t...\n\tnf_hookfn\t\t*hook;\n\tstruct net_device\t*dev;\n\tvoid\t\t\t*priv;\n\tu8\t\t\tpf;\n\tenum nf_hook_ops_type\thook_ops_type:8;\n\tunsigned int\t\thooknum;\n\t/* Hooks are ordered in ascending priority. */\n\tint\t\t\tpriority;\n};\n```\n`nf_register_net_hook()` calls `nf_hook_entries_grow()` (Linux 6.12 `net/netfilter/core.c`). It builds a new array with the entry inserted before the first existing entry whose priority is greater than or equal to its own. Then it publishes the array with RCU, so packets in flight keep using the old one.',
      '**All priorities.** The full list from `include/uapi/linux/netfilter_ipv4.h`: NF_IP_PRI_FIRST = INT_MIN, RAW_BEFORE_DEFRAG -450, CONNTRACK_DEFRAG -400, RAW -300, SELINUX_FIRST -225, CONNTRACK -200, MANGLE -150, NAT_DST -100, FILTER 0, SECURITY 50, NAT_SRC 100, SELINUX_LAST 225, CONNTRACK_HELPER 300, CONNTRACK_CONFIRM = INT_MAX, LAST = INT_MAX. Conntrack confirms a new flow at INT_MAX, the very end, so only packets that survived every other function create a lasting entry.',
      '**Why DNAT is early.** Details (optional): DNAT runs at PREROUTING (-100), before routing. Rewriting the destination there can turn a packet "for this host" into one "for another host", which is how port forwarding works. At INPUT it would be too late: the routing decision is already made.',
    ],
    experiments: [
      'Example 1: `nf_register("nft chain", 0)` first and `nf_register("raw", -300)` last still prints raw first. The array is sorted on insertion, so registration order does not matter.',
      'Example 2: conntrack (-200) runs before nat dst (-100) at PREROUTING. NAT looks the flow up in the conntrack entry, so the entry must exist by the time NAT runs.',
      'Example 3: a function registered at -250 at PREROUTING runs before conntrack. If it asks "is this flow new or established?", it gets no answer yet: conntrack has not seen the packet.',
      'Register a fifth function with `nf_register("security", 50)` before running. Where does it appear?',
    ],
    debug: {
      brief: 'A new hook function, count_new, should count new connections that conntrack has marked, but it always counts 0. Run it.',
      code: `#include <stdio.h>

// MODEL of one hook's chain (see the lesson program). A new function, "count_new",
// should count connections that conntrack has marked as new.
struct pkt { int ct_new; };                  // set by conntrack: 1 = first packet of a flow

const char *name[3] = { "count_new", "conntrack", "nat dst" };
int prio[3] = { -250, -200, -100 };          // already sorted: lower runs first
int counted = 0;

void run(int i, struct pkt *p) {
    if (i == 0 && p->ct_new) counted++;      // count_new reads what conntrack wrote
    if (i == 1) p->ct_new = 1;               // conntrack: this flow is new
    printf("  %4d %s\\n", prio[i], name[i]);
}

int main(void) {
    for (int k = 0; k < 2; k++) {            // the first packets of two new flows
        struct pkt p = { 0 };
        printf("packet %d:\\n", k + 1);
        for (int i = 0; i < 3; i++) run(i, &p);
    }
    printf("new connections counted: %d\\n", counted);
    return 0;
}
`,
      hint: 'Which runs first at this hook: count_new or conntrack?',
      rootCause: 'count_new is registered at priority -250, lower than conntrack\'s -200, so it runs first. When it looks at the packet, conntrack has not marked it yet, so ct_new is always 0.',
      fix: 'Register count_new after conntrack, at a priority above -200 (for example -150, or 0 like a normal filter chain), and keep the array sorted.',
    },
    quiz: [
      { q: 'Two functions are registered at PREROUTING with priorities -100 and -200. Which runs first?', options: ['-200', '-100', 'The one registered first', 'They run in parallel'], answer: 0, explain: 'Functions at a hook run in ascending priority: -200 (conntrack) before -100 (DNAT).' },
      { q: 'What is NF_IP_PRI_FILTER?', options: ['0', '-100', '100', '-200'], answer: 0, explain: 'include/uapi/linux/netfilter_ipv4.h: NF_IP_PRI_FILTER = 0.' },
      { q: 'Why does DNAT (-100) run at PREROUTING rather than at INPUT?', options: ['The new destination must be known before routing decides between local delivery and forwarding', 'INPUT cannot change packets', 'It is faster at PREROUTING', 'INPUT runs only for TCP'], answer: 0, explain: 'Changing the destination changes the routing decision, so it must happen before routing.' },
      { q: 'Which priority makes conntrack confirm a new flow after every other function at the hook?', options: ['INT_MAX (NF_IP_PRI_CONNTRACK_CONFIRM)', '0', '-200', 'INT_MIN'], answer: 0, explain: 'The confirm step registers at INT_MAX, so it runs last and only for packets every other function accepted.' },
    ],
    practical: { task: 'What is the priority of SNAT (NF_IP_PRI_NAT_SRC) in IPv4 netfilter?', accept: ['100', '+100'], hint: 'DNAT is -100; SNAT is its mirror image.', explain: 'NF_IP_PRI_NAT_SRC = 100: SNAT runs late at POSTROUTING, after filtering.' },
  }),

  L({
    id: 'm13-netfilter.3', title: 'Verdicts: accept, drop, steal, queue',
    summary: 'Each hook function returns a verdict, and the chain continues only on NF_ACCEPT. The values: NF_DROP 0, NF_ACCEPT 1, NF_STOLEN 2, NF_QUEUE 3, NF_REPEAT 4.',
    prerequisites: ['m13-netfilter.2'],
    intro: [
      'Each function at a hook returns a **verdict**, a small number that says what to do with the packet. The values are fixed in `include/uapi/linux/netfilter.h`: **NF_DROP 0**, **NF_ACCEPT 1**, **NF_STOLEN 2**, **NF_QUEUE 3**, **NF_REPEAT 4**.',
      'The kernel runs the functions of a hook in priority order, like a row of guards. **NF_ACCEPT** means "fine by me": go on to the next function, and after the last one, continue along the packet path. **Any other verdict stops the chain**: the functions after it never see the packet.',
      '**NF_DROP** frees the packet. **NF_STOLEN** means the function has taken the packet over (it will free or send it itself), so the core just forgets it. **NF_QUEUE** hands the packet to a user-space program through nfnetlink_queue, which later returns its own verdict.',
      'This is why rule order matters in a firewall. The first DROP ends the packet\'s journey, and nothing later can bring it back.',
    ],
    terms: [
      { term: 'Verdict', meaning: 'A hook function\'s return value: what happens to the packet next.' },
      { term: 'NF_ACCEPT (1)', meaning: 'Continue with the next function, then with the packet path.' },
      { term: 'NF_DROP (0)', meaning: 'Free the packet; stop.' },
      { term: 'NF_STOLEN (2)', meaning: 'The function took ownership of the packet; stop without freeing it.' },
      { term: 'NF_QUEUE (3)', meaning: 'Pass the packet to a user-space program (nfnetlink_queue), which returns the verdict.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space MODEL of nf_hook_slow(): run a hook's chain in priority order and
// stop at the first verdict that is not NF_ACCEPT. Values from <linux/netfilter.h>.
enum { NF_DROP, NF_ACCEPT, NF_STOLEN, NF_QUEUE, NF_REPEAT };
const char *vname[] = { "NF_DROP", "NF_ACCEPT", "NF_STOLEN", "NF_QUEUE", "NF_REPEAT" };
// each entry returns its verdict for one destination port, NF_ACCEPT for all others
struct entry { int prio; const char *name; int port, verdict; } chain[] = {
    { -150, "mangle",   0,    NF_ACCEPT },
    {    0, "filter",   23,   NF_DROP },   // like: iptables -A INPUT -p tcp --dport 23 -j DROP
    {   10, "queue",    8080, NF_QUEUE },  // hand to a user-space program
    {   20, "tunnel",   4789, NF_STOLEN }, // this function takes the packet over
};

int nf_hook_slow(int port) {
    for (int i = 0; i < 4; i++) {
        int v = chain[i].port == port ? chain[i].verdict : NF_ACCEPT;
        printf("  %4d %-7s %s\\n", chain[i].prio, chain[i].name, vname[v]);
        if (v != NF_ACCEPT) return v;        // stop: later entries never run
    }
    return NF_ACCEPT;                        // everyone accepted: continue the path
}

int main(void) {
    int ports[] = { 22, 23, 8080, 4789 };
    for (int i = 0; i < 4; i++) {
        printf("port %d:\\n", ports[i]);
        printf("  => %s\\n", vname[nf_hook_slow(ports[i])]);
    }
    return 0;
}
`, note: 'A user-space MODEL of nf_hook_slow(). The chain is already sorted by priority; each entry gives its verdict for one port and NF_ACCEPT for the rest. Step the loop for port 23: filter returns NF_DROP and the function returns at once, so queue and tunnel never run. Compare port 22, which is accepted by all four and continues.' },
    internals: [
      '**The loop.** `nf_hook_slow()` in Linux 6.12 `net/netfilter/core.c` is a loop over the hook\'s entries with a switch on `verdict & NF_VERDICT_MASK`. NF_ACCEPT breaks out of the switch and the loop goes on. NF_DROP frees the skb and returns an error (-EPERM unless the verdict carries another errno). NF_QUEUE calls `nf_queue()`. NF_STOLEN returns without touching the skb. If every entry accepts, it returns 1, and the `NF_HOOK()` caller then runs the continuation function.',
      '**Queue and repeat.** With NF_QUEUE the packet waits in the kernel while a program reads it from an nfnetlink_queue socket and sends back a verdict; the walk then resumes after the queueing entry. If no program listens on the queue, the packet is dropped (unless the rule asked for "bypass"). NF_REPEAT means "call the same function again". A queue program may return it for a re-injected packet, but nf_hook_slow() does not expect it from a hook function (its switch has no case for it).',
      '**iptables targets.** Details (optional): iptables targets map to verdicts: `-j ACCEPT` → NF_ACCEPT, `-j DROP` → NF_DROP, `-j NFQUEUE` → NF_QUEUE. `-j REJECT` sends an ICMP or TCP RST reply and then returns NF_DROP. `NF_STOP` (5) is deprecated and kept only for compatibility.',
    ],
    experiments: [
      'Example 1: port 22 gets NF_ACCEPT from all four entries, so nf_hook_slow() returns NF_ACCEPT and the packet continues along its path.',
      'Example 2: port 23 gets NF_DROP from filter (priority 0). The loop returns at once: queue (10) and tunnel (20) do not even print a line.',
      'Example 3: port 4789 is accepted by mangle, filter and queue, then tunnel returns NF_STOLEN. The core stops and does not free the packet: the tunnel code now owns it.',
      'Add an entry `{ 5, "allow23", 23, NF_ACCEPT }` between filter and queue. Does port 23 get through now? Why not?',
    ],
    debug: {
      brief: 'A hand-written hook loop should drop telnet, but both ports print "accepted". Run it.',
      code: `#include <stdio.h>

// MODEL of nf_hook_slow() (see the lesson program), written by hand.
enum { NF_DROP, NF_ACCEPT };
struct entry { const char *name; int port, verdict; } chain[] = {
    { "filter", 23, NF_DROP },               // block telnet
    { "log",     0, NF_ACCEPT },
};

int nf_hook_slow(int port) {
    int verdict = NF_ACCEPT;
    for (int i = 0; i < 2; i++)
        verdict = chain[i].port == port ? chain[i].verdict : NF_ACCEPT;
    return verdict;
}

int main(void) {
    printf("port 22: %s\\n", nf_hook_slow(22) == NF_ACCEPT ? "accepted" : "dropped");
    printf("port 23: %s\\n", nf_hook_slow(23) == NF_ACCEPT ? "accepted" : "dropped");
    return 0;
}
`,
      hint: 'What happens to the DROP verdict when the loop goes on to the next entry?',
      rootCause: 'The loop keeps going after NF_DROP and overwrites `verdict` with each entry\'s answer, so the last entry\'s NF_ACCEPT wins. A DROP must end the walk.',
      fix: 'Stop at the first verdict that is not NF_ACCEPT: inside the loop, `int v = ...; if (v != NF_ACCEPT) return v;`, and return NF_ACCEPT after the loop.',
    },
    quiz: [
      { q: 'What is the numeric value of NF_ACCEPT?', options: ['1', '0', '2', '-1'], answer: 0, explain: 'NF_DROP is 0 and NF_ACCEPT is 1 (include/uapi/linux/netfilter.h).' },
      { q: 'Three functions are at a hook. The second returns NF_DROP. Does the third run?', options: ['No: any verdict other than NF_ACCEPT ends the walk', 'Yes: every function always runs', 'Only if its priority is higher', 'Only for TCP packets'], answer: 0, explain: 'nf_hook_slow() returns as soon as a verdict is not NF_ACCEPT.' },
      { q: 'A function returns NF_STOLEN. What does the netfilter core do with the packet?', options: ['Nothing more: the function now owns it', 'Frees it', 'Sends it to user space', 'Runs the hook again'], answer: 0, explain: 'NF_STOLEN tells the core the function took the skb; the core must not touch it.' },
      { q: 'Which verdict sends a packet to a user-space program for a decision?', options: ['NF_QUEUE (3)', 'NF_STOLEN (2)', 'NF_REPEAT (4)', 'NF_ACCEPT (1)'], answer: 0, explain: 'NF_QUEUE passes the packet to nfnetlink_queue; the program returns the verdict.' },
    ],
    practical: { task: 'What is the numeric value of NF_DROP?', accept: ['0', 'zero'], hint: 'It is the smallest verdict value.', explain: 'NF_DROP is 0 in include/uapi/linux/netfilter.h.' },
  }),
];
