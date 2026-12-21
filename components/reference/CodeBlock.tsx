import { highlightLine } from '@/components/stepper/highlight';

/** A highlighted, read-only C listing. */
export default function CodeBlock({ code, label }: { code: string; label?: string }) {
  const st = { v: false };
  const lines = code.replace(/\n$/, '').split('\n');
  return (
    <pre className="ref-code" aria-label={label}><code>{lines.map((l, i) => <span key={i} className="ln">{highlightLine(l, st)}{'\n'}</span>)}</code></pre>
  );
}
