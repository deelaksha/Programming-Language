// Module lifecycle model: what insmod/rmmod and the kernel's module loader do, step by step.
// A teaching model of kernel/module/ in Linux 6.x/7.0, simplified (no signature crypto, no livepatch, no async init).

export type Scenario = 'hello' | 'init-fails' | 'consumer' | 'consumer-missing' | 'rmmod-in-use' | 'vermagic';
export type Actor = 'user' | 'syscall' | 'loader' | 'module';

export interface ModRow { name: string; size: string; usedBy: number; users: string[]; state: 'Loading' | 'Live' | 'Unloading' }
export interface LifeStep {
  phase: string;          // short phase name for the phase bar
  actor: Actor;
  title: string;
  note: string;
  tone?: 'ok' | 'err' | 'warn';
  symbols?: { name: string; from: string; ok: boolean }[];  // symbol resolution table, when relevant
  mods: ModRow[];         // what lsmod would show after this step
  log?: string;           // a kernel log line this step would produce (format, not captured output)
}

export const SCENARIOS: { id: Scenario; label: string }[] = [
  { id: 'hello', label: 'insmod hello.ko, then rmmod' },
  { id: 'init-fails', label: 'init returns -ENOMEM' },
  { id: 'consumer', label: 'consumer.ko with provider.ko loaded' },
  { id: 'consumer-missing', label: 'consumer.ko without provider.ko' },
  { id: 'rmmod-in-use', label: 'rmmod provider while consumer uses it' },
  { id: 'vermagic', label: 'module built for another kernel' },
];

export const PHASES = ['insmod', 'checks', 'copy', 'symbols', 'init', 'live', 'rmmod', 'exit'];

// Sizes are the lsmod "Size" column style; these are example values, not measurements.
const PROVIDER: ModRow = { name: 'provider', size: '12288', usedBy: 0, users: [], state: 'Live' };

