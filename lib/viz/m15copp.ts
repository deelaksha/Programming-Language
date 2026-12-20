// Module 15: control-plane policing (CoPP) over time, one tick = 1 second.
// Each trap group has a packets-per-second token bucket (sr_tcm, CIR/CBS). What passes the policers goes to
// one CPU queue; the CPU (kernel + daemons) handles at most `cpuPps` packets per second, and when more
// arrive, every class loses the same fraction (a single FIFO, no backlog). All rates are example values;
// the CIR/CBS defaults copy SONiC's copp_cfg.j2 groups (ARP 600, BGP 6000, LLDP 100 pps).

export interface CoppClass { name: string; group: string; pps: number; cir: number; cbs: number; attackFrom?: number; attackTo?: number; attackPps?: number }
export interface CoppTick {
  t: number;
  rows: { name: string; offered: number; policed: number; admitted: number; delivered: number; tokensBefore: number; tokensAfter: number }[];
  cpuIn: number; cpuDrop: number; note: string;
}

export const COPP_CLASSES: CoppClass[] = [
  { name: 'ARP', group: 'queue4_group2', pps: 20, cir: 600, cbs: 600, attackFrom: 3, attackTo: 7, attackPps: 20000 },
  { name: 'BGP', group: 'queue4_group1', pps: 200, cir: 6000, cbs: 6000 },
  { name: 'LLDP', group: 'queue4_group3', pps: 1, cir: 100, cbs: 100 },
];

export function offeredAt(c: CoppClass, t: number) {
  return c.attackPps !== undefined && c.attackFrom !== undefined && c.attackTo !== undefined && t >= c.attackFrom && t <= c.attackTo ? c.attackPps : c.pps;
}

export function traceCopp(classes: CoppClass[], opts: { copp: boolean; cpuPps: number; seconds: number }): CoppTick[] {
  const tokens = classes.map(c => c.cbs);          // buckets start full
  const out: CoppTick[] = [];
  for (let t = 1; t <= opts.seconds; t++) {
    const rows = classes.map((c, i) => {
      const offered = offeredAt(c, t);
      const before = opts.copp ? Math.min(c.cbs, tokens[i] + (t > 1 ? c.cir : 0)) : Infinity;
      const admitted = opts.copp ? Math.min(offered, Math.floor(before)) : offered;
      if (opts.copp) tokens[i] = before - admitted;
      return { name: c.name, offered, policed: offered - admitted, admitted, delivered: 0, tokensBefore: before, tokensAfter: opts.copp ? tokens[i] : Infinity };
    });
    const cpuIn = rows.reduce((s, r) => s + r.admitted, 0);
    const frac = cpuIn > opts.cpuPps ? opts.cpuPps / cpuIn : 1;
    for (const r of rows) r.delivered = Math.floor(r.admitted * frac);
    const cpuDrop = cpuIn - rows.reduce((s, r) => s + r.delivered, 0);
    const bgp = rows.find(r => r.name === 'BGP');
    const lossPct = bgp && bgp.offered ? Math.round(100 * (bgp.offered - bgp.delivered) / bgp.offered) : 0;
    const note = !opts.copp
      ? cpuIn > opts.cpuPps
        ? `No CoPP: all ${cpuIn} packets/s go to the CPU, which handles ${opts.cpuPps}/s. Every class loses the same share, so BGP loses ${lossPct}% of its packets. Keepalives and updates from neighbours are lost with the flood.`
        : `No CoPP, but the load (${cpuIn} packets/s) is under the CPU's ${opts.cpuPps}/s: nothing is lost yet.`
      : rows.some(r => r.policed > 0)
        ? `CoPP on: ${rows.filter(r => r.policed > 0).map(r => `${r.name} offers ${r.offered}/s but its bucket allows ${r.admitted}, so ${r.policed} are dropped in the ASIC`).join('; ')}. The CPU receives ${cpuIn}/s${cpuIn > opts.cpuPps ? `, still above ${opts.cpuPps}/s: BGP loses ${lossPct}%` : `, within its ${opts.cpuPps}/s: BGP loses ${lossPct}%`}.`
        : `CoPP on: every class is under its CIR. The CPU receives ${cpuIn}/s.`;
    out.push({ t, rows, cpuIn, cpuDrop, note });
  }
  return out;
}
