// Each editable fragment runs in a fixed program. Reuse the same wrapper for
// preview, grading and the full stepper, including the selected test input.
export interface Drill {
  id: string; title: string; lesson: string; idea: string; template: string;
  starter: string; goal: string; hint: string; solution: string;
  cases: [string,string][]; before?: string; after?: string;
}
export function source(d: Drill, fragment: string, input: string) {
  const body = [input,fragment,d.after].filter(Boolean).join('\n');
  return '#include <stdio.h>\n#include <stdint.h>\n#include <stdlib.h>\n' + (d.before || '') +
    '\nint main(void) {\n    ' + body.replaceAll('\n','\n    ') + '\n    return 0;\n}\n';
}
const number = (name: string, pairs: [number,number][]): [string,string][] =>
  pairs.map(([n,out]) => ['int '+name+' = '+n+';', String(out)]);
const print = 'printf("%d", result);';
export const basics: Drill[] = [
  { id:'hello', title:'Your first program', lesson:'m3-first.1',
    idea:'A program is a list of instructions. In C, main starts your code. printf shows the text between the quotes.',
    template:'printf("text");', starter:'printf("Hi");', goal:'Change Hi to I am learning C, then check your answer.',
    hint:'Keep the double quotes and semicolon. Omit the period.', solution:'printf("I am learning C");', cases:[['','I am learning C']] },
  { id:'variables', title:'Variables & types', lesson:'m3-vars.1',
    idea:'A variable has a name, type and value. Assignment changes its stored value.',
    template:'type name = value;\nname = new_value;', starter:'int score = 10;\nprintf("score: %d", score);',
    goal:'Initialize score to 25 and print score: 25.', hint:'Edit the number after the equals sign.',
    solution:'int score = 25;\nprintf("score: %d", score);', cases:[['','score: 25']] },
  { id:'operators', title:'Operators & expressions', lesson:'m3-arith.1',
    idea:'Parentheses group an expression. Multiply the result of the addition by two.',
    template:'int result = (a + b) * c;', starter:'int result = n + 1 * 2;', after:print,
    goal:'Print twice the value of n + 1.', hint:'Group n + 1 before multiplying.', solution:'int result = (n + 1) * 2;', cases:number('n',[[3,8],[0,2],[-2,-2]]) },
  { id:'conditions', title:'Conditions', lesson:'m3-if.3',
    idea:'The first true branch wins. The final else handles every remaining value.',
    template:'if (test) { ... } else if (test) { ... } else { ... }',
    starter:'if (temp > 85) puts("Hot");\nelse puts("OK");',
    goal:'Also print Frozen below zero. Keep 0 and 85 in the OK range.', hint:'Insert an else if before else.',
    solution:'if (temp > 85) puts("Hot");\nelse if (temp < 0) puts("Frozen");\nelse puts("OK");',
    cases:[['int temp = -10;','Frozen'],['int temp = 0;','OK'],['int temp = 85;','OK'],['int temp = 90;','Hot']] },
  { id:'loops', title:'Loops & dry runs', lesson:'m3-for',
    idea:'A for loop checks its condition before each iteration. Watch i and sum change together.',
    template:'for (start; condition; update) { action; }',
    starter:'int sum = 0;\nfor (int i = 1; i < n; i++) {\n    sum += i;\n}', after:'printf("%d", sum);',
    goal:'Add all integers from 1 through n, including n.', hint:'The last iteration needs i equal to n.',
    solution:'int sum = 0;\nfor (int i = 1; i <= n; i++) {\n    sum += i;\n}', cases:number('n',[[4,10],[1,1],[0,0],[6,21]]) },
  { id:'io', title:'Input & formatted output', lesson:'m6-stdio',
    idea:'scanf reads a value into an address. Check its return value before using the result.',
    template:'if (scanf("%d", &n) == 1) printf("%d", n);',
    starter:'int n;\nif (scanf("%d", &n) == 1) printf("%d", n);',
    goal:'Double the input. Print Invalid if reading an integer fails.', hint:'Use n * 2 and add an else block.',
    solution:'int n;\nif (scanf("%d", &n) == 1) printf("%d", n * 2);\nelse puts("Invalid");',
    cases:[['','8'],['','-6'],['','Invalid']] },
  { id:'bits', title:'Bits, bytes & hex', lesson:'m1-bits.1',
    idea:'A byte has eight bits. Each hexadecimal digit represents four of them.',
    template:'printf("%02X", value);', starter:'printf("%u", byte);',
    goal:'Print the byte as two uppercase hexadecimal digits.', hint:'Use X for hex and 02 to pad single digits.',
    solution:'printf("%02X", byte);', cases:[['unsigned byte = 10;', '0A'],['unsigned byte = 255;', 'FF'],['unsigned byte = 0;', '00']] },
  { id:'memory', title:'Memory & addresses', lesson:'m5-addresses',
    idea:'An int stores a whole number in consecutive bytes. Inspect the stored bytes after changing its value.',
    template:'int name = value;', starter:'int age = 25;\nprintf("%d", age);',
    goal:'Store 50 in age and print it.', hint:'Change the initializer. In hex, 50 is 32.',
    solution:'int age = 50;\nprintf("%d", age);', cases:[['','50']] },
  { id:'functions', title:'Functions & recursion', lesson:'m3-recursion.1',
    idea:'Each call has its own copy of n. A base case ends the chain of calls.',
    before:'int factorial(int n) {\n    if (n <= 1) return 1;\n    return n * factorial(n - 1);\n}\n',
    template:'return n * factorial(n - 1);', starter:'int result = factorial(2);', after:print,
    goal:'Call factorial with the supplied value n.', hint:'Replace the fixed argument with the input variable.',
    solution:'int result = factorial(n);', cases:number('n',[[4,24],[0,1],[5,120]]) },
  { id:'arrays', title:'Arrays & strings', lesson:'m3-arrays.1',
    idea:'An index starts at zero. A C string ends with an extra zero byte.',
    template:'char name[] = "text";\nname[index]', starter:'printf("%c", word[0]);',
    goal:'Print the third character.', hint:'Count the positions 0, 1, 2.', solution:'printf("%c", word[2]);',
    cases:[['char word[] = "CAT";','T'],['char word[] = "SONiC";','N']] },
  { id:'pointers', title:'Pointers', lesson:'m5-ptrdecl',
    idea:'The address operator & locates a variable. Writing through *p changes the variable it points to.',
    template:'int *p = &n;\n*p = value;', starter:'int *p = &n;\n*p += 1;', after:'printf("%d", n);',
    goal:'Double n through its pointer.', hint:'Multiply the pointed-to value by two.',
    solution:'int *p = &n;\n*p *= 2;', cases:number('n',[[7,14],[0,0],[-3,-6]]) },
  { id:'structs', title:'Structures & unions', lesson:'m3-struct.1',
    idea:'Struct fields have separate storage. Union members share storage. Use a dot to select a field.',
    template:'struct Pair { int a; int b; };', before:'struct Pair { int a; int b; };\n',
    starter:'int result = pair.a;', after:print, goal:'Add the two fields.', hint:'Read pair.b as well.',
    solution:'int result = pair.a + pair.b;', cases:[['struct Pair pair = {2, 3};','5'],['struct Pair pair = {9, -1};','8']] },
  { id:'heap', title:'Dynamic memory', lesson:'m5-malloc',
    idea:'malloc requests space at runtime. Check the pointer and release it after the last use.',
    template:'int *p = malloc(sizeof *p);\nif (!p) return 1;\nfree(p);',
    starter:'int *p = malloc(sizeof *p);\nif (!p) return 1;\n*p = 0;\nprintf("%d", *p);\nfree(p);',
    goal:'Store n in the allocated integer and print it.', hint:'Replace 0 in the assignment through p.',
    solution:'int *p = malloc(sizeof *p);\nif (!p) return 1;\n*p = n;\nprintf("%d", *p);\nfree(p);', cases:number('n',[[17,17],[4,4]]) },
  { id:'errors', title:'Files & error handling', lesson:'m6-stdio',
    idea:'fopen returns a null pointer on failure. Here opened models that check. Open the full lesson for real file I/O.',
    template:'FILE *f = fopen(path, "r");\nif (!f) return 1;\nfclose(f);',
    starter:'puts("Ready");', goal:'Print Missing if opened is zero, otherwise Ready.', hint:'Check opened before printing.',
    solution:'if (opened) puts("Ready");\nelse puts("Missing");', cases:[['int opened = 0;','Missing'],['int opened = 1;','Ready']] },
  { id:'debug', title:'Debugging', lesson:'m10-warnings',
    idea:'A compiler often points to the next token after a missing semicolon. Check the previous line too.',
    template:'int result = n;\nprintf("%d", result);', starter:'int result = n + 1', after:print,
    goal:'Fix the compile error and print n + 1.', hint:'Terminate the declaration with a semicolon.',
    solution:'int result = n + 1;', cases:number('n',[[2,3],[9,10]]) },
];
export const stdinFor = (d: Drill, i: number) => d.id === 'io' ? ['4','-3','oops'][i] : '';

