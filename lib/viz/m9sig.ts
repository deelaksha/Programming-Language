// Model of signal generation and delivery to one process, for the m9-signals lab.
// Signal numbers are the Linux x86-64 ones. Standard signals do not queue: a second instance
// that arrives while one is pending is merged into it. Real-time signals (SIGRTMIN+n) queue.

export type Action = 'term' | 'core' | 'ign' | 'stop' | 'cont';
export interface SigInfo { name: string; num: number; def: Action; what: string }

export const SIGNALS: SigInfo[] = [
  { name: 'HUP', num: 1, def: 'term', what: 'terminal hung up; daemons often use it to reload their configuration' },
  { name: 'INT', num: 2, def: 'term', what: 'Ctrl+C in the terminal' },
  { name: 'QUIT', num: 3, def: 'core', what: 'Ctrl+\\ in the terminal' },
  { name: 'KILL', num: 9, def: 'term', what: 'kill -9: cannot be caught, blocked or ignored' },
  { name: 'USR1', num: 10, def: 'term', what: 'free for the program to use' },
  { name: 'SEGV', num: 11, def: 'core', what: 'invalid memory access' },
  { name: 'USR2', num: 12, def: 'term', what: 'free for the program to use' },
  { name: 'PIPE', num: 13, def: 'term', what: 'write to a pipe or socket with no reader' },
  { name: 'ALRM', num: 14, def: 'term', what: 'timer set by alarm() expired' },
  { name: 'TERM', num: 15, def: 'term', what: 'polite request to terminate (the default of the kill command)' },
  { name: 'CHLD', num: 17, def: 'ign', what: 'a child stopped or exited' },
  { name: 'CONT', num: 18, def: 'cont', what: 'continue a stopped process' },
  { name: 'STOP', num: 19, def: 'stop', what: 'stop the process: cannot be caught, blocked or ignored' },
  { name: 'TSTP', num: 20, def: 'stop', what: 'Ctrl+Z in the terminal' },
  { name: 'RTMIN', num: 34, def: 'term', what: 'first real-time signal: instances queue, none are merged' },
];
export const sigByName = (n: string) => SIGNALS.find(s => s.name === n.toUpperCase().replace(/^SIG/, ''));

export type Disp = 'default' | 'ignore' | 'handler';
export interface SigState {
  proc: 'running' | 'stopped' | 'dead';
  death?: string;
  disp: Record<string, Disp>;
  mask: string[];
  pending: Record<string, number>;      // signal name -> instances waiting (max 1 for standard signals)
  handled: Record<string, number>;      // how often the handler ran
}
export type EvKind = 'setup' | 'send' | 'deliver' | 'merge' | 'discard' | 'block' | 'die' | 'error';
export interface SigStep { line: number; text: string; kind: EvKind; sig?: string; note: string; tone?: 'ok' | 'warn' | 'err'; st: SigState; deliveries: string[] }

const isDead = (s: SigState) => s.proc === 'dead';
const unblockable = (n: string) => n === 'KILL' || n === 'STOP';
const clone = (s: SigState): SigState => JSON.parse(JSON.stringify(s));

export function initialSig(): SigState {
  return { proc: 'running', disp: {}, mask: [], pending: {}, handled: {} };
}

/** Deliver every pending signal that is not blocked, lowest number first (as Linux does for standard signals). */
function deliverPending(s: SigState, log: string[]): string[] {
  const notes: string[] = [];
  for (;;) {
    if (s.proc !== 'running') break;
    const ready = SIGNALS.filter(x => (s.pending[x.name] ?? 0) > 0 && !s.mask.includes(x.name));
    if (!ready.length) break;
    const sig = ready[0];
    s.pending[sig.name]--; if (!s.pending[sig.name]) delete s.pending[sig.name];
    notes.push(act(s, sig, log));
  }
  return notes;
}

