/**
 * Module 16 models (pure logic, no React):
 *  - MiniRedis: a tiny in-memory Redis with numbered databases, hashes, sets, PUBLISH and keyspace events.
 *  - producerSet / producerDel / consumerPops: the exact steps of swss-common's ProducerStateTable and
 *    ConsumerStateTable Lua scripts (src/sonic-swss-common/common/producerstatetable.cpp and
 *    consumer_state_table_pops.lua), so the lab can show which Redis commands a daemon really issues.
 *  - OID encode/decode and an allocator with the bit layout of sairedis virtual object ids
 *    (src/sonic-sairedis/lib/VirtualObjectIdManager.cpp).
 * Everything here is a teaching model: it has no persistence, no networking and no Lua.
 */

export type RValue = { t: 'hash'; h: Record<string, string> } | { t: 'set'; s: string[] };

export interface RedisCmd { db: number; args: string[]; result?: string }
export interface RedisEvent { db: number; channel: string; message: string }

/** Database numbers from database_config.json (dockers/docker-database/database_config.json.j2). */
export const DB = { APPL_DB: 0, ASIC_DB: 1, COUNTERS_DB: 2, LOGLEVEL_DB: 3, CONFIG_DB: 4, FLEX_COUNTER_DB: 5, STATE_DB: 6 } as const;
export const DB_NAME: Record<number, string> = { 0: 'APPL_DB', 1: 'ASIC_DB', 2: 'COUNTERS_DB', 3: 'LOGLEVEL_DB', 4: 'CONFIG_DB', 5: 'FLEX_COUNTER_DB', 6: 'STATE_DB' };
/** Separator between table name and key: '|' for CONFIG_DB and STATE_DB, ':' for the others. */
export const SEP: Record<number, string> = { 0: ':', 1: ':', 2: ':', 3: ':', 4: '|', 5: ':', 6: '|' };

export class MiniRedis {
  dbs = new Map<number, Map<string, RValue>>();
  log: RedisCmd[] = [];
  events: RedisEvent[] = [];
  /** like `notify-keyspace-events` in redis.conf: when on, writes publish __keyspace@<db>__:<key> */
  keyspaceEvents = true;

  private db(n: number) { let d = this.dbs.get(n); if (!d) { d = new Map(); this.dbs.set(n, d); } return d; }
  private ks(db: number, key: string, op: string) {
    if (this.keyspaceEvents) this.events.push({ db, channel: `__keyspace@${db}__:${key}`, message: op });
  }
  /** called after every command, once its effect is applied (used to snapshot the state) */
  onCmd?: (c: RedisCmd) => void;
  private rec(db: number, args: string[], result?: string) { const c = { db, args, result }; this.log.push(c); this.onCmd?.(c); }

  hset(db: number, key: string, field: string, value: string): number {
    const d = this.db(db); let v = d.get(key);
    if (v && v.t !== 'hash') throw new Error('WRONGTYPE');
    if (!v) { v = { t: 'hash', h: {} }; d.set(key, v); }
    const added = field in v.h ? 0 : 1;
    v.h[field] = value;
    this.rec(db, ['HSET', key, field, value], String(added)); this.ks(db, key, 'hset');
    return added;
  }
  hgetall(db: number, key: string, quiet = false): [string, string][] {
    const v = this.db(db).get(key);
    const r = v && v.t === 'hash' ? Object.entries(v.h) : [];
    if (!quiet) this.rec(db, ['HGETALL', key], r.length ? r.map(([f, x]) => `${f}=${x}`).join(' ') : '(empty)');
    return r;
  }
  del(db: number, key: string): number {
    const n = this.db(db).delete(key) ? 1 : 0;
    this.rec(db, ['DEL', key], String(n)); if (n) this.ks(db, key, 'del');
    return n;
  }
  sadd(db: number, key: string, member: string): number {
    const d = this.db(db); let v = d.get(key);
    if (v && v.t !== 'set') throw new Error('WRONGTYPE');
    if (!v) { v = { t: 'set', s: [] }; d.set(key, v); }
    const added = v.s.includes(member) ? 0 : 1;
    if (added) v.s.push(member);
    this.rec(db, ['SADD', key, member], String(added));
    return added;
  }
  srem(db: number, key: string, member: string): number {
    const v = this.db(db).get(key);
    if (!v || v.t !== 'set' || !v.s.includes(member)) { this.rec(db, ['SREM', key, member], '0'); return 0; }
    v.s = v.s.filter(m => m !== member); if (!v.s.length) this.db(db).delete(key);
    this.rec(db, ['SREM', key, member], '1');
    return 1;
  }
  /** SPOP key count (real Redis pops in random order; the model pops in insertion order so runs are repeatable). */
  spop(db: number, key: string, count: number): string[] {
    const v = this.db(db).get(key);
    const out = v && v.t === 'set' ? v.s.splice(0, count) : [];
    if (v && v.t === 'set' && !v.s.length) this.db(db).delete(key);
    this.rec(db, ['SPOP', key, String(count)], out.length ? out.join(' ') : '(empty)');
    return out;
  }
  publish(db: number, channel: string, message: string) {
    this.rec(db, ['PUBLISH', channel, message]);
    this.events.push({ db, channel, message });
  }
  keys(db: number): string[] { return [...this.db(db).keys()].sort(); }
  get(db: number, key: string): RValue | undefined { return this.db(db).get(key); }
}

