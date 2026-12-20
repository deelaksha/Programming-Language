'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import {
  rxPath, txPath, RX_KINDS, RxKind, TxOpts, PathStage, CTX_LABEL, Ctx,
  nfPath, NF_DESTS, NfDest, NfHook, NF_HOOKS, gsoSegments, wireBytes,
} from '@/lib/viz/m13';
import { RX_LISTING, TX_LISTING, NF_LISTING, GSO_LISTING } from './listings';

const CTXS: Ctx[] = ['hw', 'hardirq', 'softirq', 'process'];

/** Stages as a wrapping list (no horizontal scrolling on phones), plus the current stage's details. */
function PathView({ stages, i }: { stages: PathStage[]; i: number }) {
  const cur = i === 0 ? null : stages[i - 1];
  return (
    <>
      <div className="m13-ctxbar" aria-label="Execution context">
        {CTXS.map(c => <span key={c} className={`m13-ctx c-${c} ${cur?.ctx === c ? 'on' : ''}`}>{cur?.ctx === c ? '▶ ' : ''}{CTX_LABEL[c]}</span>)}
      </div>
      <ol className="m13-path" aria-label="Stages">
        {stages.map((s, k) => {
          const st = k + 1 === i ? 'on' : k + 1 < i ? 'done' : '';
          return (
            <li key={s.id} className={`m13-stage c-${s.ctx} ${st}`} aria-current={st === 'on' ? 'step' : undefined}>
              <span className="m13-sn">{st === 'done' ? '✓' : k + 1}</span>
              <span className="m13-sl">{s.label}</span>
              <span className="m13-sc">{CTX_LABEL[s.ctx]}</span>
            </li>
          );
        })}
      </ol>
      {cur ? (
        <div className="m13-detail">
          <div className="vals">
            <Val label="function">{cur.fn}</Val>
            <Val label="source">{cur.file}</Val>
            <Val label="context">{CTX_LABEL[cur.ctx]}</Val>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function RxPathLab({ kind = 'tcp' }: { kind?: RxKind }) {
  const [k, setK] = useState<RxKind>(kind);
  const stages = useMemo(() => rxPath(k), [k]);
  const { i, controls } = useStepper(stages.length, k, 'stage');
  const cur = i === 0 ? null : stages[i - 1];
  return (
    <LabFrame kind="sim" title="The receive path: from the wire to a socket"
      objective="Follow one received frame through the NIC, the interrupt, NAPI, GRO and the protocol layers, and see which kernel function and which execution context handles each step.">
      <p className="small muted">Educational model of the Linux 7.0 receive path for a typical NAPI driver. Function and file names are real; some steps are merged, and newer code batches packets into lists between GRO and IP.</p>
      <LabInputs>
        <label className="small">packet <select className="small" value={k} onChange={e => setK(e.target.value as RxKind)}>
          {(Object.keys(RX_KINDS) as RxKind[]).map(x => <option key={x} value={x}>{RX_KINDS[x]}</option>)}</select></label>
      </LabInputs>
      {controls}
      <StepNote tone={i === stages.length ? 'ok' : undefined}>
        {cur ? cur.note : 'Start: a frame is on the wire, heading for this host\'s NIC. Before it arrived, the driver filled the RX ring with empty buffers the NIC may write into.'}
      </StepNote>
      <PathView stages={stages} i={i} />
      <details className="m13-src"><summary className="small">Kernel declarations used here (Linux 7.0, not runnable here)</summary><pre className="code m13-pre">{RX_LISTING}</pre></details>
    </LabFrame>
  );
}

export function TxPathLab({ qdisc = 'fq_codel', ringFull = false, tso = true }: Partial<TxOpts>) {
  const [o, setO] = useState<TxOpts>({ qdisc, ringFull, tso });
  const stages = useMemo(() => txPath(o), [o]);
  const { i, controls } = useStepper(stages.length, JSON.stringify(o), 'stage');
  const cur = i === 0 ? null : stages[i - 1];
  return (
    <LabFrame kind="sim" title="The transmit path: from send() to the wire"
      objective="Follow one TCP send through the socket, IP, the neighbour layer, the qdisc and the driver, and see what changes when the device has no queue, its ring is full, or it cannot do TSO.">
      <p className="small muted">Educational model of the Linux 7.0 transmit path. Function and file names are real; locking, XPS and BQL details are left out.</p>
      <LabInputs>
        <div className="seg sm" role="group" aria-label="Root qdisc">
          {(['fq_codel', 'noqueue'] as const).map(q => <button key={q} className={o.qdisc === q ? 'on' : ''} aria-pressed={o.qdisc === q} onClick={() => setO({ ...o, qdisc: q, ringFull: q === 'noqueue' ? false : o.ringFull })}>{q === 'fq_codel' ? 'qdisc fq_codel (a NIC)' : 'noqueue (veth, lo)'}</button>)}
        </div>
        <label className="small"><input type="checkbox" checked={o.ringFull} disabled={o.qdisc === 'noqueue'} onChange={e => setO({ ...o, ringFull: e.target.checked })} /> TX ring full (queue stopped)</label>
        <label className="small"><input type="checkbox" checked={o.tso} onChange={e => setO({ ...o, tso: e.target.checked })} /> NIC supports TSO</label>
      </LabInputs>
      {controls}
      <StepNote tone={i === stages.length ? 'ok' : undefined}>
        {cur ? cur.note : 'Start: an application on a connected TCP socket calls send(fd, buf, 4000, 0).'}
      </StepNote>
      <PathView stages={stages} i={i} />
      <details className="m13-src"><summary className="small">Kernel declarations used here (Linux 7.0, not runnable here)</summary><pre className="code m13-pre">{TX_LISTING}</pre></details>
    </LabFrame>
  );
}

/* ---------------- netfilter hooks ---------------- */
type Box = { id: string; x: number; y: number; w: number; label: string; kind: 'hook' | 'route' | 'end' };
const BOXES: Box[] = [
  { id: 'in', x: 8, y: 20, w: 74, label: 'NIC in', kind: 'end' },
  { id: 'PREROUTING', x: 100, y: 20, w: 120, label: 'PREROUTING', kind: 'hook' },
  { id: 'r1', x: 238, y: 20, w: 74, label: 'route?', kind: 'route' },
  { id: 'FORWARD', x: 330, y: 20, w: 100, label: 'FORWARD', kind: 'hook' },
  { id: 'POSTROUTING', x: 448, y: 20, w: 130, label: 'POSTROUTING', kind: 'hook' },
  { id: 'wire', x: 596, y: 20, w: 76, label: 'NIC out', kind: 'end' },
  { id: 'INPUT', x: 230, y: 130, w: 90, label: 'INPUT', kind: 'hook' },
  { id: 'sock', x: 230, y: 220, w: 90, label: 'socket', kind: 'end' },
  { id: 'proc', x: 340, y: 220, w: 100, label: 'process', kind: 'end' },
  { id: 'route', x: 340, y: 130, w: 100, label: 'route', kind: 'route' },
  { id: 'OUTPUT', x: 465, y: 130, w: 96, label: 'OUTPUT', kind: 'hook' },
];
const H = 40;
const LINKS: [string, string][] = [['in', 'PREROUTING'], ['PREROUTING', 'r1'], ['r1', 'FORWARD'], ['FORWARD', 'POSTROUTING'], ['POSTROUTING', 'wire'],
  ['r1', 'INPUT'], ['INPUT', 'sock'], ['proc', 'route'], ['route', 'OUTPUT'], ['OUTPUT', 'POSTROUTING']];

export function NetfilterLab({ dest = 'local', dropAt = null }: { dest?: NfDest; dropAt?: NfHook | null }) {
  const [d, setD] = useState<NfDest>(dest);
  const [drop, setDrop] = useState<NfHook | null>(dropAt);
  const r = useMemo(() => nfPath(d, drop), [d, drop]);
  const { i, controls } = useStepper(r.steps.length, `${d}-${drop}`, 'step');
  const cur = i === 0 ? null : r.steps[i - 1];
  // map steps onto diagram boxes
  const boxOf = (at: string) => at === 'route' ? (d === 'output' ? 'route' : 'r1') : at;
  const seen = r.steps.slice(0, i).map(s => boxOf(s.at));
  const curBox = cur ? boxOf(cur.at) : '';
  const byId = Object.fromEntries(BOXES.map(b => [b.id, b]));
  const c = (b: Box) => [b.x + b.w / 2, b.y + H / 2];
  return (
    <LabFrame kind="sim" title="Netfilter hooks: which ones does a packet pass?"
      objective="Choose where a packet is going and where a DROP rule sits. See which hooks the packet passes, and whether the rule ever sees it.">
      <p className="small muted">Educational model of the five IPv4 netfilter hooks (iptables chain names shown; the kernel names are NF_INET_PRE_ROUTING, LOCAL_IN, FORWARD, LOCAL_OUT and POST_ROUTING).</p>
      <LabInputs>
        <label className="small">packet <select className="small" value={d} onChange={e => setD(e.target.value as NfDest)}>
          {(Object.keys(NF_DESTS) as NfDest[]).map(x => <option key={x} value={x}>{NF_DESTS[x]}</option>)}</select></label>
        <label className="small">DROP rule in <select className="small" value={drop ?? ''} onChange={e => setDrop((e.target.value || null) as NfHook | null)}>
          <option value="">no rule</option>{NF_HOOKS.map(h => <option key={h} value={h}>{h}</option>)}</select></label>
      </LabInputs>
      {controls}
      <StepNote tone={cur?.verdict === 'DROP' ? 'err' : i === r.steps.length ? 'ok' : undefined}>
        {cur ? cur.note : `Start. ${drop ? (r.ruleSeen ? `This packet will pass ${drop}, so the rule there will see it.` : `This packet never passes ${drop}: the rule there cannot affect it.`) : 'No DROP rule: every hook accepts.'}`}
      </StepNote>
      <svg className="m13-nf" viewBox="0 0 680 270" role="img" aria-label={`Netfilter diagram. Path so far: ${seen.join(', ') || 'none'}.`}>
        <defs><marker id="m13-ah" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" /></marker></defs>
        {LINKS.map(([a, b]) => {
          const A = byId[a], B = byId[b];
          const [ax, ay] = c(A), [bx, by] = c(B);
          const on = seen.includes(a) && seen.includes(b);
          let x1 = ax, y1 = ay, x2 = bx, y2 = by;
          if (ay === by) { x1 = ax < bx ? A.x + A.w : A.x; x2 = ax < bx ? B.x : B.x + B.w; }
          else if (ax === bx || Math.abs(ax - bx) < 2) { y1 = ay < by ? A.y + H : A.y; y2 = ay < by ? B.y : B.y + H; }
          else { x1 = ax; y1 = A.y; x2 = bx; y2 = B.y + H; }
          return <line key={a + b} x1={x1} y1={y1} x2={x2} y2={y2} className={`m13-nfl ${on ? 'on' : ''}`} markerEnd="url(#m13-ah)" />;
        })}
        {BOXES.map(b => {
          const isDrop = drop === b.id;
          const st = b.id === curBox ? 'on' : seen.includes(b.id) ? 'done' : '';
          const dropped = isDrop && cur?.verdict === 'DROP' && curBox === b.id;
          return (
            <g key={b.id} className={`m13-nfb k-${b.kind} ${st} ${dropped ? 'drop' : ''}`}>
              <rect x={b.x} y={b.y} width={b.w} height={H} rx={b.kind === 'route' ? 18 : 6} />
              <text x={b.x + b.w / 2} y={b.y + 25} textAnchor="middle">{b.label}</text>
              {isDrop && <text x={b.x + b.w / 2} y={b.y - 5} textAnchor="middle" className="m13-nfrule">✕ DROP rule</text>}
            </g>
          );
        })}
      </svg>
      <ol className="m13-nflist small" aria-label="Path as text">
        {r.steps.slice(0, i).map((s, k) => <li key={k}>{s.at}{s.verdict ? `: ${s.verdict}` : ''}</li>)}
      </ol>
      <details className="m13-src"><summary className="small">Kernel definitions (Linux 7.0, not runnable here)</summary><pre className="code m13-pre">{NF_LISTING}</pre></details>
    </LabFrame>
  );
}

/* ---------------- GSO / TSO / GRO ---------------- */
type GMode = 'tso' | 'gso' | 'gro';
const GMODE: Record<GMode, string> = { tso: 'TSO: the NIC cuts', gso: 'GSO: software cuts, before the driver', gro: 'GRO: receive merges' };

export function GsoLab({ payload = 4000, mss = 1448, mode = 'tso' }: { payload?: number; mss?: number; mode?: GMode }) {
  const [p, setP] = useState(payload);
  const [m, setM] = useState(mss);
  const [g, setG] = useState<GMode>(mode);
  const segs = useMemo(() => gsoSegments(p, m, 1000, 0x1c46), [p, m]);
  const { i, controls } = useStepper(segs.length, `${p}-${m}-${g}`, 'segment');
  const shown = segs.slice(0, i);
  const done = i === segs.length;
  const where = g === 'tso' ? 'in the NIC, after the driver hands over one large skb' : g === 'gso' ? 'in skb_gso_segment(), called from validate_xmit_skb() just before the driver' : 'in napi_gro_receive(), as segments arrive';
  const note = i === 0
    ? (g === 'gro'
      ? `Start: ${segs.length} segments of one TCP flow arrive back to back. GRO will merge them into one skb before the IP and TCP layers run.`
      : `Start: TCP built ONE skb with ${p} bytes of payload and gso_size = ${m}. Only the headers of this one skb went through TCP, IP and netfilter.`)
    : g === 'gro'
      ? `Segment ${i} (seq ${shown[i - 1].seq}, ${shown[i - 1].len} B) matches the held flow and is appended: the merged skb now carries ${shown.reduce((a, s) => a + s.len, 0)} payload bytes.${done ? ' GRO flushes it: the stack runs once for all of them.' : ''}`
      : `Segment ${i}: ${shown[i - 1].len} payload bytes, its own copy of the headers with seq ${shown[i - 1].seq}, IP id 0x${shown[i - 1].ipId.toString(16)} and total length ${shown[i - 1].totLen}. Its checksums are filled in ${g === 'tso' ? 'by the NIC' : 'by software, or by the NIC if it can do checksum offload'}.${shown[i - 1].last ? ' This is the last segment: it alone keeps PSH (and FIN).' : ''}`;
  return (
    <LabFrame kind="sim" title="GSO, TSO and GRO: one big packet, many small ones"
      objective="See how a large TCP skb is cut into MSS-sized segments on transmit, and how GRO glues segments back together on receive.">
      <p className="small muted">Educational model. Sequence numbers start at an example value of 1000; headers are IPv4 (20 bytes) + TCP with timestamps (32 bytes), as on a typical Linux connection.</p>
      <LabInputs>
        <label className="small">payload bytes <input type="range" min={200} max={16000} step={100} value={p} onChange={e => setP(+e.target.value)} aria-label="payload bytes" /> <span className="mono">{p}</span></label>
        <label className="small">MSS (gso_size) <select className="small" value={m} onChange={e => setM(+e.target.value)}>
          {[536, 1220, 1448, 1460, 8948].map(x => <option key={x} value={x}>{x}</option>)}</select></label>
        <div className="seg sm" role="group" aria-label="Where">
          {(Object.keys(GMODE) as GMode[]).map(x => <button key={x} className={g === x ? 'on' : ''} aria-pressed={g === x} onClick={() => setG(x)}>{GMODE[x]}</button>)}
        </div>
      </LabInputs>
      {controls}
      <StepNote tone={done ? 'ok' : undefined}>{note}</StepNote>
      <div className="m13-gso" aria-label="Packets">
        <div className="m13-gso-row">
          <span className="m13-gso-tag">{g === 'gro' ? 'merged skb' : 'one skb'}</span>
          <div className="m13-gso-bar">
            <span className="m13-hdr" title="headers">hdr</span>
            {segs.map((s, k) => <span key={k} className={`m13-pl ${(g === 'gro' ? k < i : true) ? 'have' : ''} ${k === i - 1 ? 'cur' : ''}`} style={{ flexGrow: s.len }}>{g !== 'gro' && k < i ? '✂' : ''}</span>)}
          </div>
        </div>
        <div className="m13-segs">
          {segs.map((s, k) => (
            <div key={k} className={`m13-seg ${(g === 'gro' ? k >= i : k < i) ? 'have' : 'ghost'} ${k === i - 1 ? 'cur' : ''}`} style={{ flexGrow: s.len }}>
              <span className="m13-hdr">hdr</span><span className="m13-pl have">{s.len}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="vals">
        <Val label="segments">{segs.length}</Val>
        <Val label="where it happens">{where}</Val>
        <Val label="bytes on the wire (with Ethernet)">{wireBytes(segs)}</Val>
        <Val label="header copies">{segs.length} × 52 B</Val>
      </div>
      <div className="table-scroll">
        <table className="t m13-tab"><thead><tr><th>#</th><th>seq</th><th>payload</th><th>IP id</th><th>IP total length</th><th>flags</th></tr></thead>
          <tbody>{shown.map(s => <tr key={s.index}><td>{s.index}</td><td className="mono">{s.seq}</td><td className="mono">{s.len}</td><td className="mono">0x{s.ipId.toString(16)}</td><td className="mono">{s.totLen}</td><td>{s.last ? 'PSH' : ''}</td></tr>)}</tbody></table>
      </div>
      <details className="m13-src"><summary className="small">Kernel definitions (Linux 7.0, not runnable here)</summary><pre className="code m13-pre">{GSO_LISTING}</pre></details>
    </LabFrame>
  );
}
