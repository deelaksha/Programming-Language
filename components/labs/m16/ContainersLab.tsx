'use client';
import { useEffect, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { CONTAINERS } from '@/lib/viz/m16-data';

const DBS = ['CONFIG_DB', 'APPL_DB', 'STATE_DB', 'ASIC_DB', 'COUNTERS_DB'];
const ring = CONTAINERS.filter(c => c.id !== 'database' && c.id !== 'host');
const CX = 380, CY = 175, RX = 300, RY = 125, BW = 128, BH = 40;
const pos = (k: number) => { const a = -Math.PI / 2 + (2 * Math.PI * k) / ring.length; return [CX + RX * Math.cos(a) - BW / 2, CY + RY * Math.sin(a) - BH / 2]; };
const touches = (c: typeof CONTAINERS[number], db: string, dir: 'reads' | 'writes') => c[dir].some(x => x === 'all DBs' || x.startsWith(db));

export function ContainersLab() {
  const [sel, setSel] = useState('swss');
  const [db, setDb] = useState<string>('');
  const tour = useStepper(CONTAINERS.length, 'tour', 'container');
  useEffect(() => { if (tour.i > 0) setSel(CONTAINERS[tour.i - 1].id); }, [tour.i]);
  const c = CONTAINERS.find(x => x.id === sel)!;
  const box = (id: string, x: number, y: number, w: number, h: number, label: string, kind: string) => {
    const on = id === sel;
    const r = db ? touches(CONTAINERS.find(q => q.id === id)!, db, 'reads') : false;
    const wr = db ? touches(CONTAINERS.find(q => q.id === id)!, db, 'writes') : false;
    return (
      <g key={id} className={`m16-cbox m16-k-${kind} ${on ? 'm16-on' : ''} ${db && !r && !wr && id !== 'database' ? 'm16-dim' : ''}`} role="button" tabIndex={0}
        aria-pressed={on} aria-label={`${label} container${wr ? ', writes ' + db : ''}${r ? ', reads ' + db : ''}`}
        onClick={() => setSel(id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(id); } }}>
        <rect x={x} y={y} width={w} height={h} rx={8} />
        <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle">{label}</text>
        {db && (wr || r) && <text x={x + w - 6} y={y + 12} textAnchor="end" className="m16-rw">{wr ? 'W' : ''}{r ? 'R' : ''}</text>}
      </g>
    );
  };
  return (
    <LabFrame title="The containers of a SONiC switch" kind="sim"
      objective="Click a container to see what runs inside it and which Redis databases it reads and writes. Every container talks to the others only through the database container.">
      <p className="small muted">Process lists come from the supervisord files under dockers/ in this source tree; which containers exist on a given switch depends on the build options and the FEATURE table.</p>
      <LabInputs>
        <label className="m16-in"><span className="small muted">highlight users of</span>
          <select className="small" value={db} onChange={e => setDb(e.target.value)} aria-label="Highlight containers that read or write a database">
            <option value="">(no database)</option>{DBS.map(d => <option key={d}>{d}</option>)}
          </select></label>
      </LabInputs>
      {tour.controls}
      <div className="m16-scroll">
        <svg className="m16-cmap" viewBox="0 0 760 400" role="group" aria-label="Container map: containers around the database container, host OS underneath">
          {ring.map((x, k) => { const [px, py] = pos(k); return <line key={x.id} x1={px + BW / 2} y1={py + BH / 2} x2={CX} y2={CY} className={`m16-cline ${x.id === sel ? 'm16-on' : ''}`} />; })}
          {box('database', CX - 80, CY - 28, 160, 56, 'database (Redis)', 'data')}
          {ring.map((x, k) => { const [px, py] = pos(k); return box(x.id, px, py, BW, BH, x.name, x.kind); })}
          {box('host', 20, 352, 720, 40, 'host OS: systemd, Linux kernel, ASIC driver, config/show CLI', 'neutral')}
        </svg>
      </div>
      {db && <p className="tiny muted">W = writes {db}, R = reads it. Containers with neither are dimmed.</p>}
      <StepNote>
        <b>{c.name}</b> <span className="muted">({c.image})</span> — {c.role}
      </StepNote>
      <div className="m16-cgrid">
        <div><h4 className="small">Processes inside</h4><ul className="m16-plist">{c.processes.map(p => <li key={p} className="mono small">{p}</li>)}</ul></div>
        <div><h4 className="small">Reads</h4><p className="small mono">{c.reads.join(', ') || '—'}</p>
          <h4 className="small">Writes</h4><p className="small mono">{c.writes.join(', ') || '—'}</p>
          {c.note && <p className="tiny muted">{c.note}</p>}</div>
      </div>
    </LabFrame>
  );
}
