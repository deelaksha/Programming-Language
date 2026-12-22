import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-bst split into three parts: search, insert, delete.
export const m7BstParts: Lesson[] = [
  L({
    id: 'm7-bst.1', title: 'BST search',
    summary: 'The BST invariant lets search discard a whole subtree at every node, so search costs O(h).',
    prerequisites: ['m7-bintree'],
    intro: [
      'A **binary search tree (BST)** is a binary tree with one rule, the **BST invariant**: **every key in a node\'s left subtree is smaller than the node\'s key, and every key in its right subtree is larger.** The rule covers whole subtrees, not just the two children. (These lessons store no duplicate keys.)',
      'Search uses the invariant like binary search on an array. Compare the key you want with the current node. Equal: stop. Smaller: the key can only be in the left subtree. Larger: only in the right. Each comparison throws away a whole subtree.',
      'The walk goes down one level per comparison and ends at the key or at a NULL link, which means "not in the tree". So search costs at most h comparisons for a tree of **height h** (the number of nodes on its longest root-to-leaf path). That is written **O(h)**.',
    ],
    terms: [
      { term: 'Binary search tree (BST)', meaning: 'A binary tree that obeys the BST invariant at every node.' },
      { term: 'BST invariant', meaning: 'Every key in a node\'s left subtree < the node\'s key < every key in its right subtree.' },
      { term: 'Height h', meaning: 'The number of nodes on the longest path from the root down to a leaf.' },
      { term: 'O(h)', meaning: 'Cost proportional to the tree\'s height.' },
    ],
    lab: { id: 'tree', props: { mode: 'bst' }, caption: 'Insert 50, 30, 70, 20, 40, 60, 80, then search for a key. Each step highlights the node being compared and the direction taken: left when the key is smaller, right when it is larger.' },
    program: { code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int key;
    struct node *left, *right;
};

struct node *search(struct node *t, int key) {
    while (t != NULL && t->key != key) {
        printf("visit %d\\n", t->key);
        t = key < t->key ? t->left : t->right;
    }
    return t;
}

int main(void) {
    struct node n20 = { 20, NULL, NULL }, n40 = { 40, NULL, NULL };
    struct node n30 = { 30, &n20, &n40 }, n70 = { 70, NULL, NULL };
    struct node root = { 50, &n30, &n70 };
    printf("40: %s\\n", search(&root, 40) ? "found" : "not found");
    printf("45: %s\\n", search(&root, 45) ? "found" : "not found");
    return 0;
}
`, note: 'The tree is built by hand from five struct node variables, so the only new code is search. Step it: each "visit" line is one comparison. Searching for 40 goes 50 → 30 → 40. Searching for 45 goes 50 → 30 → 40 and then takes 40\'s right link, which is NULL, so the loop ends with t == NULL: not found.' },
    internals: [
      '**Compare.** One direction is enough: if key < t->key, every key in t\'s right subtree is larger than t->key, so larger than key, and the key cannot be there. The invariant guarantees this at every node, not only at the root.',
      '**Descend.** The loop needs no recursion and no extra memory: one pointer moves down the tree. For n keys the height is at least ⌈log₂(n + 1)⌉ (the program\'s full 7-key tree would have height 3) and at most n. So search costs between about log₂ n and n comparisons, depending on the tree\'s shape.',
      '**Order.** A BST also answers ordered questions a hash table cannot. The minimum is the leftmost node (follow left links until the next one is NULL) and the maximum the rightmost, both O(h).',
    ],
    experiments: [
      'Example 1: in the tree 50; 30, 70; 20, 40, 60, 80, searching for 60 compares 50 (60 > 50, go right), 70 (60 < 70, go left), 60 (equal): found after 3 comparisons.',
      'Example 2: in the same tree, searching for 65 compares 50, 70 and 60, then takes 60\'s right link, which is NULL: not found after 3 comparisons. A miss costs at most the height, like a hit.',
      'Example 3: root 50 with left child 30, and 60 as 30\'s right child, is NOT a BST. 60 > 30 is fine for that pair, but 60 sits in 50\'s left subtree and is larger than 50. A search for 60 goes right at 50 and never finds it.',
      'In the program, search for 20 and for 80 and count the visit lines before each answer.',
      'Write tree_min(t), which follows left links while t->left != NULL, and print the minimum of the hand-built tree (20).',
    ],
    debug: { brief: 'search finds 50 (the root) but reports "not found" for 40, which is in the tree.', code: `#include <stdio.h>

struct node { int key; struct node *left, *right; };

struct node *search(struct node *t, int key) {
    while (t != NULL && t->key != key)
        t = key > t->key ? t->left : t->right;
    return t;
}

int main(void) {
    struct node n20 = { 20, NULL, NULL }, n40 = { 40, NULL, NULL };
    struct node n30 = { 30, &n20, &n40 }, n70 = { 70, NULL, NULL };
    struct node root = { 50, &n30, &n70 };
    printf("50: %s\\n", search(&root, 50) ? "found" : "not found");
    printf("40: %s\\n", search(&root, 40) ? "found" : "not found");
    return 0;
}
`, hint: 'At node 50, searching for 40, which way does the ?: expression send the walk?', rootCause: 'The comparison is reversed: key > t->key ? t->left : t->right sends larger keys left. For 40 at node 50, 40 < 50, so it goes right to 70, then (40 < 70) right again to NULL. The root is found only because the loop never moves for it.', fix: 't = key < t->key ? t->left : t->right;' },
    quiz: [
      { q: 'In the tree 50; 30, 70; 20, 40, 60, 80, which keys are compared when searching for 45?', options: ['50, 30, 40', '50, 70, 60', '50, 40', '20, 30, 40, 50'], answer: 0, explain: '45 < 50 → left to 30; 45 > 30 → right to 40; 45 > 40 → right, which is NULL: not found after 3 comparisons.' },
      { q: 'Root 50 has left child 30, and 30 has right child 60. Is this a valid BST?', options: ['No: 60 is in the left subtree of 50, so it must be smaller than 50', 'Yes: 60 > 30, so it may be 30\'s right child', 'Yes: only each parent and its children are compared', 'No: a right child must be a leaf'], answer: 0, explain: 'The invariant applies to whole subtrees. Every key below 50\'s left link must be smaller than 50.' },
      { q: 'A BST has height 5. At most how many nodes does a search visit?', options: ['5', '1', '10', '31'], answer: 0, explain: 'Search moves down one level per comparison and never goes back up, so it visits at most one node per level.' },
      { q: 'What does the program print for the search of 70? (Count the visit lines.)', code: `printf("70: %s\\n", search(&root, 70) ? "found" : "not found");`, options: ['visit 50, then 70: found', '70: found, with no visit lines', 'visit 50, visit 30, then 70: not found', 'visit 50, visit 70, then 70: found'], answer: 0, explain: 'The loop prints a visit line only for nodes whose key differs. 50 is visited (70 > 50, go right), then t->key is 70, so the loop stops and search returns that node.' },
    ],
    practical: { task: 'Change the second search in the program to search(&root, 80) (keep the label as it is) and run it. How many "visit" lines does that search print?', accept: ['2', 'two'], hint: 'Follow the comparisons from 50: which links does 80 take?', explain: '80 > 50 → right to 70 (visit 50); 80 > 70 → right to NULL (visit 70). Two visits, then not found, because the hand-built 70 has no children.' },
  }),

  L({
    id: 'm7-bst.2', title: 'BST insert',
    summary: 'Insert walks the search path and hangs a new leaf at the NULL link where the search fell off the tree.',
    prerequisites: ['m7-bst.1'],
    intro: [
      '**Insert** makes the same walk as search. If it finds the key, there is nothing to do (no duplicates). If it reaches a NULL link, that link is exactly where the key belongs. The new node goes there as a **leaf**, a node with no children.',
      'The new node comes from malloc and must be linked into its parent. This lesson\'s recursive insert returns the root of the subtree it was given, and the caller stores it: `t->left = insert(t->left, key)`. For an existing subtree that stores the same pointer back; for the NULL link at the bottom it stores the new node. In main, `root = insert(root, key)` does the same for an empty tree.',
      '**The shape depends on the insertion order.** Keys in random order give a height close to log₂ n on average. Keys in sorted order (1, 2, 3 …) make each new key the right child of the previous one: a **degenerate tree** of height n, where every operation is O(n).',
      'An **inorder traversal** (left subtree, node, right subtree) of a BST lists the keys in sorted order, whatever the insertion order.',
    ],
    terms: [
      { term: 'Leaf', meaning: 'A node with no children; every new BST node starts as one.' },
      { term: 'Degenerate tree', meaning: 'Each node has at most one child: height n, effectively a linked list.' },
      { term: 'Inorder traversal', meaning: 'Left subtree, then the node, then the right subtree. For a BST it lists the keys in sorted order.' },
    ],
    lab: { id: 'tree', props: { mode: 'bst' }, caption: 'Insert 50, 30, 70, 20, 40, 60, 80 one at a time and watch each key walk down and become a new leaf. Then reset and insert 1 to 7 in order to see the degenerate chain.' },
    program: { code: `#include <stdio.h>
#include <stdlib.h>

struct node { int key; struct node *left, *right; };

struct node *insert(struct node *t, int key) {
    if (t == NULL) {                       // fell off the tree: the new leaf goes here
        struct node *n = malloc(sizeof *n);
        if (n == NULL) exit(1);
        n->key = key;
        n->left = n->right = NULL;
        return n;
    }
    if (key < t->key) t->left = insert(t->left, key);
    else if (key > t->key) t->right = insert(t->right, key);
    return t;                              // equal key: ignored, no duplicates
}

void inorder(struct node *t) {
    if (t == NULL) return;
    inorder(t->left); printf("%d ", t->key); inorder(t->right);
}

void destroy(struct node *t) {
    if (t == NULL) return;
    destroy(t->left); destroy(t->right); free(t);
}

int main(void) {
    int keys[] = { 50, 30, 70, 20, 40, 60, 80 };
    struct node *root = NULL;
    for (int i = 0; i < 7; i++) root = insert(root, keys[i]);
    printf("root %d, root->left %d, root->right %d\\n", root->key, root->left->key, root->right->key);
    printf("inorder: "); inorder(root); printf("\\n");
    destroy(root);
    return 0;
}
`, note: 'Step into insert(root, 30): it compares with 50, calls insert(NULL, 30), which mallocs the node and returns it, and the caller stores it in 50\'s left field. The inorder line prints the keys sorted, which confirms the invariant. destroy frees every node, children before parent.' },
    internals: [
      '**Walk.** Every call returns a pointer, and every caller stores it. Only the call that reaches NULL returns something new; all the others return their own t unchanged, so the stores above the new leaf rewrite the same values.',
      '**Link.** An iterative insert needs no recursion: `struct node **p = &root; while (*p) p = key < (*p)->key ? &(*p)->left : &(*p)->right; *p = n;`. p points to the link itself (root, or a parent\'s left or right field), so writing *p links the new node in.',
      '**Cost.** Inserting n keys in sorted order costs 0 + 1 + … + (n − 1) = n(n − 1)/2 comparisons: O(n²) to build the chain. The balanced trees in m7-avl prevent this.',
      '**Free.** destroy must free a node only after both recursive calls: after free(t), reading t->left would read freed memory.',
    ],
    experiments: [
      'Example 1: inserting 65 into the tree 50; 30, 70; 20, 40, 60, 80 compares 50 (right), 70 (left), 60 (right), finds NULL there and makes 65 the right child of 60.',
      'Example 2: inserting 8, 3, 10, 1, 6 gives root 8 with children 3 and 10, and 1 and 6 below 3. An inorder traversal prints 1 3 6 8 10: sorted, whatever the insertion order.',
      'Example 3: inserting 10, 20, 30, 40 in increasing order makes each key the right child of the one before: a chain of height 4. Searching for 40 then compares all four keys.',
      'In the program, change keys to { 10, 20, 30, 40, 50, 60, 70 } and delete the printf line that prints root->left (root->left is now NULL, and reading through it would crash). The inorder line is unchanged, but the tree is a chain.',
      'Replace the recursive insert with the iterative struct node ** version from the internals and check that the output is unchanged.',
    ],
    debug: { brief: 'Three keys are inserted, but count() reports that the tree has 0 nodes. Step into insert and watch root in main.', code: `#include <stdio.h>
#include <stdlib.h>

struct node { int key; struct node *left, *right; };

void insert(struct node *t, int key) {
    if (t == NULL) {
        t = malloc(sizeof *t);
        t->key = key;
        t->left = t->right = NULL;
        return;
    }
    if (key < t->key) insert(t->left, key);
    else if (key > t->key) insert(t->right, key);
}

int count(struct node *t) {
    if (t == NULL) return 0;
    return 1 + count(t->left) + count(t->right);
}

int main(void) {
    struct node *root = NULL;
    insert(root, 50);
    insert(root, 30);
    insert(root, 70);
    printf("nodes in tree: %d\\n", count(root));
    return 0;
}
`, hint: 'insert receives a copy of root. What happens to a value assigned to a parameter when the function returns?', rootCause: 'C passes arguments by value: t is a local copy of root. insert(root, 50) stores the new node in its own t, and that copy disappears when insert returns, so root in main stays NULL. Every call does the same. All three nodes become unreachable; AddressSanitizer reports 72 bytes leaked in 3 allocations (24 bytes per node on x86-64 Linux with gcc).', fix: 'Return the subtree root and store it: struct node *insert(struct node *t, int key) { … return t; }, with t->left = insert(t->left, key); in the recursion and root = insert(root, 50); in main. Alternatively pass a struct node ** and write *link = new_node.' },
    quiz: [
      { q: 'Keys 8, 3, 10, 1, 6 are inserted into an empty BST. What does an inorder traversal print?', options: ['1 3 6 8 10', '8 3 1 6 10', '1 6 3 10 8', '8 3 10 1 6'], answer: 0, explain: 'Inorder of any BST is sorted. The others are preorder, postorder and level order.' },
      { q: '65 is inserted into the tree 50; 30, 70; 20, 40, 60, 80. Where does it go?', options: ['Right child of 60', 'Left child of 70', 'Right child of 80', 'Left child of 80'], answer: 0, explain: '65 > 50 → right; 65 < 70 → left to 60; 65 > 60 → right, which is NULL: the new leaf goes there.' },
      { q: 'The keys 1, 2, …, 1000 are inserted in increasing order into an empty BST. What is its height (in nodes)?', options: ['1000', '10', '500', '11'], answer: 0, explain: 'Each new key is larger than all previous ones, so it becomes the right child of the last node: a chain of 1000.' },
      { q: 'Why does the recursive insert return a pointer that the caller stores (t->left = insert(t->left, key))?', options: ['C passes the pointer by value, so the new node must be returned and written into the parent\'s field', 'malloc only works inside a return statement', 'It makes the tree balanced', 'Returning a pointer frees the old node'], answer: 0, explain: 'Assigning to the parameter t changes only insert\'s copy. The store in the caller is what links the new node to its parent.' },
    ],
    practical: { task: 'Add 65 as an eighth key (int keys[] = { 50, 30, 70, 20, 40, 60, 80, 65 }; and loop to 8) and run. What does the inorder line print? (Type the numbers separated by spaces.)', accept: ['20 30 40 50 60 65 70 80', 'inorder: 20 30 40 50 60 65 70 80'], hint: 'Inorder of a BST is always sorted.', explain: '65 becomes the right child of 60, and inorder lists it between 60 and 70.' },
  }),

  L({
    id: 'm7-bst.3', title: 'BST delete',
    summary: 'Delete has three cases: a leaf, a node with one child, and a node with two children, which takes its inorder successor\'s key.',
    prerequisites: ['m7-bst.2'],
    intro: [
      'Delete first searches for the key, then removes the node in one of three cases. **Leaf**: free it; the parent\'s link becomes NULL. **One child**: free it, and the child takes its place. The parent now links to the child, and the child\'s whole subtree comes along.',
      '**Two children**: the node cannot simply go, because its parent has one link for two subtrees. Instead, find its **inorder successor**, the next larger key: go right once, then left until there is no left child. Copy the successor\'s key into the node, then delete the successor from the right subtree. The mirror image works too: the **inorder predecessor**, the next smaller key, is the rightmost node of the left subtree.',
      'That second delete is always easy: the successor has no left child (it would be smaller still), so it is a leaf or has one child. As with insert, each call returns the new root of its subtree and the caller stores it, so the parent\'s link is updated in every case.',
    ],
    terms: [
      { term: 'Inorder successor', meaning: 'The next larger key. For a node with a right subtree: the leftmost node of that subtree.' },
      { term: 'Inorder predecessor', meaning: 'The next smaller key: the rightmost node of the left subtree. Using it instead of the successor works equally well.' },
    ],
    lab: { id: 'tree', props: { mode: 'bst' }, caption: 'Insert 50, 30, 70, 20, 40, 60, 80, then delete 20 (leaf), 30 (one child) and 50 (two children). Delete names its case and, for two children, shows the successor being found and copied up.' },
    program: { code: `#include <stdio.h>
#include <stdlib.h>

struct node { int key; struct node *left, *right; };

struct node *insert(struct node *t, int key) {
    if (t == NULL) {
        struct node *n = malloc(sizeof *n);
        if (n == NULL) exit(1);
        n->key = key; n->left = n->right = NULL;
        return n;
    }
    if (key < t->key) t->left = insert(t->left, key);
    else if (key > t->key) t->right = insert(t->right, key);
    return t;
}

struct node *delete(struct node *t, int key) {
    if (t == NULL) return NULL;                    // key not in the tree
    if (key < t->key) t->left = delete(t->left, key);
    else if (key > t->key) t->right = delete(t->right, key);
    else if (t->left == NULL || t->right == NULL) {   // leaf or one child
        struct node *child = t->left ? t->left : t->right;
        free(t);
        return child;                              // the parent now links to the child (or NULL)
    } else {                                       // two children
        struct node *s = t->right;                 // successor: leftmost node of the right subtree
        while (s->left != NULL) s = s->left;
        t->key = s->key;                           // copy the successor's key here...
        t->right = delete(t->right, s->key);       // ...then delete the successor below
    }
    return t;
}

void inorder(struct node *t) {
    if (t == NULL) return;
    inorder(t->left); printf("%d ", t->key); inorder(t->right);
}

void destroy(struct node *t) {
    if (t == NULL) return;
    destroy(t->left); destroy(t->right); free(t);
}

int main(void) {
    int keys[] = { 50, 30, 70, 20, 40, 60, 80 };
    struct node *root = NULL;
    for (int i = 0; i < 7; i++) root = insert(root, keys[i]);
    root = delete(root, 20);                       // a leaf
    root = delete(root, 30);                       // one child (40)
    root = delete(root, 50);                       // two children: 60 moves up
    printf("inorder: "); inorder(root); printf("\\n");
    printf("root %d, root->right %d\\n", root->key, root->right->key);
    destroy(root);
    return 0;
}
`, note: 'The three deletes hit the three cases in turn. 20 is a leaf: freed, and 30\'s left becomes NULL. 30 now has one child (40): freed, and 50\'s left becomes 40. 50 has two children: the loop walks 70 → 60, copies 60 into the root, and deletes the old 60 node, a leaf. destroy frees the four nodes that remain.' },
    internals: [
      '**Find.** Like search and insert, delete follows one root-to-leaf path (the walk to the successor continues down the same subtree): O(h).',
      '**Unlink.** The leaf and one-child cases share one branch: child = t->left ? t->left : t->right is NULL for a leaf and the only child otherwise. Returning child is what reattaches the child\'s subtree to the parent.',
      '**Replace.** The successor is the right replacement: it is larger than every key in the left subtree and smaller than every other key in the right subtree, so placing it at the node keeps the invariant.',
      '**Copy or relink.** Copying the successor\'s key is simple. If nodes carry large data, or other code holds pointers to particular nodes, implementations relink the successor node into the deleted node\'s position instead of copying.',
    ],
    experiments: [
      'Example 1: deleting the leaf 80 from 50; 30, 70; 20, 40, 60, 80 frees it and sets 70\'s right to NULL. Nothing else moves.',
      'Example 2: in the tree 50; 30, 70; 40 (30\'s right child), deleting 30 returns 40 to 50, so 50\'s left becomes 40. The node 40 and anything below it move up one level as a unit.',
      'Example 3: deleting 70 from 50; 30, 70; 20, 40, 60, 80. 70 has two children. Its successor is 80 (the right subtree is just 80, with no left child). 80 is copied into 70\'s node and the old 80 leaf is freed. Inorder: 20 30 40 50 60 80.',
      'In the program, delete 50 first, before 20 and 30, and check that the root still becomes 60.',
      'Change the two-children case to use the predecessor (go left once, then right until there is no right child, and delete from t->left). Which key is at the root now after deleting 50?',
    ],
    debug: { brief: 'Deleting 30 from the tree 50; 30, 70; 40 (with 35 and 45 below 40) should print 35 40 45 50 70, but the program prints 50 70. Step into delete(root, 30).', code: `#include <stdio.h>
#include <stdlib.h>

struct node { int key; struct node *left, *right; };

struct node *insert(struct node *t, int key) {
    if (t == NULL) {
        struct node *n = malloc(sizeof *n);
        if (n == NULL) exit(1);
        n->key = key; n->left = n->right = NULL;
        return n;
    }
    if (key < t->key) t->left = insert(t->left, key);
    else if (key > t->key) t->right = insert(t->right, key);
    return t;
}

struct node *delete(struct node *t, int key) {
    if (t == NULL) return NULL;
    if (key < t->key) t->left = delete(t->left, key);
    else if (key > t->key) t->right = delete(t->right, key);
    else if (t->left == NULL || t->right == NULL) {
        free(t);
        return NULL;
    } else {
        struct node *s = t->right;
        while (s->left != NULL) s = s->left;
        t->key = s->key;
        t->right = delete(t->right, s->key);
    }
    return t;
}

void inorder(struct node *t) {
    if (t == NULL) return;
    inorder(t->left); printf("%d ", t->key); inorder(t->right);
}

void destroy(struct node *t) {
    if (t == NULL) return;
    destroy(t->left); destroy(t->right); free(t);
}

int main(void) {
    int keys[] = { 50, 30, 70, 40, 35, 45 };
    struct node *root = NULL;
    for (int i = 0; i < 6; i++) root = insert(root, keys[i]);
    root = delete(root, 30);
    printf("inorder: "); inorder(root); printf("\\n");
    destroy(root);
    return 0;
}
`, hint: '30 has one child. What does the leaf-or-one-child branch return to the parent?', rootCause: 'The branch frees t and returns NULL in both the leaf case and the one-child case. For 30, NULL is stored in 50\'s left field, so 30\'s only child 40, and with it 35 and 45, is cut off: the subtree is lost. Its three nodes can no longer be reached or freed; AddressSanitizer reports 72 bytes leaked in 3 allocations.', fix: 'Return the child: struct node *child = t->left ? t->left : t->right; free(t); return child;' },
    quiz: [
      { q: 'In the tree 50; 30, 70; 20, 40, 60, 80, 50 is deleted using the inorder successor. Which key ends up at the root?', options: ['60', '40', '70', '80'], answer: 0, explain: 'The successor is the leftmost node of the right subtree: 70 → 60. 60 is copied into the root and the old 60 leaf is deleted.' },
      { q: 'Where is the inorder successor of a node that has two children?', options: ['The leftmost node of its right subtree', 'The rightmost node of its left subtree', 'Its parent', 'Its right child, always'], answer: 0, explain: 'The rightmost node of the left subtree is the predecessor. The right child is the successor only if it has no left child.' },
      { q: 'Why is deleting the successor (after its key is copied up) always a leaf or one-child case?', options: ['The successor has no left child: a left child would be an even smaller key in the right subtree', 'The successor is always a leaf', 'The successor has no right child', 'delete is called on the root again'], answer: 0, explain: 'It may have a right child, so it can be the one-child case, but never two children.' },
      { q: 'A node with one child is deleted by freeing it and returning NULL to its parent. What happens?', options: ['The child\'s whole subtree is lost and its nodes leak', 'The tree is still correct, only less balanced', 'The child moves up automatically', 'It does not compile'], answer: 0, explain: 'The parent\'s link becomes NULL, and nothing else points to the child. The fix is to return the child.' },
    ],
    practical: { task: 'Run the program. Which key is at the root after the three deletes?', accept: ['60', 'root 60'], hint: 'The last line of output.', explain: '50 had two children; its inorder successor 60 was copied into the root.' },
  }),
];
