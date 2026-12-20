'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { PsOp, runPubSub } from '@/lib/viz/m16-redis';

const TABLES: { t: string; key: string; fields: string }[] = [
  { t: 'VLAN_TABLE', key: 'Vlan100', fields: 'admin_status=up mtu=9100' },
  { t: 'ROUTE_TABLE', key: '192.168.10.0/24', fields: 'nexthop=10.0.0.2 ifname=Ethernet4' },
  { t: 'NEIGH_TABLE', key: 'Ethernet4:10.0.0.2', fields: 'neigh=00:11:22:33:44:55 family=IPv4' },
];
const PRESETS: { label: string; ops: ('set' | 'set2' | 'del' | 'pop')[] }[] = [
  { label: 'set → pop', ops: ['set', 'pop'] },
  { label: 'set, set → pop (coalesced)', ops: ['set', 'set2', 'pop'] },
  { label: 'set → del → pop', ops: ['set', 'del', 'pop'] },
  { label: 'set → pop → del → pop', ops: ['set', 'pop', 'del', 'pop'] },
];
const parseFv = (s: string): [string, string][] => s.trim().split(/\s+/).filter(Boolean).map(p => { const k = p.indexOf('='); return k < 0 ? [p, ''] : [p.slice(0, k), p.slice(k + 1)]; });

function explain(cmd: string[], table: string): string {
  const [c, a1] = cmd;
  if (c === 'SADD' && a1.endsWith('_KEY_SET')) return `The key is added to ${table}_KEY_SET: "this key has news". A set holds each key once, so several writes before a pop become one notification.`;
  if (c === 'SADD' && a1.endsWith('_DEL_SET')) return 'Remember that the consumer must delete the old contents of this key first.';
  if (c === 'HSET' && a1.startsWith('_')) return `Fields go into the staging hash ${a1} (note the leading "_"), not into the real table yet.`;
  if (c === 'HSET') return `The consumer copies a field into the real table entry ${a1}, which tools like redis-cli and show commands read.`;
  if (c === 'PUBLISH') return 'One message on the table channel wakes the consumer\'s select() loop. The message carries no data: the consumer will read the key set.';
  if (c === 'SPOP') return 'The consumer (orchagent) atomically takes the pending keys out of the key set (one Lua script, so producers cannot interleave).';
  if (c === 'SREM') return 'Was a delete requested for this key? 1 = yes: drop the old table entry before applying new fields.';
  if (c === 'HGETALL') return 'Read the staged fields. Empty means the net effect is a delete.';
  if (c === 'DEL' && a1.startsWith('_')) return 'Clear the staging hash.';
  if (c === 'DEL') return `Delete the table entry ${a1}.`;
  return '';
}

