import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 7, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m7-rec-backtrack split into 3 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm7-rec-backtrack.1', title: 'Subsets',
    summary: 'Choose, explore, un-choose: list every subset by deciding "in or out" for one item per level.',
    prerequisites: ['m7-rec-tree', 'm3-strings'],
    intro: [
      '**Backtracking** builds answers one decision at a time. For each possible choice: **choose** it (record it in a shared **partial answer**), **explore** (recurse to make the remaining decisions), then **un-choose** it (undo the record) so the next choice starts clean. The rule: **every choose is undone after its explore**. When every decision has been made you are at a **leaf**: print or count the answer.',
      'The recursion walks a **decision tree**. Each level is one decision, each edge one choice, each root-to-leaf path one complete candidate. At any moment the call stack holds exactly one path: the decisions made so far.',
      'A **subset** of {1, 2, 3} is any selection of its items. Decision i is "is items[i] in or out?". Two choices per level and three levels give 2³ = 8 leaves. The program puts items[i] into `chosen[]` and explores, takes it out again (`count--`), and explores without it. Trying "in" first prints {1,2,3} first and {} last.',
    ],
    terms: [
      { term: 'Backtracking', meaning: 'Build a solution step by step, and undo the last step when a branch is finished.' },
      { term: 'Choose / explore / un-choose', meaning: 'The three moves of every backtracking step: make a choice, recurse, undo the choice.' },
      { term: 'Decision tree', meaning: 'The tree of all partial answers: each level is one decision, each leaf a complete candidate.' },
      { term: 'Partial answer', meaning: 'The shared state (an array, a string) that holds the decisions on the current path.' },
      { term: 'Subset', meaning: 'Any selection of the items, from none of them to all of them. n items have 2ⁿ subsets.' },
    ],
    program: {
      code: c`#include <stdio.h>

int items[] = {1, 2, 3};
int chosen[3];                              // the current partial answer
int count = 0;                              // how many items are in it

// decide for items[i], items[i+1], ...: each one is either in or out
void subsets(int i) {
    if (i == 3) {                           // a leaf: every item decided
        printf("{");
        for (int k = 0; k < count; k++) printf(k ? ",%d" : "%d", chosen[k]);
        printf("} ");
        return;
    }
    chosen[count++] = items[i];             // choose: put items[i] in
    subsets(i + 1);                         // explore with it
    count--;                                // un-choose: take it back out
    subsets(i + 1);                         // explore without it
}

int main(void) {
    subsets(0);
    printf("\n");
    return 0;
}
`,
      note: 'The printing in the leaf is the output shell: it prints chosen[0..count-1] between braces, with a comma before every element except the first. Step through subsets and watch chosen[] and count in the Globals panel: count goes up on "choose" and back down on "un-choose". The 8 subsets print in the order {1,2,3} {1,2} {1,3} {1} {2,3} {2} {3} {}.',
    },
    internals: [
      '**Share.** The partial answer (chosen[] and count) is **shared**: every frame reads and writes the same globals. That is why un-choosing is required. Values that belong to one frame, such as i, are restored automatically when a call returns; shared state is restored only if your code restores it.',
      '**Overwrite.** chosen[count] is not cleared on un-choose. It does not need to be: only chosen[0..count-1] is ever read, and the next choose overwrites the stale entry.',
      '**Cost.** Subsets of n items produce 2ⁿ leaves and 2ⁿ⁺¹ - 1 calls in total, but the recursion depth is only n + 1. Like Fibonacci, the cost is in the number of calls, not in stack space.',
    ],
    experiments: [
      'Example 1: the first leaf. subsets(0) chooses 1, subsets(1) chooses 2, subsets(2) chooses 3, and subsets(3) is a leaf with count 3: it prints {1,2,3}. Back in subsets(2), count-- removes 3, and subsets(3) prints {1,2}.',
      'Example 2: the path to {2}. At level 0 take the "out" branch for 1 (count back to 0), at level 1 the "in" branch for 2 (chosen[0] = 2, count 1), at level 2 the "out" branch for 3. The leaf prints {2}, the 6th subset.',
      'Example 3: count the calls for 3 items. Level 0 has 1 call, level 1 has 2, level 2 has 4, and level 3 has 8 leaves: 15 calls in total, of which 8 print.',
      'In the program, swap the two explore halves so the "out" branch runs first (call subsets(i + 1), then choose, explore, un-choose). Predict which subset prints first now.',
    ],
    debug: {
      brief: 'This subset generator should print 8 different subsets of {1, 2, 3}, but the sets keep growing: {1,2,3} {1,2,3} {1,2,3,3} ... and the last one has 7 numbers. Step it and watch count.',
      code: c`#include <stdio.h>

int items[] = {1, 2, 3};
int chosen[8];
int count = 0;

void subsets(int i) {
    if (i == 3) {
        printf("{");
        for (int k = 0; k < count; k++) printf(k ? ",%d" : "%d", chosen[k]);
        printf("} ");
        return;
    }
    chosen[count++] = items[i];
    subsets(i + 1);
    subsets(i + 1);
}

int main(void) {
    subsets(0);
    printf("\n");
    return 0;
}
`,
      hint: 'After the first explore returns, is items[i] still in chosen[]?',
      rootCause: 'The un-choose step `count--;` is missing. Every item added stays in the partial answer, so the "out" branch still contains it, and the shared state keeps growing across branches: 7 chooses, never undone.',
      fix: 'Undo the choice between the two explores: `count--;` after the first `subsets(i + 1);`.',
    },
    quiz: [
      { q: 'With the subsets function extended to 4 items, how many subsets are printed?', options: ['16', '8', '4', '24'], answer: 0, explain: 'Each item is in or out: 2⁴ = 16 leaves, including the empty set.' },
      { q: 'In the program, what is the last subset printed?', options: ['{}', '{1,2,3}', '{3}', '{1}'], answer: 0, explain: 'The "out" branch is explored second at every level, so the path that leaves every item out comes last.' },
      { q: 'In the program, what is the second subset printed?', options: ['{1,2}', '{1,3}', '{1}', '{2,3}'], answer: 0, explain: 'After {1,2,3}, the deepest decision changes first: 3 is taken out, giving {1,2}.' },
      { q: 'Why does the program need `count--;` but no line to restore i?', options: ['count is shared by all frames; each frame has its own copy of i', 'i is a global and count is not', 'count-- only makes it faster', 'i is restored by printf'], answer: 0, explain: 'Parameters are per frame and come back unchanged when a call returns. count is one global shared by every frame, so changes to it must be undone by hand.' },
    ],
    practical: { task: 'Change items[] to {4, 5, 6} and run. What is the first subset printed?', accept: ['{4,5,6}', '{4, 5, 6}'], hint: 'The "in" branch is tried first at every level.', explain: 'Taking every item gives the first leaf: {4,5,6}.' },
  }),

  L({
    id: 'm7-rec-backtrack.2', title: 'Permutations',
    summary: 'Fix one position at a time by swapping each remaining character into it, and swap it back after exploring.',
    prerequisites: ['m7-rec-backtrack.1'],
    intro: [
      'A **permutation** is an ordering of all the items. For "ABC", decision i is "which character goes in position i?". Position 0 has 3 choices, position 1 has 2, position 2 has 1, so there are 3 × 2 × 1 = 6 leaves. n distinct items have **n! (n factorial)** permutations.',
      'The **swap** trick keeps the partial answer inside the string itself. Characters s[0..i-1] are already fixed; s[i..] are still free. For each k from i to the end: swap s[i] and s[k] (choose s[k] for position i), permute the rest from i + 1 (explore), then swap them back (un-choose).',
      '**The swap back is the backtracking step.** Without it the string is left in a different order when the loop moves on to the next k, and the next choice picks the wrong character.',
    ],
    terms: [
      { term: 'Permutation', meaning: 'An ordering of all the items. n distinct items have n! permutations.' },
      { term: 'n! (n factorial)', meaning: 'n × (n - 1) × ... × 1: 3! = 6, 4! = 24.' },
      { term: 'Swap', meaning: 'Exchange two elements through a temporary variable: t = x; x = y; y = t;' },
    ],
    program: {
      code: c`#include <stdio.h>

int leaves = 0;

// fix position i, then permute the rest
void perms(char s[], int i) {
    if (s[i] == '\0') {                     // every position fixed: a leaf
        leaves++;
        printf("%s ", s);
        return;
    }
    for (int k = i; s[k] != '\0'; k++) {
        char t = s[i]; s[i] = s[k]; s[k] = t;     // choose s[k] for position i
        perms(s, i + 1);                          // explore
        t = s[i]; s[i] = s[k]; s[k] = t;          // un-choose: swap back
    }
}

int main(void) {
    char s[] = "ABC";
    perms(s, 0);
    printf("\n%d permutations, and s is %s again\n", leaves, s);
    return 0;
}
`,
      note: 'Watch s in the Variables panel. It changes after each "choose" swap and returns to its earlier order after the matching swap back, so when perms(s, 0) returns, s is "ABC" again. The 6 permutations print as ABC ACB BAC BCA CBA CAB.',
    },
    internals: [
      '**Order.** The swap method does not produce dictionary order: CBA comes before CAB. When position 0 gets C (swapping s[0] and s[2]), the string becomes "CBA", and the rest is permuted from that order.',
      '**Cost.** The recursion depth is n + 1 (perms(s, 0) down to perms(s, n), which sees the terminating \'\\0\'), but the number of leaves is n!: 24 for 4 characters, 3,628,800 for 10. The cost is in the number of calls, not in stack space.',
      '**Restore.** Each frame has its own k and t, restored automatically on return. The string is shared by every frame, so every swap made before exploring must be undone after exploring.',
    ],
    experiments: [
      'Example 1: the first two leaves. perms(s, 0) with k = 0 swaps s[0] with itself ("ABC"), perms(s, 1) with k = 1 also swaps with itself, and perms(s, 2) and perms(s, 3) print ABC. Back in perms(s, 1), k = 2 swaps B and C: "ACB" is printed, then swapped back to "ABC".',
      'Example 2: the third leaf. perms(s, 0) with k = 1 swaps A and B, giving "BAC", and its first leaf is BAC. After that subtree, the swap back restores "ABC" before k = 2 is tried.',
      'Example 3: count for "ABCD". 4 choices for position 0, then 3, 2 and 1: 4 × 3 × 2 × 1 = 24 permutations, and the program would print 24 on its last line.',
      'In the program, change the string to "ABCD" and predict the 7th permutation before you run it.',
    ],
    debug: {
      brief: 'This permutation generator should print the 6 permutations of ABC, but it prints ABC and ACB twice and never prints BAC or BCA. Step through it and watch s after each recursive call returns.',
      code: c`#include <stdio.h>

void perms(char s[], int i) {
    if (s[i] == '\0') {
        printf("%s ", s);
        return;
    }
    for (int k = i; s[k] != '\0'; k++) {
        char t = s[i]; s[i] = s[k]; s[k] = t;
        perms(s, i + 1);
    }
}

int main(void) {
    char s[] = "ABC";
    perms(s, 0);
    printf("\n");
    return 0;
}
`,
      hint: 'When perms(s, 1) returns, is s the same string it was before the swap that preceded the call?',
      rootCause: 'The un-choose step is missing. Swaps made inside deeper calls are never undone, so when the loop continues, s is not in the order the loop expects, and the next swap picks the wrong character. The output is ABC ACB CAB CBA ABC ACB.',
      fix: 'Swap back right after the recursive call: `t = s[i]; s[i] = s[k]; s[k] = t;`. Every change to shared state made before exploring must be undone after exploring.',
    },
    quiz: [
      { q: 'What is the 4th permutation printed by the swap-based perms on "ABC"?', options: ['BCA', 'BAC', 'CAB', 'CBA'], answer: 0, explain: 'The order is ABC ACB BAC BCA CBA CAB.' },
      { q: 'How many permutations does perms print for "ABCD"?', options: ['24', '16', '12', '4'], answer: 0, explain: '4! = 4 × 3 × 2 × 1 = 24.' },
      { q: 'What does s hold after perms(s, 0) returns in the program?', options: ['"ABC"', '"CAB"', '"CBA"', 'An empty string'], answer: 0, explain: 'Every swap is undone by its matching swap back, so the string ends in its original order.' },
      { q: 'What is the maximum number of perms frames on the stack at once for "ABC"?', options: ['4', '3', '6', '7'], answer: 0, explain: 'perms(s, 0), perms(s, 1), perms(s, 2) and the leaf perms(s, 3): n + 1 = 4.' },
    ],
    practical: { task: 'Change the string to "ABCD" and run. What number does the last line start with?', accept: ['24'], hint: 'n! for n = 4.', explain: '4 × 3 × 2 × 1 = 24 permutations.' },
  }),

  L({
    id: 'm7-rec-backtrack.3', title: 'N-Queens',
    summary: 'Place one queen per row and abandon a branch as soon as a queen clashes. Pruning is what makes backtracking practical.',
    prerequisites: ['m7-rec-backtrack.2'],
    intro: [
      'The **N-Queens** puzzle: place N queens on an N × N chessboard so that no two share a row, a column or a diagonal. Backtracking places one queen per row, from row 0 down. Decision r is "which column for the queen in row r?", recorded in `col[r]`.',
      '**Pruning** makes this practical. Before placing a queen at (r, c), check it against the queens in rows 0..r-1. If it clashes, skip that column: no leaf below it could be valid, so the whole branch is never built. **Prune a branch the moment it breaks a rule.** A row in which every column clashes is a **dead end**, and the search backs up to the previous row. On a 4 × 4 board there are 4⁴ = 256 ways to put one queen in each row, but only 2 are valid, and the search tests just 60 squares to find both.',
      'The **diagonal test**: two squares are on the same diagonal exactly when their row distance equals their column distance. Rows never clash, because exactly one queen is placed per row.',
    ],
    terms: [
      { term: 'Pruning', meaning: 'Abandoning a branch as soon as it breaks a rule, without exploring anything below it.' },
      { term: 'Dead end', meaning: 'A row in which every column clashes, so the search backs up to the previous row.' },
      { term: 'Diagonal test', meaning: 'Rows p and r clash on a diagonal when |col[p] - c| == r - p.' },
    ],
    program: {
      code: c`#include <stdio.h>
#define N 4
int col[N];                         // col[r] = column of the queen in row r
int solutions = 0, tested = 0;

int safe(int r, int c) {            // can a queen go at (r, c), given rows 0..r-1?
    tested++;
    for (int p = 0; p < r; p++)     // same column, or same diagonal (row gap == column gap)
        if (col[p] == c || col[p] - c == r - p || c - col[p] == r - p) return 0;
    return 1;
}

void place(int r) {
    if (r == N)                     // every row has a queen: a solution
        printf("solution %d: %d %d %d %d\n", ++solutions, col[0], col[1], col[2], col[3]);
    else
        for (int c = 0; c < N; c++)
            if (safe(r, c)) { col[r] = c; place(r + 1); }   // prune, or choose and explore
}

int main(void) {
    place(0);
    printf("%d solutions, %d squares tested\n", solutions, tested);
    return 0;
}
`,
      note: 'tested counts calls to safe, the squares the search actually looks at. A solution line lists the queen\'s column for rows 0 to 3. Step through place and watch col[] in the Globals panel: when every column of a row fails, place returns and the row above tries its next column. There is no explicit un-choose: col[r] is simply overwritten by the next column tried.',
    },
    internals: [
      '**Test.** The diagonal test is written as two comparisons, `col[p] - c == r - p` and `c - col[p] == r - p`, one for each diagonal direction. Since r > p, r - p is positive, so this is |col[p] - c| == r - p.',
      '**Un-choose.** Un-choose does not always need its own line. col[r] is overwritten by the next column tried, and rows below r are never read before they are rewritten. Check that this is really true before you skip the undo step.',
      '**Prune.** Pruning changes the size of the tree, not the answer. Without the safe check, every one of the 4 + 16 + 64 + 256 = 340 squares in the full tree would be visited; with it, 60. For 8-Queens, 8⁸ = 16,777,216 full placements shrink to 15,720 squares tested, which finds all 92 solutions. With N = 5 the same program finds 10 solutions after 220 tests; with N = 6, 4 solutions after 894.',
    ],
    experiments: [
      'Example 1: the first dead end. Row 0 takes column 0. Row 1: column 0 shares the column and column 1 is on a diagonal (row gap 1, column gap 1), so column 2 is placed. Row 2: columns 0 and 2 share a column, and columns 1 and 3 are on a diagonal with a queen above. Every column fails, so place(2) returns without placing anything, and row 1 tries column 3.',
      'Example 2: check the solution 1 3 0 2. Rows 0 and 2: columns 1 and 0, row gap 2, column gap 1, no clash. Rows 1 and 3: columns 3 and 2, row gap 2, column gap 1. Rows 0 and 3: columns 1 and 2, row gap 3, column gap 1. No pair shares a column or has equal gaps.',
      'Example 3: the second solution 2 0 3 1 is the mirror image of 1 3 0 2: every column c becomes 3 - c. Mirroring a board never creates or removes a clash.',
      'In the program, remove only the two diagonal tests and predict how many "solutions" appear before you run it.',
    ],
    debug: {
      brief: 'This N-Queens search should find 2 solutions on a 4 × 4 board, but it reports 7, and the first one, 0 1 2 3, puts all four queens on one diagonal.',
      code: c`#include <stdio.h>
#define N 4
int col[N];
int solutions = 0;

int safe(int r, int c) {
    for (int p = 0; p < r; p++)
        if (col[p] == c || col[p] - c == r - p) return 0;
    return 1;
}

void place(int r) {
    if (r == N)
        printf("solution %d: %d %d %d %d\n", ++solutions, col[0], col[1], col[2], col[3]);
    else
        for (int c = 0; c < N; c++)
            if (safe(r, c)) { col[r] = c; place(r + 1); }
}

int main(void) {
    place(0);
    printf("%d solutions\n", solutions);
    return 0;
}
`,
      hint: 'Queens at (0, 0) and (1, 1): what is col[p] - c, and what is r - p?',
      rootCause: 'The test only catches one diagonal direction: col[p] - c == r - p is true when the new queen is down and to the LEFT of an earlier one. For (0, 0) and (1, 1), col[p] - c is -1 and r - p is 1, so the down-right diagonal is never checked.',
      fix: 'Check both directions: `if (col[p] == c || col[p] - c == r - p || c - col[p] == r - p) return 0;`.',
    },
    quiz: [
      { q: 'The program tries columns 0 to N-1 in each row. What is the first solution it prints for N = 4?', options: ['1 3 0 2', '2 0 3 1', '0 2 1 3', '0 1 2 3'], answer: 0, explain: 'Every attempt with the row-0 queen in column 0 fails, so the first solution starts at column 1: 1 3 0 2.' },
      { q: 'Queens at (row 0, column 1) and (row 2, column 3): do they clash?', options: ['Yes, on a diagonal: row gap 2, column gap 2', 'No: they are in different rows and columns', 'Yes, they share a column', 'Only if a third queen is between them'], answer: 0, explain: 'Equal row and column distances mean the two squares are on the same diagonal.' },
      { q: 'With N changed to 5, how many solutions does the program count?', options: ['10', '2', '5', '0'], answer: 0, explain: 'The 5 × 5 board has 10 solutions (the search tests 220 squares to find them).' },
      { q: 'Without any pruning, how many complete placements (one queen in each row) are there on a 4 × 4 board?', options: ['256', '24', '16', '2'], answer: 0, explain: '4 choices in each of 4 rows: 4⁴ = 256. Pruning means the search never builds most of them.' },
    ],
    practical: { task: 'In safe, delete the two diagonal tests so only `col[p] == c` is checked, and run. How many solutions are reported?', accept: ['24', '24 solutions'], hint: 'With only the column rule, every row needs a different column.', explain: 'Without diagonals, any ordering of the 4 columns is accepted: 4! = 24.' },
  }),
];
