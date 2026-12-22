import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-bfs split into 2 parts: the BFS visit order with a queue, then dist[] and parent[] for shortest paths.
// Both programs use the same 6-vertex graph (A-B A-C B-D C-E D-F E-F); neighbours are checked in order A..F.
export const parts: Lesson[] = [
  L({
    id: 'm7-bfs.1', title: 'BFS',
    summary: 'Breadth-first search visits a graph level by level from a start vertex, using a FIFO queue and a visited array.',
    prerequisites: ['m7-graph-rep', 'm7-queue'],
    intro: [
      "**BFS**, breadth-first search, explores a graph in rings around a start vertex, like ripples from a stone dropped in water. First the start, then all its neighbours, then all their not-yet-seen neighbours, and so on.",
      "A **queue (FIFO)** keeps the rings in order. Put the start in the queue. Then, while the queue is not empty, take the vertex at the front and add each of its not-yet-seen neighbours at the back. Every vertex of one ring is queued before any vertex of the next, so the queue hands them out ring by ring.",
      "A **visited array** prevents repeated work. **Mark a vertex the moment it is queued**, so it is queued at most once. Without it, a graph with a cycle would be explored forever.",
    ],
    terms: [
      { term: 'BFS', meaning: 'Breadth-first search: visit vertices in rings of increasing distance from the start.' },
      { term: 'Queue (FIFO)', meaning: 'First in, first out: dequeue from the head, enqueue at the tail.' },
      { term: 'Visited array', meaning: 'visited[v] = 1 once v has been discovered, so it is never queued again.' },
    ],
    lab: { id: 'graph', props: { algo: 'bfs' }, caption: 'Choose a start vertex and step. Each step shows the queue, which vertex is dequeued, and which neighbours are marked visited and queued.' },
    program: { code: `#include <stdio.h>

#define V 6   // A..F; neighbours are checked in the order A..F

// undirected graph: A-B A-C B-D C-E D-F E-F
int adj[V][V] = {
    {0, 1, 1, 0, 0, 0},   // A
    {1, 0, 0, 1, 0, 0},   // B
    {1, 0, 0, 0, 1, 0},   // C
    {0, 1, 0, 0, 0, 1},   // D
    {0, 0, 1, 0, 0, 1},   // E
    {0, 0, 0, 1, 1, 0},   // F
};
int visited[V];
int queue[V];             // each vertex is enqueued at most once

int main(void) {
    int head = 0, tail = 0;
    visited[0] = 1;                      // start at A: mark it when it is enqueued
    queue[tail++] = 0;
    while (head < tail) {
        int u = queue[head++];           // dequeue the oldest vertex
        for (int v = 0; v < V; v++)
            if (adj[u][v] && !visited[v]) {
                visited[v] = 1;          // mark at enqueue time
                queue[tail++] = v;
            }
        printf("visit %c  queue:", 'A' + u);
        for (int i = head; i < tail; i++)
            printf(" %c", 'A' + queue[i]);
        printf("\\n");
    }
    return 0;
}
`, note: 'The queue is the array queue[] with two indexes: head (next to dequeue) and tail (next free slot); queue[head..tail-1] is the waiting line, printed after each visit. Step the while loop: A queues B and C; B queues D; C queues E; D queues F. E finds F already marked, so it queues nothing.' },
    internals: [
      "**Enqueue.** Every vertex is enqueued at most once, so an array of V slots is enough and no wrap-around is needed. A general circular queue is in the queue lesson.",
      "**Mark.** Why mark at enqueue time? If a vertex is marked only when dequeued, two different vertices can both see it unmarked and both enqueue it. It is then processed twice, its neighbours are enqueued twice, and the queue can grow far beyond V entries.",
      "**Cost.** Every vertex is enqueued and dequeued once: O(V). With adjacency lists each list is scanned once when its vertex is dequeued, 2E entries in total: O(V + E). With the matrix used here, scanning a row costs V for every dequeued vertex: O(V²).",
      "**Reach.** BFS reaches exactly the vertices that have a path from the start. Vertices in another connected component are never queued.",
    ],
    experiments: [
      "Example 1: from A, the queue goes [A] → [B C] → [C D] → [D E] → [E F] → [F] → []. The visit order is A B C D E F: ring 0 (A), ring 1 (B C), ring 2 (D E), ring 3 (F).",
      "Example 2: when E is dequeued, its neighbours are C and F. Both are already marked (C was visited, F was queued by D), so nothing is added. Marking at enqueue time is what keeps F from entering the queue a second time.",
      "Example 3: if the edge D-F is removed, F is reached only through E. The visit order is still A B C D E F, but now E queues F instead of D.",
      "In the program, start from F instead (mark and queue 5). Predict the visit order (F D E B C A) before running.",
      "In the lab, use the disconnected preset. Which vertices never enter the queue?",
    ],
    debug: {
      brief: "This BFS prints some vertices more than once. The graph has only 5 vertices, but the visit order line is longer than 5. Step it and watch the queue.",
      code: `#include <stdio.h>

#define V 5   // A..E

// A-B A-C B-D C-D D-E
int adj[V][V] = {
    {0, 1, 1, 0, 0},
    {1, 0, 0, 1, 0},
    {1, 0, 0, 1, 0},
    {0, 1, 1, 0, 1},
    {0, 0, 0, 1, 0},
};
int visited[V];
int queue[32];

int main(void) {
    int head = 0, tail = 0;
    queue[tail++] = 0;                // start at A
    printf("visit order:");
    while (head < tail) {
        int u = queue[head++];
        visited[u] = 1;
        printf(" %c", 'A' + u);
        for (int v = 0; v < V; v++)
            if (adj[u][v] && !visited[v])
                queue[tail++] = v;
    }
    printf("\\n");
    return 0;
}
`,
      hint: "When B and C are processed, is D already marked? Who puts D into the queue, and how many times?",
      rootCause: "visited[u] is set only when u is DEQUEUED. B enqueues D, then C also sees D unvisited and enqueues it again. D is processed twice, and each copy enqueues E, so the order is A B C D D E E. On larger graphs the duplicates multiply and an array queue can overflow.",
      fix: "Mark a vertex when it is ENQUEUED: visited[start] = 1 before the loop, and inside the loop `if (adj[u][v] && !visited[v]) { visited[v] = 1; queue[tail++] = v; }`. Then every vertex enters the queue once and V slots are enough.",
    },
    quiz: [
      { q: 'BFS from A. The inner loop checks neighbours in alphabetical order. What does it print?', code: `#include <stdio.h>
int adj[5][5] = {
    {0, 0, 1, 1, 0},   // A: C D
    {0, 0, 0, 0, 1},   // B: E
    {1, 0, 0, 0, 1},   // C: A E
    {1, 0, 0, 0, 0},   // D: A
    {0, 1, 1, 0, 0},   // E: B C
};
int visited[5], q[5];
int main(void) {
    int head = 0, tail = 0;
    visited[0] = 1; q[tail++] = 0;
    while (head < tail) {
        int u = q[head++];
        printf("%c", 'A' + u);
        for (int v = 0; v < 5; v++)
            if (adj[u][v] && !visited[v]) { visited[v] = 1; q[tail++] = v; }
    }
    printf("\\n");
    return 0;
}
`, options: ['ACDEB', 'ACEBD', 'ABCDE', 'ACDBE'], answer: 0, explain: "A's neighbours C and D are queued. C then queues E, D adds nothing new, and E queues B. Ring by ring: A | C D | E | B." },
      { q: 'If visited is set when a vertex is enqueued, what is the largest number of entries the queue array ever needs?', options: ['V', 'E', '2E', 'V²'], answer: 0, explain: 'Each vertex is enqueued at most once, so V slots are always enough.' },
      { q: 'With adjacency lists, what is the running time of BFS?', options: ['O(V + E)', 'O(V²)', 'O(E log V)', 'O(V × E)'], answer: 0, explain: 'Each vertex is enqueued once and each adjacency list is scanned once. With an adjacency matrix it would be O(V²).' },
      { q: 'A graph has edges A-B, B-C and D-E. BFS starts at A. Which vertices are visited?', options: ['A, B and C', 'All five', 'A and B only', 'A only'], answer: 0, explain: 'BFS reaches only vertices with a path from the start. D and E are in another component.' },
    ],
    practical: { task: 'Run the program. What does the queue hold right after C is visited? (Type the letters separated by spaces.)', accept: ['d e', 'de'], hint: 'The line that starts with "visit C".', explain: 'B had queued D; C adds E. So the queue is D E.' },
  }),

  L({
    id: 'm7-bfs.2', title: 'Unweighted distance',
    summary: 'BFS records dist[v] = dist[u] + 1 and parent[v] = u. Together they give the shortest path in number of edges.',
    prerequisites: ['m7-bfs.1'],
    intro: [
      "BFS visits ring by ring, so **the ring a vertex is in is its distance from the start**: the fewest edges on any path to it. BFS records it as **dist[v]** while it runs. When u discovers v, v is one edge further than u: `dist[v] = dist[u] + 1`.",
      "BFS also records **parent[v]** = u, the vertex that discovered v. Following parent[] back from any vertex leads to the start along a shortest path, in reverse. The edges parent[v]-v together form the **BFS tree**.",
      "These distances count edges only. They are the shortest paths when every edge counts the same (an unweighted graph): the **hop count** in a network, or the fewest moves in a puzzle. When edges have different costs, the path with the fewest edges is not always the cheapest; that needs Dijkstra's algorithm, a later lesson.",
    ],
    terms: [
      { term: 'dist[v]', meaning: 'Number of edges on the shortest path from the start to v (-1 = not reached).' },
      { term: 'parent[v]', meaning: 'The vertex from which BFS discovered v; -1 for the start and for unreached vertices.' },
      { term: 'BFS tree', meaning: 'The edges parent[v]-v. It holds a shortest path from the start to every reachable vertex.' },
      { term: 'Hop count', meaning: 'The number of links a packet crosses: a shortest path in an unweighted graph.' },
    ],
    program: { code: `#include <stdio.h>

#define V 6   // A..F; neighbours are checked in the order A..F

// undirected graph: A-B A-C B-D C-E D-F E-F
int adj[V][V] = {
    {0, 1, 1, 0, 0, 0},   // A
    {1, 0, 0, 1, 0, 0},   // B
    {1, 0, 0, 0, 1, 0},   // C
    {0, 1, 0, 0, 0, 1},   // D
    {0, 0, 1, 0, 0, 1},   // E
    {0, 0, 0, 1, 1, 0},   // F
};
int queue[V], dist[V], parent[V];   // dist -1 = not reached yet (doubles as "visited")

int main(void) {
    int head = 0, tail = 0;
    for (int i = 0; i < V; i++) { dist[i] = -1; parent[i] = -1; }
    dist[0] = 0;                         // start at A
    queue[tail++] = 0;
    while (head < tail) {
        int u = queue[head++];
        for (int v = 0; v < V; v++)
            if (adj[u][v] && dist[v] == -1) {
                dist[v] = dist[u] + 1;   // one edge further than u
                parent[v] = u;           // remember how we reached v
                queue[tail++] = v;
            }
    }
    for (int i = 0; i < V; i++)
        printf("%c: dist %d parent %c\\n", 'A' + i, dist[i], parent[i] < 0 ? '-' : 'A' + parent[i]);
    int path[V], n = 0;
    for (int x = 5; x != -1; x = parent[x])   // walk back from F to A
        path[n++] = x;
    printf("shortest path A->F:");
    while (n > 0)
        printf(" %c", 'A' + path[--n]);      // reverse = forward order
    printf("\\n");
    return 0;
}
`, note: 'dist[v] == -1 means "not reached yet", so it also does the job of visited[]: dist is set when v is enqueued. Step the loop and watch dist[] and parent[] fill in. At the end the path is read from parent[] backwards (F D B A) into path[], and printed from the end of path[] so it comes out forwards.' },
    internals: [
      "**Discover.** The queue holds vertices in non-decreasing order of dist, never more than two consecutive values at once. When v is first discovered from u, every vertex closer to the start has already been dequeued, so no shorter route to v can appear later. That is why the distances are shortest.",
      "**Tie-break.** When a vertex has two shortest routes, the neighbour order decides which one parent[] records. F is at distance 3 via both D and E; D is dequeued first, so parent[F] = D.",
      "**Unreached.** Unreached vertices keep dist = -1 and parent = -1. After BFS, dist[v] == -1 means \"no path from the start\".",
      "**Rebuild.** The path is rebuilt backwards: from the target, follow parent[] until -1. The vertices come out in reverse, so the program stores them in path[] and prints that array from the end. Recursion (print the parent's path first, then the vertex) is the other common way.",
    ],
    experiments: [
      "Example 1: A is the start, so dist[A] = 0. A discovers B and C: dist 1, parent A. B discovers D and C discovers E: dist 2. D discovers F: dist 3, parent D.",
      "Example 2: following parent[] from F gives F → D → B → A. Reversed, the shortest path is A B D F: 3 edges, matching dist[F] = 3.",
      "Example 3: weights are ignored. With edges A-B (cost 10), A-C (cost 1) and C-B (cost 1), BFS from A gives dist[B] = 1 via the direct edge A-B, even though A-C-B costs only 2.",
      "In the program, add the edge B-E (set adj[1][4] and adj[4][1] to 1). Predict whether dist[F] and the printed path change (dist stays 3; the path stays A B D F, because D is dequeued before E).",
      "Change the target from 5 to 4 and predict the printed path (A C E).",
    ],
    debug: {
      brief: "BFS from A should give D and E distance 2 and F distance 3. This program prints 3 for E and 4 for F. Step it and compare level with the ring of each dequeued vertex.",
      code: `#include <stdio.h>

#define V 6   // A..F

// undirected graph: A-B A-C B-D C-E D-F E-F
int adj[V][V] = {
    {0, 1, 1, 0, 0, 0},   // A
    {1, 0, 0, 1, 0, 0},   // B
    {1, 0, 0, 0, 1, 0},   // C
    {0, 1, 0, 0, 0, 1},   // D
    {0, 0, 1, 0, 0, 1},   // E
    {0, 0, 0, 1, 1, 0},   // F
};
int queue[V], visited[V], dist[V];

int main(void) {
    int head = 0, tail = 0, level = 0;
    visited[0] = 1;
    queue[tail++] = 0;
    while (head < tail) {
        int u = queue[head++];
        level++;                         // one step further from A
        for (int v = 0; v < V; v++)
            if (adj[u][v] && !visited[v]) {
                visited[v] = 1;
                dist[v] = level;
                queue[tail++] = v;
            }
    }
    for (int i = 0; i < V; i++)
        printf("%c: dist %d\\n", 'A' + i, dist[i]);
    return 0;
}
`,
      hint: "What does level count: rings, or dequeued vertices?",
      rootCause: "level is increased once per DEQUEUED vertex, not once per ring. B and C are both at distance 1, but C is dequeued after B, so level is already 3 when C discovers E, and 4 when D discovers F. A vertex's distance depends on the vertex that discovered it, not on how many vertices were processed before.",
      fix: "Drop level and write dist[v] = dist[u] + 1; (with dist[0] = 0 for the start).",
    },
    quiz: [
      { q: 'BFS from A with dist[]. What does it print?', code: `#include <stdio.h>
int adj[5][5] = {
    {0, 0, 1, 1, 0},   // A: C D
    {0, 0, 0, 0, 1},   // B: E
    {1, 0, 0, 0, 1},   // C: A E
    {1, 0, 0, 0, 0},   // D: A
    {0, 1, 1, 0, 0},   // E: B C
};
int dist[5] = {-1, -1, -1, -1, -1}, q[5];
int main(void) {
    int head = 0, tail = 0;
    dist[0] = 0; q[tail++] = 0;
    while (head < tail) {
        int u = q[head++];
        for (int v = 0; v < 5; v++)
            if (adj[u][v] && dist[v] == -1) { dist[v] = dist[u] + 1; q[tail++] = v; }
    }
    printf("%d\\n", dist[1]);
    return 0;
}
`, options: ['3', '2', '4', '-1'], answer: 0, explain: 'A has dist 0; C and D get 1; E (discovered by C) gets 2; B (discovered by E) gets 3.' },
      { q: 'A graph has weighted edges: A-B costs 10, A-C costs 1, C-B costs 1. BFS from A gives B which distance and which path?', options: ['1 edge, path A-B (cost 10): BFS counts edges, not weights', '2 edges, path A-C-B (cost 2)', 'Cost 2, because BFS always finds the cheapest path', 'BFS cannot run on this graph'], answer: 0, explain: 'BFS minimises the NUMBER of edges. The direct edge A-B is 1 hop even though its cost is 10. For costs you need Dijkstra.' },
      { q: 'parent[] after a BFS from A is: B->A, C->A, D->B, E->C, F->D. Which path does it give from A to F?', options: ['A B D F', 'A C E F', 'F D B A, and that is the order to use', 'It cannot be known from parent[]'], answer: 0, explain: 'Follow parents from F: F -> D -> B -> A, then reverse it: A B D F.' },
      { q: 'After BFS, dist[v] is still -1. What does that mean?', options: ['There is no path from the start to v', 'v is the start vertex', 'v is at distance 1', 'v was visited twice'], answer: 0, explain: 'dist is set when a vertex is discovered. -1 means BFS never reached v: it is in another component.' },
    ],
    practical: { task: 'Run the program. What shortest path from A to F does it print? (Type the letters separated by spaces.)', accept: ['a b d f', 'abdf', 'a-b-d-f', 'a->b->d->f'], hint: 'The last output line.', explain: 'F was discovered from D, D from B, B from A. Reversing F D B A gives A B D F: 3 edges, matching dist[F] = 3.' },
  }),
];
