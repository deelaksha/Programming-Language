#include <stdio.h>
#include <string.h>
#include <stdint.h>
#define SIZE 5
int my_strlen(const char *s) { int n = 0; while (s[n] != '\0') n++; return n; }
int main(void) {
    int arr[SIZE] = {10, 20, 30};
    int total = 0;
    for (int i = 0; i < SIZE; i++) total += arr[i];
    printf("total=%d sizeof=%zu\n", total, sizeof(arr));
    char name[] = "SONiC";
    printf("%s %d %zu %zu\n", name, my_strlen(name), strlen(name), sizeof(name));
    unsigned char u = 255; u++; printf("u=%u\n", u);
    int big = 2147483647; big = big + 1; printf("big=%d\n", big);
    unsigned int ui = 0; ui--; printf("ui=%u %x %X %#x\n", ui, ui, 255, 255);
    printf("%d %d %d %d\n", 7 / 2, -7 / 2, 7 % 3, -7 % 3);
    printf("%d\n", -1 < 1u);
    uint8_t flags = 0; flags |= (1 << 3); flags |= 1; flags &= ~1; flags ^= 0x80;
    printf("flags=0x%02x %d\n", flags, (flags >> 3) & 1);
    int a = 5; int b = a++; int b2 = ++a; printf("%d %d %d\n", a, b, b2);
    char c = 'A' + 2; printf("%c %d\n", c, c);
    printf("[%5d] [%-5d] [%05d] %c%c\n", 42, 42, 42, 'o', 'k');
    int m[2][3] = {{1,2,3},{4,5,6}}; printf("%d %d\n", m[1][2], m[0][1]);
    int x = 3; int r = x > 2 ? 100 : 200; printf("%d\n", r);
    switch (x) { case 1: printf("one\n"); break; case 3: printf("three\n"); case 4: printf("four\n"); break; default: printf("other\n"); }
    int *p = arr; p += 2; printf("%d %d\n", *p, *(p - 1));
    short s = (short)70000; printf("%d %ld\n", s, (long)sizeof(long));
    printf("%d\n", 0x1F & 0b1010);
    return 3;
}
