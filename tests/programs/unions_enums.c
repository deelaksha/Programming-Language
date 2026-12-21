#include <stdio.h>
#include <stdint.h>

enum color { RED, GREEN = 5, BLUE, ALPHA = BLUE * 2 + 1 };
typedef enum { OFF = -1, IDLE, BUSY } State;
enum { BUF = 4 };

union word { uint32_t u; uint8_t b[4]; float f; };
typedef union { int i; double d; char c; } Any;
struct tagged { enum color kind; union word w; };

const char *name(enum color c) {
    switch (c) {
    case RED: return "red";
    case GREEN: return "green";
    case BLUE: return "blue";
    default: return "other";
    }
}

int main(void) {
    enum color c = BLUE;
    State s = OFF;
    int arr[BUF] = { RED, GREEN, BLUE, ALPHA };
    union word w = { 0x11223344 };
    printf("%d %d %d %d %s %d\n", c, s, arr[3], c + 1, name(GREEN), s < IDLE);
    printf("%zu %zu %zu %zu\n", sizeof(enum color), sizeof(union word), sizeof(Any), sizeof(struct tagged));
    printf("%x %x %x %x\n", w.b[0], w.b[1], w.b[2], w.b[3]);
    w.b[0] = 0xff;
    printf("%x\n", w.u);
    w.f = 1.0f;
    printf("%08x\n", w.u);
    Any a = { .d = 2.5 };
    a.c = 'z';
    struct tagged t = { GREEN, { .u = 7 } };
    t.w.b[1] = 1;
    printf("%c %u %s %u\n", a.c, t.w.u, name(t.kind), (unsigned)(c == 6));
    return 0;
}