/* ---------------- ProducerStateTable / ConsumerStateTable ---------------- */

/** Names a ProducerStateTable uses for table T in database db (see table.h: getKeySetName etc.). */
export function pstNames(db: number, table: string) {
  return {
    keySet: `${table}_KEY_SET`,
    delSet: `${table}_DEL_SET`,
    channel: `${table}_CHANNEL@${db}`,
    staging: (key: string) => `_${table}${SEP[db]}${key}`,
    final: (key: string) => `${table}${SEP[db]}${key}`,
  };
}

/** ProducerStateTable::set — the luaSet script plus its PUBLISH (non-buffered mode). */
export function producerSet(r: MiniRedis, db: number, table: string, key: string, fvs: [string, string][]) {
  const n = pstNames(db, table);
  const added = r.sadd(db, n.keySet, key);
  for (const [f, v] of fvs) r.hset(db, n.staging(key), f, v);
  if (added > 0) r.publish(db, n.channel, 'G');
}

/** ProducerStateTable::del — the luaDel script. */
export function producerDel(r: MiniRedis, db: number, table: string, key: string) {
  const n = pstNames(db, table);
  const added = r.sadd(db, n.keySet, key);
  r.sadd(db, n.delSet, key);
  r.del(db, n.staging(key));
  if (added > 0) r.publish(db, n.channel, 'G');
}

export interface KeyOpFv { key: string; op: 'SET' | 'DEL'; fvs: [string, string][] }

/** ConsumerStateTable::pops — consumer_state_table_pops.lua, then SET/DEL decided as in consumerstatetable.cpp. */
export function consumerPops(r: MiniRedis, db: number, table: string, popBatchSize = 128): KeyOpFv[] {
  const n = pstNames(db, table);
  const out: KeyOpFv[] = [];
  for (const key of r.spop(db, n.keySet, popBatchSize)) {
    if (r.srem(db, n.delSet, key) === 1) r.del(db, n.final(key));
    const fvs = r.hgetall(db, n.staging(key));
    for (const [f, v] of fvs) r.hset(db, n.final(key), f, v);
    r.del(db, n.staging(key));
    out.push({ key, op: fvs.length ? 'SET' : 'DEL', fvs });
  }
  return out;
}

/* ---------------- sairedis object ids ---------------- */

/** SAI object type numbers from SAI/inc/saitypes.h (SAI 1.16 in this tree). */
export const OBJ_TYPE: Record<string, number> = {
  PORT: 1, LAG: 2, VIRTUAL_ROUTER: 3, NEXT_HOP: 4, NEXT_HOP_GROUP: 5, ROUTER_INTERFACE: 6, ACL_TABLE: 7, ACL_ENTRY: 8,
  ACL_COUNTER: 9, ACL_TABLE_GROUP: 11, ACL_TABLE_GROUP_MEMBER: 12, HOSTIF: 13, SAMPLEPACKET: 15, HOSTIF_TRAP_GROUP: 17,
  POLICER: 18, QUEUE: 21, SWITCH: 33, HOSTIF_TRAP: 34, NEIGHBOR_ENTRY: 36, ROUTE_ENTRY: 37, VLAN: 38, VLAN_MEMBER: 39,
  BRIDGE: 57, BRIDGE_PORT: 58,
};
export const OBJ_TYPE_NAME: Record<number, string> = Object.fromEntries(Object.entries(OBJ_TYPE).map(([k, v]) => [v, k]));

