'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, Val } from '../common';
import { useOpLab } from './useOpLab';
import { Cells, OpBar } from './kit';
import { newHash, traceHash, HashMode, HashOp, HashS, MAX_LOAD, Slot } from '@/lib/ds/hash';
import { newTrie, traceTrie, TrieOp } from '@/lib/ds/trie';
import { newBitset, traceBitset, BitsetOp, members, newBloom, traceBloom, BloomOp, BLOOM_FP_HINT } from '@/lib/ds/bitset';
import { treeLayout } from '@/lib/ds/layout';

const HASH_START = ['alice', 'bob', 'eth1'];

// ---------------------------------------------------------------- hash table
export function HashTableLab({ mode = 'chain' }: { mode?: HashMode }) {
  const init = useMemo(() => () => newHash(mode, HASH_START), [mode]);
  const L = useOpLab(init, traceHash,
    `${mode === 'chain' ? 'Separate chaining' : 'Linear probing'} with ${HASH_START.length} keys already inserted (${HASH_START.join(', ')}). "alice" and "eth1" both hash to index 0. Try inserting "port1" (also index 0) or "carol".`);
  const s = L.st.s;
  const run = (kind: HashOp['kind']) => (v: number | string) => L.run({ kind, key: String(v) });
  return (
    <LabFrame title={mode === 'chain' ? 'Hash table with separate chaining' : 'Hash table with open addressing (linear probing)'}
      objective={mode === 'chain'
        ? 'Hash a key character by character, find its bucket, and walk that bucket\'s linked list. Fill the table past load factor 0.75 to see it grow and rehash.'
        : 'Hash a key, then probe slot after slot until the key or an empty slot is found. Delete leaves a tombstone; fill past load factor 0.5 to see a rehash.'}>
      <OpBar text def="carol" ops={[['insert', run('insert')], ['search', run('search')], ['delete', run('delete')], ['reset', () => L.reset(), true]]} />
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      {s.calc && <HashCalc calc={s.calc} m={s.m} />}
      {s.old && <div className="ds-scroll"><Table s={{ ...s, m: s.old.m, chains: s.old.chains, slots: s.old.slots, at: undefined }} hl={[]} label={`old table (m = ${s.old.m})`} /></div>}
      <div className="ds-scroll"><Table s={s} hl={L.st.hl ?? []} label={`table (m = ${s.m})`} /></div>
      <div className="vals">
        <Val label="entries">{s.n}</Val><Val label="buckets m">{s.m}</Val>
        <Val label="load factor n / m">{(s.n / s.m).toFixed(2)} (max {MAX_LOAD[mode]})</Val>
        <Val label="key comparisons">{s.cmp}</Val>
      </div>
    </LabFrame>
  );
}

function HashCalc({ calc, m }: { calc: { key: string; i: number; h: number }; m: number }) {
  return (
    <div className="ds-row">
      <div className="ds-row-label small">h = h * 31 + c (uint32_t)</div>
      <div className="ds-cells">
        {calc.key.split('').map((c, k) => (
          <div key={k} className={`ds-cell ${k === calc.i - 1 ? 'hl' : ''} ${k >= calc.i ? 'dim' : ''}`}>
            <span className="ds-idx">{c.charCodeAt(0) & 0xff}</span><span className="ds-v mono">{c}</span>
          </div>
        ))}
      </div>
      <span className="small mono">h = {calc.h}{calc.i === calc.key.length && <> → index = {calc.h} % {m} = <b>{calc.h % m}</b></>}</span>
    </div>
  );
}

const slotText = (x: Slot) => (x === null ? null : 'k' in x ? x.k : 'DEL');

