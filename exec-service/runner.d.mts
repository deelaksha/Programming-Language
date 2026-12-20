import type { RealRequest, RealResult } from '../lib/real/types';
export const IMAGE: string;
export const ISOLATION: 'docker' | 'bwrap';
export const LIMITS: {
  memory: string; cpus: string; pids: number; workTmpfs: string; wallSeconds: number; runSeconds: number;
  traceSteps: number; stepSeconds: number; sourceBytes: number; stdinBytes: number; concurrent: number;
  isolation: 'docker' | 'bwrap'; sanitizers: boolean;
};
export function activeRuns(): number;
export class BusyError extends Error {}
export class CancelledError extends Error {}
export class BadRequest extends Error {}
export function validate(body: unknown): Required<RealRequest>;
export function health(): Promise<{ ok: boolean; reason: string }>;
export function sweepStale(): Promise<void>;
export function runInSandbox(req: RealRequest, signal?: AbortSignal): Promise<RealResult>;
