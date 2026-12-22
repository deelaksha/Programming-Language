import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-trie split into 2 parts: exact lookup in a character trie, then longest-prefix match in a binary trie.
// Both programs keep the nodes in a static array (a node is an index, 0 = none) so they stay short.
export const parts: Lesson[] = [
  L({
    id: 'm7-trie.1', title: 'Trie lookup',
    summary: 'A trie stores words one character per edge. It finds a word by walking its characters down from the root.',
    prerequisites: ['m7-bintree', 'm3-strings', 'm3-struct'],
    intro: [
      "A **trie (prefix tree)** stores a set of strings by their characters. The name comes from retrieval and is usually pronounced \"try\". Every edge stands for one character, and a stored word is a path that starts at the root. Words with a common beginning share the nodes of that beginning: \"car\", \"cart\" and \"cat\" all go through c then a.",
      "A node does not store its own character: the character is which child slot it hangs from. With lowercase words a node has 26 child slots, indexed by `c - 'a'`, plus an **end-of-word flag**. The flag is essential. After inserting \"cart\", the path c-a-r exists, but \"car\" is a stored word only if the node at the end of that path is marked.",
      "**Insert** walks the characters, creating each missing node on the way, and marks the last node. **Search** walks the characters; it fails as soon as an edge is missing, and otherwise succeeds only if the last node is marked. Both take one step per character, so **the cost is O(L) for a word of length L, however many words are stored**.",
      "This program keeps its nodes in a **node pool**: a fixed array that hands out one node at a time. A node is then named by its index instead of a pointer.",
    ],
    terms: [
      { term: 'Trie (prefix tree)', meaning: 'A tree in which each edge is one character and each stored string is a path from the root.' },
      { term: 'End-of-word flag', meaning: 'Marks the nodes where a stored word ends, as opposed to nodes that are only part of a longer word.' },
      { term: 'Node pool', meaning: 'A fixed array of nodes handed out one by one; a node is named by its index instead of a pointer.' },
    ],
    lab: { id: 'trie', caption: 'Insert car, cat and cart, then search for each of them and for "ca". Every step follows one character edge. Watch which inserts create nodes, and which searches end on a marked node.' },
    program: { code: `#include <stdio.h>
#include <stdbool.h>

#define MAXN 32                  // room for 32 nodes; node 0 is the root
int next[MAXN][26];              // next[n][c]: child of node n for letter 'a' + c (0 = none)
bool is_end[MAXN];               // does a stored word end at node n?
int used = 1;                    // nodes in use (the root)

void insert(const char *w) {
    int n = 0;
    for (; *w; w++) {
        int c = *w - 'a';
        if (next[n][c] == 0) next[n][c] = used++;   // missing edge: create the node
        n = next[n][c];
    }
    is_end[n] = true;            // mark where the word ends
}

bool search(const char *w) {
    int n = 0;
    for (; *w; w++) {
        n = next[n][*w - 'a'];
        if (n == 0) return false;    // no edge for this letter
    }
    return is_end[n];            // the path exists; does a word end here?
}

int main(void) {
    insert("car");
    insert("cat");
    insert("cart");
    printf("nodes: %d\\n", used);
    printf("cat: %d  ca: %d  car: %d  cars: %d\\n", search("cat"), search("ca"), search("car"), search("cars"));
    return 0;
}
`, note: 'The nodes live in a pool: next[n][c] is the index of node n\'s child for letter \'a\' + c, and 0 means "no child" (no node can have the root as a child, so 0 is free to mean none). Step insert("cart"): it follows c, a, r through nodes that already exist and creates only the node for t. Then step search("ca"): the walk succeeds, but is_end of that node is false, so it prints 0.' },
    internals: [
      "**Share.** The three words contain 10 characters but need only 5 nodes below the root, because \"car\", \"cat\" and \"cart\" share c-a, and \"cart\" reuses all of \"car\". The program prints 6 because it counts the root.",
      "**Lay out.** The usual pointer version is `struct tnode { struct tnode *next[26]; bool is_end; };`, with each node from calloc (zeroed, so every pointer starts NULL). On x86-64 Linux that struct is 216 bytes: 26 × 8 = 208 bytes of pointers, 1 for the bool, padded to a multiple of 8. Most of those pointers stay NULL, so memory, not speed, is the cost of a trie. The pool here uses 26 ints per node instead, and needs no malloc or free.",
      "**Index.** `c = *w - 'a'` assumes lowercase letters: any other byte gives an index outside 0–25, an out-of-bounds access. The program also never checks that used stays below MAXN. Real code validates its input and checks for space.",
      "**Extend.** Walking the characters of a prefix and then visiting every marked node below that point lists the stored words that start with the prefix (autocomplete). Visiting children in index order gives them in alphabetical order. Compressed tries (radix or Patricia trees) merge chains of single-child nodes to save memory.",
    ],
    experiments: [
      "Example 1: insert \"car\" into an empty trie. Three nodes are created below the root (c, a, r) and the r node is marked. Inserting \"cart\" afterwards creates only one node, t, because c-a-r already exists.",
      "Example 2: with only \"cart\" stored, search(\"car\") walks c, a, r successfully, then reads is_end of the r node: false. So \"car\" is not found. The path exists, but no word ends there.",
      "Example 3: search(\"cars\") walks c, a, r, then looks for an s child of the r node. next[r][18] is 0, so the search stops and returns false after 4 steps, whatever else is stored.",
      "In the program, add insert(\"ca\"); before the printf lines. Predict the node count (unchanged: only a flag changes) and what search(\"ca\") prints (1).",
      "Insert \"dog\" as well and predict the node count before running (6 + 3 = 9).",
    ],
    debug: {
      brief: "Only \"cart\" and \"dog\" were inserted, yet search reports \"car\" and \"do\" as found. Run it, then step through search(\"car\").",
      code: `#include <stdio.h>
#include <stdbool.h>

int next[32][26];
bool is_end[32];
int used = 1;

void insert(const char *w) {
    int n = 0;
    for (; *w; w++) {
        int c = *w - 'a';
        if (next[n][c] == 0) next[n][c] = used++;
        n = next[n][c];
    }
    is_end[n] = true;
}

bool search(const char *w) {
    int n = 0;
    for (; *w; w++) {
        n = next[n][*w - 'a'];
        if (n == 0) return false;
    }
    return true;
}

int main(void) {
    insert("cart");
    insert("dog");
    printf("cart: %d  dog: %d  cat: %d  car: %d  do: %d\\n",
           search("cart"), search("dog"), search("cat"), search("car"), search("do"));
    return 0;
}
`,
      hint: "When the loop finishes, what has search actually checked about the last node?",
      rootCause: "search returns true whenever the path of characters exists. c-a-r exists because it is part of \"cart\", and d-o because it is part of \"dog\", but no word ends at either node. insert sets is_end, yet search never reads it.",
      fix: "End search with return is_end[n]; so a word is found only if it ends exactly at the last node.",
    },
    quiz: [
      { q: 'The words "tea", "ten" and "to" are inserted into an empty trie. How many nodes does it have, including the root?', options: ['6', '9', '8', '4'], answer: 0, explain: 'root, t, then e and o below t, then a and n below e: 6 nodes. Without sharing, the 8 characters would need 8 nodes plus the root.' },
      { q: 'Only "cart" is in a correct trie. What does search("car") return?', options: ['false', 'true', 'It crashes', 'It depends on the order of insertion'], answer: 0, explain: 'The path c-a-r exists, but its last node is not marked as the end of a word.' },
      { q: 'On x86-64 Linux with gcc, what does sizeof(struct tnode) give?', code: `struct tnode {\n    struct tnode *next[26];\n    bool is_end;\n};`, options: ['216', '209', '208', '27'], answer: 0, explain: '26 pointers × 8 = 208 bytes, plus 1 byte for the bool = 209, padded to 216 so that the next node in an array keeps its pointers 8-byte aligned.' },
      { q: 'A trie holds n words. What is the cost of searching for a word of length L?', options: ['O(L)', 'O(n)', 'O(log n)', 'O(n · L)'], answer: 0, explain: 'One edge per character, independent of n.' },
    ],
    practical: { task: 'Add insert("dog"); after the other three inserts and run. What node count does the program print?', accept: ['9', 'nodes: 9', 'nodes:9'], hint: '"dog" shares no prefix with the other words.', explain: 'd, o and g are three new nodes: 6 + 3 = 9.' },
  }),

  L({
    id: 'm7-trie.2', title: 'Longest-prefix match',
    summary: 'A binary trie over address bits finds the longest stored prefix that matches an IPv4 address.',
    prerequisites: ['m7-trie.1'],
    intro: [
      "Each route in a router's forwarding table is a **prefix / prefix length** pair, such as 10.0.0.0/8 or 10.1.0.0/16. The number after the slash says how many leading bits of the address must match. 10.0.0.0/8 matches every address whose first 8 bits are 00001010 (that is, 10.x.x.x).",
      "An address often matches several prefixes. The router must pick the **longest** one, because it is the most specific route. That rule is **longest-prefix match (LPM)**.",
      "A trie fits this exactly, using bits instead of letters. A **binary trie** has two child slots per node, one for bit 0 and one for bit 1. A prefix of length len is a path of len bits from the root, taken from the most significant bit, and its node stores the route. The **default route** 0.0.0.0/0 has length 0, so it sits at the root.",
      "Lookup walks the 32 bits of the destination address from the root. Every node on the way that holds a route is a matching prefix, each longer than the one before. So the walk simply **remembers the last route it passed**. When the path ends (no child for the next bit), the remembered route is the longest match.",
    ],
    terms: [
      { term: 'Prefix / prefix length', meaning: '10.1.0.0/16: the route covers every address whose first 16 bits equal those of 10.1.0.0.' },
      { term: 'Longest-prefix match (LPM)', meaning: 'Among all routes whose prefix matches an address, choose the one with the longest prefix.' },
      { term: 'Binary trie', meaning: 'A trie over bits: two children per node, for bit 0 and bit 1.' },
      { term: 'Default route', meaning: '0.0.0.0/0: length 0, so it matches every address; used when nothing longer matches.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

#define MAXN 64
int child[MAXN][2];              // child[n][b]: node reached from n by bit b (0 = none)
char hop[MAXN];                  // route stored at node n (0 = no route here)
int used = 1;                    // node 0 is the root

void insert(uint32_t prefix, int len, char h) {
    int n = 0;
    for (int i = 0; i < len; i++) {              // first len bits, most significant first
        int b = (prefix >> (31 - i)) & 1;
        if (child[n][b] == 0) child[n][b] = used++;
        n = child[n][b];
    }
    hop[n] = h;
}

char lookup(uint32_t addr) {
    int n = 0;
    char best = hop[0];                          // the /0 default route sits at the root
    for (int i = 0; i < 32; i++) {
        n = child[n][(addr >> (31 - i)) & 1];
        if (n == 0) break;                       // path ends: no longer prefix matches
        if (hop[n]) best = hop[n];               // a longer matching prefix: remember it
    }
    return best;
}

int main(void) {
    insert(0x00000000, 0, 'C');                  // 0.0.0.0/0 (default route)
    insert(0x0A000000, 8, 'A');                  // 10.0.0.0/8
    insert(0x0A010000, 16, 'B');                 // 10.1.0.0/16
    printf("10.1.2.3    -> %c\\n", lookup(0x0A010203));
    printf("10.2.0.1    -> %c\\n", lookup(0x0A020001));
    printf("192.168.1.1 -> %c\\n", lookup(0xC0A80101));
    printf("nodes: %d\\n", used);
    return 0;
}
`, note: 'Addresses are written as 32-bit integers: 10.1.2.3 is 0x0A010203, one byte per hex pair. Step lookup(0x0A010203): best starts as C (the root), becomes A after 8 bits and B after 16, and the walk stops at bit 17 because the /16 node has no children. For 10.2.0.1 the path leaves the 10.1 branch after the first 14 bits, so A was the last route passed.' },
    internals: [
      "**Bit order.** `(addr >> (31 - i)) & 1` is bit i of the address counted from the most significant end: i = 0 is the top bit, the first bit of the first byte. Taking bits in this order is what makes a prefix a path from the root.",
      "**Insert.** Inserting a /len prefix creates at most len nodes. The program has 17 nodes: the root, 8 for 10.0.0.0/8, and 8 more for 10.1.0.0/16, which shares the first 8 with the /8.",
      "**Lookup.** A lookup takes at most 32 steps, whatever the table size. But a full table of hundreds of thousands of routes would need millions of 2-child nodes.",
      "**In practice.** The Linux IPv4 routing table uses a compressed form of this idea, an LC-trie (net/ipv4/fib_trie.c), which skips single-child chains and lets one node consume several bits. Switch and router chips implement longest-prefix match in hardware.",
    ],
    experiments: [
      "Example 1: routes 0.0.0.0/0 → C, 10.0.0.0/8 → A, 10.1.0.0/16 → B. For 10.1.2.3 all three match. The walk passes C (root), A (depth 8) and B (depth 16), so B, the longest, wins.",
      "Example 2: for 10.2.0.1 (0x0A020001), the first 8 bits match 10.0.0.0/8, so A is remembered. The 10.1 branch needs bits 00000001 next, but 2 is 00000010: the paths split at bit 14, the walk ends, and A is the answer.",
      "Example 3: for 192.168.1.1 (0xC0A80101) the very first bit is 1, and the root has only a 0 child (10 starts with bit 0). The walk ends at once, so only the root's default route C matches.",
      "In the program, add insert(0x0A010200, 24, 'D'); (10.1.2.0/24). Predict the answer for 10.1.2.3 (D) and the new node count (17 + 8 = 25).",
      "Remove the default route (delete the first insert). What does lookup now return for 192.168.1.1? (0, no route: print it with %d to see it.)",
    ],
    debug: {
      brief: "The table has 0.0.0.0/0 → C, 10.0.0.0/8 → A and 10.1.0.0/16 → B, but 10.1.2.3 goes to A instead of B. Step lookup(0x0A010203).",
      code: `#include <stdio.h>
#include <stdint.h>

#define MAXN 64
int child[MAXN][2];              // child[n][b]: node reached from n by bit b (0 = none)
char hop[MAXN];                  // route stored at node n (0 = no route here)
int used = 1;                    // node 0 is the root

void insert(uint32_t prefix, int len, char h) {
    int n = 0;
    for (int i = 0; i < len; i++) {              // first len bits, most significant first
        int b = (prefix >> (31 - i)) & 1;
        if (child[n][b] == 0) child[n][b] = used++;
        n = child[n][b];
    }
    hop[n] = h;
}

char lookup(uint32_t addr) {
    int n = 0;
    char best = hop[0];
    for (int i = 0; i < 32; i++) {
        n = child[n][(addr >> (31 - i)) & 1];
        if (n == 0) break;
        if (hop[n]) return hop[n];
    }
    return best;
}

int main(void) {
    insert(0x00000000, 0, 'C');                  // 0.0.0.0/0 (default route)
    insert(0x0A000000, 8, 'A');                  // 10.0.0.0/8
    insert(0x0A010000, 16, 'B');                 // 10.1.0.0/16
    printf("10.1.2.3    -> %c\\n", lookup(0x0A010203));
    printf("10.2.0.1    -> %c\\n", lookup(0x0A020001));
    printf("192.168.1.1 -> %c\\n", lookup(0xC0A80101));
    printf("nodes: %d\\n", used);
    return 0;
}
`,
      hint: "Which matching route does the loop return: the first it passes or the last?",
      rootCause: "lookup returns as soon as it reaches a node with a route. The walk meets the routes in order of increasing length, so it returns the SHORTEST matching prefix other than the default: A at depth 8, never reaching B at depth 16.",
      fix: "Do not return inside the loop: remember the route (if (hop[n]) best = hop[n];) and keep walking until the path ends, then return best.",
    },
    quiz: [
      { q: 'A routing table has 0.0.0.0/0 → C, 10.0.0.0/8 → A and 10.1.0.0/16 → B. Which route does longest-prefix match pick for 10.1.7.9?', options: ['B', 'A', 'C', 'None: no prefix matches exactly'], answer: 0, explain: 'All three prefixes match 10.1.7.9; the /16 is the longest, so B. For 192.168.1.1 only the default route matches, so C.' },
      { q: 'The same table plus 10.1.2.0/24 → D. Which route does 10.1.3.4 get?', options: ['B', 'D', 'A', 'C'], answer: 0, explain: '10.1.3.4 does not match 10.1.2.0/24 (its third byte is 3, not 2), so the longest match is still 10.1.0.0/16 → B. Running the lesson program with D added confirms it.' },
      { q: 'How many nodes does inserting 10.0.0.0/8 into a binary trie that holds only the root create?', options: ['8', '1', '32', '4'], answer: 0, explain: 'One node per bit of the prefix: 8. The other 24 bits of the address are not part of the prefix.' },
      { q: 'Why does lookup keep walking after it finds a node with a route?', options: ['A longer, more specific matching prefix may lie deeper on the same path', 'To check that the address is valid', 'Because routes are only stored in leaves', 'To count the nodes'], answer: 0, explain: 'Deeper nodes are longer prefixes. Only when the path ends is the last remembered route known to be the longest.' },
    ],
    practical: { task: 'Add insert(0x0A010200, 24, \'D\'); after the other inserts and run. Which route does 10.1.2.3 get now? (Type the letter.)', accept: ['d'], hint: '10.1.2.0/24 matches 10.1.2.3 and is longer than /16.', explain: 'The walk now passes C, A, B and then D at depth 24, so D is the longest match.' },
  }),
];
