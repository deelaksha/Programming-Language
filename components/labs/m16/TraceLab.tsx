'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { FlowDiagram, FlowEdge, FlowNode } from '../../viz/Flow';
import { buildTrace, DEFAULT_INPUT, SCENARIOS, ScenarioId, TraceInput, validateInput, NodeId } from '@/lib/viz/m16-trace';
import { Lines, RedisHash, SaiCallView } from './parts';

const W = 170, H = 58;
const POS: Record<NodeId, [number, number]> = {
  cli: [10, 20], mgmt: [205, 20], cfgdb: [400, 20], mgrd: [600, 20],
  syncd: [10, 135], asicdb: [205, 135], orch: [400, 135], appdb: [600, 135], kernel: [795, 135],
  sai: [10, 250], asic: [205, 250], bgp: [600, 250],
};
function nodesFor(mgr: string, mgrSub: string): FlowNode[] {
  const n = (id: NodeId, label: string, sub: string, kind: FlowNode['kind']): FlowNode => ({ id, x: POS[id][0], y: POS[id][1], w: W, h: H, label, sub, kind });
  return [
    n('cli', 'KLISH CLI', 'mgmt-framework', 'io'),
    n('mgmt', 'REST + translib', 'mgmt-framework', 'ctl'),
    n('cfgdb', 'CONFIG_DB (4)', 'database container', 'data'),
    n('mgrd', mgr, mgrSub, 'cpu'),
    n('kernel', 'Linux kernel', 'netdevs, bridge, ARP', 'neutral'),
    n('bgp', 'FRR + fpmsyncd', 'bgp container', 'cpu'),
    n('appdb', 'APPL_DB (0)', 'database container', 'data'),
    n('orch', 'orchagent', 'swss container', 'cpu'),
    n('asicdb', 'ASIC_DB (1)', 'database container', 'data'),
    n('syncd', 'syncd', 'syncd container', 'ctl'),
    n('sai', 'vendor SAI + SDK', 'libsai in syncd', 'ctl'),
    n('asic', 'ASIC tables', 'hardware', 'mem'),
  ];
}
const EDGES: FlowEdge[] = [
  { id: 'cli-mgmt', from: 'cli', to: 'mgmt' },
  { id: 'cli-cfgdb', from: 'cli', to: 'cfgdb', via: [[95, 9], [485, 9]] },
  { id: 'mgmt-cfgdb', from: 'mgmt', to: 'cfgdb' },
  { id: 'cfgdb-mgrd', from: 'cfgdb', to: 'mgrd' },
  { id: 'cfgdb-orch', from: 'cfgdb', to: 'orch' },
  { id: 'cfgdb-bgp', from: 'cfgdb', to: 'bgp', via: [[585, 95], [585, 279]] },
  { id: 'mgrd-kernel', from: 'mgrd', to: 'kernel', bidir: true },
  { id: 'mgrd-appdb', from: 'mgrd', to: 'appdb' },
  { id: 'bgp-appdb', from: 'bgp', to: 'appdb' },
  { id: 'bgp-kernel', from: 'bgp', to: 'kernel', bidir: true },
  { id: 'appdb-orch', from: 'appdb', to: 'orch' },
  { id: 'orch-asicdb', from: 'orch', to: 'asicdb' },
  { id: 'asicdb-syncd', from: 'asicdb', to: 'syncd' },
  { id: 'syncd-sai', from: 'syncd', to: 'sai' },
  { id: 'sai-asic', from: 'sai', to: 'asic' },
];

/** Which inputs each scenario uses. */
const USES: Record<ScenarioId, (keyof TraceInput)[]> = {
  vlan: ['vlan'], member: ['vlan', 'port', 'tagged'], ip: ['l3port', 'ip'], neigh: ['l3port', 'nexthop', 'mac'],
  route: ['l3port', 'ip', 'route', 'nexthop', 'mac'], acl: ['l3port', 'aclName', 'aclSeq', 'aclSrc', 'aclDport'], sflow: ['l3port'],
};
const LABEL: Partial<Record<keyof TraceInput, string>> = {
  vlan: 'VLAN id', port: 'member port', l3port: 'routed port', ip: 'interface IP', route: 'route prefix', nexthop: 'next hop',
  mac: 'neighbor MAC', aclName: 'ACL name', aclSeq: 'seq', aclSrc: 'source prefix', aclDport: 'dst port',
};

