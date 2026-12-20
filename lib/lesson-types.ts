// Structured lesson definition. Every "ready" lesson follows the mandatory A–J sequence;
// adding a lesson means adding data, not building a new page.

export type LabId =
  | 'signal' | 'bits' | 'positional' | 'baseconv' | 'adder' | 'signedunsigned' | 'twos'
  | 'overflow' | 'text' | 'float' | 'endian' | 'gates' | 'shift' | 'bitmask' | 'ethertype'
  // Module 7: recursion and data structures
  | 'recursion' | 'complexity' | 'dynarray' | 'linkedlist' | 'stackqueue' | 'hashtable' | 'tree' | 'heap' | 'trie'
  | 'graph' | 'unionfind' | 'bitset'
  // systems visualizations
  | 'cpu' | 'pipeline'
  | ModLabId;

/** Labs added per module (components/labs/m<N>/), named m<N>-<name>. */
export type ModLabId = `m${number}-${string}`;

export interface QuizQ {
  q: string;
  code?: string;
  options: string[];
  answer: number;
  explain: string;
}

export interface Lesson {
  id: string;
  module: number;
  title: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  status: 'ready' | 'planned';
  plannedStage?: number;
  summary: string;
  prerequisites: string[];                 // A. lesson ids
  intro: string[];                          // B. paragraphs (supports `code` and **bold**)
  terms?: { term: string; meaning: string }[]; // every new word introduced here
  lab?: { id: LabId; props?: Record<string, unknown>; caption: string }; // C/D/G interactive visual
  // D/E stepped C program. realOnly: uses C the simulator does not support, so it runs with gcc + gdb.
  program?: { code: string; note: string; realOnly?: boolean; stdin?: string };
  internals: string[];                      // F. how it works internally
  experiments: string[];                    // G. guided things to change
  debug: { brief: string; code?: string; realOnly?: boolean; hint: string; rootCause: string; fix: string }; // H
  quiz: QuizQ[];                            // I. prediction questions
  practical: { task: string; accept: string[]; hint: string; explain: string }; // J
  revisitedIn?: string[];
}

export interface ModuleDef {
  n: number;
  title: string;
  stage: number;
  blurb: string;
  lessons: Lesson[];
}
