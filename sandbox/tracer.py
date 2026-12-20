# GDB Python tracer for Real C execution mode. Runs inside the sandbox via `gdb -batch -x`.
# It single-steps the student's program (gdb `step`), and at every stop records what gdb
# reports from the live process: frames, variables, addresses, raw bytes, registers, the
# machine instructions of the current function and the process memory map. Nothing is invented.
import gdb
import json
import os
import re
import signal as sigmod
import threading
import time

W = '/work'
MAX_STEPS = 1500
BUDGET_S = 15.0
T0 = time.time()
REGS = ['rip', 'rsp', 'rbp', 'rax', 'rbx', 'rcx', 'rdx', 'rsi', 'rdi', 'r8', 'r9', 'r10', 'r11', 'r12', 'r13', 'r14', 'r15', 'eflags']


def rd(name, limit=65536):
    try:
        with open(os.path.join(W, name), 'rb') as f:
            return f.read(limit).decode('utf-8', 'replace')
    except OSError:
        return None


def emit(obj):
    print('@@B2H@@' + json.dumps(obj))


result = {
    'versions': (rd('versions.txt') or '').strip().splitlines(),
    'compile': {'ok': rd('cc.rc', 16).strip() == '0', 'output': rd('cc.txt') or ''},
}

if not result['compile']['ok']:
    emit(result)
    gdb.execute('quit')

# ---------- plain run (strace) and sanitizer results ----------
def parse_strace(text, limit=400):
    calls = []
    for raw in (text or '').splitlines()[:limit]:
        m = re.match(r'^(\d+)\s+(\w+)\((.*)\)\s+=\s+(.*)$', raw)
        if m:
            calls.append({'pid': int(m.group(1)), 'name': m.group(2), 'args': m.group(3)[:160], 'ret': m.group(4)[:80]})
        else:
            calls.append({'pid': 0, 'name': '', 'args': raw[:200], 'ret': ''})
    return calls

rc = (rd('run.rc', 16) or '').strip()
result['run'] = {
    'exitCode': int(rc) if rc.lstrip('-').isdigit() else None,
    'stdout': rd('run.out') or '',
    'stderr': rd('run.err') or '',
    'syscalls': parse_strace(rd('strace.txt', 400000)),
}
src_ = rd('san.rc', 16)
if src_ is not None or rd('san_cc.txt') is not None:
    result['sanitizer'] = {
        'exitCode': int(src_.strip()) if src_ and src_.strip().isdigit() else None,
        'stdout': rd('san.out') or '', 'stderr': rd('san.err') or '', 'compile': rd('san_cc.txt') or '',
    }

# ---------- step-by-step trace ----------
state = {'exit': None, 'signal': None}


def on_exit(ev):
    state['exit'] = getattr(ev, 'exit_code', None)


def on_stop(ev):
    if isinstance(ev, gdb.SignalEvent):
        state['signal'] = ev.stop_signal


gdb.events.exited.connect(on_exit)
gdb.events.stop.connect(on_stop)


def ex(cmd):
    return gdb.execute(cmd, to_string=True)


ex('set pagination off')
ex('set confirm off')
ex('set width 0')
ex('set print pretty off')
ex('set print elements 64')
ex('set disassembly-flavor intel')
ex('file /work/prog')
# Make the traced program's stdout unbuffered so output can be shown at the step that produced it.
ex('set environment LD_PRELOAD=/usr/libexec/coreutils/libstdbuf.so')
ex('set environment _STDBUF_O=0')
# Signals a program sends or receives on purpose (handlers, kill, raise, alarm) go straight to the
# program without stopping (gdb's noprint implies nostop), so its handler runs and stepping
# continues. Fault signals (SIGSEGV, SIGBUS, SIGFPE, SIGILL, SIGABRT) still end the trace as a crash.
# The watchdog in guarded() uses SIGSTOP, which gdb stops on and never passes to the program.
PASSED = ['SIGUSR1', 'SIGUSR2', 'SIGTERM', 'SIGHUP', 'SIGPIPE', 'SIGQUIT', 'SIGALRM', 'SIGCHLD', 'SIGINT']
for _sig in PASSED:
    ex('handle %s nostop noprint pass' % _sig)
