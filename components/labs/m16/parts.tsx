'use client';
// Small presentational pieces shared by the Module 16 labs.
import type { DbWrite, SaiCall } from '@/lib/viz/m16-trace';

const DB_KIND: Record<string, string> = { CONFIG_DB: 'cfg', APPL_DB: 'app', STATE_DB: 'state', ASIC_DB: 'asic', COUNTERS_DB: 'cnt' };
const DB_NUM: Record<string, number> = { CONFIG_DB: 4, APPL_DB: 0, STATE_DB: 6, ASIC_DB: 1, COUNTERS_DB: 2 };

/** A Redis hash: database badge, key, then field/value rows. */
export function RedisHash({ w, changed }: { w: DbWrite; changed?: boolean }) {
  return (
    <div className={`m16-hash ${changed ? 'm16-chg' : ''}`}>
      <div className="m16-hash-h">
        <span className={`m16-db m16-db-${DB_KIND[w.db] ?? 'cfg'}`}>{w.db} ({DB_NUM[w.db]})</span>
        <code className="m16-key">{w.key}</code>
      </div>
      <table className="m16-fv" aria-label={`fields of ${w.key}`}>
        <tbody>{w.fields.map(([f, v], k) => <tr key={k}><th className="mono">{f}</th><td className="mono">{v === '' ? '""' : v}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** A SAI API call with its attribute list. */
export function SaiCallView({ c }: { c: SaiCall }) {
  return (
    <div className="m16-sai">
      <div className="m16-sai-h"><span className="m16-fn mono">{c.fn}()</span>{c.oid && <span className="small muted">→ new VID <code>{c.oid}</code></span>}</div>
      <table className="m16-fv" aria-label={`attributes of ${c.fn}`}>
        <tbody>{c.attrs.map(([a, v], k) => <tr key={k}><th className="mono">{a}</th><td className="mono">{v}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export function Lines({ lines, label }: { lines: string[]; label: string }) {
  return <pre className="code m16-pre" aria-label={label}>{lines.join('\n')}</pre>;
}
