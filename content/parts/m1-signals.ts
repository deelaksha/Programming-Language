import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-signals split into 3 one-idea lessons, each built around the 'signal' lab. No C yet.
// Part 1 uses plain decisions only; the LVTTL threshold numbers first appear in part 2.
export const m1SignalsParts: Lesson[] = [
  L({
    id: 'm1-signals.1', title: 'Voltage levels',
    summary: 'A wire carries a voltage. A digital input turns it into one decision: 1 or 0.',
    prerequisites: [],
    intro: [
      'A computer is millions of tiny electrical switches joined by wires. Each wire carries a **voltage**: an electrical "pressure", measured in volts (V). A voltage can be any amount, like the position of a dimmer knob.',
      'A digital input does not measure that amount. It asks one yes/no question: **is the voltage clearly high, or clearly low?** High means yes, on, `1`. Low means no, off, `0`. A wire read this way carries a **digital signal**: a light switch, not a dimmer.',
      'That one yes/no answer is a **bit**. Everything a computer stores (numbers, text, pictures, programs) is a pattern of these answers.',
    ],
    terms: [
      { term: 'Voltage', meaning: 'Electrical pressure on a wire, in volts (V). Many logic chips run at 3.3 V or lower.' },
      { term: 'Digital signal', meaning: 'A signal read as one of a fixed number of levels (here two), not as any value.' },
      { term: 'Bit', meaning: 'Binary digit: a single 0 or 1.' },
    ],
    lab: { id: 'signal', caption: 'Drag the input voltage slider all the way up, then all the way down. Ignore the numbers on the dashed lines for now (the next part explains them): watch only the Verdict box. Near the top every sample is read as 1; near the bottom every sample is read as 0. The input never reports the voltage itself.' },
    internals: [
      '**Switch.** The receiving input is built from transistors that act as switches. A clearly high wire switches them fully one way; a clearly low wire switches them fully the other way.',
      '**Pass on.** What they hand to the rest of the chip is a clean 0 or 1, never the voltage.',
      '**Ignore drift.** Exact voltages drift with temperature, wire length and electrical noise. A two-way decision does not care about small drifts. That is why digital circuits use it.',
    ],
    experiments: [
      'Example 1: In the lab, drag the voltage to the top of the slider. The Verdict box says "always 1": every sample is clearly high, so every sample reads as 1.',
      'Example 2: Drag the voltage to 0. The Verdict box says "always 0": every sample is clearly low.',
      'Example 3: A dimmer knob can sit anywhere between off and full. A light switch is on or off. A digital input behaves like the switch: whatever the wire carries, its answer is one of two values.',
    ],
    debug: {
      brief: 'A student connects a dimmer knob\'s output wire to a digital input and expects the computer to see "half bright" when the knob is half-way. It only ever sees 0 or 1. Why?',
      hint: 'How many different answers can a digital input give?',
      rootCause: 'A digital input makes a two-way decision: high or low. It has no way to report "half". It throws away the exact amount and keeps only one bit.',
      fix: 'To measure an amount, use an analog-to-digital converter (ADC): a circuit that measures the voltage and outputs it as a number made of many bits.',
    },
    quiz: [
      { q: 'A light switch is either on or off. A digital input is asked "is this wire high?". How many different answers can it give?', options: ['2', '1', '10', 'Any number'], answer: 0, explain: 'Two: yes (1, on, HIGH) or no (0, off, LOW). Everything else in this course is built from many of these two-way answers.' },
      { q: 'What does a digital input pass on to the rest of the chip?', options: ['Only 0 or 1', 'The exact voltage', 'A number from 0 to 10', 'The voltage rounded to one decimal place'], answer: 0, explain: 'It makes a decision and passes on one bit. The exact voltage is thrown away.' },
      { q: 'Which of these is digital: a light switch or a dimmer knob?', options: ['The light switch: it is only on or off', 'The dimmer knob: it can be at any position', 'Both', 'Neither'], answer: 0, explain: 'A digital signal has a fixed number of levels (here two). A dimmer can take any position in between, which is analog.' },
    ],
    practical: { task: 'A wire is clearly high. Which bit does a digital input read? (type 0 or 1)', accept: ['1'], hint: 'High means yes, on.', explain: 'Clearly high is read as 1; clearly low is read as 0.' },
  }),

  L({
    id: 'm1-signals.2', title: 'HIGH and LOW',
    summary: 'A logic input reads LOW at or below one threshold and HIGH at or above another. Nothing is guaranteed in between.',
    prerequisites: ['m1-signals.1'],
    intro: [
      'Part 1 said "clearly high" and "clearly low". A real input pins those words down with two **threshold** voltages, listed in the chip\'s datasheet.',
      'This course uses the common 3.3 V input standard **LVTTL**. An LVTTL input guarantees: **0 V to 0.8 V reads LOW (0); 2.0 V to 3.3 V reads HIGH (1).** The two edges have names. **V_IL** = 0.8 V is the highest voltage still guaranteed LOW. **V_IH** = 2.0 V is the lowest voltage guaranteed HIGH.',
      'Between 0.8 V and 2.0 V lies the **undefined zone**: no man\'s land. The input may read 0 or 1, and the answer can change from moment to moment. Circuits are designed so a signal only passes through this zone while switching. It never stays there.',
    ],
    terms: [
      { term: 'Threshold', meaning: 'A voltage boundary a logic input uses to decide LOW or HIGH.' },
      { term: 'LVTTL', meaning: 'Low-voltage TTL: a common 3.3 V logic standard.' },
      { term: 'V_IL', meaning: 'Input LOW voltage: the highest input voltage guaranteed to read as 0. 0.8 V for LVTTL.' },
      { term: 'V_IH', meaning: 'Input HIGH voltage: the lowest input voltage guaranteed to read as 1. 2.0 V for LVTTL.' },
      { term: 'Undefined zone', meaning: 'Voltages between V_IL and V_IH, where the reading is not guaranteed.' },
    ],
    lab: { id: 'signal', caption: 'Set noise to 0 first. Then drag the voltage slowly from 0 V to 3.3 V and watch the Verdict box. At or below the lower dashed line (V_IL, 0.8 V) it reads 0; at or above the upper dashed line (V_IH, 2.0 V) it reads 1; in the red band between them the lab marks every sample as unreliable.' },
    internals: [
      '**Guarantee.** The thresholds are promises, not exact switching points. A given chip switches somewhere inside the undefined zone, and that point moves with temperature and from chip to chip. The datasheet promises only the two ends: at or below V_IL the input reads 0, at or above V_IH it reads 1.',
      '**Wide ranges.** A HIGH may be anywhere from 2.0 V to 3.3 V, and a LOW anywhere from 0 V to 0.8 V. Those wide ranges let a bit survive small changes in voltage.',
      '**Sample.** Details (optional): a **clock** is a signal that switches between LOW and HIGH at a fixed rate (for example 3 GHz = 3 billion times per second). Circuits sample their inputs on clock edges, after the signals have had time to leave the undefined zone.',
    ],
    experiments: [
      'Example 1: With noise 0, set 3.1 V. It is at or above 2.0 V, so the Verdict is "always 1".',
      'Example 2: With noise 0, set 0.5 V. It is at or below 0.8 V, so the Verdict is "always 0".',
      'Example 3: With noise 0, set 1.4 V. It is above 0.8 V and below 2.0 V: the undefined zone. Every sample is marked unreliable and the Verdict is "NOT reliable".',
    ],
    debug: {
      brief: 'A hobbyist connects a 1.8 V sensor output directly to a 3.3 V LVTTL logic input. Sometimes it reads 1, sometimes 0, even though the sensor says "HIGH" the whole time. Use the lab to explain why.',
      hint: 'Put 1.8 V into the lab with noise 0. Which zone is it in?',
      rootCause: '1.8 V is below V_IH (2.0 V) and above V_IL (0.8 V), so it is in the undefined zone. The receiver may read it either way.',
      fix: 'Use a level shifter (a circuit that converts 1.8 V signals to 3.3 V ones), or a receiver whose thresholds are designed for 1.8 V logic.',
    },
    quiz: [
      { q: 'An LVTTL input sees 2.5 V. What does it read?', options: ['HIGH (1)', 'LOW (0)', 'Undefined', '2.5'], answer: 0, explain: '2.5 V is at or above V_IH (2.0 V), so it is a guaranteed HIGH.' },
      { q: 'An LVTTL input sees exactly 0.8 V. What does it read?', options: ['LOW (0)', 'HIGH (1)', 'Undefined', '0.8'], answer: 0, explain: 'V_IL = 0.8 V is the highest voltage still guaranteed to read as LOW: "at or below" includes 0.8 V itself.' },
      { q: 'An LVTTL input sees 1.2 V. What does it read?', options: ['Not guaranteed: it may read 0 or 1', 'Always 0', 'Always 1', '1.2'], answer: 0, explain: '1.2 V is between 0.8 V and 2.0 V, the undefined zone. A digital input never reports a voltage, but here it does not promise which bit either.' },
      { q: 'What is the lowest voltage an LVTTL input guarantees to read as HIGH?', options: ['2.0 V', '0.8 V', '3.3 V', '1.4 V'], answer: 0, explain: 'That is V_IH = 2.0 V. 3.3 V is the supply voltage, the top of the HIGH range, not its bottom.' },
    ],
    practical: { task: 'An LVTTL input receives 1.4 V. Type what it reads: HIGH, LOW or UNDEFINED.', accept: ['undefined'], hint: 'Compare 1.4 V with 0.8 V and 2.0 V.', explain: '1.4 V lies between V_IL (0.8 V) and V_IH (2.0 V): not guaranteed to be either.' },
  }),

  L({
    id: 'm1-signals.3', title: 'Noise margins',
    summary: 'A bit reads correctly as long as noise does not push the voltage across a threshold.',
    prerequisites: ['m1-signals.2'],
    intro: [
      '**Noise** is unwanted voltage added to a signal, from nearby wires, power supplies or radio waves. It makes the voltage wobble around its intended level.',
      'The bit stays correct as long as every wobble stays in its range: a HIGH at or above 2.0 V, a LOW at or below 0.8 V. The distance from a signal\'s level to the threshold it must not cross is its **noise margin**: **the room it has for noise**.',
      'A HIGH at 3.1 V can drop by up to 1.1 V and still read 1 (3.1 − 2.0 = 1.1). A HIGH at 2.2 V has only 0.2 V of room. Two levels far apart leave large margins on both sides. That is why computers use two levels, not ten.',
    ],
    terms: [
      { term: 'Noise', meaning: 'Unwanted voltage that adds to a signal and makes it wobble.' },
      { term: 'Noise margin', meaning: 'How much noise a signal can absorb and still be read correctly: the distance from its level to the threshold it must not cross.' },
    ],
    lab: { id: 'signal', caption: 'Now use the noise slider. The dots are 48 samples of the noisy voltage; red dots fell into the undefined zone. Keep a signal far from the dashed lines and it survives large noise; move it close to a line and a little noise makes it unreliable.' },
    internals: [
      '**Re-decide.** Each receiver decides every bit again as a clean 0 or 1 and sends it on at full level. Noise that stayed inside the margin is thrown away right there. That is why copying digital data over and over loses nothing, while copying an analog tape adds a little hiss each time.',
      '**Why two levels.** With ten levels in the same 3.3 V, each level would have only a fraction of a volt of room. Ordinary noise would turn one digit into its neighbour.',
      '**Output vs input.** Details (optional): datasheets define the margin between a sending output and a receiving input. An LVTTL output promises at least 2.4 V for HIGH (V_OH) and at most 0.4 V for LOW (V_OL). So the guaranteed margin is 2.4 − 2.0 = 0.4 V for HIGH and 0.8 − 0.4 = 0.4 V for LOW.',
    ],
    experiments: [
      'Example 1: Set 3.1 V and the maximum noise, ±1.0 V. The lowest sample is about 2.1 V, still at or above 2.0 V. The Verdict stays "always 1".',
      'Example 2: Set 2.2 V and noise ±0.4 V. Samples can dip to 1.8 V, into the undefined zone, and the lab marks those red (press "new noise sample" if none do). The margin was only 0.2 V.',
      'Example 3: Set 0.5 V and noise ±0.2 V. The highest sample stays below 0.7 V, at or below 0.8 V, so every sample is a valid LOW: "always 0".',
    ],
    debug: {
      brief: 'A design drives a HIGH at 2.1 V into an LVTTL input. On the bench it works; inside a noisy machine the input sometimes reads 0. Use the lab to explain why.',
      hint: 'Set 2.1 V and add ±0.3 V of noise. How much room is there above the threshold?',
      rootCause: 'The HIGH level is only 0.1 V above V_IH (2.0 V). Noise larger than 0.1 V pushes samples into the undefined zone, where the input may read 0.',
      fix: 'Drive a stronger HIGH (closer to 3.3 V) to increase the margin, or reduce the noise (shorter wires, better grounding).',
    },
    quiz: [
      { q: 'An LVTTL input sees 2.7 V with ±0.3 V of noise. What does it read?', options: ['Always 1', 'Always 0', 'Randomly 0 or 1', 'It depends on the clock'], answer: 0, explain: 'The lowest it can reach is 2.4 V, which is still at or above 2.0 V, so every sample is a valid HIGH.' },
      { q: 'An LVTTL input sees 0.5 V with ±0.2 V of noise. What does it read?', options: ['Always 0', 'Always 1', 'Randomly 0 or 1', '0.5'], answer: 0, explain: 'The highest it can reach is 0.7 V, which is still at or below 0.8 V (V_IL), so every sample is a valid LOW.' },
      { q: 'Why do computers use two levels instead of ten?', options: ['Two widely separated levels tolerate noise much better', 'Electricity can only have two values', 'Ten levels would need ten wires', 'It is a rule of the C language'], answer: 0, explain: 'More levels in the same voltage range means smaller gaps between them, so small noise would cause errors. Two levels give the largest noise margin.' },
      { q: 'Why does copying a digital file lose nothing, while copying an old analog tape adds hiss each time?', options: ['Each receiver re-decides every bit as 0 or 1, so small noise is thrown away at every copy', 'Digital wires have no noise at all', 'Digital signals use a much higher voltage', 'The computer guesses the missing bits'], answer: 0, explain: 'Digital wires do pick up noise, but while it stays inside the noise margin the bit is read correctly and re-sent as a clean 0 or 1. An analog copy keeps the noise as part of the signal.' },
    ],
    practical: { task: 'A HIGH signal sits at 2.6 V on an LVTTL input. How many volts can noise pull it down before it reaches the V_IH threshold? (a number of volts)', accept: ['0.6', '0.6 v', '0.6v', '.6'], hint: 'V_IH is 2.0 V. Subtract.', explain: '2.6 − 2.0 = 0.6 V of room before the signal reaches the edge of the guaranteed HIGH range.' },
  }),
];
