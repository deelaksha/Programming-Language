import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 2, status: 'ready' });

// m2-muxdec split into two one-idea parts, each built around the parent's m2-logic lab (mode 'mux').
// The C programs are optional extras: the learner has not met C yet, and each note says so.
export const m2MuxdecParts: Lesson[] = [
  L({
    id: 'm2-muxdec.1', title: 'Select an input',
    summary: 'A multiplexer copies one of several data inputs to its single output, chosen by a binary number on its select lines.',
    prerequisites: ['m2-transistors'],
    intro: [
      'A computer constantly has to **choose**: which of several values should go on to the next circuit? The circuit that makes this choice is the **multiplexer**, or **mux** for short.',
      'A mux has several **data inputs**, a few **select lines** and one output. The select lines carry a binary number, and that number says which data input is copied to the output. A 4-to-1 mux has data inputs D0, D1, D2 and D3 and two select bits S1 S0. With S1 S0 = 10 (binary for 2), the output equals D2, and the other three inputs are ignored.',
      'k select bits can count from 0 to 2ᵏ − 1, so they can choose among 2ᵏ inputs: 1 bit chooses 1 of 2, 2 bits 1 of 4, 3 bits 1 of 8.',
      'Inside, a mux is made of the gates you already know. Each data input has its own AND gate that opens only for its select number, and an OR gate collects the four AND outputs. Only one AND gate is open, so the OR output is the selected input.',
    ],
    terms: [
      { term: 'Multiplexer (mux)', meaning: 'Copies one of several data inputs to its output, chosen by the select lines.' },
      { term: 'Data input', meaning: 'One of the values a mux can choose from (D0, D1, …).' },
      { term: 'Select lines', meaning: 'The control bits of a mux: k select bits choose among 2ᵏ inputs.' },
      { term: 'Demultiplexer', meaning: 'The reverse of a mux: sends one input to one of several outputs.' },
    ],
    lab: { id: 'm2-logic', props: { mode: 'mux' }, caption: 'Set the select bits S1 S0, then toggle the data inputs. Only the input whose number matches S1 S0 has an open path through its AND gate to the OR gate; toggling any other input leaves OUT unchanged.' },
    program: {
      code: `#include <stdio.h>\n\n// A 4-to-1 multiplexer: an AND per input, then an OR\nint mux4(int d0, int d1, int d2, int d3, int s1, int s0) {\n    return (d0 & !s1 & !s0) | (d1 & !s1 & s0) | (d2 & s1 & !s0) | (d3 & s1 & s0);\n}\n\nint main(void) {\n    int d0 = 0, d1 = 1, d2 = 1, d3 = 0;   // the four data inputs\n    for (int sel = 0; sel < 4; sel++) {\n        int s1 = sel >> 1, s0 = sel & 1;\n        printf("S1S0 = %d%d -> out %d\\n", s1, s0, mux4(d0, d1, d2, d3, s1, s0));\n    }\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: it is a model of the circuit in the lab. Run it and compare the output with the lab. The data inputs are fixed at D0..D3 = 0, 1, 1, 0, and each line tries one select value; the output always equals the data input with that number.',
    },
    internals: [
      'The mux output is a sum of products: OUT = (D0 · S̄1 · S̄0) + (D1 · S̄1 · S0) + (D2 · S1 · S̄0) + (D3 · S1 · S0), where · is AND, + is OR and a bar is NOT. For any select value exactly one of the four products can be 1, and it equals its data input.',
      'Where muxes live in a processor: in front of each input of the arithmetic circuit (a value from a register, or a constant from the instruction?), in front of the register that holds the next instruction address (the next instruction, or a jump target?), and on every register read port, which is a wide mux choosing 1 of 16 or 32 registers.',
      'Details (optional): in real chips, wide multiplexers are often built from transmission gates or tri-state drivers on a shared wire rather than a literal AND-OR tree, but the logical function is the same.',
    ],
    experiments: [
      'Example 1: D0..D3 = 1, 0, 0, 1 and S1 S0 = 01. Select 01 is the number 1, so OUT = D1 = 0. Changing D0 or D3 does nothing; changing D1 to 1 makes OUT = 1.',
      'Example 2: a 2-to-1 mux has one select bit S. S = 0 passes input A, S = 1 passes input B: OUT = (A · S̄) + (B · S).',
      'Example 3: an 8-to-1 mux can be built from two 4-to-1 muxes and one 2-to-1 mux. The low two select bits drive both 4-to-1 muxes (one handles D0–D3, the other D4–D7); the top select bit S2 picks which of their two outputs wins.',
      'In the lab, set S1 S0 = 11 and toggle D0, D1 and D2. Does OUT ever change? Now toggle D3.',
    ],
    debug: {
      brief: 'A student wires a 4-to-1 mux and sets the select number to 2 (they want D2, which is 1), but OUT shows D1 = 0. The wiring diagram connects the low bit of the number to S1 and the high bit to S0.',
      hint: '2 in binary is 10. Which select line should receive the 1?',
      rootCause: 'S1 is the high select bit and S0 the low one. Swapping them sends 0 to S1 and 1 to S0, so the mux sees S1 S0 = 01 and selects input 1. Swapped select lines are a classic wiring bug.',
      fix: 'Connect the high bit of the select number to S1 and the low bit to S0. Then 2 = 10 gives S1 = 1, S0 = 0 and selects D2.',
    },
    quiz: [
      { q: 'How many select bits does a 16-to-1 multiplexer need?', options: ['4', '16', '2', '8'], answer: 0, explain: '2⁴ = 16, so 4 select bits can number all 16 inputs.' },
      { q: 'A 4-to-1 mux has D0..D3 = 0, 0, 1, 0 and S1 S0 = 10. What is OUT?', options: ['1', '0', '10', 'It depends on D0'], answer: 0, explain: '10 is the number 2, so OUT = D2 = 1.' },
      { q: 'In a 4-to-1 mux with S1 S0 = 00, D1 changes from 0 to 1. What happens to OUT?', options: ['Nothing: only D0 is selected', 'OUT becomes 1', 'OUT becomes 0', 'OUT shows both D0 and D1'], answer: 0, explain: 'Only the AND gate for input 0 is open; D1’s AND gate outputs 0 whatever D1 is.' },
    ],
    practical: { task: 'A 4-to-1 mux has D0..D3 = 1, 0, 0, 1 and select S1 S0 = 11. What is the output? (0 or 1)', accept: ['1'], hint: 'S1 S0 = 11 selects input number 3.', explain: 'Input D3 is selected, and D3 = 1.' },
  }),

  L({
    id: 'm2-muxdec.2', title: 'Decode an address',
    summary: 'A decoder turns an n-bit number into 2ⁿ output lines with exactly one of them set to 1, so a number can select one thing out of many.',
    prerequisites: ['m2-muxdec.1'],
    intro: [
      'A mux chooses which **value** gets through. Often the computer needs the opposite: given a number, switch on exactly **one thing** out of many, such as one memory row or one register. That is the job of a **decoder**.',
      'A decoder has n input bits and 2ⁿ outputs, numbered 0 to 2ⁿ − 1. Exactly one output is 1: the one whose number equals the input. A 2-to-4 decoder with input A1 A0 = 10 makes Y2 = 1 and Y0, Y1, Y3 = 0. A group of bits with exactly one 1 is called **one-hot**.',
      'Most decoders also have an **enable** input, EN. When EN = 0 no output is 1, whatever the input. This lets several decoders share the same input lines while only one of them is switched on.',
      'The number fed into a decoder is often an **address**: a number that names one location. Decoding the address is how the hardware turns "location 2" into a signal on the one wire that leads to location 2. You also saw a decoder hidden inside the mux: its select bits are decoded to open one AND gate.',
    ],
    terms: [
      { term: 'Decoder', meaning: 'n inputs → 2ⁿ outputs; exactly the output numbered by the input is 1.' },
      { term: 'One-hot', meaning: 'A group of bits where exactly one is 1.' },
      { term: 'Enable (EN)', meaning: 'An input that switches a circuit on or off; a disabled decoder selects nothing.' },
      { term: 'Address', meaning: 'A number that names one location, such as one memory row or one register.' },
    ],
    lab: { id: 'm2-logic', props: { mode: 'mux' }, caption: 'Press the 2→4 decoder button. Set A1 A0 to each of 00, 01, 10 and 11 and watch exactly one output Y light up; then set EN = 0 and see every output go to 0.' },
    program: {
      code: `#include <stdio.h>\n\n// 2-to-4 decoder with enable: one AND gate per output\nvoid decode2(int en, int a1, int a0) {\n    int y0 = en & !a1 & !a0;\n    int y1 = en & !a1 &  a0;\n    int y2 = en &  a1 & !a0;\n    int y3 = en &  a1 &  a0;\n    printf("EN=%d A1A0=%d%d -> Y3..Y0 = %d%d%d%d\\n", en, a1, a0, y3, y2, y1, y0);\n}\n\nint main(void) {\n    for (int v = 0; v < 4; v++) {\n        decode2(1, v >> 1, v & 1);\n    }\n    decode2(0, 1, 1);   // disabled: nothing selected\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: it models the decoder in the lab. Each output line shows Y3 Y2 Y1 Y0 from left to right. With EN = 1 the single 1 moves one place left as the input counts 00, 01, 10, 11; the last line has EN = 0, so all four outputs are 0.',
    },
    internals: [
      'Each decoder output is one AND gate. Yk gets the input bits, each either straight or inverted according to the binary digits of k: Y2 = A1 · Ā0. With enable, EN is one more AND input: Y2 = EN · A1 · Ā0. For any input exactly one AND gate sees all 1s.',
      'Where decoders live: a memory chip decodes the row part of an address to activate one row (word line) out of thousands; a processor decodes the register number inside an instruction to select one register; and a computer decodes the high address bits to choose which memory chip answers.',
      'Big decoders are built from small ones: a 3-to-8 decoder can be two 2-to-4 decoders whose enables are driven by the top input bit (one gets A2, the other NOT A2).',
    ],
    experiments: [
      'Example 1: 2-to-4 decoder, EN = 1, A1 A0 = 01. 01 is the number 1, so Y1 = 1 and Y0, Y2, Y3 = 0. Written Y3..Y0 the outputs are 0010.',
      'Example 2: 3-to-8 decoder, EN = 1, input 110. 110 is the number 6, so only Y6 is 1. The other seven outputs are 0.',
      'Example 3: 2-to-4 decoder, EN = 0, input 11. Every AND gate gets EN = 0, so all four outputs are 0: nothing is selected, even though the input names output 3.',
      'In the lab, find the input that lights Y3. Then flip EN off and on and watch Y3.',
    ],
    debug: {
      brief: 'A student builds a 2-to-4 decoder and checks it with input 11. Both Y1 and Y3 light up. Their gate list says Y1 = A0 and Y3 = A1 · A0.',
      hint: 'Y1 should be 1 only for input 01. Which input bit does the Y1 gate ignore?',
      rootCause: 'Y1 = A0 forgets the condition on A1. For input 11, A0 = 1 so Y1 turns on as well, and the outputs are no longer one-hot. Every output must test all input bits.',
      fix: 'Y1 = Ā1 · A0 (A1 inverted, A0 straight), matching the binary digits of 1 = 01.',
    },
    quiz: [
      { q: 'A 3-to-8 decoder gets input 101 with enable = 1. Which output is 1?', options: ['Y5', 'Y3', 'Y1 and Y4', 'Y0'], answer: 0, explain: '101 = 5, and a decoder is one-hot: only Y5 is 1.' },
      { q: 'A 2-to-4 decoder has enable = 0 and input 11. How many outputs are 1?', options: ['0', '1', '4', '3'], answer: 0, explain: 'When disabled, no output is selected.' },
      { q: 'How many outputs does a decoder with 4 input bits have?', options: ['16', '4', '8', '2'], answer: 0, explain: '2⁴ = 16 outputs, one for each possible input number.' },
      { q: 'Which gate equation is correct for output Y2 of a 2-to-4 decoder with enable?', options: ['EN · A1 · Ā0', 'EN · Ā1 · A0', 'A1 + A0', 'EN · A1 · A0'], answer: 0, explain: '2 = 10 in binary: A1 straight, A0 inverted, and EN must be 1.' },
    ],
    practical: { task: 'A 3-to-8 decoder (enable on) shows Y3 = 1. What was the 3-bit input? (binary)', accept: ['011', '11'], hint: 'Write 3 in binary using three bits.', explain: '3 = 011, so A2 A1 A0 = 0 1 1.' },
  }),
];
