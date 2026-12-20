// Dispatch-table model: an array of function pointers indexed by an opcode.
// typedef int (*op_fn)(int a, int b, int *out);  static op_fn table[N_OPS] = { op_add, op_sub, op_mul, op_div, NULL };
// Addresses are illustrative examples (a real PIE program gets randomized addresses).
import { DsStep, Rec, deep } from '../ds/oplab';

export interface Slot { name: string | null; addr: number | null; sym: string }
export const TABLE_BASE = 0x4020;
export const TABLE: Slot[] = [
  { name: 'op_add', addr: 0x1189, sym: '+' },
  { name: 'op_sub', addr: 0x11b1, sym: '-' },
  { name: 'op_mul', addr: 0x11d9, sym: '*' },
  { name: 'op_div', addr: 0x1203, sym: '/' },
  { name: null, addr: null, sym: '' },          // reserved opcode: NULL entry
];
export interface DispS {
  slot: number | null;        // table row being read
  fn: string | null;          // function currently executing
  stack: string[];            // call stack, innermost last
  rax: string;                // register holding the loaded pointer / return value
  log: string[];
}
export type DispOp = { opcode: number; a: number; b: number };

export const newDisp = (): DispS => ({ slot: null, fn: null, stack: ['main'], rax: '—', log: [] });
const hx = (n: number) => '0x' + n.toString(16);

export function traceDispatch(s0: DispS, op: DispOp): DsStep<DispS>[] {
  const R = new Rec<DispS>({ ...deep(s0), slot: null, fn: null, stack: ['main'], rax: '—' }, deep);
  const s = R.s;
  const { opcode: k, a, b } = op;
  R.step(`dispatch(${k}, ${a}, ${b}): main calls dispatch with opcode ${k}. dispatch will use the opcode as an index into table[].`, {});
  s.stack.push('dispatch'); s.fn = 'dispatch';
  if (!Number.isInteger(k) || k < 0 || k >= TABLE.length) {
    R.step(`Bounds check: is 0 <= ${k} < N_OPS (${TABLE.length})? No. Without this check, table[${k}] would read memory outside the array (undefined behaviour) and the call would jump to whatever address happened to be there. dispatch returns -1 instead.`, { tone: 'err' });
    s.stack.pop(); s.fn = null; s.log.push(`opcode ${k}: rejected (out of range)`);
    R.step('Back in main with -1: the caller reports "unknown opcode". Nothing was called.', { tone: 'warn' });
    return R.steps;
  }
  R.step(`Bounds check: 0 <= ${k} < ${TABLE.length}, OK.`, {});
  s.slot = k;
  const addr = TABLE_BASE + k * 8;
  const e = TABLE[k];
  s.rax = e.addr === null ? '0 (NULL)' : hx(e.addr);
  R.step(`Load table[${k}]: its address is table + ${k} × sizeof(op_fn) = ${hx(TABLE_BASE)} + ${k * 8} = ${hx(addr)}. The 8 bytes there are a function pointer: ${e.addr === null ? 'NULL' : `${hx(e.addr)}, the address of ${e.name}`}.`, { hl: [k] });
  if (e.addr === null) {
    R.step(`NULL check: table[${k}] is NULL (a reserved opcode). Calling a null function pointer is undefined behaviour; on Linux it typically crashes with SIGSEGV. dispatch returns -1.`, { tone: 'err', hl: [k] });
    s.stack.pop(); s.fn = null; s.slot = null; s.log.push(`opcode ${k}: rejected (no handler)`);
    R.step('Back in main with -1.', { tone: 'warn' });
    return R.steps;
  }
  s.stack.push(e.name!); s.fn = e.name;
  R.step(`Indirect call: the CPU jumps to the address in the register (call *%rax on x86-64), so ${e.name}(${a}, ${b}, &out) runs. A new frame for ${e.name} is pushed. dispatch never named ${e.name}: the table chose it.`, { hl: [k] });
  if (e.name === 'op_div' && b === 0) {
    s.rax = '-1';
    R.step(`${e.name}: b is 0. Integer division by zero is undefined behaviour (on x86-64 it raises SIGFPE), so the handler returns the error code -1 and leaves out unchanged.`, { tone: 'warn', hl: [k] });
    s.stack.pop(); s.stack.pop(); s.fn = null; s.slot = null; s.log.push(`${a} / ${b}: error -1`);
    R.step('dispatch passes -1 back to main, which reports the error.', { tone: 'warn' });
    return R.steps;
  }
  const r = e.sym === '+' ? a + b : e.sym === '-' ? a - b : e.sym === '*' ? a * b : Math.trunc(a / b);
  const res = r | 0;
  s.rax = '0';
  R.step(`${e.name} computes ${a} ${e.sym} ${b} = ${res}${e.sym === '/' ? ' (C division truncates toward zero)' : ''}, stores it through out, and returns 0 (success) in eax.`, { hl: [k] });
  s.stack.pop(); s.stack.pop(); s.fn = null; s.slot = null;
  s.log.push(`${a} ${e.sym} ${b} = ${res}`);
  R.step(`Both frames are popped. main prints the result: ${a} ${e.sym} ${b} = ${res}.`, { tone: 'ok' });
  return R.steps;
}