export interface OidFields { switchIndex: number; objectType: number; globalContext: number; extensionsFlag: number; index: number }

/** bits 63..56 switch index, 55..48 object type, 47..40 global context, 39 extensions flag, 38..0 index. */
export function encodeOid(f: OidFields): bigint {
  return (BigInt(f.switchIndex & 0xff) << 56n) | (BigInt(f.objectType & 0xff) << 48n) | (BigInt(f.globalContext & 0xff) << 40n)
    | (BigInt(f.extensionsFlag & 1) << 39n) | (BigInt(f.index) & ((1n << 39n) - 1n));
}
export function decodeOid(oid: bigint): OidFields {
  return {
    switchIndex: Number((oid >> 56n) & 0xffn), objectType: Number((oid >> 48n) & 0xffn), globalContext: Number((oid >> 40n) & 0xffn),
    extensionsFlag: Number((oid >> 39n) & 1n), index: Number(oid & ((1n << 39n) - 1n)),
  };
}
/** sai_serialize_object_id style: "oid:0x" + lowercase hex without leading zeros. */
export const oidStr = (oid: bigint) => 'oid:0x' + oid.toString(16);
export function parseOid(s: string): bigint | null {
  const m = /^(?:oid:)?0x([0-9a-fA-F]{1,16})$/.exec(s.trim());
  return m ? BigInt('0x' + m[1]) : null;
}

/** The switch object id that appears in sairedis comments and route keys: oid:0x21000000000000. */
export const SWITCH_VID = encodeOid({ switchIndex: 0, objectType: OBJ_TYPE.SWITCH, globalContext: 0, extensionsFlag: 0, index: 0 });

/**
 * Model of sairedis VID allocation: one counter (VIDCOUNTER in real sairedis, shared by all types)
 * whose next value becomes the index field. Start values are examples.
 */
export class OidAllocator {
  constructor(private next = 1) {}
  alloc(type: keyof typeof OBJ_TYPE | string): bigint {
    const t = OBJ_TYPE[type]; if (t === undefined) throw new Error(`unknown object type ${type}`);
    return encodeOid({ switchIndex: 0, objectType: t, globalContext: 0, extensionsFlag: 0, index: this.next++ });
  }
}

/* ---------------- a scripted producer/consumer session (for the pub/sub lab) ---------------- */

export type PsOp = { kind: 'set'; key: string; fvs: [string, string][] } | { kind: 'del'; key: string } | { kind: 'pop' };
export interface KeyView { key: string; type: 'hash' | 'set'; body: string }
export interface PsStep { op: number; actor: 'producer' | 'consumer'; cmd: RedisCmd; state: KeyView[]; event?: RedisEvent; delivered?: KeyOpFv[] }

function view(r: MiniRedis, db: number): KeyView[] {
  return r.keys(db).map(k => {
    const v = r.get(db, k)!;
    return v.t === 'hash'
      ? { key: k, type: 'hash' as const, body: Object.entries(v.h).map(([f, x]) => `${f}=${x === '' ? '""' : x}`).join('  ') }
      : { key: k, type: 'set' as const, body: '{ ' + v.s.join(', ') + ' }' };
  });
}

/** Run producer/consumer operations on one APPL_DB table and record every Redis command with the state after it. */
export function runPubSub(table: string, ops: PsOp[]): PsStep[] {
  const r = new MiniRedis(); const db = DB.APPL_DB;
  const steps: PsStep[] = [];
  let op = 0, actor: PsStep['actor'] = 'producer';
  r.onCmd = c => {
    const ev = c.args[0] === 'PUBLISH' ? { db, channel: c.args[1], message: c.args[2] } : undefined;
    steps.push({ op, actor, cmd: c, state: view(r, db), event: ev });
  };
  ops.forEach((o, k) => {
    op = k;
    if (o.kind === 'set') { actor = 'producer'; producerSet(r, db, table, o.key, o.fvs); }
    else if (o.kind === 'del') { actor = 'producer'; producerDel(r, db, table, o.key); }
    else {
      actor = 'consumer';
      const got = consumerPops(r, db, table);
      if (steps.length) steps[steps.length - 1].delivered = got;
    }
  });
  return steps;
}
