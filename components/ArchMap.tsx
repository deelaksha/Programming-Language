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
