import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-dfs split into 4 parts: recursive DFS, the same search with an explicit stack, cycle detection, components.
// Parts 1 and 2 use the same 5-vertex graph (A-B A-C B-D C-D D-E); neighbours are tried in order A..E.
export const parts: Lesson[] = [
  L({
    id: 'm7-dfs.1', title: 'Recursive DFS',
    summary: 'Depth-first search follows one path as deep as it can, and backtracks when a vertex has no unvisited neighbour left.',
    prerequisites: ['m7-graph-rep', 'm3-recursion', 'm7-stack'],
    intro: [
      "**Depth-first search** (**DFS**) explores a maze with one hand on the wall. It follows one path as far as it can go. Only at a vertex with no unvisited neighbours does it **backtrack** to the most recent vertex that still has an unexplored neighbour. This **backtracking** is the only way DFS ever turns back.",
      "The simplest version is recursive: `dfs(u)` marks u visited, then calls `dfs(v)` for each unvisited neighbour v. Each call returns only after everything reachable through v has been explored, and **that return is the backtrack**. The edges along which DFS reaches new vertices form the **DFS tree**.",
      "Two moments matter for every vertex: its **discovery**, when DFS first arrives, and its **finish**, when every vertex reachable from it is done and its call returns. The program prints both, indented by the recursion depth.",
    ],
    terms: [
      { term: 'DFS', meaning: 'Depth-first search: follow one path deep, backtrack when stuck.' },
      { term: 'Backtracking', meaning: 'Returning to the previous vertex to try its next neighbour. In recursive DFS, a function return.' },
      { term: 'Discovery / finish', meaning: 'When DFS first reaches a vertex / when everything below it has been fully explored.' },
      { term: 'DFS tree', meaning: 'The edges along which DFS discovered new vertices.' },
    ],
    lab: { id: 'graph', props: { algo: 'dfs' }, caption: 'Choose a start vertex and step. Each step shows the recursion stack, the visited marks, the visit order so far, and the parent edges that form the DFS tree. Watch where the search backtracks.' },
    program: { code: `#include <stdio.h>

#define V 5   // A..E; neighbours are tried in the order A..E

// undirected graph: A-B A-C B-D C-D D-E  (A-B-D-C-A is a cycle)
int adj[V][V] = {
    {0, 1, 1, 0, 0},   // A
    {1, 0, 0, 1, 0},   // B
    {1, 0, 0, 1, 0},   // C
    {0, 1, 1, 0, 1},   // D
    {0, 0, 0, 1, 0},   // E
};
int visited[V];

void dfs(int u, int depth) {
    visited[u] = 1;
    printf("%*s%c\\n", 2 * depth, "", 'A' + u);   // discovery, indented by depth
    for (int v = 0; v < V; v++)
        if (adj[u][v] && !visited[v])
            dfs(v, depth + 1);           // go deep before trying u's next neighbour
    printf("%*s%c done\\n", 2 * depth, "", 'A' + u);  // finish: return = backtrack
}

int main(void) {
    dfs(0, 0);                           // start at A
    return 0;
}
`, note: '%*s prints an empty string padded to 2 * depth spaces, so each line is indented by its recursion depth. Open the call stack while stepping: its depth is the length of the current DFS path. A goes to B, B to D, D to C. C\'s neighbours A and D are visited, so C finishes and the call returns to D, which then tries its next neighbour, E.' },
    internals: [
      "**Recurse.** Recursive DFS keeps its state in stack frames. Each frame of dfs(u) holds u and the loop variable v, which says which neighbour to try next. Backtracking is simply a return to the caller's frame, which continues its loop where it stopped.",
      "**Cost.** Every vertex is discovered once and every adjacency list is scanned once: O(V + E) with lists, O(V²) with a matrix, the same as BFS. BFS and DFS reach the same vertices; only the order and the tree differ. DFS trees are deep and narrow.",
      "**Depth limit.** The recursion depth can reach V (a graph that is one long chain). With millions of vertices that can overflow the thread stack (8 MiB by default for the main thread on Linux). The next part removes the recursion.",
    ],
    experiments: [
      "Example 1: on the program's graph DFS discovers A B D C E. BFS from A on the same graph would give A B C D E. DFS reaches C last-but-one because it goes deep through B and D first.",
      "Example 2: after C is discovered (depth 3), its neighbours A and D are already visited, so \"C done\" follows at once. Control returns to dfs(D), which still has E to try.",
      "Example 3: on a path A-B-C-D, DFS from A nests four calls deep: dfs(A) calls dfs(B) calls dfs(C) calls dfs(D). The finishes come in reverse order: D, C, B, A.",
      "In the program, start from E (dfs(4, 0)). Predict the discovery order (E D B A C) before you run it.",
      "In the lab, run DFS and BFS from the same start. Which tree is deeper?",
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
      { q: 'Recursive DFS from A, neighbours tried in alphabetical order. What does it print?', code: `#include <stdio.h>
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
`, options: ['ACEBD', 'ACDEB', 'ACEDB', 'ADCEB'], answer: 0, explain: 'A -> C (first neighbour) -> E (C\'s first unvisited neighbour) -> B. B has no new neighbours, back to E, back to C, back to A, which still has D.' },
      { q: 'In recursive DFS, what is backtracking?', options: ['A return from dfs(v) to the caller, which tries its next neighbour', 'Clearing visited[] and starting again', 'Popping the queue', 'Going to the start vertex'], answer: 0, explain: 'The caller\'s frame still holds its loop variable, so after the return it continues with its next neighbour.' },
      { q: 'In the lesson program, which vertex finishes first?', options: ['C', 'A', 'E', 'D'], answer: 0, explain: 'C is the first vertex reached that has no unvisited neighbours, so its call returns first. E finishes next, then D, B and A.' },
      { q: 'With adjacency lists, what is the running time of DFS?', options: ['O(V + E)', 'O(V²)', 'O(V × E)', 'O(E log V)'], answer: 0, explain: 'Each vertex is discovered once and each adjacency list is scanned once, as in BFS.' },
    ],
    practical: { task: 'Change the call in main to dfs(4, 0) (start at E) and run. In what order are the vertices discovered? (Type the letters separated by spaces.)', accept: ['e d b a c', 'edbac'], hint: 'E has one neighbour, D; D\'s first unvisited neighbour is B.', explain: 'E -> D -> B -> A -> C. C is reached from A; D still has C, but it is visited by then.' },
  }),

  L({
    id: 'm7-dfs.2', title: 'Explicit stack',
    summary: 'DFS without recursion: pop a vertex, skip it if already seen, otherwise mark it and push its unvisited neighbours.',
    prerequisites: ['m7-dfs.1'],
    intro: [
      "Recursive DFS always continues from the most recently discovered vertex. \"Most recent first\" is exactly a **stack** (**LIFO**, last in, first out), and in the recursive version the call stack plays that role. The same search can use an **explicit stack**, an array the program manages itself, which avoids deep recursion.",
      "The loop: push the start. While the stack is not empty, pop a vertex. **If it is already seen, skip it**. Otherwise mark it, print it, and push its unseen neighbours.",
      "A vertex can be pushed more than once, by two different neighbours, before it is popped. The check at pop time skips the extra copies. To make the lowest letter come out first, the neighbours are pushed in reverse order, because the last one pushed is the first one popped.",
    ],
    terms: [
      { term: 'Stack (LIFO)', meaning: 'Last in, first out: push and pop at the same end (the top).' },
      { term: 'Explicit stack', meaning: 'An array managed by the program itself, instead of the call stack.' },
    ],
    program: { code: `#include <stdio.h>

#define V 5   // A..E

// undirected graph: A-B A-C B-D C-D D-E  (A-B-D-C-A is a cycle)
int adj[V][V] = {
    {0, 1, 1, 0, 0},   // A
    {1, 0, 0, 1, 0},   // B
    {1, 0, 0, 1, 0},   // C
    {0, 1, 1, 0, 1},   // D
    {0, 0, 0, 1, 0},   // E
};
int seen[V];
int stack[V * V];   // a vertex can be pushed more than once; V*V slots is plenty

int main(void) {
    int top = 0;
    stack[top++] = 0;                    // push the start, A
    printf("pop order:");
    while (top > 0) {
        int u = stack[--top];            // pop the newest entry
        if (seen[u]) {                   // an extra copy of a finished vertex: skip it
            printf(" (%c again)", 'A' + u);
            continue;
        }
        seen[u] = 1;
        printf(" %c", 'A' + u);
        for (int v = V - 1; v >= 0; v--) // push in reverse so the lowest letter pops first
            if (adj[u][v] && !seen[v])
                stack[top++] = v;
    }
    printf("\\n");
    return 0;
}
`, note: 'stack[0..top-1] holds the waiting vertices; stack[--top] pops the newest. Step it on the graph from part 1 and watch the stack: after D is popped it holds C, E, C (C was pushed by A and again by D). The newer C is popped first; the older copy is popped at the very end and skipped, printed as (C again).' },
    internals: [
      "**Allocate.** A global (or malloc'd) array is not limited by the thread stack, so this version can handle paths of millions of vertices where recursion would overflow.",
      "**Size the stack.** A vertex can be pushed once per edge that reaches it, so the stack can hold more than V entries: up to about 2E. The program reserves V*V slots, which is always enough here.",
      "**Match the order.** With neighbours pushed in reverse order and the seen check made at pop time, this version discovers vertices in exactly the same order as the recursive one (A B D C E here). Marking at push time instead, as BFS does, keeps the stack within V entries but does not always follow the recursive order.",
    ],
    experiments: [
      "Example 1: pop A, push C then B. The stack is [C B] with B on top, so B is popped next: reverse pushing makes the lowest letter come out first.",
      "Example 2: pop D (its unseen neighbours are E and C). The stack becomes [C E C]. The top C is popped and marked; later the bottom C is popped again and skipped, because seen[C] is already 1.",
      "Example 3: pushing in increasing order instead (v = 0 .. V-1) gives the pop order A C D E B: still a depth-first order, just a different one.",
      "Remove the printf inside the if (seen[u]) block, and count how many entries are popped in total (6) against the number of vertices (5).",
      "Add the edge A-E (adj[0][4] and adj[4][0]). Predict the output before you run it (A B D C E (C again) (E again): A now pushes E too, and that copy is skipped at the end).",
    ],
    debug: {
      brief: "Iterative DFS over A..E prints C twice: A B D C E C. Each vertex should appear once. Step it and watch the stack after D is popped.",
      code: `#include <stdio.h>

#define V 5   // A..E

// undirected graph: A-B A-C B-D C-D D-E  (A-B-D-C-A is a cycle)
int adj[V][V] = {
    {0, 1, 1, 0, 0},   // A
    {1, 0, 0, 1, 0},   // B
    {1, 0, 0, 1, 0},   // C
    {0, 1, 1, 0, 1},   // D
    {0, 0, 0, 1, 0},   // E
};
int seen[V];
int stack[V * V];

int main(void) {
    int top = 0;
    stack[top++] = 0;
    printf("pop order:");
    while (top > 0) {
        int u = stack[--top];
        seen[u] = 1;
        printf(" %c", 'A' + u);
        for (int v = V - 1; v >= 0; v--)
            if (adj[u][v] && !seen[v])
                stack[top++] = v;
    }
    printf("\\n");
    return 0;
}
`,
      hint: "C is pushed by A and again by D. What happens when the second copy is popped?",
      rootCause: "A vertex can sit on the stack twice, because it is pushed by each neighbour that sees it unvisited before it is popped. Nothing checks seen[u] after the pop, so the old copy of C is processed again (printed and its neighbours scanned).",
      fix: "Right after the pop, skip vertices that are already seen: if (seen[u]) continue;",
    },
    quiz: [
      { q: 'The lesson program with the neighbours pushed in INCREASING order (for v = 0; v < V; v++). What does it print?', code: `#include <stdio.h>

#define V 5   // A..E

// undirected graph: A-B A-C B-D C-D D-E  (A-B-D-C-A is a cycle)
int adj[V][V] = {
    {0, 1, 1, 0, 0},   // A
    {1, 0, 0, 1, 0},   // B
    {1, 0, 0, 1, 0},   // C
    {0, 1, 1, 0, 1},   // D
    {0, 0, 0, 1, 0},   // E
};
int seen[V];
int stack[V * V];   // a vertex can be pushed more than once; V*V slots is plenty

int main(void) {
    int top = 0;
    stack[top++] = 0;                    // push the start, A
    printf("pop order:");
    while (top > 0) {
        int u = stack[--top];            // pop the newest entry
        if (seen[u]) {                   // an extra copy of a finished vertex: skip it
            printf(" (%c again)", 'A' + u);
            continue;
        }
        seen[u] = 1;
        printf(" %c", 'A' + u);
        for (int v = 0; v < V; v++)
            if (adj[u][v] && !seen[v])
                stack[top++] = v;
    }
    printf("\\n");
    return 0;
}
`, options: ['pop order: A C D E B (B again)', 'pop order: A B D C E (C again)', 'pop order: A B C D E', 'pop order: A C D B E'], answer: 0, explain: 'A pushes B then C, so C pops first. C pushes D; D pushes B and E, and E pops. Then B is popped and marked, and the older copy of B is skipped.' },
      { q: 'Why would you write DFS with an explicit stack instead of recursion?', options: ['A very long path would need very deep recursion and could overflow the call stack', 'The explicit stack visits fewer vertices', 'Recursion cannot detect cycles', 'The explicit stack makes DFS O(V)'], answer: 0, explain: 'Recursion depth can reach V. For millions of vertices that exceeds the default 8 MiB stack; a global or heap array does not have that limit.' },
      { q: 'In this version, why can the stack need more than V slots?', options: ['A vertex is pushed once by each neighbour that sees it unvisited, so it can be on the stack several times', 'The start vertex is pushed V times', 'Each pop pushes the popped vertex back', 'It cannot: V slots are always enough'], answer: 0, explain: 'Vertices are marked when popped, not when pushed, so duplicates are possible. Up to about 2E entries can be pushed in total.' },
      { q: 'Neighbours B, C and D are pushed in that order. Which one is popped first?', options: ['D', 'B', 'C', 'It depends on the graph'], answer: 0, explain: 'A stack is last in, first out: D was pushed last.' },
    ],
    practical: { task: 'Run the program. Which vertex appears as "(… again)"? (Type the letter.)', accept: ['c'], hint: 'Which vertex was pushed by two different neighbours?', explain: 'C was pushed by A and by D. The copy from D is popped and marked first; the copy from A is skipped.' },
  }),

  L({
    id: 'm7-dfs.3', title: 'Cycle detection',
    summary: 'In an undirected graph, DFS finds a cycle when it meets an already-visited vertex other than the one it came from.',
    prerequisites: ['m7-dfs.2'],
    intro: [
      "DFS can tell whether a graph contains a **cycle**. In an undirected graph, suppose DFS at u sees a neighbour v that is already visited. If v is the vertex DFS just came from, u's **parent** in the DFS tree, that is only the same edge seen from the other end. If it is any other vertex, v was reached by some other route, and that route plus the edge u-v closes a cycle. Such an edge is a **back edge**.",
      "The rule: **a visited neighbour that is not the parent means a cycle**. So the recursive function takes one more argument, the vertex it came from: `has_cycle(u, parent)`. It skips the neighbour equal to parent, reports a cycle on any other visited neighbour, and otherwise recurses with u as the new parent. The start has no parent, so it gets -1.",
      "A graph without cycles is a forest (a set of trees). So this test also tells you whether an undirected graph is a tree.",
    ],
    terms: [
      { term: 'Cycle', meaning: 'A path that returns to its start without reusing an edge.' },
      { term: 'Parent (in DFS)', meaning: 'The vertex from which DFS reached u. The edge back to it is not a cycle.' },
      { term: 'Back edge', meaning: 'An edge to an ancestor in the DFS tree (but not the parent). It closes a cycle.' },
    ],
    program: { code: `#include <stdio.h>

#define V 4   // A..D
int adj[V][V];
int visited[V];

void add_edge(int u, int v) { adj[u][v] = 1; adj[v][u] = 1; }

// 1 if a cycle is reachable from u; parent = the vertex we came from (-1 at the start)
int has_cycle(int u, int parent) {
    visited[u] = 1;
    for (int v = 0; v < V; v++) {
        if (!adj[u][v] || v == parent) continue;   // no edge, or the edge we arrived by
        if (visited[v]) return 1;                  // reached again by another route
        if (has_cycle(v, u)) return 1;
    }
    return 0;
}

int main(void) {
    add_edge(0, 1); add_edge(1, 2); add_edge(2, 3);   // A-B-C-D: a path
    printf("A-B-C-D: cycle %d\\n", has_cycle(0, -1));
    add_edge(3, 1);                                   // D-B closes B-C-D-B
    for (int i = 0; i < V; i++) visited[i] = 0;
    printf("plus D-B: cycle %d\\n", has_cycle(0, -1));
    return 0;
}
`, note: 'add_edge writes both cells of the matrix. The first search runs on the path A-B-C-D: every visited neighbour it sees is its own parent, so it returns 0. After D-B is added, the search goes A -> B -> C -> D and at D finds B: visited, and not D\'s parent (C), so the cycle B-C-D-B is reported.' },
    internals: [
      "**Cover every component.** has_cycle(0, -1) explores only the component of A. To test the whole graph, call it from every still-unvisited vertex, as the components part does.",
      "**Assume a simple graph.** The test expects no edge from a vertex to itself and no two edges between the same pair. Two parallel edges u-v form a cycle of length 2, but the parent check would skip both.",
      "**Directed graphs.** Details (optional): in a DIRECTED graph the parent rule is not enough. Use three colours: white (not seen), grey (on the current recursion path), black (finished). An edge to a GREY vertex leads back up the current path, a back edge, and proves a cycle. An edge to a black vertex is harmless: that part is finished and leads no further back.",
    ],
    experiments: [
      "Example 1: path A-B-C-D. At B, the visited neighbour A is B's parent, so it is skipped; the same at C and D. No cycle: result 0.",
      "Example 2: add D-B. DFS goes A -> B -> C -> D. At D, neighbour B is visited and D's parent is C, not B: cycle B-C-D-B, result 1.",
      "Example 3: edges A-B and a triangle C-D-E. has_cycle(0, -1) returns 0, because DFS from A explores only {A, B} and never meets the triangle.",
      "In the program, add the edge A-D instead of D-B. Predict the result (1: A-B-C-D-A is a cycle).",
      "Directed edges A->B and B->A: in the three-colour method, B sees A grey, so it is a cycle. Directed edges A->B, A->C and C->B: C sees B black, so it is not.",
    ],
    debug: {
      brief: "The first graph is the path A-B-C-D, which has no cycle, yet the program prints cycle 1 for it. Step has_cycle and look at the first visited neighbour it finds.",
      code: `#include <stdio.h>

#define V 4   // A..D
int adj[V][V];
int visited[V];

void add_edge(int u, int v) { adj[u][v] = 1; adj[v][u] = 1; }

// 1 if a cycle is reachable from u; parent = the vertex we came from (-1 at the start)
int has_cycle(int u, int parent) {
    visited[u] = 1;
    for (int v = 0; v < V; v++) {
        if (!adj[u][v]) continue;
        if (visited[v]) return 1;                  // reached again by another route
        if (has_cycle(v, u)) return 1;
    }
    return 0;
}

int main(void) {
    add_edge(0, 1); add_edge(1, 2); add_edge(2, 3);   // A-B-C-D: a path
    printf("A-B-C-D: cycle %d\\n", has_cycle(0, -1));
    add_edge(3, 1);                                   // D-B closes B-C-D-B
    for (int i = 0; i < V; i++) visited[i] = 0;
    printf("plus D-B: cycle %d\\n", has_cycle(0, -1));
    return 0;
}
`,
      hint: "When dfs is at B, having come from A, is the visited neighbour A evidence of a cycle?",
      rootCause: "The check skips non-edges but not the edge back to the parent. At B, neighbour A is visited only because DFS just came from A along the same edge, so every undirected edge looks like a cycle the moment it is followed.",
      fix: "Skip the parent: if (!adj[u][v] || v == parent) continue;",
    },
    quiz: [
      { q: 'What does this program print?', code: `#include <stdio.h>
#define V 5
int adj[V][V], visited[V];
void add_edge(int u, int v) { adj[u][v] = 1; adj[v][u] = 1; }
int has_cycle(int u, int parent) {
    visited[u] = 1;
    for (int v = 0; v < V; v++) {
        if (!adj[u][v] || v == parent) continue;
        if (visited[v]) return 1;
        if (has_cycle(v, u)) return 1;
    }
    return 0;
}
int main(void) {
    add_edge(0, 1);                                  // A-B
    add_edge(2, 3); add_edge(3, 4); add_edge(4, 2);  // C-D-E-C
    printf("%d\\n", has_cycle(0, -1));
    return 0;
}
`, options: ['0', '1', '2', 'It loops forever'], answer: 0, explain: 'has_cycle(0, -1) explores only A\'s component, {A, B}, which has no cycle. The triangle C-D-E is never visited.' },
      { q: 'During DFS of an UNDIRECTED graph, u finds a neighbour v that is already visited and v is not u\'s parent. What does that prove?', options: ['The graph contains a cycle', 'The graph is disconnected', 'v has degree 1', 'Nothing; this always happens'], answer: 0, explain: 'v was reached by some other route, so that route plus the edge u-v forms a cycle.' },
      { q: 'In a DIRECTED graph, which edge proves a cycle during DFS?', options: ['An edge to a vertex that is grey (still on the recursion path)', 'Any edge to a visited vertex', 'An edge to a black (finished) vertex', 'An edge to an unvisited vertex'], answer: 0, explain: 'A grey vertex is an ancestor of the current one, so the edge leads back up the path: a cycle. Edges to finished vertices can occur without any cycle.' },
      { q: 'Why does has_cycle skip the neighbour equal to parent?', options: ['It is the same undirected edge DFS just arrived by, not a second route', 'The parent is never visited', 'To make DFS faster', 'Because the parent has degree 1'], answer: 0, explain: 'An undirected edge is seen from both ends. Without the skip, every edge would look like a cycle.' },
    ],
    practical: { task: 'Replace add_edge(3, 1) with add_edge(3, 0) (the edge D-A) and run. What does the second line print?', accept: ['plus d-b: cycle 1', 'cycle 1', '1'], hint: 'A-B-C-D plus D-A: is that a loop?', explain: 'A-B-C-D-A is a cycle. At D, neighbour A is visited and is not D\'s parent C, so has_cycle returns 1 (the label still says D-B).' },
  }),

  L({
    id: 'm7-dfs.4', title: 'Components',
    summary: 'Starting a DFS from every still-unvisited vertex counts the connected components and labels each vertex with its component.',
    prerequisites: ['m7-dfs.3'],
    intro: [
      "A DFS from one vertex visits exactly the vertices reachable from it: its **connected component**. Whatever is still unvisited afterwards belongs to other components.",
      "So to find all components, loop over the vertices. **Every still-unvisited vertex starts a new component**: run DFS from it, give everything it reaches the same **component label**, then add 1 to the count. Vertices already reached by an earlier DFS are skipped.",
      "Afterwards, two vertices are connected (there is a path between them) exactly when they carry the same label. That check costs O(1).",
    ],
    terms: [
      { term: 'Connected component', meaning: 'A maximal set of mutually reachable vertices (undirected graphs).' },
      { term: 'Component label', meaning: 'comp[v]: the number of the component v belongs to.' },
    ],
    program: { code: `#include <stdio.h>

#define V 7   // A..G

// undirected graph: A-B A-C B-D C-D D-E F-G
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

void dfs(int u, int c) {
    visited[u] = 1;
    comp[u] = c;
    for (int v = 0; v < V; v++)
        if (adj[u][v] && !visited[v])
            dfs(v, c);
}

int main(void) {
    int count = 0;
    for (int s = 0; s < V; s++)
        if (!visited[s]) {               // s was not reached: it starts a new component
            dfs(s, count);
            count++;
        }
    printf("components: %d\\n", count);
    for (int u = 0; u < V; u++)
        printf("%c in component %d\\n", 'A' + u, comp[u]);
    printf("same component? A,E: %d  A,G: %d\\n", comp[0] == comp[4], comp[0] == comp[6]);
    return 0;
}
`, note: 'Step main\'s loop. s = 0 (A) is unvisited, so dfs labels A, B, C, D and E with 0. s = 1 to 4 are skipped. s = 5 (F) starts component 1, which also takes G. s = 6 is skipped. The count is 2.' },
    internals: [
      "**Visit once.** Each vertex is visited by exactly one DFS, and every adjacency list is scanned once in total. Labelling all components costs O(V + E) with lists, O(V²) with a matrix: the same as a single DFS over the whole graph.",
      "**Any search works.** BFS works just as well: any search that visits exactly one component per start finds the components.",
      "**Directed graphs.** Details (optional): in a DIRECTED graph, \"can reach each other\" is not symmetric. The matching idea, strongly connected components, needs a different algorithm (Tarjan's or Kosaraju's). This lesson is about undirected graphs.",
    ],
    experiments: [
      "Example 1: the program's graph has edges A-B A-C B-D C-D D-E and F-G, so two components: {A, B, C, D, E} and {F, G}.",
      "Example 2: remove the edge D-E (adj[3][4] and adj[4][3] = 0). E is isolated, so there are 3 components: {A, B, C, D}, {E} and {F, G}. E gets label 1 and F, G get 2, because the loop reaches E first.",
      "Example 3: a graph with 6 vertices and no edges has 6 components: each DFS visits only its own start.",
      "Add the edge E-F (adj[4][5] and adj[5][4] = 1). Predict the count (1) and the same-component line.",
      "Print the order in which vertices are labelled by adding a printf inside dfs.",
    ],
    debug: {
      brief: "The graph has two components, {A, B, C, D, E} and {F, G}, but the program prints components: 7, and says A and E are in different components.",
      code: `#include <stdio.h>

#define V 7   // A..G

// undirected graph: A-B A-C B-D C-D D-E F-G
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

void dfs(int u, int c) {
    visited[u] = 1;
    comp[u] = c;
    for (int v = 0; v < V; v++)
        if (adj[u][v] && !visited[v])
            dfs(v, c);
}

int main(void) {
    int count = 0;
    for (int s = 0; s < V; s++) {
        dfs(s, count);
        count++;
    }
    printf("components: %d\\n", count);
    printf("same component? A,E: %d  A,G: %d\\n", comp[0] == comp[4], comp[0] == comp[6]);
    return 0;
}
`,
      hint: "Which vertices does main start a DFS from?",
      rootCause: "main calls dfs(s, count) for every s, even when s was already reached. Each call relabels the vertices it reaches: dfs(4, 4) from E finds all neighbours visited, so only E itself gets label 4, while A keeps label 0. Each of the 7 calls adds 1 to count.",
      fix: "Start a DFS only from an unvisited vertex: if (!visited[s]) { dfs(s, count); count++; }",
    },
    quiz: [
      { q: 'How many connected components does this program report?', code: `#include <stdio.h>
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
`, options: ['3', '2', '6', '1'], answer: 0, explain: '{0, 1}, {2} on its own, and {3, 4, 5}. An isolated vertex is a component too.' },
      { q: 'After labelling, comp[u] == comp[v]. What does that tell you?', options: ['There is a path between u and v', 'u and v are joined by an edge', 'u and v have the same degree', 'The graph has a cycle'], answer: 0, explain: 'Same component means reachable from each other, possibly through many edges, not necessarily directly.' },
      { q: 'A graph has 5 vertices and no edges. How many components?', options: ['5', '0', '1', '4'], answer: 0, explain: 'Each vertex can reach only itself, so each is its own component.' },
      { q: 'What does labelling all components cost with adjacency lists?', options: ['O(V + E)', 'O(V × (V + E))', 'O(V²)', 'O(E²)'], answer: 0, explain: 'Each vertex is visited by one DFS only, and each list is scanned once in total.' },
    ],
    practical: { task: 'In the program, remove the edge D-E by setting adj[3][4] and adj[4][3] to 0. How many components does it print now?', accept: ['3', 'three', 'components: 3'], hint: 'E loses its only edge.', explain: 'The components become {A, B, C, D}, {E} and {F, G}: 3.' },
  }),
];