ex('handle SIGSTOP stop print nopass')
ex('tbreak main')
try:
    run_msg = ex('run < /work/stdin.txt > /work/trace.out 2> /work/trace.err')
    start_error = ''
except gdb.error as e:
    run_msg, start_error = '', str(e)
trace = {
    'aslr': 'Error disabling address space randomization' in run_msg,
    'unbuffered': True,
    'steps': [], 'asm': {}, 'sections': [], 'maps': [], 'stopReason': '',
}
result['trace'] = trace


def guarded(cmd, secs=2.0):
    """Run a gdb execution command; if it does not return within `secs`, stop the inferior
    with SIGSTOP so gdb regains control. Returns True if the watchdog fired."""
    pid = gdb.selected_inferior().pid
    fired = {'v': False}

    def fire():
        fired['v'] = True
        try:
            os.kill(pid, sigmod.SIGSTOP)
        except OSError:
            pass
    timer = threading.Timer(secs, fire)
    timer.start()
    try:
        ex(cmd)
    finally:
        timer.cancel()
    return fired['v']


def alive():
    inf = gdb.selected_inferior()
    return inf.pid != 0 and len(inf.threads()) > 0


def read_mem(addr, n):
    if addr is None or n <= 0:
        return []
    try:
        return list(bytes(gdb.selected_inferior().read_memory(addr, n)))
    except gdb.error:
        return None


def is_user(sal):
    return sal is not None and sal.symtab is not None and sal.symtab.filename.endswith('prog.c')


def fmt(v):
    try:
        return v.format_string(max_elements=16, repeat_threshold=1000, styling=False)
    except TypeError:
        return str(v)


