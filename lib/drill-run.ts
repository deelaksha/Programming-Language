import { runC } from './cinterp/interp';
import { source, stdinFor, type Drill } from '@/content/c-basics';

export function runCase(d: Drill, fragment: string, i: number) {
  const [input, expected] = d.cases[i];
  const code = source(d, fragment, input);
  const run = runC(code, { stdin: stdinFor(d,i) });
  const error = run.compileError ? 'Line ' + run.compileError.line + ' · ' + run.compileError.message :
    run.snapshots.find(s => s.error)?.error || run.allWarnings[0]?.message ||
    (run.exitCode !== 0 ? 'The program did not exit successfully.' : '');
  const output = run.output.replace(/\r?\n$/, '');
  const locals = run.snapshots.flatMap(s=>s.frames.flatMap(f=>f.vars));
  const stored = (name:string, value:string) => locals.some(v=>v.name===name && v.initialized && v.display===value);
  let feedback = '';
  if (d.id==='variables' && !stored('score','25')) feedback='Store 25 in the variable score.';
  if (d.id==='memory' && !stored('age','50')) feedback='Store 50 in the variable age.';
  if (d.id==='vlan') {
    const encoded=locals.filter(v=>v.name==='encoded' && v.initialized && v.bytes.length===4).at(-1);
    const [type,vid]=expected.split(' ');
    const wanted=[parseInt(type.slice(0,2),16),parseInt(type.slice(2),16),Number(vid)>>8,Number(vid)&255];
    if (!encoded || !wanted.every((byte,k)=>byte===encoded.bytes[k])) feedback='Build encoded[4] with TPID and VID in network byte order, clearing the priority bits.';
  }
  const failure = error || (output===expected ? feedback : '');
  return {code, run, output, expected, error, failure, pass: !failure && output === expected};
}
