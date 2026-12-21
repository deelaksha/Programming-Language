import { REFERENCE } from './content/reference';
for (const id of process.argv.slice(2)) { const e = REFERENCE.find(e=>e.id===id)!; for (const x of e.examples) console.log('=== '+id+' '+x.title+'\n'+x.code+'--> '+JSON.stringify(x.output)+(x.stdin?' STDIN '+JSON.stringify(x.stdin):'')+(x.note?' NOTE '+x.note:'')); }