/** Builds the step list for one scenario. The real vermagic string is from hello.ko built against 7.0.0-43-generic. */
export function lifecycle(s: Scenario): LifeStep[] {
  const name = s === 'hello' || s === 'init-fails' || s === 'vermagic' ? 'hello' : s === 'rmmod-in-use' ? 'provider' : 'consumer';
  const before: ModRow[] = s === 'consumer' || s === 'rmmod-in-use' ? [{ ...PROVIDER }] : [];
  const steps: LifeStep[] = [];
  const push = (st: Omit<LifeStep, 'mods'> & { mods?: ModRow[] }) => steps.push({ ...st, mods: st.mods ?? (steps.at(-1)?.mods ?? before) });

  if (s === 'rmmod-in-use') {
    const both: ModRow[] = [{ ...PROVIDER, usedBy: 1, users: ['consumer'] }, { name: 'consumer', size: '12288', usedBy: 0, users: [], state: 'Live' }];
    push({ phase: 'live', actor: 'user', title: 'Start: both modules are Live', mods: both,
      note: 'consumer.ko was loaded after provider.ko. Resolving b2h_add made consumer depend on provider, so provider\'s reference count is 1 and lsmod lists consumer in its "Used by" column.' });
    push({ phase: 'rmmod', actor: 'user', title: 'rmmod provider',
      note: 'rmmod opens no file: it calls the delete_module(2) system call with the module name "provider".' });
    push({ phase: 'rmmod', actor: 'syscall', title: 'delete_module checks the reference count', tone: 'err',
      note: 'The kernel finds provider in its module list and sees a non-zero reference count: another module still calls its code. Unloading now would leave consumer calling freed memory, so the call fails (EWOULDBLOCK) and provider stays Live. rmmod reports that the module is in use by consumer.' });
    push({ phase: 'rmmod', actor: 'user', title: 'Fix: unload in reverse order',
      mods: [{ ...PROVIDER }],
      note: 'rmmod consumer first: its exit function runs and its reference on provider is dropped (Used by goes back to 0). modprobe -r consumer does this for you and then removes provider too if nothing else uses it.' });
    push({ phase: 'exit', actor: 'module', title: 'rmmod provider now succeeds', tone: 'ok', mods: [],
      note: 'With a zero reference count the kernel marks provider GOING, calls its exit function, removes its exported symbols from the table and frees its memory.' });
    return steps;
  }

  push({ phase: 'insmod', actor: 'user', title: `insmod ${name}.ko`,
    note: `insmod (from kmod) opens ${name}.ko and normally calls the finit_module(2) system call with the file descriptor and the parameter string. modprobe would first read modules.dep and load the dependencies; insmod loads exactly one file.` });
  push({ phase: 'checks', actor: 'syscall', title: 'Permission and format checks',
    note: 'The caller needs CAP_SYS_MODULE (normally root) and module loading must not be disabled. The kernel reads the file into memory and checks that it is a relocatable ELF object for this architecture. With CONFIG_MODULE_SIG the signature at the end of the file is checked; an unsigned module taints the kernel (flag E) or, if signatures are enforced, is rejected.' });
  if (s === 'vermagic') {
    push({ phase: 'checks', actor: 'loader', title: 'vermagic mismatch', tone: 'err',
      log: 'hello: version magic \'<other release> SMP preempt mod_unload modversions \' should be \'7.0.0-43-generic SMP preempt mod_unload modversions \'',
      note: 'The .modinfo section holds a vermagic string: the kernel release plus key options. hello.ko built here says "7.0.0-43-generic SMP preempt mod_unload modversions ". A module built against other headers carries a different string and is refused with ENOEXEC ("Invalid module format"). Structure layouts may differ between builds, so loading it could corrupt memory. Fix: rebuild against /lib/modules/$(uname -r)/build.' });
    return steps;
  }
  push({ phase: 'checks', actor: 'loader', title: 'vermagic and license', tone: 'ok',
    note: 'vermagic in .modinfo matches the running kernel ("7.0.0-43-generic SMP preempt mod_unload modversions " for modules built here). MODULE_LICENSE("GPL") is read: no proprietary taint, and GPL-only exports are allowed.' });
  push({ phase: 'copy', actor: 'loader', title: 'Allocate and copy sections',
    note: 'The loader allocates kernel memory for the sections it keeps (.text, .data, .rodata, .init.text …) and copies them in. A struct module is set up from .gnu.linkonce.this_module. The module enters the module list in an "unformed" state that /proc/modules does not show yet.' });

  const syms = s === 'hello' || s === 'init-fails'
    ? [{ name: '_printk', from: 'vmlinux', ok: true }, { name: '__fentry__', from: 'vmlinux', ok: true }]
    : [{ name: '_printk', from: 'vmlinux', ok: true }, { name: 'b2h_add', from: s === 'consumer' ? 'provider' : 'not found', ok: s === 'consumer' }];
  if (s === 'consumer-missing') {
    push({ phase: 'symbols', actor: 'loader', title: 'Unknown symbol b2h_add', tone: 'err', symbols: syms, mods: before,
      log: 'consumer: Unknown symbol b2h_add (err -2)',
      note: 'Every "U" (undefined) symbol in the .ko must be found in the kernel\'s export table or in a loaded module\'s exports. _printk is exported by vmlinux; b2h_add is exported only by provider.ko, which is not loaded. Loading fails with ENOENT, the memory is freed, and insmod prints an "Unknown symbol in module" error. Fix: insmod provider.ko first, or install both and use modprobe consumer, which reads the dependency from modules.dep.' });
    return steps;
  }
  push({ phase: 'symbols', actor: 'loader', title: 'Resolve symbols and relocate', tone: 'ok', symbols: syms,
    mods: [...(s === 'consumer' ? [{ ...PROVIDER, usedBy: 1, users: ['consumer'] }] : before), { name, size: '12288', usedBy: 0, users: [], state: 'Loading' }],
    note: s === 'consumer'
      ? 'b2h_add is found in provider\'s __ksymtab_gpl (with CONFIG_MODVERSIONS the CRC of its prototype must match too). The loader records the dependency: provider\'s reference count goes up, so it cannot be unloaded while consumer is loaded. Then each relocation (each place that uses a symbol) is patched with the real address. The module is now in state COMING: /proc/modules lists it as "Loading".'
      : 'Each undefined symbol (nm shows "U _printk") is looked up in the export table of the kernel and loaded modules, then the loader patches every relocation with the real address. Like a dynamic linker, but inside the kernel. The module is now in state COMING: /proc/modules lists it as "Loading".' });
  push({ phase: 'init', actor: 'loader', title: 'Parse parameters, create sysfs entries',
    note: `Parameters such as count=3 are parsed and stored. /sys/module/${name}/ appears, with parameters/ for each module_param. Now the loader calls the function named in module_init, in the context of the insmod process.` });
  if (s === 'init-fails') {
    push({ phase: 'init', actor: 'module', title: 'hello_init() returns -ENOMEM', tone: 'err', mods: [],
      note: 'A negative return value means init failed. The kernel marks the module GOING, does NOT call the exit function (init must undo its own work before returning the error), frees the memory and returns the error to insmod, which prints "Cannot allocate memory". lsmod never lists it.' });
    return steps;
  }
  push({ phase: 'init', actor: 'module', title: `${name}_init() runs and returns 0`, tone: 'ok',
    note: s === 'consumer' ? 'consumer_init calls b2h_add(2, 3), which now jumps straight into provider\'s code, and prints the result with pr_info.' : 'hello_init prints its greetings with pr_info into the kernel log. It returns 0: success.' });
  const live = (steps.at(-1)!.mods).map(m => m.name === name ? { ...m, state: 'Live' as const } : m);
  push({ phase: 'live', actor: 'loader', title: 'Live: free .init, show in lsmod', tone: 'ok', mods: live,
    note: 'The module state becomes LIVE. The .init.text memory is freed: __init functions no longer exist. lsmod (which just formats /proc/modules) now lists it, and finit_module returns 0 to insmod.' });
  push({ phase: 'rmmod', actor: 'user', title: `rmmod ${name}`,
    note: `rmmod calls delete_module(2) with the name "${name}". The kernel checks that the reference count is 0 (nobody uses it) and marks the module GOING (/proc/modules: "Unloading").` });
  push({ phase: 'exit', actor: 'module', title: `${name}_exit() runs`,
    mods: live.map(m => m.name === name ? { ...m, state: 'Unloading' as const } : m),
    note: 'The exit function must undo everything init set up: free memory, stop timers and threads, unregister devices. Anything it forgets keeps pointing at code that is about to be freed.' });
  push({ phase: 'exit', actor: 'loader', title: 'Memory freed', tone: 'ok',
    mods: s === 'consumer' ? [{ ...PROVIDER }] : [],
    note: s === 'consumer' ? 'consumer\'s memory and sysfs entries are removed and its reference on provider is dropped: provider\'s Used by count returns to 0.' : 'The module\'s memory and its /sys/module entry are removed. It no longer appears in lsmod.' });
  return steps;
}
