'use client';
import Link from 'next/link';
import { readyLessons } from '@/content/catalog';
import { LAYERS, layerOf } from '@/lib/layers';
import { useProgress } from '@/lib/progress';
import Icon from './ui/Icon';

/**
 * The whole system as one chain of layers, electricity → SONiC. The current lesson's layer is
 * highlighted; every layer links to its first lesson and shows how much of it is completed.
 */
/** On the map page: a way back to where the learner was, so exploring the map never loses their place. */
export function ReturnToPlan() {
  const prog = useProgress();
  const ready = readyLessons();
  const last = prog.recent.map(id => ready.find(l => l.id === id)).find(l => l && !prog.completed[l.id]);
  return (
    <p className="am-return small">
      {last ? <>You were on <Link href={`/learn/${last.id}`}><b>{last.title}</b></Link>. </> : null}
      <Link href={last ? `/learn/${last.id}` : '/learn'}>{last ? 'Return to it' : 'Choose where to start'}</Link>{' · '}<Link href="/my">My learning plan</Link>
    </p>
  );
}

export default function ArchMap({ current, detailed = false }: { current?: string; detailed?: boolean }) {
  const prog = useProgress();
  const ready = readyLessons();
  const byLayer = new Map(LAYERS.map(x => [x.id, ready.filter(l => layerOf(l) === x.id)]));
  const idx = LAYERS.findIndex(x => x.id === current);
  return (
    <div className={`arch-map ${detailed ? 'detailed' : ''}`}>
      <ol aria-label="System layers, from electricity to SONiC">
        {LAYERS.map((x, i) => {
          const ls = byLayer.get(x.id)!;
          const done = ls.filter(l => prog.completed[l.id]).length;
          const first = ls.find(l => !prog.completed[l.id]) ?? ls[0];
          const here = x.id === current;
          return (
            <li key={x.id} className={`${here ? 'here' : ''} ${idx >= 0 && i < idx ? 'below' : ''}`}>
              <Link href={first ? `/learn/${first.id}` : '/curriculum'} aria-current={here ? 'step' : undefined}
                data-tip={detailed ? undefined : x.what}>
                <span className="am-n">{i + 1}</span>
                <span className="am-t"><b>{x.title}</b>
                  {detailed && <small>{x.what}</small>}
                  <small className="am-p">{done}/{ls.length} lessons</small></span>
                {here && <span className="am-here">you are here</span>}
              </Link>
              {detailed && ls.length > 0 && (
                <details className="am-preview">
                  <summary className="small">Preview this layer ({ls.length} lessons)</summary>
                  <ul className="small">{ls.map(l => <li key={l.id}><Link href={`/learn/${l.id}`}>{prog.completed[l.id] ? '✓ ' : ''}{l.title}</Link></li>)}</ul>
                </details>
              )}
              {i < LAYERS.length - 1 && <Icon name="chevronRight" size={14} className="am-arrow" />}
            </li>
          );
        })}
      </ol>
      {!detailed && idx >= 0 && (
        <p className="small muted am-ctx">
          <b>{LAYERS[idx].title}:</b> {LAYERS[idx].what}
          {idx > 0 && <> It builds on <b>{LAYERS[idx - 1].title.toLowerCase()}</b>.</>}
          {idx < LAYERS.length - 1 && <> The layer above is <b>{LAYERS[idx + 1].title.toLowerCase()}</b>.</>}
          {' '}<Link href="/map">Full map</Link>
        </p>
      )}
    </div>
  );
}
