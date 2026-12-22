import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-heap split into two parts: the heap property, then the priority queue built on it.
export const m7HeapParts: Lesson[] = [
  L({
    id: 'm7-heap.1', title: 'Heap property',
    summary: 'A min-heap is a complete binary tree in which every parent is ≤ its children, stored level by level in a plain array.',
    prerequisites: ['m7-bintree', 'm3-arrays'],
    intro: [
      'A **min-heap** is a binary tree with two rules. **Shape**: it is a **complete binary tree**, so every level is full except possibly the last, which fills from the left. **Order**: **every parent is ≤ its children**, so the root holds the minimum. That order rule is the **heap property**. Unlike a BST there is no left/right rule: the two children can come in either order. A **max-heap** reverses the comparison.',
      'Because the tree is complete, it fits in an array with no pointers: store the levels one after another, left to right. These lessons use **0-based heap indexing**: the root is a[0], and for the node at index i the left child is at `2 * i + 1`, the right child at `2 * i + 2`, and the parent at `(i - 1) / 2` (integer division).',
      'So the array 1 3 9 7 5 is the tree with root 1, children 3 (index 1) and 9 (index 2), and 7 and 5 (indexes 3 and 4) below 3. A child index ≥ n, the number of elements, means "no child there".',
    ],
    terms: [
      { term: 'Min-heap / max-heap', meaning: 'A complete binary tree where every parent is ≤ (min-heap) or ≥ (max-heap) its children.' },
      { term: 'Complete binary tree', meaning: 'All levels full except the last, which is filled from the left.' },
      { term: 'Heap property', meaning: 'The order rule: each parent is ≤ its children (in a min-heap).' },
      { term: '0-based heap indexing', meaning: 'Root at index 0; children of i at 2i + 1 and 2i + 2; parent at (i − 1) / 2.' },
    ],
    lab: { id: 'heap', caption: 'A min-heap shown as an array and as a tree, kept in sync. Insert a few values, then check in the tree that every parent is ≤ its children, and find each node\'s children in the array at 2i + 1 and 2i + 2.' },
    program: { code: `#include <stdio.h>

// 0-based min-heap check: the children of index i are 2*i + 1 and 2*i + 2
int is_min_heap(const int *a, int n) {
    for (int i = 0; i < n; i++) {
        int l = 2 * i + 1, r = 2 * i + 2;
        if (l < n && a[l] < a[i]) { printf("  a[%d]=%d < parent a[%d]=%d\\n", l, a[l], i, a[i]); return 0; }
        if (r < n && a[r] < a[i]) { printf("  a[%d]=%d < parent a[%d]=%d\\n", r, a[r], i, a[i]); return 0; }
    }
    return 1;
}

int main(void) {
    int good[] = { 1, 3, 9, 7, 5 };
    int bad[] = { 1, 3, 2, 7, 0 };
    printf("parent of 4 is %d, children of 1 are %d and %d\\n", (4 - 1) / 2, 2 * 1 + 1, 2 * 1 + 2);
    printf("good: %d\\n", is_min_heap(good, 5));
    printf("bad: %d\\n", is_min_heap(bad, 5));
    return 0;
}
`, note: 'is_min_heap visits every index and compares it with its children at 2*i + 1 and 2*i + 2, skipping indexes ≥ n. For good[] every check passes. For bad[], the check at i = 1 finds a[4] = 0 smaller than its parent a[1] = 3 and stops. The first line shows the index arithmetic on its own.' },
    internals: [
      '**Lay out.** The formulas come from the level layout: level k holds 2ᵏ nodes at indexes 2ᵏ − 1 … 2ᵏ⁺¹ − 2, so the children of the j-th node of one level are the 2j-th and (2j + 1)-th nodes of the next. Some books use 1-based arrays instead, where the children of i are 2i and 2i + 1 and the parent is i / 2.',
      '**Measure.** A heap of n elements has height ⌊log₂ n⌋ + 1 (in nodes), because each level is full before the next one starts. That is what makes heap operations O(log n) in the next part.',
      '**Compare.** Only parent-child pairs are compared. Siblings, and nodes on different branches, can be in any order: 1 3 2 and 1 2 3 are both valid min-heaps.',
    ],
    experiments: [
      'Example 1: in 1 3 9 7 5, index 4 holds 5. Its parent is (4 − 1) / 2 = 1, which holds 3 ≤ 5: fine. Index 1\'s children are at 3 and 4 (7 and 5), both ≥ 3.',
      'Example 2: 2 3 1 is NOT a min-heap. The root 2 is larger than its right child 1 at index 2.',
      'Example 3: 1 1 1 is a valid min-heap. The order rule is ≤, so equal keys are allowed.',
      'In the program, change bad[] to { 1, 3, 2, 7, 5 } and predict the result before you run it.',
      'Change is_min_heap into is_max_heap by reversing the two comparisons, and test it on 9 7 5 1 3.',
    ],
    debug: { brief: 'The array 1 5 2 6 7 3 is a valid min-heap, but this checker reports 0 and says a[2]=2 is smaller than its parent a[1]=5.', code: `#include <stdio.h>

int is_min_heap(const int *a, int n) {
    for (int i = 0; i < n; i++) {
        int l = 2 * i, r = 2 * i + 1;
        if (l < n && a[l] < a[i]) { printf("  a[%d]=%d < parent a[%d]=%d\\n", l, a[l], i, a[i]); return 0; }
        if (r < n && a[r] < a[i]) { printf("  a[%d]=%d < parent a[%d]=%d\\n", r, a[r], i, a[i]); return 0; }
    }
    return 1;
}

int main(void) {
    int a[] = { 1, 5, 2, 6, 7, 3 };
    printf("heap: %d\\n", is_min_heap(a, 6));
    return 0;
}
`, hint: 'Which indexes does the checker treat as the children of index 1? Which indexes are they really, in a 0-based array?', rootCause: 'The checker uses the 1-based formulas 2*i and 2*i + 1 on a 0-based array. For i = 1 it compares with indexes 2 and 3, but index 2 is 1\'s sibling, not its child. For i = 0 it even compares a[0] with itself.', fix: 'Use the 0-based children: int l = 2 * i + 1, r = 2 * i + 2;' },
    quiz: [
      { q: 'In a 0-based array heap, what is the parent index of index 5?', options: ['2', '3', '1', '4'], answer: 0, explain: '(5 − 1) / 2 = 2. The children of 2 are 2·2 + 1 = 5 and 6.' },
      { q: 'In a 0-based array heap, which indexes are the children of index 3?', options: ['7 and 8', '6 and 7', '4 and 5', '1 and 2'], answer: 0, explain: '2·3 + 1 = 7 and 2·3 + 2 = 8.' },
      { q: 'Which of these arrays is NOT a valid min-heap?', options: ['2 3 1', '1 5 2 6 7 3', '1 1 1', '1 3 2 4 5'], answer: 0, explain: 'In 2 3 1, the root 2 is larger than its right child 1. Equal keys are allowed, and siblings can be in any order.' },
      { q: 'Where is the largest value in a min-heap?', options: ['In a leaf: every node with a child is ≤ that child, so the maximum appears among the leaves', 'At the root', 'Always at the last index', 'Always at index 1'], answer: 0, explain: 'In 1 3 9 7 5 the maximum 9 is a leaf at index 2, not the last index. The root holds the minimum.' },
    ],
    practical: { task: 'Change bad[] to { 1, 3, 2, 7, 5 } and run. What number does the "bad:" line print?', accept: ['1', 'bad: 1'], hint: 'Check each parent against its children: 1 with 3 and 2, then 3 with 7 and 5.', explain: 'Every parent is ≤ its children, so the array is a valid min-heap and is_min_heap returns 1.' },
  }),

  L({
    id: 'm7-heap.2', title: 'Priority queue',
    summary: 'A binary heap makes a priority queue with O(log n) insert (sift-up) and O(log n) extract-min (sift-down).',
    prerequisites: ['m7-heap.1'],
    intro: [
      'A **priority queue** always hands out the smallest (or largest) item first, whatever order the items arrived in: the timer that expires next, the most urgent task. A sorted array makes removing the minimum cheap but inserting O(n). An unsorted array is the reverse. A min-heap makes both O(log n).',
      '**Insert** places the new value at the end of the array, which keeps the tree complete, then runs **sift-up**: while the value is smaller than its parent, swap the two. **Extract-min** takes a[0], moves the last element into the root, shrinks the heap by one, then runs **sift-down**: while a child is smaller, swap with the **smaller** child.',
      'Each operation walks one path between the root and a leaf, so **both are O(log n)**. Reading the minimum without removing it is just a[0]: O(1). The program uses the 0-based indexing from m7-heap.1.',
    ],
    terms: [
      { term: 'Priority queue', meaning: 'An abstract type: insert items, remove the one with the smallest (or largest) key.' },
      { term: 'Sift-up', meaning: 'Swap a node with its parent while it is smaller (in a min-heap).' },
      { term: 'Sift-down', meaning: 'Swap a node with its smaller child while that child is smaller.' },
      { term: 'Extract-min', meaning: 'Remove and return the minimum, the root of a min-heap.' },
    ],
    lab: { id: 'heap', caption: 'Insert a value to step through the sift-up swaps; extract-min moves the last element to the root and steps through the sift-down swaps. Insert 7, 3, 9, 1, 5 and compare the array with the program\'s output.' },
    program: { code: `#include <stdio.h>

#define CAP 16
int heap[CAP];                    // 0-based min-heap: children of i at 2*i + 1 and 2*i + 2
int n = 0;                        // elements in use

void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }

void insert(int x) {
    int i = n++;
    heap[i] = x;                                  // add at the end: the tree stays complete
    while (i > 0 && heap[i] < heap[(i - 1) / 2]) {   // sift up
        swap(&heap[i], &heap[(i - 1) / 2]);
        i = (i - 1) / 2;
    }
}

int extract_min(void) {
    int min = heap[0];
    heap[0] = heap[--n];                          // move the last element to the root
    for (int i = 0;;) {                           // sift down
        int l = 2 * i + 1, r = 2 * i + 2, m = i;
        if (l < n && heap[l] < heap[m]) m = l;    // m = the smaller child...
        if (r < n && heap[r] < heap[m]) m = r;
        if (m == i) break;                        // ...is not smaller: done
        swap(&heap[i], &heap[m]);
        i = m;
    }
    return min;
}

int main(void) {
    insert(7); insert(3); insert(9); insert(1); insert(5);
    printf("heap:");
    for (int i = 0; i < n; i++) printf(" %d", heap[i]);
    printf("\\nout:");
    while (n > 0) printf(" %d", extract_min());
    printf("\\n");
    return 0;
}
`, note: 'Watch heap[] in the Variables panel. Before insert(1) the array is 3 7 9. insert(1) lands at index 3 and sifts up twice: it swaps with 7 at index 1, then with 3 at the root, giving 1 3 9 7. insert(5) then lands at index 4 below 3 and stays. Then the while loop extracts until the heap is empty: the values come out sorted, 1 3 5 7 9.' },
    internals: [
      '**Sift down.** Sift-down must swap with the SMALLER child. Swapping with the larger one would put it above its smaller sibling and break the order rule.',
      '**Bound the work.** A heap of n elements has height ⌊log₂ n⌋ + 1, so sift-up and sift-down each make at most that many swaps.',
      '**Build and sort.** Details (optional): build-heap turns any array into a heap in O(n) by sifting down every non-leaf, from index n/2 − 1 back to 0. Heapsort then repeatedly swaps the root with the last element of the heap and sifts down: O(n log n), in place, not stable. Changing an item\'s priority needs its array index, so real implementations store it in the item; many Dijkstra implementations instead insert a second copy and skip stale ones when they are extracted.',
    ],
    experiments: [
      'Example 1: insert 2 into 1 3 9 7 5. 2 goes to index 5, whose parent (index 2) holds 9, so they swap. The new parent is the root 1, which is smaller, so sift-up stops. Result: 1 3 2 7 5 9.',
      'Example 2: extract-min on 1 3 9 7 5 returns 1. The last element 5 moves to the root: 5 3 9 7. The smaller child is 3, so swap: 3 5 9 7. At index 1 the only child is 7, which is not smaller: done.',
      'Example 3: extracting until the heap is empty returns the values in increasing order. For 7, 3, 9, 1, 5 that is 1 3 5 7 9: five extract-mins of O(log n) each sort the data.',
      'In the program, add insert(2); after the five inserts and predict both output lines before you run it.',
      'Turn the program into a max-heap by reversing the comparisons in insert and extract_min, and check that the values now come out in decreasing order.',
    ],
    debug: { brief: 'The values should come out in increasing order, but the program prints 1 3 6 7 2 8. Step through the extract-min that returns 3.', code: `#include <stdio.h>

int heap[16];
int n = 0;

void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }

void insert(int x) {
    int i = n++;
    heap[i] = x;
    while (i > 0 && heap[i] < heap[(i - 1) / 2]) {
        swap(&heap[i], &heap[(i - 1) / 2]);
        i = (i - 1) / 2;
    }
}

int extract_min(void) {
    int min = heap[0];
    heap[0] = heap[--n];
    int i = 0;
    while (2 * i + 1 < n) {
        int c = 2 * i + 1;                 // the left child
        if (heap[c] >= heap[i]) break;
        swap(&heap[i], &heap[c]);
        i = c;
    }
    return min;
}

int main(void) {
    insert(1); insert(6); insert(2); insert(8); insert(7); insert(3);
    while (n > 0) printf("%d ", extract_min());
    printf("\\n");
    return 0;
}
`, hint: 'When the sift-down loop decides whether to move a value down, which of the node\'s children does it look at?', rootCause: 'The sift-down compares only with the left child. After the first extract-min the array is 3 6 2 8 7: 3 is not larger than its left child 6, so the loop stops, but its right child 2 is smaller. The order rule is broken at the root, so the next extract returns 3 instead of 2.', fix: 'Pick the smaller child first: int c = 2 * i + 1; if (c + 1 < n && heap[c + 1] < heap[c]) c++; then swap only if heap[c] < heap[i].' },
    quiz: [
      { q: 'The min-heap array is 1 3 9 7 5. After inserting 2, what is the array?', options: ['1 3 2 7 5 9', '1 2 3 7 5 9', '1 3 9 7 5 2', '2 1 3 7 5 9'], answer: 0, explain: '2 goes to index 5; its parent at index 2 holds 9, so they swap. The new parent at index 0 holds 1, which is smaller, so sift-up stops.' },
      { q: 'The min-heap array is 1 3 9 7 5. After one extract-min, what is the array?', options: ['3 5 9 7', '3 7 9 5', '5 3 9 7', '3 9 7 5'], answer: 0, explain: '5 moves to the root: 5 3 9 7. The smaller child is 3, so swap: 3 5 9 7. At index 1 the only child is 7, which is not smaller, so it stops.' },
      { q: 'What is the cost of insert and of extract-min in a binary heap of n elements?', options: ['O(log n) each', 'O(1) each', 'O(n) each', 'O(1) insert, O(n) extract-min'], answer: 0, explain: 'Each walks one path between the root and a leaf, and the complete tree has height about log₂ n.' },
      { q: 'Why does sift-down swap with the smaller of the two children?', options: ['The smaller child becomes the parent of the other child, so it must be ≤ it', 'It is faster than swapping with the larger child', 'The left child is always the smaller one', 'To keep the tree complete'], answer: 0, explain: 'If the larger child moved up, it would become the parent of its smaller sibling and break the order rule.' },
    ],
    practical: { task: 'Add insert(2); after the five inserts and run. What does the heap line print? (Type it as shown, for example heap: 1 3 9 7 5.)', accept: ['heap: 1 3 2 7 5 9', '1 3 2 7 5 9', 'heap:1 3 2 7 5 9'], hint: '2 starts at index 5. Who is its parent?', explain: '2 swaps once with 9 (index 2) and stops below the root 1.' },
  }),
];
