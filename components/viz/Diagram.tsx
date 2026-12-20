'use client';
// The diagram container shared by every visualization: zoom, pan, fit-to-view, full screen, and arrows whose
// end points are measured from the rendered nodes. Nodes register their elements under stable ids; the
// arrows are re-measured whenever anything that can move them changes (a node resizes, the window or panel
// resizes, the diagram scrolls, zoom or full screen changes), so an arrow can never float away from its nodes.
import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '@/components/ui/Icon';

export interface Link {
  from: string; to: string;
  tone?: 'ptr' | 'flow' | 'fn' | 'err' | 'ok';
  dashed?: boolean; faded?: boolean; label?: string;
  /** which sides to connect; default: chosen from the nodes' positions */
  sides?: 'h' | 'v';
}

type Reg = (id: string) => (el: HTMLElement | null) => void;
const Ctx = createContext<Reg>(() => () => {});
/** ref callback that makes an element an arrow end point */
export const useAnchor = () => useContext(Ctx);

interface Path { d: string; tone: string; dashed?: boolean; faded?: boolean; label?: string; lx: number; ly: number; key: string }

export default function Diagram({ links = [], children, label, className = '', describe, minHeight = 220, fitKey }: {
  links?: Link[]; children: React.ReactNode; label: string; className?: string;
  /** text alternative: the relationships the arrows show */
  describe?: string; minHeight?: number;
  /** when this changes, the view fits again (for example a new step) */
  fitKey?: string | number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, HTMLElement>());
  const ro = useRef<ResizeObserver | null>(null);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0, auto: true });
  const viewRef = useRef(view); viewRef.current = view;
  const [paths, setPaths] = useState<Path[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [full, setFull] = useState(false);
  const frame = useRef(0);
  const linksRef = useRef(links); linksRef.current = links;

  const measure = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const c = content.current; if (!c) return;
      const s = viewRef.current.scale;
      const cr = c.getBoundingClientRect();
      const box = (id: string) => {
        const el = els.current.get(id) ?? els.current.get(id.split('#')[0]);
        if (!el || !el.isConnected) return null;
        const r = el.getBoundingClientRect();
        return { x: (r.left - cr.left) / s, y: (r.top - cr.top) / s, w: r.width / s, h: r.height / s };
      };
      const out: Path[] = [];
      for (const l of linksRef.current) {
        const a = box(l.from), b = box(l.to);
        if (!a || !b) continue;
        const acx = a.x + a.w / 2, acy = a.y + a.h / 2, bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
        const horizontal = l.sides ? l.sides === 'h' : Math.abs(bcx - acx) > Math.min(a.w, b.w) / 2 + 12;
        let x1, y1, x2, y2, d;
        if (horizontal) {
          const right = bcx > acx;
          x1 = right ? a.x + a.w : a.x; y1 = acy;
          x2 = right ? b.x - 2 : b.x + b.w + 2; y2 = bcy;
          const k = Math.max(30, Math.abs(x2 - x1) / 2);
          d = `M${x1},${y1} C${x1 + (right ? k : -k)},${y1} ${x2 - (right ? k : -k)},${y2} ${x2},${y2}`;
        } else {
          const down = bcy > acy;
          x1 = acx; y1 = down ? a.y + a.h : a.y;
          x2 = bcx; y2 = down ? b.y - 2 : b.y + b.h + 2;
          const k = Math.max(24, Math.abs(y2 - y1) / 2);
          d = `M${x1},${y1} C${x1},${y1 + (down ? k : -k)} ${x2},${y2 - (down ? k : -k)} ${x2},${y2}`;
        }
        out.push({ d, tone: l.tone ?? 'ptr', dashed: l.dashed, faded: l.faded, label: l.label, lx: (x1 + x2) / 2, ly: (y1 + y2) / 2 - 8, key: `${l.from}>${l.to}` });
      }
      setPaths(prev => (JSON.stringify(prev) === JSON.stringify(out) ? prev : out));
      setSize(prev => (prev.w === c.scrollWidth && prev.h === c.scrollHeight ? prev : { w: c.scrollWidth, h: c.scrollHeight }));
    });
  }, []);

  const reg: Reg = useCallback((id: string) => (el: HTMLElement | null) => {
    const old = els.current.get(id);
    if (old && old !== el) ro.current?.unobserve(old);
    if (el) { els.current.set(id, el); ro.current?.observe(el); } else els.current.delete(id);
  }, []);

  /** fit the content: scale to the width, and let the diagram grow taller (up to 70% of the window) instead of
   *  shrinking tall content until it is unreadable; never below 60% unless the width forces it. Full screen fits both. */
  const [height, setHeight] = useState<number | undefined>(undefined);
  const fit = useCallback(() => {
    const h = host.current, c = content.current; if (!h || !c) return;
    const cw = c.scrollWidth, ch = c.scrollHeight;
    const isFull = document.fullscreenElement === h;
    const byWidth = Math.min(1, (h.clientWidth - 16) / cw);
    // inside a scrolling panel (the playground's Visual tab) the panel's height is the limit, else 70% of the window
    const panel = h.closest('.tab-body') as HTMLElement | null;
    const capH = isFull ? h.clientHeight : Math.max(minHeight, panel ? panel.clientHeight - 24 : Math.round(window.innerHeight * 0.7));
    const byHeight = (capH - 24) / ch;
    const s = Math.max(0.35, Math.min(byWidth, Math.max(byHeight, Math.min(byWidth, 0.6))));
    const hh = isFull ? undefined : Math.max(minHeight, Math.min(capH, Math.ceil(ch * s + 28)));
    setHeight(hh);
    const boxH = hh ?? h.clientHeight;
    setView({ scale: s, x: Math.max(8, (h.clientWidth - cw * s) / 2), y: Math.max(8, Math.min(24, (boxH - ch * s) / 2)), auto: true });
  }, [minHeight]);

  useEffect(() => {
    ro.current = new ResizeObserver(() => { measure(); if (viewRef.current.auto) fit(); });
    if (host.current) ro.current.observe(host.current);
    if (content.current) ro.current.observe(content.current);
    for (const el of els.current.values()) ro.current.observe(el);
    const onFs = () => { setFull(document.fullscreenElement === host.current); requestAnimationFrame(() => { fit(); measure(); }); };
    const onResize = () => { if (viewRef.current.auto) fit(); measure(); };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', measure, true);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      ro.current?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', measure, true);
      document.removeEventListener('fullscreenchange', onFs);
      cancelAnimationFrame(frame.current);
    };
  }, [measure, fit]);

  // a new step: fit again (unless the learner zoomed by hand) and re-measure after the nodes have rendered
  useLayoutEffect(() => { if (viewRef.current.auto) fit(); measure(); }, [fitKey, fit, measure]);
  useLayoutEffect(() => { measure(); });
  useEffect(() => { measure(); }, [view, measure]);

  const zoom = (f: number) => setView(v => ({ ...v, scale: Math.min(2.5, Math.max(0.3, v.scale * f)), auto: false }));
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, a, input, select, .vz-node')) return;
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    setView(v => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y, auto: false }));
  };
  const onWheel = (e: React.WheelEvent) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1); } };
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else host.current?.requestFullscreen?.().catch(() => {});
  };

  return (
    <Ctx.Provider value={reg}>
      <div className={`vz-diagram ${full ? 'full' : ''} ${className}`} ref={host} style={{ minHeight, height: full ? undefined : height }} role="group" aria-label={label}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }} onWheel={onWheel}>
        <div className="vz-tools" role="toolbar" aria-label="Diagram view">
          <button className="icon-btn" onClick={() => zoom(1 / 1.2)} aria-label="Zoom out" data-tip="Zoom out">−</button>
          <span className="vz-zoom" aria-live="polite">{Math.round(view.scale * 100)}%</span>
          <button className="icon-btn" onClick={() => zoom(1.2)} aria-label="Zoom in" data-tip="Zoom in">+</button>
          <button className="icon-btn" onClick={fit} aria-label="Fit to view" data-tip="Fit to view"><Icon name="target" size={14} /></button>
          <button className="icon-btn" onClick={toggleFull} aria-label={full ? 'Leave full screen' : 'Full screen'} data-tip={full ? 'Leave full screen' : 'Full screen'}><Icon name={full ? 'shrink' : 'expand'} size={14} /></button>
        </div>
        <div className="vz-content" ref={content} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
          {children}
          <svg className="vz-arrows" width={size.w} height={size.h} aria-hidden>
            <defs>
              {['ptr', 'flow', 'fn', 'err', 'ok'].map(t => (
                <marker key={t} id={`vz-head-${t}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0,0 L10,5 L0,10 z" className={`vz-head ${t}`} />
                </marker>
              ))}
            </defs>
            {paths.map(p => (
              <g key={p.key} className={`vz-arrow ${p.tone} ${p.faded ? 'faded' : ''}`}>
                <path d={p.d} markerEnd={`url(#vz-head-${p.tone})`} strokeDasharray={p.dashed ? '6 5' : undefined} />
                {p.label && <text x={p.lx} y={p.ly} textAnchor="middle">{p.label}</text>}
              </g>
            ))}
          </svg>
        </div>
        {describe && <p className="sr-only">{describe}</p>}
      </div>
    </Ctx.Provider>
  );
}
