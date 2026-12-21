import { Suspense } from 'react';
import PlaygroundView from '@/components/PlaygroundView';

export const metadata = {
  title: 'C Playground — Binary to Hardware',
  description: 'Write C and step through it line by line, with memory, pointers, the call stack and the output shown at every step.',
  alternates: { canonical: '/playground' },
};

// Server-rendered while the workspace loads (and for readers without scripts): what this page is and its limits.
function Intro() {
  return (
    <div className="page pg-intro">
      <h1>C playground</h1>
      <p>Write a C program, then <b>Step through</b> it one line at a time — every variable, pointer, stack frame and line of output is shown as it changes — or <b>Run to end</b> to see the result at once.</p>
      <p className="small muted"><b>Simulated</b> mode runs a teaching subset of C17 in your browser: real C semantics, illustrative addresses. <b>Real gcc</b> mode compiles with gcc and traces with gdb in an isolated sandbox when that service is available. The workspace is loading…</p>
    </div>
  );
}

export default function Playground() {
  return <Suspense fallback={<Intro />}><PlaygroundView /></Suspense>;
}
