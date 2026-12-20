'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { COPP_CLASSES, CoppClass, offeredAt, traceCopp } from '@/lib/viz/m15copp';
import { COPP, TRAPS } from '@/lib/viz/m15sim';

const SECONDS = 10;
const TRAP_ROWS: [string, string, string][] = [
  ['LACP frame (dst 01:80:c2:00:00:02)', 'lacp', 'LACP'], ['LLDP frame (dst 01:80:c2:00:00:0e)', 'lldp', 'LLDP'],
  ['ARP request (broadcast)', 'arp_req', 'ARP'], ['ARP reply to the router MAC', 'arp_resp', 'ARP'],
  ['TCP port 179 to a switch IP', 'bgp', 'BGP'], ['Other IP packet to a switch IP', 'ip2me', ''],
  ['Routed packet with TTL ≤ 1', 'ttl_error', ''], ['Routed packet, next hop MAC unknown', 'neighbor_miss', ''],
];

export default function CoppLab() {
  const [copp, setCopp] = useState(true);
  const [attack, setAttack] = useState(20000);
  const [arpCir, setArpCir] = useState(600);
  const [cpuPps, setCpuPps] = useState(1000);
  const classes: CoppClass[] = useMemo(() => COPP_CLASSES.map(c => (c.name === 'ARP' ? { ...c, attackPps: attack, cir: arpCir, cbs: arpCir } : c)), [attack, arpCir]);
  const ticks = useMemo(() => traceCopp(classes, { copp, cpuPps, seconds: SECONDS }), [classes, copp, cpuPps]);
  const { i, controls } = useStepper(ticks.length, JSON.stringify([copp, attack, arpCir, cpuPps]), 'second');
  const tk = i > 0 ? ticks[i - 1] : null;
  const maxBar = Math.max(...classes.map(c => Math.max(c.pps, c.attackPps ?? 0)), 1);
  const sc = (v: number) => (v <= 0 ? 0 : Math.max(2, (Math.log10(v + 1) / Math.log10(maxBar + 1)) * 100));
  const bgpSeries = ticks.map(t => t.rows.find(r => r.name === 'BGP')!);

  return (
    <LabFrame title="CPU traps and control-plane policing (CoPP)" kind="sim"
      objective="See which trap sends each kind of packet to the CPU, then flood the switch with ARP and watch per-trap-group policers keep BGP alive.">
      <p className="small muted">Model. CIR/CBS per group are the example defaults of SONiC's copp_cfg.j2 (packets per second); the CPU capacity, offered rates and the ARP attack are made-up example numbers. One step = one second.</p>

      <details className="m15-panel" open>
        <summary className="small">Trap table: packet → trap → CoPP group → CPU queue → policer</summary>
        <div className="m15-scroll">
          <table className="m15-tbl" aria-label="Trap classification">
            <thead><tr><th>packet</th><th>trap (SAI type)</th><th>group</th><th>action</th><th>CPU queue</th><th>CIR / CBS (pps)</th></tr></thead>
            <tbody>{TRAP_ROWS.map(([p, t, cls]) => {
              const g = COPP[TRAPS[t].group];
              return (
                <tr key={t} className={tk && cls && tk.rows.find(r => r.name === cls && r.policed > 0) ? 'hit err' : ''}>
                  <td>{p}</td><td className="mono">{t}<br /><span className="tiny muted">{TRAPS[t].sai}</span></td>
                  <td className="mono">{g.id}</td><td>{g.action}</td><td>{g.queue}</td>
                  <td className="mono">{t.startsWith('arp') ? `${arpCir} / ${arpCir}` : `${g.cir} / ${g.cbs}`}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        <p className="tiny muted">ARP is "copy": the switch still floods the request in its VLAN and sends one copy to the CPU. ttl_error has no group in SONiC's default file; this model puts it in "default".</p>
      </details>

      <LabInputs>
        <div className="seg sm" role="group" aria-label="CoPP">
          <button className={copp ? 'on' : ''} aria-pressed={copp} onClick={() => setCopp(true)}>CoPP on</button>
          <button className={!copp ? 'on' : ''} aria-pressed={!copp} onClick={() => setCopp(false)}>CoPP off</button>
        </div>
        <label className="small">ARP flood (s 3–7) <input type="number" min={0} max={100000} step={1000} className="small m15-num w" value={attack} onChange={e => setAttack(Math.max(0, Math.min(100000, +e.target.value || 0)))} /> pps</label>
        <label className="small">ARP CIR = CBS <input type="number" min={10} max={20000} step={50} className="small m15-num w" value={arpCir} onChange={e => setArpCir(Math.max(10, Math.min(20000, +e.target.value || 10)))} /> pps</label>
        <label className="small">CPU handles <input type="number" min={100} max={50000} step={100} className="small m15-num w" value={cpuPps} onChange={e => setCpuPps(Math.max(100, Math.min(50000, +e.target.value || 100)))} /> pps</label>
      </LabInputs>
      {controls}
      <StepNote tone={tk ? (bgpSeries[i - 1].delivered < bgpSeries[i - 1].offered ? 'err' : 'ok') : undefined}>
        {tk ? <><b>Second {tk.t}:</b> {tk.note}</> : `Normal traffic: ARP ${classes[0].pps} pps, BGP ${classes[1].pps} pps, LLDP ${classes[2].pps} pps. From second 3 to 7 an attacker sends ${attack} ARP packets per second. Press Next.`}
      </StepNote>

      <div className="m15-scroll">
        <table className="m15-tbl m15-copp" aria-label="This second, per class">
          <thead><tr><th>class</th><th>offered</th><th>policed in ASIC</th><th>to CPU</th><th>CPU processed</th><th>bucket tokens</th><th>bars (log scale)</th></tr></thead>
          <tbody>{classes.map((c, k) => {
            const r = tk?.rows[k];
            return (
              <tr key={c.name}>
                <td><b>{c.name}</b></td>
                <td className="mono">{r ? r.offered : offeredAt(c, 1)}</td>
                <td className={`mono ${r && r.policed ? 'm15-no' : ''}`}>{r ? r.policed : '—'}</td>
                <td className="mono">{r ? r.admitted : '—'}</td>
                <td className={`mono ${r && r.delivered < r.offered && c.name === 'BGP' ? 'm15-no' : ''}`}>{r ? r.delivered : '—'}</td>
                <td className="mono">{r ? (copp ? `${r.tokensBefore} → ${r.tokensAfter}` : 'no policer') : '—'}</td>
                <td className="m15-bars">
                  <svg viewBox="0 0 100 24" width="100%" height="24" role="img" aria-label={r ? `${c.name}: offered ${r.offered}, to CPU ${r.admitted}, processed ${r.delivered}` : `${c.name}`}>
                    <rect x={0} y={1} width={r ? sc(r.offered) : 0} height={6} className="m15-bar off" />
                    <rect x={0} y={9} width={r ? sc(r.admitted) : 0} height={6} className="m15-bar adm" />
                    <rect x={0} y={17} width={r ? sc(r.delivered) : 0} height={6} className="m15-bar del" />
                  </svg>
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <p className="tiny muted">Bars, top to bottom: offered (gray), passed the policer (blue), processed by the CPU (green).</p>
      {tk && <p className="small">CPU this second: {tk.cpuIn} packets arrive, {tk.cpuIn - tk.cpuDrop} processed{tk.cpuDrop ? `, ${tk.cpuDrop} lost because the CPU is overloaded` : ''}.</p>}

      <div className="m15-tbl-name small">BGP packets processed per second (out of {classes[1].pps} sent)</div>
      <svg className="m15-spark" viewBox={`0 0 ${SECONDS * 30} 70`} role="img" aria-label={`BGP processed per second: ${bgpSeries.slice(0, i).map(b => b.delivered).join(', ') || 'not started'}`}>
        {bgpSeries.map((b, k) => {
          const h = (b.delivered / Math.max(1, b.offered)) * 50;
          const shown = k < i;
          return (
            <g key={k}>
              <rect x={k * 30 + 4} y={56 - (shown ? h : 0)} width={22} height={shown ? h : 0} className={`m15-bar ${b.delivered < b.offered ? 'bad' : 'del'}`} />
              <text x={k * 30 + 15} y={68} textAnchor="middle" className="m15-spark-t">{k + 1}</text>
              {shown && <text x={k * 30 + 15} y={52 - h} textAnchor="middle" className="m15-spark-t">{b.delivered}</text>}
            </g>
          );
        })}
      </svg>
    </LabFrame>
  );
}
