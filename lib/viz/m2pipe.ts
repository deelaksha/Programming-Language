// Module 2 pipeline lab: the classic in-order 5-stage pipeline (IF ID EX MEM WB) running a tiny
// RISC-style program, with data hazards (stalls, forwarding) and branch prediction.
// A teaching model with these stated simplifications:
//  - one instruction per stage per cycle; the register file is written in the first half of WB
//    and read in the second half of ID;
//  - branches are resolved in EX, so a misprediction flushes the 2 younger instructions;
//  - a branch predicted taken is assumed to find its target in the same cycle (a branch target buffer).
// Real x86-64 and ARM64 cores are far deeper, issue several instructions per cycle and execute out of order.

export type Op = 'li' | 'add' | 'addi' | 'lw' | 'sw' | 'bne';
export interface Instr { op: Op; rd?: number; rs?: number; rt?: number; imm?: number; target?: number; text: string }
export type Predictor = 'static' | '1bit' | '2bit';
export interface PipeOpts { pipelined: boolean; forwarding: boolean; predictor: Predictor }

export const STAGES = ['IF', 'ID', 'EX', 'MEM', 'WB'] as const;
export type Cell = typeof STAGES[number] | 'stall' | 'flush';

export interface Row { label: string; pc: number; wrongPath: boolean; cells: Record<number, Cell> }
export interface PipeEvent { cycle: number; text: string; kind: 'stall' | 'forward' | 'predict' | 'resolve' | 'flush' | 'info' }
export interface PipeResult { rows: Row[]; cycles: number; instructions: number; events: PipeEvent[]; mispredicts: number; stalls: number }

const I = (op: Op, f: Partial<Instr>, text: string): Instr => ({ op, ...f, text });

export const PROGRAMS: Record<string, { name: string; code: Instr[]; about: string }> = {
  independent: {
    name: 'Independent instructions', about: 'No instruction uses a result of another: one instruction finishes every cycle once the pipeline is full.',
    code: [I('li', { rd: 1, imm: 1 }, 'li   r1, 1'), I('li', { rd: 2, imm: 2 }, 'li   r2, 2'), I('li', { rd: 3, imm: 3 }, 'li   r3, 3'),
      I('li', { rd: 4, imm: 4 }, 'li   r4, 4'), I('li', { rd: 5, imm: 5 }, 'li   r5, 5')],
  },
  chain: {
    name: 'Dependent chain (RAW)', about: 'Each add needs the result of the instruction just before it: a read-after-write data hazard.',
    code: [I('li', { rd: 1, imm: 5 }, 'li   r1, 5'), I('add', { rd: 2, rs: 1, rt: 1 }, 'add  r2, r1, r1'), I('add', { rd: 3, rs: 2, rt: 1 }, 'add  r3, r2, r1'),
      I('add', { rd: 4, rs: 3, rt: 2 }, 'add  r4, r3, r2')],
  },
  loaduse: {
    name: 'Load-use hazard', about: 'A load result only exists after the MEM stage, so even with forwarding the next instruction must wait one cycle.',
    code: [I('lw', { rd: 1, rs: 0, imm: 0 }, 'lw   r1, 0(r0)'), I('add', { rd: 2, rs: 1, rt: 1 }, 'add  r2, r1, r1'),
      I('sw', { rs: 0, rt: 2, imm: 4 }, 'sw   r2, 4(r0)'), I('addi', { rd: 3, rs: 3, imm: 1 }, 'addi r3, r3, 1')],
  },
  loop: {
    name: 'Loop with a branch', about: 'The bne at the bottom of the loop is taken every time except the last. Watch what each predictor guesses.',
    code: [I('li', { rd: 1, imm: 0 }, 'li   r1, 0'), I('li', { rd: 2, imm: 4 }, 'li   r2, N'), I('addi', { rd: 1, rs: 1, imm: 1 }, 'L: addi r1, r1, 1'),
      I('bne', { rs: 1, rt: 2, target: 2 }, 'bne  r1, r2, L'), I('add', { rd: 3, rs: 1, rt: 1 }, 'add  r3, r1, r1')],
  },
};

