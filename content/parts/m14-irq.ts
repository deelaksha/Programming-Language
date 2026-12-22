import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 14, status: 'ready' });

// m14-irq split into 4 one-idea lessons: IRQ, handler, MSI, MSI-X. Every program is a user-space MODEL that
// runs in the simulator (no function pointers: the dispatcher calls the handler directly). Kernel names and
// constants were checked against Linux 6.1 source (include/linux/irqreturn.h, include/linux/interrupt.h,
// kernel/irq/manage.c, kernel/irq/spurious.c, drivers/pci/msi/) and include/uapi/linux/pci_regs.h.
export const parts: Lesson[] = [
  L({
    id: 'm14-irq.1', title: 'IRQ',
    summary: 'An interrupt is a hardware signal. It makes the CPU stop at the next instruction boundary and run kernel code for the device that raised it.',
    prerequisites: ['m14-mmio'],
    intro: [
      "A device cannot call a function in the kernel. When it needs attention (a packet arrived, a transfer finished, the link went down) it raises an **interrupt**: a tap on the CPU's shoulder. The CPU stops what it is doing at the next **instruction boundary**, saves its state and jumps to the kernel's interrupt entry code.",
      "Each interrupt source has a number, its **IRQ** (interrupt request number). The kernel uses the number to look up which driver code to run, then returns to the interrupted program as if nothing had happened. The alternative is **polling**: the driver reads the device's status register again and again, wasting CPU time when nothing is happening.",
      "Older PCI devices signal on physical wires called **INTx** (INTA# to INTD#). These are **level-triggered**: the line stays asserted for as long as the device has a pending reason (its **cause** bit is set). So the kernel's code must **acknowledge** the device, usually by reading or writing a cause register. **Only the acknowledge makes the device release a level-triggered line.**",
      "An **edge-triggered** signal is a single transition instead: it fires once.",
    ],
    terms: [
      { term: 'Interrupt', meaning: 'A hardware signal that makes the CPU run kernel code for a device, then resume what it was doing.' },
      { term: 'IRQ', meaning: 'Interrupt request number: the number that identifies an interrupt source to the kernel.' },
      { term: 'Instruction boundary', meaning: 'The point between two instructions, where the CPU checks for pending interrupts.' },
      { term: 'Polling', meaning: 'Repeatedly reading a status register to see whether something happened.' },
      { term: 'INTx', meaning: 'The four legacy PCI interrupt wires, INTA# to INTD#.' },
      { term: 'Level-triggered', meaning: 'Asserted for as long as the condition exists. It must be acknowledged at the device.' },
      { term: 'Edge-triggered', meaning: 'Signalled once by a transition.' },
      { term: 'Acknowledge', meaning: 'Tell the device its interrupt was seen (for example by reading a read-to-clear cause register).' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: between instructions the CPU checks its interrupt lines.\n// A level-triggered line stays asserted while the device's cause bit is set.\nunsigned nic_cause = 0;                    // a device register; the NIC uses IRQ 2\n\nint line_asserted(int irq) { return irq == 2 && nic_cause != 0; }\n\nvoid handle_irq(int irq) {                 // kernel: find the handler for this IRQ\n    printf(\"  -> irq %d: handler reads cause 0x%x and acknowledges it\\n\", irq, nic_cause);\n    nic_cause = 0;                         // acknowledged: the device releases the line\n}\n\nint main(void) {\n    for (int pc = 0; pc < 4; pc++) {\n        printf(\"cpu runs instruction %d\\n\", pc);\n        if (pc == 1) nic_cause = 0x80;     // a packet arrives during instruction 1\n        for (int irq = 0; irq < 4; irq++)  // instruction boundary: any line asserted?\n            if (line_asserted(irq)) handle_irq(irq);\n    }\n    return 0;\n}\n", note: 'A MODEL: the outer loop is the CPU running instructions; after each one it checks the interrupt lines (the inner loop). The NIC uses IRQ 2 and asserts its line while nic_cause is not 0. Watch the handler run right after instruction 1, and see that clearing nic_cause (the acknowledge) is what stops the line from firing again after instructions 2 and 3.' },
    internals: [
      "**Deliver.** On x86-64, the CPU's interrupt controller (the local APIC) delivers an interrupt as a **vector** number from 0 to 255. The CPU uses it as an index into the interrupt descriptor table, saves the interrupted state and jumps to the kernel's entry code.",
      "**Dispatch.** The kernel maps the vector back to its own Linux IRQ number and calls the code drivers registered for it. The next part shows how.",
      "**Count.** /proc/interrupts lists every IRQ with one counter per CPU, the interrupt controller, the hardware number and trigger type, and the device name. On this machine (an x86-64 VM) it shows lines such as `1: … IO-APIC 1-edge i8042` and `9: … IO-APIC 9-fasteoi acpi`. IO-APIC is the controller for wired interrupts; `edge` is edge-triggered, and `fasteoi` is how Linux handles a level-triggered line. Counters differ per machine; run `cat /proc/interrupts` twice and see which ones grow.",
      "**Storm.** If a level-triggered interrupt is never acknowledged at the device, the line stays asserted. The CPU re-enters the kernel's interrupt code as soon as it returns, over and over: an **interrupt storm**. The system spends all its time there.",
    ],
    experiments: [
      'Example 1: in the program, `nic_cause = 0x80;` is set during instruction 1, so the handler line is printed right after `cpu runs instruction 1`. The interrupt waits for the instruction boundary. It does not cut an instruction in half.',
      'Example 2: delete `nic_cause = 0;` from handle_irq. The handler now runs after instructions 1, 2 and 3: the line is still asserted at every boundary, because the device was never acknowledged. That is a small interrupt storm.',
      'Example 3: also set `nic_cause = 0x80;` just before the loop. The handler now runs twice: after instruction 0 (the first boundary after the cause was set) and again after instruction 1, when the next packet arrives. The device can raise its line at any time; the CPU notices it at the next check.',
    ],
    debug: {
      brief: 'A level-triggered device interrupt makes the system almost unusable: the handler runs again and again. Run the model.',
      code: "#include <stdio.h>\n\n// MODEL: a level-triggered line stays asserted while the device's\n// cause bit is set. This handler forgets to acknowledge the device.\nunsigned icr = 0x80;                     // device: \"packet received\" pending\n\nint buggy_handler(int irq) {\n    printf(\"irq %d: handler runs, schedules poll\\n\", irq);\n    return 1;                            // IRQ_HANDLED, but icr is never read or cleared\n}\n\nint main(void) {\n    int runs = 0;\n    while (icr != 0 && runs < 5) {       // line still asserted: the CPU re-enters\n        buggy_handler(11);\n        runs++;\n    }\n    if (icr != 0) printf(\"interrupt storm: line still asserted after %d runs\\n\", runs);\n    return 0;\n}\n",
      hint: 'What keeps a level-triggered line asserted, and does the handler change it?',
      rootCause: 'The handler never reads or clears the device\'s cause register (icr), so the device keeps the level-triggered line asserted and the CPU re-enters the handler as soon as it returns: an interrupt storm. Returning "handled" does not change what the device does.',
      fix: 'In the handler, read the cause register and acknowledge (clear) it at the device before returning: unsigned cause = icr; icr = 0;',
    },
    quiz: [
      { q: 'When does a CPU start running the kernel code for a pending interrupt?', options: ['At the next instruction boundary', 'In the middle of the current instruction', 'Only when the program calls a system call', 'Only after the program exits'], answer: 0, explain: 'The CPU checks for pending interrupts between instructions, saves its state, and jumps to the kernel\'s interrupt entry code.' },
      { q: 'A level-triggered line is asserted. What makes it go away?', options: ['The device clears its cause after the driver acknowledges it', 'The CPU finishing the current instruction', 'Returning from any function', 'Reading /proc/interrupts'], answer: 0, explain: 'A level-triggered line reflects the device\'s pending condition. Only acknowledging the device (clearing the cause) releases it.' },
      { q: 'What does /proc/interrupts show for each IRQ?', options: ['A count of interrupts per CPU, the controller, the trigger type and the device name', 'The handler\'s source code', 'The physical address of the device', 'How long each handler took'], answer: 0, explain: 'One counter per CPU column, then the controller (IO-APIC, PCI-MSI, PCI-MSIX…), the hardware number with the trigger type, and the names drivers registered.' },
      { q: 'Why are interrupts usually better than polling a status register?', options: ['The CPU does not waste time reading a register when nothing has happened', 'Interrupts make the device faster', 'Polling is not possible on PCI', 'Interrupts need no driver code'], answer: 0, explain: 'Polling costs a register read every time, even when there is nothing to do. An interrupt arrives only when there is work. (Under very heavy load, polling for a while can win; NAPI uses that idea.)' },
    ],
    practical: { task: 'In the program, change `if (pc == 1)` to `if (pc == 2)` and run it. After which instruction number does the handler line appear?', accept: ['2', 'instruction 2', 'after instruction 2', 'cpu runs instruction 2'], hint: 'The cause is set during that instruction; the check comes right after it.', explain: 'The device raises the line during instruction 2, and the CPU sees it at the boundary right after it, so the handler line follows `cpu runs instruction 2`.' },
  }),

  L({
    id: 'm14-irq.2', title: 'Handler',
    summary: 'A driver registers an interrupt handler with request_irq. The handler checks whether its device raised the interrupt and returns IRQ_NONE, IRQ_HANDLED or IRQ_WAKE_THREAD.',
    prerequisites: ['m14-irq.1'],
    intro: [
      "A driver tells the kernel what to run for an IRQ with `request_irq(irq, handler, flags, name, dev_id)`. The function it registers is the **interrupt handler (top half)**, with the signature `irqreturn_t handler(int irq, void *dev_id)`. The kernel stores the dev_id pointer and passes it back to the handler unchanged, so the handler can find its own device's data. `free_irq(irq, dev_id)` removes it again.",
      "Several devices can share one INTx line, like a doorbell shared by several flats. Each driver then passes the IRQF_SHARED flag, and must pass a non-NULL dev_id, or request_irq fails with -EINVAL. When the line fires, the kernel calls **every** handler on it. Each handler answers with one of IRQ_NONE / IRQ_HANDLED / IRQ_WAKE_THREAD. **A handler first checks its own device's cause register.** If its device did not raise the interrupt, it returns IRQ_NONE (\"not mine\"). If it did, the handler acknowledges the device and returns IRQ_HANDLED.",
      "The handler runs in **interrupt context**: it must not sleep, so it cannot wait for a mutex or allocate memory with GFP_KERNEL, and it should be short. Slow work goes to a **bottom half** that runs later.",
      "One kind of bottom half is a **threaded handler**. Register it with `request_threaded_irq(irq, handler, thread_fn, flags, name, dev_id)` and have the quick handler return IRQ_WAKE_THREAD. The kernel then runs thread_fn in a kernel thread, where sleeping is allowed.",
    ],
    terms: [
      { term: 'Interrupt handler (top half)', meaning: 'The function given to request_irq. It runs in interrupt context and must be short.' },
      { term: 'dev_id', meaning: 'A pointer the driver gives request_irq. The kernel passes it back to the handler and uses it in free_irq to find the right handler.' },
      { term: 'IRQ_NONE / IRQ_HANDLED / IRQ_WAKE_THREAD', meaning: 'Handler return values (0, 1, 2 in Linux 6.1): not my device; handled; please run my thread function.' },
      { term: 'IRQF_SHARED', meaning: 'request_irq flag that allows several handlers on one line.' },
      { term: 'Interrupt context', meaning: 'The state a handler runs in: it must not sleep.' },
      { term: 'Bottom half', meaning: 'Deferred work (threaded handler, softirq, tasklet or workqueue) that runs later, outside the handler.' },
    ],
    program: { code: "#include <stdio.h>\n\nenum { IRQ_NONE, IRQ_HANDLED, IRQ_WAKE_THREAD };      // the kernel's values 0, 1, 2\nconst char *ret_name[] = {\"IRQ_NONE\", \"IRQ_HANDLED\", \"IRQ_WAKE_THREAD\"};\nstruct nic { const char *name; unsigned cause; };     // cause: clears when read\n\nint nic_irq(int irq, void *dev_id) {                  // the top half\n    struct nic *n = dev_id;                           // dev_id: given to request_irq\n    unsigned cause = n->cause;                        // readl(): read-to-clear\n    n->cause = 0;\n    if (cause == 0) return IRQ_NONE;                  // shared line: not my device\n    printf(\"irq %d: %s acknowledges 0x%x\\n\", irq, n->name, cause);\n    return (cause & 0x4) ? IRQ_WAKE_THREAD : IRQ_HANDLED;   // 0x4 = link change: slow work\n}\n\nint main(void) {\n    struct nic a = {\"eth0\", 0}, b = {\"eth1\", 0};\n    struct nic *line5[2] = {&a, &b};                  // both registered with IRQF_SHARED\n    b.cause = 0x80;                                   // eth1 received a packet\n    for (int i = 0; i < 2; i++) printf(\"  %s -> %s\\n\", line5[i]->name, ret_name[nic_irq(5, line5[i])]);\n    a.cause = 0x4;                                    // eth0's link went down\n    for (int i = 0; i < 2; i++) printf(\"  %s -> %s\\n\", line5[i]->name, ret_name[nic_irq(5, line5[i])]);\n    return 0;\n}\n", note: 'A MODEL with the kernel\'s return values. line5[] plays the kernel\'s list of handlers registered on shared line 5; each call passes that device\'s dev_id. Watch the first interrupt: eth0 reads its cause, finds 0 and returns IRQ_NONE; eth1 finds 0x80 and returns IRQ_HANDLED. On the second, eth0 sees the slow link-change cause (0x4) and asks for its thread.' },
    internals: [
      "**Register.** The declarations in Linux 6.1 (include/linux/interrupt.h): `int request_threaded_irq(unsigned int irq, irq_handler_t handler, irq_handler_t thread_fn, unsigned long flags, const char *name, void *dev);`. `request_irq()` is the same call with thread_fn = NULL. If handler is NULL, the kernel installs a default handler that just returns IRQ_WAKE_THREAD. That case also needs IRQF_ONESHOT (unless the interrupt controller is marked oneshot-safe), which keeps the line masked until thread_fn finishes.",
      "**Dispatch.** The kernel keeps, for each IRQ, a list of the handlers registered on it (struct irqaction, each with its handler and dev_id). On an interrupt it calls them in turn and combines their return values.",
      "**Detect.** If one interrupt keeps arriving and nobody returns IRQ_HANDLED, the spurious-interrupt detector (kernel/irq/spurious.c) counts it. When more than 99,900 of 100,000 interrupts went unhandled, it prints \"irq N: nobody cared\" and disables the IRQ, which stops every device on that line.",
      "**Defer.** Network drivers use **NAPI** as their bottom half. The handler masks the device's receive interrupt and calls napi_schedule(). A poll function then processes many packets in one go and unmasks the interrupt when the work runs out.",
    ],
    experiments: [
      'Example 1: on the first interrupt in the program, eth0 is called first. Its cause is 0, so it returns IRQ_NONE without touching anything, and the kernel moves on to eth1, which returns IRQ_HANDLED. On a shared line, IRQ_NONE is the normal answer for the devices that were quiet.',
      'Example 2: set both `a.cause = 0x80;` and `b.cause = 0x80;` before the first loop. Both handlers print an acknowledge line and both return IRQ_HANDLED: one interrupt on a shared line can cover two devices at once.',
      'Example 3: `return (cause & 0x4) ? IRQ_WAKE_THREAD : IRQ_HANDLED;` sends the link change (0x4) to the thread. Updating link state may need a mutex, which may sleep, so it cannot run in the handler itself. A cause of 0x84 also returns IRQ_WAKE_THREAD, and the thread then deals with both bits.',
    ],
    debug: {
      brief: 'eth0 and eth1 share line 5. Only eth1 receives packets, but eth0 polls its ring every time. Run the model.',
      code: "#include <stdio.h>\n\n// MODEL: eth0 and eth1 share interrupt line 5. eth0's handler does not\n// check whether eth0 raised the interrupt.\nstruct nic { const char *name; unsigned cause; int polls; };\n\nint nic_irq(int irq, void *dev_id) {\n    struct nic *n = dev_id;\n    (void)irq;\n    n->cause = 0;                        // bug: cause read but never tested\n    n->polls++;                          // schedules a poll of its empty ring\n    return 1;                            // IRQ_HANDLED\n}\n\nint main(void) {\n    struct nic eth0 = {\"eth0\", 0, 0}, eth1 = {\"eth1\", 0, 0};\n    for (int pkt = 0; pkt < 3; pkt++) {  // eth1 receives three packets\n        eth1.cause = 0x80;\n        nic_irq(5, &eth0);\n        nic_irq(5, &eth1);\n    }\n    printf(\"eth0 polls: %d (it received nothing)\\n\", eth0.polls);\n    printf(\"eth1 polls: %d\\n\", eth1.polls);\n    return 0;\n}\n",
      hint: 'What should a handler on a shared line do when its own cause register is 0?',
      rootCause: 'eth0\'s handler never tests the cause it read; it claims every interrupt on the line and returns IRQ_HANDLED. On a shared line it is called for eth1\'s interrupts too, so it schedules useless polls. Worse, always returning IRQ_HANDLED hides a stuck interrupt from the kernel\'s "nobody cared" detector.',
      fix: 'unsigned cause = n->cause; n->cause = 0; if (cause == 0) return IRQ_NONE; then do the work and return IRQ_HANDLED.',
    },
    quiz: [
      { q: 'Two devices share a line. Device A\'s handler is called, but A did not raise the interrupt. What should it return?', options: ['IRQ_NONE', 'IRQ_HANDLED', 'IRQ_WAKE_THREAD', '-EBUSY'], answer: 0, explain: 'IRQ_NONE says "not mine". The kernel calls the other handlers on the line as well.' },
      { q: 'Which of these may an interrupt handler do?', options: ['Read and acknowledge its device\'s cause register', 'Wait for a mutex', 'Allocate memory with GFP_KERNEL', 'Call msleep(10)'], answer: 0, explain: 'Handlers run in interrupt context and must not sleep. Mutexes, GFP_KERNEL allocations and msleep may sleep; they belong in a threaded handler or another bottom half.' },
      { q: 'request_irq(irq, h, IRQF_SHARED, "nic", NULL) is called. What happens in Linux 6.1?', options: ['It fails with -EINVAL: a shared IRQ needs a non-NULL dev_id', 'It succeeds; dev_id is optional', 'The kernel picks a dev_id', 'The handler is installed but never called'], answer: 0, explain: 'kernel/irq/manage.c rejects IRQF_SHARED with a NULL dev_id: free_irq() would not be able to tell the handlers on the line apart.' },
      { q: 'What does returning IRQ_WAKE_THREAD from the handler do?', options: ['Asks the kernel to run the thread_fn given to request_threaded_irq', 'Wakes the user process that opened the device', 'Restarts the handler', 'Disables the IRQ'], answer: 0, explain: 'The quick handler acknowledges the device and returns IRQ_WAKE_THREAD; the kernel then runs thread_fn in a kernel thread, where it may sleep.' },
    ],
    practical: { task: 'Which return value tells the kernel that an interrupt handler did not recognise the interrupt as coming from its device?', accept: ['irq_none'], hint: 'The other two are IRQ_HANDLED and IRQ_WAKE_THREAD.', explain: 'IRQ_NONE. It matters on shared lines and feeds the kernel\'s spurious-interrupt detection.' },
  }),

  L({
    id: 'm14-irq.3', title: 'MSI',
    summary: 'With MSI a PCI device signals an interrupt by writing a small message to a special memory address. No wire is involved.',
    prerequisites: ['m14-irq.2'],
    intro: [
      "Wires are scarce and shared, so PCI added **message-signalled interrupts (MSI)**. The device has no interrupt wire at all. **To interrupt, it performs an ordinary memory write**: a data value to a special address. The interrupt controller recognises writes to that address and turns them into an interrupt on a CPU. Each message is a separate event, like an edge, so there is no line to keep asserted.",
      "What the device writes, and where, is the **message address / message data** pair. Both live in the device's **MSI capability** in PCI configuration space, and the kernel fills them in, not the driver.",
      "The capability's **Message Control** register says how many vectors the device can use and how many are enabled, both as powers of two. MSI allows 1, 2, 4, 8, 16 or 32 vectors per function; each **vector** is one interrupt message. With several, the device puts the vector number in the low bits of the data, so all the vectors share one address and their data values are consecutive.",
      "A driver asks for vectors with `pci_alloc_irq_vectors(pdev, min, max, PCI_IRQ_MSI)`. It then gets the Linux IRQ number of vector i from **pci_irq_vector()**, as `pci_irq_vector(pdev, i)`, and passes it to request_irq as before. With MSI an IRQ is not shared, so the handler normally does not need IRQF_SHARED.",
    ],
    terms: [
      { term: 'MSI', meaning: 'Message-signalled interrupt: the device writes a data value to a special address instead of driving a wire.' },
      { term: 'Message address / message data', meaning: 'Where the device writes and what it writes. The kernel programs both into the MSI capability.' },
      { term: 'MSI capability', meaning: 'A structure in PCI configuration space holding Message Control, address and data.' },
      { term: 'Vector', meaning: 'One of a device\'s interrupt messages. Each gets its own Linux IRQ number.' },
      { term: 'pci_irq_vector()', meaning: 'Returns the Linux IRQ number for vector i of a device, for use with request_irq.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL of a PCI MSI capability. Message Control: bit 0 = MSI enable,\n// bits 3:1 = log2(vectors the device can use), bits 6:4 = log2(vectors enabled).\nunsigned msg_ctrl = 0x0a;                  // bits 3:1 = 5: capable of 32 vectors\nunsigned msg_addr, msg_data;\n\nvoid device_signal(int k) {                // an interrupt is one memory write\n    int enabled = 1 << ((msg_ctrl >> 4) & 7);\n    if (!(msg_ctrl & 1) || k >= enabled) { printf(\"vector %d: not enabled\\n\", k); return; }\n    unsigned data = (msg_data & ~(unsigned)(enabled - 1)) | k;   // low bits = vector\n    printf(\"vector %d: device writes 0x%04x to 0x%08x\\n\", k, data, msg_addr);\n}\n\nint main(void) {\n    printf(\"capable of %d vectors\\n\", 1 << ((msg_ctrl >> 1) & 7));\n    device_signal(0);                      // MSI not enabled yet\n    msg_addr = 0xfee00000;                 // x86: the local APIC address range\n    msg_data = 0x40;                       // base value: low 2 bits zero\n    msg_ctrl |= (2 << 4) | 1;              // driver enables 4 vectors, then MSI\n    for (int k = 0; k < 5; k++) device_signal(k);\n    return 0;\n}\n", note: 'A MODEL of the MSI capability registers. Message Control 0x0a says the device is capable of 32 vectors (bits 3:1 = 5, and 2 to the 5th is 32). Watch device_signal(0) refuse before MSI is enabled; then the driver enables 4 vectors (bits 6:4 = 2), and vectors 0 to 3 each become one write with the vector number in the low bits of the data. Vector 4 is beyond what was enabled.' },
    internals: [
      "**Layout.** From include/uapi/linux/pci_regs.h: Message Control is at offset 2 of the capability. Bit 0 (PCI_MSI_FLAGS_ENABLE) enables MSI, bits 3:1 (PCI_MSI_FLAGS_QMASK) give log2 of the vectors the device can use, bits 6:4 (PCI_MSI_FLAGS_QSIZE) give log2 of the vectors enabled, bit 7 says 64-bit addresses are supported and bit 8 says per-vector masking is supported. Linux 6.1 computes the count as `1 << ((control & PCI_MSI_FLAGS_QMASK) >> 1)`, and the 3-bit field encodes at most 5, so 32 vectors.",
      "**Address.** On x86 (without interrupt remapping) the message address is in the range starting at 0xFEE00000, which the CPUs' local APICs decode. Bits 19:12 of the address select the target CPU, and the low 8 bits of the data are the CPU vector.",
      "**Ordering.** An MSI is a memory write, so it travels the same PCIe path as the device's earlier data writes and cannot overtake them. When the handler runs, data the device wrote before the interrupt is already in memory. A wired INTx interrupt gives no such guarantee.",
      "**Limits.** In a multi-vector MSI all vectors share one address, so they all go to the same CPU. That limitation, and the 32-vector limit, is why multi-queue devices use MSI-X (next part). In /proc/interrupts MSI interrupts appear with the controller name PCI-MSI.",
    ],
    experiments: [
      'Example 1: the first `device_signal(0)` prints `vector 0: not enabled`: Message Control bit 0 is still clear. Until the kernel enables MSI, the device must not send messages.',
      'Example 2: with 4 vectors enabled and base data 0x40, vector 3 writes 0x0043: the low 2 bits of the data carry the vector number. With 8 vectors enabled the low 3 bits would be used, so the base must have its low 3 bits zero.',
      'Example 3: change `(2 << 4)` to `(5 << 4)` (enable 32 vectors). All five calls in the loop now print a write, vectors 0 to 4 giving data 0x0040 to 0x0044, because vector 4 is now inside the enabled range.',
    ],
    debug: {
      brief: 'A 4-queue device uses MSI. Every queue raises its interrupt, but only queue 0 is ever serviced. Run the model.',
      code: "#include <stdio.h>\n\n// MODEL: a device with 4 MSI vectors. The kernel gave them Linux IRQs\n// 40..43 (what pci_irq_vector(pdev, 0..3) returns). The driver requests\n// a handler for each queue, but always passes pdev->irq.\nint has_handler[64];\nint pdev_irq = 40;\n\nint pci_irq_vector(int nr) { return pdev_irq + nr; }\n\nint main(void) {\n    for (int q = 0; q < 4; q++)              // one request_irq() per queue...\n        has_handler[pdev_irq] = 1;           // ...but always with pdev->irq\n    for (int q = 0; q < 4; q++) {            // each queue's vector fires once\n        int irq = pci_irq_vector(q);\n        printf(\"queue %d -> irq %d: %s\\n\", q, irq, has_handler[irq] ? \"handled\" : \"no handler\");\n    }\n    return 0;\n}\n",
      hint: 'Which IRQ number does each request_irq call use, and which one does each queue\'s vector arrive on?',
      rootCause: 'Each vector has its own Linux IRQ number. The driver registered every queue on pdev->irq, which is the IRQ of vector 0 only, so the interrupts for vectors 1 to 3 arrive on IRQs with no handler (the kernel would treat them as spurious).',
      fix: 'Register each queue on its own vector: request_irq(pci_irq_vector(pdev, q), handler, 0, name, &queue[q]);',
    },
    quiz: [
      { q: 'How does a device signal an MSI?', options: ['It writes a data value to a special memory address', 'It pulls an interrupt wire low', 'It sets a bit in config space that the CPU polls', 'It sends an Ethernet frame'], answer: 0, explain: 'An MSI is an ordinary memory write. The interrupt controller recognises the address and raises the interrupt.' },
      { q: 'What is the largest number of MSI (not MSI-X) vectors one PCI function can have?', options: ['32', '2048', '4', '256'], answer: 0, explain: 'The enable field is 3 bits of log2, at most 5: 2 to the 5th = 32. MSI-X allows 2048.' },
      { q: 'Why does a device\'s earlier DMA data never arrive after its MSI?', options: ['The MSI is a memory write on the same PCIe path, and it cannot overtake earlier writes', 'The CPU waits 1 ms before running the handler', 'MSI disables DMA', 'The driver flushes the cache first'], answer: 0, explain: 'PCIe keeps posted writes from one device in order, so the interrupt message arrives after the data it announces.' },
      { q: 'A driver got 4 MSI vectors. Which call gives the Linux IRQ number to pass to request_irq for vector 2?', options: ['pci_irq_vector(pdev, 2)', 'pdev->irq', 'pci_alloc_irq_vectors(pdev, 2, 2, PCI_IRQ_MSI)', '2'], answer: 0, explain: 'pci_irq_vector() maps a vector index to its Linux IRQ number. pdev->irq is only the first one.' },
    ],
    practical: { task: 'Message Control bits 6:4 hold 3. How many MSI vectors are enabled?', accept: ['8', 'eight'], hint: 'The field holds log2 of the count.', explain: '2 to the 3rd = 8 vectors.' },
  }),

  L({
    id: 'm14-irq.4', title: 'MSI-X',
    summary: 'MSI-X gives each of up to 2048 vectors its own address, data and mask bit. They are stored in a table inside one of the device\'s BARs.',
    prerequisites: ['m14-irq.3'],
    intro: [
      "**MSI-X** fixes MSI's limits. Instead of one address and consecutive data values, the device has an **MSI-X table**, like a phone book with one 16-byte entry per vector. Each entry has its own message address, message data and **vector control** word, whose bit 0 masks that vector. A function can have up to **2048** entries.",
      "The table is too big for configuration space, so it lives in device memory, inside one of the device's BARs. The MSI-X capability says which BAR (the **BIR**, BAR indicator, in the low 3 bits of the Table Offset/BIR register) and at what offset. A second structure, the **Pending Bit Array (PBA)**, has one bit per vector. **A masked vector is never sent: the device sets its pending bit instead, and sends the message once the vector is unmasked.**",
      "Every vector has its own address, so each one can go to a different CPU. The set of CPUs a vector may be delivered to is its **interrupt affinity**. Multi-queue network cards give every receive and transmit queue its own vector and spread them over CPUs, so packets are processed in parallel.",
      "The driver code is the same as for MSI, with `PCI_IRQ_MSIX`: `pci_alloc_irq_vectors(pdev, 1, nqueues + 1, PCI_IRQ_MSIX | PCI_IRQ_MSI)`, then `request_irq(pci_irq_vector(pdev, i), …)` per vector.",
    ],
    terms: [
      { term: 'MSI-X', meaning: 'Message-signalled interrupts with a per-vector table: own address, data and mask for each of up to 2048 vectors.' },
      { term: 'MSI-X table', meaning: 'An array of 16-byte entries (address low, address high, data, vector control) in a device BAR.' },
      { term: 'BIR', meaning: 'BAR indicator: the low 3 bits of the Table Offset/BIR register, naming the BAR that holds the table.' },
      { term: 'Vector control', meaning: 'The fourth word of an entry. Bit 0 masks the vector.' },
      { term: 'Pending Bit Array (PBA)', meaning: 'One bit per vector, set when a masked vector wanted to fire.' },
      { term: 'Interrupt affinity', meaning: 'The set of CPUs an interrupt may be delivered to (/proc/irq/N/smp_affinity_list).' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL of MSI-X: a table of 16-byte entries inside one of the device's BARs.\nstruct msix_entry { unsigned addr_lo, addr_hi, data, ctrl; };   // ctrl bit 0 = mask\nunsigned msg_ctrl = 0x8003;          // bit 15 = enable, bits 10:0 = table size - 1\nunsigned table_reg = 0x2003;         // Table Offset/BIR: bits 2:0 = BAR, rest = offset\nstruct msix_entry table[4];\nunsigned pba;                        // Pending Bit Array: one bit per entry\n\nvoid device_signal(int k) {\n    if (table[k].ctrl & 1) { pba |= 1u << k; printf(\"vector %d masked: pending bit set\\n\", k); return; }\n    printf(\"vector %d: write 0x%02x to 0x%08x\\n\", k, table[k].data, table[k].addr_lo);\n}\n\nint main(void) {\n    printf(\"%u entries in BAR %u at offset 0x%x\\n\", (msg_ctrl & 0x7ff) + 1, table_reg & 7, table_reg & ~7u);\n    for (unsigned k = 0; k < 4; k++) {           // driver fills each entry\n        table[k].addr_lo = 0xfee00000 | (k << 12);  // bits 19:12 = target CPU's APIC ID\n        table[k].data = 0x50 + k;                   // bits 7:0 = CPU vector\n    }\n    table[2].ctrl = 1;                           // the driver masks vector 2\n    for (int k = 0; k < 4; k++) device_signal(k);\n    table[2].ctrl = 0;                           // unmask: the pending message goes out\n    if (pba & 4) { pba &= ~4u; device_signal(2); }\n    return 0;\n}\n", note: 'A MODEL of the MSI-X structures. Message Control 0x8003 has the enable bit (15) set and table size field 3, meaning 4 entries; 0x2003 puts the table in BAR 3 at offset 0x2000. Watch each vector get a different address (a different target CPU), vector 2 set its pending bit while masked, and the pending message go out after the unmask.' },
    internals: [
      "**Layout.** From include/uapi/linux/pci_regs.h: Message Control bits 10:0 (PCI_MSIX_FLAGS_QSIZE, 0x7FF) hold the table size minus one, so 0x7FF means 2048 entries (Linux 6.1: `msix_table_size(flags) = (flags & PCI_MSIX_FLAGS_QSIZE) + 1`). Bit 14 masks all vectors and bit 15 enables MSI-X. The Table and PBA registers each hold a BIR in bits 2:0 and an 8-byte-aligned offset in the rest. Each entry (PCI_MSIX_ENTRY_SIZE = 16) has the lower address at 0x0, upper address at 0x4, data at 0x8 and vector control at 0xC.",
      "**Request.** Requesting MSI-X vectors in a PCI driver (Linux 6.x API, listing; not runnable here):\n`nvec = pci_alloc_irq_vectors(pdev, 1, nqueues + 1, PCI_IRQ_MSIX | PCI_IRQ_MSI);`\n`if (nvec < 0) return nvec;`\n`for (i = 0; i < nvec; i++)`\n`    err = request_irq(pci_irq_vector(pdev, i), mynic_queue_irq, 0, names[i], &queues[i]);`\nOn teardown: free_irq() each vector, then pci_free_irq_vectors(pdev). The flag for wired interrupts is PCI_IRQ_LEGACY in Linux 6.1 and PCI_IRQ_INTX in newer kernels.",
      "**Observe.** In /proc/interrupts MSI-X vectors show the controller PCI-MSIX and the device address. Captured on the course VM, its virtio NIC has three: `65: … PCI-MSIX-0000:01:00.0 0-edge virtio1-config`, `66: … 1-edge virtio1-input.0` and `67: … 2-edge virtio1-output.0`. Affinity is in /proc/irq/N/smp_affinity_list. For queue vectors the kernel may set it itself (\"managed affinity\").",
    ],
    experiments: [
      'Example 1: Message Control 0x8003 & 0x7ff is 3, and the table size is that plus one: 4 entries. A device reporting 0x07ff has 2048 entries, the MSI-X maximum.',
      'Example 2: `table[k].addr_lo = 0xfee00000 | (k << 12);` gives vector 1 the address 0xfee01000. On x86 bits 19:12 of the address name the target CPU, so each vector can go to a different CPU. With MSI all vectors share one address.',
      'Example 3: delete the line `table[2].ctrl = 1;`. Vector 2 is then sent in order with the others and the pending bit is never set, so the last if does not fire and vector 2 is printed only once.',
    ],
    debug: {
      brief: 'Challenge: a driver masks a queue\'s MSI-X vector while it reconfigures the queue, then forgets to unmask it. Predict what the device does with that queue\'s interrupts, and what appears in /proc/interrupts.',
      hint: 'What does the device do with a masked vector that wants to fire?',
      rootCause: 'A masked vector is never sent: the device only sets its pending bit in the PBA. The queue\'s interrupt counter in /proc/interrupts stops growing, and the queue stalls (packets wait in its ring) even though the device and the other queues work.',
      fix: 'Clear bit 0 of the entry\'s vector control after the reconfiguration (in the kernel, through the irq chip: enable_irq() or the core unmasking the vector). The device then sends the pending message at once.',
    },
    quiz: [
      { q: 'What is the largest number of MSI-X vectors one PCI function can have?', options: ['2048', '32', '256', '65536'], answer: 0, explain: 'The table size field is 11 bits holding size minus one: 0x7FF + 1 = 2048.' },
      { q: 'Where is the MSI-X table stored?', options: ['In memory inside one of the device\'s BARs', 'In PCI configuration space', 'In system RAM allocated by the driver', 'In the CPU\'s local APIC'], answer: 0, explain: 'The capability in config space only points to it: BIR (which BAR) and offset.' },
      { q: 'A device wants to send vector 5, but bit 0 of entry 5\'s vector control is set. What happens?', options: ['It sets bit 5 in the Pending Bit Array and sends the message after the vector is unmasked', 'It sends the message anyway', 'It sends it on vector 0 instead', 'It resets itself'], answer: 0, explain: 'Masking holds the message back; the pending bit remembers it.' },
      { q: 'Why do multi-queue NICs prefer MSI-X over MSI?', options: ['Each queue gets its own vector with its own address, so each can go to a different CPU', 'MSI-X needs no driver code', 'MSI cannot interrupt at all on x86', 'MSI-X is faster to configure for one vector'], answer: 0, explain: 'MSI vectors share one address (one target), and there are at most 32. MSI-X gives up to 2048 independently routed vectors.' },
    ],
    practical: { task: 'The MSI-X Table Offset/BIR register reads 0x00004002. Which BAR holds the table? (a number)', accept: ['2', 'bar 2', 'bar2'], hint: 'The BIR is the low 3 bits.', explain: '0x00004002 & 7 = 2: BAR 2, at offset 0x4000.' },
  }),
];
