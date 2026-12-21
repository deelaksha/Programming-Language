'use client';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import Icon from './ui/Icon';

const operations = {
  '|': ['OR', 'Either input can turn a bit on.'],
  '&': ['AND', 'Both inputs must be 1 in the same column.'],
  '^': ['XOR', 'A bit turns on when the inputs differ.'],
};
type Op = keyof typeof operations;

export default function BitBoard({ initial = '|', onProgram }: { initial?: Op; onProgram?: (code:string)=>void }) {
  const [a, setA] = useState(1);
  const [b, setB] = useState(2);
  const [op, setOp] = useState(initial);
  const result = op === '|' ? a | b : op === '&' ? a & b : a ^ b;
  const expression = `${a} ${op} ${b}`;
  const code = `#include <stdio.h>\n\nint main(void) {\n    int result = ${expression};\n    printf("%d\\n", result);\n    return 0;\n}\n`;
  useEffect(()=>onProgram?.(code),[code,onProgram]);
  function row(label: string, value: number, change?: (n: number) => void) {
    return <div className={change ? 'bit-line' : 'bit-line answer'}>
      <span>{label}</span>
      {[8,4,2,1].map(weight => {
        const on = !!(value & weight);
        return change ? <button key={weight} aria-pressed={on} aria-label={`${label}, weight ${weight}`}
          onClick={() => change(value ^ weight)}>{Number(on)}</button>
          : <b className={on ? 'lit' : ''} key={weight}>{Number(on)}</b>;
      })}
      <strong>{value}</strong>
    </div>;
  }
  return <div className="bit-board">
    <div className="bit-top"><span><Icon name="binary" /> Bitwise {operations[op][0]}</span>
      <div role="group" aria-label="Bitwise operator">{(Object.keys(operations) as Op[]).map(o =>
        <button key={o} aria-pressed={op === o} onClick={() => setOp(o)}>{operations[o][0]}</button>)}</div>
    </div>
    <p>Tap a bit to flip it. {operations[op][1]}</p>
    {row('A', a, setA)}{row('B', b, setB)}
    {row('Out', result)}
    <div className="bit-bottom"><output aria-live="polite">{expression} = <strong>{result}</strong></output>
      <Link href={`/playground?code=${encodeURIComponent(code)}`}>Run in C <Icon name="arrowRight" /></Link></div>
  </div>;
}