function Table({ s, hl, label }: { s: HashS; hl: number[]; label: string }) {
  if (s.mode === 'probe') return <Cells label={label} cells={s.slots.map(slotText)} hl={hl} />;
  return (
    <div className="ds-row">
      <div className="ds-row-label small">{label}</div>
      <div className="ds-chains" style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {s.chains.map((ch, b) => (
          <div key={b} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div className={`ds-slot ${hl.includes(b) ? 'hl' : ''}`} style={{ width: 52, flex: 'none', height: 30 }}><span className="mono small">[{b}]</span></div>
            {ch.map((k, j) => (
              <span key={j} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="muted" aria-hidden>→</span>
                <span className={`ds-slot mono ${s.at && s.at[0] === b && s.at[1] === j ? 'hl' : ''}`} style={{ height: 30 }}>{k}</span>
              </span>
            ))}
            <span className="muted small mono"><span aria-hidden>→ </span>NULL</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- trie
const TRIE_START = ['to', 'tea', 'ten', 'in', 'inn'];

export function TrieLab() {
  const L = useOpLab(() => newTrie(TRIE_START), traceTrie,
    `A trie holding ${TRIE_START.join(', ')}. Shared prefixes share nodes; filled nodes mark the end of a word. Try search "te" (a prefix, not a word) or insert "team".`);
  const s = L.st.s;
  const run = (kind: TrieOp['kind']) => (v: number | string) => L.run({ kind, word: String(v).toLowerCase().slice(0, 12) });
  const pos = useMemo(() => treeLayout(s.nodes.map(n => ({ id: n.id, parent: n.parent }))), [s.nodes]);
  const W = 46, H = 52, P = 16;
  const w = (Math.max(0, ...pos.map(p => p.x)) + 1) * W + P * 2, h = (Math.max(0, ...pos.map(p => p.y)) + 1) * H + P;
  const X = (id: number) => P + pos[id].x * W + W / 2, Y = (id: number) => P + pos[id].y * H + 4;
  const path = new Set(s.path);
  const hl = L.st.hl ?? [];
  return (
    <LabFrame title="Trie (prefix tree)" objective="Insert, search and list words by prefix. Each step follows one character edge; insert creates the nodes that are missing.">
      <OpBar text def="team" ops={[['insert', run('insert')], ['search', run('search')], ['words with prefix', run('prefix')], ['reset', () => L.reset(), true]]} />
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      {s.word && <div className="ds-cells" aria-label="Characters of the word">{s.word.split('').map((c, k) =>
        <div key={k} className={`ds-cell ${k === s.pos - 1 ? 'hl' : ''} ${k >= s.pos ? 'dim' : ''}`}><span className="ds-idx">{k}</span><span className="ds-v mono">{c}</span></div>)}</div>}
      <div className="ds-scroll">
        <svg className="ds-svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Trie with ${s.nodes.length} nodes`}>
          {s.nodes.map(n => n.parent !== null && (
            <g key={`e${n.id}`}>
              <line className={`edge ${path.has(n.id) && path.has(n.parent) ? 'on' : ''}`} x1={X(n.parent)} y1={Y(n.parent) + 13} x2={X(n.id)} y2={Y(n.id) - 13} />
            </g>
          ))}
          {s.nodes.map(n => (
            <g key={n.id} className={`node ${hl.includes(n.id) ? 'hl' : path.has(n.id) ? 'seen' : ''} ${n.end ? 'mark' : ''}`}>
              <title>{n.id === 0 ? 'root' : `"${s.nodes.length && wordPrefix(s.nodes, n.id)}"${n.end ? ' (end of word)' : ''}`}</title>
              <circle cx={X(n.id)} cy={Y(n.id)} r={13} />
              {n.end && <circle cx={X(n.id)} cy={Y(n.id)} r={9} style={{ fill: 'none' }} />}
              <text x={X(n.id)} y={Y(n.id) + 4} textAnchor="middle">{n.id === 0 ? '·' : n.ch}</text>
            </g>
          ))}
        </svg>
      </div>
      <div className="vals"><Val label="nodes">{s.nodes.length}</Val><Val label="words stored">{s.nodes.filter(n => n.end).length}</Val>
        {s.found.length > 0 && <Val label="found">{s.found.join(', ')}</Val>}</div>
    </LabFrame>
  );
}
const wordPrefix = (nodes: { parent: number | null; ch: string }[], id: number) => { let w = ''; for (let i: number | null = id; i !== null && nodes[i].parent !== null; i = nodes[i].parent) w = nodes[i].ch + w; return w; };

// ---------------------------------------------------------------- bitset and Bloom filter
export function BitsetLab({ mode = 'bitset' }: { mode?: 'bitset' | 'bloom' }) {
  return mode === 'bloom' ? <BloomLab /> : <BitsLab />;
}

function BitGrid({ bits, hl, label }: { bits: number[]; hl: number[]; label: string }) {
  return (
    <div className="ds-row">
      <div className="ds-row-label small">{label} = {'{'}{members(bits).join(', ')}{'}'}</div>
      <div className="ds-cells" style={{ gap: 8 }}>
        {Array.from({ length: bits.length / 8 }, (_, byte) => (
          <div key={byte} className="ds-cells" style={{ gap: 2, flexWrap: 'nowrap' }} role="group" aria-label={`bits ${byte * 8} to ${byte * 8 + 7}`}>
            {bits.slice(byte * 8, byte * 8 + 8).map((b, k) => {
              const i = byte * 8 + k;
              return <div key={i} className={`ds-cell ${hl.includes(i) ? 'hl' : ''} ${b ? 'ok' : 'empty'}`} style={{ minWidth: 30, height: 40, padding: 0 }}
                aria-label={`bit ${i}: ${b}`}><span className="ds-idx">{i}</span><span className="ds-v mono" style={{ fontSize: 13, marginTop: 8 }}>{b}</span></div>;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function BitsLab() {
  const L = useOpLab(() => newBitset([1, 3, 5, 40], [3, 4, 40, 63]), traceBitset,
    'Two sets stored as one uint64_t each: bit x is 1 exactly when x is a member. A = {1, 3, 5, 40}, B = {3, 4, 40, 63}.');
  const s = L.st.s;
  const [which, setWhich] = useState<'A' | 'B'>('A');
  const [target, setTarget] = useState<'A' | 'B'>('A');   // the set the running operation works on
  const one = (kind: 'set' | 'clear' | 'test') => (v: number | string) => { setTarget(which); L.run({ kind, x: Number(v), which }); };
  const hl = L.st.hl ?? [];
  return (
    <LabFrame title="Bitset: a set of small integers, one bit each" objective="Set, clear and test members with a shift and a mask, then combine whole sets at once with | and &.">
      <div className="lab-inputs">
        <span className="small">operate on</span>
        <div className="seg sm" role="group" aria-label="Set to change">
          {(['A', 'B'] as const).map(w => <button key={w} className={which === w ? 'on' : ''} aria-pressed={which === w} onClick={() => setWhich(w)}>{w}</button>)}
        </div>
      </div>
      <OpBar def="12" ops={[['set', one('set')], ['clear', one('clear')], ['test', one('test')],
        ['A | B', () => L.run({ kind: 'union' }), true], ['A & B', () => L.run({ kind: 'intersect' }), true], ['reset', () => L.reset(), true]]} />
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <div className="ds-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--s3)' }}>
        <BitGrid label="A" bits={s.A} hl={!s.rop && target === 'A' ? hl : s.rop ? hl : []} />
        <BitGrid label="B" bits={s.B} hl={!s.rop && target === 'B' ? hl : s.rop ? hl : []} />
        {s.R && <BitGrid label={`A ${s.rop} B`} bits={s.R} hl={hl} />}
      </div>
      <div className="vals"><Val label="|A| (popcount)">{members(s.A).length}</Val><Val label="|B| (popcount)">{members(s.B).length}</Val><Val label="memory">8 bytes per 64 members</Val></div>
    </LabFrame>
  );
}

function BloomLab() {
  const L = useOpLab(() => newBloom(), traceBloom, 'm = 32 bits, k = 3 hash functions.');
  const s = L.st.s;
  const run = (kind: BloomOp['kind']) => (v: number | string) => L.run({ kind, key: String(v).toLowerCase().slice(0, 16) });
  return (
    <LabFrame title="Bloom filter" objective="Insert words by setting k bits each; query by checking those bits. A 0 bit proves absence; all 1s only means possibly present.">
      <OpBar text def="dog" ops={[['insert', run('insert')], ['query', run('query')], ['reset', () => L.reset(), true]]} />
      <p className="small muted" style={{ margin: 0 }}>Inserted: {s.words.join(', ')}. Query one of them, then a word you never inserted, such as "horse". To see a false positive, query "{BLOOM_FP_HINT}".</p>
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      {s.pos && <div className="small mono">"{s.key}" → positions {s.pos.join(', ')}</div>}
      <div className="ds-scroll"><Cells cells={s.bits} hl={L.st.hl ?? []} /></div>
      <div className="vals"><Val label="bits set">{s.bits.filter(Boolean).length} / {s.bits.length}</Val><Val label="words inserted">{s.words.length}</Val>
        <Val label="approx. false-positive rate">{(Math.pow(s.bits.filter(Boolean).length / s.bits.length, 3) * 100).toFixed(1)}%</Val></div>
    </LabFrame>
  );
}
