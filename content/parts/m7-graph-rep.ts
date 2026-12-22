import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-graph-rep split into 3 parts: the vocabulary of graphs (from an edge list), then the two ways to store one.
// All three programs use the same 5-vertex graph: A-B A-C B-C B-D D-E.
export const parts: Lesson[] = [
  L({
    id: 'm7-graph-rep.1', title: 'Graph edges',
    summary: 'A graph is vertices joined by edges. Degree, paths, cycles and components describe its shape.',
    prerequisites: ['m3-arrays', 'm7-complexity'],
    intro: [
      "A **graph** is a set of **vertices** (also called nodes) joined by **edges**. Lists and trees are special graphs. A general graph lets any vertex connect to any other, so it can loop back to where you started. Graphs model anything made of things and connections: routers and links, web pages and hyperlinks, tasks and their prerequisites.",
      "An edge is either **undirected** (A-B can be travelled both ways, like an Ethernet cable) or **directed** (A->B only, like \"A must finish before B\"). In a **weighted graph** every edge also carries a **weight**: a cost, a distance or a delay. The **degree** of a vertex is the number of edges that touch it. A directed graph splits it into **out-degree** (edges leaving) and **in-degree** (edges arriving).",
      "A **path** is a sequence of vertices in which each consecutive pair is joined by an edge. A **cycle** is a path that returns to its start without reusing an edge. An undirected graph is **connected** when every vertex can reach every other. Otherwise it splits into **connected components**: islands with no edge between them.",
      "In code, vertices are numbered 0..V-1 (A = 0, B = 1, ...). The simplest way to write a graph down is an **edge list**: one pair of vertex numbers per edge.",
    ],
    terms: [
      { term: 'Vertex (node)', meaning: 'One object in the graph, numbered 0..V-1 in code. V is the number of vertices.' },
      { term: 'Edge', meaning: 'A connection between two vertices. E is the number of edges.' },
      { term: 'Directed / undirected', meaning: 'A directed edge u->v goes one way; an undirected edge u-v goes both ways.' },
      { term: 'Weighted graph', meaning: 'Every edge carries a number: a cost, distance or delay.' },
      { term: 'Degree', meaning: 'The number of edges touching a vertex. Directed graphs have in-degree and out-degree.' },
      { term: 'Path / cycle', meaning: 'A chain of edges; a cycle is a path that comes back to its start.' },
      { term: 'Connected component', meaning: 'A largest group of vertices that can all reach each other.' },
      { term: 'Edge list', meaning: 'An array with one {u, v} pair per edge.' },
    ],
    program: { code: `#include <stdio.h>

#define V 5   // vertices A..E are numbered 0..4
#define E 5   // number of undirected edges

int edges[E][2] = {{0, 1}, {0, 2}, {1, 2}, {1, 3}, {3, 4}};  // A-B A-C B-C B-D D-E
int deg[V];   // degree: how many edges touch each vertex

int main(void) {
    for (int i = 0; i < E; i++) {
        int u = edges[i][0], v = edges[i][1];
        printf("edge %d: %c-%c\\n", i, 'A' + u, 'A' + v);
        deg[u]++;                    // an edge touches BOTH of its ends
        deg[v]++;
    }
    int sum = 0;
    for (int u = 0; u < V; u++) {
        printf("degree of %c: %d\\n", 'A' + u, deg[u]);
        sum += deg[u];
    }
    printf("sum of degrees: %d = 2 x %d edges\\n", sum, E);
    return 0;
}
`, note: 'edges[i] is one undirected edge as a pair of vertex numbers; \'A\' + u turns a number back into a letter. Step the first loop and watch deg[]: every edge adds 1 at BOTH of its ends. The last line checks the handshake rule: the degrees add up to twice the number of edges.' },
    internals: [
      "**Count degrees.** The handshake rule: in an undirected graph every edge adds 1 to the degree of each of its two ends, so **the sum of all degrees is exactly 2E**. Here 2 + 3 + 2 + 2 + 1 = 10 = 2 × 5.",
      "**Query the list.** An edge list is compact (2E numbers) and easy to read from a file, but it answers almost no question quickly. To find B's neighbours, or to ask \"is there an edge C-D?\", you must scan all E pairs. The next two parts store the same edges in forms built for those questions.",
      "**Trace the shape.** This graph has one cycle, A-B-C-A, and it is connected: from A you reach B and C directly, D through B, and E through D. Removing the edge D-E would split it into two components, {A, B, C, D} and {E}.",
    ],
    experiments: [
      "Example 1: the edge list {0, 1}, {1, 2} is the path A-B-C. Degrees: A 1, B 2, C 1. The sum 4 is 2 × 2 edges.",
      "Example 2: directed edges A->B, A->C and C->A. A has out-degree 2 (A->B, A->C) and in-degree 1 (C->A). B has out-degree 0 and in-degree 1.",
      "Example 3: vertices A..F with edges A-B, B-C and D-E form three connected components: {A, B, C}, {D, E} and {F}. A vertex with no edges is a component on its own.",
      "In the program, add a sixth edge {2, 3} (C-D) and set E to 6. Predict the new degrees of C and D, and the sum, before you run it.",
      "Find the cycle in the program's graph by hand. Then name an edge whose removal breaks it without disconnecting anything.",
    ],
    debug: {
      brief: "B touches the edges A-B, B-C and B-D, so its degree should be 3, and the degrees should add up to 10. The program prints 2 for B and a sum of 5.",
      code: `#include <stdio.h>

#define V 5   // vertices A..E are numbered 0..4
#define E 5   // number of undirected edges

int edges[E][2] = {{0, 1}, {0, 2}, {1, 2}, {1, 3}, {3, 4}};  // A-B A-C B-C B-D D-E
int deg[V];   // degree: how many edges touch each vertex

int main(void) {
    for (int i = 0; i < E; i++) {
        int u = edges[i][0], v = edges[i][1];
        deg[u]++;
    }
    int sum = 0;
    for (int u = 0; u < V; u++) {
        printf("degree of %c: %d\\n", 'A' + u, deg[u]);
        sum += deg[u];
    }
    printf("sum of degrees: %d (expected 10)\\n", sum);
    return 0;
}
`,
      hint: "An undirected edge u-v touches two vertices. How many degrees does the loop increase per edge? (gcc -Wall also has a clue.)",
      rootCause: "The loop adds 1 only to deg[u], the first vertex of each pair. B-C and B-D count for B, but A-B (where B is the second vertex) does not, and C and E are never counted at all. The sum comes out as E instead of 2E. gcc -Wall warns that v is unused, which points at the missing line.",
      fix: "Count both ends: deg[u]++; deg[v]++;",
    },
    quiz: [
      { q: 'An undirected graph has 7 edges. What is the sum of the degrees of all its vertices?', options: ['14', '7', '49', 'It depends on V'], answer: 0, explain: 'Each edge contributes 1 to the degree of each of its two ends: sum = 2E = 14.' },
      { q: 'Edges: A-B, B-C, C-A, C-D. Which of these is a cycle?', options: ['A-B-C-A', 'A-B-C-D', 'C-D-C', 'B-C-D'], answer: 0, explain: 'A-B-C-A returns to its start using three different edges. C-D-C reuses the one edge C-D, so it is not a cycle.' },
      { q: 'Directed edges: A->B, A->C, C->A. What is the in-degree of A?', options: ['1', '2', '3', '0'], answer: 0, explain: 'Only C->A arrives at A. A->B and A->C leave A: they give A an out-degree of 2.' },
      { q: 'Vertices A..F, edges A-B, B-C, D-E. How many connected components?', options: ['3', '2', '6', '1'], answer: 0, explain: '{A, B, C}, {D, E} and {F}. F has no edges, so it is a component by itself.' },
    ],
    practical: { task: 'Run the program. What degree does it print for vertex B?', accept: ['3', 'degree of b: 3'], hint: 'B is an end of A-B, B-C and B-D.', explain: 'Three edges touch B, so its degree is 3.' },
  }),

  L({
    id: 'm7-graph-rep.2', title: 'Adjacency matrix',
    summary: 'A V x V array with mat[u][v] = 1 for each edge answers "is there an edge u-v?" in O(1), but always costs V² cells.',
    prerequisites: ['m7-graph-rep.1'],
    intro: [
      "An **adjacency matrix** is a grid of yes/no answers. It stores a graph as a V x V array: `mat[u][v]` is 1 when the edge u-v exists and 0 otherwise (a weighted graph can store the weight in the cell). Row u describes the edges of vertex u.",
      "An undirected edge u-v can be travelled both ways, so it sets two cells, `mat[u][v]` and `mat[v][u]`. The matrix of an undirected graph is therefore a **symmetric matrix**: mirrored across its diagonal. A directed edge u->v sets only `mat[u][v]`.",
      "The matrix answers \"is there an edge u-v?\" with one array read: O(1). The price is size: **a matrix always has V² cells, however few edges exist**. A **dense** graph, with close to V² edges, fills them. Most real graphs are **sparse** (E is much smaller than V²), so most cells are 0.",
    ],
    terms: [
      { term: 'Adjacency matrix', meaning: 'A V x V array: cell [u][v] says whether (or how heavily) u connects to v.' },
      { term: 'Symmetric matrix', meaning: 'mat[u][v] == mat[v][u] for every u and v: true for undirected graphs.' },
      { term: 'Sparse / dense', meaning: 'Sparse: far fewer edges than V². Dense: close to V² edges.' },
    ],
    lab: { id: 'graph', props: { algo: 'rep' }, caption: 'Click an edge to add or remove it, and watch the adjacency matrix: each undirected edge changes two cells, mirrored across the diagonal.' },
    program: { code: `#include <stdio.h>

#define V 5   // A..E
#define E 5

int edges[E][2] = {{0, 1}, {0, 2}, {1, 2}, {1, 3}, {3, 4}};  // A-B A-C B-C B-D D-E
int mat[V][V];   // adjacency matrix: mat[u][v] == 1 when the edge u-v exists

int main(void) {
    int ones = 0;
    for (int i = 0; i < E; i++) {
        int u = edges[i][0], v = edges[i][1];
        mat[u][v] = 1;               // undirected: store BOTH directions
        mat[v][u] = 1;
    }
    printf("  A B C D E\\n");
    for (int u = 0; u < V; u++) {
        printf("%c", 'A' + u);
        for (int v = 0; v < V; v++) {
            printf(" %d", mat[u][v]);
            ones += mat[u][v];
        }
        printf("\\n");
    }
    printf("edge B-D? %d  edge C-D? %d\\n", mat[1][3], mat[2][3]);  // one array read each
    printf("cells: %d  ones: %d\\n", V * V, ones);  // each edge is stored twice
    return 0;
}
`, note: 'The first loop turns the edge list from part 1 into the matrix: two cells per edge. Count the 0s in the printed matrix: 15 of the 25 cells carry no edge. The edge test on the last-but-one line is a single array read each.' },
    internals: [
      "**Address.** A C 2-D array `int mat[V][V]` is one block of V*V ints laid out row by row, so `mat[u][v]` is at offset (u*V + v)*4 bytes. Reading one cell is one address calculation and one load: that is why the edge test is O(1).",
      "**Size.** For V = 10,000 an int matrix needs 10,000 × 10,000 × 4 = 400,000,000 bytes (about 400 MB), whatever the number of edges. A bit matrix (one bit per cell) cuts that by 32, but it is still O(V²).",
      "**Scan a row.** Visiting the neighbours of u means reading the whole row u: O(V), even if u has one neighbour. An algorithm that visits every neighbour of every vertex therefore costs O(V²) with a matrix.",
    ],
    experiments: [
      "Example 1: adding the edge C-D (vertices 2 and 3) sets mat[2][3] and mat[3][2] to 1. Two cells, mirrored across the diagonal.",
      "Example 2: a vertex with degree 0 has a row of only 0s (and, in an undirected graph, a column of only 0s).",
      "Example 3: for directed edges A->B and B->C, the matrix holds 1 in mat[0][1] and mat[1][2] only. mat[1][0] stays 0, so the matrix is not symmetric. Row u sums to the out-degree of u, column v to the in-degree of v.",
      "In the lab, choose the directed preset and check whether mat[u][v] equals mat[v][u].",
      "In the program, add the edge {2, 3} and set E to 6. Predict the printed ones count (12).",
    ],
    debug: {
      brief: "An undirected graph has edges A-B, B-C and B-D, so B should have degree 3. The program reports a different degree and says there is no edge B-A. Step it and watch the matrix.",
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
      rootCause: "add_edge stores only mat[u][v]. An undirected edge must be visible from both ends, so mat[v][u] stays 0: B-A reads 0, and B's row has only B-C and B-D, giving degree 2. The matrix of an undirected graph must be symmetric.",
      fix: "Write both directions: mat[u][v] = 1; mat[v][u] = 1;  (Only a DIRECTED graph stores one cell per edge.)",
    },
    quiz: [
      { q: 'This adjacency matrix describes an undirected graph. What does the program print?', code: `#include <stdio.h>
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
`, options: ['4', '8', '3', '16'], answer: 0, explain: 'There are 8 ones, but every undirected edge appears twice (mat[u][v] and mat[v][u]). 8 / 2 = 4 edges: A-B, A-C, B-C, B-D.' },
      { q: 'A graph has 1,000 vertices and 3,000 edges. Roughly how much memory does an int adjacency matrix need?', options: ['About 4 MB (1,000,000 cells × 4 bytes)', 'About 12 KB (3,000 edges × 4 bytes)', 'About 4 KB', 'It depends on the number of edges'], answer: 0, explain: 'A matrix always has V × V = 1,000,000 cells, edges or not. With 4-byte ints that is 4,000,000 bytes.' },
      { q: 'In the adjacency matrix of a DIRECTED graph, what does the sum of row u give?', options: ['The out-degree of u', 'The in-degree of u', 'The number of components', 'The total degree of the graph'], answer: 0, explain: 'Row u holds mat[u][v] for every v, that is, the edges leaving u. A column sum gives the in-degree.' },
      { q: 'With an adjacency matrix, what does it cost to check whether the edge u-v exists?', options: ['O(1)', 'O(V)', 'O(E)', 'O(V²)'], answer: 0, explain: 'It is a single read of mat[u][v].' },
    ],
    practical: { task: 'Add the edge {2, 3} (C-D) to the edge list and set E to 6. Run it. What does the program print for "edge C-D?"', accept: ['1'], hint: 'mat[2][3] is now set by the first loop.', explain: 'The new edge sets mat[2][3] and mat[3][2], so the test reads 1.' },
  }),

  L({
    id: 'm7-graph-rep.3', title: 'Adjacency list',
    summary: 'Adjacency lists keep only each vertex\'s neighbours: V + 2E entries, and a vertex\'s neighbours are visited in O(degree).',
    prerequisites: ['m7-graph-rep.2'],
    intro: [
      "An **adjacency list** keeps, for each vertex, a list of its neighbours and nothing else. Vertex B of our graph has the list A C D; E has just D. Edges that do not exist cost nothing.",
      "In an undirected graph each edge u-v appears in two lists: v in u's list and u in v's. So the lists hold 2E entries in total, plus one list head per vertex: memory **O(V + E)**. For a sparse graph that is far less than the V² cells of a matrix. 10,000 routers with 4 links each give 20,000 edges: 40,000 list entries instead of 100,000,000 matrix cells.",
      "The trade-off flips. Visiting all neighbours of u costs O(degree(u)), the length of its list. But checking one edge u-v means scanning u's list, also O(degree(u)) instead of O(1). Most graph algorithms visit every neighbour of every vertex, so with lists they run in O(V + E) time.",
    ],
    terms: [
      { term: 'Adjacency list', meaning: 'For each vertex, a list of its neighbours only.' },
      { term: 'O(V + E)', meaning: 'Cost proportional to the number of vertices plus the number of edges.' },
    ],
    lab: { id: 'graph', props: { algo: 'rep' }, caption: 'Click an edge to add or remove it, and watch the adjacency lists: each undirected edge adds one entry to each of two lists. Compare their size with the matrix.' },
    program: { code: `#include <stdio.h>

#define V 5   // A..E
#define E 5

int edges[E][2] = {{0, 1}, {0, 2}, {1, 2}, {1, 3}, {3, 4}};  // A-B A-C B-C B-D D-E
int adj[V][V];   // the list of u is adj[u][0..deg[u]-1]
int deg[V];      // length of each list = degree

int main(void) {
    for (int i = 0; i < E; i++) {
        int u = edges[i][0], v = edges[i][1];
        adj[u][deg[u]++] = v;        // append v to u's list
        adj[v][deg[v]++] = u;        // and u to v's list
    }
    int entries = 0;
    for (int u = 0; u < V; u++) {
        printf("%c:", 'A' + u);
        for (int k = 0; k < deg[u]; k++)   // only the neighbours that exist
            printf(" %c", 'A' + adj[u][k]);
        printf("\\n");
        entries += deg[u];
    }
    printf("list entries: %d = 2 x %d edges\\n", entries, E);
    return 0;
}
`, note: 'Each list is a row of adj[] plus its length in deg[]: adj[u][deg[u]++] = v stores v at the end of u\'s list and grows it by one. Step the first loop and watch the lists grow in edge-list order. Printing reads only deg[u] entries per vertex, never the unused slots.' },
    internals: [
      "**Store.** This program imitates lists with a fixed `adj[V][V]` array plus `deg[]`, so it can be stepped without malloc; the array itself still has V² slots. Real code uses one growable array per vertex, or linked lists of small structs (`struct edge { int to; int weight; struct edge *next; }`) from malloc. Either way the total size is V list heads plus 2E entries.",
      "**Order.** A list holds neighbours in the order the edges were added, not sorted. Algorithms that print vertices in neighbour order (BFS and DFS, next) therefore depend on how the lists were built.",
      "**Choose.** Pick by size and by the question asked most often: a link-state routing protocol keeps a per-router list of links (lists), while a small, dense table such as VLAN-to-port membership can be a matrix or bitmap.",
    ],
    experiments: [
      "Example 1: adding the edges D-E, B-D and A-D in that order gives D the list E B A. Each new neighbour is appended at the end.",
      "Example 2: a graph with 1,000 vertices and 3,000 undirected edges has 6,000 list entries (2E), against 1,000,000 cells for a matrix.",
      "Example 3: to test the edge C-D, scan C's list (A B). D is not there, so the answer is 0 after 2 comparisons. With a matrix it would be one read of mat[2][3].",
      "In the program, add the edge {2, 3}. Predict C's and D's new lists before you run it (C: A B D, D: B E C).",
      "Change the order of the edge list and run again: the same graph prints different list orders.",
    ],
    debug: {
      brief: "The graph has no edge E-A, but has_edge(4, 0) returns 1. B-D and C-D are answered correctly. Step has_edge(4, 0).",
      code: `#include <stdio.h>

#define V 5   // A..E
#define E 5

int edges[E][2] = {{0, 1}, {0, 2}, {1, 2}, {1, 3}, {3, 4}};  // A-B A-C B-C B-D D-E
int adj[V][V];
int deg[V];

int has_edge(int u, int v) {     // scan u's list for v
    for (int k = 0; k < V; k++)
        if (adj[u][k] == v) return 1;
    return 0;
}

int main(void) {
    for (int i = 0; i < E; i++) {
        int u = edges[i][0], v = edges[i][1];
        adj[u][deg[u]++] = v;
        adj[v][deg[v]++] = u;
    }
    printf("B-D? %d  C-D? %d  E-A? %d\\n", has_edge(1, 3), has_edge(2, 3), has_edge(4, 0));
    return 0;
}
`,
      hint: "How many entries of E's list are real neighbours, and how many does the loop read?",
      rootCause: "has_edge scans all V slots of the row instead of only the first deg[u]. E's list has one real entry (D); the unused slots still hold 0 from zero-initialization, and 0 is vertex A, so the scan \"finds\" A.",
      fix: "Scan only the list: for (int k = 0; k < deg[u]; k++).",
    },
    quiz: [
      { q: 'What does this program print?', code: `#include <stdio.h>
int adj[5][5], deg[5];
int main(void) {
    int edges[3][2] = {{3, 4}, {1, 3}, {0, 3}};   // D-E B-D A-D
    for (int i = 0; i < 3; i++) {
        int u = edges[i][0], v = edges[i][1];
        adj[u][deg[u]++] = v;
        adj[v][deg[v]++] = u;
    }
    for (int k = 0; k < deg[3]; k++)
        printf("%c", 'A' + adj[3][k]);
    printf("\\n");
    return 0;
}
`, options: ['EBA', 'ABE', 'BE', 'E'], answer: 0, explain: 'D gets E from D-E, then B from B-D, then A from A-D, each appended at the end of its list.' },
      { q: 'An undirected graph has V = 1,000 and E = 3,000. How many entries do its adjacency lists hold in total?', options: ['6,000', '3,000', '1,000,000', '4,000'], answer: 0, explain: 'Each undirected edge appears in the lists of both its ends: 2E = 6,000.' },
      { q: 'With adjacency lists, what does it cost to check whether the edge u-v exists?', options: ['O(degree(u)): scan u\'s list', 'O(1)', 'O(V²)', 'O(E²)'], answer: 0, explain: 'The list has to be searched for v. The matrix is the representation that answers this in O(1).' },
      { q: 'An algorithm visits every neighbour of every vertex. What does that cost with adjacency lists?', options: ['O(V + E)', 'O(V²)', 'O(V × E)', 'O(E²)'], answer: 0, explain: 'Every list head is visited once (V) and every list entry once (2E). With a matrix every row must be read in full: O(V²).' },
    ],
    practical: { task: 'Run the program. What is B\'s adjacency list? (Type the letters separated by spaces.)', accept: ['a c d', 'acd', 'b: a c d'], hint: 'The line that starts with B:.', explain: 'B appears in A-B, B-C and B-D, in that order, so its list is A C D.' },
  }),
];
