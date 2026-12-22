import { basics, projects, drills } from './c-basics';
import { COURSES } from './courses';
import type { Progress } from '@/lib/progress';

export const units = [
  { title:'Print and calculate', goal:'Display a message, store a score and calculate a result.', items:basics.slice(0,3) },
  { title:'Control the flow', goal:'Choose a branch, repeat a calculation and read input.', items:basics.slice(3,6) },
  { title:'Follow the data', goal:'Inspect bytes, follow function calls and change values through pointers.', items:basics.slice(6,11) },
  { title:'Manage resources', goal:'Group values, allocate memory and diagnose failures.', items:basics.slice(11) },
  { title:'Build a project', goal:'Start with a calculator, then parse addresses and decode network packets.', items:projects },
];

export const tracks = [
  { title:'Computer fundamentals', courses:COURSES.slice(0,4) },
  { title:'C and memory', courses:COURSES.slice(4,8) },
  { title:'Linux and networking', courses:COURSES.slice(8,13) },
  { title:'Kernel and hardware', courses:COURSES.slice(13) },
];

export function nextExercise(p:Pick<Progress,'practice'|'code'>) {
  const pending = drills.filter(d=>!p.practice['scratch:'+d.id]?.last);
  const next = pending.find(d=>p.code['scratch:'+d.id] !== undefined || p.practice['scratch:'+d.id]) ?? pending[0];
  return next ? {href:'/c-basics#'+next.id,title:next.title} : {href:'/learn/m11-tcpudp',title:'TCP client and server'};
}

// A different input from the task helps learners reason about the rule.
export const worked: Record<string,[string,string,string]> = {
  hello:['printf("Go");','Go','Only the text inside the quotes appears. The semicolon ends the instruction.'],
  variables:['int score = 8;\nprintf("%d", score);','8','int stores a whole number. %d marks where its decimal value goes.'],
  operators:['2 + 3 * 4','14','Multiply first to get 12. With parentheses, (2 + 3) * 4 gives 20.'],
  conditions:['if (5 > 3) puts("Yes");','Yes','The test is true, so puts prints Yes and starts a new line.'],
  loops:['i = 1, 2, 3','sum = 6','Starting at zero, the running sum becomes 1, then 3, then 6.'],
  io:['scanf("%d", &n) with input 7','n = 7','&n tells scanf where to store the number. A return value of 1 means one value was read.'],
  bits:['0000 1111','0F','Each group of four bits becomes one hex digit. F represents 15.'],
  memory:['int n = 258;','02 01 00 00','258 is 256 + 2. This simulator stores the lowest byte first.'],
  functions:['factorial(3)','6','The function calls itself with 2 and then 1. It returns 1, then 2 × 1, then 3 × 2.'],
  arrays:['"BUS"[1]','U','The first position is 0. Use %c to print a single character.'],
  pointers:['int n = 4;\nint *p = &n;\n*p += 3;','n = 7','p holds the address of n. Updating *p writes to that same location.'],
  structs:['struct Pair pair = {5, 8};','pair.b = 8','The fields a and b receive values in declaration order. The dot selects one field.'],
  heap:['malloc(sizeof *p)','address or NULL','Ask for enough space for one value. Check the result before writing and call free when done.'],
  errors:['if (!opened) puts("Failed");','Failed when opened is 0','The ! operator reverses a truth value. Here 0 represents an unsuccessful open.'],
  debug:['int x = 4\nprintf("%d", x);','Missing ;','The second line may be highlighted even though the first line is incomplete.'],
  calc:['9 / 2','4','Both numbers are integers. The fractional part drops out.'],
  ipv4:['10.0.7.1','Valid','Each decimal part fits in a byte. This exercise rejects 07 because it has a leading zero.'],
  convert:['101 → 1011','5 → 11','Shift 5 left to get 10, then add the new low bit, 1.'],
  vlan:['A1 23','VLAN 291','Ignore the top four flag bits. The remaining 0x123 equals 256 + 32 + 3.'],
  mac:['2A','42','The first digit counts groups of 16. The second adds 10.'],
  ethernet:['08 06','ARP','The high byte comes first. Together these bytes form the EtherType 0x0806.'],
  routing:['10.1.9.4','eth1','Both routes match. The /16 route checks more bits than /8, so it wins.'],
};
