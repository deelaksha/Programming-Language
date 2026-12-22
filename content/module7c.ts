import { Lesson } from '../lib/lesson-types';

// Module 7, part C: graphs, union-find, bitsets and Bloom filters.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

export const module7c: Lesson[] = [
  L({
    id: 'm7-graph-rep', title: 'Graphs and how to store them: adjacency matrix and adjacency lists',
    summary: 'A graph is vertices joined by edges. Store it as an adjacency matrix (V² cells, O(1) edge test) or as adjacency lists (V + E entries, fast walk over neighbours).',
    prerequisites: ['m3-arrays', 'm7-complexity'],
    intro: [
      "A **graph** is a set of vertices joined by **edges**. Each **vertex** (also called a **node**) is one object; think of towns on a map, with roads as edges. Lists and trees are special graphs. A general graph lets any vertex connect to any other, so it can loop back to where you started: routers and links, web pages and hyperlinks, tasks and their prerequisites.",
      "An edge is **undirected** (A-B works both ways, like an Ethernet cable) or **directed** (A->B only, like \"A must finish before B\"). In a **weighted graph** every edge carries a number: a cost, a distance or a delay. The **degree** of a vertex is the number of edges touching it; a directed graph separates the **out-degree** (edges leaving) from the **in-degree** (edges arriving).",
      "A **path** is a chain of vertices, each joined to the next by an edge. A **cycle** is a path that returns to its start without reusing an edge. An undirected graph is **connected** when every vertex can reach every other. Otherwise it splits into islands with no edge between them; each island is a **connected component**.",
      "To store a graph, number the vertices 0..V-1 (A=0, B=1, ...). An **adjacency matrix** is a V x V array: `mat[u][v]` is 1 (or the weight) when edge u-v exists. An **adjacency list** keeps, for each vertex, only its neighbours. **Matrix: V² cells, O(1) edge test. Lists: V + E entries, O(degree(u)) to visit u's neighbours**, but testing one edge means scanning u's list. Most real graphs are **sparse**, with E far below V²; a **dense** graph comes close to V². A network of 10,000 routers with 4 links each has 20,000 edges; a matrix would need 100,000,000 cells.",
    ],
    terms: [
      { term: 'Vertex (node)', meaning: 'One object in the graph, numbered 0..V-1 in code. V is the number of vertices.' },
      { term: 'Edge', meaning: 'A connection between two vertices. E is the number of edges.' },
      { term: 'Directed / undirected', meaning: 'A directed edge u->v goes one way; an undirected edge u-v goes both ways.' },
      { term: 'Weighted graph', meaning: 'Every edge carries a number (cost, distance, delay).' },
      { term: 'Degree', meaning: 'Number of edges touching a vertex. Directed graphs have in-degree and out-degree.' },
      { term: 'Path / cycle', meaning: 'A chain of edges; a cycle is a path that comes back to its start.' },
      { term: 'Connected component', meaning: 'A largest group of vertices that can all reach each other.' },
      { term: 'Adjacency matrix', meaning: 'V x V array: cell [u][v] says whether (or how heavily) u connects to v.' },
      { term: 'Adjacency list', meaning: 'For each vertex, a list of its neighbours only.' },
      { term: 'Sparse / dense', meaning: 'Sparse: far fewer edges than V². Dense: close to V² edges.' },
    ],
    lab: { id: 'graph', props: { algo: 'rep' }, caption: 'Click an edge to add or remove it. The adjacency matrix and the adjacency lists update together; step through to see which matrix cells and which list entries each change touches.' },
    program: { note: 'The program builds BOTH representations from one edge list. Watch mat and adj fill in: every undirected edge writes two matrix cells and appends to two lists. Count how many matrix cells stay 0.', code: `#include <stdio.h>

#define V 5   // vertices A..E are numbered 0..4
#define E 5   // number of undirected edges

int edges[E][2] = {{0, 1}, {0, 2}, {1, 2}, {1, 3}, {3, 4}};  // A-B A-C B-C B-D D-E
int mat[V][V];   // adjacency matrix: mat[u][v] == 1 when edge u-v exists
int adj[V][V];   // adjacency lists kept in arrays: neighbours of u are adj[u][0..deg[u]-1]
int deg[V];      // degree of each vertex = length of its list

int main(void) {
    for (int i = 0; i < E; i++) {
        int u = edges[i][0], v = edges[i][1];
        mat[u][v] = 1;              // undirected: store BOTH directions
        mat[v][u] = 1;
        adj[u][deg[u]++] = v;       // append v to u's list
        adj[v][deg[v]++] = u;       // append u to v's list
    }
    printf("  A B C D E\\n");
    for (int u = 0; u < V; u++) {   // the matrix: V*V cells, mostly zeros
        printf("%c", 'A' + u);
        for (int v = 0; v < V; v++)
            printf(" %d", mat[u][v]);
        printf("\\n");
    }
    for (int u = 0; u < V; u++) {   // the lists: only the edges that exist
        printf("%c (degree %d):", 'A' + u, deg[u]);
        for (int k = 0; k < deg[u]; k++)
            printf(" %c", 'A' + adj[u][k]);
        printf("\\n");
    }
    printf("edge B-D? %d  edge C-D? %d\\n", mat[1][3], mat[2][3]);  // O(1) lookups
    return 0;
}
` },
    internals: [
      "**Matrix in memory.** `int mat[V][V]` is one block of V*V ints laid out row by row, so `mat[u][v]` sits at byte offset (u*V + v)*4. One address calculation and one load: that is why the edge test is O(1).",
      "**Matrix cost.** For V = 10,000 an int matrix takes 10,000 * 10,000 * 4 = 400,000,000 bytes (about 400 MB), whatever the number of edges. A bit matrix (one bit per cell, see the bitset lesson) is 32 times smaller, but still O(V²).",
      "**Lists in memory.** Real adjacency lists are linked lists of small structs (`struct edge { int to; int weight; struct edge *next; }`) allocated with malloc, or one growable array per vertex. Total size: V list heads plus one entry per directed edge, so 2E entries for an undirected graph. The program imitates lists with a fixed `adj[V][V]` array plus `deg[]` so the simulator can step it; the idea, \"store only the neighbours\", is the same.",
      "**Handshake rule.** In an undirected graph every edge adds 1 to the degree of each of its two ends, so the degrees sum to exactly 2E. In the program: 2 + 3 + 2 + 2 + 1 = 10 = 2 * 5.",
      "**Walking every edge.** A matrix costs O(V²): every cell must be read. Lists cost O(V + E). BFS, DFS and most graph algorithms visit every neighbour of every vertex, so lists give them O(V + E) time and a matrix O(V²).",
      "**In network software.** Both appear. A link-state routing protocol keeps a database of links per router (a list structure); a small switch fabric or a VLAN-to-port table can be a dense matrix or bitmap. Choose by size and by the question you ask most often.",
    ],
    experiments: [
      "In the lab, add the edge C-D. Exactly which two matrix cells change, and which two lists grow?",
      "In the lab, remove edges until one vertex has degree 0. What does its matrix row look like, and what does its list look like?",
      "Choose the directed preset in the lab. Is the matrix still symmetric (mat[u][v] equal to mat[v][u])? Why not?",
      "Choose the disconnected preset. Without running any algorithm, can you see the components in the matrix? Try reordering the vertex letters in your head so each component forms a block.",
      "In the program, add a sixth edge {2, 3} (increase E to 6). Predict the new degree line for C and D before running.",
      "Count the zero cells in the printed matrix. What fraction of the 25 cells carry no information?",
    ],
    debug: {
      brief: "An undirected graph has edges A-B, B-C and B-D, so B should have degree 3. The program reports a different degree and a strange answer for B-A. Step it and watch the matrix.",
      code: `#include <stdio.h>

#define V 4   // A..D

int mat[V][V];

void add_edge(int u, int v) {   // undirected edge u-v
    mat[u][v] = 1;
}

int degree(int u) {
    int d = 0;
    for (int v = 0; v < V; v++) d += mat[u][v];
    return d;
}

int main(void) {
    add_edge(0, 1);   // A-B
    add_edge(1, 2);   // B-C
    add_edge(1, 3);   // B-D
    printf("A-B? %d  B-A? %d\\n", mat[0][1], mat[1][0]);
    printf("degree of B: %d (expected 3)\\n", degree(1));
    return 0;
}
`,
      hint: "For an undirected edge, how many cells of the matrix should add_edge write?",
      rootCause: "add_edge stores only mat[u][v]. An undirected edge must be visible from both ends, so mat[v][u] stays 0: B-A reads 0 and B's row has only the edges B-C and B-D, giving degree 2. The matrix of an undirected graph must be symmetric.",
      fix: "Write both directions: mat[u][v] = 1; mat[v][u] = 1;  (Only a DIRECTED graph stores one cell per edge.)",
    },
    quiz: [
      { q: "This adjacency matrix describes an undirected graph. What does the program print?", code: `#include <stdio.h>
int main(void) {
    int mat[4][4] = {
        {0, 1, 1, 0},
        {1, 0, 1, 1},
        {1, 1, 0, 0},
        {0, 1, 0, 0},
    };
    int ones = 0;
    for (int u = 0; u < 4; u++)
        for (int v = 0; v < 4; v++)
            ones += mat[u][v];
    printf("%d\\n", ones / 2);
    return 0;
}
`, options: ['4', '8', '3', '16'], answer: 0, explain: "There are 8 ones, but every undirected edge appears twice (mat[u][v] and mat[v][u]). 8 / 2 = 4 edges: A-B, A-C, B-C, B-D." },
      { q: "A graph has 1,000 vertices and 3,000 edges. Roughly how much memory does an int adjacency matrix need?", options: ['About 4 MB (1,000,000 cells x 4 bytes)', 'About 12 KB (3,000 edges x 4 bytes)', 'About 4 KB', 'It depends on the number of edges'], answer: 0, explain: "A matrix always has V * V = 1,000,000 cells, edges or not. With 4-byte ints that is 4,000,000 bytes. Lists would need about V + 2E entries." },
      { q: "You often need to answer \"is there a link between router u and router v?\" in a small, dense graph. Which representation answers fastest?", options: ['Adjacency matrix: one array read, O(1)', 'Adjacency list: O(1) as well', 'Adjacency list: O(V²)', 'Neither can answer it'], answer: 0, explain: "The matrix reads mat[u][v] directly. A list has to scan u's neighbours, O(degree(u))." },
      { q: "An undirected graph has 7 edges. What is the sum of the degrees of all its vertices?", options: ['14', '7', '49', 'It depends on V'], answer: 0, explain: "Each edge contributes 1 to the degree of each of its two ends: sum = 2E = 14." },
      { q: "In the adjacency matrix of a DIRECTED graph, what does the sum of row u give?", options: ['The out-degree of u', 'The in-degree of u', 'The number of components', 'The total degree of the graph'], answer: 0, explain: "Row u holds mat[u][v] for every v, that is, the edges leaving u. A column sum gives the in-degree." },
    ],
    practical: { task: "Run the program. What degree does it print for vertex B?", accept: ['3'], hint: "Look at the line that starts with B (degree ...).", explain: "B is an end of A-B, B-C and B-D, so its list is A C D and its degree is 3." },
  }),

  L({
    id: 'm7-bfs', title: 'Breadth-first search (BFS) and shortest paths in edges',
    summary: 'BFS explores a graph level by level with a FIFO queue. In an unweighted graph, its parent array gives a shortest path.',
    prerequisites: ['m7-graph-rep', 'm7-queue'],
    intro: [
      "**Breadth-first search** (**BFS**) explores a graph in rings, like ripples on a pond: first the start vertex, then all its neighbours (distance 1), then their unvisited neighbours (distance 2), and so on.",
      "A **FIFO queue** keeps the rings in order. Put the start in the queue. Then repeat: take the vertex at the front and add each not-yet-seen neighbour at the back. All vertices at distance d are queued before any at distance d + 1, so the graph is processed level by level. A **visited array** stops repeated work: **mark a vertex visited when it enters the queue**, so it is queued at most once. Without the marks, a graph with cycles would be explored forever.",
      "BFS also fills two arrays. **dist[v]** is the number of edges from the start: the dist of the vertex that discovered v, plus 1. **parent[v]** is the vertex that discovered v. Follow parent[] from any vertex back to the start and you have a **shortest path** in number of edges. Together the parent edges form the **BFS tree**.",
      "BFS finds shortest paths only when every edge counts the same (an **unweighted** graph): the **hop count** of a packet across a network, or the fewest moves in a puzzle. When edges have different costs, use Dijkstra's algorithm (two lessons later).",
    ],
    terms: [
      { term: 'BFS', meaning: 'Breadth-first search: visit vertices in order of their distance from the start.' },
      { term: 'Queue (FIFO)', meaning: 'First in, first out: dequeue from the head, enqueue at the tail.' },
      { term: 'Visited array', meaning: 'visited[v] = 1 once v has been discovered, so it is never queued again.' },
      { term: 'dist[v]', meaning: 'Number of edges on the shortest path from the start to v (-1 = not reached).' },
      { term: 'parent[v]', meaning: 'The vertex from which BFS discovered v; -1 for the start and for unreached vertices.' },
      { term: 'BFS tree', meaning: 'The edges parent[v]-v. It contains a shortest path from the start to every reachable vertex.' },
      { term: 'Hop count', meaning: 'The number of links a packet crosses: a shortest path in an unweighted graph.' },
    ],
    lab: { id: 'graph', props: { algo: 'bfs' }, caption: 'Choose a start vertex and step. Each step shows the queue contents, which vertex is dequeued, which neighbours are marked visited, their distance, and the parent edge added to the BFS tree.' },
    program: { note: 'Step through the while loop and keep an eye on queue[head..tail-1]: it always holds vertices of at most two consecutive distances. At the end, the path is read from parent[] backwards and printed forwards.', code: `#include <stdio.h>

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
int queue[V];             // each vertex enters the queue at most once
int visited[V], dist[V], parent[V];

int main(void) {
    int head = 0, tail = 0;
    for (int i = 0; i < V; i++) { dist[i] = -1; parent[i] = -1; }
    int start = 0;                       // A
    visited[start] = 1;                  // mark when ENQUEUED
    dist[start] = 0;
    queue[tail++] = start;
    printf("visit order:");
    while (head < tail) {
        int u = queue[head++];           // dequeue the oldest vertex
        printf(" %c", 'A' + u);
        for (int v = 0; v < V; v++) {
            if (adj[u][v] && !visited[v]) {
                visited[v] = 1;
                dist[v] = dist[u] + 1;   // one edge further than u
                parent[v] = u;           // remember how we reached v
                queue[tail++] = v;
            }
        }
    }
    printf("\\n");
    for (int i = 0; i < V; i++)
        printf("%c: dist %d parent %c\\n", 'A' + i, dist[i], parent[i] < 0 ? '-' : 'A' + parent[i]);
    int path[V], n = 0;                  // walk parents back from F to A
    for (int x = 5; x != -1; x = parent[x])
        path[n++] = x;
    printf("shortest path A->F:");
    while (n > 0)
        printf(" %c", 'A' + path[--n]);  // print in reverse = forward order
    printf("\\n");
    return 0;
}
` },
    internals: [
      "**Queue.** The queue is a plain array with two indexes: `head` (next to dequeue) and `tail` (next free slot). Every vertex is enqueued at most once, so V slots are enough and no wrap-around is needed. The general circular queue is in the queue lesson.",
      "**Mark at enqueue.** If you mark a vertex only when it is dequeued, two different vertices can both see it unmarked and both enqueue it. It is then processed twice, its neighbours are enqueued twice, and the queue can grow far beyond V entries.",
      "**Why the distances are shortest.** The queue holds vertices in non-decreasing order of dist. When v is first discovered from u, every vertex closer to the start has already been dequeued, so no shorter route to v can appear later. Dijkstra's algorithm generalises this invariant to weighted edges.",
      "**Cost.** Every vertex is enqueued and dequeued once: O(V). With adjacency lists, each list is scanned once when its vertex is dequeued, and the lists hold 2E entries in total: O(E). Total O(V + E). With the matrix used here, each dequeued vertex scans a row of V cells: O(V²).",
      "**Rebuilding the path.** From the target, follow parent[] until -1. The vertices come out in reverse order, so the program stores them in path[] and prints that array from the end. Recursion (print the parent's path first, then the vertex) is the other common way.",
      "**Unreached vertices.** They keep dist = -1 and parent = -1. Running BFS from each still-unvisited vertex in turn finds all connected components, as DFS does in the next lesson.",
    ],
    experiments: [
      "In the lab, start BFS from a vertex in the middle of the graph and then from one at the edge. How does the number of distinct distances (levels) change?",
      "In the lab, use the disconnected preset. Which vertices never enter the queue, and what distance do they keep?",
      "Pause the lab at any step and check the rule: the queue never holds vertices whose distances differ by more than 1.",
      "In the program, change start to 5 (F) and the path target to 0. Predict the visit order and the printed path before running.",
      "In the program, add the edge B-E (set adj[1][4] and adj[4][1] to 1). Does dist of F change? Does the path to F change?",
      "Move `visited[v] = 1;` so it runs right after the dequeue instead (and mark start the same way). Run it and compare the visit order with the debugging challenge below.",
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
      { q: "BFS from A. The inner loop checks neighbours in alphabetical order. What does it print?", code: `#include <stdio.h>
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
`, options: ['ACDEB', 'ACEBD', 'ABCDE', 'ACDBE'], answer: 0, explain: "A's neighbours C and D are queued (distance 1). C then queues E (distance 2), D adds nothing new, and E queues B (distance 3). Level by level: A | C D | E | B." },
      { q: "A graph has weighted edges: A-B costs 10, A-C costs 1, C-B costs 1. BFS from A gives B which distance and which path?", options: ['1 edge, path A-B (cost 10): BFS counts edges, not weights', '2 edges, path A-C-B (cost 2)', 'Cost 2, because BFS always finds the cheapest path', 'BFS cannot run on this graph'], answer: 0, explain: "BFS minimises the NUMBER of edges. The direct edge A-B is 1 hop even though its cost is 10. For costs you need Dijkstra." },
      { q: "With adjacency lists, what is the running time of BFS?", options: ['O(V + E)', 'O(V²)', 'O(E log V)', 'O(V * E)'], answer: 0, explain: "Each vertex is enqueued once and each adjacency list is scanned once. With an adjacency matrix it would be O(V²)." },
      { q: "If visited is set when a vertex is enqueued, what is the largest number of entries the queue array ever needs?", options: ['V', 'E', '2E', 'V²'], answer: 0, explain: "Each vertex is enqueued at most once, so V slots are always enough (the program uses queue[V])." },
      { q: "parent[] after a BFS from A is: B->A, C->A, D->B, E->C, F->D. Which path does it give from A to F?", options: ['A B D F', 'A C E F', 'F D B A, and that is the order to use', 'It cannot be known from parent[]'], answer: 0, explain: "Follow parents from F: F -> D -> B -> A, then reverse it: A B D F." },
    ],
    practical: { task: "Run the program. What shortest path from A to F does it print? (Write the letters separated by spaces.)", accept: ['A B D F', 'ABDF', 'A-B-D-F', 'A->B->D->F'], hint: "The last output line.", explain: "F was discovered from D, D from B, B from A. Reversing F D B A gives A B D F: 3 edges, matching dist[F] = 3." },
  }),

  L({
    id: 'm7-dfs', title: 'Depth-first search (DFS): recursion, explicit stacks, cycles and components',
    summary: 'DFS goes as deep as it can, then backs up. Use it to count components and to detect cycles.',
    prerequisites: ['m7-graph-rep', 'm3-recursion', 'm7-stack'],
    intro: [
      "**Depth-first search** (**DFS**) follows one path as far as it can. When it reaches a vertex with no unvisited neighbours, it backs up to the most recent vertex that still has one. This **backtracking** is how you explore a maze with one hand on the wall.",
      "\"Most recent first\" is a **stack** (LIFO). The simplest DFS is recursive, and the call stack is that stack: `dfs(u)` marks u, then calls `dfs(v)` for each unvisited neighbour v. Each call returns only after everything reachable through v has been explored. The edges along which DFS reaches new vertices form the **DFS tree**. An **explicit stack** array does the same job: push the start; repeatedly pop a vertex, skip it if already visited, otherwise mark it and push its unvisited neighbours. That avoids deep recursion on very large graphs, where thousands of nested calls could overflow the thread stack (typically 8 MiB on Linux).",
      "Each vertex has two moments: its **discovery** (when DFS first arrives) and its **finish** (when everything reachable from it is done and the call returns). The program prints discovery order. Finish order is the basis of topological sorting in a later lesson.",
      "DFS answers structural questions cheaply. Start it from every still-unvisited vertex to count **connected components**: each new start explores exactly one connected component. In an undirected graph, **meeting an already-visited vertex that is not the one you just came from means a cycle**. In a directed graph the proof is a **back edge**: an edge to a vertex that is still being explored.",
    ],
    terms: [
      { term: 'DFS', meaning: 'Depth-first search: follow one path deep, backtrack when stuck.' },
      { term: 'Backtracking', meaning: 'Returning to the previous vertex to try its next neighbour.' },
      { term: 'Stack (LIFO)', meaning: 'Last in, first out. The call stack plays this role in recursive DFS.' },
      { term: 'Discovery / finish', meaning: 'When DFS first reaches a vertex / when it has fully explored everything below it.' },
      { term: 'DFS tree', meaning: 'The edges along which DFS discovered new vertices.' },
      { term: 'Back edge', meaning: 'An edge to a vertex that is still being explored (an ancestor in the DFS tree): it closes a cycle.' },
      { term: 'Connected component', meaning: 'A maximal set of mutually reachable vertices (undirected graphs).' },
    ],
    lab: { id: 'graph', props: { algo: 'dfs' }, caption: 'Choose a start vertex and step. Each step shows the stack (recursion) contents, the visited marks, the visit order so far, and the parent edges that form the DFS tree. Watch where the search backtracks.' },
    program: { note: 'The recursive part counts components: each call of dfs() from main explores one component and labels it in comp[]. Open the call stack while stepping: its depth is the length of the current DFS path. The second part does the same search from A with an explicit stack.', code: `#include <stdio.h>

#define V 7   // A..G

// undirected graph with two components: {A,B,C,D,E} and {F,G}
// edges: A-B A-C B-D C-D D-E F-G   (A-B-D-C-A is a cycle)
int adj[V][V] = {
    {0, 1, 1, 0, 0, 0, 0},   // A
    {1, 0, 0, 1, 0, 0, 0},   // B
    {1, 0, 0, 1, 0, 0, 0},   // C
    {0, 1, 1, 0, 1, 0, 0},   // D
    {0, 0, 0, 1, 0, 0, 0},   // E
    {0, 0, 0, 0, 0, 0, 1},   // F
    {0, 0, 0, 0, 0, 1, 0},   // G
};
int visited[V];
int comp[V];                 // component number of each vertex
int stack[V * V];            // explicit stack for the iterative version
int seen[V];

void dfs(int u, int c) {
    visited[u] = 1;
    comp[u] = c;
    printf(" %c", 'A' + u);              // discovery order
    for (int v = 0; v < V; v++)
        if (adj[u][v] && !visited[v])
            dfs(v, c);                   // go deep before trying u's next neighbour
}

int main(void) {
    int count = 0;
    printf("recursive DFS, discovery order:");
    for (int s = 0; s < V; s++) {
        if (!visited[s]) {               // s starts a new component
            dfs(s, count);
            count++;
        }
    }
    printf("\\ncomponents: %d\\n", count);
    printf("same component? A,E: %d  A,G: %d\\n", comp[0] == comp[4], comp[0] == comp[6]);

    int top = 0;                         // iterative DFS from A with an explicit stack
    stack[top++] = 0;
    printf("stack DFS from A:");
    while (top > 0) {
        int u = stack[--top];            // pop the newest entry
        if (seen[u]) continue;           // a vertex can be pushed twice; skip repeats
        seen[u] = 1;
        printf(" %c", 'A' + u);
        for (int v = V - 1; v >= 0; v--) // push in reverse so the lowest letter pops first
            if (adj[u][v] && !seen[v])
                stack[top++] = v;
    }
    printf("\\n");
    return 0;
}
` },
    internals: [
      "**Recursion.** Recursive DFS keeps its state in stack frames: each frame of dfs(u) holds u and the loop variable v, which says which neighbour to try next. Backtracking is simply a function return. The recursion depth can reach V (a long chain), which is why the explicit stack exists.",
      "**Explicit stack.** The version here marks a vertex when it is POPPED, so a vertex can sit on the stack more than once (pushed by two different neighbours); `if (seen[u]) continue;` skips the extra copies. That is why its array has V*V slots. Pushing neighbours in reverse order makes the lowest letter pop first, so for this graph it prints the same order as the recursive version: A B D C E.",
      "**Cost.** As in BFS, every vertex is discovered once and every adjacency list is scanned once: O(V + E) with lists, O(V²) with a matrix.",
      "**Cycles, undirected graph.** Pass the parent into the call: dfs(u, parent). If u has a visited neighbour v with v != parent, the edge u-v closes a cycle. In the program's graph, DFS goes A -> B -> D -> C and then finds A visited from C: the cycle A-B-D-C-A.",
      "**Cycles, directed graph.** Use three colours: white (not seen), grey (on the current recursion path), black (finished). An edge to a GREY vertex is a back edge and proves a cycle. An edge to a black vertex is harmless: that part is already finished and leads no further back.",
      "**BFS vs DFS.** Both visit the same set of vertices; only the order and the tree differ. A BFS tree gives shortest hop counts. A DFS tree is deep and narrow and exposes structure such as cycles and finish times.",
    ],
    experiments: [
      "In the lab, run DFS and BFS from the same start vertex on the same preset. Write down both visit orders and both trees. Which tree is deeper?",
      "In the lab, use the disconnected preset. After DFS from one start finishes, which vertices are still unvisited?",
      "In the lab, watch the stack while DFS backtracks. Which vertex is on top right after a vertex with no unvisited neighbours is finished?",
      "In the program, remove the edge D-E (set adj[3][4] and adj[4][3] to 0). Predict the number of components and the comp[] value of E.",
      "In the program, add the edge E-F. How many components remain, and does the second line change?",
      "In the iterative part, push neighbours in increasing order (v = 0 .. V-1) instead. Predict the new stack-DFS order before running.",
    ],
    debug: {
      brief: "A DFS over a triangle of 3 vertices should print each vertex once. Instead it visits the same vertices again and again; only the depth guard makes it stop, after 31 calls. Step it and look at the call stack.",
      code: `#include <stdio.h>

#define V 3   // A..C, a triangle: A-B B-C C-A

int adj[V][V] = {
    {0, 1, 1},
    {1, 0, 1},
    {1, 1, 0},
};
int visited[V];
int calls;

void dfs(int u, int depth) {
    calls++;
    if (depth == 4) return;          // safety guard so this demo stops
    visited[u] = 1;
    if (calls <= 8) printf(" %c", 'A' + u);
    for (int v = 0; v < V; v++)
        if (adj[u][v])
            dfs(v, depth + 1);
}

int main(void) {
    printf("DFS from A:");
    dfs(0, 0);
    printf(" ...\\ndfs() was called %d times for 3 vertices\\n", calls);
    return 0;
}
`,
      hint: "The function writes visited[u]. Where is it read?",
      rootCause: "dfs() marks visited[u] = 1 but never checks visited[v] before recursing. In a graph with a cycle (A-B-C-A), every call recurses into neighbours it already explored, including the vertex it came from, so the search runs around the cycle forever. The guard depth == 4 cuts it off after 1 + 2 + 4 + 8 + 16 = 31 calls; without it, the recursion would grow until the stack overflowed.",
      fix: "Recurse only into unvisited neighbours: `if (adj[u][v] && !visited[v]) dfs(v, depth + 1);`. Then each vertex is visited exactly once and the output is A B C.",
    },
    quiz: [
      { q: "Recursive DFS from A, neighbours tried in alphabetical order. What does it print?", code: `#include <stdio.h>
int adj[5][5] = {
    {0, 0, 1, 1, 0},   // A: C D
    {0, 0, 0, 0, 1},   // B: E
    {1, 0, 0, 0, 1},   // C: A E
    {1, 0, 0, 0, 0},   // D: A
    {0, 1, 1, 0, 0},   // E: B C
};
int visited[5];
void dfs(int u) {
    visited[u] = 1;
    printf("%c", 'A' + u);
    for (int v = 0; v < 5; v++)
        if (adj[u][v] && !visited[v]) dfs(v);
}
int main(void) { dfs(0); printf("\\n"); return 0; }
`, options: ['ACEBD', 'ACDEB', 'ACEDB', 'ADCEB'], answer: 0, explain: "A -> C (first neighbour) -> E (C's first unvisited neighbour) -> B. B has no new neighbours, back to E, back to C, back to A, which still has D." },
      { q: "How many connected components does this program report?", code: `#include <stdio.h>
int adj[6][6] = {
    {0, 1, 0, 0, 0, 0},
    {1, 0, 0, 0, 0, 0},
    {0, 0, 0, 0, 0, 0},
    {0, 0, 0, 0, 1, 1},
    {0, 0, 0, 1, 0, 0},
    {0, 0, 0, 1, 0, 0},
};
int visited[6];
void dfs(int u) {
    visited[u] = 1;
    for (int v = 0; v < 6; v++)
        if (adj[u][v] && !visited[v]) dfs(v);
}
int main(void) {
    int count = 0;
    for (int s = 0; s < 6; s++)
        if (!visited[s]) { dfs(s); count++; }
    printf("%d\\n", count);
    return 0;
}
`, options: ['3', '2', '6', '1'], answer: 0, explain: "{0,1}, {2} on its own, and {3,4,5}. An isolated vertex is a component too." },
      { q: "During DFS of an UNDIRECTED graph, u finds a neighbour v that is already visited and v is not u's parent. What does that prove?", options: ['The graph contains a cycle', 'The graph is disconnected', 'v has degree 1', 'Nothing; this always happens'], answer: 0, explain: "v was reached by some other route, so the path between them plus the edge u-v forms a cycle." },
      { q: "In a DIRECTED graph, which edge proves a cycle during DFS?", options: ['An edge to a vertex that is grey (still on the recursion path)', 'Any edge to a visited vertex', 'An edge to a black (finished) vertex', 'An edge to an unvisited vertex'], answer: 0, explain: "A grey vertex is an ancestor of the current one, so the edge leads back up the path: a cycle. Edges to finished vertices can occur without any cycle." },
      { q: "Why would you write DFS with an explicit stack instead of recursion?", options: ['A very long path would need very deep recursion and could overflow the call stack', 'The explicit stack visits fewer vertices', 'Recursion cannot detect cycles', 'The explicit stack makes DFS O(V)'], answer: 0, explain: "Recursion depth can be V. For millions of vertices that exceeds the default 8 MiB thread stack; a heap-allocated or global stack does not have that limit." },
    ],
    practical: { task: "In the program, remove the edge D-E by setting adj[3][4] and adj[4][3] to 0. How many components does it print now?", accept: ['3', 'three'], hint: "E loses its only edge.", explain: "The components become {A,B,C,D}, {E} and {F,G}: 3." },
  }),

  L({
    id: 'm7-dijkstra', title: "Dijkstra's algorithm: shortest paths with weights",
    summary: 'Dijkstra finds the cheapest path from one source by repeatedly finalising the closest unfinished vertex and relaxing its edges. O(V²) with an array, O((V + E) log V) with a heap; negative weights break it.',
    prerequisites: ['m7-bfs', 'm7-heap'], level: 'advanced',
    intro: [
      "When edges have different costs, the path with the fewest edges is not always the cheapest. **Dijkstra's algorithm** finds the cheapest path from one **source** to every vertex. **It requires that no edge weight is negative.**",
      "It keeps **dist[v]**, the cost of the best path to v found so far (**INF** at the start, 0 for the source), and **prev[v]**, the vertex before v on that path. The basic move is **relaxation**: for an edge u-v with weight w, if `dist[u] + w < dist[v]`, going through u is better, so set dist[v] = dist[u] + w and prev[v] = u. The prev[] edges form the **shortest-path tree**.",
      "One step repeats. Among the unfinished vertices, pick the one with the **smallest dist**, declare its dist final (the vertex is now **finalised**), and relax every edge leaving it. With non-negative weights that choice is safe: any other route to that vertex passes through a vertex that is already at least as far away, and adding non-negative weights can only make it longer. Scanning an array for the minimum costs O(V) per step, O(V²) in total: fine for small or dense graphs. A **min-heap** (priority queue) of (dist, vertex) pairs pops the minimum in O(log V) and pushes a pair per successful relaxation: O((V + E) log V), much better for large sparse graphs. For negative weights there is **Bellman-Ford**, which is slower.",
      "This is the computation a link-state router does. In **OSPF** (Module 11) every router holds a map of all links and their costs, runs the **SPF (shortest path first)** calculation, which is Dijkstra's algorithm with itself as the source, and installs the first hop of each shortest path in its routing table. OSPF costs are positive, so Dijkstra applies.",
    ],
    terms: [
      { term: 'Source', meaning: 'The vertex the shortest paths start from.' },
      { term: 'dist[v]', meaning: 'Cost of the best known path from the source to v. INF means no path found yet.' },
      { term: 'prev[v]', meaning: 'The vertex before v on the best known path; following prev[] gives the path backwards.' },
      { term: 'Relaxation', meaning: 'Checking whether dist[u] + w(u,v) improves dist[v], and updating it if so.' },
      { term: 'Finalised (done)', meaning: 'A vertex whose dist can no longer improve.' },
      { term: 'INF', meaning: 'A sentinel larger than any real path cost, chosen so that INF + w cannot overflow.' },
      { term: 'Shortest-path tree', meaning: 'The edges prev[v]-v: one cheapest path from the source to every reachable vertex.' },
      { term: 'Bellman-Ford', meaning: 'A slower O(V * E) shortest-path algorithm that allows negative weights and detects negative cycles.' },
    ],
    lab: { id: 'graph', props: { algo: 'dijkstra' }, caption: 'Choose the source and step. The table shows dist and prev for every vertex; each step highlights the vertex being finalised and each relaxation as "old dist -> new dist" or "no improvement". At the end the shortest-path tree is drawn.' },
    program: { note: 'This is the O(V²) array version. Every round scans dist[] for the closest unfinished vertex, then relaxes its edges and prints each improvement. Compare the printed relaxations with the dist and prev arrays in the Variables panel.', code: `#include <stdio.h>

#define V 5          // A..E
#define INF 1000000  // larger than any real path length

// weighted undirected graph, 0 = no edge
// A-B 4, A-C 1, B-C 2, B-D 1, C-D 5, D-E 3
int w[V][V] = {
    {0, 4, 1, 0, 0},   // A
    {4, 0, 2, 1, 0},   // B
    {1, 2, 0, 5, 0},   // C
    {0, 1, 5, 0, 3},   // D
    {0, 0, 0, 3, 0},   // E
};
int dist[V], prev[V], done[V];

int main(void) {
    for (int i = 0; i < V; i++) { dist[i] = INF; prev[i] = -1; }
    dist[0] = 0;                              // source A
    for (int round = 0; round < V; round++) {
        int u = -1;                           // pick the closest unfinished vertex
        for (int i = 0; i < V; i++)
            if (!done[i] && (u == -1 || dist[i] < dist[u]))
                u = i;
        if (dist[u] == INF) break;            // the rest is unreachable
        done[u] = 1;                          // dist[u] is now final
        printf("finalize %c (dist %d)\\n", 'A' + u, dist[u]);
        for (int v = 0; v < V; v++) {         // relax every edge u-v
            if (w[u][v] && !done[v] && dist[u] + w[u][v] < dist[v]) {
                printf("  relax %c: %d -> %d\\n", 'A' + v, dist[v], dist[u] + w[u][v]);
                dist[v] = dist[u] + w[u][v];
                prev[v] = u;
            }
        }
    }
    int path[V], n = 0;
    for (int x = 4; x != -1; x = prev[x])     // walk prev[] back from E
        path[n++] = x;
    printf("A->E costs %d:", dist[4]);
    while (n > 0)
        printf(" %c", 'A' + path[--n]);
    printf("\\n");
    return 0;
}
` },
    internals: [
      "**Trace.** A is finalised at 0 and sets B = 4, C = 1. C (1) is the closest, so it is finalised next and improves B to 1 + 2 = 3: the direct edge A-B (4) was not the cheapest route. B (3) improves D to 4; D (4) sets E to 7. The path to E is A C B D E, cost 1 + 2 + 1 + 3 = 7, although it has four edges and A-B-D-E has only three.",
      "**INF must be safe.** The program uses INF = 1000000 and never adds a weight to an unreachable vertex's dist: it stops when the closest remaining dist is INF. With INF = INT_MAX, dist[u] + w overflows a signed int, which is undefined behaviour; in practice it wraps to a negative number that looks like a wonderful shortcut. If INF is too SMALL, real paths longer than INF can never be accepted (see the debugging challenge).",
      "**Heap version.** Push (0, source). Repeatedly pop the smallest (d, u). If u is already done, skip it: a stale entry left from an earlier, worse dist. Otherwise finalise u and push (dist[v], v) for every improved neighbour. The heap can hold up to E entries, and E log E is O(E log V), so the total is O((V + E) log V).",
      "**Negative weights break the proof.** With directed edges A->B 2, A->C 3, C->B -2, Dijkstra finalises B at 2 before it looks at C; the true cost through C is 3 - 2 = 1, but B is already final. **Bellman-Ford** relaxes every edge V - 1 times (O(V * E)) and so tolerates negative weights. One more round that still improves something reveals a **negative cycle**, around which paths get cheaper forever.",
      "**BFS as a special case.** With every weight 1, Dijkstra finalises vertices in order of hop count, just like BFS. BFS is the special case where a plain FIFO queue already keeps the vertices sorted by distance.",
      "**In OSPF.** Routers rerun SPF when the link-state database changes, for example when a link goes down. Every router runs the same algorithm on the same database, so their routing tables agree and packets do not loop.",
    ],
    experiments: [
      "In the lab, choose a source and, before stepping, predict which vertex is finalised second. Then step and check.",
      "In the lab, find a relaxation that says \"no improvement\". Why did the existing dist win?",
      "In the lab, run Dijkstra from two different sources on the weighted preset. Are the shortest-path trees the same shape?",
      "In the program, change the A-C weight from 1 to 5 (both cells). Predict the new cost and path to E.",
      "In the program, change INF to 6 and run. What does the last line print, and why is it wrong?",
      "Set every non-zero weight to 1 and compare the finalisation order with the BFS visit order from A on the same edges.",
    ],
    debug: {
      brief: "A chain A-B-C-D where each link costs 100. A is the source, but the program says D is unreachable although the edge C-D exists. Step it and watch dist[3].",
      code: `#include <stdio.h>

#define V 4
#define INF 255   // "no link cost is bigger than 255"

// a chain A-B-C-D, every link costs 100
int w[V][V] = {
    {0, 100, 0, 0},
    {100, 0, 100, 0},
    {0, 100, 0, 100},
    {0, 0, 100, 0},
};
int dist[V], done[V];

int main(void) {
    for (int i = 0; i < V; i++) dist[i] = INF;
    dist[0] = 0;
    for (int round = 0; round < V; round++) {
        int u = -1;
        for (int i = 0; i < V; i++)
            if (!done[i] && (u == -1 || dist[i] < dist[u])) u = i;
        done[u] = 1;
        for (int v = 0; v < V; v++)
            if (w[u][v] && !done[v] && dist[u] + w[u][v] < dist[v])
                dist[v] = dist[u] + w[u][v];
    }
    for (int i = 0; i < V; i++) {
        if (dist[i] == INF) printf("%c: unreachable\\n", 'A' + i);
        else printf("%c: %d\\n", 'A' + i, dist[i]);
    }
    return 0;
}
`,
      hint: "What is dist[2] + w[2][3], and what is it compared with?",
      rootCause: "INF is 255, but real path costs can exceed it: dist[C] + 100 = 300, and 300 < 255 is false, so D is never relaxed and keeps the value INF, which is then printed as unreachable. The sentinel must be larger than any possible path cost, not just larger than any single edge.",
      fix: "Use a sentinel above the largest possible total, for example #define INF 1000000000 (or INT_MAX with a check `dist[u] != INF` before adding, so the sum can never overflow).",
    },
    quiz: [
      { q: "In the lesson program (source A), which vertex is finalised SECOND?", options: ['C', 'B', 'D', 'E'], answer: 0, explain: "After A, the tentative distances are B = 4 and C = 1. C is the closest, so it is finalised next." },
      { q: "Directed edges: A->B 2, A->C 3, C->B -2. What does Dijkstra from A report for B, and what is the true shortest cost?", options: ['Reports 2; the true cost is 1', 'Reports 1; the true cost is 1', 'Reports 3; the true cost is 1', 'Reports 2; the true cost is 2'], answer: 0, explain: "B (2) is finalised before C (3). When C is processed, B is already done, so the cheaper route A->C->B = 1 is never applied. Bellman-Ford would find 1." },
      { q: "What is the running time of the array (scan for the minimum) version?", options: ['O(V²)', 'O(V + E)', 'O(E log V)', 'O(V * E)'], answer: 0, explain: "V rounds, each scanning V entries for the minimum and up to V neighbours in a matrix row." },
      { q: "Why must INF not be INT_MAX if the code computes dist[u] + w without a check?", options: ['INT_MAX + w overflows a signed int (undefined behaviour, typically a negative result)', 'INT_MAX is too small for any path', 'printf cannot print INT_MAX', 'dist[] cannot hold INT_MAX'], answer: 0, explain: "Signed overflow is undefined. On x86-64 it typically wraps to a large negative number, which would wrongly win every comparison." },
      { q: "Which statement about OSPF's SPF calculation is correct?", options: ['Each router runs Dijkstra with itself as the source on the link-state database', 'Routers run BFS because all links cost the same', 'Routers use Bellman-Ford because costs can be negative', 'Only one central router computes paths for everyone'], answer: 0, explain: "OSPF is a link-state protocol: every router has the full map and computes its own shortest-path tree. Link costs are positive." },
    ],
    practical: { task: "In the program, change the A-C weight from 1 to 5 (set w[0][2] and w[2][0] to 5). What does it now print as the cost from A to E?", accept: ['8'], hint: "Now B (4) is closer than C (5).", explain: "B = 4, D = 4 + 1 = 5, E = 5 + 3 = 8, path A B D E." },
  }),

  L({
    id: 'm7-topo', title: "Topological sort: Kahn's algorithm and DFS finish order",
    summary: 'A topological sort orders tasks so every task comes after its prerequisites. When a cycle makes that impossible, the sort detects it.',
    prerequisites: ['m7-bfs', 'm7-dfs'],
    intro: [
      "Many problems are about dependencies: compile before linking, install a library before the package that needs it, pass the prerequisite course first. Draw each task as a vertex and each \"u must happen before v\" as a directed edge u->v: a **dependency graph**. A **topological order** lists all vertices so that **every edge points forwards**. It exists only if the graph has no directed cycle: if A needs B and B needs A, neither can go first. A directed graph without cycles is a **DAG** (directed acyclic graph).",
      "**Kahn's algorithm** works like a to-do list. A task's **in-degree** is the number of prerequisites it still waits for. Put every task with in-degree 0 in a queue: they can run now. Repeatedly take one from the queue, output it, and decrement the in-degree of each task that depended on it. Any task whose in-degree reaches 0 joins the queue.",
      "If the queue empties before all V tasks have been output, the remaining tasks all wait for each other: the graph contains a **cycle**. So Kahn's algorithm sorts and detects cycles in one pass, in O(V + E) time with adjacency lists.",
      "The second method uses DFS. When a vertex **finishes** (all its descendants are done), add it to a list. The reverse of this **finish order** is a topological order, because a vertex always finishes after everything that depends on it.",
    ],
    terms: [
      { term: 'DAG', meaning: 'Directed acyclic graph: directed edges and no directed cycle.' },
      { term: 'Topological order', meaning: 'An ordering of the vertices in which every edge u->v has u before v.' },
      { term: 'In-degree', meaning: 'Number of edges entering a vertex: how many prerequisites it has.' },
      { term: "Kahn's algorithm", meaning: 'Repeatedly output a vertex with in-degree 0 and remove its outgoing edges.' },
      { term: 'Finish order', meaning: 'The order in which DFS completes vertices; reversed, it is a topological order.' },
      { term: 'Dependency graph', meaning: 'A graph whose edges mean "needs" or "must come before".' },
    ],
    lab: { id: 'graph', props: { algo: 'topo' }, caption: "Kahn's algorithm on a DAG: step to see the in-degree table, the queue of ready vertices and the growing output order. Switch to the preset with a cycle and watch the algorithm stop before every vertex is output." },
    program: { note: 'kahn() runs twice. The first run sorts a small build graph. Then main adds the edge package -> configure, which closes the cycle configure -> compile -> package -> configure, and the second run stops early. Watch indeg[] and queue[] change.', code: `#include <stdio.h>

#define V 5

// build steps: 0 fetch, 1 configure, 2 docs, 3 compile, 4 package
// edge u->v means "u must happen before v"
int adj[V][V] = {
    {0, 1, 1, 0, 0},   // fetch -> configure, fetch -> docs
    {0, 0, 0, 1, 0},   // configure -> compile
    {0, 0, 0, 0, 1},   // docs -> package
    {0, 0, 0, 0, 1},   // compile -> package
    {0, 0, 0, 0, 0},   // package
};
char *name[V] = {"fetch", "configure", "docs", "compile", "package"};
int indeg[V], queue[V];

void kahn(void) {
    int head = 0, tail = 0, out = 0;
    for (int v = 0; v < V; v++) indeg[v] = 0;
    for (int u = 0; u < V; u++)             // in-degree = number of incoming edges
        for (int v = 0; v < V; v++)
            indeg[v] += adj[u][v];
    for (int v = 0; v < V; v++)
        if (indeg[v] == 0) queue[tail++] = v;   // no prerequisites: ready now
    printf("order:");
    while (head < tail) {
        int u = queue[head++];
        printf(" %s", name[u]);
        out++;
        for (int v = 0; v < V; v++)
            if (adj[u][v] && --indeg[v] == 0)    // u is done: v lost one prerequisite
                queue[tail++] = v;
    }
    printf("\\n");
    if (out < V) printf("only %d of %d output: the graph has a cycle\\n", out, V);
}

int main(void) {
    kahn();
    adj[4][1] = 1;    // add package -> configure: configure -> compile -> package -> configure is a cycle
    kahn();
    return 0;
}
` },
    internals: [
      "**Trace.** In-degrees: fetch 0, configure 1, docs 1, compile 1, package 2. Only fetch is ready. Outputting fetch frees configure and docs. configure frees compile; docs lowers package to 1; compile lowers it to 0. Order: fetch configure docs compile package.",
      "**Cycle detection.** After package -> configure is added, configure has in-degree 2. Removing fetch lowers it only to 1, so configure, compile and package never reach 0. The output stops at fetch docs: 2 of 5. The vertices left with in-degree > 0 contain the cycle (and anything that depends on it).",
      "**Cost.** Computing in-degrees reads every edge once, and every vertex is dequeued once while its outgoing edges are scanned once: O(V + E) with lists. The matrix used here makes both parts O(V²).",
      "**Not unique.** When the queue holds several ready vertices (configure and docs here), any of them may go next. A FIFO queue gives one valid order, a min-heap the alphabetically smallest, a stack another. All are correct.",
      "**DFS method.** Run DFS from every unvisited vertex; when dfs(u) returns, prepend u to the result. For this graph, DFS from fetch finishes package, compile, configure, docs, fetch in that order, so the reverse gives fetch docs configure compile package: a different, equally valid order. A grey-to-grey back edge during the same DFS reveals a cycle.",
      "**Where it is used.** `make` builds targets after their prerequisites and reports a circular dependency if there is one. Package managers install dependencies first. A university planner lists courses after their prerequisites. Spreadsheets recompute a cell after the cells it references, and report a circular reference otherwise.",
    ],
    experiments: [
      "In the lab, before stepping, write down which vertices start in the queue (in-degree 0). Then check.",
      "In the lab, pause when the queue holds two vertices. Would taking the other one first still give a valid order?",
      "In the lab, switch to the preset with a cycle and step to the end. Which vertices are never output, and what are their in-degrees?",
      "In the program, add adj[2][1] = 1 (docs -> configure) before the first kahn() call. Predict the new order.",
      "In the program, remove the line that adds the cycle and add adj[4][0] = 1 (package -> fetch) instead. How many vertices does the second run output?",
      "By hand, run DFS on the build graph and write the finish order. Reverse it and check that every edge points forwards.",
    ],
    debug: {
      brief: "This build graph is a simple chain fetch -> configure -> compile -> package with no cycle, but the program prints only fetch and then claims there is a cycle. Step it and watch indeg[1].",
      code: `#include <stdio.h>

#define V 4   // 0 fetch, 1 configure, 2 compile, 3 package

int adj[V][V] = {
    {0, 1, 0, 0},   // fetch -> configure
    {0, 0, 1, 0},   // configure -> compile
    {0, 0, 0, 1},   // compile -> package
    {0, 0, 0, 0},
};
char *name[V] = {"fetch", "configure", "compile", "package"};
int indeg[V], queue[V];

int main(void) {
    int head = 0, tail = 0, out = 0;
    for (int u = 0; u < V; u++)
        for (int v = 0; v < V; v++)
            indeg[v] += adj[u][v];
    for (int v = 0; v < V; v++)
        if (indeg[v] == 0) queue[tail++] = v;
    while (head < tail) {
        int u = queue[head++];
        printf("%s\\n", name[u]);
        out++;
        for (int v = 0; v < V; v++)
            if (adj[u][v] && indeg[v]-- == 0)
                queue[tail++] = v;
    }
    if (out < V) printf("cycle detected: only %d of %d steps can run\\n", out, V);
    return 0;
}
`,
      hint: "Which value does indeg[v]-- give to the comparison: the old one or the new one?",
      rootCause: "`indeg[v]-- == 0` compares the OLD value, before the decrement. When configure goes from 1 to 0, the test sees 1 == 0, which is false, so configure is never queued. The queue runs dry after fetch, and out < V is misread as a cycle.",
      fix: "Decrement first, then test: `if (adj[u][v] && --indeg[v] == 0)` (or write the decrement on its own line, then `if (indeg[v] == 0)`).",
    },
    quiz: [
      { q: "Edges: A->B, A->C, B->D, C->D. Which of these is NOT a topological order?", options: ['A B D C', 'A B C D', 'A C B D', 'All three are valid'], answer: 0, explain: "D must come after both B and C. In A B D C, D comes before C, so the edge C->D points backwards." },
      { q: "Kahn's algorithm outputs 4 vertices of a 7-vertex graph and then the queue is empty. What do you conclude?", options: ['The graph has a directed cycle', 'The graph is disconnected', 'The 3 remaining vertices have no edges', 'The algorithm has a bug: it always outputs all vertices'], answer: 0, explain: "Each remaining vertex still has a prerequisite that was never output. That can only happen if they wait on each other: a cycle (or they depend on one)." },
      { q: "Which vertices are in the queue when Kahn's algorithm starts?", options: ['Those with in-degree 0', 'Those with out-degree 0', 'The vertex with the most edges', 'All of them'], answer: 0, explain: "In-degree 0 means no prerequisites: they can be done immediately." },
      { q: "With the DFS method, how do you get a topological order?", options: ['Reverse the order in which vertices finish', 'Use the discovery order', 'Sort vertices by degree', 'Use the BFS distance'], answer: 0, explain: "A vertex finishes only after everything reachable from it (everything that depends on it) has finished, so reversing finish order puts it first." },
    ],
    practical: { task: "In the program, add the line adj[2][1] = 1; (docs -> configure) as the first line of main. What order does the first run print? (Names separated by spaces.)", accept: ['fetch docs configure compile package', 'order: fetch docs configure compile package'], hint: "configure now waits for both fetch and docs.", explain: "fetch frees only docs (configure still waits for docs); docs then frees configure and lowers package; configure frees compile, compile frees package." },
  }),

  L({
    id: 'm7-unionfind', title: 'Union-find (disjoint-set union)',
    summary: 'Union-find keeps elements in disjoint groups and answers "same group?" almost instantly, with a parent array, union by rank and path compression.',
    prerequisites: ['m3-arrays', 'm3-recursion', 'm7-complexity'],
    intro: [
      "Some problems only ask: **are these two things in the same group?** Are two hosts connected by some chain of links? Do two pixels belong to one region? Groups merge over time (a link comes up, two regions touch) but never split. **Union-find** (also called disjoint-set union, DSU) keeps such **disjoint sets** with two operations: **find(x)** names x's group, and **union(a, b)** merges the groups of a and b.",
      "Each group is a tree, and its **root** (the representative) is the group's name. The only storage is one array, **parent[x]**; a root points to itself. find(x) follows parent links up to the root. **a and b are in the same group exactly when find(a) == find(b).** union(a, b) finds both roots and, if they differ, makes one root the child of the other. One link changes, and every member of both trees now reaches the same root.",
      "Done naively, the trees can become long chains, and find costs O(n). Two simple tricks fix this. **Union by rank** (or by size) always hangs the shorter tree under the taller one; a tree's **rank** is an upper bound on its height, and heights stay at most log₂ n. **Path compression** makes every element visited during find point straight at the root, so the next find from any of them takes one step.",
      "With both tricks, any sequence of m operations on n elements takes O(m α(n)) time, where α is the inverse Ackermann function. α(n) is at most 4 for any n you could store in a computer, so the **amortised cost** of each operation is effectively constant.",
    ],
    terms: [
      { term: 'Disjoint sets', meaning: 'Groups that share no elements: every element is in exactly one group.' },
      { term: 'parent[x]', meaning: 'The element above x in its tree; parent[x] == x for a root.' },
      { term: 'Root (representative)', meaning: 'The element that names its group: what find returns.' },
      { term: 'find(x)', meaning: 'Follow parents from x to the root and return it.' },
      { term: 'union(a, b)', meaning: 'Merge the groups of a and b by linking one ROOT under the other.' },
      { term: 'Rank', meaning: 'An upper bound on a tree\'s height, used to decide which root goes under which.' },
      { term: 'Path compression', meaning: 'During find, point every visited element directly at the root.' },
      { term: 'Amortised cost', meaning: 'Average cost per operation over a long sequence, even if a single one is slower.' },
    ],
    lab: { id: 'unionfind', props: { mode: 'uf' }, caption: 'Eight elements 0-7. Use union(a, b) and find(x) and step: find climbs the parent links one at a time and then shows path compression re-pointing them at the root; union attaches the lower-rank root under the higher-rank one. The parent array and the forest of trees update together.' },
    program: { note: 'Seven unions build one big set. Note that the finds inside the last unite() already compress 3 and 7. The explicit find(6) then walks 6 -> 4 -> 0 and re-points 6 at 0: compare the two parent lines.', code: `#include <stdio.h>

#define N 8

int parent[N];   // parent[x] == x means x is the root of its set
int rnk[N];      // rank: an upper bound on the height of x's tree

int find(int x) {
    if (parent[x] != x)
        parent[x] = find(parent[x]);   // path compression: point straight at the root
    return parent[x];
}

void unite(int a, int b) {
    int ra = find(a), rb = find(b);    // always work with the ROOTS
    if (ra == rb) return;              // already in the same set
    if (rnk[ra] < rnk[rb]) { int t = ra; ra = rb; rb = t; }
    parent[rb] = ra;                   // shorter tree goes under the taller one
    if (rnk[ra] == rnk[rb]) rnk[ra]++;
}

void show(void) {
    printf("parent:");
    for (int i = 0; i < N; i++) printf(" %d", parent[i]);
    printf("\\n");
}

int main(void) {
    for (int i = 0; i < N; i++) parent[i] = i;   // 8 singleton sets
    unite(0, 1);
    unite(2, 3);
    unite(4, 5);
    unite(6, 7);
    unite(1, 3);      // joins {0,1} and {2,3}
    unite(5, 7);      // joins {4,5} and {6,7}
    unite(3, 7);      // its own find() calls already compress 3 and 7, then 4 goes under 0
    show();
    printf("find(6) = %d\\n", find(6));   // walks 6 -> 4 -> 0 and compresses
    show();
    printf("0 and 7 connected? %d\\n", find(0) == find(7));
    return 0;
}
` },
    internals: [
      "**Storage.** The whole structure is two int arrays of n entries (parent and rank). No pointers, no malloc: it fits naturally in C and in cache.",
      "**Find with compression.** It is the recursive line `parent[x] = find(parent[x])`. The recursion reaches the root, and on the way back every element on the path is overwritten with the root. An iterative version first finds the root, then walks the path a second time to re-point it.",
      "**Union by rank.** A single element has rank 0. Linking roots of different rank hangs the smaller tree under the larger one and leaves the larger rank unchanged, so the height does not grow. Only linking two roots of EQUAL rank makes the tree one level taller. So a tree of rank r has at least 2^r elements, and the height is at most log₂ n even without compression.",
      "**Trace.** In the program, unite(0,1), unite(2,3), unite(4,5), unite(6,7) build four rank-1 pairs. unite(1,3) links root 2 under root 0 (both rank 1, so 0 becomes rank 2), and unite(5,7) links 6 under 4. unite(3,7) first calls find(3) and find(7), which compress 3 -> 0 and 7 -> 4, then links 4 under 0, giving parent: 0 0 0 0 0 4 4 4.",
      "**Counting groups.** Each successful union reduces the number of groups by one, so k successful unions on n singletons leave n - k groups. A union whose roots are equal changes nothing: that is exactly how Kruskal's algorithm (next lesson) recognises an edge that would close a cycle.",
      "**Limits and uses.** Union-find cannot split a group. If links can also go down, you need other structures (or a rebuild from scratch). Typical uses: network connectivity as links come up, grouping duplicate records, image region labelling, and Kruskal's minimum spanning tree.",
    ],
    experiments: [
      "In the lab, do union(0,1), union(2,3), union(1,3). Predict the parent array before each step, then check.",
      "In the lab, build a tall tree, then run find on its deepest element. Count how many parent links point at the root before and after the compression.",
      "In the lab, union two singletons, then union the result with a third singleton. Which root wins, and why does the rank of the winner not change the second time?",
      "In the program, print rnk[] at the end. Which root has the largest rank and how big is it?",
      "In the program, remove the compression (write `return find(parent[x]);` without the assignment) and compare the parent lines.",
      "Count the groups: add a loop that counts the x with parent[x] == x, before and after the last unite().",
    ],
    debug: {
      brief: "0 is united with 1, then 0 with 2, so 1 and 2 should be in the same group. The program says they are not. Step the unite() calls and watch parent[].",
      code: `#include <stdio.h>

#define N 4

int parent[N];

int find(int x) {
    while (parent[x] != x) x = parent[x];
    return x;
}

void unite(int a, int b) {
    parent[a] = b;
}

int main(void) {
    for (int i = 0; i < N; i++) parent[i] = i;
    unite(0, 1);      // 0 and 1 are in one group
    unite(0, 2);      // 0 and 2 are in one group, so 1 should be too
    printf("parent: %d %d %d %d\\n", parent[0], parent[1], parent[2], parent[3]);
    printf("1 and 2 connected? %d\\n", find(1) == find(2));
    return 0;
}
`,
      hint: "After unite(0, 1), which element does parent[0] point to? What does unite(0, 2) then overwrite?",
      rootCause: "unite() links the ELEMENT a, not its root. unite(0, 1) sets parent[0] = 1, then unite(0, 2) overwrites it with parent[0] = 2. The link 0 -> 1 is lost: element 1 is a root of its own again, so find(1) = 1 and find(2) = 2.",
      fix: "Link roots: `int ra = find(a), rb = find(b); if (ra != rb) parent[ra] = rb;` (and add union by rank to keep the trees flat). Then find(1) == find(2).",
    },
    quiz: [
      { q: "Using the lesson's unite() (union by rank) and find(), what is the first line printed?", code: `#include <stdio.h>
int parent[8], rnk[8];
int find(int x) { if (parent[x] != x) parent[x] = find(parent[x]); return parent[x]; }
void unite(int a, int b) {
    int ra = find(a), rb = find(b);
    if (ra == rb) return;
    if (rnk[ra] < rnk[rb]) { int t = ra; ra = rb; rb = t; }
    parent[rb] = ra;
    if (rnk[ra] == rnk[rb]) rnk[ra]++;
}
int main(void) {
    for (int i = 0; i < 8; i++) parent[i] = i;
    unite(0, 1); unite(2, 3); unite(1, 3);
    for (int i = 0; i < 8; i++) printf("%d ", parent[i]);
    printf("\\n");
    find(3);
    for (int i = 0; i < 8; i++) printf("%d ", parent[i]);
    printf("\\n");
    return 0;
}
`, options: ['0 0 0 2 4 5 6 7', '0 0 2 2 4 5 6 7', '0 0 0 0 4 5 6 7', '1 1 3 3 4 5 6 7'], answer: 0, explain: "unite(0,1): parent[1] = 0. unite(2,3): parent[3] = 2. unite(1,3): roots 0 and 2 have equal rank, so 2 goes under 0. Element 3 still points at 2 until a find compresses it (the second line is 0 0 0 0 4 5 6 7)." },
      { q: "You start with 10 singleton sets and perform 6 unions, all of which join different groups. How many groups remain?", options: ['4', '6', '10', '16'], answer: 0, explain: "Each successful union merges two groups into one: 10 - 6 = 4." },
      { q: "What does union by rank guarantee on its own (without path compression)?", options: ['Tree height stays at most log₂ n', 'Every find is exactly one step', 'Trees never have more than 2 levels', 'Nothing measurable'], answer: 0, explain: "A tree gains height only when two roots of equal rank are linked, which at least doubles the size, so height <= log₂ n." },
      { q: "With union by rank AND path compression, what is the amortised cost of an operation?", options: ['O(α(n)), effectively constant', 'O(log n) exactly', 'O(n)', 'O(1) in the worst case for every single call'], answer: 0, explain: "Tarjan proved the O(α(n)) amortised bound. A single find can still take several steps; the average over a sequence is nearly constant." },
      { q: "Which operation can union-find NOT do efficiently?", options: ['Split a group into two', 'Merge two groups', 'Test whether two elements are in the same group', 'Count the groups'], answer: 0, explain: "Merging is cheap, but the trees keep no record of which union joined what, so there is no way to undo or split." },
    ],
    practical: { task: "Run the program. What does the second \"parent:\" line print? (The numbers separated by spaces.)", accept: ['0 0 0 0 0 4 0 4', 'parent: 0 0 0 0 0 4 0 4'], hint: "find(6) re-points only the elements on its path.", explain: "find(6) walked 6 -> 4 -> 0 and set parent[6] = 0. Elements 5 and 7 were not on that path, so they still point at 4." },
  }),

  L({
    id: 'm7-mst', title: "Minimum spanning trees with Kruskal's algorithm",
    summary: 'Kruskal connects every vertex with the cheapest set of edges and no cycle: sort the edges, then accept each one that joins two different components, checked with union-find.',
    prerequisites: ['m7-unionfind', 'm7-graph-rep'],
    intro: [
      "A **spanning tree** of a connected, undirected graph is a set of its edges that connects all V vertices with no cycle. **It always has exactly V - 1 edges**: one fewer and some vertex is cut off, one more and a cycle appears. In a weighted graph, a **minimum spanning tree (MST)** is a spanning tree with the smallest possible total weight. Think of laying cable between buildings: every building must be connected, and you pay for every metre.",
      "**Kruskal's algorithm** is a **greedy algorithm**: it takes the locally best choice at each step and never reconsiders it. Sort all edges by weight, then go through them from cheapest to most expensive. Accept an edge if it joins two vertices that are not yet connected; **reject** it if they already are, because it would only close a cycle. Stop after V - 1 accepted edges.",
      "\"Are u and v already connected?\" is exactly the union-find question. Before accepting edge u-v, compare find(u) and find(v); if they differ, accept it and union them. Sorting costs O(E log E) and the union-find work is nearly O(E), so Kruskal runs in **O(E log E)** time.",
      "**Prim's algorithm** builds the same kind of tree differently: it grows one tree from a start vertex and keeps adding the cheapest edge leaving the tree, using a min-heap much like Dijkstra. Both give a minimum spanning tree; if all weights are distinct, the MST is unique and both find the same one. Ethernet's **Spanning Tree Protocol (STP)** also builds a spanning tree, but not a minimum one (see the internals).",
    ],
    terms: [
      { term: 'Spanning tree', meaning: 'V - 1 edges that connect all vertices with no cycle.' },
      { term: 'Minimum spanning tree (MST)', meaning: 'A spanning tree with the smallest possible total weight.' },
      { term: 'Greedy algorithm', meaning: 'Makes the locally best choice at each step and never reconsiders it.' },
      { term: "Kruskal's algorithm", meaning: 'Take edges from cheapest up; accept those that join two different components.' },
      { term: "Prim's algorithm", meaning: 'Grow one tree, always adding the cheapest edge that leaves it.' },
      { term: 'Spanning Tree Protocol (STP)', meaning: 'An Ethernet protocol (IEEE 802.1D) that blocks redundant switch ports so the active links form a loop-free tree.' },
    ],
    lab: { id: 'unionfind', props: { mode: 'kruskal' }, caption: 'A weighted graph with its edges sorted by weight. Each step takes the next edge, runs find on both ends, and either accepts it (union, edge added to the tree) or rejects it because both ends already have the same root. The total MST weight grows with each accepted edge.' },
    program: { note: 'First an insertion sort orders the three parallel edge arrays by weight. Then each edge is accepted or rejected with find(). Watch parent[]: every accepted edge links one root under another.', code: `#include <stdio.h>

#define V 5   // A..E
#define E 7

// edge i joins eu[i] and ev[i] with weight ew[i]
int eu[E] = {0, 0, 1, 1, 2, 2, 3};
int ev[E] = {1, 2, 2, 3, 3, 4, 4};
int ew[E] = {4, 1, 3, 2, 5, 7, 6};
int parent[V];

int find(int x) {
    while (parent[x] != x) x = parent[x];   // climb to the root
    return x;
}

int main(void) {
    for (int i = 1; i < E; i++) {           // insertion sort by weight (keep the arrays in step)
        int u = eu[i], v = ev[i], wt = ew[i], j = i - 1;
        while (j >= 0 && ew[j] > wt) {
            eu[j + 1] = eu[j]; ev[j + 1] = ev[j]; ew[j + 1] = ew[j];
            j--;
        }
        eu[j + 1] = u; ev[j + 1] = v; ew[j + 1] = wt;
    }
    for (int i = 0; i < V; i++) parent[i] = i;
    int total = 0, taken = 0;
    for (int i = 0; i < E && taken < V - 1; i++) {
        int ru = find(eu[i]), rv = find(ev[i]);
        if (ru == rv) {
            printf("reject %c-%c (%d): would make a cycle\\n", 'A' + eu[i], 'A' + ev[i], ew[i]);
        } else {
            parent[ru] = rv;                  // union the two trees
            total += ew[i];
            taken++;
            printf("accept %c-%c (%d)\\n", 'A' + eu[i], 'A' + ev[i], ew[i]);
        }
    }
    printf("MST: %d edges, total weight %d\\n", taken, total);
    return 0;
}
` },
    internals: [
      "**Trace.** Sorted edges: A-C 1, B-D 2, B-C 3, A-B 4, C-D 5, D-E 6, C-E 7. A-C, B-D and B-C are accepted; after B-C, {A,B,C,D} is one set. A-B and C-D are rejected because find gives the same root for both ends. D-E brings in E. That is the 4th edge (V - 1 = 4), so the loop stops without even looking at C-E. Total 1 + 2 + 3 + 6 = 12.",
      "**Why greedy works (cut property).** Split the vertices into any two sides. The cheapest edge crossing between the sides belongs to some MST: if a tree used a more expensive crossing edge instead, swapping it for the cheap one would keep the tree connected and lower its weight. Every edge Kruskal accepts is the cheapest edge between its two components at that moment.",
      "**Edges in C.** The program keeps edges in three parallel arrays (eu, ev, ew) because the simulator has no structs. Real code uses `struct edge { int u, v, w; }` and the library's qsort with a comparison function, O(E log E).",
      "**Union-find at scale.** This program's find() has no path compression or rank, which is fine for 5 vertices. For millions of edges, use the full union-find from the previous lesson; then the sort dominates the running time.",
      "**Spanning trees in Ethernet.** Switches forward broadcast frames out of every port, so a physical loop would make frames circulate forever (a broadcast storm). **STP** prevents this by building a spanning tree of the switched network and blocking the ports that are not in it. Careful with the name: STP does NOT compute a minimum-total-weight tree. It elects a **root bridge** (lowest bridge ID), and every other switch keeps its least-cost path TO THAT ROOT. The result is a shortest-path tree from the root, closer to Dijkstra than to Kruskal. Both are spanning trees and both remove loops.",
      "**Clustering.** An MST also gives clustering for free: remove its k - 1 most expensive edges and the vertices fall into k groups whose members are joined by cheap links.",
    ],
    experiments: [
      "In the lab, before each step, predict accept or reject from the current trees, then check against the find results.",
      "In the lab, find the first rejected edge. Which cycle would it have closed?",
      "In the lab, count the accepted edges at the end and compare with the number of vertices.",
      "In the program, change the weight of D-E from 6 to 2 (the last entry of ew). Predict which edges are accepted and the new total.",
      "In the program, remove the `taken < V - 1` condition from the loop. Does the result change? What extra work is done?",
      "On paper, run Prim's algorithm from A on the same graph. Do you get the same tree?",
    ],
    debug: {
      brief: "Kruskal on the lesson's graph should give total weight 12, but this version reports 10, which is less than the true minimum. Step it and watch parent[] and the accepted edges.",
      code: `#include <stdio.h>

#define V 5
#define E 7

// already sorted by weight
int eu[E] = {0, 1, 1, 0, 2, 3, 2};
int ev[E] = {2, 3, 2, 1, 3, 4, 4};
int ew[E] = {1, 2, 3, 4, 5, 6, 7};
int parent[V];

int find(int x) {
    while (parent[x] != x) x = parent[x];
    return x;
}

int main(void) {
    for (int i = 0; i < V; i++) parent[i] = i;
    int total = 0, taken = 0;
    for (int i = 0; i < E && taken < V - 1; i++) {
        if (find(eu[i]) != find(ev[i])) {
            total += ew[i];
            taken++;
            printf("accept %c-%c (%d)\\n", 'A' + eu[i], 'A' + ev[i], ew[i]);
        }
    }
    printf("MST total weight %d\\n", total);
    return 0;
}
`,
      hint: "After accepting A-C, does anything record that A and C are now connected?",
      rootCause: "The code checks find(u) != find(v) but never performs the union, so parent[] stays all roots and every edge looks like it joins two separate trees. It accepts the first V - 1 edges blindly: A-C, B-D, B-C and A-B, which close the cycle A-B-C-A and leave E unconnected. That set is not a spanning tree at all, which is why it can be cheaper than the real MST.",
      fix: "Union the two roots when accepting: `int ru = find(eu[i]), rv = find(ev[i]); if (ru != rv) { parent[ru] = rv; total += ew[i]; taken++; }`.",
    },
    quiz: [
      { q: "A connected graph has 12 vertices and 30 edges. How many edges does any spanning tree have?", options: ['11', '12', '30', '29'], answer: 0, explain: "Every spanning tree of V vertices has exactly V - 1 edges." },
      { q: "Kruskal is considering edge u-v and find(u) == find(v). What does that mean?", options: ['u and v are already connected; adding u-v would close a cycle, so it is rejected', 'u and v are not connected yet, so it is accepted', 'The graph is disconnected', 'The edge is the heaviest one'], answer: 0, explain: "The same root means the same component: there is already a path between u and v." },
      { q: "Which statement about the Spanning Tree Protocol is accurate?", options: ['It blocks ports so the active links form a loop-free tree built around an elected root bridge, not a minimum-total-weight tree', 'It runs Kruskal to find a minimum spanning tree of all link costs', 'It removes physical cables from the network', 'It is a routing protocol for IP'], answer: 0, explain: "STP elects a root bridge and keeps each switch's least-cost path to the root: a shortest-path tree from the root. The goal is no loops, not minimum total weight." },
      { q: "What is the running time of Kruskal's algorithm with a good union-find?", options: ['O(E log E), dominated by sorting', 'O(V²) always', 'O(V + E)', 'O(E²)'], answer: 0, explain: "Sorting the edges costs O(E log E); the union-find operations are nearly O(1) each." },
      { q: "All edge weights in a connected graph are different. How many minimum spanning trees are there?", options: ['Exactly one', 'At least two', 'V - 1', 'It depends on the algorithm used'], answer: 0, explain: "With distinct weights the MST is unique; Kruskal and Prim both find it." },
    ],
    practical: { task: "In the program, change the D-E weight from 6 to 2 (the last value in ew[]). What total weight does it print?", accept: ['8'], hint: "Sorted: A-C 1, B-D 2, D-E 2, B-C 3, ...", explain: "A-C 1, B-D 2, D-E 2 and B-C 3 are accepted: 1 + 2 + 2 + 3 = 8, four edges for five vertices." },
  }),

  L({
    id: 'm7-bitset', title: 'Bitsets and bitmaps: a set in one bit per element',
    summary: 'A bitset stores a set of small integers as bits: word = x >> 6, bit = x & 63. Union and intersection handle 64 elements per | or &.',
    prerequisites: ['m3-bitwise', 'm1-bitmask'],
    intro: [
      "If a set's elements are small non-negative integers (port numbers 0..63, VLAN IDs 0..4095, block numbers on a disk), store the set as a row of bits: **bit x is 1 when x is in the set**. This is a **bitset** (or **bitmap**). It uses one bit per possible element, 32 times less than an int array of flags.",
      "C has no bit array type, so the bits live in an array of 64-bit words, `uint64_t s[WORDS]`; each **word** holds 64 elements. Element x is in word **x / 64**, at bit **x % 64**. Because 64 is a power of two, these are a shift and a mask: `x >> 6` and `x & 63`. The element operations are the bit-mask patterns from Module 1. **Set**: `s[x >> 6] |= 1ULL << (x & 63)`. **Clear**: `s[x >> 6] &= ~(1ULL << (x & 63))`. **Test**: `(s[x >> 6] >> (x & 63)) & 1`. The `ULL` suffix matters: a plain `1` is a 32-bit int, and shifting it by 32 or more is undefined behaviour.",
      "The big win is whole-set operations. **Union** is `a[i] | b[i]` and **intersection** is `a[i] & b[i]`, word by word, so one instruction handles 64 elements. The number of elements is the number of 1 bits, the **popcount**, which x86-64 can compute with one POPCNT instruction per word.",
      "Systems code is full of bitmaps. File systems track free blocks and inodes with them (a **free-block bitmap** has one bit per disk block). The kernel describes which CPUs a thread may run on with a **CPU mask** (`cpu_set_t` and `sched_setaffinity` in glibc). A switch can record which of the 4096 VLAN IDs a port belongs to in a 4096-bit (512-byte) membership bitmap (Module 15).",
    ],
    terms: [
      { term: 'Bitset / bitmap', meaning: 'A set of small integers stored as bits: bit x is 1 when x is a member.' },
      { term: 'Word', meaning: 'One uint64_t of the bitset: it holds 64 elements.' },
      { term: 'x >> 6, x & 63', meaning: 'x / 64 and x % 64 for non-negative x: which word, which bit.' },
      { term: '1ULL << n', meaning: 'A 64-bit mask with only bit n set (n from 0 to 63).' },
      { term: 'Popcount', meaning: 'Population count: the number of 1 bits in a word.' },
      { term: 'CPU mask', meaning: 'A bitmap with one bit per CPU, used for thread affinity.' },
      { term: 'Free-block bitmap', meaning: 'A file-system bitmap with one bit per disk block: 1 = in use.' },
    ],
    lab: { id: 'bitset', props: { mode: 'bitset' }, caption: 'A 64-bit set shown as 64 cells grouped by byte. Set, clear or test a value x and step: the lab shows word = x >> 6 (always word 0 here), bit = x & 63, the mask 1ULL << bit and the resulting operation. Also try the union and intersection of two sets.' },
    program: { realOnly: true, note: 'Runs with gcc + gdb (the simulator cannot hold every 64-bit value exactly). Two words hold the numbers 0..127. Watch a[1] when 70 and 100 are added: they land in word 1 at bits 6 and 36. The hex output prints word 1 first, so the highest elements are on the left.', code: `#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

#define WORDS 2               // 2 x 64 bits: a set of the numbers 0..127

uint64_t a[WORDS], b[WORDS], r[WORDS];

// element x lives in word x >> 6 (x / 64), at bit x & 63 (x % 64)
void set_bit(uint64_t *s, int x)   { s[x >> 6] |=  (1ULL << (x & 63)); }
void clear_bit(uint64_t *s, int x) { s[x >> 6] &= ~(1ULL << (x & 63)); }
int  test_bit(const uint64_t *s, int x) { return (s[x >> 6] >> (x & 63)) & 1; }

int popcount(uint64_t w) {         // count 1 bits: each step removes the lowest 1
    int n = 0;
    while (w) { w &= w - 1; n++; }
    return n;
}

int main(void) {
    set_bit(a, 3); set_bit(a, 10); set_bit(a, 70); set_bit(a, 100);
    set_bit(b, 10); set_bit(b, 70); set_bit(b, 127);
    clear_bit(a, 100);
    printf("a = word1 %016" PRIx64 " word0 %016" PRIx64 "\\n", a[1], a[0]);
    printf("test 70: %d  test 71: %d  test 100: %d\\n", test_bit(a, 70), test_bit(a, 71), test_bit(a, 100));
    int count = 0;
    for (int i = 0; i < WORDS; i++) {
        r[i] = a[i] & b[i];        // intersection: one AND handles 64 elements
        count += popcount(r[i]);
    }
    printf("a & b has %d elements:", count);
    for (int x = 0; x < 64 * WORDS; x++)
        if (test_bit(r, x)) printf(" %d", x);
    printf("\\n");
    for (int i = 0; i < WORDS; i++) r[i] = a[i] | b[i];   // union
    printf("a | b = word1 %016" PRIx64 " word0 %016" PRIx64 "\\n", r[1], r[0]);
    printf("|a| = %d, |a | b| = %d (gcc builtin agrees: %d)\\n",
           popcount(a[0]) + popcount(a[1]), popcount(r[0]) + popcount(r[1]),
           __builtin_popcountll(r[0]) + __builtin_popcountll(r[1]));
    return 0;
}
` },
    internals: [
      "**Memory.** A set over 0..N-1 needs N / 8 bytes. All 4096 VLAN IDs fit in 512 bytes; 65,536 port numbers in 8 KiB. An `int` flag array for the same 65,536 values would take 256 KiB.",
      "**Reading the output.** Word 0 is 0x408 = bits 3 and 10 (0x8 = 1 << 3, 0x400 = 1 << 10). Word 1 of a is 0x40 = bit 6, which is element 64 + 6 = 70. Element 100 (word 1, bit 36) was added and then cleared. In a | b, word 1 is 0x8000000000000040: bit 63 is element 127.",
      "**Popcount.** The loop `w &= w - 1` clears the lowest 1 bit each time (subtracting 1 flips the lowest 1 and the zeros below it), so it runs once per member. gcc's `__builtin_popcountll` becomes a single POPCNT instruction when the target CPU is known to support it (for example with -mpopcnt or -march=native); otherwise gcc uses a short bit-trick sequence or a library helper.",
      "**Why 1ULL?** `1 << x` is computed in 32-bit int. For x >= 32 the C standard says the behaviour is undefined, and on x86-64 the shift instruction uses only the low 5 bits of the count, so `1 << 40` at run time usually behaves like `1 << 8`. 1ULL is unsigned long long (64 bits), so shifts up to 63 are well defined.",
      "**Finding members fast.** Instead of testing all 64 positions, skip zero words entirely and use `__builtin_ctzll(w)` (count trailing zeros) to jump straight to the lowest 1 bit, then clear it with `w &= w - 1`. Linux has the same idea in find_first_bit() and for_each_set_bit().",
      "**When not to use one.** Bitsets suit only small, dense universes. Storing a few arbitrary 64-bit numbers would need 2^64 bits; use a hash table instead (Module 7 hash lesson). A Bloom filter (next lesson) is a bitset indexed by hashes, for when you can accept some wrong \"yes\" answers.",
    ],
    experiments: [
      "In the lab, set 0, 7, 8 and 63. Which byte group does each land in, and what mask is shown for each?",
      "In the lab, test a value that is not in the set. Which bit does the AND look at, and why is the result 0?",
      "In the lab, build two sets with some common members, then compute the union and the intersection. Check the intersection by hand.",
      "In the program, add set_bit(b, 3). Predict the new intersection line before running.",
      "In the program, print a[0] after `a[0] |= a[0] << 1`. What happened to the set?",
      "Replace popcount() with __builtin_popcountll and check that the counts are unchanged.",
    ],
    debug: {
      brief: "A 64-bit set gets the elements 3 and 40. Afterwards it says 40 is NOT in the set but 8 IS. Run it and look at the printed word.",
      realOnly: true,
      code: `#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

uint64_t set;                       // a set of the numbers 0..63

void add(int x)      { set |= 1 << x; }
int  contains(int x) { return (set >> x) & 1; }

int main(void) {
    add(3);
    add(40);
    printf("set = %016" PRIx64 "\\n", set);
    printf("contains 40? %d\\n", contains(40));
    printf("contains 8?  %d\\n", contains(8));
    return 0;
}
`,
      hint: "What type does the expression 1 << x have, and how many bits wide is it?",
      rootCause: "`1 << x` is an int expression: 32 bits. Shifting it by 40 is undefined behaviour; on x86-64 the SHL instruction masks the count to 5 bits, so 1 << 40 behaves like 1 << 8 = 256. The set therefore holds 0x108 = {3, 8}. gcc gives no warning here because the shift count is a variable.",
      fix: "Shift a 64-bit one: `set |= 1ULL << x;` (and keep x in 0..63). Then the word is 0x0000010000000008 and contains(40) is 1.",
    },
    quiz: [
      { q: "In a bitset of uint64_t words, where is element 200 stored?", options: ['Word 3, bit 8', 'Word 8, bit 3', 'Word 2, bit 72', 'Word 25, bit 0'], answer: 0, explain: "200 >> 6 = 3 (200 / 64) and 200 & 63 = 8 (200 % 64)." },
      { q: "What does this print?", code: `#include <stdio.h>
#include <stdint.h>
int main(void) {
    uint64_t s = 0;
    s |= 1ULL << 5;
    s |= 1ULL << 9;
    s &= ~(1ULL << 5);
    printf("%llx\\n", (unsigned long long)s);
    return 0;
}
`, options: ['200', '220', '20', '0'], answer: 0, explain: "Bits 5 and 9 are set (0x220), then bit 5 is cleared, leaving 1 << 9 = 0x200." },
      { q: "What is the popcount of 0xF0F0?", options: ['8', '4', '16', '2'], answer: 0, explain: "0xF0F0 is 1111 0000 1111 0000: eight 1 bits." },
      { q: "A bitset holds every possible value of a 16-bit port number. How much memory does it need?", options: ['8 KiB (65,536 bits)', '64 KiB', '256 KiB', '2 bytes'], answer: 0, explain: "65,536 values, one bit each: 65,536 / 8 = 8,192 bytes." },
      { q: "Why write 1ULL << x instead of 1 << x for x up to 63?", options: ['1 is a 32-bit int; shifting it by 32 or more is undefined behaviour', '1ULL is faster', '1 << x is always 0', 'There is no difference on x86-64'], answer: 0, explain: "The shift happens in the type of the left operand. 1ULL is 64 bits wide, so every shift from 0 to 63 is defined." },
    ],
    practical: { task: "In the program's two-word bitset, which word and which bit hold element 100? Answer as word,bit (for example 0,5).", accept: ['1,36', '1, 36', '1 36', 'word 1, bit 36'], hint: "100 >> 6 and 100 & 63.", explain: "100 / 64 = 1 remainder 36: word 1, bit 36." },
  }),

  L({
    id: 'm7-bloom', title: 'Bloom filters: fast "definitely not" answers',
    summary: 'A Bloom filter is a bitset written through k hash functions. It never says "no" to an inserted key, sometimes says "maybe" to others, and cannot delete.',
    prerequisites: ['m7-bitset', 'm7-hash'], level: 'advanced',
    intro: [
      "A **Bloom filter** answers \"have I seen this key?\" in far less memory than storing the keys. It is an array of **m** bits, all 0 at first, plus **k** hash functions that each map a key to one of the m positions; **n** is the number of keys inserted. The k positions often come from just two hashes, by **double hashing**.",
      "To **insert** a key, compute its k positions and set those bits to 1. To **query** a key, compute the same k positions and check them. **Any bit 0: definitely not inserted. All k bits 1: possibly present.** A 0 is proof, because inserting the key would have set that bit. All 1s may come from the key itself or from other keys that happened to set the same bits. So a Bloom filter never gives a **false negative** (\"no\" for an inserted key), but it can give a **false positive**.",
      "Its value is the fast \"no\". A database can skip a disk read when the filter says a key is definitely not in a file (LevelDB and RocksDB can keep a Bloom filter per data file for exactly this); only the rare \"maybe\" pays for the real lookup. The false-positive rate depends on how full the array is. After n insertions a given bit is still 0 with probability about e^(-kn/m), so a random query finds all k bits set with probability about **(1 - e^(-kn/m))^k**. More bits per key means fewer false positives: about 10 bits per key with k = 7 gives roughly 1%.",
      "A plain Bloom filter **cannot delete**. Clearing a key's bits may clear bits other keys also use, and those keys would then be reported \"definitely not present\": a false negative. A **counting Bloom filter** replaces each bit with a small counter: insert increments, delete decrements, and a position counts as set while its counter is above zero.",
    ],
    terms: [
      { term: 'Bloom filter', meaning: 'A bit array of m bits written and read through k hash functions.' },
      { term: 'm, k, n', meaning: 'Number of bits, number of hash functions, number of inserted keys.' },
      { term: 'False positive', meaning: 'The filter says "possibly present" for a key that was never inserted.' },
      { term: 'False negative', meaning: 'Saying "not present" for a key that was inserted. A Bloom filter never does this (unless you delete).' },
      { term: 'Double hashing', meaning: 'Making k positions from two hashes: position i = (h1 + i * h2) mod m.' },
      { term: 'Counting Bloom filter', meaning: 'A variant with small counters instead of bits, so keys can be removed.' },
    ],
    lab: { id: 'bitset', props: { mode: 'bloom' }, caption: 'A Bloom filter with m = 32 bits and k = 3 hash functions; each key shows its three positions. Insert words, then query words; each step sets or checks one bit. Queries end with "definitely not present" or "possibly present", and you can build a false positive.' },
    program: { note: 'The filter is one uint32_t. positions() computes the three bit numbers for a key into p[]; watch them for each insert and query. vlan121 was never inserted, but its three bits were set by other keys: a false positive.', code: `#include <stdio.h>
#include <stdint.h>

#define M 32   // bits in the filter
#define K 3    // hash functions per key

uint32_t filter;   // all 32 bits start at 0

int p[K];          // the K bit positions of the current key

// hash the key twice, then position i = (h1 + i * h2) % M  ("double hashing")
void positions(const char *s) {
    uint32_t h1 = 5381, h2 = 0;
    for (int j = 0; s[j] != '\\0'; j++) {
        h1 = h1 * 33 + s[j];
        h2 = h2 * 31 + s[j];
    }
    h2 |= 1;                     // odd step: the K positions are all different
    for (int i = 0; i < K; i++)
        p[i] = (h1 + i * h2) % M;
}

void insert(const char *s) {
    positions(s);
    for (int i = 0; i < K; i++)
        filter |= 1u << p[i];    // set K bits
}

int query(const char *s) {
    positions(s);
    for (int i = 0; i < K; i++)
        if (!((filter >> p[i]) & 1))
            return 0;            // one 0 bit: definitely not present
    return 1;                    // all K bits are 1: possibly present
}

int main(void) {
    insert("eth0");
    insert("eth1");
    insert("vlan10");
    insert("mgmt0");
    printf("filter = 0x%08x\\n", filter);
    printf("eth1: %s\\n", query("eth1") ? "possibly present" : "definitely not present");
    printf("eth2: %s\\n", query("eth2") ? "possibly present" : "definitely not present");
    printf("vlan121: %s\\n", query("vlan121") ? "possibly present" : "definitely not present");
    return 0;
}
` },
    internals: [
      "**Positions.** The program builds its k = 3 positions from two string hashes (the classic \"multiply by 33\" and \"multiply by 31\" hashes) with double hashing: p[i] = (h1 + i * h2) % 32. Forcing h2 odd (`h2 |= 1`) makes the three positions different, because an odd step can only repeat a position after 32 steps when m is a power of two.",
      "**Inserting.** The four inserted keys set the bits {22, 13, 4}, {23, 16, 9}, {23, 26, 29} and {10, 25, 8}: 11 distinct bits of 32 (eth1 and vlan10 share bit 23). The filter value is 0x26c12710. eth2 maps to {24, 17, 10}; bit 24 is 0, so the answer is \"definitely not present\" after looking at a single bit.",
      "**A false positive.** vlan121 maps to {10, 23, 4}: bit 10 came from mgmt0, bit 23 from eth1 and vlan10, bit 4 from eth0. All three are 1, so it is reported \"possibly present\" though it was never inserted. With 11 of 32 bits set, a random key is a false positive with probability about (11/32)^3, about 4%.",
      "**Choosing k.** For a target of n keys and m bits, the k that minimises false positives is about (m / n) ln 2. Here m / n = 32 / 4 = 8, so k = 5 or 6 would be slightly better than 3. Too many hash functions fill the array faster; too few check too few bits.",
      "**Costs.** Insert and query are O(k), independent of n, and the memory is m bits whatever the size of the keys. The filter cannot list its keys or say exactly how many were inserted; it only answers membership questions.",
      "**Counting variant.** A counting Bloom filter with 4-bit counters uses 4 times the memory. A counter must never overflow (it would then stay wrong), and deleting a key that was never inserted corrupts the counts, so deletes are allowed only for keys known to be present.",
    ],
    experiments: [
      "In the lab, insert two words and query one of them. How many bits does the query check, and why must they all be 1?",
      "In the lab, query a word you did not insert until you see \"definitely not present\". At which of its three bits did the query stop?",
      "In the lab, keep inserting words and watch how many of the 32 bits are 1. Then try to find a false positive among words you never inserted.",
      "In the program, query \"mgmt0\" and \"lo\". Predict the answers from the bit positions in p[].",
      "In the program, insert four more keys of your choice and count the 1 bits in filter. Re-estimate the false-positive rate with (bits set / 32)^3.",
      "Change K to 1 and run again. Is vlan121 still a false positive? Is that luck or a general improvement?",
    ],
    debug: {
      brief: "An interface is shut down, so the code removes \"eth1\" from the filter. Afterwards \"vlan10\", which was never removed, is reported as definitely not present. Step it and watch the bits of filter.",
      code: `#include <stdio.h>
#include <stdint.h>

#define M 32
#define K 3

uint32_t filter;
int p[K];

void positions(const char *s) {
    uint32_t h1 = 5381, h2 = 0;
    for (int j = 0; s[j] != '\\0'; j++) {
        h1 = h1 * 33 + s[j];
        h2 = h2 * 31 + s[j];
    }
    h2 |= 1;
    for (int i = 0; i < K; i++)
        p[i] = (h1 + i * h2) % M;
}

void insert(const char *s) {
    positions(s);
    for (int i = 0; i < K; i++) filter |= 1u << p[i];
}

void removeKey(const char *s) {   // "delete" a key by clearing its bits
    positions(s);
    for (int i = 0; i < K; i++) filter &= ~(1u << p[i]);
}

int query(const char *s) {
    positions(s);
    for (int i = 0; i < K; i++)
        if (!((filter >> p[i]) & 1)) return 0;
    return 1;
}

int main(void) {
    insert("eth0");
    insert("eth1");
    insert("vlan10");
    removeKey("eth1");            // eth1 was shut down
    printf("eth0: %s\\n", query("eth0") ? "possibly present" : "definitely not present");
    printf("vlan10: %s\\n", query("vlan10") ? "possibly present" : "definitely not present");
    return 0;
}
`,
      hint: "Which bit positions does eth1 have, and which does vlan10 have?",
      rootCause: "removeKey() clears all bits of eth1: 23, 16 and 9. Bit 23 was also set by vlan10 (positions 23, 26, 29). After the clear, vlan10's bit 23 is 0, so the query wrongly says \"definitely not present\": a false negative, which a Bloom filter must never produce.",
      fix: "Do not clear bits in a plain Bloom filter. Either rebuild the filter from the remaining keys, or use a counting Bloom filter (a small counter per position, incremented on insert and decremented on delete).",
    },
    quiz: [
      { q: "A Bloom filter query finds one of the key's k bits equal to 0. What can you conclude?", options: ['The key was definitely never inserted', 'The key was probably inserted', 'The key was inserted and later deleted', 'Nothing, the filter may be wrong either way'], answer: 0, explain: "Inserting the key would have set every one of its k bits. One 0 bit proves it was not inserted." },
      { q: "Without any deletion, which error can a Bloom filter make?", options: ['False positives only', 'False negatives only', 'Both', 'Neither'], answer: 0, explain: "Bits only ever go from 0 to 1, so an inserted key always finds its bits set. Other keys can set all of a non-member's bits: a false positive." },
      { q: "m = 32, k = 3, and 11 of the 32 bits are set. Roughly what is the chance that a never-inserted key gets \"possibly present\"?", options: ['About 4% ((11/32)^3)', 'About 34% (11/32)', 'About 1% always', '0%, because it was not inserted'], answer: 0, explain: "Each of the 3 positions is set with probability about 11/32 = 0.34, and all three must be set: 0.34^3 is about 0.04." },
      { q: "You keep k fixed and double m for the same n keys. What happens to the false-positive rate?", options: ['It goes down', 'It goes up', 'It stays the same', 'False negatives appear'], answer: 0, explain: "The array becomes less full, so a random position is less likely to be 1." },
      { q: "Why can a plain Bloom filter not delete a key by clearing its k bits?", options: ['Other keys may share those bits, so they would become false negatives', 'Clearing bits is an expensive operation', 'The hash functions cannot be recomputed', 'Deletion would increase false positives only'], answer: 0, explain: "Bits are shared. A counting Bloom filter tracks how many keys use each position, which makes deletion safe." },
    ],
    practical: { task: "Run the program. What answer does it print for vlan121?", accept: ['possibly present', 'vlan121: possibly present'], hint: "Its three positions are 10, 23 and 4.", explain: "All three bits were set by other keys (mgmt0, eth1/vlan10, eth0), so the filter cannot rule it out: a false positive." },
  }),
];
