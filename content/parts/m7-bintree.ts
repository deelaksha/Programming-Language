import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-bintree split into four one-idea lessons: the node and its vocabulary, then the three depth-first orders.
// Every tree is built the same way from fixed values with make(), every malloc is checked, and every node is
// freed; part 4 makes the postorder free visible by printing each node as it is freed.
const TREE = `    /*         1
     *       /   \\
     *      2     3
     *     / \\     \\
     *    4   5     6
     */
    struct node *root = make(1, make(2, make(4, NULL, NULL), make(5, NULL, NULL)),
                                make(3, NULL, make(6, NULL, NULL)));`;

const HEAD = `#include <stdio.h>
#include <stdlib.h>

struct node { int val; struct node *left, *right; };

struct node *make(int val, struct node *left, struct node *right) {
    struct node *n = malloc(sizeof *n);
    if (n == NULL) exit(1);
    n->val = val;
    n->left = left;
    n->right = right;
    return n;
}
`;

const DESTROY = `void destroy(struct node *t) {          // frees every node, children before parent
    if (t == NULL) return;
    destroy(t->left);
    destroy(t->right);
    free(t);
}
`;

const TREE_ART = `        1
      /   \\
     2     3
    / \\     \\
   4   5     6`;

export const parts: Lesson[] = [
  L({
    id: 'm7-bintree.1', title: 'The binary tree node',
    summary: 'A binary tree node is a struct with a value and two child pointers; NULL means no child.',
    prerequisites: ['m3-recursion', 'm3-struct', 'm7-queue'],
    intro: [
      'Arrays and lists are linear: every element has one successor. A **tree** branches. In a **binary tree** each node has at most two children, called left and right. In C a node is a struct with a value and two pointers; NULL means "no child here".',
      'Vocabulary: the **root** is the top node (it has no parent). A **leaf** has no children: both pointers are NULL. The **depth** of a node is the number of edges from the root down to it (the root has depth 0). The **height** of a tree is the length of its longest root-to-leaf path; this lesson counts nodes (a leaf has height 1, an empty tree 0), while many books count edges. Every node is the root of its own **subtree**.',
      'Trees are recursive: a binary tree is either empty (NULL), or a node with a left binary tree and a right binary tree. So tree functions are usually one base case for NULL plus two recursive calls: `count = 1 + count(left) + count(right)`.',
    ],
    terms: [
      { term: 'Root / leaf', meaning: 'The top node, with no parent / a node with no children.' },
      { term: 'Parent / child', meaning: 'A node and a node directly below it.' },
      { term: 'Subtree', meaning: 'A node together with all nodes below it.' },
      { term: 'Depth', meaning: 'Edges from the root to a node (root = 0).' },
      { term: 'Height', meaning: 'Length of the longest root-to-leaf path. Here counted in nodes: leaf = 1, empty tree = 0.' },
    ],
    program: {
      note: 'make() allocates one node, checks the malloc, and fills in the value and both child pointers. The tree is 1 with children 2 and 3, both leaves. Step into count(root): each call on a node adds 1 and calls itself on both children; the calls on NULL children return 0. At the end the three nodes are freed by hand, the leaves first, because root->left and root->right are read to reach them.',
      code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int val;
    struct node *left, *right;           // NULL means "no child here"
};

struct node *make(int val, struct node *left, struct node *right) {
    struct node *n = malloc(sizeof *n);
    if (n == NULL) exit(1);
    n->val = val;
    n->left = left;
    n->right = right;
    return n;
}

int count(struct node *t) {              // empty tree: 0 nodes
    if (t == NULL) return 0;
    return 1 + count(t->left) + count(t->right);
}

int height(struct node *t) {             // nodes on the longest root-to-leaf path
    if (t == NULL) return 0;
    int hl = height(t->left), hr = height(t->right);
    return 1 + (hl > hr ? hl : hr);
}

int main(void) {
    struct node *root = make(1, make(2, NULL, NULL), make(3, NULL, NULL));   // 2 and 3 are leaves
    printf("root %d, children %d and %d\\n", root->val, root->left->val, root->right->val);
    printf("count = %d, height = %d\\n", count(root), height(root));
    free(root->left);                    // children first: root->left and root->right
    free(root->right);                   // must still be readable to reach them
    free(root);
    return 0;
}
`,
    },
    internals: [
      'make(1, make(2, NULL, NULL), make(3, NULL, NULL)) evaluates its arguments first, so the leaves are allocated before the root that points at them. The tree is built bottom-up from fixed values, which makes it the same on every run.',
      'A binary tree with n nodes has n + 1 NULL child pointers: there are 2n pointers, and n − 1 of them point at nodes (every node except the root has exactly one parent). So count on n nodes makes 2n + 1 calls: n on nodes, n + 1 on NULL.',
      'Details (optional): on x86-64, sizeof(struct node) is 24 bytes: a 4-byte int, 4 bytes of padding so the pointers are 8-byte aligned, and two 8-byte pointers. glibc\'s malloc gives each request a 32-byte chunk, including its own header.',
    ],
    experiments: [
      'Example 1: make(7, NULL, NULL) is a tree of one node. It is both the root and a leaf; count gives 1 + 0 + 0 = 1 and height gives 1 + max(0, 0) = 1.',
      'Example 2: in the program\'s tree, root 1 has depth 0, nodes 2 and 3 have depth 1. Both root-to-leaf paths (1-2, 1-3) have 2 nodes, so the height is 2. The subtree rooted at 2 is just the leaf 2.',
      'Example 3: count(root) for the program\'s tree: count(1) = 1 + count(2) + count(3); count(2) = 1 + count(NULL) + count(NULL) = 1, and the same for 3; so count(1) = 3. That took 7 calls: 3 on nodes and 4 on NULL children (n + 1 = 4).',
      'Give node 2 a left child: make(2, make(4, NULL, NULL), NULL). Predict count and height (4 and 3) before running, and remember to free the new node too.',
    ],
    debug: {
      brief: 'height() gives the right answer for the first tree, but the program crashes while computing the height of the second one. Run it, then step until the crash and look at t.',
      code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int val;
    struct node *left, *right;
};

struct node *make(int val, struct node *left, struct node *right) {
    struct node *n = malloc(sizeof *n);
    n->val = val;
    n->left = left;
    n->right = right;
    return n;
}

// height in nodes: a leaf has height 1
int height(struct node *t) {
    if (t->left == NULL && t->right == NULL) return 1;   // a leaf
    int hl = height(t->left), hr = height(t->right);
    return 1 + (hl > hr ? hl : hr);
}

void destroy(struct node *t) {
    if (t == NULL) return;
    destroy(t->left);
    destroy(t->right);
    free(t);
}

int main(void) {
    struct node *full = make(2, make(1, NULL, NULL), make(3, NULL, NULL));
    printf("full tree: height %d\\n", height(full));
    struct node *chain = make(1, NULL, make(2, NULL, NULL));
    printf("chain: height %d\\n", height(chain));
    destroy(full);
    destroy(chain);
    return 0;
}
`,
      hint: 'Which call can reach the first line of height() with t == NULL?',
      rootCause: 'The base case only handles leaves. In the second tree node 1 has a right child but no left child, so it is not a leaf, and height(t->left) is called with t == NULL. The next t->left reads address 0x8 (the offset of left inside struct node): a NULL-pointer dereference, and the process is killed by SIGSEGV. The first tree worked only because every node there has zero or two children.',
      fix: 'Make the empty tree the base case: if (t == NULL) return 0; — a leaf then gets 1 + max(0, 0) = 1 automatically, and the special leaf test is unnecessary.',
    },
    quiz: [
      { q: 'How many NULL child pointers does a binary tree with 6 nodes have?', options: ['7', '6', '5', '12'], answer: 0, explain: '6 nodes have 12 child pointers; 5 of them point at the non-root nodes, so 7 are NULL. In general n + 1.' },
      { q: 'Which node is a leaf?', options: ['A node whose left and right pointers are both NULL', 'The root', 'Any node with exactly one child', 'A node at depth 1'], answer: 0, explain: 'A leaf has no children. The root of a one-node tree is also a leaf, but in general the root has children.' },
      { q: 'With height counted in nodes (leaf = 1, empty = 0), what is the height of this tree?', code: `    1
     \\
      2
       \\
        3`, options: ['3', '2', '1', '0'], answer: 0, explain: 'The only root-to-leaf path is 1-2-3: three nodes. Counting edges instead would give 2.' },
      { q: 'What is the depth of the root?', options: ['0', '1', 'The height of the tree', 'It has no depth'], answer: 0, explain: 'Depth counts edges from the root, and the root is zero edges from itself.' },
    ],
    practical: { task: 'Run the program. What does count print?', accept: ['3', 'count = 3'], hint: 'The second output line.', explain: 'Three nodes: the root 1 and the leaves 2 and 3.' },
  }),

  L({
    id: 'm7-bintree.2', title: 'Preorder traversal',
    summary: 'Preorder visits a node first, then its whole left subtree, then its whole right subtree.',
    prerequisites: ['m7-bintree.1'],
    intro: [
      'A **traversal** visits every node of a tree exactly once. The recursive traversals differ only in when the node itself is visited relative to its two subtrees.',
      '**Preorder**: visit the node, then traverse its left subtree, then its right subtree. The root is always first, and every parent comes before all of its descendants. For the tree used in this lesson (1 with children 2 and 3; 2 with children 4 and 5; 3 with right child 6) preorder gives 1 2 4 5 3 6.',
      'Because a parent always comes before its children, preorder is the natural order for printing a tree as an indented outline, or for copying or saving a tree: when a node is written, its parent already exists.',
    ],
    terms: [
      { term: 'Traversal', meaning: 'Visiting every node of a tree exactly once, in some order.' },
      { term: 'Visit', meaning: 'Doing the work for one node, here printing its value.' },
      { term: 'Preorder', meaning: 'Node, then left subtree, then right subtree.' },
    ],
    program: {
      note: 'preorder prints a node before recursing, and indents it by 2 spaces per level of depth (%*s prints an empty string padded to 2 * depth characters). The output is an outline of the tree: 1, then the subtree of 2 (2, 4, 5), then the subtree of 3 (3, 6). Watch the call stack: preorder(1) → preorder(2) → preorder(4) → preorder(NULL). destroy frees every node at the end.',
      code: `${HEAD}
void preorder(struct node *t, int depth) {   // node, then left subtree, then right subtree
    if (t == NULL) return;
    printf("%*s%d\\n", 2 * depth, "", t->val);  // indent by depth: the root is at depth 0
    preorder(t->left, depth + 1);
    preorder(t->right, depth + 1);
}

${DESTROY}
int main(void) {
${TREE}
    preorder(root, 0);
    destroy(root);
    return 0;
}
`,
    },
    internals: [
      'The recursion depth of a traversal is the height of the tree, plus one for the call on a NULL child. For this tree that is 3 + 1 = 4 frames at most. A balanced tree with a million nodes has a height of about 20; a one-sided tree of a million nodes would need a million frames, enough to overflow the default 8 MiB stack.',
      'Each traversal makes 2n + 1 calls on a tree of n nodes (n on nodes, n + 1 on NULL children): 13 calls for these 6 nodes. The work is O(n).',
      'Details (optional): preorder without recursion uses an explicit stack. Push the root; then repeatedly pop a node, visit it, push its right child and then its left child. The left child is pushed last, so it is popped first, and the output is again 1 2 4 5 3 6.',
    ],
    experiments: [
      'Example 1: preorder(1) prints 1, then calls preorder(2). That prints 2 and calls preorder(4), which prints 4 and returns after two NULL calls. Back in preorder(2), the right child 5 is printed. Then preorder(1) moves on to its right subtree: 3, then 6. Output: 1 2 4 5 3 6.',
      'Example 2: a tree with only right children, 1 → 2 → 3. Preorder prints 1 2 3: every node comes before its single child.',
      'Example 3: the subtree rooted at 2 is printed as one unbroken block (2 4 5). In preorder every subtree is a contiguous run starting with its own root.',
      'Give node 3 a left child: make(3, make(7, NULL, NULL), make(6, NULL, NULL)). Predict the output order (1 2 4 5 3 7 6) before running.',
    ],
    debug: {
      brief: 'This function should print the preorder 1 2 4 5 3 6, but it prints 4 2 5 1 3 6. Find what is out of place.',
      code: `${HEAD}
void preorder(struct node *t) {          // should print node, left subtree, right subtree
    if (t == NULL) return;
    preorder(t->left);
    printf("%d ", t->val);
    preorder(t->right);
}

${DESTROY}
int main(void) {
${TREE}
    printf("pre: ");
    preorder(root);
    printf("\\n");
    destroy(root);
    return 0;
}
`,
      hint: 'In preorder, when must the node itself be printed: before, between or after the two recursive calls?',
      rootCause: 'The printf sits between the two recursive calls, so each node is printed after its whole left subtree: that is a different order (left, node, right). For preorder the node must be printed before either subtree.',
      fix: 'Move printf("%d ", t->val); above preorder(t->left);.',
    },
    quiz: [
      { q: 'For this tree, what does preorder print?', code: TREE_ART, options: ['1 2 4 5 3 6', '4 2 5 1 3 6', '4 5 2 6 3 1', '1 2 3 4 5 6'], answer: 0, explain: 'Node first, then the whole left subtree (2 4 5), then the whole right subtree (3 6).' },
      { q: 'In preorder, which node is always printed first?', options: ['The root', 'The leftmost leaf', 'The smallest value', 'The last leaf'], answer: 0, explain: 'The first call is on the root, and preorder prints a node before recursing.' },
      { q: 'How many calls of preorder (including calls on NULL) does a traversal of a 6-node tree make?', options: ['13', '6', '7', '12'], answer: 0, explain: 'One call per node (6) plus one per NULL child pointer (n + 1 = 7): 13.' },
      { q: 'Why is preorder a good order for copying a tree?', options: ['Each parent is created before its children, so they can be attached to it', 'It visits the nodes in sorted order', 'It frees nodes safely', 'It needs no recursion'], answer: 0, explain: 'A parent always comes before all of its descendants in preorder.' },
    ],
    practical: { task: 'Run the program. How many spaces are in front of the 6 on the last line?', accept: ['4', 'four'], hint: 'Node 6 is at depth 2, and each level adds 2 spaces.', explain: '6 is a child of 3, which is a child of the root: depth 2, so 2 * 2 = 4 spaces.' },
  }),

  L({
    id: 'm7-bintree.3', title: 'Inorder traversal',
    summary: 'Inorder visits the whole left subtree, then the node, then the whole right subtree.',
    prerequisites: ['m7-bintree.2'],
    intro: [
      '**Inorder**: traverse the left subtree, then visit the node, then traverse the right subtree. The node is visited between its two subtrees.',
      'For this lesson\'s tree, inorder gives 4 2 5 1 3 6. The first node printed is the **leftmost** node: follow left pointers from the root until there is no left child (1 → 2 → 4). The root appears after its whole left subtree and before its whole right subtree.',
      'Reading a tree inorder is like flattening it onto a line from left to right: every node lands between everything in its left subtree and everything in its right subtree. That is why, in a tree whose values are arranged with smaller values on the left (a search tree), inorder lists the values in sorted order.',
    ],
    terms: [
      { term: 'Inorder', meaning: 'Left subtree, then node, then right subtree.' },
      { term: 'Leftmost node', meaning: 'The node reached by following left pointers from the root until there is none; inorder prints it first.' },
    ],
    program: {
      note: 'The only change from preorder is where the printf sits: between the two recursive calls. Step through it: inorder(1) goes down to inorder(4), which prints 4 after its (empty) left subtree; back in inorder(2), 2 is printed, then 5; then 1, then 3 and 6. The output is 4 2 5 1 3 6.',
      code: `${HEAD}
void inorder(struct node *t) {           // left subtree, then node, then right subtree
    if (t == NULL) return;
    inorder(t->left);
    printf("%d ", t->val);
    inorder(t->right);
}

${DESTROY}
int main(void) {
${TREE}
    printf("in: ");
    inorder(root);
    printf("\\n");
    destroy(root);
    return 0;
}
`,
    },
    internals: [
      'A call inorder(t) cannot print t until inorder(t->left) has returned. So the frames for 1, 2 and 4 are all on the stack when the first value (4) is printed: the descent along left pointers is exactly the path to the leftmost node.',
      'Inorder alone does not determine the shape of a tree: the trees 1 → right 2 and 2 → left 1 both give 1 2. Preorder together with inorder (with distinct values) does determine it, which is how a tree can be rebuilt from two traversals.',
      'Details (optional): in a binary search tree (the next lesson) every value in a left subtree is smaller than the node and every value in a right subtree larger, so inorder prints the values in increasing order. Tree sort is built on that.',
    ],
    experiments: [
      'Example 1: the subtree rooted at 2 (children 4 and 5) gives 4 2 5: left, node, right. The whole tree gives that block, then 1, then the right subtree of 1, which is 3 6 (3 has no left child, so it is printed before 6).',
      'Example 2: the tree 4 with children 2 and 6, where 2 has children 1 and 3 and 6 has children 5 and 7. Inorder gives 1 2 3 4 5 6 7: the values were placed with smaller ones on the left, so inorder comes out sorted.',
      'Example 3: a tree with only left children, 3 → 2 → 1. Inorder gives 1 2 3: the deepest node is the leftmost, so it is printed first, and each parent follows its child.',
      'Give node 3 a left child 7 (make(3, make(7, NULL, NULL), make(6, NULL, NULL))). Predict the inorder output (4 2 5 1 7 3 6) before running.',
    ],
    debug: {
      brief: 'This should print the inorder 4 2 5 1 3 6, but it prints 6 3 1 5 2 4: the right order, backwards. Find the mistake.',
      code: `${HEAD}
void inorder(struct node *t) {           // left subtree, then node, then right subtree
    if (t == NULL) return;
    inorder(t->right);
    printf("%d ", t->val);
    inorder(t->left);
}

${DESTROY}
int main(void) {
${TREE}
    printf("in: ");
    inorder(root);
    printf("\\n");
    destroy(root);
    return 0;
}
`,
      hint: 'Which subtree is traversed first?',
      rootCause: 'The two recursive calls are swapped: the right subtree is traversed before the node and the left subtree after it. That is a mirror-image inorder (right, node, left), so the output is the inorder reversed.',
      fix: 'Call inorder(t->left); before the printf and inorder(t->right); after it.',
    },
    quiz: [
      { q: 'For this tree, what does inorder print?', code: TREE_ART, options: ['4 2 5 1 3 6', '1 2 4 5 3 6', '4 5 2 6 3 1', '1 2 3 4 5 6'], answer: 0, explain: 'Left subtree (4 2 5), then the root 1, then the right subtree (3 6). The others are preorder, postorder and row by row.' },
      { q: 'Which node does inorder print first?', options: ['The leftmost node: follow left pointers from the root until there is none', 'The root', 'The rightmost node', 'The first leaf created'], answer: 0, explain: 'Nothing can be printed before the left subtree is finished, all the way down the left pointers.' },
      { q: 'In inorder, where does the root appear?', options: ['After all of its left subtree and before all of its right subtree', 'Always first', 'Always last', 'Always in the middle position of the output'], answer: 0, explain: 'It is visited between its two subtrees. Its position depends on the size of the left subtree, so it is in the middle only if both subtrees have the same size.' },
      { q: 'What does inorder print for this tree?', code: `    4
   / \\
  2   6
 / \\
1   3`, options: ['1 2 3 4 6', '4 2 1 3 6', '1 3 2 6 4', '4 2 6 1 3'], answer: 0, explain: 'Left subtree of 4 is 2 with 1 and 3, giving 1 2 3; then 4; then 6. Smaller values are on the left, so the result is sorted.' },
    ],
    practical: { task: 'Run the program. What value is printed fourth?', accept: ['1'], hint: 'The left subtree of the root has three nodes.', explain: 'The left subtree (4 2 5) takes the first three places, so the root 1 is fourth.' },
  }),

  L({
    id: 'm7-bintree.4', title: 'Postorder traversal and freeing a tree',
    summary: 'Postorder visits both subtrees before the node, which is exactly the order needed to free a tree.',
    prerequisites: ['m7-bintree.3'],
    intro: [
      '**Postorder**: traverse the left subtree, then the right subtree, then visit the node. The node comes last, after everything below it. For this lesson\'s tree, postorder gives 4 5 2 6 3 1; the root is always last.',
      'Postorder is the order for any computation that needs the results of both children before it can finish the node. count and height from part 1 are postorder computations: each call combines the two answers from its subtrees.',
      'Freeing a tree is the most important postorder job. A node may be freed only after both of its subtrees, because its left and right pointers are needed to reach them. Freeing the node first and then reading t->left reads freed memory: undefined behavior.',
    ],
    terms: [
      { term: 'Postorder', meaning: 'Left subtree, then right subtree, then node.' },
      { term: 'Use after free', meaning: 'Reading or writing a heap block after it has been freed: undefined behavior.' },
    ],
    program: {
      note: 'postorder prints each node after both of its subtrees: 4 5 2 6 3 1. destroy follows the same order and prints each value just before freeing the node, so the "free" lines appear in exactly the postorder: the leaves 4 and 5 before their parent 2, and the root 1 last. Each node\'s left and right pointers are read before it is freed.',
      code: `${HEAD}
void postorder(struct node *t) {         // left subtree, then right subtree, then node
    if (t == NULL) return;
    postorder(t->left);
    postorder(t->right);
    printf("%d ", t->val);
}

void destroy(struct node *t) {           // postorder: both subtrees first, then the node
    if (t == NULL) return;
    destroy(t->left);
    destroy(t->right);
    printf("free %d\\n", t->val);         // the last time this node is read
    free(t);
}

int main(void) {
${TREE}
    printf("post: ");
    postorder(root);
    printf("\\n");
    destroy(root);
    return 0;
}
`,
    },
    internals: [
      'In destroy, the call destroy(t->left) reads t->left while t is still allocated, and so does destroy(t->right). Only after both have returned is free(t) called, and t is never read again. Every node is freed exactly once because the traversal visits every node exactly once.',
      'height is postorder too: `int hl = height(t->left), hr = height(t->right); return 1 + (hl > hr ? hl : hr);` cannot compute the node\'s answer until both children have answered.',
      'Details (optional): postorder also evaluates an expression tree: for (3 + 4) * 2, stored as * with children + (3, 4) and 2, postorder gives 3 4 + 2 *, operands before their operator, which is how a stack calculator evaluates it.',
    ],
    experiments: [
      'Example 1: postorder on the subtree rooted at 2 gives 4 5 2: both children, then the node. On the subtree rooted at 3 it gives 6 3 (no left child). Then the root: 4 5 2 6 3 1.',
      'Example 2: destroy on a single node: destroy(NULL) twice (nothing happens), then free. On the tree 1 with children 2 and 3, the frees happen in the order 2, 3, 1: the leaves first, the root last.',
      'Example 3: height on this tree in postorder: height(4) = height(5) = height(6) = 1; height(2) = 1 + max(1, 1) = 2; height(3) = 1 + max(0, 1) = 2; height(1) = 1 + max(2, 2) = 3. Each value is computed only after both children\'s.',
      'Before trying it, explain what would go wrong if destroy called free(t) before its two recursive calls. (t->left would be read from freed memory: undefined behavior that AddressSanitizer reports as heap-use-after-free.)',
    ],
    debug: {
      brief: 'This destroy frees each node before its subtrees. The simulator warns about reads from freed memory, gcc -Wall warns "pointer \'t\' used after \'free\'", and the gcc build crashed with a segmentation fault on our test machine. Step through destroy(root).',
      code: `${HEAD}
void destroy(struct node *t) {
    if (t == NULL) return;
    printf("free %d\\n", t->val);
    free(t);                             // free the node first...
    destroy(t->left);                    // ...then its subtrees
    destroy(t->right);
}

int main(void) {
${TREE}
    destroy(root);
    return 0;
}
`,
      hint: 'After free(t), is the memory that holds t->left still yours to read?',
      rootCause: 'free(t) runs first, and then destroy(t->left) and destroy(t->right) read the child pointers out of the freed block: use after free, undefined behavior. glibc writes its own bookkeeping into a freed block, so the pointer read back can be garbage, and following it crashed the gcc build.',
      fix: 'Free in postorder: destroy(t->left); destroy(t->right); free(t); — the node is freed only after its pointers have been used.',
    },
    quiz: [
      { q: 'For this tree, what does postorder print?', code: TREE_ART, options: ['4 5 2 6 3 1', '4 2 5 6 3 1', '1 3 6 2 5 4', '6 3 5 4 2 1'], answer: 0, explain: 'Both subtrees completely before the node: 4 5 2, then 6 3, then the root 1 last.' },
      { q: 'Why does destroy free a node only after both recursive calls?', options: ['free(t) first would make t->left and t->right reads of freed memory', 'free requires its argument to be a leaf', 'Preorder would free the nodes twice', 'It is only a style convention'], answer: 0, explain: 'After free(t), the node\'s memory may be reused by the allocator; reading t->left from it is undefined behavior.' },
      { q: 'In postorder, which node is always visited last?', options: ['The root', 'The rightmost leaf', 'The leftmost leaf', 'The deepest node'], answer: 0, explain: 'The root waits for both of its subtrees, which contain every other node.' },
      { q: 'Which of these functions is a postorder computation?', options: ['height: 1 + the larger of the two children\'s heights', 'Printing a tree as an indented outline', 'Finding the leftmost node', 'Printing the root\'s value'], answer: 0, explain: 'height needs both children\'s results before it can finish the node. The outline is preorder; the others need no full traversal.' },
    ],
    practical: { task: 'Run the program. Which node is freed last?', accept: ['1', 'free 1', 'the root'], hint: 'The last output line.', explain: 'In postorder the root comes after both of its subtrees, so it is freed last.' },
  }),
];
