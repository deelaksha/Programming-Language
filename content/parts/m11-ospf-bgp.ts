import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 11, status: 'ready' });

// m11-ospf-bgp split into 2 one-idea lessons: OSPF (Dijkstra SPF over a fixed topology) and BGP (best-path
// selection over fixed paths). Both programs are simulated models: no routing daemon runs.
export const parts: Lesson[] = [
  L({
    id: 'm11-ospf-bgp.1', title: 'OSPF: link state and shortest paths',
    summary: 'OSPF routers flood descriptions of their links to each other. Each router then runs Dijkstra over the same map to find its next hops.',
    prerequisites: ['m11-lpm', 'm7-dijkstra'],
    intro: [
      'Typing static routes into hundreds of routers does not scale, and static routes do not react when a link fails. A **routing protocol** lets routers tell each other what they can reach and recompute routes on their own. **OSPF** (Open Shortest Path First, version 2 for IPv4 in RFC 2328) is the classic protocol for the inside of one organization.',
      'OSPF is a **link-state** protocol: every router gets the same map. Neighbouring routers first find each other with Hello packets. Each router then describes its own links and their **costs** in a **link-state advertisement** (LSA) and floods it to every router in its **area**. Every router ends up with the same **link-state database** (LSDB).',
      'Each router then runs **Dijkstra\'s shortest-path algorithm** (from m7-dijkstra) over the LSDB, with itself as the source. OSPF calls this **SPF**. For every other router it gives the lowest total cost and the **next hop**: the neighbour where the cheapest path starts. **Only the next hop goes into the routing table.**',
      'The program is R1\'s view of a five-router network. It runs Dijkstra over a fixed cost table and prints each destination\'s cost and next hop. When two paths cost the same, it keeps the one it found first.',
    ],
    terms: [
      { term: 'Routing protocol', meaning: 'A protocol routers use to exchange what they can reach and build their routing tables automatically.' },
      { term: 'OSPF', meaning: 'Open Shortest Path First: a link-state routing protocol for use inside one organization. OSPFv2 (RFC 2328) runs directly over IP as protocol 89.' },
      { term: 'Cost', meaning: 'A number an administrator gives each OSPF link. Lower is better. Often reference bandwidth ÷ link bandwidth.' },
      { term: 'LSA / LSDB', meaning: 'Link-state advertisement: one router\'s description of its links / link-state database: all the LSAs of an area.' },
      { term: 'Area', meaning: 'A group of OSPF routers that share one LSDB.' },
      { term: 'SPF', meaning: 'Shortest path first: OSPF\'s name for running Dijkstra over the LSDB.' },
      { term: 'Next hop', meaning: 'The neighbouring router a packet is handed to first on its way to a destination.' },
    ],
    lab: { id: 'graph', props: { algo: 'dijkstra' }, caption: 'Read the graph as OSPF routers and link costs. Pick a source router and step through SPF: the finalized distances are the route costs, and the first edge of each shortest path is the next hop that router installs.' },
    program: { note: 'cost[i][j] is the LSDB: the cost of the link between router i+1 and router j+1 (0 = no link). Each round finalizes the closest unfinished router (on a tie, the lowest-numbered one) and tries every link out of it. hop[] records the first hop: a router reached directly from R1 is its own next hop; anything reached through u inherits u\'s next hop. R4 can be reached for cost 4 through R2 or through R3; R2 is finalized first, and the strict < keeps that path.', code: String.raw`#include <stdio.h>

#define N 5
// OSPF link costs between routers R1..R5 (0 = no link); R1 runs SPF
int cost[N][N] = {
    {0, 1, 2, 0, 0},     // R1: R2 cost 1, R3 cost 2
    {1, 0, 0, 3, 0},     // R2: R1, R4 cost 3
    {2, 0, 0, 2, 5},     // R3: R1, R4 cost 2, R5 cost 5
    {0, 3, 2, 0, 1},     // R4: R2, R3, R5 cost 1
    {0, 0, 5, 1, 0},     // R5: R3, R4
};

int main(void) {
    int dist[N], done[N] = {0}, hop[N];
    for (int i = 0; i < N; i++) { dist[i] = 1000; hop[i] = -1; }
    dist[0] = 0;
    for (int k = 0; k < N; k++) {
        int u = -1;                       // closest unfinished router; tie: lowest number
        for (int i = 0; i < N; i++)
            if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
        done[u] = 1;
        for (int v = 0; v < N; v++)       // only a strictly shorter path replaces the old one
            if (cost[u][v] && dist[u] + cost[u][v] < dist[v]) {
                dist[v] = dist[u] + cost[u][v];
                hop[v] = (u == 0) ? v : hop[u];
            }
    }
    for (int i = 1; i < N; i++) printf("R%d: cost %d, next hop R%d\n", i + 1, dist[i], hop[i] + 1);
    return 0;
}
` },
    internals: [
      '**Compute.** Every router runs SPF on its own copy of the same LSDB, so their results agree and packets do not loop. Only the next hop is installed in the routing table. The rest of the path is each later router\'s decision, made from the same map.',
      '**Converge.** When a link fails, the routers at each end flood new LSAs, and every router in the area reruns SPF. The time until all routers agree again is **convergence**. With tuned timers it is usually well under a second.',
      '**ECMP.** Real OSPF does not throw away equal-cost paths. RFC 2328 (section 16.1) keeps every next hop whose path ties for the lowest cost, and the router spreads traffic over them (**ECMP**, equal-cost multipath). In the program, both R4 and R5 have two equal-cost paths, one via R2 and one via R3.',
      '**Timers and areas.** Hello and dead intervals default to 10 s and 40 s on broadcast links. Routers on a shared segment elect a designated router to reduce flooding. Large networks are split into areas around a backbone, area 0.',
    ],
    experiments: [
      'Example 1: R1 reaches R3 directly for cost 2, so R3\'s next hop is R3 itself. R2 (cost 1) is also a direct neighbour, so its next hop is R2.',
      'Example 2: R4 can be reached via R2 (1 + 3 = 4) or via R3 (2 + 2 = 4). R2 is finalized first (distance 1) and sets R4 to 4 with next hop R2. The later offer from R3, also 4, is not strictly smaller, so the program prints `R4: cost 4, next hop R2`. Real OSPF would install both next hops.',
      'Example 3: R5 is first reached directly through R3 for 2 + 5 = 7. When R4 is finalized at cost 4, the link R4–R5 (cost 1) offers 5 < 7. R5 becomes cost 5 and inherits R4\'s next hop, R2.',
      'Change the R3–R4 cost to 1 in both directions (cost[2][3] and cost[3][2]). Which next hop does R4 get now, and why does R5 change too?',
      'In the lab, step Dijkstra from different sources. Is the path from A to D the same as the path from D to A on an undirected graph?',
    ],
    debug: {
      brief: 'This version of the program prints `R5: cost 5, next hop R4`. But R4 is not connected to R1, so R1 cannot hand a packet to R4. Find the line that records the next hop.',
      code: String.raw`#include <stdio.h>

#define N 5
// OSPF link costs between routers R1..R5 (0 = no link); R1 runs SPF
int cost[N][N] = {
    {0, 1, 2, 0, 0},     // R1: R2 cost 1, R3 cost 2
    {1, 0, 0, 3, 0},     // R2: R1, R4 cost 3
    {2, 0, 0, 2, 5},     // R3: R1, R4 cost 2, R5 cost 5
    {0, 3, 2, 0, 1},     // R4: R2, R3, R5 cost 1
    {0, 0, 5, 1, 0},     // R5: R3, R4
};

int main(void) {
    int dist[N], done[N] = {0}, hop[N];
    for (int i = 0; i < N; i++) { dist[i] = 1000; hop[i] = -1; }
    dist[0] = 0;
    for (int k = 0; k < N; k++) {
        int u = -1;                       // closest unfinished router; tie: lowest number
        for (int i = 0; i < N; i++)
            if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
        done[u] = 1;
        for (int v = 0; v < N; v++)       // only a strictly shorter path replaces the old one
            if (cost[u][v] && dist[u] + cost[u][v] < dist[v]) {
                dist[v] = dist[u] + cost[u][v];
                hop[v] = (u == 0) ? v : u;
            }
    }
    for (int i = 1; i < N; i++) printf("R%d: cost %d, next hop R%d\n", i + 1, dist[i], hop[i] + 1);
    return 0;
}
`,
      hint: 'For a router reached through u, what should be copied: u itself, or u\'s next hop?',
      rootCause: 'hop[v] = u records the router just before v on the path, not the first hop out of R1. For one- and two-hop paths that happens to look right (R4 is reached through R2, a neighbour of R1), but R5 is reached through R4, which is two hops away. The next hop must be inherited along the path.',
      fix: 'hop[v] = (u == 0) ? v : hop[u]; then R5\'s next hop is R2, the same as R4\'s.',
    },
    quiz: [
      { q: 'Which algorithm does every OSPF router run over its link-state database?', options: ['Dijkstra', 'Bellman-Ford', 'Kruskal', 'Breadth-first search'], answer: 0, explain: 'OSPF = Open Shortest Path First: Dijkstra\'s shortest-path algorithm with the router itself as the source.' },
      { q: 'In the program, what does R1 install as the next hop for R5?', options: ['R2', 'R4', 'R3', 'R5'], answer: 0, explain: 'The cheapest path is R1–R2–R4–R5 (1 + 3 + 1 = 5), and its first hop is R2. R4 is on the path but is not R1\'s neighbour.' },
      { q: 'Paths R1–R2–R4 and R1–R3–R4 both cost 4. What does real OSPF (RFC 2328) do?', options: ['Keeps both next hops and spreads traffic over them (ECMP)', 'Keeps only the path through the lower-numbered router', 'Drops both and reports a loop', 'Keeps the path with fewer hops'], answer: 0, explain: 'OSPF keeps all next hops whose paths tie for the lowest cost. The program keeps only one so that its output is a single line per router.' },
      { q: 'How are OSPFv2 packets carried?', options: ['Directly over IP, protocol number 89', 'Over TCP port 179', 'Over UDP port 520', 'Inside Ethernet frames with no IP header'], answer: 0, explain: 'OSPF uses its own IP protocol number, 89. TCP 179 is BGP; UDP 520 is RIP.' },
    ],
    practical: { task: 'Change the R3–R4 link cost from 2 to 1 (both cost[2][3] and cost[3][2]) and run. Which router is now R4\'s next hop? Type its name.', accept: ['r3'], hint: 'R1–R3–R4 now costs 2 + 1. Compare with R1–R2–R4.', explain: 'R1–R3–R4 costs 3, less than 4 via R2, so R4\'s next hop becomes R3; R5 (through R4, cost 4) follows it to R3.' },
  }),

  L({
    id: 'm11-ospf-bgp.2', title: 'BGP: choosing the best path',
    summary: 'BGP routers exchange paths to each prefix between networks. For each prefix they pick one best path by a fixed order of tie-breakers, local policy first.',
    prerequisites: ['m11-ospf-bgp.1'],
    intro: [
      'OSPF works inside one organization, where every router may see the whole map. Between organizations no one shares their map. **BGP** (Border Gateway Protocol, version 4, RFC 4271) connects networks, each an **autonomous system** (AS): a network run under one routing policy, with its own AS number. Two BGP routers (**peers**) talk over a TCP connection to port 179.',
      'A BGP router announces **prefixes** together with **path attributes**. The most important is **AS_PATH**, the list of ASes the announcement has passed through. A router that sees its own AS number in an AS_PATH rejects the route: the announcement has looped. BGP between different ASes is **eBGP**; BGP between routers of the same AS is **iBGP**.',
      'A router may hear several paths to the same prefix. It keeps them all and picks one **best path** by comparing attributes in a fixed order. The program uses: highest **LOCAL_PREF**, shortest AS_PATH, lowest **ORIGIN**, lowest **MED** (only between paths from the same neighbouring AS), eBGP over iBGP, lowest IGP cost to the next hop, lowest **router ID**. **The first attribute that differs decides.**',
      'Policy comes first. The router\'s own administrator sets LOCAL_PREF, so an operator can prefer one provider whatever the path lengths are. The program compares four paths to 203.0.113.0/24 and prints which step decided each comparison.',
    ],
    terms: [
      { term: 'BGP', meaning: 'Border Gateway Protocol: a path-vector protocol that exchanges prefixes with path attributes over TCP port 179 (BGP-4, RFC 4271).' },
      { term: 'Autonomous system (AS)', meaning: 'A network under one routing policy, identified by an AS number. 64496–64511 are reserved for documentation.' },
      { term: 'eBGP / iBGP', meaning: 'BGP between routers of different ASes / of the same AS.' },
      { term: 'AS_PATH', meaning: 'The list of ASes an announcement has passed through. Shorter is preferred; one\'s own AS in it means a loop.' },
      { term: 'LOCAL_PREF', meaning: 'Local preference: a number set by policy inside one AS. Higher wins. It is not sent to eBGP peers.' },
      { term: 'ORIGIN', meaning: 'How the prefix entered BGP: IGP (0), EGP (1) or INCOMPLETE (2). Lower wins.' },
      { term: 'MED', meaning: 'Multi-exit discriminator: a hint from a neighbouring AS about which of its links to use. Lower wins.' },
      { term: 'Router ID', meaning: 'A 32-bit number identifying a BGP router (RFC 4271 calls it the BGP Identifier).' },
    ],
    program: { note: 'Each path is one struct; the fields follow the decision order. better() returns at the first attribute that differs and reports its name. R2 beats R1 on AS_PATH length (2 < 3). R2 and R3 both come from AS 64502, so their MEDs are compared and R3 (20) wins. R4 has a lower IGP cost, but it is iBGP, and the eBGP step comes before IGP cost, so R3 stays best.', code: String.raw`#include <stdio.h>

// Four paths to 203.0.113.0/24 (example values; AS numbers from the documentation range)
struct path { const char *peer; int lp, aslen, origin, nbr_as, med, ebgp, igp, rid; };
struct path p[4] = {
    {"R1", 100, 3, 0, 64501,  0, 1, 10, 1},
    {"R2", 100, 2, 0, 64502, 50, 1, 10, 2},
    {"R3", 100, 2, 0, 64502, 20, 1, 10, 3},
    {"R4", 100, 2, 0, 64503,  0, 0,  5, 4},
};

// 1 if path a beats path b; *why names the step that decided
int better(struct path *a, struct path *b, const char **why) {
    if (a->lp != b->lp)         { *why = "LOCAL_PREF";     return a->lp > b->lp; }
    if (a->aslen != b->aslen)   { *why = "AS_PATH length"; return a->aslen < b->aslen; }
    if (a->origin != b->origin) { *why = "ORIGIN";         return a->origin < b->origin; }
    if (a->nbr_as == b->nbr_as && a->med != b->med) { *why = "MED"; return a->med < b->med; }
    if (a->ebgp != b->ebgp)     { *why = "eBGP over iBGP"; return a->ebgp; }
    if (a->igp != b->igp)       { *why = "IGP cost";       return a->igp < b->igp; }
    *why = "router ID";                                    return a->rid < b->rid;
}

int main(void) {
    int best = 0;
    const char *why;
    for (int i = 1; i < 4; i++) {
        int w = better(&p[i], &p[best], &why) ? i : best;
        printf("%s vs %s: %s wins on %s\n", p[i].peer, p[best].peer, p[w].peer, why);
        best = w;
    }
    printf("best path: via %s\n", p[best].peer);
    return 0;
}
` },
    internals: [
      '**Decide.** RFC 4271 section 9.1 describes the decision. LOCAL_PREF gives the "degree of preference" (section 9.1.1). Ties are broken by section 9.1.2.2 in this order: a) fewest ASes in the AS_PATH, b) lowest ORIGIN, c) lowest MED among routes from the same neighbouring AS, d) eBGP-learned over iBGP-learned, e) lowest interior (IGP) cost to the next hop, f) lowest BGP Identifier, g) lowest peer address. The program implements steps a–f.',
      '**Extend.** Implementations add steps of their own. **Weight** is a Cisco extension (FRR offers it too): a number local to one router, checked before LOCAL_PREF and never sent to peers. It is not in RFC 4271.',
      '**MED groups.** The RFC removes MED losers per neighbouring AS as a group, while the program compares paths in pairs. Because MED is compared only within one AS, pairwise results can depend on the order of comparison. Implementations offer a "deterministic MED" option that groups paths by AS first.',
      '**iBGP.** An iBGP router does not pass routes learned from one iBGP peer to another (to prevent loops inside an AS), so iBGP needs a full mesh or **route reflectors**. Large data centres (RFC 7938) run eBGP on every link instead.',
      '**SONiC.** SONiC runs **FRR** (bgpd, ospfd, zebra). The routes zebra selects are written to the APPL_DB and from there programmed into the switch ASIC.',
    ],
    experiments: [
      'Example 1: R1 (AS_PATH length 3) against R2 (length 2). LOCAL_PREF is 100 for both, so AS_PATH length decides and R2 wins. The program prints `R2 vs R1: R2 wins on AS_PATH length`.',
      'Example 2: R2 and R3 both come from AS 64502 and tie on LOCAL_PREF, AS_PATH length and ORIGIN. So their MEDs are compared: 20 < 50, and R3 wins on MED.',
      'Example 3: R4 has IGP cost 5, lower than R3\'s 10, but R4 was learned over iBGP. The eBGP-over-iBGP step comes first, so R3 wins before IGP cost is even looked at.',
      'Set R4\'s LOCAL_PREF to 200. At which comparison is it decided, and which path is best?',
      'Change R3\'s neighbour AS to 64504, so R2 and R3 come from different ASes. Is MED still compared? Which step now decides R3 vs R2?',
    ],
    debug: {
      brief: 'A company wants all traffic to leave through ISP-A and sets LOCAL_PREF 200 on its routes (100 on ISP-B). The program still prints `best: ISP-B (backup)`. Read the comparison order.',
      code: String.raw`#include <stdio.h>

const char *peer[2] = {"ISP-A (primary)", "ISP-B (backup)"};
int local_pref[2] = {200, 100};          // policy: prefer ISP-A
int as_path_len[2] = {4, 2};

int better(int a, int b) {
    if (as_path_len[a] != as_path_len[b]) return as_path_len[a] < as_path_len[b];
    if (local_pref[a] != local_pref[b]) return local_pref[a] > local_pref[b];
    return a < b;
}

int main(void) {
    int best = better(1, 0) ? 1 : 0;
    printf("best: %s\n", peer[best]);
    return 0;
}
`,
      hint: 'Which attribute does better() compare first?',
      rootCause: 'The code compares AS_PATH length before LOCAL_PREF. ISP-B\'s path is shorter (2 vs 4), so it wins before local preference is ever looked at. In BGP, LOCAL_PREF (local policy) is evaluated before AS_PATH length precisely so operators can override path length.',
      fix: 'Compare LOCAL_PREF first, then AS_PATH length: swap the two if statements. ISP-A then wins on LOCAL_PREF.',
    },
    quiz: [
      { q: 'Two paths: LOCAL_PREF 100 with AS_PATH length 1, and LOCAL_PREF 150 with AS_PATH length 5. Which wins?', options: ['The second: LOCAL_PREF is compared first', 'The first: it has the shorter AS_PATH', 'Neither: the router uses both equally', 'It depends on MED'], answer: 0, explain: 'LOCAL_PREF is compared before AS_PATH length, so 150 beats 100 and path length is never looked at.' },
      { q: 'A BGP router receives a path whose AS_PATH contains its own AS number. What does it do?', options: ['Rejects it as a loop', 'Prefers it', 'Lowers its LOCAL_PREF', 'Forwards it to iBGP peers only'], answer: 0, explain: 'Its own AS in the path means the announcement has already passed through this AS.' },
      { q: 'Two eBGP paths tie on LOCAL_PREF, AS_PATH length and ORIGIN. One comes from AS 64501 with MED 50, the other from AS 64502 with MED 10. Under RFC 4271\'s rules, what decides?', options: ['A later step (IGP cost, then router ID): MED is not compared between different neighbouring ASes', 'MED: the AS 64502 path wins with 10', 'MED: the AS 64501 path wins with 50', 'AS number: the lower AS wins'], answer: 0, explain: 'MED is only comparable between routes from the same neighbouring AS (section 9.1.2.2 c), so the decision falls through to the later steps.' },
      { q: 'Which transport does BGP use?', options: ['TCP port 179', 'UDP port 179', 'IP protocol 89', 'ICMP'], answer: 0, explain: 'BGP sessions run over TCP port 179. IP protocol 89 is OSPF.' },
    ],
    practical: { task: 'In the program, change R4\'s LOCAL_PREF (the 100 in its row) to 200 and run. Through which peer is the best path now? Type its name.', accept: ['r4'], hint: 'LOCAL_PREF is the first step of better().', explain: 'R4 vs R3 is decided at once on LOCAL_PREF (200 > 100), so R4 is best. Its iBGP status no longer matters.' },
  }),
];