export interface Dyn { pc: number; ins: Instr; taken?: boolean }

/** Run the program functionally to get the dynamic instruction stream. */
export function trace(code: Instr[], loopN = 4): Dyn[] {
  const r = new Array(8).fill(0);
  const mem: Record<number, number> = { 0: 7 };      // example memory contents
  const out: Dyn[] = [];
  let pc = 0;
  while (pc < code.length && out.length < 60) {
    const ins = code[pc];
    let next = pc + 1, taken: boolean | undefined;
    switch (ins.op) {
      case 'li': r[ins.rd!] = ins.text.endsWith('N') ? loopN : ins.imm!; break;
      case 'add': r[ins.rd!] = r[ins.rs!] + r[ins.rt!]; break;
      case 'addi': r[ins.rd!] = r[ins.rs!] + ins.imm!; break;
      case 'lw': r[ins.rd!] = mem[r[ins.rs!] + ins.imm!] ?? 0; break;
      case 'sw': mem[r[ins.rs!] + ins.imm!] = r[ins.rt!]; break;
      case 'bne': taken = r[ins.rs!] !== r[ins.rt!]; if (taken) next = ins.target!; break;
    }
    r[0] = 0;
    out.push({ pc, ins, taken });
    pc = next;
  }
  return out;
}

const sources = (x: Instr) => [x.rs, x.op === 'add' || x.op === 'sw' || x.op === 'bne' ? x.rt : undefined]
  .filter((v): v is number => v !== undefined && v !== 0);
const dest = (x: Instr) => (x.op === 'sw' || x.op === 'bne' ? undefined : x.rd);

