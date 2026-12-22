import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 12, status: 'ready' });

// m12-init-printk split into three parts: Init -> Exit -> Log. Kernel code cannot be built or loaded in the
// sandbox, so the programs are user-space MODELS. Kernel claims were checked against the Linux 7.0.0-43
// headers (include/linux/module.h, init.h, printk.h, kern_levels.h, ratelimit_types.h) and mainline v6.6
// source (kernel/module/main.c, lib/ratelimit.c). Machine values are from the course machine
// (x86-64 Ubuntu, 7.0.0-43-generic).
export const parts: Lesson[] = [
  L({
    id: 'm12-init-printk.1', title: 'Init: the function the kernel calls at load time',
    summary: 'module_init names the function the kernel calls when the module is loaded. It returns 0 or a negative error code, and a failed init means the module is not loaded at all.',
    prerequisites: ['m12-modtools', 'm3-goto'],
    intro: [
      "A module has no `main`. Instead it names an **init function**, the module's front door: the kernel calls it when the module is loaded. **module_init** (`module_init(hello_init);`) records that name. The function takes no arguments and returns an int.\nFrom hello.c (kernel code, compile-checked against the Linux 7.0 headers, not runnable here):\n```\nstatic int __init hello_init(void)\n{\n\tint i;\n\n\tfor (i = 0; i < count; i++)\n\t\tpr_info(\"hello: greeting %d of %d\\n\", i + 1, count);\n\treturn 0;                         /* non-zero = load fails */\n}\n\nmodule_init(hello_init);\n```",
      "The return value follows the kernel's **negative errno** convention. **0 means success; a failure returns a negative error code**, such as `-ENOMEM` (-12, out of memory) or `-EBUSY` (-16). If init returns a negative value, the module is **not loaded**. The kernel frees it again, insmod reports the error, and the module never appears in lsmod.",
      "A failed module is simply thrown away, so init must clean up after itself. If it did three setup steps and the third fails, it must undo the first two before returning the error. This is **error unwinding**. Kernel C does it with `goto` and a chain of labels in reverse order (m3-goto).",
      "The mark **__init** puts the function in a special section, `.init.text`. Once init has succeeded, the kernel frees that memory. Init code exists only while the module is being loaded.",
    ],
    terms: [
      { term: 'module_init', meaning: 'A macro that names the function the kernel calls when the module is loaded.' },
      { term: 'Init function', meaning: 'The module\'s setup function: static int __init name(void), returning 0 or a negative error code.' },
      { term: 'Negative errno', meaning: 'The kernel convention for errors: return -ENOMEM, -EINVAL, -EBUSY …; 0 means success.' },
      { term: '__init', meaning: 'Puts a function in the .init.text section, which the kernel frees after initialisation succeeds.' },
      { term: 'Error unwinding', meaning: 'Undoing the steps that succeeded, in reverse order, when a later step fails; in kernel C a chain of goto labels.' },
    ],
    lab: { id: 'm12-lifecycle', props: { scenario: 'init-fails', listing: ['hello'] }, caption: 'Step through a load whose init returns -ENOMEM and see that the module never becomes Live. Then switch to "insmod hello.ko, then rmmod" to compare with a successful init.' },
    program: { code: "#include <stdio.h>\n\n// A user-space model of what the module loader does with init's return value.\n// 0 means success; a negative number is an error code (-12 is -ENOMEM).\nint hello_init(int memory_ok) {\n    if (!memory_ok)\n        return -12;                     // like: return -ENOMEM;\n    printf(\"  hello_init: setup done\\n\");\n    return 0;\n}\n\nvoid load(const char *name, int ret) {\n    printf(\"%s: init returned %d\\n\", name, ret);\n    if (ret < 0)\n        printf(\"  -> load fails: module freed, exit is never called\\n\");\n    else\n        printf(\"  -> module is Live; its __init code is freed\\n\");\n}\n\nint main(void) {\n    load(\"hello\", hello_init(1));       // insmod hello.ko, memory available\n    load(\"hello\", hello_init(0));       // insmod hello.ko, allocation fails\n    return 0;\n}\n", note: 'A user-space model of the loader\'s decision. hello_init is called first (its argument says whether memory is available), and load() receives the value it returned. Watch the two calls: 0 leads to a Live module whose __init code is freed; -12 leads to a module that is thrown away, and whose exit function is never called.' },
    internals: [
      "**Call.** The loader (do_init_module in kernel/module/main.c, checked in v6.6) calls the init function.",
      "**Fail or succeed.** If init returns a negative value, the module's state goes to GOING, the module is freed, and the error is returned to the init_module system call, which insmod reports. If it returns a positive value, the kernel logs a warning that init \"suspiciously returned\" a value that does not follow the 0/-E convention, and loads the module anyway. Only after a successful init does the module become Live and its init memory get freed.",
      "**Built in.** For a module, `module_init(fn)` makes `init_module` an alias of fn, the name the loader looks for. For the same code built into the kernel (`=y`), the 7.0 headers define module_init as `__initcall(fn)`, which is `device_initcall(fn)`. A pointer to fn goes into the boot-time initcall table at level 6. Levels 0 (pure) to 7 (late) run in order during boot, so device drivers start after core, arch, subsystem and filesystem setup. At the end of boot the kernel frees all built-in `__init` code at once.",
      "**Init data.** Details (optional): `__initdata` does the same for data used only during init. Keeping a pointer to an __init function or __initdata variable after init has finished is a bug: the memory is reused.",
    ],
    experiments: [
      "Example 1: `static int __init hello_init(void) { return 0; }` loads, and the module is Live. With `return -ENOMEM;` instead, `insmod hello.ko` fails with \"Cannot allocate memory\" (the text for ENOMEM), and lsmod does not list hello.",
      "Example 2: init allocates a buffer (step 1), registers a device (step 2), then a third step fails. The error path must undo step 2, then step 1, then return the error: `goto unregister;` falls through to `free_buf:` and then `return err;`.",
      "Example 3: init returns 1. That is not an error code, so the kernel loads the module anyway. It logs a warning that init returned a value that does not follow the 0/-E convention. Return 0 for success.",
      "In the program, add a third call `load(\"hello\", -16);` (as if init returned -EBUSY) and predict the two lines it prints.",
    ],
    debug: {
      brief: "A module init does three steps: allocate a buffer, register a char device, request an interrupt. Its error path for the interrupt step is `if (err) goto free_buf;`, and the labels at the end are `unreg:` (unregister_chrdev), then `free_buf:` (free the buffer), then `out:` (return err). The interrupt request fails, init returns -EBUSY, and the module is unloaded. Afterwards the char device is still registered, pointing at code that has been freed. gcc also printed `warning: label 'unreg' defined but not used`.",
      hint: "Which label undoes step 2, and does any goto ever reach it?",
      rootCause: "When step 3 fails, the code jumps to free_buf, which only undoes step 1. The undo for step 2 is at unreg, which no goto reaches (that is what gcc's unused-label warning says). The char device stays registered after init fails, and its operations point into the freed module.",
      fix: "After step 3 fails, jump to the label that undoes everything done so far: `goto unreg;`. Because the labels are in reverse setup order, execution falls through unreg, then free_buf, then out, undoing steps 2 and 1.",
    },
    quiz: [
      { q: "A module's init function returns -ENOMEM. What happens?", options: ["The module is not loaded: the kernel frees it and insmod reports the error", "The module is loaded but marked as failed in lsmod", "The kernel retries init until it returns 0", "The kernel calls the module's exit function, then unloads it"], answer: 0, explain: "A negative return from init aborts the load. The module never becomes Live, so it never appears in lsmod and exit is not called." },
      { q: "What should an init function return when everything worked?", options: ["0", "1", "The number of steps done", "-1"], answer: 0, explain: "0 means success. A positive value is treated as success too, but the kernel logs a warning, because it does not follow the 0/-E convention." },
      { q: "What happens to a function marked __init once the module is Live?", options: ["Its memory is freed; calling it later would jump into freed memory", "It is called again at rmmod", "Nothing: it stays in memory like other code", "It is moved to user space"], answer: 0, explain: "The kernel frees .init.text after init succeeds. Keeping a pointer to an __init function and calling it later is a classic bug." },
      { q: "In the Linux 7.0 headers, what does module_init(fn) become when the code is built into the kernel (=y) rather than as a module?", options: ["device_initcall(fn): an entry in the boot-time initcall table at level 6", "An alias called init_module, called by insmod", "Nothing: built-in code has no init function", "A call placed at the start of start_kernel"], answer: 0, explain: "For built-in code module_init is __initcall(fn), which is device_initcall(fn), level 6 of the initcall levels run during boot." },
    ],
    practical: { task: "init returns -16. Is the module listed by lsmod afterwards? (yes or no)", accept: ['no'], hint: "A negative return value aborts the load.", explain: "No. A negative return from init means the load failed and the module was freed." },
  }),

  L({
    id: 'm12-init-printk.2', title: 'Exit: undoing everything at unload',
    summary: 'module_exit names the function called before the module is unloaded. It must release everything init set up, in reverse order.',
    prerequisites: ['m12-init-printk.1'],
    intro: [
      "The **exit function** is the other half of a module. **module_exit** (`module_exit(hello_exit);`) names it. The kernel calls it when the module is removed with rmmod, just before the module's memory is freed. It takes no arguments and returns nothing (`static void __exit hello_exit(void)`); the **__exit** mark puts it in its own section.",
      "**Nothing is cleaned up automatically when a module unloads.** Every buffer init allocated, every device it registered and every timer it started must be released by exit. If one is left behind, the kernel keeps a pointer into a module that no longer exists.",
      "Exit undoes init's steps in **reverse order**, like unpacking a stacked box: the last thing set up is the first thing torn down. A timer that uses a buffer must be stopped before the buffer is freed. Otherwise it could fire one more time and read freed memory. This is the same order as the error path in init, except that exit undoes all the steps.",
      "Exit runs only for a module that loaded successfully. If init failed, the module was never Live, and init's own error path did the cleanup (m12-init-printk.1).",
    ],
    terms: [
      { term: 'module_exit', meaning: 'A macro that names the function the kernel calls before the module is unloaded.' },
      { term: 'Exit function', meaning: 'static void __exit name(void): releases everything the init function set up.' },
      { term: '__exit', meaning: 'Puts a function in the .exit.text section; for code built into the kernel the exit code is discarded, since it can never run.' },
      { term: 'Reverse order', meaning: 'Tearing down in the opposite order of setup, so nothing still in use loses what it depends on.' },
    ],
    lab: { id: 'm12-kcode', props: { listings: ['hello'], title: 'Init and exit in hello.c', objective: 'Step through hello.c and find the pair: which function runs at insmod, which at rmmod, and what __init and __exit do to each.' }, caption: 'Kernel code: compile-checked against the Linux 7.0 headers, not runnable in this sandbox.' },
    program: { code: "#include <stdio.h>\n\n// A user-space model of a module's exit function. It must undo, in reverse\n// order, everything init set up: nothing is cleaned up for it at rmmod.\nint buffer, chrdev, timer;              // 1 = set up, 0 = released\n\nint my_init(void) {\n    buffer = 1; printf(\"init: buffer allocated\\n\");\n    chrdev = 1; printf(\"init: char device registered\\n\");\n    timer = 1;  printf(\"init: timer started (it uses the buffer)\\n\");\n    return 0;\n}\n\nvoid my_exit(void) {\n    timer = 0;  printf(\"exit: timer stopped\\n\");\n    chrdev = 0; printf(\"exit: char device unregistered\\n\");\n    buffer = 0; printf(\"exit: buffer freed\\n\");\n}\n\nint main(void) {\n    if (my_init() == 0)                 // insmod\n        my_exit();                      // rmmod\n    printf(\"still set up after rmmod: %d\\n\", buffer + chrdev + timer);\n    return 0;\n}\n", note: 'A user-space model: three flags stand for a buffer, a char device and a timer. Step my_init, then my_exit: exit clears the flags in the opposite order init set them. The last line adds the flags up; 0 means nothing was left behind.' },
    internals: [
      "**Check.** rmmod calls the delete_module system call. The kernel refuses with -EBUSY if the module is still in use: its reference count is not zero, for example because another module depends on it or a file it provides is open. In kernel/module/main.c (v6.6), a module that has an init function but no exit function cannot be unloaded at all: delete_module returns -EBUSY unless the unload is forced.",
      "**Unload.** Otherwise the kernel calls the exit function, then frees the module's memory.",
      "**Built in.** For code built into the kernel, the 7.0 headers say module_exit \"has no effect\". Built-in code is never unloaded, so `__exit` functions are discarded. That is why exit code must never be called from anywhere else.",
      "**devm.** Details (optional): drivers that use the driver model's `devm_` helpers (for example devm_kzalloc) get those resources released automatically when the device is unbound. Plain module code, like the examples here, gets no such help.",
    ],
    experiments: [
      "Example 1: `static void __exit hello_exit(void) { pr_info(\"hello: goodbye\\n\"); }` with `module_exit(hello_exit);` runs once, at `rmmod hello`, and logs `hello: goodbye`.",
      "Example 2: init does: allocate buffer, register device, start timer. Exit does: stop timer, unregister device, free buffer. Each line of exit undoes one line of init, read from the bottom up.",
      "Example 3: a module has module_init but no module_exit. It loads normally, but `rmmod` fails with \"Device or resource busy\" (-EBUSY). The kernel will not unload a module that cannot clean up after itself.",
      "In the program, delete the line `chrdev = 0; …` from my_exit and predict the last line of output.",
    ],
    debug: {
      brief: "A model of rmmod for a module whose timer reads a buffer. Exit frees the buffer, then stops the timer. Run it: the timer fires once more between the two steps.",
      code: "#include <stdio.h>\n\n// A user-space model of rmmod. The timer reads the buffer each time it fires.\nint buffer_live, timer_live;\n\nvoid timer_fires(void) {\n    if (timer_live)\n        printf(\"timer: reads %s\\n\", buffer_live ? \"the buffer\" : \"FREED memory\");\n}\n\nvoid my_exit(void) {\n    buffer_live = 0; printf(\"exit: buffer freed\\n\");\n    timer_fires();                      // the timer can still fire here\n    timer_live = 0;  printf(\"exit: timer stopped\\n\");\n}\n\nint main(void) {\n    buffer_live = 1;                    // what init set up\n    timer_live = 1;\n    timer_fires();\n    my_exit();\n    return 0;\n}\n",
      hint: "Which of the two resources depends on the other? Which one must go first?",
      rootCause: "Exit tears down in the same order as setup instead of the reverse. The buffer is freed while the timer that reads it is still running, so the timer reads freed memory. In a real module that is a use-after-free, which can crash the kernel or corrupt whatever reuses the memory.",
      fix: "Stop the timer first, then free the buffer: swap the two lines in my_exit so teardown is the reverse of setup.",
    },
    quiz: [
      { q: "init allocated a buffer, then registered a device, then started a timer. In which order should exit release them?", options: ["Timer, device, buffer", "Buffer, device, timer", "Device, buffer, timer", "Any order: rmmod frees everything anyway"], answer: 0, explain: "Reverse order: the last thing set up is the first torn down, so nothing loses a resource it still uses." },
      { q: "When is a module's exit function called?", options: ["At rmmod, before the module's memory is freed", "Right after init returns 0", "When init returns an error", "Never for loadable modules"], answer: 0, explain: "Exit runs when a Live module is removed. A failed init means the module never became Live, so exit is not called." },
      { q: "A module defines module_init but no module_exit. What does rmmod do, according to kernel/module/main.c?", options: ["Refuses with -EBUSY (unless forced)", "Unloads it without cleanup", "Calls init again", "Unloads it and logs a warning"], answer: 0, explain: "delete_module checks: if the module has an init function but no exit function, it cannot be removed; the call returns -EBUSY unless the unload is forced." },
      { q: "Code marked __exit is built into the kernel (=y), not as a module. What happens to it?", options: ["It is discarded: built-in code is never unloaded", "It runs at shutdown", "It runs right after init", "The build fails"], answer: 0, explain: "module_exit has no effect for built-in code, and __exit functions are dropped because they can never run." },
    ],
    practical: { task: "In the program, delete the line that unregisters the char device from my_exit. What number does the last line print?", accept: ['1', 'still set up after rmmod: 1'], hint: "chrdev stays 1; the other two are cleared.", explain: "buffer and timer are 0, chrdev is still 1, so the sum is 1: one resource was left behind." },
  }),

  L({
    id: 'm12-init-printk.3', title: 'Log: printk, log levels and pr_*',
    summary: 'printk writes a message with a log level into the kernel ring buffer. Only levels below the console log level also reach the console.',
    prerequisites: ['m12-init-printk.2'],
    intro: [
      "Kernel code logs with **printk**. It writes a record into the kernel's **ring buffer (kernel log)**, a fixed-size circular log: when it is full, the oldest records are overwritten. You read it with `dmesg` or `journalctl -k`.",
      "Every message has a **log level** from 0 (`KERN_EMERG`, the system is unusable) to 7 (`KERN_DEBUG`). The level is written as a prefix of the format string. In include/linux/kern_levels.h (7.0) **KERN_SOH** (`KERN_SOH`) is `\"\\001\"` and `KERN_ERR` is `KERN_SOH \"3\"`, so `printk(KERN_ERR \"probe failed\\n\")` passes the bytes 1, '3', then the text. The compiler joins adjacent string literals. A message with no level gets the default level, 4 on the course machine.",
      "The shorter helpers **pr_info, pr_err, …** (also `pr_warn` and `pr_debug`) add the level for you. Each passes the format through `pr_fmt`. Defining `#define pr_fmt(fmt) KBUILD_MODNAME \": \" fmt` before the includes puts the module name in front of every pr_* message in the file. A message printed too often can be thinned out by **rate limiting**.",
      "Every message is stored, like a flight recorder. **Only levels more urgent (lower) than the console log level are also printed on the console.** `/proc/sys/kernel/printk` holds four numbers. On the course machine it reads `4 4 1 7`: console level 4 (so only levels 0–3 reach the console), default message level 4, minimum 1, boot default 7.",
    ],
    terms: [
      { term: 'printk', meaning: 'The kernel\'s logging function. Like printf, but writes into the kernel log with a level.' },
      { term: 'Ring buffer (kernel log)', meaning: 'A fixed-size circular buffer of log records; when full, the oldest records are overwritten.' },
      { term: 'Log level', meaning: '0 (emergency) to 7 (debug), stored with each message.' },
      { term: 'KERN_SOH', meaning: '"\\001", the start-of-header byte that begins a level prefix such as KERN_ERR ("\\001" "3").' },
      { term: 'Console log level', meaning: 'Messages with a level number below it are also printed on the console.' },
      { term: 'pr_info, pr_err, …', meaning: 'Short forms of printk with a fixed level, which also apply the file\'s pr_fmt prefix.' },
      { term: 'Rate limiting', meaning: 'Dropping repeats of a message printed too often; printk_ratelimited and the pr_*_ratelimited helpers do it.' },
    ],
    lab: { id: 'm12-kcode', props: { listings: ['levels'], title: 'printk levels', objective: 'Step through levels.c: the pr_fmt line, one printk with an explicit level, and the pr_* helpers.' }, caption: 'Kernel code: compile-checked against the Linux 7.0 headers, not runnable in this sandbox.' },
    program: { code: "#include <stdio.h>\n\n// A user-space model of printk's levels. KERN_ERR is \"\\001\" \"3\": a byte 1 and a\n// digit in front of the text. Every message goes into the ring buffer; only\n// levels below console_loglevel are also printed on the console.\nint console_loglevel = 4;               // first number in /proc/sys/kernel/printk\n\nvoid printk_model(const char *msg) {\n    int level = 4;                      // default level (MESSAGE_LOGLEVEL_DEFAULT here)\n    if (msg[0] == 1 && msg[1] >= '0' && msg[1] <= '7') {\n        level = msg[1] - '0';\n        msg = msg + 2;                  // strip the prefix\n    }\n    printf(\"<%d> %-24s console: %s\\n\", level, msg, level < console_loglevel ? \"yes\" : \"no\");\n}\n\nint main(void) {\n    printk_model(\"\\0013hello: probe failed\");      // pr_err  (KERN_ERR)\n    printk_model(\"\\0014hello: falling back\");      // pr_warn (KERN_WARNING)\n    printk_model(\"\\0016hello: greeting 1\");        // pr_info (KERN_INFO)\n    printk_model(\"hello: no level given\");\n    console_loglevel = 8;                          // like: dmesg -n 8\n    printk_model(\"\\0017hello: register dump\");     // pr_debug level (KERN_DEBUG)\n    return 0;\n}\n", note: 'A user-space model of printk\'s level handling. "\\0013" is the byte 1 followed by \'3\', exactly what KERN_ERR "…" expands to. Step printk_model: it reads the prefix (or uses the default 4), strips it, and decides whether the console shows the message. After console_loglevel is raised to 8, even level 7 reaches the console.' },
    internals: [
      "**Store.** Each ring-buffer record stores a sequence number, a timestamp, the level and the text. Since 5.10 the buffer is lockless, so printk can be called from almost any context, including interrupt handlers.",
      "**Print.** Writing to the consoles happens separately, so a slow serial console does not slow the caller down.",
      "**Debug.** `pr_debug` compiles to nothing unless the file defines DEBUG or the kernel has CONFIG_DYNAMIC_DEBUG (the course machine's kernel has it). Dynamic debug lets you switch individual pr_debug calls on at run time through `/sys/kernel/debug/dynamic_debug/control`.",
      "**Rate limit.** Logging in a loop can flood the log. `printk_ratelimited` keeps a small state per call site. With the defaults in the 7.0 headers (DEFAULT_RATELIMIT_INTERVAL 5 * HZ, DEFAULT_RATELIMIT_BURST 10) it lets at most 10 messages through every 5 seconds and drops the rest. In lib/ratelimit.c (v6.6), when a new interval starts after drops, it logs a line such as `my_func: 90 callbacks suppressed`. `printk_once` prints only the first time.",
      "**Read.** Details (optional): reading the log can be restricted. On the course machine `kernel.dmesg_restrict` is 1, so `dmesg` as a normal user prints `dmesg: read kernel buffer failed: Operation not permitted`. printk supports most printf conversions (no floating point) plus kernel ones such as `%pS` (code address as symbol+offset) and `%pe` (error pointer as a name like -ENOMEM).",
    ],
    experiments: [
      "Example 1: `pr_info(\"hello: greeting 1\\n\")` is `printk(KERN_INFO pr_fmt(\"hello: greeting 1\\n\"))`, level 6. With console level 4 it is stored in the ring buffer (dmesg shows it), but not printed on the console.",
      "Example 2: `pr_err(\"probe failed\\n\")` is level 3, below 4, so it is stored and also printed on the console. KERN_ERR is the two bytes \"\\001\" \"3\" glued to the format string.",
      "Example 3: with `#define pr_fmt(fmt) KBUILD_MODNAME \": \" fmt` at the top of hello.c, `pr_info(\"loaded\\n\")` logs `hello: loaded`. pr_fmt pastes the module name in front of the format at compile time.",
      "In the program, set console_loglevel to 7 at the start and predict which lines change before running.",
      "Add a message with level 0 (\"\\0010…\", KERN_EMERG). Does it reach the console with console_loglevel = 4?",
    ],
    debug: {
      brief: "A model of the console filter with console_loglevel = 4. A KERN_WARNING message (level 4) should stay off the console, but the model prints it there.",
      code: "#include <stdio.h>\n\n// A user-space model of the console filter. console_loglevel is 4.\nint console_loglevel = 4;\n\nvoid printk_model(int level, const char *msg) {\n    if (level <= console_loglevel)\n        printf(\"console: <%d> %s\\n\", level, msg);\n}\n\nint main(void) {\n    printk_model(3, \"hello: probe failed\");      // KERN_ERR\n    printk_model(4, \"hello: falling back\");      // KERN_WARNING\n    printk_model(6, \"hello: greeting 1\");        // KERN_INFO\n    return 0;\n}\n",
      hint: "Which levels reach the console: below the console level, or below or equal to it?",
      rootCause: "The comparison uses <=, so a message whose level equals console_loglevel is printed. Only levels strictly below the console log level reach the console; with 4, that is levels 0 to 3.",
      fix: "if (level < console_loglevel)",
    },
    quiz: [
      { q: "On the course machine /proc/sys/kernel/printk is `4 4 1 7`. Where does a pr_info message appear?", options: ["Only in the ring buffer (dmesg)", "Console and ring buffer", "Nowhere", "Only on the console"], answer: 0, explain: "pr_info is level 6, not below console level 4, so it is stored in the ring buffer but not printed on the console." },
      { q: "What bytes does `KERN_ERR \"probe failed\"` produce at the start of the format string?", options: ["\"\\001\" followed by '3'", "\"<3>\"", "\"ERR: \"", "Nothing: the level is a separate argument"], answer: 0, explain: "KERN_ERR is KERN_SOH \"3\", with KERN_SOH = \"\\001\". Adjacent string literals are joined by the compiler. A form like <3> only appears when the log is read back raw, for example with dmesg -r." },
      { q: "With the default settings in the 7.0 headers, how many messages does one printk_ratelimited call site let through in a burst before it starts dropping them (within 5 seconds)?", options: ["10", "1", "5", "100"], answer: 0, explain: "DEFAULT_RATELIMIT_BURST is 10 and DEFAULT_RATELIMIT_INTERVAL is 5 * HZ: up to 10 messages per 5 seconds." },
      { q: "A printk call has no KERN_* prefix. Which level does it get on the course machine?", options: ["4, the default message level", "0", "7", "6, like pr_info"], answer: 0, explain: "The second number in /proc/sys/kernel/printk, 4 there (CONFIG_MESSAGE_LOGLEVEL_DEFAULT), is used for messages without a level." },
    ],
    practical: { task: "pr_info is printk with which log level number?", accept: ['6'], hint: "KERN_INFO is between KERN_NOTICE and KERN_DEBUG.", explain: "KERN_INFO is level 6." },
  }),
];
