import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m7-rec-dc split into 2 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm7-rec-dc.1', title: 'Binary search',
    summary: 'Compare with the middle of a sorted range, then recurse into the one half that can still hold the key.',
    prerequisites: ['m7-rec-linear', 'm7-rec-tree'],
    intro: [
      '**Divide and conquer** splits a problem into smaller parts, solves the parts recursively and combines the answers. Its simplest example is **binary search**, which finds a key in a **sorted** array the way you look up a word in a dictionary: open in the middle, then keep only the half that can hold it.',
      'Search the **inclusive range** lo..hi: both a[lo] and a[hi] belong to it. Look at the middle element a[mid]. If it is the key, return mid. If it is smaller than the key, the key can only be to its right, so search mid + 1..hi; otherwise search lo..mid - 1. **When lo > hi the range is empty**, and the answer is -1, "not found".',
      'Compute the middle as `mid = lo + (hi - lo) / 2`: half the range\'s width, added to lo. Only one half is ever searched, so the range halves at every call. That gives at most about log₂(n) + 1 calls, which is **O(log n)**: a million elements need at most 21.',
    ],
    terms: [
      { term: 'Divide and conquer', meaning: 'Split the problem into smaller parts, solve them recursively, and combine the results.' },
      { term: 'Binary search', meaning: 'Search a sorted array by comparing with the middle element and discarding half of the range at each step.' },
      { term: 'Inclusive range', meaning: 'A range lo..hi in which both a[lo] and a[hi] belong. It is empty when lo > hi.' },
      { term: 'O(log n)', meaning: 'Work that grows with the number of times n can be halved: about 20 for a million.' },
    ],
    program: {
      code: c`#include <stdio.h>

int calls = 0;

// search the sorted range a[lo..hi] for key: returns its index or -1
int bs(const int a[], int lo, int hi, int key) {
    calls++;
    if (lo > hi) return -1;                 // empty range: not found
    int mid = lo + (hi - lo) / 2;           // the middle, without overflow
    if (a[mid] == key) return mid;
    if (a[mid] < key) return bs(a, mid + 1, hi, key);   // keep the right half
    return bs(a, lo, mid - 1, key);                     // keep the left half
}

int main(void) {
    int s[] = {2, 5, 8, 12, 16, 23, 38, 56};
    int keys[] = {23, 7, 2};
    for (int i = 0; i < 3; i++) {
        calls = 0;
        int at = bs(s, 0, 7, keys[i]);
        printf("key %d: index %d after %d calls\n", keys[i], at, calls);
    }
    return 0;
}
`,
      note: 'calls counts the recursive calls for each search. Step the search for 7 and read lo, mid and hi in each bs frame: 0..7, then 0..2, then 2..2, then 2..1, which is empty, so -1 comes back up through every frame. 23 is found in 2 calls, 2 in 3.',
    },
    internals: [
      '**Halve.** The range halves at every call: after k calls at most n / 2ᵏ elements are left. 2²⁰ = 1,048,576, so a million elements shrink to one element within 20 calls, plus one final call on the empty range: at most 21.',
      '**Loop instead.** Every recursive call in bs is the last thing its caller does (a tail call), and the result is passed straight back up. So bs is easy to rewrite as a `while (lo <= hi)` loop, which is how most production binary searches are written; glibc\'s `bsearch` is a loop.',
      '**Avoid overflow.** Details (optional): many textbooks write `mid = (lo + hi) / 2`. For an int array with more than about 1.07 billion elements (INT_MAX / 2), lo + hi can exceed INT_MAX, and signed overflow is undefined behaviour. `lo + (hi - lo) / 2` never forms a value larger than hi, so it cannot overflow. The bug sat for years in well-known libraries before anyone had arrays that large.',
    ],
    experiments: [
      'Example 1: search for 56 in {2, 5, 8, 12, 16, 23, 38, 56}. Range 0..7, mid 3: 12 < 56, go right. 4..7, mid 5: 23 < 56. 6..7, mid 6: 38 < 56. 7..7, mid 7: found. It returns 7 after 4 calls.',
      'Example 2: search for 12. Range 0..7, mid = 0 + 7 / 2 = 3, and a[3] is 12: found in 1 call, with no recursion at all.',
      'Example 3: search for 7, which is missing. 0..7 (mid 3, 12 > 7, go left), 0..2 (mid 1, 5 < 7, go right), 2..2 (mid 2, 8 > 7, go left), 2..1: lo > hi, empty. -1 after 4 calls. A missing key always ends with one call on an empty range.',
      'In the program, add 56 and 1 to keys[] (and make the loop run 5 times). Predict the calls count for each before you run it.',
    ],
    debug: {
      brief: 'This binary search cannot find some elements that are definitely in the array: the output shows -1 for 2, 8, 16 and 38. Step through the search for 2.',
      code: c`#include <stdio.h>

// search the sorted range a[lo..hi] for key: returns its index or -1
int bs(const int a[], int lo, int hi, int key) {
    if (lo >= hi) return -1;
    int mid = lo + (hi - lo) / 2;
    if (a[mid] == key) return mid;
    if (a[mid] < key) return bs(a, mid + 1, hi, key);
    return bs(a, lo, mid - 1, key);
}

int main(void) {
    int a[] = {2, 5, 8, 12, 16, 23, 38};
    for (int i = 0; i < 7; i++) printf("%d->%d ", a[i], bs(a, 0, 6, a[i]));
    printf("\n");
    return 0;
}
`,
      hint: 'In an inclusive range lo..hi, how many elements are there when lo == hi?',
      rootCause: 'The range lo..hi includes both ends, so lo == hi is a one-element range, not an empty one. The base case `lo >= hi` gives up before looking at that last element. 2, 8, 16 and 38 are exactly the elements that are reached only once the range has shrunk to one element.',
      fix: '`if (lo > hi) return -1;`: the range is empty only when lo has passed hi. Decide whether your ranges are inclusive (lo..hi) or half-open (lo..hi-1) and write the base case to match.',
    },
    quiz: [
      { q: 'With s = {2, 5, 8, 12, 16, 23, 38, 56}, how many calls to bs (including the first) does bs(s, 0, 7, 56) make?', options: ['4', '3', '8', '1'], answer: 0, explain: '0..7 mid 3 (12) → 4..7 mid 5 (23) → 6..7 mid 6 (38) → 7..7 mid 7: found. Four calls.' },
      { q: 'At most how many calls does this recursive binary search make on a sorted array of 1,000,000 elements?', options: ['21', '1000', '500000', '1000000'], answer: 0, explain: 'The range can be halved about 20 times before it has one element (2²⁰ ≈ 1,048,576), plus one final call on the empty range.' },
      { q: 'Why is mid computed as lo + (hi - lo) / 2 rather than (lo + hi) / 2?', options: ['lo + hi can overflow int for very large arrays; lo + (hi - lo) / 2 never exceeds hi', 'It rounds up instead of down', 'It is faster on x86-64', '(lo + hi) / 2 does not compile for int'], answer: 0, explain: 'Both give the same mid whenever lo + hi fits in an int. Only the second is safe when lo + hi would exceed INT_MAX.' },
      { q: 'Binary search needs the array to be...', options: ['sorted', 'of a length that is a power of 2', 'free of negative numbers', 'stored in a global variable'], answer: 0, explain: 'Discarding a half is only correct when everything in it is known to be on the wrong side of the key, which is true only for a sorted array.' },
    ],
    practical: { task: 'Change the first key in keys[] from 23 to 12 and run. How many calls does the search for 12 report?', accept: ['1', '1 call', '1 calls'], hint: 'Where is the first mid of the range 0..7?', explain: 'mid = 0 + 7 / 2 = 3 and s[3] is 12, so the first call finds it.' },
  }),

  L({
    id: 'm7-rec-dc.2', title: 'Merge sort',
    summary: 'Sort each half recursively, then merge the two sorted halves: O(n log n) work at only about log₂(n) depth.',
    prerequisites: ['m7-rec-dc.1'],
    intro: [
      '**Merge sort** sorts a[lo..hi] in three divide-and-conquer steps. Split at `mid = lo + (hi - lo) / 2`. Sort the left half lo..mid and the right half mid + 1..hi (two recursive calls). Then **merge** the two sorted halves. A range of 0 or 1 elements is already sorted: that is the base case.',
      'To merge two sorted runs, look at the front element of each and copy the smaller one into a **scratch array**. Repeat until both runs are used up, then copy the result back. Each element is copied once, so **merging n elements costs n steps**. Taking the left element on a tie (`<=`) keeps equal elements in their original order, which makes merge sort a **stable sort**.',
      'The cost as a **recurrence**: T(n) = 2T(n/2) + n, two half-size sorts plus a linear merge. Level by level in the call tree, every level merges n elements in total, and halving reaches size 1 after log₂(n) levels. So the total is **n × log₂(n)**, written **O(n log n)**. For 8 elements: 3 levels of merging, each touching all 8.',
    ],
    terms: [
      { term: 'Merge', meaning: 'Combine two sorted sequences into one sorted sequence by repeatedly taking the smaller front element.' },
      { term: 'Scratch array', meaning: 'Extra memory the merge writes into before copying the merged run back.' },
      { term: 'Recurrence', meaning: 'An equation for the cost T(n) in terms of the cost of smaller inputs, such as T(n) = 2T(n/2) + n.' },
      { term: 'O(n log n)', meaning: 'n work on each of about log₂(n) levels: the cost of merge sort.' },
      { term: 'Stable sort', meaning: 'A sort that keeps equal elements in their original order.' },
    ],
    program: {
      code: c`#include <stdio.h>

int tmp[8];                                 // scratch array, shared by every merge
void merge(int a[], int lo, int mid, int hi) {   // a[lo..mid] and a[mid+1..hi] are sorted
    int i = lo, j = mid + 1;
    for (int k = lo; k <= hi; k++)          // take the smaller front element each time
        tmp[k] = (j > hi || (i <= mid && a[i] <= a[j])) ? a[i++] : a[j++];
    for (int k = lo; k <= hi; k++) a[k] = tmp[k];   // copy the merged run back
}

void msort(int a[], int lo, int hi) {
    if (lo >= hi) return;                   // 0 or 1 element: already sorted
    int mid = lo + (hi - lo) / 2;
    msort(a, lo, mid);                      // sort the left half
    msort(a, mid + 1, hi);                  // sort the right half
    merge(a, lo, mid, hi);                  // combine the two sorted halves
}

int main(void) {
    int a[] = {38, 27, 43, 3, 9, 82, 10, 5};
    msort(a, 0, 7);
    for (int i = 0; i < 8; i++) printf("%d ", a[i]);
    printf("\n");
    return 0;
}
`,
      note: 'In merge, i walks the left run and j the right run. The long condition reads: take from the left if the right run is used up (j > hi), or if the left run still has elements and its front is not bigger. Step until the first merge (lo 0, mid 0, hi 1) and watch 27 and 38 swap places; the Call stack panel never holds more than four msort frames. tmp is a static scratch array, so there is no malloc to check or free.',
    },
    internals: [
      '**Split.** The split must match the rounding: `mid` rounds down, so the halves are lo..mid and mid + 1..hi. Both are always smaller than lo..hi when the range has at least 2 elements.',
      '**Recurse.** msort on 8 elements makes 15 calls: 8 leaves (one element each) and 7 internal calls, each doing one merge. The maximum depth is 4 msort frames, for ranges of 8, 4, 2 and 1 elements. In general the calls are 2n - 1 and the depth is about log₂(n) + 1: for a million elements, 21 frames. Divide and conquer is both fast and stack-safe.',
      '**No overlap.** Unlike Fibonacci, the subproblems never overlap: each element belongs to exactly one range at each level, so there is nothing a memo could reuse.',
      '**Merge.** Merge sort needs O(n) extra memory for the scratch array. With `<=` in the comparison it is **stable**: when two elements are equal, the one from the left run, which came first, is taken first.',
    ],
    experiments: [
      'Example 1: merge {3, 27} with {9, 43}. Fronts 3 and 9: take 3. Fronts 27 and 9: take 9. Fronts 27 and 43: take 27. The left run is used up, so take 43. Result {3, 9, 27, 43}: 4 copies for 4 elements.',
      'Example 2: msort(a, 0, 3) on {38, 27, 43, 3}. It splits into 0..1 and 2..3. msort(0..1) splits into 0..0 and 1..1 (base cases), then merges them to {27, 38}. msort(2..3) gives {3, 43}. The final merge gives {3, 27, 38, 43}. That is 7 calls and 3 merges.',
      'Example 3: the levels for 8 elements. Level 1 merges 4 pairs of 1-element runs, level 2 merges 2 pairs of 2-element runs, level 3 merges one pair of 4-element runs. Each level copies all 8 elements: 3 × 8 = 24 element copies into tmp, which is n × log₂(n).',
      'In the program, change `a[i] <= a[j]` to `a[i] < a[j]`. The output is still sorted. Which property of the sort did you lose?',
    ],
    debug: {
      brief: 'This merge sort never finishes: the simulator stops it with a stack overflow (a real run crashes with SIGSEGV). Step it and read lo and hi in each msort frame.',
      code: c`#include <stdio.h>

int tmp[8];

void merge(int a[], int lo, int mid, int hi) {
    int i = lo, j = mid + 1;
    for (int k = lo; k <= hi; k++)
        tmp[k] = (j > hi || (i <= mid && a[i] <= a[j])) ? a[i++] : a[j++];
    for (int k = lo; k <= hi; k++) a[k] = tmp[k];
}

void msort(int a[], int lo, int hi) {
    if (lo >= hi) return;
    int mid = lo + (hi - lo) / 2;
    msort(a, lo, mid - 1);
    msort(a, mid, hi);
    merge(a, lo, mid, hi);
}

int main(void) {
    int a[] = {38, 27, 43, 3};
    msort(a, 0, 3);
    for (int i = 0; i < 4; i++) printf("%d ", a[i]);
    printf("\n");
    return 0;
}
`,
      hint: 'Follow a range of two elements, such as 0..1. What is mid, and what ranges do the two calls get?',
      rootCause: 'mid rounds down, so for a 2-element range mid == lo. The split lo..mid-1 and mid..hi then gives an empty left half and a right half equal to the whole range: msort(a, 0, 1) calls msort(a, 0, 1) again, forever. The recursion never gets closer to the base case.',
      fix: 'Split as `msort(a, lo, mid); msort(a, mid + 1, hi);` so both halves are strictly smaller than the range, and merge with the same mid.',
    },
    quiz: [
      { q: 'How many calls to msort (including the first) does msort(a, 0, 7) make on 8 elements?', options: ['15', '8', '7', '24'], answer: 0, explain: '1 + 2 + 4 + 8 = 15: one call per node of the balanced tree. 7 of them are internal and each does one merge.' },
      { q: 'What is the maximum number of msort frames on the stack at once while sorting 8 elements?', options: ['4', '8', '3', '15'], answer: 0, explain: 'Ranges of 8, 4, 2 and then 1 element: four frames deep. In general about log₂(n) + 1.' },
      { q: 'Merge sort satisfies T(n) = 2T(n/2) + n. Why is the total O(n log n)?', options: ['Each of the log₂(n) levels of the call tree merges n elements in total', 'There are n levels each doing log n work', 'Each call makes two calls, so it is O(2ⁿ)', 'Only the top merge costs n; the rest is free'], answer: 0, explain: 'Level k has 2ᵏ merges of n/2ᵏ elements, so n per level, and there are log₂(n) levels of merging.' },
      { q: 'Merging {5, 9} with {5, 7} using `a[i] <= a[j]`: which 5 is taken first?', options: ['The 5 from the left run', 'The 5 from the right run', 'Both at once', 'Neither: equal elements are skipped'], answer: 0, explain: 'a[i] <= a[j] is true for 5 <= 5, so the left run\'s 5 goes first. That is what makes merge sort stable.' },
    ],
    practical: { task: 'Run the program. What does it print (the sorted array)?', accept: ['3 5 9 10 27 38 43 82'], hint: 'All eight numbers in ascending order.', explain: 'msort sorts {38, 27, 43, 3, 9, 82, 10, 5} into 3 5 9 10 27 38 43 82.' },
  }),
];
