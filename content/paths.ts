// The 16 modules grouped into learning paths (navigation only; module numbers are unchanged).
export interface LearningPath { id: string; title: string; short: string; modules: number[] }

export const PATHS: LearningPath[] = [
  { id: 'binary', title: 'Binary and digital fundamentals', short: 'Binary', modules: [1] },
  { id: 'arch', title: 'Digital electronics and computer architecture', short: 'Architecture', modules: [2] },
  { id: 'c', title: 'C programming and memory', short: 'C & memory', modules: [3, 4, 5, 6, 7, 10] },
  { id: 'os', title: 'Operating systems and Linux', short: 'OS & Linux', modules: [8, 9] },
  { id: 'net', title: 'Networking and socket programming', short: 'Networking', modules: [11] },
  { id: 'kernel', title: 'Kernel, drivers, ASIC and SONiC', short: 'Kernel → ASIC', modules: [12, 13, 14, 15, 16] },
];

export const pathOfModule = (n: number) => PATHS.find(p => p.modules.includes(n))!;
