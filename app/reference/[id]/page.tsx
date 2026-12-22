import Link from 'next/link';
import { notFound } from 'next/navigation';
import { REFERENCE, refById, CAT_LABEL } from '@/content/reference';
import { lessonById } from '@/content/catalog';
import { Rich } from '@/components/LessonView';
import CodeBlock from '@/components/reference/CodeBlock';
import RefExample from '@/components/reference/RefExample';
import Icon from '@/components/ui/Icon';
import { breadcrumbLd } from '@/lib/site';

export function generateStaticParams() { return REFERENCE.map(e => ({ id: e.id })); }
export function generateMetadata({ params }: { params: { id: string } }) {
  const e = refById(params.id);
  if (!e) return { title: 'Not found' };
  return { title: `${e.name} — ${CAT_LABEL[e.cat]} — Binary to Hardware`, description: e.summary, alternates: { canonical: `/reference/${e.id}` } };
}

export default function RefEntryPage({ params }: { params: { id: string } }) {
  const e = refById(params.id);
  if (!e) notFound();
  const same = REFERENCE.filter(x => x.cat === e.cat);
  const i = same.indexOf(e);
  const prev = same[i - 1], next = same[i + 1];
  return (
    <div className="page ref-entry">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd([['Reference', '/reference'], [e.name, `/reference/${e.id}`]])).replace(/</g, '\\u003c') }} />
      <nav className="eyebrow" aria-label="Breadcrumb"><Link href="/reference">Reference</Link><Icon name="chevronRight" size={12} /><span>{CAT_LABEL[e.cat]}</span><Icon name="chevronRight" size={12} /><span>{e.group}</span></nav>
      <h1><code className="ref-name">{e.name}</code></h1>
      <p className="lead">{e.summary}</p>
      <Link href={'/syntax#'+e.id}>Edit and compare examples →</Link>
      <div className="ref-syntax">
        <div className="ref-syntax-h"><span>Syntax</span>{e.header && <code>#include {e.header}</code>}</div>
        <CodeBlock code={e.syntax} label="Syntax" />
      </div>
      <section aria-labelledby="ex-h"><h2 id="ex-h" className="sr-only">Explanation</h2>
        <div className="prose ref-prose">{e.explain.map((p, k) => <p key={k}><Rich text={p} /></p>)}</div></section>
      <section aria-labelledby="examples-h">
        <h2 id="examples-h">Example{e.examples.length > 1 ? 's' : ''}</h2>
        {e.examples.map((x, k) => (
          <div key={k} className="ref-ex">
            {x.title && <h3>{x.title}</h3>}
            <CodeBlock code={x.code} label={`Example ${k + 1}`} />
            {x.stdin && <div className="ref-io"><span>Input</span><pre>{x.stdin}</pre></div>}
            <div className="ref-io out"><span>Output</span><pre>{x.output || '(nothing on standard output)'}</pre></div>
            {x.note && <p className="ref-note"><Rich text={x.note} /></p>}
            <RefExample code={x.code} stdin={x.stdin} id={`${e.id}-${k}`} />
          </div>
        ))}
        <p className="small faint">Compiled with gcc -std=c17 -Wall -Wextra on x86-64 Linux{e.examples.some(x => x.flags?.length) ? ` (with ${[...new Set(e.examples.flatMap(x => x.flags ?? []))].join(' ')})` : ''}; the output shown is what it printed.</p>
      </section>
      <section aria-labelledby="beh-h"><h2 id="beh-h">Important behavior</h2>
        <ul className="ref-list">{e.behavior.map((b, k) => <li key={k}><Rich text={b} /></li>)}</ul></section>
      <section aria-labelledby="mis-h"><h2 id="mis-h">Common mistakes</h2>
        <ul className="ref-list mistakes">{e.mistakes.map((b, k) => <li key={k}><Icon name="warn" size={15} /><span><Rich text={b} /></span></li>)}</ul></section>
      {(e.related?.length || e.lessons?.length) ? (
        <section aria-labelledby="see-h"><h2 id="see-h">See also</h2>
          <div className="ref-see">
            {e.related?.map(r => { const x = refById(r); return x ? <Link key={r} className="chip" href={`/reference/${r}`}><code>{x.name}</code></Link> : null; })}
            {e.lessons?.map(l => { const x = lessonById(l); return x ? <Link key={l} className="chip" href={`/learn/${l}`}><Icon name="book" size={13} />{x.title}</Link> : null; })}
          </div></section>) : null}
      <nav className="pn" aria-label={`Previous and next ${CAT_LABEL[e.cat].toLowerCase()}`}>
        {prev ? <Link href={`/reference/${prev.id}`}><small><Icon name="chevronLeft" size={12} />Previous</small><code>{prev.name}</code></Link> : <span />}
        {next ? <Link href={`/reference/${next.id}`} className="next"><small>Next<Icon name="chevronRight" size={12} /></small><code>{next.name}</code></Link> : <span />}
      </nav>
    </div>
  );
}
