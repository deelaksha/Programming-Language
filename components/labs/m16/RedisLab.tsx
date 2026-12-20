'use client';
import { useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { DB_EXAMPLES } from '@/lib/viz/m16-data';
import { decodeOid, parseOid, OBJ_TYPE_NAME } from '@/lib/viz/m16-redis';
import { RedisHash } from './parts';

const firstOid = (s: string) => /oid:0x[0-9a-f]+/i.exec(s)?.[0] ?? null;
const quote = (k: string) => (/[|{}" ]/.test(k) ? `'${k}'` : k);

/** Splits a 64-bit VID into the sairedis fields and shows each one. */
export function OidDecoder({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const oid = parseOid(value);
  const f = oid !== null ? decodeOid(oid) : null;
  const hex = oid !== null ? oid.toString(16).padStart(16, '0') : '';
  const parts = f ? [
    { name: 'switch index', bits: '63..56', hex: hex.slice(0, 2), val: String(f.switchIndex) },
    { name: 'object type', bits: '55..48', hex: hex.slice(2, 4), val: `${f.objectType} = ${f.extensionsFlag ? '(extension range)' : 'SAI_OBJECT_TYPE_' + (OBJ_TYPE_NAME[f.objectType] ?? '?')}` },
    { name: 'global context', bits: '47..40', hex: hex.slice(4, 6), val: String(f.globalContext) },
    { name: 'ext. flag + index', bits: '39..0', hex: hex.slice(6), val: `flag ${f.extensionsFlag}, index ${f.index}` },
  ] : [];
  return (
    <div className="m16-oid">
      <label className="m16-in"><span className="small muted">virtual object id</span>
        <input className="small mono" value={value} onChange={e => onChange(e.target.value)} aria-label="Object id to decode" size={24} /></label>
      {f ? (
        <div className="m16-oid-grid" role="table" aria-label="Object id fields">
          {parts.map(p => (
            <div key={p.name} className="m16-oid-f" role="row"><small role="cell">bits {p.bits}</small><b className="mono" role="cell">{p.hex}</b><span role="cell" className="small">{p.name}</span><span role="cell" className="mono small">{p.val}</span></div>
          ))}
        </div>
      ) : <p className="small m16-err">Not an object id. Type something like oid:0x26000000000024.</p>}
      <p className="tiny muted">Layout from sonic-sairedis/lib/VirtualObjectIdManager.cpp. These are VIDs made by sairedis in orchagent; the RIDs the vendor SAI returns have a vendor-defined format.</p>
    </div>
  );
}

export function RedisLab({ db: start = 'CONFIG_DB' }: { db?: string }) {
  const [dbi, setDbi] = useState(Math.max(0, DB_EXAMPLES.findIndex(d => d.name === start)));
  const d = DB_EXAMPLES[dbi];
  const tour = useStepper(d.entries.length, d.name, 'entry');
  const [pick, setPick] = useState(0);
  const ei = tour.i > 0 ? tour.i - 1 : pick;
  const e = d.entries[Math.min(ei, d.entries.length - 1)];
  const [oid, setOid] = useState('oid:0x26000000000024');
  const isHash = !/_KEY_SET$|^VIDCOUNTER$/.test(e.key);
  const cmd = e.key === 'VIDCOUNTER' ? `GET VIDCOUNTER` : e.key.endsWith('_KEY_SET') ? `SMEMBERS ${e.key}` : `HGETALL ${quote(e.key)}`;
  return (
    <LabFrame title="Browse the SONiC Redis databases" kind="sim"
      objective="See what lives in each database, how keys are formed (table, separator, key), which daemon writes each entry and which reads it.">
      <p className="small muted">Example entries: table names, key formats and field names come from this tree's code; the values are examples, not output from a device.</p>
      <div className="seg sm m16-tabs" role="group" aria-label="Database">
        {DB_EXAMPLES.map((x, k) => <button key={x.name} className={k === dbi ? 'on' : ''} aria-pressed={k === dbi} onClick={() => { setDbi(k); setPick(0); }}>{x.name} <small>({x.id})</small></button>)}
      </div>
      <StepNote><b>{d.name}</b>, database number {d.id}, separator "<code>{d.sep}</code>". {d.purpose}</StepNote>
      {tour.controls}
      <div className="m16-browser">
        <ul className="m16-keys" aria-label={`Keys in ${d.name}`}>
          {d.entries.map((x, k) => (
            <li key={x.key}><button className={k === ei ? 'm16-on' : ''} aria-pressed={k === ei} onClick={() => { tour.setI(0); setPick(k); const o = firstOid(x.key) ?? firstOid(x.fields.map(f => f[1]).join(' ')); if (o) setOid(o); }}>
              <span className="mono">{x.key.length > 64 ? x.key.slice(0, 61) + '…' : x.key}</span></button></li>
          ))}
        </ul>
        <div className="m16-entry">
          <pre className="code m16-pre" aria-label="redis-cli command">{`$ redis-cli -n ${d.id} ${cmd}`}</pre>
          {isHash ? <RedisHash w={{ db: d.name as 'CONFIG_DB', key: e.key, fields: e.fields }} /> : <pre className="code m16-pre">{e.fields.map(([, v]) => v).join('\n')}</pre>}
          <dl className="kv"><dt>written by</dt><dd>{e.writer}</dd><dt>read by</dt><dd>{e.reader}</dd>
            {e.key.includes(d.sep) && !e.key.startsWith('ASIC_STATE') && <><dt>table</dt><dd>{e.key.split(d.sep)[0]}</dd><dt>key</dt><dd>{e.key.split(d.sep).slice(1).join(d.sep)}</dd></>}</dl>
          {e.note && <p className="small muted">{e.note}</p>}
        </div>
      </div>
      <h4 className="small">Decode an object id</h4>
      <LabInputs><OidDecoder value={oid} onChange={setOid} /></LabInputs>
    </LabFrame>
  );
}
