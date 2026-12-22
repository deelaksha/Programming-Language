import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-gates split into 5 one-idea lessons, each built around the 'gates' lab. The learner knows no C yet.
export const m1GatesParts: Lesson[] = [
  L({
    id: 'm1-gates.1', title: 'Read a truth table',
    summary: 'A truth table lists a gate\'s output for every possible combination of its input bits.',
    prerequisites: ['m1-signals'],
    intro: [
      'A **logic gate** is a tiny circuit of a few transistors. It takes one or more input bits and produces one output bit. Its inputs and output are wires that are HIGH (1) or LOW (0).',
      'A **truth table** describes a gate completely, like a full answer key. It has one column per input, one column for the output, and **one row for every possible combination of inputs**. Read a row left to right: "when the inputs are these, the output is this".',
      'A gate with 2 inputs has 2² = 4 rows: 00, 01, 10, 11. A gate with 3 inputs has 2³ = 8 rows. The rows are simply every bit pattern the inputs can make.',
    ],
    terms: [
      { term: 'Logic gate', meaning: 'A small circuit that computes one output bit from its input bits.' },
      { term: 'Truth table', meaning: 'A table of a gate\'s output for every combination of its inputs.' },
      { term: 'Row', meaning: 'One input combination and the output it produces.' },
    ],
    lab: { id: 'gates', caption: 'Choose AND (any gate works for this part). Press Next to walk the truth table one row at a time: the lab sets the inputs A and B for that row and reveals the output. Then flip A and B yourself and watch which row lights up. Ignore the 4-bit panel below for now.' },
    internals: [
      '**No memory.** A gate\'s output depends only on its inputs right now. So a table of every input combination tells you everything it will ever do.',
      '**Rows double.** Each extra input doubles the rows, just like bit patterns: n inputs give 2ⁿ rows. Every gate in this lesson has one or two inputs.',
    ],
    experiments: [
      'Example 1: For a 2-input gate the rows are, in order, A B = 0 0, 0 1, 1 0, 1 1. These are all four 2-bit patterns.',
      'Example 2: In the lab, choose AND and press Next three times. Row 3 is A = 1, B = 0, and the output column for that row shows 0.',
      'Example 3: A 3-input gate needs 8 rows: 000, 001, 010, 011, 100, 101, 110, 111. Leave any out and one case goes undescribed.',
    ],
    debug: {
      brief: 'A student writes a truth table for a 2-input gate with only three rows: 00, 01 and 11. A teammate builds the circuit and finds a case the table never mentioned. Which one?',
      hint: 'List all patterns of 2 bits.',
      rootCause: 'Two inputs have 2² = 4 combinations. The row A = 1, B = 0 is missing, so the table does not say what the gate does then.',
      fix: 'Write all four rows in order: 00, 01, 10, 11.',
    },
    quiz: [
      { q: 'How many rows does the truth table of a 2-input gate have?', options: ['4', '2', '3', '8'], answer: 0, explain: '2 inputs make 2² = 4 combinations: 00, 01, 10, 11.' },
      { q: 'How many rows does the truth table of a 3-input gate have?', options: ['8', '3', '6', '9'], answer: 0, explain: '2³ = 8 combinations of three input bits.' },
      { q: 'A row of a truth table reads A = 1, B = 0, output = 1. What does it say?', options: ['When A is 1 and B is 0, the output is 1', 'A and B are both 1', 'The output is always 1', 'A is the output'], answer: 0, explain: 'Each row is one input combination and the output for exactly that combination.' },
      { q: 'Why can a truth table describe a gate completely?', options: ['A gate\'s output depends only on its current inputs, and the table lists every input combination', 'Gates only ever output 1', 'Gates remember their last output', 'Truth tables include the voltage'], answer: 0, explain: 'A gate has no memory, so listing every combination of inputs covers every possible situation.' },
    ],
    practical: { task: 'A gate has 4 inputs. How many rows does its truth table need? (type a number)', accept: ['16'], hint: '2 to the power of the number of inputs.', explain: '2⁴ = 16 rows.' },
  }),

  L({
    id: 'm1-gates.2', title: 'NOT',
    summary: 'NOT has one input and outputs the opposite bit.',
    prerequisites: ['m1-gates.1'],
    intro: [
      '**NOT** is the simplest gate. It has one input and one output, and **the output is the opposite of the input**: NOT 0 = 1, NOT 1 = 0. It is also called an **inverter**: a mirror for bits.',
      'With one input, its truth table has only 2 rows.',
      'Apply NOT twice and you get back what you started with: NOT(NOT A) = A.',
    ],
    terms: [
      { term: 'NOT (inverter)', meaning: 'A one-input gate whose output is the opposite of its input.' },
    ],
    lab: { id: 'gates', caption: 'Choose NOT. It has only input A, and its truth table has two rows. Flip A and watch the output always take the other value. Press Next to walk both rows.' },
    internals: [
      '**Two transistors.** CMOS is the technology of almost every modern chip. A CMOS NOT gate is just 2 transistors. One connects the output to the supply (HIGH) when the input is LOW. The other connects it to ground (LOW) when the input is HIGH.',
      '**The bubble.** NOT is often drawn as a small circle on another gate\'s output. A gate name that starts with N, such as NAND, means "that gate followed by NOT".',
    ],
    experiments: [
      'Example 1: Input A = 0 → output 1. The two rows of the table are 0 → 1 and 1 → 0.',
      'Example 2: Two NOT gates in a row: 1 → 0 → 1. The second undoes the first.',
      'Example 3: A door sensor outputs 1 when the door is closed. Through a NOT, the signal is 1 when the door is open: the same information, flipped.',
    ],
    debug: {
      brief: 'A warning light should be on (1) when a tank is NOT full. The full-sensor outputs 1 when full. The designer passes it through two NOT gates "to be safe", and the light is on when the tank is full. Why?',
      hint: 'What does NOT(NOT A) equal?',
      rootCause: 'Two inverters cancel out: NOT(NOT full) = full. The light follows the sensor instead of its opposite.',
      fix: 'Use exactly one NOT gate: light = NOT full.',
    },
    quiz: [
      { q: 'NOT 1 = ?', options: ['0', '1', '2', 'It needs a second input'], answer: 0, explain: 'NOT outputs the opposite of its input.' },
      { q: 'How many rows does the truth table of NOT have?', options: ['2', '4', '1', '3'], answer: 0, explain: 'NOT has one input, so 2¹ = 2 rows: 0 and 1.' },
      { q: 'What is NOT(NOT 0)?', options: ['0', '1', 'Undefined', '2'], answer: 0, explain: 'NOT 0 = 1, then NOT 1 = 0. Two inverters cancel.' },
    ],
    practical: { task: 'What is NOT 0? (type 0 or 1)', accept: ['1'], hint: 'The opposite.', explain: 'NOT turns 0 into 1.' },
  }),

  L({
    id: 'm1-gates.3', title: 'AND',
    summary: 'AND outputs 1 only when both inputs are 1.',
    prerequisites: ['m1-gates.2'],
    intro: [
      '**AND** has two inputs. Its output is 1 **only when both inputs are 1**. If either input is 0, the output is 0.',
      'Its truth table has a single 1 in the output column: 00 → 0, 01 → 0, 10 → 0, 11 → 1.',
      'Picture two switches one after another on one wire, in **series**. The lamp lights only when switch A **and** switch B are both on.',
    ],
    terms: [
      { term: 'AND', meaning: 'A gate whose output is 1 only when all its inputs are 1.' },
      { term: 'Series', meaning: 'Connected one after another, so current must pass through both.' },
    ],
    lab: { id: 'gates', caption: 'Choose AND and press Next to walk all four rows: only the last row (A = 1, B = 1) outputs 1. Then try the 4-bit panel below: it applies AND to four pairs of bits at once, and a result bit is 1 only where both bits above it are 1. Ignore the line of code under it.' },
    internals: [
      '**Built from NAND.** In CMOS the natural gate is NAND (NOT AND, 4 transistors). An AND gate is usually a NAND followed by a NOT: 6 transistors in all.',
      '**Pass or block.** AND with 1 passes the other input unchanged. AND with 0 forces 0. A computer uses this to pick out some bits of a byte and clear the rest.',
    ],
    experiments: [
      'Example 1: A = 1, B = 1 → AND = 1. The only row with output 1.',
      'Example 2: A = 1, B = 0 → AND = 0. One 0 is enough to make the output 0.',
      'Example 3: The 4-bit panel with A = 1100 and B = 1010. Column by column, both are 1 only in the leftmost position, so the result is 1000.',
    ],
    debug: {
      brief: 'An alarm should sound (1) only when it is armed (1) AND a door is open (1). The designer uses an OR gate instead, and the alarm sounds as soon as it is armed, with every door shut. Why?',
      hint: 'What does OR output for armed = 1, door = 0? Choose OR in the lab and try it.',
      rootCause: 'OR outputs 1 when at least one input is 1, so armed alone sets it off. "Both must be true" is AND.',
      fix: 'Use AND: alarm = armed AND door_open.',
    },
    quiz: [
      { q: 'AND(1, 0) = ?', options: ['0', '1', '2', 'Undefined'], answer: 0, explain: 'AND needs both inputs to be 1. One 0 makes the output 0.' },
      { q: 'How many of the four rows of the AND truth table output 1?', options: ['1', '2', '3', '4'], answer: 0, explain: 'Only the row A = 1, B = 1.' },
      { q: 'Apply AND to each pair of bits: 1100 and 1010. What is the result?', options: ['1000', '1110', '0110', '0001'], answer: 0, explain: 'Column by column, the result is 1 only where both bits are 1: the leftmost column. 1110 would be OR.' },
      { q: 'One input of an AND gate is fixed at 1. What does the output do?', options: ['It equals the other input', 'It is always 1', 'It is always 0', 'It is the opposite of the other input'], answer: 0, explain: 'AND(1, X) is 1 when X is 1 and 0 when X is 0: X passes through unchanged.' },
    ],
    practical: { task: 'What is AND(1, 1)? (type 0 or 1)', accept: ['1'], hint: 'Are both inputs 1?', explain: 'Both inputs are 1, so AND outputs 1.' },
  }),

  L({
    id: 'm1-gates.4', title: 'OR',
    summary: 'OR outputs 1 when at least one input is 1.',
    prerequisites: ['m1-gates.3'],
    intro: [
      '**OR** has two inputs. Its output is 1 when **at least one** input is 1, including when both are. It outputs 0 only when both inputs are 0.',
      'Its truth table: 00 → 0, 01 → 1, 10 → 1, 11 → 1. Three rows output 1.',
      'Picture two switches side by side, in **parallel**, each able to complete the circuit. The lamp lights when switch A **or** switch B, or both, are on.',
    ],
    terms: [
      { term: 'OR', meaning: 'A gate whose output is 1 when at least one input is 1.' },
      { term: 'Parallel', meaning: 'Connected side by side, so current can pass through either one.' },
    ],
    lab: { id: 'gates', caption: 'Choose OR and press Next to walk all four rows: only the first row (A = 0, B = 0) outputs 0. In the 4-bit panel below, a result bit is 1 wherever at least one of the two bits above it is 1. Ignore the line of code under it.' },
    internals: [
      '**Built from NOR.** In CMOS, OR is usually a NOR (NOT OR, 4 transistors) followed by a NOT.',
      '**Force to 1.** OR with 1 always gives 1. OR with 0 passes the other input unchanged. A computer uses this to switch some bits of a byte on and leave the rest as they were.',
    ],
    experiments: [
      'Example 1: A = 0, B = 0 → OR = 0. The only row with output 0.',
      'Example 2: A = 1, B = 1 → OR = 1. "At least one" includes both.',
      'Example 3: The 4-bit panel with A = 1100 and B = 1010. A column is 0 only where both bits are 0 (the rightmost one), so the result is 1110.',
    ],
    debug: {
      brief: 'A hallway lamp should be on when switch A or switch B is on. The designer uses XOR (pick XOR in the lab). With both switches on, the lamp goes dark. Why?',
      hint: 'Compare the row A = 1, B = 1 for OR and for XOR in the lab.',
      rootCause: 'XOR outputs 1 only when the inputs differ, so 1 and 1 give 0. OR outputs 1 for that row too.',
      fix: 'Use OR: lamp = A OR B.',
    },
    quiz: [
      { q: 'OR(1, 1) = ?', options: ['1', '0', '2', 'Undefined'], answer: 0, explain: 'OR outputs 1 when at least one input is 1, and both count.' },
      { q: 'For which inputs does OR output 0?', options: ['Only A = 0, B = 0', 'Only A = 1, B = 1', 'Whenever the inputs differ', 'Never'], answer: 0, explain: 'OR is 0 only when no input is 1.' },
      { q: 'Apply OR to each pair of bits: 0101 and 0011. What is the result?', options: ['0111', '0001', '0110', '1000'], answer: 0, explain: 'A column is 1 if either bit is 1; only the leftmost column has two 0s. 0001 would be AND, 0110 XOR.' },
      { q: 'One input of an OR gate is fixed at 1. What does the output do?', options: ['It is always 1', 'It equals the other input', 'It is always 0', 'It is the opposite of the other input'], answer: 0, explain: 'With one input already 1, "at least one is 1" is always true.' },
    ],
    practical: { task: 'What is OR(0, 1)? (type 0 or 1)', accept: ['1'], hint: 'Is at least one input 1?', explain: 'One input is 1, so OR outputs 1.' },
  }),

  L({
    id: 'm1-gates.5', title: 'XOR',
    summary: 'XOR (exclusive OR) outputs 1 when its two inputs differ.',
    prerequisites: ['m1-gates.4'],
    intro: [
      '**XOR**, "exclusive OR", asks "are the inputs different?" **1 when the inputs differ, 0 when they match.** It is OR except that 1 and 1 give 0: one or the other, but not both.',
      'Its truth table: 00 → 0, 01 → 1, 10 → 1, 11 → 0.',
      'XOR is a **controlled NOT**: XOR with 1 flips the other input, XOR with 0 leaves it alone. Think of a staircase light with a switch at the top and one at the bottom. Flipping either switch changes the light.',
    ],
    terms: [
      { term: 'XOR (exclusive OR)', meaning: 'A gate whose output is 1 when its two inputs differ.' },
    ],
    lab: { id: 'gates', caption: 'Choose XOR and press Next to walk all four rows: the output is 1 exactly in the two middle rows, where A and B differ. In the 4-bit panel, set B to 1111 and watch the result become A with every bit flipped; set B to 0000 and the result equals A. Ignore the line of code under it.' },
    internals: [
      '**Half adder.** Add two 1-bit numbers: 0 + 0 = 0, 0 + 1 = 1, 1 + 0 = 1, and 1 + 1 = 10 in binary. The right-hand digit of the sum is exactly XOR of the two bits. The carry is exactly AND. That pair of gates is called a half adder.',
      '**Difference finder.** XOR two bytes and you get a 1 at every position where they differ and 0s where they match.',
    ],
    experiments: [
      'Example 1: XOR(1, 1) = 0. The inputs match, so the output is 0. This is the row where XOR differs from OR.',
      'Example 2: XOR with 1 flips: XOR(0, 1) = 1 and XOR(1, 1) = 0. XOR with 0 keeps: XOR(0, 0) = 0 and XOR(1, 0) = 1.',
      'Example 3: The 4-bit panel with A = 1100 and B = 1010. The columns differ in the middle two positions, so the result is 0110.',
    ],
    debug: {
      brief: 'A student fills in the XOR truth table and writes XOR(1, 1) = 1, "because at least one input is 1". Check the lab. What did they mix up?',
      hint: 'Which gate is "at least one input is 1"?',
      rootCause: '"At least one is 1" is the rule for OR. XOR is 1 only when the inputs differ, so XOR(1, 1) = 0.',
      fix: 'XOR(1, 1) = 0. The XOR output column is 0, 1, 1, 0.',
    },
    quiz: [
      { q: 'XOR(1, 1) = ?', options: ['0', '1', '2', 'Undefined'], answer: 0, explain: 'XOR outputs 1 only when the inputs differ. 1 and 1 are the same.' },
      { q: 'Apply XOR to each pair of bits: 1100 and 1010. What is the result?', options: ['0110', '1000', '1110', '0001'], answer: 0, explain: 'The result is 1 where the bits differ: the middle two columns. 1000 is AND and 1110 is OR.' },
      { q: 'One input of an XOR gate is fixed at 1. What does the output do?', options: ['It is the opposite of the other input', 'It equals the other input', 'It is always 1', 'It is always 0'], answer: 0, explain: 'XOR(1, 0) = 1 and XOR(1, 1) = 0: XOR with 1 works like NOT.' },
      { q: 'Adding two single bits, which gate gives the right-hand digit of the sum?', options: ['XOR', 'AND', 'OR', 'NOT'], answer: 0, explain: '1 + 1 = 10 in binary: right-hand digit 0 = XOR(1, 1), carry 1 = AND(1, 1).' },
    ],
    practical: { task: 'Apply XOR to each pair of bits of 1111 and 0101. Type the 4-bit result.', accept: ['1010'], hint: 'XOR with 1 flips the other bit.', explain: 'Every bit of the first value is 1, so the result is 0101 with every bit flipped: 1010.' },
  }),
];