function act(s: SigState, sig: SigInfo, log: string[]): string {
  const d = s.disp[sig.name] ?? 'default';
  if (d === 'handler') {
    s.handled[sig.name] = (s.handled[sig.name] ?? 0) + 1; log.push(sig.name);
    return `SIG${sig.name} delivered: the kernel interrupts the program wherever it is, runs the handler (run #${s.handled[sig.name]}), then the program continues where it was.`;
  }
  if (d === 'ignore') return `SIG${sig.name} delivered, but its disposition is SIG_IGN: it is thrown away.`;
  switch (sig.def) {
    case 'ign': return `SIG${sig.name} delivered with the default action "ignore": nothing happens.`;
    case 'cont': return `SIG${sig.name}: default action "continue" — the process is not stopped, so nothing changes.`;
    case 'stop': s.proc = 'stopped'; log.push(sig.name); return `SIG${sig.name}: default action "stop". The process is frozen (state T in ps) until it gets SIGCONT.`;
    default:
      s.proc = 'dead'; s.death = `killed by SIG${sig.name} (${sig.num})${sig.def === 'core' ? ', core dumped' : ''}`; log.push(sig.name);
      return `SIG${sig.name}: no handler, so the default action runs: ${sig.def === 'core' ? 'terminate and write a core dump' : 'terminate'}. The parent's wait() reports WIFSIGNALED with WTERMSIG = ${sig.num}; a shell shows exit status ${128 + sig.num}.`;
  }
}

