#include <stdio.h>
int main(void) {
    int sum = 0;
    for (int i = 1; i <= 5; i++) {
        sum += i;
        printf("i=%d sum=%d\n", i, sum);
    }
    int n = 3;
    while (n > 0) { printf("n=%d\n", n); n--; }
    int k = 10;
    do { printf("k=%d\n", k); } while (k < 5);
    for (int a = 0; a < 10; a++) {
        if (a == 2) continue;
        if (a == 5) break;
        printf("%d ", a);
    }
    printf("\n");
    for (int r = 1; r <= 3; r++) { for (int c = 1; c <= r; c++) printf("*"); printf("\n"); }
    return 0;
}
