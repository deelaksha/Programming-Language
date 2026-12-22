import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-unionfind split into 2 one-idea lessons: the parent array with union by rank, then path compression.
export const parts: Lesson[] = [
  L({
    id: 'm7-unionfind.1', title: 'Union by rank',
    summary: 'Union-find keeps each group as a tree in a parent array. Union by rank hangs the shorter tree under the taller one, so trees stay flat.',
    prerequisites: ['m3-arrays', 'm3-recursion', 'm7-complexity'],
    intro: [
      'Some problems only ask: **are these two things in the same group?** Are two hosts connected by some chain of links? Groups merge over time but never split, and no element is in two groups: they are **disjoint sets**. The **union-find** structure (also called **disjoint-set union**) answers with two operations. find(x) names the group x is in; union(a, b) merges the groups of a and b. (`union` is a C keyword, so the code calls it `unite`.)',
      'Each group is a tree stored in one array: parent[x] is the element above x. The **root (representative)** of the tree names the group, and a root points to itself. `find(x)` follows parent links up to the root, so **a and b are in the same group exactly when find(a) == find(b)**. `unite(a, b)` finds both roots and, if they differ, makes one root the child of the other. One array entry changes, and every member of both trees now reaches the same root.',
      'Which root goes under which? Careless linking can build a long chain, and then find costs O(n). **Union by rank** keeps a **rank** for each root, an upper bound on its tree\'s height, and always hangs the root with the smaller rank under the one with the larger rank. Only when the two ranks are equal does the new root\'s rank go up by one.',
    ],
    terms: [
      { term: 'Disjoint sets', meaning: 'Groups that share no elements: every element is in exactly one group.' },
      { term: 'parent[x]', meaning: 'The element above x in its tree; parent[x] == x for a root.' },
      { term: 'Root (representative)', meaning: 'The element that names its group: what find returns.' },
      { term: 'find(x)', meaning: 'Follow parents from x up to the root and return it.' },
      { term: 'union(a, b)', meaning: 'Merge the groups of a and b by linking one ROOT under the other.' },
      { term: 'Rank', meaning: 'An upper bound on a tree\'s height, used to decide which root goes under which.' },
    ],
    lab: { id: 'unionfind', props: { mode: 'uf' }, caption: 'Eight elements 0-7. Do union(0,1), union(2,3), union(1,3) and predict the parent array before each step. Then union two singletons and join the result with a third singleton: which root wins, and why does its rank not change the second time? (find in this lab also shows path compression, the subject of the next part.)' },
    program: { code: `#include <stdio.h>

#define N 8
int parent[N];   // parent[x] == x means x is the root of its set
int rnk[N];      // rank: an upper bound on the height of x's tree

int find(int x) {
    while (parent[x] != x) x = parent[x];   // climb to the root
    return x;
}

void unite(int a, int b) {
    int ra = find(a), rb = find(b);         // always work with the ROOTS
    if (ra == rb) return;                   // already in the same set
    if (rnk[ra] < rnk[rb]) { int t = ra; ra = rb; rb = t; }
    parent[rb] = ra;                        // shorter tree goes under the taller one
    if (rnk[ra] == rnk[rb]) rnk[ra]++;      // equal ranks: the tree grows one level
}

int main(void) {
    for (int i = 0; i < N; i++) parent[i] = i;   // 8 singleton sets
    unite(0, 1); unite(2, 3); unite(1, 3); unite(4, 0);
    printf("parent:"); for (int i = 0; i < N; i++) printf(" %d", parent[i]);
    printf("\\nrank:  "); for (int i = 0; i < N; i++) printf(" %d", rnk[i]);
    printf("\\n3 and 4 together? %d   5 and 0? %d\\n", find(3) == find(4), find(5) == find(0));
    return 0;
}
`, note: 'Watch parent[] and rnk[] in the Variables panel at each unite. unite(1, 3) joins two rank-1 trees, so root 0 becomes rank 2. unite(4, 0) names 4 first, but 4 is a rank-0 singleton, so the swap puts 4 under 0 instead of hanging the big tree under 4. Element 3 still points at 2: find(3) climbs 3 -> 2 -> 0.' },
    internals: [
      '**Store.** The whole structure is two int arrays of n entries. No pointers and no malloc: it fits naturally in C and in the cache. The number of groups is simply the number of x with parent[x] == x.',
      '**Trace.** unite(0,1) puts 1 under 0 (equal ranks, so 0 becomes rank 1); unite(2,3) puts 3 under 2. unite(1,3) finds roots 0 and 2, both rank 1: 2 goes under 0, which becomes rank 2. unite(4,0) finds roots 4 (rank 0) and 0 (rank 2), so 4 goes under 0. Result: parent 0 0 0 2 0 5 6 7. The ranks left on non-roots (rnk[2] is 1) are no longer used.',
      '**Height.** Linking roots of different rank leaves the taller tree\'s height unchanged. A tree gets one level taller only when two trees of EQUAL rank are linked, which at least doubles its size. So a tree of rank r has at least 2^r elements, its height is at most log₂ n, and find is O(log n).',
    ],
    experiments: [
      'Example 1: from 8 singletons, unite(0,1) sets parent[1] = 0 and rnk[0] = 1. Both were rank 0, so the second root goes under the first and the winner\'s rank goes up.',
      'Example 2: then unite(5, 0). Root 5 has rank 0 and root 0 has rank 1, so 5 goes under 0 and rnk[0] stays 1. The tree did not grow taller.',
      'Example 3: every successful unite cuts the number of groups by one. After unite(0,1), unite(2,3) and unite(1,3) on 8 singletons, 8 - 3 = 5 groups remain: {0,1,2,3}, {4}, {5}, {6}, {7}.',
      'In the program, add unite(2, 0); at the end of the unite calls. Predict the parent line: find(2) and find(0) are both 0, so nothing changes.',
    ],
    debug: {
      brief: '0 is united with 1, then 0 with 2, so 1 and 2 should be in the same group. The program says they are not. Step the unite() calls and watch parent[].',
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
      hint: 'After unite(0, 1), which element does parent[0] point to? What does unite(0, 2) then overwrite?',
      rootCause: 'unite() links the ELEMENT a, not its root. unite(0, 1) sets parent[0] = 1, then unite(0, 2) overwrites it with parent[0] = 2. The link 0 -> 1 is lost: 1 is a root of its own again, so find(1) = 1 and find(2) = 2.',
      fix: 'Link roots: `int ra = find(a), rb = find(b); if (ra != rb) parent[ra] = rb;` and add union by rank to keep the trees flat. Then find(1) == find(2).',
    },
    quiz: [
      { q: 'Starting from 8 singletons, with the lesson\'s unite(): unite(0, 1); unite(2, 3); unite(1, 3); What is parent[] now?', options: ['0 0 0 2 4 5 6 7', '0 0 2 2 4 5 6 7', '0 0 0 0 4 5 6 7', '1 1 3 3 4 5 6 7'], answer: 0, explain: 'parent[1] = 0, parent[3] = 2, then roots 0 and 2 have equal rank, so 2 goes under 0. Element 3 still points at 2.' },
      { q: 'You start with 10 singleton sets and perform 6 unions, all of which join different groups. How many groups remain?', options: ['4', '6', '10', '16'], answer: 0, explain: 'Each successful union merges two groups into one: 10 - 6 = 4.' },
      { q: 'What does union by rank guarantee on its own?', options: ['Tree height stays at most log₂ n', 'Every find is exactly one step', 'Trees never have more than 2 levels', 'Nothing measurable'], answer: 0, explain: 'A tree gains height only when two roots of equal rank are linked, which at least doubles its size, so height <= log₂ n.' },
      { q: 'Which operation can union-find NOT do efficiently?', options: ['Split a group into two', 'Merge two groups', 'Test whether two elements are in the same group', 'Count the groups'], answer: 0, explain: 'Merging is cheap, but the trees keep no record of which union joined what, so there is no way to undo or split.' },
    ],
    practical: { task: 'Run the program. What does the "rank:" line print? (The 8 numbers separated by spaces.)', accept: ['2 0 1 0 0 0 0 0', 'rank: 2 0 1 0 0 0 0 0'], hint: 'Only roots that won a link between two equal ranks gained rank.', explain: '0 gained rank in unite(0,1) and in unite(1,3); 2 gained rank in unite(2,3). unite(4,0) linked a rank-0 root under a rank-2 root, which changes no rank.' },
  }),

  L({
    id: 'm7-unionfind.2', title: 'Path compression',
    summary: 'Path compression points every element that find passes straight at the root. Later finds from them take one step.',
    prerequisites: ['m7-unionfind.1'],
    intro: [
      'Union by rank keeps trees at most log₂ n tall, but find still climbs the whole path every time it is called. **Path compression** adds one idea: once find has reached the root, it re-points every element it passed straight at the root. The next find from any of them takes one step.',
      'Recursion writes this in one line: `parent[x] = find(parent[x]);`. The recursive call climbs to the root and returns it. On the way back, every element on the path is overwritten with that root. Elements that were not on the path keep their old parent.',
      'With both tricks, any sequence of m operations on n elements takes O(m α(n)) time, where α is the **inverse Ackermann function**. α(n) is at most 4 for any n you could ever store. So each operation is **effectively constant time** on average: an **amortised cost**, spread over the whole sequence even if a single call is slower.',
    ],
    terms: [
      { term: 'Path compression', meaning: 'During find, point every visited element directly at the root.' },
      { term: 'Amortised cost', meaning: 'The average cost per operation over a long sequence, even if a single one is slower.' },
      { term: 'α(n)', meaning: 'The inverse Ackermann function: grows so slowly that it is at most 4 for any practical n.' },
    ],
    lab: { id: 'unionfind', props: { mode: 'uf' }, caption: 'Build a tall tree with several unions, then run find on its deepest element. Step: find climbs the parent links one at a time, then path compression re-points each of them at the root. Count how many parent links point at the root before and after.' },
    program: { code: `#include <stdio.h>

#define N 8
int parent[N], rnk[N];

int find(int x) {
    if (parent[x] != x) parent[x] = find(parent[x]);   // path compression: point at the root
    return parent[x];
}

void unite(int a, int b) {                  // union by rank, as in the previous part
    int ra = find(a), rb = find(b);
    if (ra == rb) return;
    if (rnk[ra] < rnk[rb]) { int t = ra; ra = rb; rb = t; }
    parent[rb] = ra;
    if (rnk[ra] == rnk[rb]) rnk[ra]++;
}

void show(void) { printf("parent:"); for (int i = 0; i < N; i++) printf(" %d", parent[i]); printf("\\n"); }

int main(void) {
    for (int i = 0; i < N; i++) parent[i] = i;
    unite(0, 1); unite(2, 3); unite(4, 5); unite(6, 7); unite(1, 3); unite(5, 7);
    show();
    unite(3, 7);                            // its own finds compress 3 and 7, then 4 goes under 0
    show();
    printf("find(6) = %d\\n", find(6));      // walks 6 -> 4 -> 0 and re-points 6 at 0
    show();
    return 0;
}
`, note: 'Compare the three parent lines. Between the first two, unite(3, 7) calls find(3) and find(7), which re-point 3 at 0 and 7 at 4, before 4 is linked under 0. find(6) then walks 6 -> 4 -> 0 and re-points only 6: elements 5 and 7 were not on its path, so they still point at 4.' },
    internals: [
      '**Recurse.** In the recursive find, the call chain for find(6) is find(6) -> find(4) -> find(0). find(0) returns 0; find(4) stores parent[4] = 0 (already true) and returns 0; find(6) stores parent[6] = 0. The recursion depth equals the path length, which union by rank keeps at most log₂ n.',
      '**Iterate.** An iterative version uses two passes. The first walks up to find the root; the second walks the same path again and re-points each element. It must save the next element before overwriting parent[x].',
      '**Ranks.** Compression lowers trees but never updates rnk[]. That is why rank is only an upper bound on height: it stays correct as a bound, and the O(m α(n)) analysis (proved by Tarjan) relies on exactly that.',
      '**Uses.** Network connectivity as links come up, grouping duplicate records, labelling the regions of an image, and Kruskal\'s minimum spanning tree, which uses a failed union (equal roots) to recognise an edge that would close a cycle.',
    ],
    experiments: [
      'Example 1: a chain 3 -> 2 -> 1 -> 0. find(3) returns 0 and leaves parent[3], parent[2] and parent[1] all equal to 0. A second find(3) takes one step.',
      'Example 2: in the program\'s final state, find(5) walks 5 -> 4 -> 0 and sets parent[5] = 0. The parent line then becomes 0 0 0 0 0 0 0 4: only 7 still goes through 4.',
      'Example 3: remove the assignment and write `return parent[x] == x ? x : find(parent[x]);`. find still returns the right root, but nothing is re-pointed: 3 keeps pointing at 2, 7 at 6, and the last two parent lines are both 0 0 0 2 0 4 4 6. Compression is about speed, not correctness.',
      'In the lab, run find twice on the same deep element and compare the number of steps.',
    ],
    debug: {
      brief: 'This find is meant to re-point every element on the path 4 -> 3 -> 2 -> 1 -> 0 at the root. It returns the right root, but afterwards the parent line is `0 0 1 2 0`: only element 4 was compressed. Step the second while loop.',
      code: `#include <stdio.h>

#define N 5
int parent[N] = {0, 0, 1, 2, 3};   // a chain: 4 -> 3 -> 2 -> 1 -> 0

int find(int x) {
    int r = x;
    while (parent[r] != r) r = parent[r];   // first pass: find the root
    while (x != r) {                        // second pass: re-point the path at the root
        parent[x] = r;
        x = parent[x];
    }
    return r;
}

int main(void) {
    printf("find(4) = %d\\n", find(4));
    printf("parent: %d %d %d %d %d\\n", parent[0], parent[1], parent[2], parent[3], parent[4]);
    return 0;
}
`,
      hint: 'After parent[x] = r, what does x = parent[x] give?',
      rootCause: 'parent[x] is overwritten with the root before it is read. x = parent[x] then jumps straight to the root, the loop ends, and elements 3, 2 and 1 are never visited. The old link to the next element was lost.',
      fix: 'Save the next element first: `int next = parent[x]; parent[x] = r; x = next;`. The parent line becomes 0 0 0 0 0.',
    },
    quiz: [
      { q: 'With the lesson\'s find, parent[] is 0 0 1 2 3 (the chain 4 -> 3 -> 2 -> 1 -> 0). What is parent[] after find(3)?', options: ['0 0 0 0 3', '0 0 0 0 0', '0 0 1 0 3', '0 0 1 2 3'], answer: 0, explain: 'find(3) re-points 3, 2 and 1 at 0. Element 4 was not on the path, so it still points at 3 (one more find from 4 will fix it).' },
      { q: 'With union by rank AND path compression, what is the amortised cost of an operation?', options: ['O(α(n)), effectively constant', 'O(log n) exactly', 'O(n)', 'O(1) in the worst case for every single call'], answer: 0, explain: 'Tarjan proved the O(α(n)) amortised bound. A single find can still take several steps; the average over a sequence is nearly constant.' },
      { q: 'Does path compression ever change which root find returns?', options: ['No: it only shortens paths inside the same tree', 'Yes: it can move an element to another group', 'Yes: it changes the root to the element with the highest rank', 'Only when two roots have equal rank'], answer: 0, explain: 'Every re-pointed element moves to the root of its own tree, so group membership is unchanged.' },
      { q: 'After path compression, is rnk[root] still the exact height of its tree?', options: ['Not necessarily: it is only an upper bound', 'Yes, find updates it', 'Yes, because compression never changes height', 'Rank is reset to 0 by compression'], answer: 0, explain: 'Compression can make a tree shorter, but rank is never lowered. It remains a valid upper bound.' },
    ],
    practical: { task: 'Run the program. What does the last "parent:" line print? (The numbers separated by spaces.)', accept: ['0 0 0 0 0 4 0 4', 'parent: 0 0 0 0 0 4 0 4'], hint: 'find(6) re-points only the elements on its path.', explain: 'find(6) walked 6 -> 4 -> 0 and set parent[6] = 0. Elements 5 and 7 were not on that path, so they still point at 4.' },
  }),
];
