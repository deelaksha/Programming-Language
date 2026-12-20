// Shapes produced by sandbox/tracer.py (Real C execution mode). Every value comes from gcc, gdb,
// strace or the kernel inside the sandbox; the client only rearranges it for display.

export interface RealVar {
  name: string; type: string; line: number; size: number; addr: number | null;
  bytes: number[] | null; display: string; isPointer?: boolean; pointsTo?: number;
  targetBytes?: number[] | null;
  /** pointer into a writable anonymous mapping or [heap]: the 8 bytes before the target (glibc chunk size field) */
  chunkField?: number;
  kind: 'param' | 'local' | 'static' | 'global'; notYetDeclared?: boolean;
  /** struct or union: its members as gdb reads them */
  fields?: RealField[];
}
export interface RealField { name: string; type: string; offset: number; size: number; display: string; pointsTo?: number; bitpos?: number; bits?: number }
/** a struct on the heap reached through pointers (and pointer members) */
export interface RealObject { addr: number; type: string; size: number; fields: RealField[]; bytes: number[] | null }
export interface RealFrame { func: string; user: boolean; line: number | null; pc: number; sp?: number; fp?: number; vars: RealVar[]; /** deep recursion: this frame's variables were not read */ varsOmitted?: boolean }
export interface RealStep {
  line: number | null; func: string; frames: RealFrame[]; globals: RealVar[];
  regs: Record<string, string>; pc: number; outLen: number; signal?: string; interrupted?: boolean;
  /** /proc/<pid>/maps, present only when it changed since the previous step */
  maps?: MapEntry[];
  /** heap structs reachable from pointer variables (tracer v2) */
  objects?: RealObject[];
}
export interface MapEntry { start: number; end: number; perms: string; path: string }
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
export type RealResponse = { ok: true; result: RealResult; ms: number } | { ok: false; error: string; unavailable?: boolean };
/** GET /api/run */
export interface ExecHealth { available: boolean; backend: 'remote' | 'local' | 'none'; reason: string }
