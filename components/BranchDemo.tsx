'use client';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import Icon from './ui/Icon';

const templates = [
  'if (condition) {\n    // action\n}',
  'if (condition) {\n    // true\n} else {\n    // false\n}',
  'if (first) {\n    // first match\n} else if (second) {\n    // second match\n} else {\n    // fallback\n}',
  'result = condition ? value_if_true : value_if_false;',
];

export default function BranchDemo({ part, onProgram }: { part: number; onProgram?: (code:string)=>void }) {
  const [temp, setTemp] = useState(90);
  const [syntax, setSyntax] = useState(false);
  const hot = temp > 85;
  const cold = part === 3 && temp < 0;
  const lines = ['if (temp > 85) {', '    puts("Hot");', '}'];
  if (part === 3) lines.splice(2, 0, '} else if (temp < 0) {', '    puts("Frozen");');
  if (part > 1) lines.splice(-1, 0, '} else {', '    puts("OK");');
  const body = part === 4 ? ['puts(temp > 85 ? "Hot" : "OK");'] : lines;
  const code = [`int temp = ${temp};`, ...body];
  const program = `#include <stdio.h>\n\nint main(void) {\n    ${code.join('\n    ')}\n    return 0;\n}`;
  useEffect(()=>onProgram?.(program),[program,onProgram]);
  const output = hot ? 'Hot' : cold ? 'Frozen' : part === 1 ? 'No output' : 'OK';
  return <div className="branch-demo">
    <div className="snippet">
      <div className="demo-switch">{['Example','Template'].map((label,i) =>
        <button key={label} aria-pressed={syntax === !!i} onClick={() => setSyntax(!!i)}>{label}</button>)}</div>
      <pre>{syntax ? templates[part-1] : code.map((line,i) =>
        <span key={i} className={i && (part === 4 || line.includes('"' + output + '"')) ? 'executed' : ''}>{line}{'\n'}</span>)}</pre>
    </div>
    <div className="branch-input">
      <label>Temperature <b>{temp} °C</b>
        <input type="range" min="-10" max="100" value={temp} onChange={e => { setSyntax(false); setTemp(Number(e.target.value)); }} />
      </label>
      <output aria-live="polite"><code>{temp} &gt; 85</code> is {String(hot)}<strong>{output}</strong></output>
      <Link href={`/playground?code=${encodeURIComponent(program)}`}>Open in playground <Icon name="arrowRight" /></Link>
    </div>
  </div>;
}
