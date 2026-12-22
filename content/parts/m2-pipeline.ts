import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 2, status: 'ready' });

// m2-pipeline split into two one-idea parts, each built around the parent's pipeline lab.
// Architecture comes before the C course: the C programs are optional models, and each note says so.
export const parts: Lesson[] = [
  L({
    id: 'm2-pipeline.1', title: 'Pipeline',
    summary: 'A pipeline overlaps the stages of consecutive instructions like an assembly line. Data hazards make it stall unless results are forwarded.',
    prerequisites: ['m2-fde', 'm2-clock'],
    intro: [
      'Running fetch, decode, execute, memory and write-back for one instruction at a time leaves most of the hardware idle. A **pipeline** works like an assembly line: while instruction 1 is in execute (EX), instruction 2 is being decoded (ID) and instruction 3 fetched (IF). With 5 stages, up to 5 instructions are in flight, and ideally one finishes every clock cycle.',
      'Each instruction still takes 5 cycles from start to end: its **latency**. But the instructions finished per cycle, the **throughput**, can be up to 5 times higher. **Pipelining improves throughput, not latency.** For n instructions an ideal 5-stage pipeline needs 5 cycles to fill, then one more cycle per instruction: 5 + (n − 1). Cycles per instruction (**CPI**) gets close to 1.',
      'A **hazard** is anything that stops the next instruction from moving on in the next cycle. A **data hazard** (read-after-write, **RAW**) happens when an instruction needs a result the one before it has not written yet. The simple cure is to **stall**: hold the instruction and let an empty slot (a **bubble**) move down the pipeline. The better cure is **forwarding**: send the result straight from the end of EX into the next instruction\'s EX.',
      'A value loaded from memory only exists after the MEM stage. An instruction that uses it immediately still waits one cycle, even with forwarding: the **load-use hazard**.',
    ],
    terms: [
      { term: 'Pipeline', meaning: 'Overlapping the stages of consecutive instructions, like an assembly line.' },
      { term: 'Latency / throughput', meaning: 'Time for one instruction / instructions completed per unit of time.' },
      { term: 'Hazard', meaning: 'A situation that stops the next instruction from going on in the next cycle.' },
      { term: 'Data hazard (RAW)', meaning: 'Read-after-write: an instruction needs a result that is not written yet.' },
      { term: 'Stall / bubble', meaning: 'Holding an instruction for a cycle / the empty slot that moves down the pipeline.' },
      { term: 'Forwarding (bypassing)', meaning: 'Feeding a result directly from a later stage back into the ALU input.' },
      { term: 'Load-use hazard', meaning: 'Using a loaded value in the very next instruction: one stall even with forwarding.' },
      { term: 'CPI', meaning: 'Cycles per instruction: total cycles ÷ instructions. An ideal pipeline gets close to 1.' },
    ],
    lab: { id: 'm2-pipe', props: { program: 'loop', predictor: 'static' }, caption: 'Pick "Independent instructions" and turn pipelining off and on: compare the cycle counts. Then pick "Dependent chain (RAW)" and turn forwarding off and on: count the stall cycles. Last, pick "Load-use hazard": with forwarding on, one stall remains. Leave the branch predictor alone until the next part.' },
    program: {
      code: `#include <stdio.h>\n\n// Cycles for n instructions in a 5-stage processor, one at a time\n// and pipelined (ideal case: no hazards).\nint main(void) {\n    int stages = 5;\n    int counts[4] = {1, 2, 10, 100};\n    for (int i = 0; i < 4; i++) {\n        int n = counts[i];\n        int one_at_a_time = stages * n;\n        int pipelined = stages + (n - 1);   // fill once, then one finishes per cycle\n        printf("%3d instructions: %3d cycles one at a time, %3d pipelined\\n",\n               n, one_at_a_time, pipelined);\n    }\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: run it and compare the columns. For one instruction a pipeline gains nothing (5 cycles either way). For 100 instructions it needs 104 cycles instead of 500, because after the first 5 cycles one instruction finishes every cycle.',
    },
    internals: [
      '**Advance.** Between the stages sit **pipeline registers** that hold each instruction\'s partial results. On every clock edge, every instruction moves one stage on together. The clock period is set by the slowest stage, so designers split the work into stages of similar length.',
      '**Forward.** Forwarding is extra wiring plus multiplexers in front of the ALU. If the instruction in EX needs a register that the instruction ahead of it is about to write, the hardware takes the value from the pipeline register instead of the register file.',
      '**Stall.** Stalls are only needed when the value does not exist anywhere yet, as with a load followed immediately by its use.',
      '**Real cores (optional).** They have many more stages than 5 (often well over 10; the number varies by CPU). They are also **superscalar** (several instructions per stage per cycle) and **out-of-order**: they look ahead and run any instruction whose inputs are ready, then commit results in program order.',
    ],
    experiments: [
      'Example 1: 10 independent instructions in an ideal 5-stage pipeline take 5 + 9 = 14 cycles; one at a time they would take 50.',
      'Example 2: `li r1, 5` then `add r2, r1, r1`. Without forwarding, add waits in ID until li has written r1 back, which adds stall cycles. With forwarding, the 5 leaves li\'s EX stage and goes straight into add\'s EX: no stall.',
      'Example 3: `lw r1, 0(r0)` then `add r2, r1, r1`. The loaded value appears only at the end of MEM, one cycle after add would need it in EX. Even with forwarding, add waits one cycle: the load-use hazard.',
      'In the lab, run "Dependent chain (RAW)" with forwarding off, then on. How many stall cycles disappear, and how does CPI change?',
    ],
    debug: {
      brief: 'A cycle calculator for an ideal 5-stage pipeline says one instruction takes 6 cycles. You do not need to read the C yet: run it and compare its output with the formula 5 + (n − 1).',
      code: `#include <stdio.h>\n\nint main(void) {\n    int stages = 5;\n    for (int n = 1; n <= 3; n++) {\n        int pipelined = stages + n;     // BUG\n        printf("%d instructions: %d cycles\\n", n, pipelined);\n    }\n    return 0;\n}\n`,
      hint: 'How many cycles does a single instruction need to pass through 5 stages?',
      rootCause: 'The first instruction needs all 5 cycles to fill the pipeline; each of the other n − 1 instructions finishes one cycle after the one before. The total is 5 + (n − 1). The code adds n instead of n − 1, so every answer is one cycle too high.',
      fix: 'int pipelined = stages + (n - 1);',
    },
    quiz: [
      { q: 'An ideal 5-stage pipeline runs 100 independent instructions. About how many cycles does it take?', options: ['104', '500', '100', '20'], answer: 0, explain: '5 cycles to fill, then one instruction completes per cycle: 5 + 99 = 104.' },
      { q: 'With forwarding, why does `lw r1, 0(r0)` followed by `add r2, r1, r1` still stall one cycle?', options: ['The loaded value only exists after MEM, one cycle after add needs it in EX', 'Forwarding does not work for adds', 'Loads always take 10 cycles', 'r1 is a special register'], answer: 0, explain: 'That is the load-use hazard.' },
      { q: 'What does pipelining improve?', options: ['Throughput: more instructions finished per cycle', 'The latency of each single instruction', 'The size of the cache', 'The number of registers'], answer: 0, explain: 'Each instruction still passes through every stage; the gain comes from overlapping them.' },
      { q: 'What is forwarding?', options: ['Sending a result from a later stage straight to the ALU input of the next instruction', 'Fetching instructions before they are needed', 'Skipping the write-back stage', 'Running two programs at once'], answer: 0, explain: 'It removes most data-hazard stalls without waiting for write-back.' },
    ],
    practical: { task: 'In an ideal 5-stage pipeline, what is the minimum number of cycles for 10 independent instructions? (number)', accept: ['14'], hint: 'Fill time + one per instruction after the first.', explain: '5 + (10 − 1) = 14 cycles.' },
  }),

  L({
    id: 'm2-pipeline.2', title: 'Branch prediction',
    summary: 'The CPU guesses which way a branch goes so the pipeline can keep fetching. A wrong guess flushes work; a 2-bit counter guesses loops well.',
    prerequisites: ['m2-pipeline.1'],
    intro: [
      'A **branch** decides which instruction comes next: it is **taken** (jumps to its target) or **not taken** (falls through). A **control hazard** arises because the pipeline must fetch the next instruction before the branch is worked out in EX. Waiting would waste cycles on every branch, so the CPU guesses the outcome and keeps fetching along the guessed path. That is **branch prediction**.',
      'If the guess was wrong (a **misprediction**), the wrong-path instructions are **flushed** (thrown away) and fetching restarts at the right address. In the lab\'s 5-stage model that costs 2 cycles. In a real deep pipeline it costs more, often on the order of 10 to 20 cycles; the exact number varies by CPU.',
      'A classic predictor is the **2-bit saturating counter** kept for each branch. Values 0 and 1 predict "not taken", 2 and 3 predict "taken". A taken branch adds 1 (stopping at 3), a not-taken branch subtracts 1 (stopping at 0). **It takes two wrong guesses in a row to change its mind**, so a loop branch taken many times and not taken once at the end is mispredicted only once per loop.',
    ],
    terms: [
      { term: 'Branch', meaning: 'An instruction that chooses which instruction runs next.' },
      { term: 'Taken / not taken', meaning: 'The branch jumps to its target / execution falls through to the next instruction.' },
      { term: 'Control hazard', meaning: 'Not knowing the next instruction to fetch until a branch is resolved.' },
      { term: 'Branch prediction', meaning: 'Guessing a branch\'s outcome (and target) so fetching can continue.' },
      { term: 'Misprediction / flush', meaning: 'A wrong guess / discarding the wrong-path instructions.' },
      { term: '2-bit saturating counter', meaning: 'A predictor state 0–3 that moves one step per outcome and sticks at the ends.' },
    ],
    lab: { id: 'm2-pipe', props: { program: 'loop', predictor: 'static' }, caption: 'A loop whose bne is taken N − 1 times. With "always not taken" every taken branch flushes 2 instructions. Switch to the 1-bit predictor, then to the 2-bit counter, and compare the misprediction counts and total cycles for N = 2, 4 and 6.' },
    program: {
      code: `#include <stdio.h>\n\n// Two predictors watch ONE branch: a loop that runs 4 times, entered 3 times.\nint outcome[12] = {1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0};   // 1 = taken\n\nint main(void) {\n    int last = 1;       // 1-bit predictor: "same as last time"\n    int counter = 2;    // 2-bit counter: 0,1 predict not taken; 2,3 predict taken\n    int miss1 = 0, miss2 = 0;\n    for (int i = 0; i < 12; i++) {\n        int p1 = last, p2 = counter >= 2, t = outcome[i];\n        if (p1 != t) miss1++;\n        if (p2 != t) miss2++;\n        last = t;\n        if (t && counter < 3) counter++;     // saturate at 3\n        if (!t && counter > 0) counter--;    // saturate at 0\n        printf("branch %2d: actual %d | 1-bit guess %d%s | 2-bit guess %d%s\\n",\n               i, t, p1, p1 != t ? " MISS" : "", p2, p2 != t ? " MISS" : "");\n    }\n    printf("mispredictions: 1-bit = %d, 2-bit = %d (of 12)\\n", miss1, miss2);\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: run it and read the MISS marks. The branch is taken 3 times, then not taken, three times over. The 1-bit predictor misses twice per loop (at the exit, and again at the next entry because it remembers "not taken"); the 2-bit counter misses only at each exit.',
    },
    internals: [
      '**Predict at fetch.** Prediction happens long before the branch reaches EX. Besides the direction, the CPU must guess where a taken branch goes: a **branch target buffer** remembers the targets of recent taken branches, and a **return stack buffer** predicts where a return instruction will go.',
      '**Learn patterns.** Real predictors combine many counters with a history of recent branch outcomes, so they can learn patterns such as "taken, not taken, taken, not taken" that defeat a single 2-bit counter. On ordinary code they guess the great majority of branches right; how well depends on the CPU and the program.',
      '**Avoid or exploit (optional).** Branches whose outcome depends on random data are mispredicted about half the time and are expensive. Compilers sometimes replace a short branch with branch-free code (on x86-64, a conditional move `cmov`). Speculatively running instructions past a predicted branch is also what made the Spectre family of attacks possible.',
    ],
    experiments: [
      'Example 1: A 2-bit counter at 3 (strongly taken) sees one not-taken branch: it drops to 2, which still predicts taken. The next taken branch is guessed right.',
      'Example 2: A loop branch taken 9 times, then not taken once. "Always not taken" mispredicts 9 times; a 2-bit counter that starts at 2 mispredicts once, at the exit.',
      'Example 3: A branch alternates taken, not taken, taken, not taken. A 2-bit counter starting at 2 goes 3, 2, 3, 2 … and keeps predicting taken: wrong half the time. Such patterns need predictors that use history.',
      'In the lab, with the loop program and N = 6, compare the three predictors\' misprediction counts. Each misprediction adds how many cycles?',
    ],
    debug: {
      brief: 'A "2-bit counter" predictor performs as badly as a 1-bit one (5 misses of 12). You do not need to read the C yet: run it and watch how counter changes after three taken branches in a row.',
      code: `#include <stdio.h>\n\nint outcome[12] = {1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0};\n\nint main(void) {\n    int counter = 2, miss = 0;\n    for (int i = 0; i < 12; i++) {\n        int guess = counter >= 2;\n        if (guess != outcome[i]) miss++;\n        // BUG: a 2-bit counter that wraps around instead of saturating\n        if (outcome[i]) counter = (counter + 1) % 4;\n        else counter = (counter + 3) % 4;\n    }\n    printf("mispredictions: %d of 12\\n", miss);\n    return 0;\n}\n`,
      hint: 'What happens to counter on a taken branch when it is already 3?',
      rootCause: 'The update wraps around with % 4, so a taken branch at counter 3 goes to 0 ("strongly not taken"). A saturating counter must stay at 3 on taken and at 0 on not taken.',
      fix: 'if (outcome[i] && counter < 3) counter++; if (!outcome[i] && counter > 0) counter--;',
    },
    quiz: [
      { q: 'A 2-bit counter is at 3 (strongly taken). The branch is not taken once, then comes again. What is predicted?', options: ['Taken (the counter went 3 → 2)', 'Not taken', 'It is random', 'Nothing until the counter resets'], answer: 0, explain: 'One not-taken outcome only moves it to 2, which still predicts taken.' },
      { q: 'What does a misprediction cost in a pipeline?', options: ['The wrong-path instructions are flushed and fetching restarts: several lost cycles', 'The program crashes', 'Nothing, the result is just discarded later', 'The branch is executed twice'], answer: 0, explain: 'The work fetched along the wrong path is thrown away.' },
      { q: 'Why does the CPU predict branches instead of waiting?', options: ['Fetching must continue before the branch is resolved, or every branch would leave the pipeline idle', 'Branches cannot be executed at all', 'Prediction makes each instruction shorter', 'It saves memory'], answer: 0, explain: 'Waiting for every branch would insert bubbles each time.' },
      { q: 'A loop branch is taken 3 times, then not taken, and the loop is entered again. How often per loop does a 1-bit "same as last time" predictor miss, once it is warmed up?', options: ['Twice', 'Once', 'Never', 'Four times'], answer: 0, explain: 'It misses at the exit, then again on the first branch of the next loop because it remembers "not taken".' },
    ],
    practical: { task: 'A 2-bit counter is at 1. The branch is taken once. What value does the counter hold now? (number)', accept: ['2', 'two'], hint: 'A taken branch adds 1, up to 3.', explain: '1 + 1 = 2, so the next prediction is "taken".' },
  }),
];
