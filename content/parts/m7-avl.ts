import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 7, status: 'ready' });

// m7-avl split into three parts: AVL rotation, the red-black invariant, the B-tree node.
export const m7AvlParts: Lesson[] = [
  L({
    id: 'm7-avl.1', title: 'AVL rotation',
    summary: 'An AVL tree keeps every balance factor in −1…+1. A rotation fixes a node that reaches ±2, in O(1).',
    prerequisites: ['m7-bst'],
    intro: [
      'BST operations cost O(h), and keys inserted in sorted order make h = n. A **self-balancing tree** restructures itself during inserts and deletes, so h stays O(log n) for any input order.',
      'An **AVL tree** (Adelson-Velsky and Landis, 1962) stores a height in every node. **At every node, the balance factor bf = height(left) − height(right) must be −1, 0 or +1.** An insert changes heights only on the path from the new leaf back up to the root, so insert recomputes those heights on the way up and checks each bf.',
      'When a node reaches +2 or −2, a **rotation** fixes it. Picture a hinge: a right rotation at y lifts y\'s left child x into y\'s place, makes y the right child of x, and hands y the subtree that was x\'s right child. Three links change. The inorder order is unchanged, so the BST invariant still holds, and the cost is O(1).',
      'The four cases, **LL / RR / LR / RL**, are named by the two steps from the unbalanced node toward the new key. LL: one right rotation. RR: one left rotation. LR: left-rotate the child, then right-rotate the node. RL: the mirror image. After an insert, one single or double rotation restores the subtree\'s old height, so nothing above it needs fixing.',
    ],
    terms: [
      { term: 'Self-balancing tree', meaning: 'A search tree that restructures itself to keep its height O(log n).' },
      { term: 'Balance factor', meaning: 'height(left) − height(right). AVL keeps it in {−1, 0, +1}.' },
      { term: 'Rotation', meaning: 'An O(1) relinking of a parent and a child that keeps the inorder order but changes heights.' },
      { term: 'LL / RR / LR / RL', meaning: 'The four imbalance cases, named by the two steps from the unbalanced node toward the new key.' },
    ],
    lab: { id: 'tree', props: { mode: 'avl' }, caption: 'Insert numbers. Every node shows its height and balance factor, and a rotation appears as its own step. Reset between tries: 3, 2, 1 gives LL; 1, 2, 3 gives RR; 3, 1, 2 gives LR; 1, 3, 2 gives RL.' },
    program: { code: `#include <stdio.h>

struct node { int key, height; struct node *left, *right; };

int h(struct node *t) { return t ? t->height : 0; }      // empty subtree: height 0

void update(struct node *t) {
    t->height = 1 + (h(t->left) > h(t->right) ? h(t->left) : h(t->right));
}

struct node *rotate_right(struct node *y) {
    struct node *x = y->left;
    y->left = x->right;           // x's right subtree moves under y
    x->right = y;
    update(y);                    // y is now below x: update it first
    update(x);
    return x;                     // the new root of this subtree
}

void show(struct node *t) {       // preorder: key(height)
    if (t == NULL) return;
    printf("%d(h%d) ", t->key, t->height);
    show(t->left); show(t->right);
}

int main(void) {
    struct node a = { 10, 1, NULL, NULL }, b = { 20, 2, &a, NULL }, c = { 30, 3, &b, NULL };
    struct node *root = &c;       // 30 -> 20 -> 10: an LL chain, as after inserting 30, 20, 10
    printf("bf(30) = %d\\n", h(root->left) - h(root->right));
    show(root); printf("\\n");
    root = rotate_right(root);
    printf("bf(%d) = %d\\n", root->key, h(root->left) - h(root->right));
    show(root); printf("\\n");
    return 0;
}
`, note: 'The chain 30 → 20 → 10 is built by hand: it is what a plain BST makes from the inserts 30, 20, 10, and 30\'s bf is +2 (the LL case). Step into rotate_right and watch the three link changes, then the two height updates: y (30) first, because after the rotation it is below x (20). The second show line is the balanced tree.' },
    internals: [
      '**Rotate.** rotate_right(y): inorder before is A x B y C, and after it is still A x B y C, where A, B and C are the subtrees below x and y. Only x and y change height, because A, B and C keep their contents.',
      '**Update heights.** Heights must be recomputed bottom-up. After a right rotation y is x\'s child, so update(y) must run before update(x); otherwise x is computed from y\'s stale height.',
      '**Why O(log n).** The fewest nodes an AVL tree of height h can have is N(h) = N(h − 1) + N(h − 2) + 1, with N(1) = 1 and N(2) = 2 (so 4, 7, 12 … for heights 3, 4, 5). This grows like the Fibonacci numbers, which gives a height below about 1.44·log₂(n + 2).',
      'Details (optional): deletion also uses rotations, but may need them at several levels on the way up. It picks the case from the child\'s balance factor, since there is no new key to compare with.',
    ],
    experiments: [
      'Example 1: inserting 1, 2, 3 into an empty AVL tree. After 3, node 1 has bf = 0 − 2 = −2, and the new key went right, then right (RR). One left rotation at 1 makes 2 the root, with children 1 and 3.',
      'Example 2: inserting 3, 1, 2. After 2, node 3 has bf = +2, and the new key went left, then right (LR). Left-rotate 1 (2 moves up), then right-rotate 3. The middle key 2 ends up at the root.',
      'Example 3: a node whose left subtree has height 3 and right subtree height 1 has bf = 3 − 1 = +2: not allowed, a rotation is needed there. With heights 2 and 1, bf = +1 is allowed.',
      'In the program, write rotate_left (the mirror image) and build the chain 10 → 20 → 30 with right links. Rotating left at 10 should print 20(h2) 10(h1) 30(h1).',
      'Write check(t), which returns 0 if any node\'s balance factor is outside −1…+1, and call it before and after the rotation.',
    ],
    debug: { brief: 'After the rotation, 20 reports a height of 4, but the tree has only 3 nodes. Step through rotate_right and watch the height fields of 20 and 30.', code: `#include <stdio.h>

struct node { int key, height; struct node *left, *right; };

int h(struct node *t) { return t ? t->height : 0; }      // empty subtree: height 0

void update(struct node *t) {
    t->height = 1 + (h(t->left) > h(t->right) ? h(t->left) : h(t->right));
}

struct node *rotate_right(struct node *y) {
    struct node *x = y->left;
    y->left = x->right;           // x's right subtree moves under y
    x->right = y;
    update(x);
    update(y);
    return x;                     // the new root of this subtree
}

void show(struct node *t) {       // preorder: key(height)
    if (t == NULL) return;
    printf("%d(h%d) ", t->key, t->height);
    show(t->left); show(t->right);
}

int main(void) {
    struct node a = { 10, 1, NULL, NULL }, b = { 20, 2, &a, NULL }, c = { 30, 3, &b, NULL };
    struct node *root = &c;       // 30 -> 20 -> 10: an LL chain, as after inserting 30, 20, 10
    printf("bf(30) = %d\\n", h(root->left) - h(root->right));
    show(root); printf("\\n");
    root = rotate_right(root);
    printf("bf(%d) = %d\\n", root->key, h(root->left) - h(root->right));
    show(root); printf("\\n");
    return 0;
}
`, hint: 'When update(x) runs, has y\'s height been corrected yet? Where is y after the rotation?', rootCause: 'rotate_right updates x before y. After the rotation y (30) is x\'s right child, but y still holds its old height 3, so x gets 1 + max(1, 3) = 4. Then y is updated to 1, too late. In a full AVL insert, the wrong height makes ancestors compute wrong balance factors and perform rotations a correct tree does not need.', fix: 'Update the lower node first: update(y); then update(x);' },
    quiz: [
      { q: 'The keys 1, 2, 3 are inserted into an empty AVL tree. Which case occurs?', options: ['RR: a single left rotation at 1', 'LL: a single right rotation at 3', 'RL: a double rotation', 'None: the tree stays balanced'], answer: 0, explain: 'After 3 is inserted, node 1 has bf = −2 and the new key went right, then right. A left rotation makes 2 the root.' },
      { q: 'The keys 3, 1, 2 are inserted into an empty AVL tree. Which key is at the root afterwards?', options: ['2', '3', '1', 'It depends on the order of the rotations'], answer: 0, explain: 'This is the LR case: left-rotate 1, then right-rotate 3. The middle key 2 ends up at the root, with 1 and 3 as children.' },
      { q: 'A node\'s left subtree has height 3 and its right subtree height 1. What is its balance factor, and is it allowed in an AVL tree?', options: ['+2: not allowed, a rotation is needed', '+2: allowed', '−2: not allowed', '+1: allowed'], answer: 0, explain: 'bf = 3 − 1 = +2. AVL allows only −1, 0 and +1.' },
      { q: 'What is the fewest number of nodes an AVL tree of height 4 can have (height counted in nodes)?', options: ['7', '4', '8', '15'], answer: 0, explain: 'N(4) = N(3) + N(2) + 1 = 4 + 2 + 1 = 7. A perfect tree of height 4 has 15 nodes; a chain of 4 nodes is not balanced.' },
    ],
    practical: { task: 'Run the program. What does the last line print?', accept: ['20(h2) 10(h1) 30(h1)'], hint: 'show prints key(height) in preorder: root, left subtree, right subtree.', explain: '20 is the new root with height 2; 10 and 30 are leaves of height 1.' },
  }),

  L({
    id: 'm7-avl.2', title: 'Red-black invariant',
    summary: 'A red-black tree colors every node and requires the same number of black nodes on every path, which bounds the height by 2·log₂(n + 1).',
    prerequisites: ['m7-avl.1'],
    intro: [
      'A **red-black tree** is another self-balancing BST. Instead of a height, each node stores one bit: its color, red or black. The rules (as stated in CLRS, Introduction to Algorithms): 1. every node is red or black; 2. the root is black; 3. every leaf (NIL) is black; 4. if a node is red, both its children are black; 5. for each node, all simple paths from it down to the leaves below it contain the same number of black nodes.',
      'The "leaves" in these rules are the NULL links. Each one counts as a black **NIL leaf**; in C it is simply NULL. The number of black nodes on a path from a node x down to a NIL, not counting x itself, is its **black-height bh(x)**.',
      'Rules 4 and 5 together bound the height. **No path can be more than twice as long as another**: the longest alternates red and black, the shortest is all black. A red-black tree with n internal nodes has height at most 2·log₂(n + 1). That is a little taller than AVL allows, but updates need fewer rotations: at most 2 for an insert and at most 3 for a delete, with recoloring doing the rest.',
      'A full insert with its recoloring cases is too long for this lesson. Instead, the program checks the rules on a small tree built by hand.',
    ],
    terms: [
      { term: 'Red-black tree', meaning: 'A self-balancing BST whose nodes are red or black, kept balanced by the five color rules.' },
      { term: 'NIL leaf', meaning: 'A NULL link, treated as a black leaf by the rules.' },
      { term: 'Black-height bh(x)', meaning: 'The number of black nodes on any path from x (not counting x) down to a NIL leaf.' },
    ],
    program: { code: `#include <stdio.h>

struct node { int key, red; struct node *left, *right; };   // red: 1 = red, 0 = black

// black nodes on every path from t down to a NULL link (t included), or -1 if a rule is broken
int black_count(struct node *t) {
    if (t == NULL) return 0;
    if (t->red && ((t->left && t->left->red) || (t->right && t->right->red))) {
        printf("  red %d has a red child\\n", t->key);
        return -1;
    }
    int l = black_count(t->left), r = black_count(t->right);
    if (l < 0 || r < 0) return -1;
    if (l != r) { printf("  black counts differ below %d: %d vs %d\\n", t->key, l, r); return -1; }
    return l + (t->red ? 0 : 1);
}

int main(void) {
    struct node n10 = { 10, 0, NULL, NULL }, n25 = { 25, 0, NULL, NULL }, n40 = { 40, 0, NULL, NULL };
    struct node n30 = { 30, 1, &n25, &n40 }, root = { 20, 0, &n10, &n30 };
    printf("valid tree: %d\\n", black_count(&root));
    n25.red = 1;                                  // break rule 4: red 30 gets a red child
    printf("25 red: %d\\n", black_count(&root));
    n25.red = 0;
    n10.red = 1;                                  // break rule 5: the path through 10 loses a black
    printf("10 red: %d\\n", black_count(&root));
    return 0;
}
`, note: 'The tree is 20 (black) with children 10 (black) and 30 (red), and 25 and 40 (black) below 30. black_count returns the black nodes on each path from a node down to NULL, counting the node itself, or −1 if rule 4 or 5 is broken. Watch the two changes in main: making 25 red gives red 30 a red child (rule 4); making 10 red leaves the path through 10 with one black node fewer than the others (rule 5).' },
    internals: [
      '**Check children.** The checker visits every node once: O(n). It checks the children first and compares their counts.',
      '**Count.** It then adds 1 if the node itself is black. NULL returns 0, so a NIL leaf is not counted here. CLRS\'s bh(x) does not count x but does count the NIL, so for a black node the two numbers are the same.',
      '**Root.** The checker does not test rule 2 (black root). Making the root red never breaks rule 5 (every path loses the same black node), and the insert algorithm simply recolors the root black at the end.',
      '**In real code.** The Linux kernel\'s red-black tree is in lib/rbtree.c (interface in include/linux/rbtree.h). The kernel uses it in many places, such as the scheduler\'s queue of runnable tasks and the timer queue of high-resolution timers. libstdc++\'s std::map and std::set are red-black trees too.',
    ],
    experiments: [
      'Example 1: root 20 black with two red children 10 and 30 is valid. Each path, 20 → 10 → NIL and 20 → 30 → NIL, passes one black node (20). The checker returns 1.',
      'Example 2: root 20 black, left child 10 red, and 10 has a red child 5. Rule 4 is broken (a red node with a red child), even though the black counts still match.',
      'Example 3: root 20 black with a black left child 10 and no right child. The path 20 → 10 → NIL has 2 black nodes, but 20 → NIL has only 1. Rule 5 is broken, so this shape (a lone black child) cannot occur in a red-black tree.',
      'In the program, add a check of rule 2 in main: print a message if root.red is 1, then set root.red = 1 and run it.',
      'Make 30 black (change its 1 to 0) and predict what "valid tree" prints before you run it.',
    ],
    debug: { brief: 'A learner wrote a checker that only compares the black counts of the root\'s left and right child and says the tree is valid. Why is that not enough?', hint: 'Rule 5 is "for each node", not only for the root.', rootCause: 'Rule 5 must hold at every node. A tree can have equal black counts below the root\'s two children while some deeper node has unequal counts on its own two sides, and rule 4 (no red node with a red child) is not checked at all. The program\'s black_count checks both rules at every node, recursively.', fix: 'Check recursively: for every node, verify rule 4, compute the counts of both subtrees, and fail if they differ, as black_count does.' },
    quiz: [
      { q: 'Which of these is NOT one of the red-black tree rules?', options: ['The heights of a node\'s two subtrees differ by at most 1', 'A red node has only black children', 'The root is black', 'Every path from a node down to a NIL leaf has the same number of black nodes'], answer: 0, explain: 'The height-difference rule is the AVL rule. Red-black trees allow one side to be up to twice as long as the other.' },
      { q: 'What is the maximum height of a red-black tree with n internal nodes?', options: ['2·log₂(n + 1)', 'log₂(n + 1)', 'n', '1.44·log₂(n + 2)'], answer: 0, explain: 'The shortest path to a NIL is all black and the longest alternates red and black, so it is at most twice as long; this gives h ≤ 2·log₂(n + 1) (CLRS Lemma 13.1). 1.44·log₂ is the AVL bound.' },
      { q: 'In the program\'s tree, 30 is made black (everything else unchanged). What does black_count(&root) return?', options: ['−1', '2', '3', '1'], answer: 0, explain: 'The path through 10 has 2 black nodes (20, 10), but the paths through 30 now have 3 (20, 30, 25 or 40). The counts below 20 are 1 and 2, so rule 5 is broken and it returns −1.' },
      { q: 'Where is the Linux kernel\'s red-black tree implemented?', options: ['lib/rbtree.c', 'kernel/sched/rbtree.c', 'mm/rbtree.c', 'It uses AVL trees, not red-black trees'], answer: 0, explain: 'lib/rbtree.c, with the interface in include/linux/rbtree.h. Users such as the scheduler embed struct rb_node in their own structures.' },
    ],
    practical: { task: 'Run the program. What number does the "valid tree" line print?', accept: ['2', 'valid tree: 2'], hint: 'Count the black nodes on the path 20 → 10, including both.', explain: 'Every path from 20 down to NULL passes two black nodes: 20 and 10, or 20 and 25, or 20 and 40.' },
  }),

  L({
    id: 'm7-avl.3', title: 'B-tree node',
    summary: 'A B-tree node holds many sorted keys and one more child than keys, so the tree is shallow and a lookup touches few nodes.',
    prerequisites: ['m7-avl.2'],
    intro: [
      'A **B-tree** solves the same problem as AVL and red-black trees another way: **each node holds many keys**. A node with k sorted keys has k + 1 children (unless it is a leaf), and child i holds the keys that fall between keys[i − 1] and keys[i].',
      'CLRS defines B-trees by a **minimum degree t** ≥ 2. Every node except the root holds at least t − 1 and at most 2t − 1 keys; the root holds at least 1 (if the tree is not empty); all leaves are at the same depth. With t = 2 a node holds 1 to 3 keys and has up to 4 children (a "2-3-4 tree").',
      'Search inside one node scans (or binary-searches) its sorted keys for the first key ≥ the one wanted. Equal: found. Otherwise the search continues in the child just before that position. Real B-trees use a large t, often hundreds of keys, so that one node fills a disk **block (page)**. A tree of a billion keys is then only about 4 levels deep, and a lookup reads about 4 blocks.',
    ],
    terms: [
      { term: 'B-tree', meaning: 'A balanced search tree with many sorted keys per node and all leaves at the same depth.' },
      { term: 'Minimum degree t', meaning: 'CLRS\'s size parameter: non-root nodes hold t − 1 to 2t − 1 keys, and one more child than keys unless they are leaves.' },
      { term: 'Block (page)', meaning: 'The unit a disk or the operating system reads at once, often 4096 bytes or more.' },
    ],
    program: { code: `#include <stdio.h>

#define T 2                                // minimum degree: 1 to 3 keys per node, up to 4 children
struct bnode {
    int n;                                 // keys in use
    int keys[2 * T - 1];                   // sorted
    struct bnode *child[2 * T];            // child[i] holds keys between keys[i-1] and keys[i]
};

int search(struct bnode *x, int key) {
    while (x != NULL) {
        int i = 0;
        while (i < x->n && key > x->keys[i]) i++;   // first key >= the one we want
        printf("  node starting %d: i = %d\\n", x->keys[0], i);
        if (i < x->n && key == x->keys[i]) return 1;
        x = x->child[i];                   // NULL in a leaf: not found
    }
    return 0;
}

int main(void) {
    struct bnode a = { 2, { 5, 10 }, { NULL } }, b = { 3, { 25, 30, 35 }, { NULL } };
    struct bnode c = { 1, { 50 }, { NULL } };
    struct bnode root = { 2, { 20, 40 }, { &a, &b, &c } };
    printf("search 30: %d\\n", search(&root, 30));
    printf("search 45: %d\\n", search(&root, 45));
    return 0;
}
`, note: 'The two-level tree is built by hand with t = 2: root keys 20 and 40, and three leaves. In each node the inner loop finds i, the first key that is not smaller than the one wanted. Searching 30: at the root i = 1 (30 is between 20 and 40), so it goes to child[1] and finds 30 there. Searching 45: i = 2 at the root, child[2] is the leaf 50 with i = 0, and child[0] of a leaf is NULL: not found.' },
    internals: [
      '**Layout.** t fixes the node layout: an int count, an array of 2t − 1 keys and an array of 2t child pointers. A leaf\'s child pointers are all NULL here; real implementations often keep a separate leaf flag instead.',
      '**Height.** CLRS shows that a B-tree with n ≥ 1 keys and minimum degree t has height h ≤ log_t((n + 1)/2), counting edges from the root. A large t makes the base of the logarithm large, which is the whole point.',
      '**Split.** Insertion keeps the bound by splitting a full node (2t − 1 keys) around its median key and moving that key up. The tree grows taller only when the root splits.',
      '**In real code.** Database indexes (SQLite, PostgreSQL, MySQL/InnoDB, mostly the B+-tree variant, which keeps all records in the leaves) and filesystems such as Btrfs and XFS. Because one node\'s keys sit next to each other in memory, B-trees are also cache-friendly in RAM.',
    ],
    experiments: [
      'Example 1: searching 35 in the program\'s tree. At the root, 35 > 20 and 35 < 40, so i = 1 and the search goes to child[1] = 25 30 35. There i = 2 and keys[2] is 35: found after 2 nodes.',
      'Example 2: with t = 2, the node 25 30 35 is full (2t − 1 = 3 keys). Inserting 33 there needs a split: the median 30 moves up into the root (giving root keys 20 30 40), and 25 and 35 become two nodes, with 33 going to the right one.',
      'Example 3: with t = 100, a node holds up to 199 keys and has up to 200 children. Two levels below the root there can already be 40 000 nodes, so a billion keys fit in about 4 to 5 levels.',
      'In the program, search for 5 and for 60, and predict the i values printed for each node first.',
      'Replace the linear scan inside a node with a binary search over keys[0 … n − 1] and check that the output is unchanged.',
    ],
    debug: { brief: 'A learner writes the in-node scan as `while (i < x->n && key >= x->keys[i]) i++;` (>= instead of >). Searching the program\'s tree for 20, which is in the root, now prints "search 20: 0". Why?', hint: 'When key equals keys[i], does the loop stop at i or move past it?', rootCause: 'With >=, the loop also steps past a key equal to the one wanted. For 20 it stops at i = 1 (20 < 40), so the test key == x->keys[1] compares 20 with 40 and fails, and the search descends into child[1] (25 30 35), where 20 is not. Every key stored in an internal node is missed this way.', fix: 'Stop at the first key that is not smaller: while (i < x->n && key > x->keys[i]) i++;' },
    quiz: [
      { q: 'With minimum degree t (CLRS), at most how many keys can a node hold?', options: ['2t − 1', 't − 1', '2t', 't'], answer: 0, explain: 'A node holds t − 1 to 2t − 1 keys (the root may hold as few as 1). 2t is the maximum number of children.' },
      { q: 'An internal B-tree node holds 4 keys. How many children does it have?', options: ['5', '4', '8', '2'], answer: 0, explain: 'k sorted keys divide the key range into k + 1 intervals, one per child.' },
      { q: 'In the program, the first search is changed to search(&root, 35). Which lines are printed before "search 35: 1"?', options: ['node starting 20: i = 1, then node starting 25: i = 2', 'node starting 20: i = 2, then node starting 50: i = 0', 'node starting 20: i = 1, then node starting 25: i = 3', 'Only node starting 20: i = 1'], answer: 0, explain: 'At the root 35 lies between 20 and 40 (i = 1). In child[1] = 25 30 35, the first key ≥ 35 is keys[2], which is equal: found.' },
      { q: 'Why do databases use B-trees rather than binary trees for on-disk indexes?', options: ['Many keys per node keep the tree a few levels deep, so a lookup reads few disk blocks', 'B-trees need no key comparisons', 'Binary trees cannot store integers', 'B-trees never need rebalancing'], answer: 0, explain: 'A balanced binary tree of a billion keys is about 30 levels deep, potentially 30 block reads. A B-tree with hundreds of keys per node needs about 4.' },
    ],
    practical: { task: 'Change the second search to search(&root, 60) (keep the label) and run. How many "node starting" lines does that search print?', accept: ['2', 'two'], hint: '60 > 40 at the root. Which child is next, and what is below it?', explain: 'At the root i = 2, so the search goes to the leaf 50, where i = 1; child[1] of the leaf is NULL. Two nodes, then not found.' },
  }),
];
