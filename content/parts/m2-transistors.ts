import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 2, status: 'ready' });

// m2-transistors split into 2 parts. These come before the C course: each part is built around the
// parent's 'm2-logic' lab; the C program is a switch-level model only for watching, and its note says so.
export const m2TransistorsParts: Lesson[] = [
  L({
    id: 'm2-transistors.1', title: 'A transistor as a switch',
    summary: 'A MOSFET is a switch controlled by a voltage: nMOS closes on 1, pMOS closes on 0, and one of each makes a NOT gate.',
    prerequisites: ['m1-signals', 'm1-gates'],
    intro: [
      'In Module 1 a logic gate was a box with a truth table. Inside a chip, each gate is made of **transistors**: tiny switches that are opened and closed by a voltage instead of a finger. A modern processor has billions of them.',
      'Digital chips use the **MOSFET**. It has three connections: the **gate** (the control input) and the **source** and **drain** (the two ends of the switch). The voltage on the gate decides whether current can flow between source and drain. Almost no current flows into the gate itself.',
      'There are two kinds. An **nMOS** transistor conducts (the switch is closed) when its gate is HIGH (1). A **pMOS** transistor does the opposite: it conducts when its gate is LOW (0).',
      'Put one pMOS between the supply **VDD** (logic 1) and the output, and one nMOS between the output and ground **GND** (logic 0), and drive both gates with the same input. Input 0: the pMOS is on and the nMOS is off, so the output is connected to VDD and is 1. Input 1: the nMOS is on, the pMOS off, and the output is 0. This is the **inverter**, the NOT gate.',
    ],
    terms: [
      { term: 'Transistor', meaning: 'A semiconductor device that acts as an electrically controlled switch.' },
      { term: 'MOSFET', meaning: 'Metal-oxide-semiconductor field-effect transistor: the transistor type used in digital chips.' },
      { term: 'Gate / source / drain', meaning: 'The control terminal of a MOSFET, and the two ends of the switch it controls.' },
      { term: 'nMOS / pMOS', meaning: 'nMOS conducts when its gate is 1; pMOS conducts when its gate is 0.' },
      { term: 'VDD / GND', meaning: 'The positive supply (logic 1) and ground (logic 0, 0 V).' },
      { term: 'Inverter', meaning: 'The NOT gate: one pMOS and one nMOS; the output is the opposite of the input.' },
    ],
    lab: { id: 'm2-logic', props: { mode: 'nand' }, caption: 'Press "CMOS NOT" to see the inverter: one pMOS on top, one nMOS below. Toggle A. Green transistors are conducting: for each input exactly one of the two is on, and the output follows that one to VDD or GND.' },
    program: { code: `#include <stdio.h>\n\n// Switch-level model: 1 = switch closed (conducting), 0 = open.\nint pmos(int gate) { return gate == 0; }   // closed when its gate is 0\nint nmos(int gate) { return gate == 1; }   // closed when its gate is 1\n\nint main(void) {\n    printf("in | pMOS nMOS | out\\n");\n    for (int a = 0; a <= 1; a++) {\n        int out = pmos(a) ? 1 : 0;   // pMOS on: out connected to VDD\n        printf(" %d |   %d    %d  |  %d\\n", a, pmos(a), nmos(a), out);\n    }\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the table. For input 0 the pMOS is closed (1) and the nMOS open (0), so the output is connected to VDD: 1. For input 1 it is the other way round, and the output is 0. That is a NOT gate.' },
    internals: [
      'The gate of a MOSFET is separated from the channel below it by a very thin insulating layer. A voltage on the gate creates an electric field that lets current flow through the channel (or stops it); no steady current flows into the gate. That is why one gate output can drive many gate inputs.',
      'In the inverter, exactly one transistor conducts for each input, so the output is always firmly connected to either VDD or GND, and (apart from the brief moment of switching) no current flows straight from VDD to GND. This design, pMOS and nMOS in pairs, is called **CMOS** (complementary MOS). It uses very little power when nothing is switching, which is why almost every digital chip uses it.',
      'Switching is not instant: the wires and the gates of the next transistors must be charged or discharged. The time from an input change to a stable output is the **propagation delay**, picoseconds in a modern chip. Each switch also costs energy, roughly proportional to capacitance × voltage² × switching frequency, which is why CPUs lower voltage and frequency when idle.',
    ],
    experiments: [
      'Example 1: an nMOS with its gate at 1 is closed; with its gate at 0 it is open. A pMOS with its gate at 0 is closed; at 1 it is open.',
      'Example 2: inverter, input A = 0. The pMOS is on and the nMOS is off, so the output is connected to VDD: OUT = 1.',
      'Example 3: inverter, input A = 1. The pMOS is off and the nMOS is on, so the output is connected to GND: OUT = 0.',
      'In the lab, with CMOS NOT selected, say before each toggle which transistor will turn green.',
    ],
    debug: { brief: 'Someone builds an inverter but uses two nMOS transistors, one to VDD and one to GND. With input 1 the output is connected to both VDD and GND; with input 0 it is connected to neither. What went wrong?', hint: 'When does an nMOS conduct? Do both transistors respond the same way to the input?', rootCause: 'Both nMOS conduct when the input is 1 (a short circuit from VDD to GND) and both are off when it is 0 (the output floats: its voltage is undefined). The two transistors must react oppositely to the same input.', fix: 'Use a pMOS for the switch to VDD: it is on exactly when the nMOS below is off.' },
    quiz: [
      { q: 'A pMOS transistor\'s gate is at logic 0. Is the switch open or closed?', options: ['Closed (conducting)', 'Open (not conducting)', 'It depends on the drain voltage', 'Half open'], answer: 0, explain: 'pMOS conducts when its gate is LOW. nMOS is the opposite.' },
      { q: 'In a CMOS inverter the input is 1. What is the output connected to?', options: ['GND, through the nMOS', 'VDD, through the pMOS', 'Nothing: it floats', 'Both VDD and GND'], answer: 0, explain: 'Input 1 turns the nMOS on and the pMOS off, so the output is pulled to GND: 0.' },
      { q: 'How many transistors does a CMOS inverter use?', options: ['2', '1', '4', '6'], answer: 0, explain: 'One pMOS and one nMOS.' },
      { q: 'Why does a CMOS gate use very little power when its input is not changing?', options: ['Only one of the two transistors conducts, so there is no path from VDD to GND', 'The transistors switch off the power supply', 'The output is disconnected', 'Current flows only through the gate terminal'], answer: 0, explain: 'With one switch always open, there is no steady current path from the supply to ground.' },
    ],
    practical: { task: 'Which kind of transistor conducts when its gate is 1? Type nmos or pmos.', accept: ['nmos', 'n-mos', 'n mos'], hint: 'The one in the bottom half of the inverter, connected to GND.', explain: 'nMOS conducts on a HIGH gate; pMOS conducts on a LOW gate.' },
  }),

  L({
    id: 'm2-transistors.2', title: 'Build a gate',
    summary: 'A CMOS gate is a pull-up network of pMOS and a pull-down network of nMOS; NAND puts the pMOS in parallel and the nMOS in series.',
    prerequisites: ['m2-transistors.1'],
    intro: [
      'The inverter has one pMOS above the output and one nMOS below. A gate with two inputs uses two of each. The pMOS transistors form the **pull-up network**, which can connect the output to VDD; the nMOS transistors form the **pull-down network**, which can connect it to GND.',
      'Switches can be joined in two ways. In **series** (one after another) current flows only if all of them are closed. In **parallel** (side by side) current flows if any one is closed.',
      'A **NAND** gate puts the two nMOS in series: the output is pulled to 0 only when A = 1 and B = 1. The two pMOS are in parallel: if either input is 0, its pMOS pulls the output to 1. That is exactly NAND\'s truth table, with 4 transistors.',
      'A **NOR** gate is the mirror image: pMOS in series, nMOS in parallel. In both, for every input combination exactly one network conducts, so the output is always 1 or 0.',
    ],
    terms: [
      { term: 'Pull-up / pull-down network', meaning: 'The pMOS transistors that can connect the output to VDD, and the nMOS ones that can connect it to GND.' },
      { term: 'Series / parallel', meaning: 'Series: one after another, all must conduct. Parallel: side by side, any one can conduct.' },
      { term: 'CMOS', meaning: 'Complementary MOS: logic built from matching pMOS pull-up and nMOS pull-down networks.' },
      { term: 'Floating (Z)', meaning: 'An output connected to neither VDD nor GND: its voltage is undefined.' },
    ],
    lab: { id: 'm2-logic', props: { mode: 'nand' }, caption: 'CMOS NAND is selected. Toggle A and B through all four rows: the output goes to GND only when both series nMOS are green. Then press "CMOS NOR" and find the one row where the series pMOS pull the output up.' },
    program: { code: `#include <stdio.h>\n\n// Switch-level model of a CMOS NAND gate (a model, not a circuit simulator).\nint pmos(int gate) { return gate == 0; }\nint nmos(int gate) { return gate == 1; }\n\nint nand2(int a, int b) {\n    int up = pmos(a) || pmos(b);     // two pMOS in PARALLEL from VDD to out\n    int down = nmos(a) && nmos(b);   // two nMOS in SERIES from out to GND\n    if (up && !down) return 1;       // out is connected to VDD only\n    if (down && !up) return 0;       // out is connected to GND only\n    return -1;                       // a correct CMOS gate never gets here\n}\n\nint main(void) {\n    printf("a b | NAND  NOT(a)  AND\\n");\n    for (int a = 0; a <= 1; a++) {\n        for (int b = 0; b <= 1; b++) {\n            int n = nand2(a, b);\n            printf("%d %d |  %d      %d      %d\\n", a, b, n, nand2(a, a), nand2(n, n));\n        }\n    }\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the table. The NAND column comes from the transistor model: parallel pMOS above, series nMOS below. The other two columns are built only from NAND: a NAND with both inputs tied together is NOT, and NOT of NAND is AND.' },
    internals: [
      'The pull-up and pull-down networks are **duals**: where one has transistors in series, the other has them in parallel. NAND = parallel pMOS + series nMOS; NOR = series pMOS + parallel nMOS. This guarantees that exactly one network conducts for every input.',
      'A single CMOS stage is naturally **inverting**: the nMOS network can only pull the output LOW when its inputs are HIGH. So NAND (4 transistors) and NOR (4) are the cheap gates, and AND is built as NAND followed by an inverter (6 transistors). NAND alone can build every other gate, which is why it is called universal.',
      'Real chips are not drawn transistor by transistor. Engineers describe the circuit in a hardware description language such as Verilog or VHDL, and tools turn it into a list of standard cells (NAND, NOR, inverters, flip-flops) from the chip factory\'s library.',
    ],
    experiments: [
      'Example 1: NAND with A = 1, B = 1. Both series nMOS are on, so there is a path to GND; both pMOS are off. OUT = 0.',
      'Example 2: NAND with A = 0, B = 1. The nMOS for A is off, so the series chain to GND is broken; the pMOS for A is on, so the output is pulled to VDD. OUT = 1.',
      'Example 3: NOR with A = 0, B = 1. The pMOS for B is off, so the series pull-up is broken; the nMOS for B is on and pulls the output to GND. OUT = 0.',
      'Count transistors: XOR can be built from 4 NAND gates. How many transistors is that?',
    ],
    debug: { brief: 'Someone "designed" a NAND gate but wired the two pMOS in series instead of parallel. For A = 0, B = 1 and for A = 1, B = 0 the output floats (Z). Explain.', hint: 'For A = 0, B = 1: which pMOS is off? Can the series chain reach VDD? Can the nMOS chain reach GND?', rootCause: 'With the pMOS in series, both must be on to pull up, which only happens for A = B = 0. For mixed inputs one pMOS is off (no path up) and one nMOS is off (no path down), so the output is connected to nothing. In real silicon a floating node drifts and can be read as either value.', fix: 'Put the pull-up pMOS in parallel: the pull-up network must be the dual of the series pull-down network.' },
    quiz: [
      { q: 'In a CMOS NAND gate with A = 1 and B = 1, what is the output connected to?', options: ['GND, through the two series nMOS', 'VDD, through the parallel pMOS', 'Nothing: it floats', 'Both VDD and GND'], answer: 0, explain: 'Both nMOS conduct so the series chain reaches GND; both pMOS are off. Output = 0.' },
      { q: 'How many transistors does a 2-input CMOS NOR gate use?', options: ['4', '2', '6', '8'], answer: 0, explain: 'Two series pMOS and two parallel nMOS.' },
      { q: 'Why are AND gates usually built as NAND + NOT in CMOS?', options: ['A single CMOS stage is naturally inverting', 'AND gates are slower than NAND by definition', 'nMOS cannot be put in series', 'NOT gates need no transistors'], answer: 0, explain: 'The nMOS network pulls the output low when its inputs are high, so one stage gives an inverted function. A non-inverting function needs a second stage.' },
      { q: 'Two switches are in series. When does current flow through them?', options: ['Only when both are closed', 'When either one is closed', 'Only when both are open', 'Always'], answer: 0, explain: 'In series, one open switch breaks the path.' },
    ],
    practical: { task: 'A CMOS gate has two pMOS in series to VDD and two nMOS in parallel to GND. Which gate is it? (one word)', accept: ['nor', 'nor gate'], hint: 'The output is pulled up only when both inputs are 0.', explain: 'Series pMOS + parallel nMOS = NOR: output 1 only when A = B = 0.' },
  }),
];