export function schedule(dyn: Dyn[], o: PipeOpts): PipeResult {
  const rows: Row[] = [];
  const events: PipeEvent[] = [];
  let mispredicts = 0, stalls = 0;
  const done: { IF: number; ID: number; EX: number; MEM: number; WB: number }[] = [];
  const counters: Record<number, number> = {};          // predictor state per branch pc
  let redirect = 0;                                      // earliest fetch after a misprediction
  for (let k = 0; k < dyn.length; k++) {
    const { ins, pc } = dyn[k];
    const p = done[k - 1];
    let IF: number, ID: number, EX: number;
    if (!o.pipelined) {
      IF = p ? p.WB + 1 : 1; ID = IF + 1; EX = ID + 1;
    } else {
      IF = Math.max(p ? p.IF + 1 : 1, p ? p.ID : 1, redirect);
      ID = Math.max(IF + 1, p ? p.EX : 0);
      EX = Math.max(ID + 1, p ? p.MEM : 0);
      // data hazards: wait for each source register's newest producer
      for (const s of sources(ins)) {
        let j = k - 1;
        while (j >= 0 && dest(dyn[j].ins) !== s) j--;
        if (j < 0) continue;
        const pj = done[j], prod = dyn[j].ins;
        const ready = o.forwarding ? (prod.op === 'lw' ? pj.MEM + 1 : pj.EX + 1) : pj.WB + 1;
        if (ready > EX) {
          for (let c = EX; c < ready; c++) events.push({ cycle: c, kind: 'stall', text: `“${ins.text.trim()}” waits in ID: r${s} comes from “${prod.text.trim()}”, ${o.forwarding ? (prod.op === 'lw' ? 'a load, whose value exists only after its MEM stage' : 'still being computed') : `which writes it in WB (cycle ${pj.WB}); without forwarding it must be read from the register file`}.` });
          stalls += ready - EX;
          EX = ready;
        }
        if (o.forwarding && EX <= pj.WB) {
          const from = EX === pj.MEM ? 'EX/MEM' : 'MEM/WB';
          events.push({ cycle: EX, kind: 'forward', text: `Forwarding: r${s} goes straight from the ${from} pipeline register of “${prod.text.trim()}” into the ALU input of “${ins.text.trim()}”, without waiting for WB.` });
        }
      }
    }
    const MEM = EX + 1, WB = MEM + 1;
    const cells: Record<number, Cell> = {};
    cells[IF] = 'IF';
    for (let c = IF + 1; c < ID; c++) cells[c] = 'stall';
    cells[ID] = 'ID';
    for (let c = ID + 1; c < EX; c++) cells[c] = 'stall';
    cells[EX] = 'EX'; cells[MEM] = 'MEM'; cells[WB] = 'WB';
    rows.push({ label: ins.text, pc, wrongPath: false, cells });
    done.push({ IF, ID, EX, MEM, WB });

    if (ins.op === 'bne') {
      let pred: boolean;
      const st = counters[pc] ?? (o.predictor === '2bit' ? 1 : 0);
      if (o.predictor === 'static' || !o.pipelined) pred = false;
      else if (o.predictor === '1bit') pred = st === 1;
      else pred = st >= 2;
      const taken = !!dyn[k].taken;
      if (o.pipelined) {
        const stName = o.predictor === '2bit' ? ` (counter ${st})` : o.predictor === '1bit' ? ` (last outcome: ${st ? 'taken' : 'not taken'})` : '';
        events.push({ cycle: IF, kind: 'predict', text: `“${ins.text.trim()}” fetched. Predictor${stName} guesses ${pred ? 'TAKEN: fetch continues at L' : 'NOT TAKEN: fetch continues with the next instruction'}.` });
        if (pred !== taken) {
          mispredicts++;
          // wrong-path instructions fetched behind the branch until it resolves in EX
          // wrong-path instructions: the first is fetched right after the branch and reaches ID when the
          // branch reaches EX; the second is fetched in the branch's EX cycle. Both are flushed.
          const wrong = wrongPathText(dyn, k, pred);
          const n = 2;
          [IF + 1, EX].forEach((wIF, w) => {
            const wc: Record<number, Cell> = {};
            wc[wIF] = 'IF';
            if (w === 0) { for (let c = wIF + 1; c < EX; c++) wc[c] = 'stall'; wc[EX] = 'ID'; }
            wc[EX + 1] = 'flush';
            rows.push({ label: (wrong[w] ?? '(next instruction)') + '  ✗', pc: -1, wrongPath: true, cells: wc });
          });
          events.push({ cycle: EX, kind: 'resolve', text: `“${ins.text.trim()}” resolves in EX: actually ${taken ? 'TAKEN' : 'NOT TAKEN'}. MISPREDICTED: the ${n} younger wrong-path instruction(s) are flushed and fetch restarts next cycle at the ${taken ? 'branch target' : 'fall-through instruction'}.` });
          events.push({ cycle: EX + 1, kind: 'flush', text: `Flushed instructions become bubbles: ${n} cycle(s) of work thrown away.` });
          redirect = EX + 1;
        } else {
          events.push({ cycle: EX, kind: 'resolve', text: `“${ins.text.trim()}” resolves in EX: ${taken ? 'TAKEN' : 'NOT TAKEN'}, as predicted. No cycles lost.` });
        }
      }
      if (o.predictor === '1bit') counters[pc] = taken ? 1 : 0;
      else if (o.predictor === '2bit') counters[pc] = taken ? Math.min(3, st + 1) : Math.max(0, st - 1);
    }
  }
  const cycles = Math.max(0, ...done.map(d => d.WB));
  return { rows, cycles, instructions: dyn.length, events, mispredicts, stalls };
}

/** Text of the instructions on the predicted (wrong) path after branch k. */
function wrongPathText(dyn: Dyn[], k: number, pred: boolean): string[] {
  // The program text is not in Dyn order on the wrong path; rebuild it from the static code if possible.
  const prog = Object.values(PROGRAMS).find(p => p.code.includes(dyn[k].ins))?.code;
  if (!prog) return [];
  const start = pred ? dyn[k].ins.target! : dyn[k].pc + 1;
  return [prog[start]?.text, prog[start + 1]?.text].map(t => t ?? '(past the end)');
}

/** What every row is doing in one cycle, for the step note. */
export function cycleSummary(r: PipeResult, c: number): string {
  const busy = r.rows.filter(x => x.cells[c]).map(x => `${x.cells[c]}: ${x.label.replace('  ✗', ' (wrong path)').trim()}`);
  return busy.length ? busy.join(' · ') : 'Pipeline empty.';
}
