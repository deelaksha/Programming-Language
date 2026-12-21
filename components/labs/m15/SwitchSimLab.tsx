'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import {
  STAGES, PRESETS, defaultConfig, initialState, simulate, refill, cfgToText, textToCfg,
  Packet, SimRun, SimStep, StageId, StepStatus, SwitchCfg, SwitchState, TableView, PktType, Proto, Parsed,
} from '@/lib/viz/m15sim';

const GLYPH: Record<StepStatus, string> = { pass: '✓', hit: '✓', learn: '+', miss: '?', flood: '⇉', green: '●', drop: '✕', red: '✕', trap: '↑', skip: '–' };
const TONE: Record<StepStatus, string> = { pass: 'ok', hit: 'ok', learn: 'ok', green: 'ok', miss: 'warn', flood: 'warn', trap: 'cpu', drop: 'err', red: 'err', skip: 'off' };

/* ---------- pipeline picture: ingress row left to right, egress row left to right ---------- */
const BW = 112, BH = 50, GX = 14;
const POS: Record<StageId, [number, number]> = Object.fromEntries(STAGES.map((s, k) =>
  [s.id, k < 6 ? [10 + k * (BW + GX), 26] : [10 + (k - 6) * (BW + GX) + (BW + GX) / 2, 122]])) as Record<StageId, [number, number]>;