def struct_fields(val):
    """The members of a struct or union value: name, type, offset, size, value, and the address a pointer member holds."""
    out = []
    for f in val.type.strip_typedefs().fields():
        if not f.name or not hasattr(f, 'bitpos'):
            continue
        item = {'name': f.name, 'type': str(f.type), 'offset': f.bitpos // 8, 'size': f.type.sizeof}
        if f.bitsize:
            item['bitpos'], item['bits'] = f.bitpos, f.bitsize
        try:
            fv = val[f.name]
            item['display'] = fmt(fv)
            if f.type.strip_typedefs().code == gdb.TYPE_CODE_PTR:
                item['pointsTo'] = int(fv)
        except (gdb.error, gdb.MemoryError):
            item['display'] = '<unavailable>'
        out.append(item)
    return out


def in_heap(addr):
    """addr lies in [heap] or a writable anonymous mapping (where large malloc blocks live)"""
    return any(m['start'] <= addr < m['end'] and 'w' in m['perms'] and m['path'] in ('', '[heap]')
               for m in state.get('maps') or [])


STRUCTS = (gdb.TYPE_CODE_STRUCT, gdb.TYPE_CODE_UNION)
MAX_OBJECTS = 32


def heap_objects(roots):
    """Structs on the heap reachable from pointer variables, following pointer members (lists, trees).
    roots: (address, gdb.Type of the pointee). Values are read from the process; nothing is inferred."""
    objs, queue, seen = [], list(roots), set()
    while queue and len(objs) < MAX_OBJECTS:
        addr, t = queue.pop(0)
        if not addr or addr in seen or not in_heap(addr):
            continue
        seen.add(addr)
        try:
            val = gdb.Value(addr).cast(t.pointer()).dereference()
            fields = struct_fields(val)
        except (gdb.error, gdb.MemoryError, RuntimeError):
            continue
        objs.append({'addr': addr, 'type': str(t), 'size': t.sizeof, 'fields': fields, 'bytes': read_mem(addr, min(t.sizeof, 64))})
        for f in t.strip_typedefs().fields():
            ft = f.type.strip_typedefs()
            if ft.code == gdb.TYPE_CODE_PTR and ft.target().strip_typedefs().code in STRUCTS:
                pt = next((x.get('pointsTo') for x in fields if x['name'] == f.name), None)
                if pt:
                    queue.append((pt, ft.target()))
    return objs


def var_info(sym, frame, cur_line, kind=None):
    info = {'name': sym.name, 'type': str(sym.type), 'line': sym.line}
    try:
        v = sym.value(frame) if frame is not None else sym.value()
        t = sym.type
        info['size'] = t.sizeof
        addr = int(v.address) if v.address is not None else None
        info['addr'] = addr
        info['bytes'] = read_mem(addr, min(t.sizeof, 256))
        st = t.strip_typedefs()
        info['isPointer'] = st.code == gdb.TYPE_CODE_PTR
        if st.code in STRUCTS:
            info['fields'] = struct_fields(v)
        elif info['isPointer'] and st.target().strip_typedefs().code in STRUCTS:
            state.setdefault('roots', []).append((int(v), st.target()))
        if info['isPointer']:
            info['pointsTo'] = int(v)
            # The first bytes at the pointer's target. The debugger cannot know how big a heap
            # allocation is, so this is a fixed-size peek, not "the object".
            info['targetBytes'] = read_mem(info['pointsTo'], 16) if info['pointsTo'] else None
            # A pointer into the [heap] mapping: read the 8 bytes before it, which is glibc's
            # malloc chunk size field when the pointer is the start of a malloc'd block. Raw data:
            # the client labels it as such (a pointer into the middle of a block reads user bytes).
            pt = info['pointsTo']
            if pt and any(m['start'] + 16 <= pt < m['end'] and 'w' in m['perms'] and m['path'] in ('', '[heap]')
                          for m in state.get('maps') or []):
                hdr = read_mem(info['pointsTo'] - 8, 8)
                if hdr:
                    info['chunkField'] = int.from_bytes(bytes(hdr), 'little')
        try:
            info['display'] = v.format_string(max_elements=32, repeat_threshold=1000, styling=False)
        except TypeError:
            info['display'] = str(v)
    except (gdb.error, gdb.MemoryError, RuntimeError) as e:
        info['display'] = '<unavailable: %s>' % e
        info.setdefault('addr', None)
        info.setdefault('size', 0)
        info['bytes'] = None
    if kind:
        info['kind'] = kind
    elif sym.is_argument:
        info['kind'] = 'param'
    elif sym.addr_class == gdb.SYMBOL_LOC_STATIC:
        info['kind'] = 'static'
    else:
        info['kind'] = 'local'
    # Automatic objects exist for the whole block, but are only declared at their line.
    info['notYetDeclared'] = info['kind'] == 'local' and cur_line is not None and sym.line > cur_line
    return info


def frame_vars(frame, cur_line):
    out, seen = [], set()
    try:
        b = frame.block()
    except RuntimeError:
        return out
    while b is not None:
        for sym in b:
            if (sym.is_variable or sym.is_argument) and sym.name not in seen:
                seen.add(sym.name)
                out.append(var_info(sym, frame, cur_line))
        if b.function is not None:
            break
        b = b.superblock
    return out


def function_asm(frame, name):
    if name in trace['asm']:
        return
    try:
        b = frame.block()
        while b.function is None:
            b = b.superblock
        arch = frame.architecture()
        insns = []
        for ins in arch.disassemble(b.start, b.end - 1)[:600]:
            sal = gdb.find_pc_line(ins['addr'])
            raw = read_mem(ins['addr'], ins['length']) or []
            insns.append({'addr': ins['addr'], 'asm': ins['asm'], 'line': sal.line if is_user(sal) else None,
                          'bytes': ' '.join('%02x' % x for x in raw)})
        trace['asm'][name] = insns
    except (RuntimeError, gdb.error):
        trace['asm'][name] = []


gsyms = []
try:
    st = gdb.lookup_global_symbol('main').symtab
    for blk, kind in ((st.global_block(), 'global'), (st.static_block(), 'static')):
        for sym in blk:
            if sym.is_variable and sym.symtab is not None and sym.symtab.filename.endswith('prog.c'):
                gsyms.append((sym, kind))
except (AttributeError, RuntimeError):
    pass


def regs(frame):
    out = {}
    for r in REGS:
        try:
            v = frame.read_register(r)
            out[r] = str(v) if r == 'eflags' else '0x%x' % (int(v) & 0xffffffffffffffff)
        except (gdb.error, ValueError):
            pass
    return out


def read_maps():
    # The process's mappings now (/proc/<pid>/maps). The [heap] appears at the first brk-based
    # malloc and grows; large mallocs get their own anonymous mmap mappings.
    out = []
    try:
        with open('/proc/%d/maps' % gdb.selected_inferior().pid) as fh:
            for ln in fh:
                p = ln.split()
                lo, hi = p[0].split('-')
                out.append({'start': int(lo, 16), 'end': int(hi, 16), 'perms': p[1], 'path': p[5] if len(p) > 5 else ''})
    except (OSError, ValueError):
        pass
    return out


VAR_FRAMES = 16


def collect():
    state['roots'] = []
    maps = read_maps()
    changed = maps != state.get('maps')
    state['maps'] = maps
    newest = gdb.newest_frame()
    frames, f = [], newest
    while f is not None and len(frames) < 200:
        sal = f.find_sal()
        name = f.name() or '??'
        user = is_user(sal)
        fr = {'func': name, 'user': user, 'line': sal.line if user else None, 'pc': f.pc()}
        try:
            fr['sp'] = int(f.read_register('rsp'))
            fr['fp'] = int(f.read_register('rbp'))
        except gdb.error:
            pass
        # deep recursion: variables of the innermost frames and main only, so a trace stays small
        if user and (len(frames) < VAR_FRAMES or name == 'main'):
            fr['vars'] = frame_vars(f, sal.line)
        else:
            fr['vars'] = []
            if user:
                fr['varsOmitted'] = True
        if user:
            function_asm(f, name)
        frames.append(fr)
        if name == 'main':
            break
        f = f.older()
    globs = [var_info(s, None, None, k) for s, k in gsyms]
    objects = heap_objects(state['roots'])
    top_user = next((x for x in frames if x['user']), None)
    try:
        size = os.path.getsize('/work/trace.out')
    except OSError:
        size = 0
    return {
        'line': top_user['line'] if top_user else None,
        'func': frames[0]['func'] if frames else '??',
        'frames': frames,
        'globals': globs,
        **({'objects': objects} if objects else {}),
        'regs': regs(newest),
        'pc': newest.pc(),
        'outLen': size,
        # the full mapping list only when it changed since the previous step (keeps the result small)
        **({'maps': maps} if changed else {}),
    }


def capture_layout():
    try:
        for m in re.finditer(r'(0x[0-9a-f]+) - (0x[0-9a-f]+) is (\.\S+)(?: in (\S+))?', ex('info files')):
            if m.group(4) is None:
                trace['sections'].append({'start': int(m.group(1), 16), 'end': int(m.group(2), 16), 'name': m.group(3)})
        with open('/proc/%d/maps' % gdb.selected_inferior().pid) as fh:
            for ln in fh:
                p = ln.split()
                lo, hi = p[0].split('-')
                trace['maps'].append({'start': int(lo, 16), 'end': int(hi, 16), 'perms': p[1], 'path': p[5] if len(p) > 5 else ''})
    except (OSError, gdb.error, ValueError):
        pass


if start_error:
    trace['stopReason'] = 'could not start the program under gdb: ' + start_error
elif alive():
    capture_layout()
    stuck = 0
    while True:
        if not alive():
            trace['stopReason'] = 'exited'
            break
        if time.time() - T0 > BUDGET_S or len(trace['steps']) >= MAX_STEPS:
            trace['stopReason'] = 'limit'
            break
        snap = collect()
        if state['signal'] in PASSED:
            state['signal'] = None          # passed on to the program when stepping resumes
        if state['signal']:
            snap['signal'] = state['signal']
            trace['steps'].append(snap)
            trace['stopReason'] = 'signal'
            break
        if snap['line'] is None or not snap['frames'][0]['user']:
            # stopped outside the student's code (no line info): leave it
            stuck += 1
            try:
                if guarded('finish' if stuck <= 3 else 'continue'):
                    state['signal'] = None
                    trace['steps'].append(collect())
                    trace['stopReason'] = 'timeout'
                    break
            except gdb.error:
                pass
            continue
        stuck = 0
        trace['steps'].append(snap)
        try:
            if guarded('step'):
                # the line did not finish within the time limit (an endless loop, a sleep, a blocked call)
                state['signal'] = None
                snap2 = collect()
                snap2['interrupted'] = True
                trace['steps'].append(snap2)
                trace['stopReason'] = 'timeout'
                break
        except gdb.error as e:
            trace['stopReason'] = 'gdb: %s' % e
            break
    if alive():
        ex('kill')

trace['exitCode'] = state['exit']
trace['stdout'] = rd('trace.out') or ''
trace['stderr'] = rd('trace.err') or ''
emit(result)
