import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 2, status: 'ready' });

// m2-latches split into three one-idea parts, each built around the parent's m2-clock lab.
// The C programs are optional extras: the learner has not met C yet, and each note says so.
export const m2LatchesParts: Lesson[] = [
  L({
    id: 'm2-latches.1', title: 'Latch',
    summary: 'Feedback lets two gates hold one bit. The SR latch stores it; the D latch follows its input while enabled and holds it when not.',
    prerequisites: ['m2-muxdec'],
    intro: [
      'Every circuit so far is **combinational logic**: its output depends only on its inputs right now. Take the inputs away and the answer is gone. A computer also needs **memory**: circuits whose output depends on what happened before. That is **sequential logic**.',
      'The trick is **feedback**: wire a gate’s output back to an input. Two NOR gates, each feeding the other, form an **SR latch** (set/reset). Pulse S = 1 and the output Q becomes 1. When S drops back to 0, Q stays 1, because each gate holds the other in place. Pulse R = 1 and Q becomes 0 and stays there. **The loop stores one bit.**',
      'A **D latch** is easier to use. It has a data input **D** and an enable input, often the **clock**: a signal that switches steadily between 0 and 1. While the enable is 1 the latch is **transparent**, like an open window: Q follows D. When the enable drops to 0, Q freezes at the last value of D.',
    ],
    terms: [
      { term: 'Combinational logic', meaning: 'Output depends only on the current inputs (gates, adders, muxes).' },
      { term: 'Sequential logic', meaning: 'Output also depends on stored state (latches, flip-flops, registers).' },
      { term: 'Feedback', meaning: 'Feeding a circuit’s output back into its input, which lets it hold a value.' },
      { term: 'SR latch', meaning: 'Two cross-coupled NOR (or NAND) gates with Set and Reset inputs; stores one bit.' },
      { term: 'D latch', meaning: 'Q follows D while the enable is 1 (transparent) and holds while it is 0.' },
      { term: 'Clock (CLK)', meaning: 'A signal that switches between 0 and 1 at a steady rate.' },
      { term: 'Transparent', meaning: 'A latch whose enable is 1: its output follows its input.' },
    ],
    lab: { id: 'm2-clock', props: { preset: 'glitch while HIGH', setup: 0, hold: 0 }, caption: 'Watch only the CLK, D and latch rows for now. Step through time: while CLK is HIGH the latch output copies every change of D; while CLK is LOW it holds the last value.' },
    program: {
      code: `#include <stdio.h>\n\nint nor2(int a, int b) { return !(a | b); }\n\nint main(void) {\n    // SR latch: two cross-coupled NOR gates\n    int q = 0, qn = 1;\n    int s_in[4] = {1, 0, 0, 0};   // set, hold, reset, hold\n    int r_in[4] = {0, 0, 1, 0};\n    for (int t = 0; t < 4; t++) {\n        for (int k = 0; k < 3; k++) {     // feedback: recompute until settled\n            q = nor2(r_in[t], qn);\n            qn = nor2(s_in[t], q);\n        }\n        printf("S=%d R=%d -> Q=%d\\n", s_in[t], r_in[t], q);\n    }\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: it models the two NOR gates of an SR latch and recomputes them a few times so the feedback loop settles. Watch the second and fourth lines: S = R = 0 in both, yet Q is 1 the first time and 0 the second. The latch remembers which input was pulsed last.',
    },
    internals: [
      '**SR latch.** With NOR gates: S = 1, R = 0 sets Q = 1; S = 0, R = 1 resets Q = 0; S = R = 0 holds the stored bit. S = R = 1 forces both outputs to 0, and if both inputs then drop to 0 at the same time the latch may land in either state. That combination is avoided.',
      '**D latch.** It is an SR latch with two AND gates in front: S = D · EN and R = D̄ · EN. With EN = 0 both are 0 (hold). With EN = 1, D = 1 sets and D = 0 resets. S and R can never both be 1, so the problem combination cannot happen.',
      '**Weakness.** While it is transparent, every glitch (a brief, unwanted change) on D passes straight through to Q and on to whatever Q drives.',
    ],
    experiments: [
      'Example 1: SR latch with Q = 0. Pulse S = 1 (R = 0), then return S to 0. Q becomes 1 and stays 1: the feedback loop now holds 1.',
      'Example 2: D latch with EN = 1 while D goes 0 → 1 → 0. Q follows: 0 → 1 → 0. The latch is transparent.',
      'Example 3: D latch with EN = 0 while D goes 0 → 1 → 0. Q does not move: it keeps whatever it held when EN fell to 0.',
      'In the lab, find a time slot where CLK is HIGH and D changes. What does the latch row do in the same slot?',
    ],
    debug: {
      brief: 'A student’s D latch is meant to hold its value overnight, but it keeps changing whenever D changes. Their diagram ties the enable input permanently to 1.',
      hint: 'What does a D latch do while its enable is 1?',
      rootCause: 'With EN stuck at 1 the latch is always transparent, so Q follows D all the time and never holds anything.',
      fix: 'Drive EN with a control signal: set it to 1 only while the new value should be loaded, then 0 to hold.',
    },
    quiz: [
      { q: 'A D latch has EN = 1 and D changes 0 → 1 → 0. What does Q do?', options: ['Follows D: 0 → 1 → 0', 'Stays at its old value', 'Changes only once', 'Becomes undefined'], answer: 0, explain: 'With enable high, a latch is transparent.' },
      { q: 'An SR latch made of NOR gates holds Q = 1. Then S = 0 and R = 0. What is Q?', options: ['1', '0', 'It toggles', 'Unknown'], answer: 0, explain: 'S = R = 0 means hold: the feedback loop keeps the stored bit.' },
      { q: 'What makes a latch able to store a bit?', options: ['Feedback: its output is fed back into its own inputs', 'A capacitor inside each gate', 'A very fast clock', 'An enable input that is always 1'], answer: 0, explain: 'The cross-coupled gates keep each other in place after the input pulse ends.' },
    ],
    practical: { task: 'A D latch holds Q = 0. EN goes to 1 while D = 1, then EN goes back to 0, then D changes to 0. What is Q now? (0 or 1)', accept: ['1'], hint: 'Q freezes at the value D had when EN fell to 0.', explain: 'While EN was 1, Q followed D to 1. After EN fell, Q held 1 and ignored the later change of D.' },
  }),

  L({
    id: 'm2-latches.2', title: 'Flip-flop',
    summary: 'A D flip-flop copies D to Q only at the rising edge of the clock. The rest of the time it ignores D.',
    prerequisites: ['m2-latches.1'],
    intro: [
      'The D latch lets glitches through while it is transparent. A **D flip-flop** fixes that. It is a camera shutter: it copies D to Q at one instant only, when the clock goes from 0 to 1. That instant is the **rising edge**. The rest of the time D is ignored.',
      'Reacting to the moment a signal changes is **edge-triggered**. A latch is **level-sensitive**: it reacts the whole time its enable is 1. **Latch: follows while enabled. Flip-flop: captures at the edge.**',
      'Inside, a D flip-flop is two D latches in a row: **master** and **slave** (a **master-slave** pair). The master is transparent while the clock is 0, the slave while it is 1. They are never transparent together, so a value can only pass from D to Q at the instant the clock rises.',
    ],
    terms: [
      { term: 'D flip-flop', meaning: 'Copies D to Q only on a clock edge (usually the rising edge).' },
      { term: 'Rising edge', meaning: 'The moment the clock goes from 0 to 1.' },
      { term: 'Edge-triggered', meaning: 'Reacting to the moment a signal changes, not to its level.' },
      { term: 'Level-sensitive', meaning: 'Reacting for as long as a signal is at a level (a latch while EN = 1).' },
      { term: 'Master-slave', meaning: 'Two latches in a row with opposite enables; the usual way to build a flip-flop.' },
    ],
    lab: { id: 'm2-clock', props: { preset: 'glitch while HIGH', setup: 0, hold: 0 }, caption: 'Compare the latch row with the flip-flop row. The flip-flop changes only at the ▲ rising edges, taking the value D has at that instant; the glitches on D while CLK is HIGH never reach it.' },
    program: {
      code: `#include <stdio.h>\n\nint main(void) {\n    // D latch vs D flip-flop, sampled at 8 moments\n    int clk[8] = {0, 1, 1, 0, 0, 1, 1, 0};\n    int d[8]   = {1, 1, 0, 0, 1, 0, 1, 0};\n    int latch = 0, ff = 0, prev = 0;\n    for (int t = 0; t < 8; t++) {\n        if (clk[t] == 1) latch = d[t];              // transparent while clock is HIGH\n        if (clk[t] == 1 && prev == 0) ff = d[t];    // copies D only on the rising edge\n        prev = clk[t];\n        printf("t=%d clk=%d D=%d | latch Q=%d | flip-flop Q=%d\\n", t, clk[t], d[t], latch, ff);\n    }\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: it samples a clock at 8 moments. The latch copies D at every moment the clock is 1; the flip-flop copies D only when the clock has just gone from 0 to 1 (t = 1 and t = 5). Compare t = 2 and t = 6: D changes, the latch follows, the flip-flop does not.',
    },
    internals: [
      '**CLK = 0.** The master is transparent and tracks D; the slave holds Q.',
      '**Rising edge.** The master closes, keeping the value D had at that instant. The slave opens and passes it to Q.',
      '**CLK = 1.** The master is closed, so changes on D cannot reach Q. D must be steady for a short time before and after the edge (the setup and hold times) for a reliable capture. The next lesson, on clock signals, covers these timing rules.',
      '**Cost (optional).** Flip-flops are larger than latches, typically around 20 transistors in CMOS. Their edge behaviour makes timing much easier to reason about, so almost all registers in a processor are built from them.',
    ],
    experiments: [
      'Example 1: D = 1 just before a rising edge, then D falls to 0 shortly after it. The flip-flop captured 1 at the edge, so Q stays 1 until the next rising edge.',
      'Example 2: CLK stays at 1 for a long time while D wiggles 0 → 1 → 0 → 1. A latch output wiggles with it. A flip-flop output does not change at all: there is no rising edge.',
      'Example 3: three rising edges with D = 1, 1, 0 at those instants. The flip-flop output after each edge is 1, 1, 0, whatever D did between the edges.',
      'In the lab, use the slot buttons to draw a D pattern for which the flip-flop output never changes but the latch output does.',
    ],
    debug: {
      brief: 'A counter should go up by 1 once per clock cycle. Over two clock cycles it went up by 5. The designer built it so that it adds 1 whenever the clock is 1, and the circuit checks the clock several times while it is HIGH.',
      hint: 'Does the counter react to the clock’s level or to its rising edge?',
      rootCause: 'The update is level-sensitive, like a transparent latch: it fires again and again while the clock is HIGH, not once per cycle.',
      fix: 'Make it edge-triggered: store the count in flip-flops so it updates only at each rising edge. Two cycles then give exactly +2.',
    },
    quiz: [
      { q: 'A rising-edge D flip-flop: D = 1 just before the edge, then D falls to 0 right after the edge (after the hold time). What is Q until the next edge?', options: ['1', '0', 'It toggles', 'Unknown'], answer: 0, explain: 'The flip-flop captured 1 at the edge and ignores D until the next rising edge.' },
      { q: 'Which element changes its output only at a clock edge?', options: ['A D flip-flop', 'A D latch', 'An SR latch', 'A NOR gate'], answer: 0, explain: 'A flip-flop is edge-triggered; latches are level-sensitive.' },
      { q: 'A master-slave flip-flop is built from…', options: ['Two latches that are never transparent at the same time', 'Two NOR gates only', 'A multiplexer and a decoder', 'One latch with its enable tied to 1'], answer: 0, explain: 'The master is open while CLK = 0, the slave while CLK = 1.' },
    ],
    practical: { task: 'Which element changes its output only on a clock edge: latch or flip-flop?', accept: ['flip-flop', 'flipflop', 'flip flop', 'a flip-flop', 'd flip-flop'], hint: 'The other one is transparent while enabled.', explain: 'A flip-flop is edge-triggered; a latch is level-sensitive.' },
  }),

  L({
    id: 'm2-latches.3', title: 'Register',
    summary: 'A register is a row of flip-flops on one clock. The whole multi-bit value is captured at the same rising edge.',
    prerequisites: ['m2-latches.2'],
    intro: [
      'One flip-flop stores one bit. Put several side by side on the same clock and you have a **register**: a storage slot for a multi-bit value. At each rising edge every flip-flop captures its own D at the same instant, so the whole value loads at once.',
      'A 64-bit register is 64 flip-flops sharing a clock. The processor registers that later lessons name, such as RAX and RIP, are exactly this at the circuit level: banks of flip-flops.',
      'A register usually keeps its value and loads a new one only sometimes. A **write enable** (WE) input decides: **WE = 1 loads at the next edge; WE = 0 keeps the old value**, even though the clock keeps ticking.',
      'Many registers together, with a decoder to pick the one to write and muxes to pick the ones to read, form a **register file**. At power-on a **reset** signal forces them to known values.',
    ],
    terms: [
      { term: 'Register', meaning: 'A group of flip-flops sharing a clock, storing a multi-bit value.' },
      { term: 'Write enable (WE)', meaning: 'Input that decides whether the register loads a new value at the next edge or keeps the old one.' },
      { term: 'Register file', meaning: 'An array of registers with a decoder to choose which one is written and muxes to choose which ones are read.' },
      { term: 'Reset', meaning: 'A signal that forces registers to known values, for example at power-on.' },
    ],
    lab: { id: 'm2-clock', props: { preset: 'glitch while HIGH', setup: 0, hold: 0 }, caption: 'Think of the flip-flop row as one bit of a register; every other bit has its own D but shares this same CLK. Step to each ▲ rising edge: that is the only moment any bit of the register can change.' },
    program: {
      code: `#include <stdio.h>\n\nint main(void) {\n    // A 4-bit register: four flip-flops sharing one clock, with a write enable\n    int q[4] = {0, 0, 0, 0};                     // stored bits, q[3] is the top bit\n    int d[3][4] = {{1, 0, 1, 1}, {0, 1, 1, 0}, {1, 1, 1, 1}};   // D at three edges\n    int we[3] = {1, 0, 1};                       // write enable at each edge\n    for (int e = 0; e < 3; e++) {\n        for (int b = 0; b < 4; b++) {\n            q[b] = we[e] ? d[e][b] : q[b];       // the mux in front of each flip-flop\n        }\n        printf("edge %d: WE=%d D=%d%d%d%d -> Q=%d%d%d%d\\n", e + 1, we[e],\n               d[e][3], d[e][2], d[e][1], d[e][0], q[3], q[2], q[1], q[0]);\n    }\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: it models a 4-bit register at three rising edges, printing the bits top bit first. At edge 1 all four bits load 1101 together. At edge 2 WE = 0, so Q stays 1101 although D is 0110. At edge 3 WE = 1 again and Q becomes 1111.',
    },
    internals: [
      '**Write enable.** WE is a 2-to-1 mux in front of each flip-flop. WE = 1 passes the new D; WE = 0 feeds the flip-flop’s own Q back in, so each edge re-captures the old value.',
      '**Register file.** It combines the earlier lessons: a decoder turns the number of the register to write into a one-hot set of write enables, and a wide mux per read port selects which register’s bits come out.',
      '**Power-on.** Flip-flops start in an unknown state. That is why hardware has a **reset** signal that forces important registers to known values before anything runs.',
      '**Scale (optional).** Flip-flops are fast but large, so they are used for registers. Large memories use denser cells: SRAM (typically 6 transistors per bit) and DRAM (1 transistor and 1 capacitor), covered later in this module.',
    ],
    experiments: [
      'Example 1: a 4-bit register holds 0000. With WE = 1 and D = 1010, after the next rising edge it holds 1010: all four bits change at the same instant.',
      'Example 2: the register holds 1010, WE = 0, D = 0111. After the edge it still holds 1010: the mux fed each old bit back in.',
      'Example 3: a register file with 4 registers, write number 2. A 2-to-4 decoder turns 10 into write enables 0100 (Y2 = 1), so only register 2 loads at the edge.',
      'In the lab, count the rising edges in the whole trace. That is how many times a register on this clock could load a new value.',
    ],
    debug: {
      brief: 'A designer builds an 8-bit register from 8 flip-flops but gives each its own clock wire from different places on the chip. Sometimes the register briefly holds a value that is half old and half new.',
      hint: 'What makes 8 flip-flops act as one register?',
      rootCause: 'With separate clocks the bits are captured at different instants, so the register can hold some bits of the old value and some of the new. A register’s bits must be loaded together.',
      fix: 'Drive all 8 flip-flops from one shared clock, and use a write enable to choose when they load.',
    },
    quiz: [
      { q: 'What turns 64 flip-flops into a 64-bit register?', options: ['They share one clock, so all 64 bits are captured at the same edge', 'They are connected in series', 'They each have their own clock', 'They use 64 separate resets'], answer: 0, explain: 'A common clock makes them load together as one value.' },
      { q: 'A register holds 0110. WE = 0 and D = 1111 at the next rising edge. What does it hold afterwards?', options: ['0110', '1111', '0000', 'It is unknown'], answer: 0, explain: 'With WE = 0 the register keeps its old value.' },
      { q: 'In a register file, which circuit turns the register number into the write enables?', options: ['A decoder', 'A multiplexer', 'An adder', 'An SR latch'], answer: 0, explain: 'A decoder makes exactly one write enable 1: the one for the chosen register.' },
    ],
    practical: { task: 'How many D flip-flops does a 32-bit register need? (number)', accept: ['32'], hint: 'One flip-flop stores one bit.', explain: 'One flip-flop per bit: 32.' },
  }),
];