const tag = 'uint8_t tag[] = {0x81, 0x00, 0x00, 0x0A};';
export const projects: Drill[] = [
  { id:'calc', title:'Calculator', lesson:'m3-switch',
    idea:'Choose an operation using a character. Handle division by zero before evaluating the expression.',
    template:"if (op == '+') printf(\"%d\", a + b);",
    starter:'printf("%d", a + b);', goal:'Support +, -, * and integer /. Print Error for division by zero.',
    hint:'Compare op to character constants in single quotes.',
    solution:`if (op == '+') printf("%d", a + b);
else if (op == '-') printf("%d", a - b);
else if (op == '*') printf("%d", a * b);
else if (b == 0) puts("Error");
else printf("%d", a / b);`,
    cases:[["int a=7, b=3; char op='-';","4"],["int a=7, b=3; char op='+';","10"],["int a=7, b=3; char op='*';","21"],["int a=7, b=3; char op='/';","2"],["int a=7, b=0; char op='/';","Error"]] },
  { id:'ipv4', title:'IPv4 validator', lesson:'m3-strings',
    idea:'Read one decimal octet at a time. A valid address has four nonempty octets from 0 to 255.',
    template:"int digit = ip[i] - '0';", starter:'int valid = 1;', after:'puts(valid ? "Valid" : "Invalid");',
    goal:'Reject extra dots, missing octets, non-digits, values above 255 and leading zeros in multi-digit octets.',
    hint:'At every dot or string end, check the length and reset the accumulator.',
    solution:`int valid = 1, parts = 0, value = 0, digits = 0;
for (int i = 0; ; ++i) {
    char c = ip[i];
    if (c == '.' || c == 0) {
        if (!digits) valid = 0;
        parts++;
        digits = value = 0;
        if (!c) break;
    } else if (c >= '0' && c <= '9') {
        if (digits && !value) valid = 0;
        value = value * 10 + (c - '0');
        if (++digits > 3 || value > 255) { valid = 0; break; }
    } else { valid = 0; break; }
}
if (parts != 4) valid = 0;`,
    cases:['192.168.010.10','192.168.10.10','0.0.0.0','1..2.3','1.2.3','256.0.0.1','a.2.3.4','255.255.255.255','1.2.3.4.5'].map((ip,i)=>['char ip[] = "'+ip+'";',[1,2,7].includes(i)?'Valid':'Invalid']) },
  { id:'convert', title:'Binary to hex', lesson:'m1-octal-hex',
    idea:'Shift the accumulated value left by one and insert the next digit.',
    template:"value = (value << 1) | (bits[i] - '0');", starter:'unsigned value = 0;', after:'printf("%02X", value);',
    goal:'Convert an eight-character binary string into two hex digits.', hint:'Use a loop with i from 0 to 7.',
    solution:"unsigned value = 0;\nfor (int i=0; i<8; i++) value = (value << 1) | (bits[i] - '0');",
    cases:[['char bits[]="10000001";','81'],['char bits[]="00001010";','0A'],['char bits[]="11111111";','FF']] },
  { id:'vlan', title:'VLAN tag decoder', lesson:'m11-vlan',
    idea:'The first two bytes form the TPID. The low 12 bits of the next two bytes hold the VLAN ID.',
    template:'uint16_t field = (high << 8) | low;',
    starter:'uint16_t tpid = (tag[0] << 8) | tag[1];\nunsigned vid = tag[3];',
    after:'printf("%04X %u", (unsigned)tpid, vid);',
    goal:'Decode all 12 VID bits. Rebuild the tag in uint8_t encoded[4] using network byte order with PCP and DEI cleared.',
    hint:'Combine tag[2] and tag[3] and apply 0x0FFF. Shift right by 8 to encode the high byte.',
    solution:`uint16_t tpid = (tag[0] << 8) | tag[1];
unsigned vid = ((tag[2] << 8) | tag[3]) & 0x0FFF;
uint8_t encoded[] = {tpid >> 8, tpid & 255, vid >> 8, vid & 255};`,
    cases:[[tag,'8100 10'],['uint8_t tag[] = {0x81,0,0xB1,0x2C};','8100 300'],['uint8_t tag[] = {0x88,0xA8,0x0F,0xFE};','88A8 4094']] },
  { id:'mac', title:'MAC address parser', lesson:'m11-ethernet',
    idea:'Each pair of hex characters represents a byte. A colon separates adjacent pairs.',
    template:'byte = high * 16 + low;', before:`int hex(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return c - 'a' + 10;
}\n`,
    starter:'printf("%d", hex(mac[0]));', goal:'Print all six bytes of the supplied valid MAC as decimal numbers separated by spaces.',
    hint:'Start each pair at offset i * 3. Use hex(c) for each digit.',
    solution:`for (int i=0; i<6; i++) {
    int j = i * 3;
    if (i) printf(" ");
    printf("%d", hex(mac[j])*16 + hex(mac[j+1]));
}`, cases:[['char mac[]="00:11:22:aa:BB:ff";','0 17 34 170 187 255'],['char mac[]="01:00:5e:00:00:01";','1 0 94 0 0 1']] },
  { id:'ethernet', title:'Ethernet frame decoder', lesson:'m11-ethernet',
    idea:'After the destination and source MAC addresses, bytes 12 and 13 identify the Ethernet II payload.',
    template:'uint16_t type = (frame[12] << 8) | frame[13];', starter:'puts("IPv4");',
    goal:'Identify IPv4 (0800), ARP (0806), VLAN (8100) or Other from the header.',
    hint:'Combine both bytes before comparing the EtherType.',
    solution:`uint16_t type = (frame[12] << 8) | frame[13];
if (type == 0x0800) puts("IPv4");
else if (type == 0x0806) puts("ARP");
else if (type == 0x8100) puts("VLAN");
else puts("Other");`,
    cases:['8,6','8,0','129,0','134,221'].map((bytes,i)=>['uint8_t frame[] = {0,1,2,3,4,5,6,7,8,9,10,11,'+bytes+'};',['ARP','IPv4','VLAN','Other'][i]]) },
  { id:'routing', title:'Routing table simulator', lesson:'m11-lpm',
    idea:'Choose the longest matching prefix. Here the routes are 10.1.0.0/16, 10.0.0.0/8 and a default.',
    template:'if ((ip & mask) == network) { ... }', starter:'puts("default");',
    goal:'Print eth1 for /16, eth0 for /8 and default for everything else.', hint:'Check the most specific prefix first.',
    solution:`if ((ip & 0xFFFF0000u) == 0x0A010000u) puts("eth1");
else if ((ip & 0xFF000000u) == 0x0A000000u) puts("eth0");
else puts("default");`,
    cases:[['uint32_t ip = 0x0A010203u;','eth1'],['uint32_t ip = 0x0A020304u;','eth0'],['uint32_t ip = 0xC0A80101u;','default']] },
];
export const drills = [...basics, ...projects];
