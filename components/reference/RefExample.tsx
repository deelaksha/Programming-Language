'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import nativeExamples from '@/content/gcc-examples.json';
import Icon from '@/components/ui/Icon';

const CStepper = dynamic(() => import('@/components/stepper/CStepper'), { ssr: false, loading: () => <div className="lazy-hold" style={{ minHeight: 520 }} aria-hidden /> });

/** The buttons under a reference example: step through it here, or open it in the playground. */
export default function RefExample({ code, stdin, id }: { code: string; stdin?: string; id: string }) {
  const real = nativeExamples.includes(id);
  const [run, setRun] = useState(false);
  return (
    <>
      <div className="ref-ex-actions">
        <span className="small muted">{real ? 'Real GCC · requires execution service' : 'Browser simulator'}</span>
        <button className="small" onClick={() => setRun(r => !r)} aria-expanded={run}><Icon name={run ? 'close' : 'play'} size={14} />{run ? 'Close the stepper' : 'Step through it here'}</button>
        <Link className="btn small ghost" href={'/playground?'+new URLSearchParams({code,stdin:stdin??'',mode:real?'real':'sim'}).toString()}><Icon name="code" size={14} />Open in the playground</Link>
      </div>
      {run && <div className="ref-ex-run"><CStepper exec={real?'real':'sim'} initialCode={code} storageKey={`ref:${id}`} stdin={stdin} /></div>}
    </>
  );
}