export function TraceLab({ scenario = 'vlan', scenarios }: { scenario?: ScenarioId; scenarios?: ScenarioId[] }) {
  const list = SCENARIOS.filter(s => !scenarios || scenarios.includes(s.id));
  const [sid, setSid] = useState<ScenarioId>(scenario);
  const [inp, setInp] = useState<TraceInput>(DEFAULT_INPUT);
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(DEFAULT_INPUT).map(([k, v]) => [k, String(v)])));
  const errors = validateInput(inp);
  const steps = useMemo(() => buildTrace(sid, inp), [sid, inp]);
  const st = useStepper(steps.length, `${sid}-${JSON.stringify(inp)}`, 'step');
  const cur = st.i > 0 ? steps[st.i - 1] : null;
  const meta = SCENARIOS.find(s => s.id === sid)!;
  const mgrSub = sid === 'sflow' ? 'sflow container' : sid === 'acl' || sid === 'route' ? 'not used here' : 'swss container';
  const nodes = useMemo(() => nodesFor(sid === 'acl' || sid === 'route' ? '*mgrd' : meta.mgr, mgrSub), [sid, meta.mgr, mgrSub]);
  const visited = new Set(steps.slice(0, st.i).map(s => s.node));

  const apply = () => {
    const n = (k: string) => Number(draft[k]);
    setInp({ ...inp, vlan: n('vlan'), port: draft.port.trim(), l3port: draft.l3port.trim(), ip: draft.ip.trim(), route: draft.route.trim(),
      nexthop: draft.nexthop.trim(), mac: draft.mac.trim(), aclName: draft.aclName.trim(), aclSeq: n('aclSeq'), aclSrc: draft.aclSrc.trim(), aclDport: n('aclDport') });
  };
  const allWrites = steps.slice(0, st.i).flatMap(s => s.db ?? []);

  return (
    <LabFrame title="One command, end to end" kind="sim"
      objective="Follow a piece of configuration from the CLI through CONFIG_DB, a manager daemon, APPL_DB, orchagent, ASIC_DB and syncd down to the hardware table, and see exactly what each step writes.">
      <p className="small muted">A model built from this tree's source code: table names, key formats, field names and SAI attributes follow the code; object ids, MACs and the hardware step are examples. Nothing here was captured from a running switch.</p>
      <div className="seg sm m16-tabs" role="group" aria-label="Scenario">
        {list.map(s => <button key={s.id} className={s.id === sid ? 'on' : ''} aria-pressed={s.id === sid} onClick={() => setSid(s.id)}>{s.label}</button>)}
      </div>
      <LabInputs>
        {USES[sid].filter(k => k !== 'tagged').map(k => (
          <label key={k} className="m16-in"><span className="small muted">{LABEL[k]}</span>
            <input className="small mono" value={draft[k]} aria-label={LABEL[k]} size={Math.max(4, Math.min(16, draft[k].length + 1))}
              onChange={e => setDraft({ ...draft, [k]: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') apply(); }} /></label>
        ))}
        {USES[sid].includes('tagged') && (
          <div className="seg sm" role="group" aria-label="Tagging mode">
            <button className={inp.tagged ? 'on' : ''} aria-pressed={inp.tagged} onClick={() => setInp({ ...inp, tagged: true })}>tagged</button>
            <button className={!inp.tagged ? 'on' : ''} aria-pressed={!inp.tagged} onClick={() => setInp({ ...inp, tagged: false })}>untagged</button>
          </div>
        )}
        <button className="small primary" onClick={apply}>Apply</button>
      </LabInputs>
      {errors.length > 0 && <StepNote tone="err"><b>Input problem:</b> {errors.join(' ')} The trace below still uses the values, so you can see where they would go wrong.</StepNote>}
      {st.controls}
      <div className="m16-scroll">
        <FlowDiagram nodes={nodes} edges={EDGES} width={975} height={320} stepKey={`${sid}-${st.i}`}
          state={{ active: cur ? [cur.node] : [], edges: cur?.edge ? [cur.edge] : [], packet: cur?.edge && cur.packet ? { edge: cur.edge, label: cur.packet } : undefined,
            values: Object.fromEntries([...visited].map(v => [v, v === cur?.node ? '◆ now' : '✓'])) }}
          label={`Components of a SONiC switch. ${cur ? `Current step: ${cur.actor}, ${cur.title}` : 'Not started'}`} />
      </div>
      <p className="tiny muted m16-legend">◆ now = the step being shown, ✓ = already visited. Boxes are containers or processes; arrows are the path the data takes in this scenario.</p>
      {cur ? (
        <div className="m16-step">
          <div className="m16-step-h"><span className="m16-actor">{cur.actor}</span><b>{st.i}. {cur.title}</b></div>
          <StepNote tone={st.i === steps.length ? 'ok' : undefined}>{cur.what} <span className="muted">Next: {cur.next}</span></StepNote>
          {cur.lines && <Lines lines={cur.lines} label="Commands or Redis operations of this step" />}
          {cur.db?.map(w => <RedisHash key={w.key} w={w} changed />)}
          {cur.sai?.map((c, k) => <SaiCallView key={k} c={c} />)}
          {cur.hw && <ul className="m16-hw" aria-label="Hardware entries (conceptual)">{cur.hw.map(h => <li key={h} className="mono">{h}</li>)}</ul>}
          {cur.src && <p className="tiny muted">Source: {cur.src.map(s => <code key={s} className="m16-src">{s}</code>)}</p>}
        </div>
      ) : (
        <StepNote>Pick a scenario, change the inputs if you like, then press Next. Each step shows which process acts, what it writes and why the next component wakes up.</StepNote>
      )}
      {st.i === steps.length && allWrites.length > 0 && (
        <details className="m16-summary" open>
          <summary className="small">Everything this command wrote to Redis ({allWrites.length} entries)</summary>
          <ul>{allWrites.map((w, k) => <li key={k} className="mono small"><span className="m16-db-mini">{w.db}</span> {w.key}</li>)}</ul>
        </details>
      )}
    </LabFrame>
  );
}
