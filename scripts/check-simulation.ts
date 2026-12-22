// Run with node --import tsx scripts/check-simulation.ts after reference/interpreter edits.
import { writeFileSync } from 'node:fs';
import { REFERENCE } from '../content/reference';
import { runC } from '../lib/cinterp/interp';
const gcc:string[]=[];
for (const entry of REFERENCE) {
  entry.examples.forEach((example,i)=>{
    const id = entry.id+'-'+i;
    if(entry.cat==='syscall'){gcc.push(id);return;}
    const run=runC(example.code,{stdin:example.stdin});
    if (!run.ok || run.snapshots.some(s=>s.error) || run.output!==example.output || run.allWarnings.length) gcc.push(id);
  });
}
writeFileSync('content/gcc-examples.json', JSON.stringify(gcc,null,2)+'\n');
console.log(gcc.length+' examples reserved for gcc');