export function PubSubLab() {
  const [tk, setTk] = useState(0);
  const [key, setKey] = useState(TABLES[0].key);
  const [fields, setFields] = useState(TABLES[0].fields);
  const [preset, setPreset] = useState(1);
  const table = TABLES[tk].t;
  const ops: PsOp[] = useMemo(() => PRESETS[preset].ops.map(o => o === 'pop' ? { kind: 'pop' as const } : o === 'del' ? { kind: 'del' as const, key }
    : { kind: 'set' as const, key, fvs: o === 'set2' ? parseFv(fields).slice(-1).map(([f]) => [f, f === 'mtu' ? '1500' : 'changed'] as [string, string]) : parseFv(fields) }), [preset, key, fields]);
  const steps = useMemo(() => runPubSub(table, ops), [table, ops]);
  const st = useStepper(steps.length, `${table}|${key}|${fields}|${preset}`, 'Redis command');
  const cur = st.i > 0 ? steps[st.i - 1] : null;
  const prevKeys = new Map((st.i > 1 ? steps[st.i - 2].state : []).map(k => [k.key, k.body]));
  const delivered = steps.slice(0, st.i).filter(s => s.delivered).flatMap(s => s.delivered!);

  return (
    <LabFrame title="ProducerStateTable → ConsumerStateTable" kind="sim"
      objective="See the exact Redis commands a SONiC daemon issues when it writes an APPL_DB entry, and what orchagent does when it pops it.">
      <p className="small muted">A model of the Lua scripts in sonic-swss-common (producerstatetable.cpp, consumer_state_table_pops.lua) run on a tiny in-browser Redis. Real Redis SPOP returns keys in random order; the model is deterministic.</p>
      <LabInputs>
        <div className="seg sm" role="group" aria-label="APPL_DB table">
          {TABLES.map((t, k) => <button key={t.t} className={k === tk ? 'on' : ''} aria-pressed={k === tk} onClick={() => { setTk(k); setKey(t.key); setFields(t.fields); }}>{t.t}</button>)}
        </div>
        <label className="m16-in"><span className="small muted">key</span><input className="small mono" value={key} onChange={e => setKey(e.target.value)} aria-label="key" /></label>
        <label className="m16-in m16-grow"><span className="small muted">fields (f=v …)</span><input className="small mono" value={fields} onChange={e => setFields(e.target.value)} aria-label="fields" /></label>
      </LabInputs>
      <div className="seg sm m16-tabs" role="group" aria-label="Sequence of operations">
        {PRESETS.map((p, k) => <button key={p.label} className={k === preset ? 'on' : ''} aria-pressed={k === preset} onClick={() => setPreset(k)}>{p.label}</button>)}
      </div>
      <ol className="m16-ops" aria-label="Operations">
        {ops.map((o, k) => <li key={k} className={cur?.op === k ? 'm16-on' : cur && cur.op > k ? 'm16-done' : ''}>
          <span className={`m16-who ${o.kind === 'pop' ? 'm16-c' : 'm16-p'}`}>{o.kind === 'pop' ? 'orchagent' : 'manager daemon'}</span>
          <code>{o.kind === 'pop' ? 'ConsumerStateTable.pops()' : o.kind === 'del' ? `ProducerStateTable.del("${key}")` : `ProducerStateTable.set("${key}", ${o.fvs.map(([f, v]) => `${f}=${v}`).join(' ')})`}</code></li>)}
      </ol>
      {st.controls}
      {cur ? (
        <StepNote tone={cur.event ? 'warn' : undefined}>
          <span className={`m16-who ${cur.actor === 'consumer' ? 'm16-c' : 'm16-p'}`}>{cur.actor}</span> <code className="m16-cmd">{cur.cmd.args.join(' ')}</code>{cur.cmd.result !== undefined && <span className="muted"> → {cur.cmd.result}</span>}
          <br />{explain(cur.cmd.args, table)}
        </StepNote>
      ) : <StepNote>Choose a sequence and press Next. Watch the APPL_DB keys appear and disappear: the producer never writes the real table entry, the consumer does.</StepNote>}
      <table className="m16-state" aria-label="APPL_DB contents after this command">
        <thead><tr><th>APPL_DB key (db 0)</th><th>type</th><th>contents</th></tr></thead>
        <tbody>
          {(cur?.state ?? []).map(k => {
            const ch = prevKeys.get(k.key) !== k.body;
            return <tr key={k.key} className={ch ? 'm16-chg' : ''}><td className="mono">{k.key}{ch && <span className="m16-badge">changed</span>}</td><td className="small">{k.type}</td><td className="mono small">{k.body}</td></tr>;
          })}
          {(!cur || cur.state.length === 0) && <tr><td colSpan={3} className="small muted">(no keys)</td></tr>}
        </tbody>
      </table>
      {delivered.length > 0 && <StepNote tone="ok">orchagent received: {delivered.map((d, k) => <code key={k} className="m16-cmd">{d.op} {d.key} {d.fvs.map(([f, v]) => `${f}=${v}`).join(' ')}</code>)}. It now runs the matching Orch (for example PortsOrch for VLAN_TABLE) on this entry.</StepNote>}
    </LabFrame>
  );
}
