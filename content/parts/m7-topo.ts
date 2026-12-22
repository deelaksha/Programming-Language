import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-topo split into 2 one-idea lessons: Kahn's algorithm, then DFS finish order. Both programs use the
// same 5-step build graph and state their tie-break rule, so every run prints the same order.
export const parts: Lesson[] = [
  L({
    id: 'm7-topo.1', title: "Kahn ordering",
    summary: "Kahn's algorithm outputs a task only when all its prerequisites are done. If a cycle makes that impossible, it stops early.",
    prerequisites: ['m7-bfs', 'm7-dfs'],
    intro: [
      'Many problems are about dependencies: compile before linking, install a library before the package that needs it. Draw each task as a vertex and each "u must happen before v" as a directed edge u->v: that is a **dependency graph**. A **topological order** lists all the vertices so that **every edge points forwards**: u appears before v.',
      "**Kahn's algorithm** works like a to-do list. A vertex's **in-degree** is the number of edges coming into it: how many prerequisites it still waits for. Put every vertex with in-degree 0 in a queue; those can run now. Then repeat: take the vertex at the front, output it, and lower the in-degree of each vertex it points to. A vertex whose in-degree reaches 0 joins the back of the queue.",
      'Often several vertices are ready at once, so a graph can have many valid orders. To make the output predictable, this lesson fixes the **tie-break rule**: the vertices that start ready enter the queue in increasing vertex number, later ones enter in the order they become ready, and the queue is first in, first out.',
      'If the queue empties before every vertex is output, the leftover vertices all still wait for one another. The graph contains a **directed cycle**, and no topological order exists. A directed graph with no cycle is a **DAG**.',
    ],
    terms: [
      { term: 'Topological order', meaning: 'An ordering of the vertices in which every edge u->v has u before v.' },
      { term: 'In-degree', meaning: 'The number of edges entering a vertex: how many prerequisites it has.' },
      { term: "Kahn's algorithm", meaning: 'Repeatedly output a vertex with in-degree 0 and remove its outgoing edges.' },
      { term: 'Tie-break rule', meaning: 'The fixed choice of which ready vertex goes next when several are ready.' },
      { term: 'DAG', meaning: 'Directed acyclic graph: directed edges and no directed cycle.' },
      { term: 'Dependency graph', meaning: 'A graph whose edges mean "must come before".' },
    ],
    lab: { id: 'graph', props: { algo: 'topo', preset: 'dag' }, caption: "Kahn's algorithm on a DAG: before stepping, write down which vertices start in the queue. Step to see the in-degree table, the queue of ready vertices and the growing output order. Then switch to the preset with a cycle and watch the algorithm stop before every vertex is output." },
    program: { code: `#include <stdio.h>

#define V 5
// 0 fetch, 1 configure, 2 docs, 3 compile, 4 package; adj[u][v] == 1 means u before v
int adj[V][V] = { {0, 1, 1, 0, 0}, {0, 0, 0, 1, 0}, {0, 0, 0, 0, 1}, {0, 0, 0, 0, 1}, {0, 0, 0, 0, 0} };
char *name[V] = {"fetch", "configure", "docs", "compile", "package"};

int main(void) {
    int indeg[V] = {0}, queue[V], head = 0, tail = 0, out = 0;
    for (int u = 0; u < V; u++)                 // in-degree = number of incoming edges
        for (int v = 0; v < V; v++) indeg[v] += adj[u][v];
    for (int v = 0; v < V; v++)
        if (indeg[v] == 0) queue[tail++] = v;   // no prerequisites: ready now
    printf("order:");
    while (head < tail) {
        int u = queue[head++];                  // oldest ready vertex first
        printf(" %s", name[u]);
        out++;
        for (int v = 0; v < V; v++)             // u is done: each v it points to loses one
            if (adj[u][v] && --indeg[v] == 0) queue[tail++] = v;
    }
    printf("\\noutput %d of %d\\n", out, V);
    return 0;
}
`, note: 'Watch indeg[] and queue[] in the Variables panel. At the start only fetch has in-degree 0. Taking fetch lowers configure and docs to 0, and they join the queue in that order (the scan goes 0 to 4). The last line compares how many vertices were output with V: 5 of 5 means there was no cycle.' },
    internals: [
      '**Trace.** The in-degrees start as fetch 0, configure 1, docs 1, compile 1, package 2. fetch frees configure and docs. configure frees compile. docs lowers package to 1, and compile lowers it to 0. Order: fetch configure docs compile package.',
      '**Cost.** Computing in-degrees reads every edge once, and every vertex is dequeued once and has its outgoing edges scanned once: O(V + E) with adjacency lists. With the adjacency matrix used here, both parts scan whole rows, so the cost is O(V²).',
      '**Cycle.** Every vertex on a cycle has an edge coming in from another vertex on the same cycle. None of them can be output first, so none of their in-degrees ever reaches 0, and the queue runs dry. So Kahn\'s algorithm sorts and detects cycles in the same pass. Tools such as `make` report a "circular dependency" in this situation.',
    ],
    experiments: [
      'Example 1: edges A->B, A->C, B->D, C->D (A=0 … D=3). Only A starts with in-degree 0. Taking A frees B and C, which join the queue as B, C. B lowers D to 1, C lowers it to 0. Output: A B C D.',
      'Example 2: add `adj[2][1] = 1;` (docs -> configure) as the first line of main. configure now waits for fetch AND docs, so taking fetch frees only docs. The order becomes fetch docs configure compile package.',
      'Example 3: add `adj[4][1] = 1;` (package -> configure) instead. configure -> compile -> package -> configure is a cycle. Taking fetch lowers configure only to 1, so the run prints `order: fetch docs` and `output 2 of 5`.',
      'In the lab, pause when the queue holds two vertices. Would taking the other one first still give a valid order?',
    ],
    debug: {
      brief: 'This build graph is a simple chain fetch -> configure -> compile -> package with no cycle, but the program prints only fetch and then claims there is a cycle. Step it and watch indeg[1].',
      code: `#include <stdio.h>

#define V 4   // 0 fetch, 1 configure, 2 compile, 3 package: a chain, no cycle
int adj[V][V] = { {0, 1, 0, 0}, {0, 0, 1, 0}, {0, 0, 0, 1}, {0, 0, 0, 0} };
char *name[V] = {"fetch", "configure", "compile", "package"};

int main(void) {
    int indeg[V] = {0}, queue[V], head = 0, tail = 0, out = 0;
    for (int u = 0; u < V; u++)
        for (int v = 0; v < V; v++) indeg[v] += adj[u][v];
    for (int v = 0; v < V; v++)
        if (indeg[v] == 0) queue[tail++] = v;
    while (head < tail) {
        int u = queue[head++];
        printf("%s\\n", name[u]);
        out++;
        for (int v = 0; v < V; v++)
            if (adj[u][v] && indeg[v]-- == 0) queue[tail++] = v;
    }
    if (out < V) printf("cycle detected: only %d of %d steps can run\\n", out, V);
    return 0;
}
`,
      hint: 'Which value does indeg[v]-- give to the comparison: the old one or the new one?',
      rootCause: '`indeg[v]-- == 0` compares the OLD value, before the decrement. When configure goes from 1 to 0, the test sees 1 == 0, which is false, so configure is never queued. The queue runs dry after fetch, and out < V is misread as a cycle.',
      fix: 'Decrement first, then test: `if (adj[u][v] && --indeg[v] == 0)` (or decrement on its own line, then test `indeg[v] == 0`).',
    },
    quiz: [
      { q: 'Edges: A->B, A->C, B->D, C->D. Which of these is NOT a topological order?', options: ['A B D C', 'A B C D', 'A C B D', 'All three are valid'], answer: 0, explain: 'D must come after both B and C. In A B D C, D comes before C, so the edge C->D points backwards.' },
      { q: "Which vertices are in the queue when Kahn's algorithm starts?", options: ['Those with in-degree 0', 'Those with out-degree 0', 'The vertex with the most edges', 'All of them'], answer: 0, explain: 'In-degree 0 means no prerequisites: those tasks can be done immediately.' },
      { q: "Kahn's algorithm outputs 4 vertices of a 7-vertex graph and then the queue is empty. What do you conclude?", options: ['The graph has a directed cycle', 'The graph is disconnected', 'The 3 remaining vertices have no edges', 'The algorithm has a bug: it always outputs all vertices'], answer: 0, explain: 'Each remaining vertex still waits for a prerequisite that was never output. That only happens when they wait on each other in a cycle (or depend on vertices that do).' },
      { q: 'What is the running time of Kahn\'s algorithm with adjacency lists?', options: ['O(V + E)', 'O(V²)', 'O(E log V)', 'O(V × E)'], answer: 0, explain: 'Every edge is read once to count in-degrees and once when its source is dequeued; every vertex is queued at most once.' },
    ],
    practical: { task: 'In the program, add the line adj[2][1] = 1; (docs -> configure) as the first line of main and run it. What order does it print? (Names separated by spaces.)', accept: ['fetch docs configure compile package', 'order: fetch docs configure compile package'], hint: 'configure now waits for both fetch and docs.', explain: 'fetch frees only docs (configure still waits for docs); docs then frees configure and lowers package; configure frees compile, and compile frees package.' },
  }),

  L({
    id: 'm7-topo.2', title: 'DFS ordering',
    summary: 'Depth-first search gives a topological order too: list the vertices in reverse of the order in which they finish.',
    prerequisites: ['m7-topo.1'],
    intro: [
      'Depth-first search gives a second route to a topological order. A vertex **finishes** when DFS has explored everything reachable from it and the call dfs(u) returns. Record each vertex at that moment: the list you get is the **finish order**.',
      '**Reverse the finish order and you have a topological order.** The reason: for an edge u->v in a DAG, dfs(u) cannot return until v has been visited and has finished. So v always finishes before u. Reversed, u comes before v, which is exactly what the edge asks for.',
      'Do not confuse it with the **discovery order**, the order in which DFS first visits the vertices. That one is not a topological order in general.',
      'As with Kahn, the result depends on choices, so this lesson fixes the tie-break rule: DFS starts from the unvisited vertices in increasing number, and each vertex visits its neighbours in increasing number.',
    ],
    terms: [
      { term: 'Finish', meaning: 'The moment dfs(u) returns, after everything reachable from u has been explored.' },
      { term: 'Finish order', meaning: 'The order in which DFS finishes the vertices. Reversed, it is a topological order of a DAG.' },
      { term: 'Discovery order', meaning: 'The order in which DFS first visits the vertices. In general it is NOT a topological order.' },
    ],
    lab: { id: 'graph', props: { algo: 'dfs', preset: 'directed' }, caption: 'DFS on a directed graph with no cycle. Step it and watch the finish order grow: a vertex is added only when all its outgoing edges have been explored. Write the finish order backwards and check that every edge in the drawing points forwards in it.' },
    program: { code: `#include <stdio.h>

#define V 5
// 0 fetch, 1 configure, 2 docs, 3 compile, 4 package; adj[u][v] == 1 means u before v
int adj[V][V] = { {0, 1, 1, 0, 0}, {0, 0, 0, 1, 0}, {0, 0, 0, 0, 1}, {0, 0, 0, 0, 1}, {0, 0, 0, 0, 0} };
char *name[V] = {"fetch", "configure", "docs", "compile", "package"};
int visited[V], finish[V], nfin = 0;

void dfs(int u) {
    visited[u] = 1;
    for (int v = 0; v < V; v++)                 // neighbours in increasing number
        if (adj[u][v] && !visited[v]) dfs(v);
    finish[nfin++] = u;                         // u finishes after everything it leads to
}

int main(void) {
    for (int u = 0; u < V; u++)                 // start from every unvisited vertex, 0 first
        if (!visited[u]) dfs(u);
    printf("finish:");
    for (int i = 0; i < V; i++) printf(" %s", name[finish[i]]);
    printf("\\norder:");
    for (int i = V - 1; i >= 0; i--) printf(" %s", name[finish[i]]);
    printf("\\n");
    return 0;
}
`, note: 'Same build graph as the previous part. Step into dfs and watch the call stack: fetch calls configure, which calls compile, which calls package. package has no outgoing edges, so it is the first to finish. The second loop prints finish[] backwards. The order differs from Kahn\'s (docs before configure), and both are valid.' },
    internals: [
      '**Trace.** dfs(fetch) visits configure, then compile, then package. package finishes, then compile, then configure. Back in fetch, docs is visited; its only edge leads to package, already visited, so docs finishes, then fetch. Finish order: package compile configure docs fetch. Reversed: fetch docs configure compile package.',
      '**Cost.** Each vertex is visited once and each edge is examined once: O(V + E) with adjacency lists, O(V²) with the matrix used here. Recording the finish takes O(1), so the topological order comes at no extra cost.',
      '**Cycles.** This plain version never notices a cycle: it prints some order even when none is valid. To detect one, give each vertex three states: unvisited, in progress (dfs(u) is on the call stack) and finished. Meeting an in-progress vertex along an edge means the edges led back to a vertex on the current path: a cycle.',
    ],
    experiments: [
      'Example 1: edges A->B, A->C, B->D, C->D. dfs(A) visits B, then D. D finishes, then B. Then C: D is already visited, so C finishes, then A. Finish order D B C A; reversed, A C B D, a valid order.',
      'Example 2: in the program, make the neighbour loop count down (`for (int v = V - 1; v >= 0; v--)`). fetch now visits docs first, and the run prints `order: fetch configure compile docs package`: different, and still valid.',
      'Example 3: add `adj[4][1] = 1;` (package -> configure, a cycle) as the first line of main. The program still prints `order: fetch docs configure compile package`, but the edge package -> configure points backwards in it. Plain finish-order DFS does not detect cycles.',
      'In the lab, compare the discovery order with the finish order. Which one, reversed, gives a valid order?',
    ],
    debug: {
      brief: 'To dress you need socks before shoes, underwear before trousers and trousers before shoes. The program prints `dressing order: socks shoes underwear trousers`, which puts shoes on before trousers. Step dfs() and look at when seq[] is written.',
      code: `#include <stdio.h>

#define V 4   // 0 socks, 1 shoes, 2 underwear, 3 trousers
int adj[V][V] = { {0, 1, 0, 0}, {0, 0, 0, 0}, {0, 0, 0, 1}, {0, 1, 0, 0} };
char *name[V] = {"socks", "shoes", "underwear", "trousers"};
int visited[V], seq[V], n = 0;

void dfs(int u) {
    visited[u] = 1;
    seq[n++] = u;                               // record u
    for (int v = 0; v < V; v++)
        if (adj[u][v] && !visited[v]) dfs(v);
}

int main(void) {
    for (int u = 0; u < V; u++)
        if (!visited[u]) dfs(u);
    printf("dressing order:");
    for (int i = 0; i < V; i++) printf(" %s", name[seq[i]]);
    printf("\\n");
    return 0;
}
`,
      hint: 'Is u recorded when it is discovered or when it finishes?',
      rootCause: 'seq[] is written when dfs(u) starts, so it holds the discovery order, which is not a topological order. DFS from socks reaches shoes before trousers has even been discovered, so shoes is listed before trousers although trousers -> shoes is an edge.',
      fix: 'Record u after the loop (when it finishes) and print seq[] backwards: underwear trousers socks shoes.',
    },
    quiz: [
      { q: 'With the DFS method, how do you get a topological order?', options: ['Reverse the order in which vertices finish', 'Use the discovery order', 'Sort vertices by out-degree', 'Use the BFS distance'], answer: 0, explain: 'For an edge u->v, v finishes before u. Reversing the finish order puts u first.' },
      { q: 'Edges 0->1 and 0->2 only. DFS starts at 0 and visits neighbours in increasing number. What is the finish order?', options: ['1 2 0', '0 1 2', '2 1 0', '0 2 1'], answer: 0, explain: 'dfs(0) visits 1, which finishes at once, then 2, which finishes; then 0 finishes. Reversed: 0 2 1, a valid order.' },
      { q: 'In a DAG with the edge u->v, which statement is always true during DFS?', options: ['v finishes before u', 'u finishes before v', 'v is discovered before u', 'u and v finish at the same time'], answer: 0, explain: 'Whether v is visited from u or was visited earlier, it has finished before dfs(u) returns.' },
      { q: 'The plain finish-order program is run on a graph that has a cycle. What happens?', options: ['It prints an order, but some edge points backwards in it', 'It loops forever', 'It prints nothing', 'It reports the cycle'], answer: 0, explain: 'visited[] stops the recursion, so it ends normally, but no valid order exists. Detecting the cycle needs the in-progress state.' },
    ],
    practical: { task: 'In the program, change the neighbour loop in dfs to count down: for (int v = V - 1; v >= 0; v--). What does the "order:" line print now? (Names separated by spaces.)', accept: ['fetch configure compile docs package', 'order: fetch configure compile docs package'], hint: 'fetch now visits docs (2) before configure (1).', explain: 'dfs(fetch) visits docs, then package: package and docs finish. Then configure visits compile: compile and configure finish, then fetch. Finish: package docs compile configure fetch; reversed: fetch configure compile docs package.' },
  }),
];
