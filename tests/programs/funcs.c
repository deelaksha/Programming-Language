#include <stdio.h>
int counter(void) { static int count = 0; int normal = 0; count++; normal++; printf("normal=%d count=%d\n", normal, count); return count; }
int add(int a, int b) { return a + b; }
int square(int x) { return x * x; }
int sum_squares(int a, int b) { return add(square(a), square(b)); }
int fact(int n) { if (n <= 1) return 1; return n * fact(n - 1); }
int g = 7; int zero;
void swap_wrong(int a, int b) { int t = a; a = b; b = t; }
void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
int main(void) {
    counter(); counter(); counter();
    printf("%d %d %d\n", add(2, 3), sum_squares(3, 4), fact(5));
    printf("g=%d zero=%d\n", g, zero);
    int x = 1, y = 2; swap_wrong(x, y); printf("%d %d\n", x, y); swap(&x, &y); printf("%d %d\n", x, y);
    return 0;
}