/** Run a script: `handle SIG`, `ignore SIG`, `default SIG`, `block SIG`, `unblock SIG`, `send SIG [count]`. */
export function runSigScript(script: string): { steps: SigStep[]; error?: string } {
  let s = initialSig();
  const steps: SigStep[] = [];
  const lines = script.split('\n');
  for (let ln = 0; ln < lines.length; ln++) {
    const raw = lines[ln].replace(/#.*$/, '').trim();
    if (!raw) continue;
    const [cmd, name, cnt] = raw.split(/\s+/);
    const sig = name ? sigByName(name) : undefined;
    if (!['handle', 'ignore', 'default', 'block', 'unblock', 'send'].includes(cmd))
      return { steps, error: `line ${ln + 1}: unknown command "${cmd}" (use handle, ignore, default, block, unblock or send)` };
    if (!sig) return { steps, error: `line ${ln + 1}: unknown signal "${name ?? ''}" (try ${SIGNALS.map(x => x.name).join(', ')})` };
    const st = clone(s); const deliveries: string[] = [];
    const push = (kind: EvKind, note: string, tone?: SigStep['tone']) => { steps.push({ line: ln + 1, text: raw, kind, sig: sig.name, note, tone, st: clone(st), deliveries }); s = st; };
    if (st.proc === 'dead' && cmd !== 'send') { push('error', `The process is already dead (${st.death}); it cannot run any more code.`, 'err'); continue; }
    switch (cmd) {
      case 'handle': case 'ignore': case 'default': {
        if (unblockable(sig.name) && cmd !== 'default') { push('error', `sigaction(SIG${sig.name}, ...) fails with EINVAL: SIGKILL and SIGSTOP can never be caught or ignored. This guarantees an administrator can always stop or kill a process.`, 'err'); break; }
        st.disp[sig.name] = cmd === 'handle' ? 'handler' : cmd === 'ignore' ? 'ignore' : 'default';
        const extra = cmd === 'ignore' && st.pending[sig.name] ? ' The pending instance is discarded too.' : '';
        if (cmd === 'ignore') delete st.pending[sig.name];
        push('setup', cmd === 'handle' ? `sigaction(SIG${sig.name}, &sa, NULL) installs a handler function. From now on SIG${sig.name} runs our code instead of the default action (${sig.def}).`
          : cmd === 'ignore' ? `SIG${sig.name} is set to SIG_IGN: future instances are discarded.${extra}` : `SIG${sig.name} is back to SIG_DFL, its default action: ${sig.def}.`);
        break;
      }
      case 'block': {
        if (unblockable(sig.name)) { push('error', `SIG${sig.name} cannot be blocked: sigprocmask silently leaves it out of the mask.`, 'warn'); break; }
        if (!st.mask.includes(sig.name)) st.mask.push(sig.name);
        push('block', `sigprocmask(SIG_BLOCK, {SIG${sig.name}}) adds it to the signal mask. A blocked signal is not lost: it waits as PENDING until it is unblocked.`);
        break;
      }
      case 'unblock': {
        st.mask = st.mask.filter(x => x !== sig.name);
        const notes = deliverPending(st, deliveries);
        push(notes.length ? 'deliver' : 'block', `sigprocmask(SIG_UNBLOCK, {SIG${sig.name}}) removes it from the mask.${notes.length ? ' Pending signals are delivered before sigprocmask returns: ' + notes.join(' ') : ' Nothing of that kind was pending.'}`, st.proc === 'dead' ? 'err' : notes.length ? 'ok' : undefined);
        break;
      }
      case 'send': {
        const times = Math.max(1, Math.min(5, Number(cnt) || 1));
        for (let k = 0; k < times; k++) {
          const label = `kill(pid, SIG${sig.name})${times > 1 ? ` #${k + 1}` : ''}`;
          if (st.proc === 'dead') { push('error', `${label} fails with ESRCH: the process no longer exists.`, 'err'); continue; }
          const disp = st.disp[sig.name] ?? 'default';
          if (sig.name === 'KILL') { st.proc = 'dead'; st.death = 'killed by SIGKILL (9)'; deliveries.push('KILL'); push('die', `${label}: SIGKILL is never blocked, caught or ignored. The kernel terminates the process immediately, even if it is stopped. It gets no chance to clean up.`, 'err'); continue; }
          if (sig.name === 'CONT' && st.proc === 'stopped') {
            st.proc = 'running';
            const notes = deliverPending(st, deliveries);
            if (disp === 'handler' && !st.mask.includes('CONT')) { st.handled.CONT = (st.handled.CONT ?? 0) + 1; deliveries.push('CONT'); }
            push('deliver', `${label}: SIGCONT always resumes a stopped process, even when it is blocked or handled.${disp === 'handler' && !st.mask.includes('CONT') ? ' Then the handler runs.' : ''}${notes.length ? ' Signals that were pending while it was stopped are now delivered: ' + notes.join(' ') : ''}`, 'ok');
            continue;
          }
          if (sig.name === 'STOP') { st.proc = 'stopped'; deliveries.push('STOP'); push('deliver', `${label}: the process is stopped. Only SIGCONT (or SIGKILL) gets it going again; other signals wait as pending.`, 'warn'); continue; }
          const ignored = disp === 'ignore' || (disp === 'default' && sig.def === 'ign');
          if (ignored && !st.mask.includes(sig.name)) { push('discard', `${label}: SIG${sig.name} is ignored (${disp === 'ignore' ? 'SIG_IGN' : 'its default action is to ignore'}), so the kernel discards it right away.`); continue; }
          if (st.mask.includes(sig.name) || st.proc === 'stopped') {
            const rt = sig.num >= 34;
            if (st.pending[sig.name] && !rt) { push('merge', `${label}: SIG${sig.name} is already pending. A standard signal is a single bit, not a counter, so this instance MERGES with the pending one and is effectively lost.`, 'warn'); continue; }
            st.pending[sig.name] = (st.pending[sig.name] ?? 0) + 1;
            push('send', `${label}: ${st.proc === 'stopped' ? 'the process is stopped' : `SIG${sig.name} is blocked`}, so it is marked PENDING${rt ? ` (real-time signals queue: ${st.pending[sig.name]} waiting)` : ''}.`);
            continue;
          }
          const note = act(st, sig, deliveries);
          const died = isDead(st);
          push(died ? 'die' : 'deliver', `${label}: ${note}`, died ? 'err' : disp === 'handler' ? 'ok' : undefined);
        }
        break;
      }
    }
  }
  return { steps };
}

export const SIG_PRESETS: Record<string, { label: string; script: string }> = {
  basics: { label: 'Handler vs default action', script: `handle USR1
send USR1
send USR2` },
  block: { label: 'Block, pending, unblock', script: `handle USR1
block USR1
send USR1
unblock USR1` },
  merge: { label: 'Standard signals merge', script: `handle USR1
block USR1
send USR1 3
unblock USR1
handle RTMIN
block RTMIN
send RTMIN 3
unblock RTMIN` },
  ignore: { label: 'Ignore, and what cannot be ignored', script: `ignore INT
send INT
ignore KILL
send CHLD
send TERM` },
  stop: { label: 'Stop and continue', script: `handle USR1
send TSTP
send USR1
send CONT
send KILL` },
};