function Pipeline({ steps, cur }: { steps: SimStep[]; cur: number }) {
  const W = 10 + 6 * (BW + GX), Hh = 194;
  const byStage = Object.fromEntries(steps.map((s, k) => [s.stage, { s, k }]));
  const arrow = (a: StageId, b: StageId, k: number) => {
    const [x1, y1] = POS[a], [x2, y2] = POS[b];
    const done = cur > k;
    const d = y1 === y2 ? `M${x1 + BW} ${y1 + BH / 2} L${x2 - 3} ${y2 + BH / 2}` : `M${x1 + BW / 2} ${y1 + BH} L${x1 + BW / 2} ${y1 + BH + 18} L${x2 + BW / 2} ${y1 + BH + 18} L${x2 + BW / 2} ${y2 - 3}`;
    return <path key={a} d={d} className={`m15-pl-edge ${done ? 'done' : ''}`} markerEnd="url(#m15-ah)" />;
  };
  return (
    <svg className="m15-pl" viewBox={`0 0 ${W} ${Hh}`} role="img"
      aria-label={`Switch pipeline. ${cur > 0 ? `Current stage: ${STAGES.find(s => s.id === steps[cur - 1].stage)!.name}, ${steps[cur - 1].label}.` : 'Not started.'}`}>
      <defs><marker id="m15-ah" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" className="m15-pl-ah" /></marker></defs>
      <text x={10} y={16} className="m15-pl-lane">INGRESS PIPELINE</text>
      <text x={10 + (BW + GX) / 2} y={186} className="m15-pl-lane">ACL, TRAFFIC MANAGER (POLICER, QUEUES) AND EGRESS</text>
      {STAGES.slice(1).map((s, k) => arrow(STAGES[k].id, s.id, k + 1))}
      {STAGES.map(s => {
        const [x, y] = POS[s.id];
        const e = byStage[s.id];
        const seen = e && e.k < cur;
        const active = e && e.k === cur - 1;
        const tone = seen ? TONE[e.s.status] : 'none';
        return (
          <g key={s.id} className={`m15-pl-node t-${tone} ${active ? 'on' : ''}`}>
            <rect x={x} y={y} width={BW} height={BH} rx={8} />
            <text x={x + 8} y={y + 18} className="m15-pl-name">{s.name}</text>
            <text x={x + 8} y={y + 36} className="m15-pl-sub">{seen ? `${GLYPH[e.s.status]} ${e.s.label}` : s.sub}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Table({ t }: { t: TableView }) {
  return (
    <div className="m15-tbl-wrap">
      <div className="m15-tbl-name small">{t.name}</div>
      {t.rows.length === 0 ? <p className="tiny muted">(empty)</p> : (
        <table className="m15-tbl" aria-label={t.name}>
          <thead><tr><th aria-label="matched" />{t.cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{t.rows.map((r, k) => (
            <tr key={k} className={t.hit === k ? `hit ${t.hitTone ?? 'ok'}` : ''}>
              <td className="m15-mark">{t.hit === k ? '▶' : ''}</td>
              {r.map((c, j) => <td key={j} className="mono">{c}</td>)}
            </tr>
          ))}</tbody>
        </table>
      )}
      {t.hit !== undefined && <p className="tiny muted">▶ = the entry this stage used{t.hitTone === 'err' ? ' (it caused the drop)' : ''}.</p>}
    </div>
  );
}

const HDR_CLASS: Record<string, string> = { Ethernet: 'eth', '802.1Q tag': 'vlan', EtherType: 'eth', IPv4: 'ip', 'TCP ports': 'l4', 'UDP ports': 'l4', ICMP: 'l4', ARP: 'ip' };
function Bytes({ bytes, parsed }: { bytes: number[]; parsed: Parsed }) {
  const cls = (i: number) => { const h = parsed.headers.find(h => i >= h.start && i < h.end); return h ? HDR_CLASS[h.name] ?? 'pl' : 'pl'; };
  return (
    <div>
      <div className="m15-bytes" role="group" aria-label="Frame bytes as the parser sees them">
        {bytes.map((b, i) => <span key={i} className={`m15-b ${cls(i)}`} title={`byte ${i}`}><small>{i}</small>{b.toString(16).padStart(2, '0')}</span>)}
      </div>
      <div className="m15-legend tiny">
        {parsed.headers.map(h => <span key={h.name + h.start} className={`m15-b ${HDR_CLASS[h.name] ?? 'pl'}`}>{h.name} [{h.start}–{h.end - 1}]</span>)}
      </div>
    </div>
  );
}

const TYPES: [PktType, string][] = [['ipv4', 'IPv4'], ['arp-req', 'ARP request'], ['arp-reply', 'ARP reply'], ['lldp', 'LLDP'], ['lacp', 'LACP']];

export default function SwitchSimLab({ preset = 'l2-unknown' }: { preset?: string }) {
  const [cfg, setCfg] = useState<SwitchCfg>(defaultConfig);
  const [pkt, setPkt] = useState<Packet>(() => ({ ...(PRESETS[preset] ?? PRESETS['l2-unknown']).pkt }));
  const [presetKey, setPresetKey] = useState(PRESETS[preset] ? preset : 'l2-unknown');
  const [st, setSt] = useState<SwitchState>(() => initialState(defaultConfig()));
  const [run, setRun] = useState<SimRun>(() => simulate(defaultConfig(), initialState(defaultConfig()), (PRESETS[preset] ?? PRESETS['l2-unknown']).pkt));
  const [runId, setRunId] = useState(0);
  const [text, setText] = useState(() => cfgToText(defaultConfig()));
  const [rmac, setRmac] = useState(defaultConfig().routerMac);
  const [errors, setErrors] = useState<string[]>([]);
  const [stale, setStale] = useState(false);
  const { i, controls } = useStepper(run.steps.length, runId, 'stage');
  const step = i > 0 ? run.steps[i - 1] : null;
  const done = i >= run.steps.length;

  const inject = (p = pkt, from = st) => {
    const r = simulate(cfg, from, p);
    setRun(r); setSt(r.state); setRunId(x => x + 1); setStale(false);
  };
  const set = <K extends keyof Packet>(k: K, v: Packet[K]) => { setPkt(p => ({ ...p, [k]: v })); setStale(true); };
  const applyCfg = () => {
    const r = textToCfg(text, cfg.ports, rmac);
    setErrors(r.errors);
    if (r.cfg) { setCfg(r.cfg); const s = initialState(r.cfg); setSt(s); setRun(simulate(r.cfg, s, pkt)); setRunId(x => x + 1); setStale(false); }
  };
  const resetAll = () => {
    const c = defaultConfig(); setCfg(c); setText(cfgToText(c)); setRmac(c.routerMac); setErrors([]);
    const s = initialState(c); setSt(s); setRun(simulate(c, s, pkt)); setRunId(x => x + 1);
  };
  const learned = useMemo(() => st.fdb.filter(e => !cfg.fdb.some(c => c.vid === e.vid && c.mac === e.mac && c.port === e.port)).length, [st, cfg]);
  const r = run.result;
  const tone = !done ? undefined : r.action === 'drop' ? 'err' : r.action === 'trap' ? 'warn' : 'ok';

  return (
    <LabFrame title="Switch ASIC pipeline simulator" kind="sim"
      objective="Inject a packet and follow it stage by stage: which header fields the parser extracts, which table each stage consults, and why the packet is forwarded, flooded, dropped or sent to the CPU.">
      <p className="small muted">A generic teaching model (parser → match-action stages → traffic manager → egress), not any vendor's chip. Ports p1–p4, addresses, table contents and CoPP rates are example values; real pipelines run several lookups in parallel and differ in stage order and table sizes.</p>

      <div className="m15-row">
        <label className="small">Example packet{' '}
          <select value={presetKey} aria-label="Example packet" onChange={e => { const k = e.target.value; setPresetKey(k); const p = { ...PRESETS[k].pkt }; setPkt(p); inject(p); }}>
            {Object.entries(PRESETS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <button className="primary small" onClick={() => inject()} aria-label="Inject the packet into the switch">Inject packet</button>
        <button className="small" onClick={() => { const s = refill(cfg, st, 1); setSt(s); setStale(true); }} aria-label="One second passes: policers refill">1 second passes</button>
        <button className="small" onClick={() => { const s = initialState(cfg); setSt(s); setStale(true); }} aria-label="Forget learned MACs and refill policers">Clear learned MACs</button>
      </div>

      <details className="m15-panel">
        <summary className="small">Packet fields (edit, then press Inject)</summary>
        <LabInputs>
          <label className="small">in port <select value={pkt.inPort} onChange={e => set('inPort', +e.target.value)}>{cfg.ports.map(p => <option key={p} value={p}>p{p}</option>)}</select></label>
          <label className="small">type <select value={pkt.type} onChange={e => set('type', e.target.value as PktType)}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="small">dst MAC <input className="small mono m15-mac" value={pkt.dst} onChange={e => set('dst', e.target.value)} /></label>
          <label className="small">src MAC <input className="small mono m15-mac" value={pkt.src} onChange={e => set('src', e.target.value)} /></label>
          <label className="small">VLAN tag <input className="small mono m15-num" placeholder="none" value={pkt.vlan ?? ''} onChange={e => set('vlan', e.target.value.trim() === '' ? null : Math.max(0, Math.min(4095, +e.target.value || 0)))} /></label>
          <label className="small">PCP <input type="number" min={0} max={7} className="small m15-num" value={pkt.pcp} onChange={e => set('pcp', Math.max(0, Math.min(7, +e.target.value || 0)))} /></label>
          <label className="small">src IP <input className="small mono m15-ip" value={pkt.srcIp} onChange={e => set('srcIp', e.target.value)} /></label>
          <label className="small">dst IP <input className="small mono m15-ip" value={pkt.dstIp} onChange={e => set('dstIp', e.target.value)} /></label>
          <label className="small">proto <select value={pkt.proto} onChange={e => set('proto', e.target.value as Proto)}><option>tcp</option><option>udp</option><option>icmp</option></select></label>
          <label className="small">dst port <input type="number" min={0} max={65535} className="small m15-num" value={pkt.dport} onChange={e => set('dport', Math.max(0, Math.min(65535, +e.target.value || 0)))} /></label>
          <label className="small">TTL <input type="number" min={0} max={255} className="small m15-num" value={pkt.ttl} onChange={e => set('ttl', Math.max(0, Math.min(255, +e.target.value || 0)))} /></label>
          <label className="small">DSCP <input type="number" min={0} max={63} className="small m15-num" value={pkt.dscp} onChange={e => set('dscp', Math.max(0, Math.min(63, +e.target.value || 0)))} /></label>
        </LabInputs>
        <p className="tiny muted">For ARP, src/dst IP are the sender and target addresses. Hosts in the example: h1 …:01 and h2 …:02 in VLAN 10, h3 …:03 in VLAN 20, a router …:fe behind trunk p4; the switch's router MAC is {cfg.routerMac}.</p>
      </details>

      <details className="m15-panel">
        <summary className="small">Switch configuration: VLANs, FDB, routes, neighbors, ACL</summary>
        <div className="m15-cfg">
          {([['vlans', 'VLANs (u = untagged member, t = tagged)'], ['fdb', 'Static / initial FDB entries'], ['routes', 'Routes (connected and local routes come from the VLAN IPs)'], ['neighbors', 'Neighbors (ARP table)'], ['acl', 'Ingress ACL (police CIR/CBS in packets)']] as [keyof typeof text, string][]).map(([k, l]) => (
            <label key={k} className="small m15-cfg-f">{l}
              <textarea className="mono" rows={Math.max(2, text[k].split('\n').length)} spellCheck={false} value={text[k]} onChange={e => setText(t => ({ ...t, [k]: e.target.value }))} />
            </label>
          ))}
          <label className="small">Router MAC <input className="small mono m15-mac" value={rmac} onChange={e => setRmac(e.target.value)} /></label>
        </div>
        <div className="m15-row">
          <button className="primary small" onClick={applyCfg}>Apply configuration</button>
          <button className="small" onClick={resetAll}>Restore the example</button>
        </div>
        {errors.length > 0 && <ul className="m15-errs small" role="alert">{errors.map(e => <li key={e}>{e}</li>)}</ul>}
      </details>

      {stale && <p className="small m15-stale" role="status">Inputs or switch state changed: press <b>Inject packet</b> to run it.</p>}
      {controls}
      <div className="m15-scroll" role="region" aria-label="Switch pipeline diagram (scrolls sideways on narrow screens)" tabIndex={0}><Pipeline steps={run.steps} cur={i} /></div>
      <details className="m15-panel m15-trace">
        <summary className="small">Pipeline as text ({i} of {run.steps.length} stages)</summary>
        {i === 0 ? <p className="small muted">Not started: press Next to send the packet into the parser.</p> : (
          <ol className="small">
            {run.steps.slice(0, i).map((st, k) => (
              <li key={k} aria-current={k === i - 1 ? 'step' : undefined}>
                <b>{STAGES.find(x => x.id === st.stage)!.name}</b> — {GLYPH[st.status]} {st.label}. {st.note}
              </li>
            ))}
          </ol>
        )}
      </details>
      <StepNote tone={tone as 'ok' | 'warn' | 'err' | undefined}>
        {step ? <><b>{STAGES.find(s => s.id === step.stage)!.name}:</b> {step.note}</>
          : 'The packet has arrived on the port and its bytes sit in the ingress buffer. Press Next to send it through the parser.'}
      </StepNote>

      <div className="m15-grid">
        <div className="m15-col">
          {(!step || step.stage === 'parse') && <Bytes bytes={run.bytes} parsed={run.parsed} />}
          {step && step.tables.map(t => <Table key={t.name} t={t} />)}
          {step && step.stage !== 'parse' && step.tables.length === 0 && <p className="small muted">No table is consulted at this stage.</p>}
        </div>
        <div className="m15-col">
          <div className="m15-tbl-name small">Packet metadata (travels with the packet through the pipeline)</div>
          <dl className="m15-meta">
            {(step?.meta ?? []).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="mono">{v}</dd></div>)}
          </dl>
          {!step && <p className="tiny muted">Empty until the parser runs.</p>}
          <p className="tiny muted">Switch state: {st.fdb.length} FDB entries ({learned} learned or moved since the configuration).</p>
        </div>
      </div>

      {done && (
        <div className={`m15-result ${tone}`} role="status">
          <b>{r.action === 'drop' ? '✕ Dropped' : r.action === 'trap' ? '↑ Sent to the CPU' : r.action === 'flood' ? '⇉ Flooded' : '→ Forwarded'}</b>
          <span>{r.reason}{r.ports.length > 0 && <> — out of {r.ports.map(x => `p${x.port} ${x.tagged ? `(tagged VID ${x.vid})` : '(untagged)'}`).join(', ')}</>}</span>
          {r.rewrite && <span className="mono small">rewrite: src MAC {r.rewrite.src}, dst MAC {r.rewrite.dst}, TTL {r.rewrite.ttl}</span>}
          {r.cpu && <span className="small">CPU: trap <span className="mono">{r.cpu.trap}</span> ({r.cpu.sai}), group {r.cpu.group}, CPU queue {r.cpu.queue}{r.cpu.copy ? ', as a copy' : ''}{r.cpu.admitted ? '' : ' — dropped by the CoPP policer'}</span>}
        </div>
      )}
    </LabFrame>
  );
}
