// Shapes produced by sandbox/tracer.py (Real C execution mode). Every value comes from gcc, gdb,
// strace or the kernel inside the sandbox; the client only rearranges it for display.

export interface RealVar {
  name: string; type: string; line: number; size: number; addr: number | null;
  bytes: number[] | null; display: string; isPointer?: boolean; pointsTo?: number;
  targetBytes?: number[] | null;
  kind: 'param' | 'local' | 'static' | 'global'; notYetDeclared?: boolean;
}
export interface RealFrame { func: string; user: boolean; line: number | null; pc: number; sp?: number; fp?: number; vars: RealVar[] }
export interface RealStep {
  line: number | null; func: string; frames: RealFrame[]; globals: RealVar[];
  regs: Record<string, string>; pc: number; outLen: number; signal?: string; interrupted?: boolean;
}
export interface Syscall { pid: number; name: string; args: string; ret: string }
export interface RealResult {
  versions: string[];
  compile: { ok: boolean; output: string };
  run?: { exitCode: number | null; stdout: string; stderr: string; syscalls: Syscall[] };
  sanitizer?: { exitCode: number | null; stdout: string; stderr: string; compile: string };
  trace?: {
    aslr: boolean; unbuffered: boolean; steps: RealStep[];
    asm: Record<string, { addr: number; asm: string; line: number | null; bytes: string }[]>;
    sections: { start: number; end: number; name: string }[];
    maps: { start: number; end: number; perms: string; path: string }[];
    stopReason: string; exitCode: number | null; stdout: string; stderr: string;
  };
}
export interface RealRequest { code: string; std?: 'c99' | 'c11' | 'c17' | 'c2x'; sanitize?: boolean; stdin?: string }
export type RealResponse = { ok: true; result: RealResult; ms: number } | { ok: false; error: string };
