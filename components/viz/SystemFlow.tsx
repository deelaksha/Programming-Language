'use client';
// A system data path (content/flows.ts) drawn with the shared diagram engine: lanes for user space, kernel
// and hardware, the data's current position highlighted, and the hop it just made drawn as an arrow.
// Labelled as an educational model: it is not a capture of this machine.
import React, { useEffect, useState } from 'react';
import Diagram, { useAnchor, type Link } from './Diagram';
import type { Flow } from '@/content/flows';
import Icon from '@/components/ui/Icon';

export default function SystemFlow({ flow }: { flow: Flow }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ms, setMs] = useState(1800);
  const last = flow.steps.length - 1;
  useEffect(() => {
    if (!playing) return;
    if (i >= last) { setPlaying(false); return; }
    const t = setTimeout(() => setI(x => x + 1), ms);
    return () => clearTimeout(t);
  }, [playing, i, last, ms]);
  const st = flow.steps[i];
  const visited = new Set(flow.steps.slice(0, i + 1).map(s => s.at));
  // earlier hops stay faded; when data goes back and forth between two nodes, only the latest arrow is drawn
  const hops = flow.steps.slice(0, i + 1).filter(s => s.from);
  const pair = (s: { from?: string; at: string }) => [s.from, s.at].sort().join('|');
  const links: Link[] = hops.filter((s, k) => !hops.slice(k + 1).some(t => pair(t) === pair(s))).map(s => ({
    from: s.from!, to: s.at, tone: 'flow' as const, faded: s !== st, label: s === st ? 'now' : undefined,
  }));
  return (
    <div className="walk flow">
      <p className="walk-watch"><Icon name="route" size={15} /> <span><b>{flow.title}.</b> <span className="faint">Educational model of how Linux and the hardware handle this in general — not a capture from this machine.</span></span></p>
      <div className="walk-bar" role="toolbar" aria-label="Data path controls">
        <button className="icon-btn" onClick={() => { setPlaying(false); setI(0); }} aria-label="Reset"><Icon name="restart" size={15} /></button>
        <button className="icon-btn" onClick={() => { setPlaying(false); setI(x => Math.max(0, x - 1)); }} disabled={i === 0} aria-label="Previous step"><Icon name="stepBack" size={15} /></button>
        <button className="primary" onClick={() => setPlaying(p => !p)} disabled={i >= last && !playing}><Icon name={playing ? 'pause' : 'play'} size={14} />{playing ? 'Pause' : 'Play'}</button>
        <button className="icon-btn" onClick={() => { setPlaying(false); setI(x => Math.min(last, x + 1)); }} disabled={i >= last} aria-label="Next step"><Icon name="stepFwd" size={15} /></button>
        <label className="vz-speed">speed <input type="range" min={400} max={3200} step={100} value={3600 - ms} onChange={e => setMs(3600 - Number(e.target.value))} aria-label="Playback speed" /></label>
        <span className="walk-count" aria-live="polite">step {i + 1}/{last + 1}</span>
      </div>
      <Diagram links={links} label={flow.title} fitKey={i} minHeight={340}
        describe={`Step ${i + 1}: ${flow.nodes.find(n => n.id === st.at)?.label}. ${st.text}`}>
        <Lanes flow={flow} at={st.at} visited={visited} data={st.data} />
      </Diagram>
      <p className="vz-summary" aria-live="polite">{st.text}</p>
    </div>
  );
}

function Lanes({ flow, at, visited, data }: { flow: Flow; at: string; visited: Set<string>; data?: string }) {
  const anchor = useAnchor();
  return (
    <div className="fl-lanes">
      {flow.lanes.map(l => (
        <div className="fl-lane" key={l}>
          <div className="fl-lane-name">{l}</div>
          <div className="fl-lane-nodes">
            {flow.nodes.filter(n => n.lane === l).map(n => (
              <div key={n.id} ref={anchor(n.id)} className={`fl-node ${n.id === at ? 'active' : visited.has(n.id) ? 'done' : ''}`} aria-current={n.id === at ? 'step' : undefined}>
                <b>{n.label}</b>{n.sub && <span>{n.sub}</span>}
                {n.id === at && data && <code className="fl-data">{data}</code>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
