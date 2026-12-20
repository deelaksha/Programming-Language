'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { useOpLab } from '../ds/useOpLab';
import { FS_INFO, newVfs, traceVfs, VfsOp, checkAccess, modeString } from '@/lib/viz/m8-vfs';

/* ---------------- fd table → open file description → inode → filesystem ---------------- */
function FdLab({ devices }: { devices: boolean }) {
  const init = useMemo(() => () => newVfs(devices), [devices]);
  const L = useOpLab(init, traceVfs, devices
    ? 'fds 0, 1 and 2 share one open file description of your terminal. Open /dev/null, /dev/zero, /proc/self/status or the sysfs file, then read and write them: the path looks the same, but a different filesystem or driver answers.'
    : 'fds 0, 1 and 2 share one open file description of your terminal. Try: open /tmp/demo.txt rw (fd 3), write 11 to fd 3, dup fd 3, open the file again r (fd 5), lseek fd 4 to 0, then fork.');
  const s = L.st.s;
  const paths = s.inodes.filter(i => i.path !== '/dev/pts/0').map(i => i.path);
  const [path, setPath] = useState(paths[0]);
  const [flags, setFlags] = useState<'r' | 'w' | 'rw'>('rw');
  const [fd, setFd] = useState(3);
  const [n, setN] = useState(11);
  const [proc, setProc] = useState(0);
  const run = (op: VfsOp) => L.run(op);
  const f = s.focus;
  return (
    <LabFrame title={devices ? 'One interface, many back ends: files, devices, /proc and /sys' : 'File descriptors, open files and inodes'} kind="sim"
      objective="Run file system calls and follow each fd through the kernel's three tables down to the filesystem that does the work.">
      <p className="small muted">Teaching model of the Linux VFS. Device numbers for /dev/null and /dev/zero and the sysfs text are real; inode numbers and sizes are examples.</p>
      <div className="lab-inputs" role="group" aria-label="System call">
        {L.final.procs.length > 1 && <div className="seg sm" role="group" aria-label="Process">
          {L.final.procs.map((p, k) => <button key={k} className={proc === k ? 'on' : ''} aria-pressed={proc === k} onClick={() => setProc(k)}>{p.name}</button>)}</div>}
        <select value={path} onChange={e => setPath(e.target.value)} aria-label="Path">{paths.map(p => <option key={p}>{p}</option>)}</select>
        <select value={flags} onChange={e => setFlags(e.target.value as 'r' | 'w' | 'rw')} aria-label="Open flags">
          <option value="r">O_RDONLY</option><option value="w">O_WRONLY</option><option value="rw">O_RDWR</option></select>
        <button className="small primary" onClick={() => run({ kind: 'open', proc, path, flags })}>open</button>
      </div>
      <div className="lab-inputs" role="group" aria-label="Operations on a descriptor">
        <label className="small">fd <input type="number" min={0} max={9} value={fd} onChange={e => setFd(Math.max(0, Math.min(9, +e.target.value || 0)))} style={{ width: 50 }} /></label>
        <label className="small">bytes <input type="number" min={1} max={99} value={n} onChange={e => setN(Math.max(1, Math.min(99, +e.target.value || 1)))} style={{ width: 54 }} /></label>
        <button className="small" onClick={() => run({ kind: 'read', proc, fd, n })}>read</button>
        <button className="small" onClick={() => run({ kind: 'write', proc, fd, n })}>write</button>
        <button className="small" onClick={() => run({ kind: 'dup', proc, fd })}>dup</button>
        <button className="small" onClick={() => run({ kind: 'lseek0', proc, fd })}>lseek to 0</button>
        <button className="small" onClick={() => run({ kind: 'close', proc, fd })}>close</button>
        {!devices && <button className="small" onClick={() => run({ kind: 'fork' })} disabled={L.final.procs.length > 1}>fork()</button>}
        <button className="small" onClick={() => { L.reset(); setProc(0); }}>reset</button>
      </div>
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <div className="m8-vfs" aria-label="Kernel tables">
        <div className="m8-col">
          <h4 className="small">fd tables (per process)</h4>
          {s.procs.map((p, pk) => (
            <div key={pk} className={`m8-box ${f.proc === pk ? 'on' : ''}`}>
              <div className="tiny muted">{p.name} (uid {p.uid})</div>
              {p.fds.map((o, k) => (
                <div key={k} className={`m8-row ${f.proc === pk && f.fd === k ? 'cur' : ''} ${o === null ? 'free' : ''}`}>
                  <span className="mono">fd {k}</span><span className="mono">{o === null ? 'free' : `→ #${o}`}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="m8-col">
          <h4 className="small">open file descriptions</h4>
          {s.ofds.map(o => (
            <div key={o.id} className={`m8-box m8-row-box ${f.ofd === o.id ? 'on' : ''}`}>
              <b className="mono">#{o.id}</b> <span className="mono small">offset {o.offset} · {o.flags} · refs {o.refs}</span>
              <div className="mono tiny">→ inode {o.ino}</div>
            </div>
          ))}
        </div>
        <div className="m8-col">
          <h4 className="small">inodes → filesystem</h4>
          {s.inodes.map(i => (
            <div key={i.ino} className={`m8-box m8-row-box ${f.ino === i.ino ? 'on' : ''}`}>
              <b className="mono">{i.ino}</b> <span className="small">{i.path}</span>
              <div className="tiny mono">{i.type === 'char' ? `char device ${i.rdev}` : i.type} · size {i.size} · {modeString(i.mode)} · uid {i.uid}</div>
              <div className="tiny muted">{i.fs}: {FS_INFO[i.fs]}. {i.note}</div>
            </div>
          ))}
        </div>
      </div>
    </LabFrame>
  );
}

/* ---------------- permission check ---------------- */
const BITS = ['r', 'w', 'x'];
function PermLab() {
  const [uid, setUid] = useState(1000);
  const [gid, setGid] = useState(1000);
  const [cap, setCap] = useState(false);
  const [fuid, setFuid] = useState(0);
  const [fgid, setFgid] = useState(42);
  const [mode, setMode] = useState(0o640);
  const [want, setWant] = useState<'r' | 'w' | 'x'>('r');
  const res = checkAccess({ uid, gid, capDacOverride: cap }, { uid: fuid, gid: fgid, mode }, want);
  const { i, controls } = useStepper(3, `${uid}-${gid}-${cap}-${fuid}-${fgid}-${mode}-${want}`, 'check');
  const cls = res.cls, word = want === 'r' ? 'read' : want === 'w' ? 'write' : 'execute';
  const notes = [
    `A process (uid ${uid}, gid ${gid}${cap ? ', holding CAP_DAC_OVERRIDE' : ''}) calls open() asking to ${word} a file owned by uid ${fuid}, group ${fgid}, mode ${mode.toString(8).padStart(4, '0')} (${modeString(mode)}).`,
    `Step 1, pick ONE class: ${uid === fuid ? `the caller's uid equals the owner's uid → class "owner".` : gid === fgid ? `not the owner, but the gid matches → class "group".` : `not the owner, gid does not match → class "other".`} Only that class's three bits count.`,
    `Step 2, test the bit: class "${cls}" has ${res.bitsUsed}. The ${word} bit is ${res.bitsUsed[BITS.indexOf(want)] !== '-' ? 'set' : 'clear'}.`,
    res.allowed ? (res.byCap ? `Step 3: denied by the bits, but CAP_DAC_OVERRIDE overrides them. Allowed. (This is why root can read files with mode 0000.)` : `Allowed: open() continues and returns a file descriptor.`)
      : `Denied: ${res.reason} open() returns -1 with errno EACCES.`,
  ];
  const cell = (who: number, b: number) => {
    const bit = 1 << (8 - (who * 3 + b));
    const on = (mode & bit) !== 0;
    const used = i >= 2 && ['owner', 'group', 'other'][who] === cls && BITS[b] === want;
    return <button key={b} className={`m8-bit ${on ? 'one' : ''} ${used ? 'used' : ''}`} aria-pressed={on}
      aria-label={`${['owner', 'group', 'other'][who]} ${BITS[b]} bit is ${on ? 'set' : 'clear'}, press to flip`} onClick={() => setMode(m => m ^ bit)}>{on ? BITS[b] : '-'}</button>;
  };
  return (
    <LabFrame title="The permission check on open()" kind="sim"
      objective="Set the caller's identity and the file's owner and mode bits, then step through the kernel's decision.">
      <p className="small muted">Model of Linux&apos;s check for regular files (generic_permission). Simplified: one group per process, no ACLs, no SELinux/AppArmor (which can deny even when the mode bits allow).</p>
      <div className="lab-inputs" role="group" aria-label="Caller">
        <b className="small">caller</b>
        <label className="small">uid <input type="number" value={uid} onChange={e => setUid(+e.target.value || 0)} style={{ width: 70 }} /></label>
        <label className="small">gid <input type="number" value={gid} onChange={e => setGid(+e.target.value || 0)} style={{ width: 70 }} /></label>
        <label className="small"><input type="checkbox" checked={cap} onChange={e => setCap(e.target.checked)} /> CAP_DAC_OVERRIDE</label>
      </div>
      <div className="lab-inputs" role="group" aria-label="File">
        <b className="small">file</b>
        <label className="small">owner uid <input type="number" value={fuid} onChange={e => setFuid(+e.target.value || 0)} style={{ width: 70 }} /></label>
        <label className="small">group gid <input type="number" value={fgid} onChange={e => setFgid(+e.target.value || 0)} style={{ width: 70 }} /></label>
        <span className="small">mode <span className="mono">{mode.toString(8).padStart(4, '0')}</span></span>
      </div>
      <div className="m8-perm" role="group" aria-label="Mode bits">
        {['owner', 'group', 'other'].map((w, k) => (
          <div key={w} className={`m8-perm-class ${i >= 1 && cls === w ? 'on' : ''}`}><small>{w}{i >= 1 && cls === w ? ' ◀ used' : ''}</small><div>{[0, 1, 2].map(b => cell(k, b))}</div></div>
        ))}
      </div>
      <div className="lab-inputs" role="group" aria-label="Requested access">
        <span className="small">open for</span>
        <div className="seg sm">{(['r', 'w', 'x'] as const).map(a => <button key={a} className={want === a ? 'on' : ''} aria-pressed={want === a} onClick={() => setWant(a)}>{a === 'r' ? 'read' : a === 'w' ? 'write' : 'execute'}</button>)}</div>
        <button className="small" onClick={() => { setUid(1000); setGid(1000); setCap(false); setFuid(0); setFgid(42); setMode(0o640); setWant('r'); }}>/etc/shadow example</button>
        <button className="small" onClick={() => { setUid(1000); setGid(1000); setCap(false); setFuid(1000); setFgid(1000); setMode(644); setWant('r'); }}>chmod 644 (decimal!)</button>
      </div>
      {controls}
      <StepNote tone={i === 3 ? (res.allowed ? 'ok' : 'err') : undefined}>{notes[i]}</StepNote>
    </LabFrame>
  );
}

export function VfsLab({ mode = 'fd' }: { mode?: 'fd' | 'devices' | 'perms' }) {
  return mode === 'perms' ? <PermLab /> : <FdLab devices={mode === 'devices'} />;
}
