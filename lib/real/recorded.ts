// Recorded Real-mode runs (scripts/record-runs.ts): genuine gcc + gdb traces captured in the sandbox,
// replayed only for the unmodified lesson program and always labeled as recordings.
import type { RealResult } from './types';

export interface Recording { lessonId: string; hash: string; recordedAt: string; std: string; result: RealResult }

let index: Promise<Record<string, string>> | null = null;
export function recordingIndex() {
  index ??= fetch('/recorded/index.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  return index;
}

export async function hasRecording(lessonId: string) { return !!(await recordingIndex())[lessonId]; }

export async function loadRecording(lessonId: string): Promise<Recording> {
  const r = await fetch(`/recorded/${lessonId}.json.gz`);
  if (!r.ok) throw new Error(`no recording for ${lessonId}`);
  const buf = new Uint8Array(await r.arrayBuffer());
  // some hosts already decode gzip in transit: only decompress real gzip bytes (magic 1f 8b)
  let text: string;
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    const ds = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    text = await new Response(ds).text();
  } else text = new TextDecoder().decode(buf);
  return JSON.parse(text);
}
