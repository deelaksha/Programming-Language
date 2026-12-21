#include <stdio.h>
#include <stdlib.h>

typedef unsigned int u32;
struct point { char tag; int x; double y; };
typedef struct node { int value; struct node *next; } Node;
typedef struct { struct point corner; u32 w, h; char name[6]; } Rect;

struct point make(int x, double y) { struct point p = { 'p', x, y }; return p; }
int area(Rect r) { return (int)(r.w * r.h); }
void grow(Rect *r) { r->w += 1; r->h *= 2; }

int main(void) {
    struct point a = { .x = 3, .y = 1.5 };
    struct point b = make(7, 2.25);
    a = b;
    a.x++;
    Rect r = { { 'c', 1, 2.0 }, 4, 5, "box" };
    grow(&r);
    Rect arr[2] = { r, { .w = 9 } };
    Node *head = NULL;
    for (int i = 1; i <= 3; i++) {
        Node *n = malloc(sizeof *n);
        n->value = i * 10;
        n->next = head;
        head = n;
    }
    int sum = 0;
    for (Node *p = head; p != NULL; p = p->next) sum += p->value;
    while (head) { Node *nx = head->next; free(head); head = nx; }
    printf("%zu %zu %zu %zu\n", sizeof(struct point), sizeof(Node), sizeof(Rect), sizeof arr);
    printf("%c %d %.2f %d %u %u %s %d %u %d\n", a.tag, a.x, a.y, area(r), r.w, r.h, r.name, r.corner.x, arr[1].w, make(4, 0.5).x);
    printf("sum %d\n", sum);
    return 0;
}
