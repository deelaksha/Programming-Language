import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 14, status: 'ready' });

// m14-probe split into four one-idea parts: Discover -> Bind -> Probe -> Remove.
// Programs are user-space MODELS (nothing touches hardware). Kernel names quoted in prose were checked
// against Linux 6.12 source (drivers/base/dd.c, drivers/base/devres.c) and the Linux 7.0 headers.
export const parts: Lesson[] = [
  L({
    id: 'm14-probe.1', title: 'Discover: how the kernel finds devices',
    summary: "Some buses can be asked what is attached: that is enumeration. Other hardware must be described in advance by firmware.",
    prerequisites: ['m14-model'],
    intro: [
      "Before any driver can run, the kernel has to know that a device exists. Finding devices is **discovery**, and there are two ways to do it: ask, or read a description.",
      "Some buses can be asked. On PCI the kernel reads a small **configuration space** at every bus/device/function address, the **BDF**, such as 00:05.0. A slot with a card in it answers with its **vendor ID / device ID** pair; an empty slot answers with all ones, so the vendor ID reads 0xffff. USB devices describe themselves when they are plugged in. Asking a bus like this is **enumeration**.",
      "Other hardware cannot be asked. A UART or a GPIO block inside a system-on-chip sits at a fixed address, and reading that address tells you nothing about what is there. Firmware describes such devices in advance, in a **device tree / ACPI** description: ACPI tables on PCs, a device tree on most ARM and RISC-V boards.",
      "Either way the result is the same. For each device found, the kernel creates a device object (for PCI, a `struct pci_dev`) and adds it to its bus. The next part shows how a driver is chosen for it.",
    ],
    terms: [
      { term: 'Discovery', meaning: 'Finding out which devices exist, by asking a bus or by reading a firmware description.' },
      { term: 'Enumeration', meaning: 'Discovering the devices on a bus by asking it, as PCI and USB allow.' },
      { term: 'Vendor ID / device ID', meaning: 'Two 16-bit numbers a PCI device reports: who made it and which product it is.' },
      { term: 'BDF', meaning: 'Bus:device.function, the address of a PCI function, written like 00:05.0.' },
      { term: 'Device tree / ACPI', meaning: 'Firmware-provided descriptions of hardware that cannot be discovered by asking a bus.' },
    ],
    program: { code: `#include <stdio.h>

// MODEL of PCI enumeration on one bus with 8 slots. Reading the vendor ID
// of an empty slot returns 0xffff: nobody answered.
static const unsigned vendor[8] = {0x8086, 0xffff, 0x1af4, 0xffff, 0xffff, 0x10ec, 0xffff, 0xffff};
static const unsigned device[8] = {0x29c0, 0xffff, 0x1041, 0xffff, 0xffff, 0x8168, 0xffff, 0xffff};

int main(void) {
    int found = 0;
    for (int slot = 0; slot < 8; slot++) {
        if (vendor[slot] == 0xffff) {
            continue;                         // empty slot: skip it
        }
        printf("00:%02x.0  vendor %04x  device %04x\\n", slot, vendor[slot], device[slot]);
        found++;
    }
    printf("%d devices found\\n", found);
    return 0;
}
`, note: 'A MODEL of PCI enumeration: two arrays stand in for the vendor and device IDs that configuration reads would return on one bus. Watch the loop skip every slot whose vendor ID is 0xffff, and print a bus:device.function address only for slots where something answered.' },
    internals: [
      "**Scan.** At boot the kernel scans each PCI bus by reading the vendor ID of every device and function number; 0xffff means nothing is there. For each function that answers it reads the rest of the header, sizes the memory windows (BARs), creates a `struct pci_dev` and calls `device_add()`.",
      "**Recurse.** A **bridge** (header type 1) leads to another bus, which is scanned the same way, so the scan is recursive.",
      "**Describe.** Firmware-described devices are created from the description instead of a scan. With a device tree, `of_platform_populate()` creates a platform device for each node that has a `compatible` property; with ACPI, the kernel creates devices from the namespace in the ACPI tables. Lesson m14-platform covers these.",
      "**Inspect.** The IDs in the program are real PCI-SIG assignments: 0x8086 is Intel, 0x1af4 is Red Hat (used by virtio devices) and 0x10ec is Realtek. 8086:29c0 is the host bridge QEMU emulates for its q35 machine. On a Linux machine `lspci -nn` prints each device with its `[vendor:device]` pair, and `/sys/bus/pci/devices/` has one directory per function, named with the full domain:bus:device.function address such as `0000:00:00.0`.",
    ],
    experiments: [
      "Example 1: the slot with `vendor[1] == 0xffff` is skipped by `continue`, so no line is printed for 00:01.0. 0xffff is what a configuration read returns when no device answers.",
      "Example 2: `printf(\"00:%02x.0\", 5)` prints `00:05.0`: bus 0, device 5, function 0. %02x prints the device number as two hex digits, the same way lspci writes addresses.",
      "Example 3: a UART at address 0xfe650000 inside an SoC has no configuration space. Reading its registers returns whatever those registers hold, not an ID, so the kernel learns about it only from the device tree or ACPI.",
      "Change slot 3's vendor to 0x8086 and its device to 0x100e. Predict the new output, then run it.",
    ],
    debug: {
      brief: "This bus scan should find 2 devices but reports 4. Run it.",
      code: `#include <stdio.h>

// MODEL: a bus scan with the wrong test for an empty slot.
static const unsigned vendor[4] = {0x8086, 0xffff, 0x1af4, 0xffff};

int main(void) {
    int found = 0;
    for (int slot = 0; slot < 4; slot++) {
        if (vendor[slot] == 0) {
            continue;                         // "empty slot"?
        }
        printf("00:%02x.0  vendor %04x\\n", slot, vendor[slot]);
        found++;
    }
    printf("%d devices found\\n", found);
    return 0;
}
`,
      hint: "What value does an empty slot really return for its vendor ID?",
      rootCause: "The loop treats vendor ID 0 as \"empty\", but an empty PCI slot returns all ones: 0xffff. So the two empty slots pass the test and are reported as devices with vendor ffff.",
      fix: "Test for the real \"nobody answered\" value: if (vendor[slot] == 0xffff) continue;",
    },
    quiz: [
      { q: "What does a PCI configuration read of the vendor ID return for an empty slot?", options: ["0xffff", "0x0000", "An error code", "The previous device's ID"], answer: 0, explain: "No device drives the bus, so the read returns all ones: 0xffff." },
      { q: "Why does an SoC's UART need a device-tree node, while a PCI network card does not?", options: ["The UART sits at a fixed address and there is no protocol to ask what it is", "UARTs are slower than network cards", "The device tree is only used for serial ports", "PCI cards cannot be described by firmware"], answer: 0, explain: "PCI devices can be enumerated through configuration space; on-chip blocks cannot, so firmware describes them." },
      { q: "In the PCI address 00:05.0, what is 05?", options: ["The device number", "The bus number", "The function number", "The vendor ID"], answer: 0, explain: "The format is bus:device.function, so bus 00, device 05, function 0." },
      { q: "What does the program print last?", code: "vendor[8] = {0x8086, 0xffff, 0x1af4, 0xffff, 0xffff, 0x10ec, 0xffff, 0xffff}", options: ["3 devices found", "8 devices found", "5 devices found", "0 devices found"], answer: 0, explain: "Three entries are not 0xffff: slots 0, 2 and 5." },
    ],
    practical: { task: "Write the vendor ID (in hex) that an empty PCI slot returns.", accept: ['0xffff', 'ffff'], hint: "All 16 bits are ones.", explain: "0xffff: no device answered, so the bus reads as all ones." },
  }),

  L({
    id: 'm14-probe.2', title: 'Bind: matching a device to a driver',
    summary: "A driver lists the device IDs it supports. When a device's IDs match an entry, the core calls the driver's probe(), and if probe succeeds the two are bound.",
    prerequisites: ['m14-probe.1'],
    intro: [
      "A discovered device has no driver yet. Each driver carries an **ID table**, a guest list of the devices it can handle. For PCI each entry holds a vendor ID and a device ID (written with the `PCI_DEVICE(vendor, device)` macro), and a field set to **PCI_ANY_ID** matches any value. The table ends with an empty entry.",
      "When a device is added, or a new driver registers, the bus's **match** function compares the device's IDs with the driver's table. On a match, the driver core calls that driver's **probe()**. If probe returns 0, the device is **bound** to the driver: from now on that driver owns it. **A device is bound to at most one driver at a time.**",
      "The core tries the drivers on a bus in the order they registered. The first one whose table matches and whose probe returns 0 wins. If a matching driver's probe fails, the core moves on and lets the next matching driver try.",
      "The table also drives module loading. **MODULE_DEVICE_TABLE** publishes it, so the right module can be loaded automatically when a matching device appears.",
    ],
    terms: [
      { term: 'ID table', meaning: 'A driver\'s list of the devices it supports, ending with an empty entry.' },
      { term: 'Match', meaning: 'The bus\'s test of a device against a driver\'s ID table.' },
      { term: 'Bound', meaning: 'A device whose driver\'s probe() returned 0; the driver now owns the device.' },
      { term: 'PCI_ANY_ID', meaning: 'A wildcard value, (~0) in the kernel, that matches any ID in that field.' },
      { term: 'MODULE_DEVICE_TABLE', meaning: 'A macro that publishes a driver\'s ID table so the right module can be loaded automatically.' },
    ],
    program: { code: `#include <stdio.h>

// MODEL of a PCI driver's ID table and the bus's match step.
struct pci_id { unsigned vendor, device; };
static const struct pci_id mynic_ids[] = {
    {0x10ec, 0x8168},
    {0x10ec, 0x8136},
    {0, 0},                                   // the table ends with an empty entry
};
struct dev { const char *bdf; unsigned vendor, device; };

static int matches(const struct dev *d) {
    for (const struct pci_id *id = mynic_ids; id->vendor != 0; id++) {
        if (id->vendor == d->vendor && id->device == d->device) return 1;
    }
    return 0;
}

int main(void) {
    const struct dev devs[3] = {{"00:02.0", 0x1af4, 0x1041}, {"00:05.0", 0x10ec, 0x8168},
                                {"00:06.0", 0x10ec, 0x8136}};
    for (int i = 0; i < 3; i++) {
        printf("%s %04x:%04x -> %s\\n", devs[i].bdf, devs[i].vendor, devs[i].device,
               matches(&devs[i]) ? "mynic: call probe()" : "not mine");
    }
    return 0;
}
`, note: 'A MODEL of a PCI ID table and the match step. The table ends with {0, 0}, and the loop stops there. Watch which of the three devices match: only the two whose vendor AND device IDs both appear in one entry.' },
    internals: [
      "**Declare.** A real table (listing, Linux 6.x API):\n`static const struct pci_device_id mynic_ids[] = { { PCI_DEVICE(0x10ec, 0x8168) }, { PCI_DEVICE(0x10ec, 0x8136) }, { } };`\n`MODULE_DEVICE_TABLE(pci, mynic_ids);`\nThe `{ }` entry is the terminator. `struct pci_device_id` also has subvendor, subdevice, class and class_mask fields; PCI_DEVICE sets the subsystem fields to PCI_ANY_ID, so they match anything.",
      "**Publish.** MODULE_DEVICE_TABLE copies the table into the module file as **aliases**. The kernel publishes each device's IDs as a string, readable in `/sys/bus/pci/devices/<address>/modalias` (for example `pci:v00008086d000029C0sv…`), and udev runs modprobe with it, which loads every module whose alias matches. That is how a driver gets loaded for a card you have just plugged in.",
      "**Bind.** In the driver core (drivers/base/dd.c, Linux 6.12), attaching a device walks the bus's drivers in order and calls the bus's match function for each; on a match it calls `driver_probe_device()`. A probe error is ignored for the purpose of the walk, so the next driver gets its turn. After binding, `/sys/bus/pci/devices/<address>/driver` is a symlink to the driver, and root can detach it by writing the address to the driver's `unbind` file.",
    ],
    experiments: [
      "Example 1: no entry in the table has vendor 0x1af4, so for device 1af4:1041 `matches()` returns 0 and the program prints `not mine`. Some other driver (virtio-pci) will claim it.",
      "Example 2: the loop `for (id = mynic_ids; id->vendor != 0; id++)` stops at the `{0, 0}` entry. Without that terminator it would read past the end of the array, which is undefined behaviour; the kernel's tables end with `{ }` for the same reason.",
      "Example 3: matching needs both fields. A device 10ec:8139 shares the vendor with both entries but matches neither, because no entry has device 0x8139.",
      "Add an entry {0x1af4, 0x1041} before the terminator and predict the first output line.",
    ],
    debug: {
      brief: "A new driver never probes the card it was written for. lspci -nn says the card is 10ec:8168. Run the model.",
      code: `#include <stdio.h>

// MODEL: a driver whose ID table never matches its own card.
struct pci_id { unsigned vendor, device; };
static const struct pci_id mynic_ids[] = {
    {0x10ec, 0x8186},
    {0, 0},
};

int main(void) {
    unsigned vendor = 0x10ec, device = 0x8168;     // what the card reports (lspci -nn)
    int bound = 0;
    for (const struct pci_id *id = mynic_ids; id->vendor != 0; id++) {
        if (id->vendor == vendor && id->device == device) bound = 1;
    }
    printf("00:05.0 %04x:%04x: %s\\n", vendor, device, bound ? "probe() called" : "no driver");
    return 0;
}
`,
      hint: "Compare the table entry with the card's IDs digit by digit.",
      rootCause: "The table says device 0x8186, but the card reports 0x8168: two digits are swapped. Matching is exact, so nothing matches, probe() is never called, and the kernel prints no error, because a device with no matching driver is a normal situation.",
      fix: "Copy the IDs from lspci -nn output: {0x10ec, 0x8168}. Then check /sys/bus/pci/devices/<address>/driver to confirm the device is bound.",
    },
    quiz: [
      { q: "When does the driver core call a driver's probe()?", options: ["When the device's IDs match an entry in the driver's ID table", "Every time the device raises an interrupt", "Only when a program opens the device", "When the module file is copied to disk"], answer: 0, explain: "Matching comes first; probe is called only for a device that matches." },
      { q: "Two loaded drivers both list 10ec:8168. Driver X registered first and its probe returns 0. Which driver is bound?", options: ["X", "The other one", "Both of them", "Neither: the conflict blocks binding"], answer: 0, explain: "The core tries drivers in registration order and stops at the first one whose probe succeeds. A device has at most one driver." },
      { q: "Why does an ID table end with an empty entry?", options: ["It marks the end, so code walking the table knows where to stop", "It matches every device", "It is required by printf", "It stores the driver's name"], answer: 0, explain: "The table has no separate length; the all-zero entry is the terminator." },
      { q: "What does MODULE_DEVICE_TABLE(pci, mynic_ids) make possible?", options: ["Loading the module automatically when a matching device appears", "Matching devices faster", "Running probe twice", "Sharing one device between two drivers"], answer: 0, explain: "It exports the table as module aliases, which modprobe matches against a device's modalias string." },
    ],
    practical: { task: "In sysfs, each bound PCI device directory has a symlink pointing to its driver. What is that entry called?", accept: ['driver'], hint: "It is a single word, in /sys/bus/pci/devices/<address>/.", explain: "driver → ../../../bus/pci/drivers/<name>. It disappears when the device is unbound." },
  }),

  L({
    id: 'm14-probe.3', title: 'Probe: acquiring resources and unwinding on failure',
    summary: "probe() acquires the device's resources step by step. When a step fails, it must undo the earlier steps in reverse order: by hand with goto labels, or automatically with devm_ functions.",
    prerequisites: ['m14-probe.2'],
    intro: [
      "**probe()** is where a driver takes ownership of a bound device. It runs a fixed sequence of steps: enable the device, claim its memory regions, map its registers, request its interrupt, and finally register it with a subsystem. Each step returns 0 on success or a negative **error code** such as -EBUSY (-16).",
      "Any step can fail. When one does, the steps that already succeeded must be undone, or their resources **leak**: a region stays claimed, and the next probe attempt fails with -EBUSY until reboot. This **error unwinding** runs in **reverse order** of acquiring, like taking plates off a stack, so nothing is released while a later resource still depends on it.",
      "Kernel code writes it as a **goto ladder**: one label per undo step, in reverse order. A failure jumps to the label that undoes everything acquired so far, and the code falls through the labels below it. The alternative is **managed resources** (devres / devm_* functions): `devm_` functions record each resource on the device, and the core releases them automatically, newest first, if probe fails.",
      "Sometimes a step fails only because another driver is not ready yet, such as a clock provider that has not probed. Then probe returns **-EPROBE_DEFER** and the core tries it again later.",
    ],
    terms: [
      { term: 'probe()', meaning: 'The driver callback that takes ownership of a device and acquires its resources.' },
      { term: 'Error code', meaning: 'Kernel functions return 0 for success and a negative errno value (-EBUSY, -ENOMEM…) for failure.' },
      { term: 'Error unwinding', meaning: 'Undoing the steps that succeeded, in reverse order, when a later step fails.' },
      { term: 'goto ladder', meaning: 'A sequence of labels at the end of a function, each undoing one step, reached with goto on failure.' },
      { term: 'devres / devm_*', meaning: 'Managed resources: recorded on the device and released automatically, in reverse order, when probe fails or after remove.' },
      { term: '-EPROBE_DEFER', meaning: 'A probe result meaning "a resource I need is not ready yet; try me again later" (value -517).' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>

// MODEL of probe(): each step stands for a kernel call. step 2 (request_irq) fails.
static const char *name[3] = {"enable_device", "request_regions", "request_irq"};
static int held[3];

static int acquire(int r) {
    if (r == 2) { printf("  %s FAILED (-16, EBUSY)\\n", name[r]); return -16; }
    held[r] = 1;
    printf("  %s ok\\n", name[r]);
    return 0;
}
static void release(int r) { held[r] = 0; printf("  undo %s\\n", name[r]); }

static int probe(void) {
    int err;
    err = acquire(0); if (err) goto out;
    err = acquire(1); if (err) goto undo_enable;
    err = acquire(2); if (err) goto undo_regions;
    return 0;
undo_regions:
    release(1);
undo_enable:
    release(0);
out:
    return err;
}

int main(void) {
    printf("probe returned %d\\n", probe());
    printf("still held: %d\\n", held[0] + held[1] + held[2]);
    return 0;
}
`, note: 'A MODEL compiled with gcc (the simulator does not run goto). Each acquire() stands for a kernel call. request_irq fails, so probe jumps to undo_regions and falls through undo_enable: the two earlier steps are undone in reverse order, and "still held" is 0.' },
    internals: [
      "**Acquire in order.** A typical PCI probe in order (listing, Linux 6.x API, not runnable here):\n`err = pci_enable_device(pdev);                  /* power up, enable BAR decoding */`\n`err = pci_request_regions(pdev, \"mynic\");       /* claim the BARs */`\n`hw = pci_iomap(pdev, 0, 0);                     /* map BAR 0 */`\n`err = request_irq(irq, mynic_irq, 0, \"mynic\", nic);`\n`err = register_netdev(netdev);                  /* last: now user space can use it */`\nEach line that can fail is followed by `if (err) goto <label>;`, and the labels at the end of the function call pci_iounmap, pci_release_regions and pci_disable_device in that reverse order.",
      "**Manage.** Managed versions push a release action onto the device's **devres** list instead: `pcim_enable_device()`, `devm_kzalloc()`, `devm_request_irq()`, and `devm_add_action_or_reset()` for any custom cleanup. If probe returns an error, the driver core calls `devres_release_all()`, which walks the list in reverse, so the newest resource is released first, exactly like the goto ladder. With every step managed, probe can simply `return err;` at each failure.",
      "**Defer.** `-EPROBE_DEFER` handles ordering between drivers. A driver that needs a clock, regulator or PHY provided by another driver gets -EPROBE_DEFER from the lookup if the provider has not probed yet, and returns it. The core puts the device on a deferred list and retries it each time another driver binds successfully.",
    ],
    experiments: [
      "Example 1: `err = acquire(1); if (err) goto undo_enable;`. When the second step fails, only the first has succeeded, so the jump goes to the label that undoes the first step and nothing else.",
      "Example 2: when step 2 (request_irq) fails, the jump lands on `undo_regions:`. There is no `return` between the labels, so after `release(1)` execution falls through to `undo_enable:` and runs `release(0)`. Output: `undo request_regions`, then `undo enable_device`.",
      "Example 3: with `devm_request_irq()` and `pcim_enable_device()`, the probe body becomes `err = step(); if (err) return err;` for every step. On failure the core releases the recorded resources newest first, which is the same order as the ladder.",
      "Change acquire() so step 1 fails instead of step 2. Predict the output, including the \"still held\" line, then run it.",
    ],
    debug: {
      brief: "After the first probe fails, the retry fails too, even though the interrupt is free now. Run it and read the second attempt.",
      code: `#include <stdio.h>

// MODEL: a probe() that undoes by hand on each error path, and misses one.
static const char *res_name[3] = {"enable_device", "request_regions", "request_irq"};
static int held[3];
static int irq_free = 0;              // first probe: the IRQ is busy

static int acquire(int r) {
    if (r == 2 && !irq_free) { printf("  %s FAILED\\n", res_name[r]); return -16; }
    if (held[r]) { printf("  %s FAILED (already held)\\n", res_name[r]); return -16; }
    held[r] = 1;
    printf("  %s ok\\n", res_name[r]);
    return 0;
}
static void release(int r) { held[r] = 0; printf("  undo %s\\n", res_name[r]); }

static int probe(void) {
    int err = acquire(0);
    if (err) return err;
    err = acquire(1);
    if (err) { release(0); return err; }
    err = acquire(2);
    if (err) { release(0); return err; }
    return 0;
}

int main(void) {
    printf("probe #1\\n");
    printf("-> %d\\n", probe());
    irq_free = 1;                     // later the IRQ becomes free: retry
    printf("probe #2\\n");
    printf("-> %d\\n", probe());
    return 0;
}
`,
      hint: "When request_irq fails, which of the two earlier steps are undone?",
      rootCause: "The request_irq error path releases only enable_device. request_regions stays held after the failed probe, so the retry's request_regions fails with -16 (EBUSY). Hand-written undo code on each early return is easy to get wrong; in a real kernel this shows up as \"can't reserve [mem …]\" in dmesg until reboot.",
      fix: "Release both: if (err) { release(1); release(0); return err; }. Better, use a goto ladder with one label per step, or managed resources (pcim_enable_device, devm_request_irq) so the core unwinds automatically.",
    },
    quiz: [
      { q: "probe() acquires A, then B, then C. C fails. What must it release?", options: ["A and B, in the order B then A", "Nothing: the core does it", "A, B and C", "Only B"], answer: 0, explain: "C was never acquired. B and A were, and they are released in reverse order (devres does the same when they are devm_ managed)." },
      { q: "What does the program print last?", code: "err = acquire(0); if (err) goto out;\nerr = acquire(1); if (err) goto undo_enable;\nerr = acquire(2); if (err) goto undo_regions;   /* fails with -16 */\n...\nprintf(\"still held: %d\\n\", held[0] + held[1] + held[2]);", options: ["still held: 0", "still held: 2", "still held: 1", "still held: 3"], answer: 0, explain: "The ladder undoes both earlier steps, so nothing is held." },
      { q: "In what order does the core release devm_ resources when probe fails?", options: ["Newest first (reverse order of acquiring)", "Oldest first", "Alphabetical order", "In no particular order"], answer: 0, explain: "devres_release_all() walks the device's resource list in reverse." },
      { q: "A driver's clock provider has not probed yet. What should its probe return?", options: ["-EPROBE_DEFER", "0", "-ENODEV", "-ENOMEM"], answer: 0, explain: "-EPROBE_DEFER puts the device on the deferred list; it is retried after other drivers bind." },
    ],
    practical: { task: "What error code (with its sign) does a probe return to say \"try again later, a resource I depend on is not ready\"?", accept: ['-eprobe_defer', 'eprobe_defer', '-517'], hint: "It is specific to probing and contains the word DEFER.", explain: "-EPROBE_DEFER (value -517 in the kernel) puts the device on the deferred-probe list." },
  }),

  L({
    id: 'm14-probe.4', title: 'Remove: undoing probe in reverse',
    summary: "remove() is called when a driver is unbound. It stops the device and releases everything probe acquired, in reverse order.",
    prerequisites: ['m14-probe.3'],
    intro: [
      "**remove()** is probe played backwards. The core calls it when a device is unbound from its driver: the module is unloaded (rmmod), the device is pulled out in a **hot-unplug**, or root writes the device's address to the driver's `unbind` file in sysfs. Each of these is an **unbind**.",
      "remove() releases everything probe acquired, in **reverse order**, for the same reason as in error unwinding: something acquired later may still be using something acquired earlier. Probe registers the device with its subsystem last, so remove unregisters it first. After that, user space can no longer reach the driver.",
      "The interrupt shows why the order matters. While an interrupt handler is registered, the device can call it at any moment. So remove must free the interrupt (and stop the device) before it frees the memory the handler writes to. Otherwise the handler may write into freed memory: a **use after free**.",
    ],
    terms: [
      { term: 'remove()', meaning: 'The driver callback that releases a device. It mirrors probe in reverse.' },
      { term: 'Unbind', meaning: 'Detaching a device from its driver; remove() runs as part of it.' },
      { term: 'Hot-unplug', meaning: 'Removing a device while the system runs, such as pulling out a USB stick.' },
      { term: 'Use after free', meaning: 'Accessing memory after it has been released: undefined behaviour in C, and a crash or corruption in a kernel.' },
    ],
    program: { code: `#include <stdio.h>

// MODEL of probe() and remove(). remove() undoes probe's steps in reverse order.
static const char *step[4] = {"enable_device", "request_regions", "request_irq", "register_netdev"};
static const char *undo[4] = {"disable_device", "release_regions", "free_irq", "unregister_netdev"};
static int held[4];

static int my_probe(void) {
    for (int i = 0; i < 4; i++) { held[i] = 1; printf("probe:  %s\\n", step[i]); }
    return 0;
}
static void my_remove(void) {
    for (int i = 3; i >= 0; i--) { held[i] = 0; printf("remove: %s\\n", undo[i]); }
}

int main(void) {
    if (my_probe() == 0) printf("bound: user space can use the device now\\n");
    my_remove();                              // rmmod, unplug or unbind
    printf("still held: %d\\n", held[0] + held[1] + held[2] + held[3]);
    return 0;
}
`, note: 'A MODEL: my_probe() acquires four things in order, my_remove() releases them with a loop that counts down. Compare the probe lines with the remove lines: the same four steps, in exactly the opposite order. register_netdev is last in probe and its undo is first in remove.' },
    internals: [
      "**Tear down.** A NIC's remove (listing, Linux 6.x API):\n`unregister_netdev(netdev);      /* user space can no longer use it */`\n`free_irq(irq, nic);             /* waits for a running handler to finish */`\n`pci_iounmap(pdev, hw);`\n`pci_release_regions(pdev);`\n`pci_disable_device(pdev);`\nfree_irq() does not return while the handler is running on another CPU, so after it returns the handler cannot touch the driver's data any more.",
      "**Release managed resources.** Managed (devm_) resources are released by the core after remove() returns, newest first (drivers/base/dd.c calls `devres_release_all()` in its unbind cleanup, Linux 6.12). That means a devm-requested interrupt is still registered while remove() runs. remove() must therefore stop the device from raising interrupts before it tears down anything the handler uses.",
      "**No failure.** Since Linux 6.11, the platform bus's `.remove` callback returns void; for PCI, `struct pci_driver`'s remove has long returned void. A remove cannot fail: by the time it is called, the device is going away whether the driver likes it or not.",
    ],
    experiments: [
      "Example 1: probe prints enable_device, request_regions, request_irq, register_netdev. remove prints unregister_netdev, free_irq, release_regions, disable_device: index 3 down to 0, so each undo matches the step at the same index.",
      "Example 2: `for (int i = 3; i >= 0; i--)` counts down. Writing `for (int i = 0; i < 4; i++)` would still release all four, but in probe's order, disabling the device while its interface is still registered and usable.",
      "Example 3: as root, `echo 0000:00:05.0 > /sys/bus/pci/drivers/<name>/unbind` calls that driver's remove() for the device; writing the address to `bind` calls probe() again.",
      "Make my_probe() stop after three steps (i < 3) and keep my_remove() unchanged. What goes wrong in the model, and how would remove know which steps succeeded?",
    ],
    debug: {
      brief: "The device's buffer gets corrupted during unload. Run the model and read the remove lines.",
      code: `#include <stdio.h>

// MODEL: remove() tears down in the wrong order.
static int irq_registered, buffer_alive;

static void irq_handler(void) {
    if (buffer_alive) printf("  irq handler: wrote into the buffer\\n");
    else printf("  irq handler: wrote into a FREED buffer\\n");
}
static void device_raises_irq(void) { if (irq_registered) irq_handler(); }

static void my_probe(void) {
    buffer_alive = 1; printf("probe: allocate buffer\\n");
    irq_registered = 1; printf("probe: request_irq\\n");
}
static void my_remove(void) {
    buffer_alive = 0; printf("remove: free buffer\\n");
    device_raises_irq();                  // the device is still running
    irq_registered = 0; printf("remove: free_irq\\n");
}

int main(void) {
    my_probe();
    device_raises_irq();
    my_remove();
    return 0;
}
`,
      hint: "Between which two remove steps can the device still call the handler?",
      rootCause: "remove() frees the buffer while the interrupt handler is still registered. The device is still running, raises an interrupt, and the handler writes into memory that was just freed: a use after free. Probe acquired buffer then IRQ, so remove must free IRQ then buffer.",
      fix: "Reverse the order in my_remove(): set irq_registered = 0 (free_irq) first, then free the buffer. In a real driver, also stop the device so it raises no more interrupts.",
    },
    quiz: [
      { q: "Why is register_netdev() the last step of a NIC's probe, and unregister_netdev() the first step of remove?", options: ["While registered, user space can use the device and call the driver, so everything it needs must exist", "It is the slowest call", "The kernel requires alphabetical order", "It frees the IRQ"], answer: 0, explain: "Registration publishes the device. Unregistering first cuts off user space before anything it relies on is torn down." },
      { q: "probe() did A, then B, then C, then D. In what order does remove() undo them?", options: ["D, C, B, A", "A, B, C, D", "D, A, B, C", "Only D"], answer: 0, explain: "Reverse order of acquisition." },
      { q: "When are a driver's devm_ resources released on unbind?", options: ["After remove() returns, newest first", "Before remove() is called", "Never: they leak", "At the next reboot"], answer: 0, explain: "The core runs the devres list in reverse after remove returns." },
      { q: "What does the program print last?", options: ["still held: 0", "still held: 4", "remove: disable_device", "bound: user space can use the device now"], answer: 0, explain: "remove clears all four held flags, then main prints the sum: 0." },
    ],
    practical: { task: "probe() did A, B, C, D in that order. Type the order in which remove() undoes them (letters separated by spaces).", accept: ['d c b a', 'dcba', 'd, c, b, a', 'd,c,b,a'], hint: "Last acquired, first released.", explain: "D C B A: the reverse of probe, so nothing is released while a later step still depends on it." },
  }),
];
