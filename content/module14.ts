import { Lesson } from '../lib/lesson-types';

// Module 14: device drivers and hardware communication.
// Kernel code is shown as listings (Linux 6.x API, not runnable here). Runnable programs are either
// user-space MODELS of a device (labelled as such) or real programs that use unprivileged interfaces
// (/dev, /sys, the ethtool ioctl). "Captured" output comes from the course's build VM:
// QEMU/KVM guest, Ubuntu 24.04, Linux 7.0.0-43-generic, pciutils 3.10.0, ethtool 6.7, run as a normal user.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 14, status: 'ready' });

export const module14: Lesson[] = [
  /* ------------------------------------------------------------------ 1 */
  L({
    id: 'm14-model', title: 'Drivers vs modules; the Linux device model', level: 'intermediate',
    summary: "A driver is code that operates one kind of hardware. A module is a way to load code into a running kernel. The device model ties buses, devices and drivers together.",
    prerequisites: ['m3-struct', 'm3-functions'],
    intro: [
      "A **device driver** is the part of the operating system that knows one kind of hardware: which registers start it, how it reports that data arrived, how to stop it. Applications never touch a network card directly. They call `read()`, `write()` or `send()`. The kernel routes the call to the right driver, and the driver turns it into register writes and memory transfers.",
      "A **kernel module** is something else: a `.ko` file (\"kernel object\") of kernel code that `modprobe` loads into a running kernel and `rmmod` removes. Most drivers are built as modules, so a distribution kernel can support thousands of devices without loading code for all of them. A driver can also be **built-in**, linked into the kernel image. And a module need not be a driver: it may add a filesystem or a firewall feature. **Driver = what the code does. Module = how it is packaged.**",
      "Linux manages all drivers the same way through the **device model**. It has three kinds of objects. A **bus** (PCI, USB, I2C, platform…) knows how to find devices and how to compare them with drivers. A **device** (`struct device`) is one piece of hardware the kernel knows about. A **driver** (`struct device_driver`) has `probe` and `remove` callbacks and an **ID table** of the devices it supports. When a device and a driver on the same bus **match**, the core calls the driver's **probe** function. If it succeeds, the device is **bound** to that driver.",
      "User space sees the device model in **sysfs**, under `/sys`. On the course VM, as a normal user, `/sys/bus/pci/devices/0000:01:00.0/` is the virtio network card. Its `driver` entry is a link to `/sys/bus/pci/drivers/virtio-pci`, and `lspci -v` prints `Kernel driver in use: virtio-pci` and `Kernel modules: virtio_pci` for it (captured, pciutils 3.10.0). The program below is a user-space **model** of the matching step, with plain arrays standing in for the kernel's lists.",
    ],
    terms: [
      { term: 'Device driver', meaning: 'Kernel code that operates one kind of hardware and offers it to the rest of the system through a standard interface.' },
      { term: 'Kernel module (.ko)', meaning: 'A loadable file of kernel code. modprobe loads it (with its dependencies), rmmod removes it.' },
      { term: 'Built-in', meaning: 'Linked into the kernel image: always present, cannot be unloaded.' },
      { term: 'Device model', meaning: 'The kernel framework of buses, devices and drivers. It handles matching, probing, power management and sysfs.' },
      { term: 'Bus', meaning: 'In the device model: a type of connection (PCI, USB, I2C, platform) with its own way to enumerate devices and match drivers.' },
      { term: 'Probe', meaning: 'The driver callback that takes control of a matched device. Returning 0 means success.' },
      { term: 'Bound', meaning: 'A device whose driver probed successfully. One device has at most one driver at a time.' },
      { term: 'sysfs (/sys)', meaning: 'A virtual filesystem that shows the device model: buses, devices, drivers and their attributes.' },
      { term: 'ID table', meaning: 'A driver\'s list of the devices it supports, such as PCI vendor:device pairs.' },
    ],
    lab: { id: 'm14-bind', caption: 'Choose one of the captured devices (virtio-net, ICH9 SMBus) or an example, then step through enumeration, the uevent, module loading, ID-table matching, probe and binding. Try the device that no driver claims, and the "then unbind" option.' },
    program: { note: 'A MODEL, not kernel code: arrays stand in for the bus\'s device and driver lists. Step into register_driver() and add_device() and watch both directions of matching: a new driver is tried against unbound devices, and a new device against registered drivers.', code: `#include <stdio.h>

// A user-space MODEL of the Linux device model's matching step.
// The kernel keeps a list of devices and a list of drivers per bus;
// whenever either list grows, it tries every new (device, driver) pair.
#define NDEV 5
#define NDRV 3
#define ANY 0xffff          // stands for PCI_ANY_ID

// devices the "bus" knows about: vendor and device ID from config space
unsigned dev_vendor[NDEV] = {0x1af4, 0x8086, 0x1234, 0x8086, 0};
unsigned dev_device[NDEV] = {0x1041, 0x2930, 0xabcd, 0x100e, 0};
int dev_driver[NDEV] = {-1, -1, -1, -1, -1};   // bound driver, -1 = none
int ndev = 4;

// drivers: one ID-table entry each, to keep the model small
char *drv_name[NDRV] = {"virtio-pci", "i801_smbus", "e1000"};
unsigned drv_vendor[NDRV] = {0x1af4, 0x8086, 0x8086};
unsigned drv_device[NDRV] = {ANY, 0x2930, 0x100e};
int ndrv = 0;                                  // registered so far

int bus_match(int d, int k) {
    return dev_vendor[d] == drv_vendor[k] &&
           (drv_device[k] == ANY || drv_device[k] == dev_device[d]);
}

int probe(int d, int k) {
    printf("    %s: probe(%04x:%04x) -> 0\\n", drv_name[k], dev_vendor[d], dev_device[d]);
    return 0;                                  // 0 = success, device is now bound
}

void try_bind(int d, int k) {
    if (dev_driver[d] == -1 && bus_match(d, k) && probe(d, k) == 0) {
        dev_driver[d] = k;
    }
}

// a module was loaded: pci_register_driver() -> walk the unbound devices
void register_driver(int k) {
    printf("register driver %s\\n", drv_name[k]);
    ndrv = k + 1;
    for (int d = 0; d < ndev; d++) {
        try_bind(d, k);
    }
}

// a device was hot-plugged: device_add() -> walk the registered drivers
void add_device(unsigned vendor, unsigned device) {
    int d = ndev++;
    dev_vendor[d] = vendor;
    dev_device[d] = device;
    printf("add device %04x:%04x\\n", vendor, device);
    for (int k = 0; k < ndrv; k++) {
        try_bind(d, k);
    }
}

int main(void) {
    register_driver(0);
    register_driver(1);
    add_device(0x1af4, 0x1042);                // another virtio device appears
    printf("final bindings:\\n");
    for (int d = 0; d < ndev; d++) {
        printf("  %04x:%04x -> %s\\n", dev_vendor[d], dev_device[d],
               dev_driver[d] == -1 ? "(no driver)" : drv_name[dev_driver[d]]);
    }
    register_driver(2);                        // load e1000 later
    printf("e1000 device now bound to: %s\\n", drv_name[dev_driver[3]]);
    return 0;
}
` },
    internals: [
      "**Match.** Each bus type is a `struct bus_type` with a `match()` function and usually a `probe()` wrapper. PCI's `pci_bus_match()` compares the device's vendor, device, subsystem and class codes with each entry of the driver's `id_table`. The platform bus compares device-tree `compatible` strings, ACPI IDs and names. USB compares vendor/product and interface classes. The core (drivers/base/dd.c) knows none of those details: it only asks the bus \"do these two match?\" and then calls probe.",
      "**Both directions.** `driver_register()` (called by `pci_register_driver()` when a module loads) walks every device on the bus that has no driver yet. `device_add()` (called when hardware is found, at boot or on hot-plug) walks every registered driver. Whichever comes second triggers the match, so **load order does not matter**.",
      "**Autoload.** Modules load automatically through **uevents** and **modalias** strings. When a device is added, the kernel sends a uevent to user space containing, for example, `MODALIAS=pci:v00001AF4d00001041sv00001AF4sd00001100bc02sc00i00` (captured from the virtio-net device's sysfs `uevent` file on the course VM). Each module declares its ID table with `MODULE_DEVICE_TABLE(pci, ids)`. `depmod` turns those tables into patterns in `modules.alias`, and udev runs `modprobe` with the alias, which loads the right module.",
      "**Skeleton.** A minimal PCI driver (Linux 6.x kernel API, shown as a listing; kernel code cannot run in this course's sandbox):\n`static const struct pci_device_id mynic_ids[] = { { PCI_DEVICE(0x8086, 0x100e) }, { } };`\n`MODULE_DEVICE_TABLE(pci, mynic_ids);`\n`static struct pci_driver mynic_driver = { .name = \"mynic\", .id_table = mynic_ids, .probe = mynic_probe, .remove = mynic_remove };`\n`module_pci_driver(mynic_driver);   /* generates module_init/module_exit that (un)register it */`\n`MODULE_LICENSE(\"GPL\");`",
      "**sysfs.** `/sys/bus/pci/devices/` lists devices, as links into the real device tree under `/sys/devices/`. `/sys/bus/pci/drivers/<name>/` lists each driver with links to its bound devices, plus `bind`, `unbind` and `new_id` files (root only; on the course VM they are mode `--w-------`). Every device directory has `vendor`, `device`, `class`, `resource`, `irq` and `modalias` files that any user can read.",
    ],
    experiments: [
      "In the program, change the vendor of the second device to 0x8087. Predict which driver binds it, then run it.",
      "Move register_driver(2) before the printf of the final bindings. What changes in the output? Why does the load order not change the final result?",
      "On a Linux machine, run `ls -l /sys/bus/pci/devices/*/driver` and `cat /sys/bus/pci/devices/*/modalias`. Pick one device and find its driver with `lspci -k`.",
      "In the lab, choose the unknown device 1234:abcd and step through. At which stage does the sequence end, and what would lspci show for it?",
    ],
    debug: {
      brief: "A new driver never binds to its device 1af4:1041, although the ID table seems to list it. Run the model.",
      code: `#include <stdio.h>

// MODEL: a new driver's ID table. The device is 1af4:1041 (vendor 1af4).
#define NIDS 2
unsigned id_first[NIDS]  = {0x1041, 0x1042};   // meant to be: vendor, device
unsigned id_second[NIDS] = {0x1af4, 0x1af4};

int main(void) {
    unsigned vendor = 0x1af4, device = 0x1041;  // read from config space
    int bound = 0;
    for (int i = 0; i < NIDS; i++) {
        if (id_first[i] == vendor && id_second[i] == device) {
            printf("match entry %d: probe()\\n", i);
            bound = 1;
        }
    }
    if (!bound) printf("no match: device stays unbound\\n");
    return 0;
}
`,
      hint: "Look at what each array holds and compare it with the comment above them.",
      rootCause: "The table stores the device ID in the vendor slot and the vendor ID in the device slot (0x1041 / 0x1af4), so the comparison never succeeds and probe() is never called. In real drivers the same thing happens with a hand-written struct pci_device_id initialiser in the wrong order; the device is simply left unbound and no error is printed.",
      fix: "Store vendor first and device second. In kernel code use the PCI_DEVICE(vendor, device) macro, which names the fields, and check the result in /sys/bus/pci/devices/<bdf>/driver.",
    },
    quiz: [
      { q: "Which statement is true?", options: ["Every module is a driver", "Every driver must be a module", "A driver can be built into the kernel image or built as a module", "Modules run in user space"], answer: 2, explain: "Driver describes what the code does; module describes how it is packaged. Built-in drivers are linked into the kernel; module code also runs in kernel space." },
      { q: "A PCI NIC is plugged in, but its driver module is loaded only later. What happens?", options: ["The NIC stays unbound until reboot", "When the driver registers, the core walks unbound devices, matches the NIC and calls probe()", "The kernel panics", "udev must call probe() directly"], answer: 1, explain: "driver_register() tries every device on the bus that has no driver yet, so the order of device and driver does not matter." },
      { q: "Which part of the kernel decides whether a PCI device and a PCI driver match?", options: ["The driver's probe()", "The bus's match function (pci_bus_match), comparing IDs with the driver's id_table", "udev", "The BIOS"], answer: 1, explain: "The driver core asks the bus to compare. Probe only runs after a match, and may still refuse the device." },
      { q: "lspci shows a device with no \"Kernel driver in use\" line. What is the most likely reason?", options: ["The device is broken", "No loaded driver's ID table matches it (or probe failed)", "sysfs is not mounted", "The device has no BARs"], answer: 1, explain: "Unmatched devices stay in sysfs, unbound. That is normal for hardware the kernel has no driver for." },
    ],
    practical: { task: "In sysfs, each PCI device directory has a symlink pointing to the driver it is bound to. What is that entry called?", accept: ['driver', 'driver symlink', '/sys/bus/pci/devices/<bdf>/driver'], hint: "It appears in the ls output of the device directory and links to /sys/bus/pci/drivers/…", explain: "/sys/bus/pci/devices/0000:01:00.0/driver → …/drivers/virtio-pci on the course VM. It disappears when the device is unbound." },
    revisitedIn: ['m14-probe', 'm14-platform'],
  }),

  /* ------------------------------------------------------------------ 2 */
  L({
    id: 'm14-probe', title: 'Discovery, binding, probe and remove',
    summary: "How the kernel finds hardware, what a driver's probe() must do and in which order, how it unwinds on failure, and why remove() undoes everything in reverse.",
    prerequisites: ['m14-model'],
    intro: [
      "Before a driver can act, the kernel must **discover** the hardware. Some buses can be asked. PCI devices answer configuration reads at each bus/device/function address; USB devices describe themselves when plugged in. This is **enumeration**. Other hardware cannot be found by asking, so firmware describes it in advance: ACPI tables on PCs, a **device tree** on most ARM and RISC-V boards.",
      "When a device and a driver match, the core calls the driver's **probe()**. Probe is where the driver takes ownership: enable the device, claim its memory regions, map its registers, set the DMA address limit, allocate queues, request interrupts. Last, it **registers** the device with a subsystem. For a NIC that is `register_netdev()`, after which `ip link` shows a new interface. Probe returns 0 for success: the device is bound. A negative **error code** means it is not.",
      "Any step of probe can fail. When a later step fails, the earlier ones must be undone, or resources leak: an interrupt stays claimed, a memory region stays reserved, and the next probe attempt fails with **-EBUSY**. This **error unwinding** goes **in reverse order**. Kernel code does it with a ladder of `goto` labels, or with **devres** (`devm_` functions), which record each resource and free it automatically if probe fails or after remove.",
      "**remove()** runs when the driver is unbound: module unload, hot-unplug, or root writing to the driver's `unbind` file. It stops the device and releases everything **in the reverse order of probe**, so nothing is freed while something else may still use it. For example: unregister the network interface before freeing its interrupt, and free the interrupt before unmapping the registers its handler reads. The core calls probe and remove through a **function pointer** stored in the driver structure.",
    ],
    terms: [
      { term: 'Enumeration', meaning: 'Discovering the devices on a bus by asking it, as PCI and USB allow.' },
      { term: 'Device tree / ACPI', meaning: 'Firmware-provided descriptions of hardware that cannot be discovered by probing a bus.' },
      { term: 'Error code (-EBUSY, -ENODEV…)', meaning: 'Kernel functions return 0 for success and a negative errno value for failure.' },
      { term: 'Error unwinding', meaning: 'Undoing the steps that succeeded, in reverse order, when a later step fails.' },
      { term: 'devres / devm_*', meaning: 'Managed resources: recorded on the device and released automatically when probe fails or the driver unbinds.' },
      { term: '-EPROBE_DEFER', meaning: 'A probe result meaning "a resource I need is not ready yet; try me again later".' },
      { term: 'remove()', meaning: 'The driver callback that releases a device. It mirrors probe in reverse.' },
      { term: 'Function pointer', meaning: 'A variable that holds the address of a function. The driver core calls probe and remove through them.' },
    ],
    lab: { id: 'm14-bind', caption: 'Set "probe → -EPROBE_DEFER" and step through: the device goes on the deferred list and is retried after another driver binds. Then set "probe → -ENODEV", and finally "probe → 0" with "then unbind" to see remove() undo probe.' },
    program: { realOnly: true, note: 'A MODEL compiled with gcc: struct driver holds function pointers, exactly as struct pci_driver does. The second device\'s request_irq() fails, and the goto ladder releases the three earlier resources in reverse order. remove() then releases the first device\'s resources. Nothing touches hardware.', code: `#include <stdio.h>

// A user-space MODEL of a driver's probe() and remove().
// Each "acquire" stands for a kernel call such as pci_enable_device(),
// pci_request_regions(), pci_iomap() or request_irq(). Nothing touches hardware.

struct device {
    const char *name;
    int irq_busy;          // model: request_irq() will fail for this device
    int held[4];           // which resources this device currently holds
};

static const char *res_name[4] = {"enable_device", "request_regions", "iomap BAR0", "request_irq"};

static int acquire(struct device *d, int r) {
    if (r == 3 && d->irq_busy) {
        printf("  %-16s FAILED (-EBUSY)\\n", res_name[r]);
        return -16;                      // -EBUSY
    }
    d->held[r] = 1;
    printf("  %-16s ok\\n", res_name[r]);
    return 0;
}

static void release(struct device *d, int r) {
    d->held[r] = 0;
    printf("  undo %s\\n", res_name[r]);
}

// The classic kernel error-unwinding pattern: undo in reverse order with goto.
static int my_probe(struct device *d) {
    int err;
    printf("probe %s\\n", d->name);
    err = acquire(d, 0); if (err) goto out;
    err = acquire(d, 1); if (err) goto undo_enable;
    err = acquire(d, 2); if (err) goto undo_regions;
    err = acquire(d, 3); if (err) goto undo_iomap;
    return 0;
undo_iomap:
    release(d, 2);
undo_regions:
    release(d, 1);
undo_enable:
    release(d, 0);
out:
    return err;
}

static void my_remove(struct device *d) {
    printf("remove %s\\n", d->name);
    for (int r = 3; r >= 0; r--) {       // reverse order of probe
        if (d->held[r]) release(d, r);
    }
}

struct driver {
    const char *name;
    int (*probe)(struct device *);       // the core calls through these pointers
    void (*remove)(struct device *);
};

int main(void) {
    struct driver drv = {"mynic", my_probe, my_remove};
    struct device a = {"0000:01:00.0", 0, {0}};
    struct device b = {"0000:02:00.0", 1, {0}};

    int ra = drv.probe(&a);
    printf("-> %s: %s\\n\\n", a.name, ra == 0 ? "bound" : "not bound");
    int rb = drv.probe(&b);
    printf("-> %s: %s (error %d)\\n\\n", b.name, rb == 0 ? "bound" : "not bound", rb);

    drv.remove(&a);                      // rmmod or unbind: only bound devices
    int leaks = 0;
    for (int r = 0; r < 4; r++) leaks += a.held[r] + b.held[r];
    printf("resources still held: %d\\n", leaks);
    return 0;
}
` },
    internals: [
      "**Probe order.** A typical PCI probe, step by step (Linux 6.x API, listing; not runnable here):\n`err = pci_enable_device(pdev);                  /* power up, enable BAR decoding */`\n`err = pci_request_regions(pdev, \"mynic\");       /* claim the BARs in /proc/iomem */`\n`hw = pci_iomap(pdev, 0, 0);                     /* map BAR 0 into kernel virtual memory */`\n`pci_set_master(pdev);                           /* allow the device to start DMA */`\n`err = dma_set_mask_and_coherent(&pdev->dev, DMA_BIT_MASK(64));`\n`nvec = pci_alloc_irq_vectors(pdev, 1, 4, PCI_IRQ_MSIX | PCI_IRQ_MSI);`\n`err = request_irq(pci_irq_vector(pdev, 0), mynic_irq, 0, \"mynic\", nic);`\n`err = register_netdev(netdev);                  /* last: now user space can use it */`",
      "**Register last.** From the moment of registration, user space may open the device: `ip link set eth0 up` calls the driver's `ndo_open()` immediately. Everything that callback needs must already exist. So remove() starts with `unregister_netdev()`, which stops user-space access, and ends with `pci_disable_device()`.",
      "**devres.** The managed variants (`pcim_enable_device()`, `devm_request_irq()`, `devm_kzalloc()`…) push a release action onto the device's devres list. If probe returns an error, or after remove() returns, the core runs that list in reverse (LIFO) order. This removes most goto ladders, but the ordering rule still applies. A devm-requested interrupt is freed only after remove() returns, so remove() must make sure the device cannot raise it while the handler's data is being torn down.",
      "**Deferred probe.** `-EPROBE_DEFER` solves ordering between drivers. A driver that needs a clock, regulator, GPIO or PHY from another driver gets `-EPROBE_DEFER` from the lookup (for example `devm_clk_get()`) if the supplier has not probed yet, and returns it. The core puts the device on a deferred list and retries the whole list each time some other driver binds successfully. Root can see what is still waiting in `/sys/kernel/debug/devices_deferred`.",
      "**PCI discovery.** At boot the kernel scans each bus number by reading the vendor ID at every device/function; 0xffff means \"nothing here\". For each function it reads the header, sizes the BARs, assigns resources if firmware did not, creates a `struct pci_dev` and calls `device_add()`. Bridges (header type 1) lead to more buses, which are scanned recursively. The course VM has 14 QEMU PCIe root ports, each a bridge to one secondary bus.",
    ],
    experiments: [
      "In the program, make device a fail too (set irq_busy to 1). Predict the output of remove(a): which resources does it release?",
      "Remove the `undo_iomap:` label's release() call and run again. What does the final \"resources still held\" line report?",
      "Swap the two lines release(d, 2) and release(d, 1) in the goto ladder. Does the model still free everything? Why does the order still matter in a real driver?",
    ],
    debug: {
      brief: "After the first probe fails, the retry fails too, even though the interrupt is free now. Run it and read the second attempt.",
      code: `#include <stdio.h>

// MODEL: probe() with an error path that jumps to the wrong label.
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
    int err;
    err = acquire(0); if (err) goto out;
    err = acquire(1); if (err) goto undo_enable;
    err = acquire(2); if (err) goto undo_enable;   // should undo the regions too
    return 0;
undo_enable:
    release(0);
out:
    return err;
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
      realOnly: true,
      hint: "Which label does a request_irq() failure jump to, and what does that label undo?",
      rootCause: "When request_irq fails, the code jumps to undo_enable, skipping the release of request_regions. The memory regions stay claimed after the failed probe, so the retry's pci_request_regions-equivalent fails with -EBUSY (-16). In a real kernel this shows as \"can't reserve [mem …]\" in dmesg until reboot.",
      fix: "Add an undo_regions label before undo_enable that releases the regions, and jump there when request_irq fails. Or use managed (devm_/pcim_) resources such as pcim_enable_device() and devm_request_irq(), so the core unwinds automatically.",
    },
    quiz: [
      { q: "probe() acquires A, then B, then C. C fails. What must it release?", options: ["Nothing: the core does it", "A and B, in the order B then A", "A, B and C", "Only B"], answer: 1, explain: "C was never acquired. B and A were, and they are released in reverse order of acquisition (unless they are devm_ managed, in which case devres does exactly the same)." },
      { q: "Why is register_netdev() the last step of a NIC's probe?", options: ["It is the slowest call", "After it, user space can use the interface and call the driver's callbacks, so everything must already be set up", "The kernel requires alphabetical order", "It frees the IRQ"], answer: 1, explain: "Registration publishes the device. ndo_open may run immediately afterwards." },
      { q: "A driver's clock provider has not probed yet. What should probe return?", options: ["0", "-ENODEV", "-EPROBE_DEFER", "-ENOMEM"], answer: 2, explain: "-EPROBE_DEFER keeps the device on the deferred list; it is retried after other drivers bind." },
      { q: "In the program, what does `drv.probe(&a)` do?", code: "struct driver { int (*probe)(struct device *); ... };", options: ["Calls a function whose address is stored in drv.probe", "Defines a new function", "Calls probe on every device", "It does not compile"], answer: 0, explain: "probe is a function pointer member. The driver core calls drivers the same way, without knowing their function names." },
    ],
    practical: { task: "What error code (with its sign) does a probe return to say \"try again later, a resource I depend on is not ready\"?", accept: ['-eprobe_defer', 'eprobe_defer', '-517'], hint: "It is specific to probing and contains the word DEFER.", explain: "-EPROBE_DEFER (value -517 in the kernel) puts the device on the deferred-probe list." },
  }),

  /* ------------------------------------------------------------------ 3 */
  L({
    id: 'm14-devtypes', title: 'Character, block and network devices',
    summary: "Linux has three families of device interfaces: byte streams in /dev, block storage in /dev, and network interfaces with no /dev file at all.",
    prerequisites: ['m14-model'],
    intro: [
      "Drivers offer their hardware to programs in a few standard shapes. A **character device** is a stream of bytes. You `open()` it, `read()` and `write()` it, and send it device-specific commands with **ioctl**. Serial ports, terminals, `/dev/null`, `/dev/zero`, input devices and GPU control nodes are all character devices. Each read or write goes straight to the driver's callbacks, listed in its **file_operations** table.",
      "A **block device** stores data in fixed-size blocks that can be read and written in any order: disks, SSDs, partitions, the virtio disk `/dev/vda` on the course VM. Programs can open it like a file, but the kernel puts the **page cache** and an I/O scheduler between the program and the driver, and filesystems are built on top. The driver receives **requests** (\"read 8 sectors starting at 2048\"), not individual read() calls.",
      "A **network device** (`eth0`, `enp1s0`, `lo`) has **no file in /dev**. Programs use sockets. The network stack picks the interface a packet leaves through and calls the driver's `ndo_start_xmit()` with an **sk_buff**, the kernel's packet structure. Received packets travel the other way, from the driver up into the stack. You find network devices by name or index, with `ip link` or `if_nameindex()`.",
      "A device file is identified by its **major / minor number** pair, not by its name. Captured on the course VM: `ls -l /dev/null /dev/zero /dev/ttyS0 /dev/vda` prints `crw-rw-rw- 1 root root 1, 3 … /dev/null`, `crw-rw-rw- 1 root root 1, 5 … /dev/zero`, `crw-rw---- 1 root dialout 4, 64 … /dev/ttyS0` and `brw-rw---- 1 root disk 253, 0 … /dev/vda`. The first letter is `c` for character or `b` for block. **The major number selects the driver** (1 = mem, 4 = tty, 253 = virtblk in `/proc/devices` on that VM); the minor selects the device within it.",
    ],
    terms: [
      { term: 'Character device', meaning: 'A device accessed as a stream of bytes through its driver\'s read/write/ioctl callbacks.' },
      { term: 'Block device', meaning: 'A device of fixed-size blocks with random access, used through the page cache and the block layer.' },
      { term: 'Network device', meaning: 'An interface that sends and receives packets for the network stack. It has no /dev node.' },
      { term: 'Major / minor number', meaning: 'The pair that identifies a device file: major selects the driver, minor the device instance.' },
      { term: 'file_operations', meaning: 'The table of callbacks (open, read, write, release, unlocked_ioctl…) a character driver provides.' },
      { term: 'ioctl', meaning: 'A system call for device-specific commands that do not fit read/write.' },
      { term: 'sk_buff', meaning: 'The kernel structure that holds one network packet and its metadata.' },
      { term: 'Page cache', meaning: 'RAM the kernel uses to cache file and block-device data.' },
    ],
    program: { realOnly: true, note: 'REAL: this program calls real character-device drivers (mem: /dev/null, /dev/zero, /dev/full) and lists the real network interfaces. On the course VM it printed majors 1 and minors 3, 5, 7, and many interfaces; inside the sandbox you will probably see only lo, the loopback device.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/sysmacros.h>
#include <net/if.h>

// REAL program: talks to real character-device drivers through /dev,
// and lists network interfaces, which have no /dev node at all.

static void show(const char *path) {
    struct stat st;
    if (stat(path, &st) != 0) {
        printf("%-12s not present (%s)\\n", path, strerror(errno));
        return;
    }
    char kind = S_ISCHR(st.st_mode) ? 'c' : S_ISBLK(st.st_mode) ? 'b' : '?';
    printf("%-12s type %c  major %3u  minor %3u\\n", path, kind,
           major(st.st_rdev), minor(st.st_rdev));
}

int main(void) {
    show("/dev/null");
    show("/dev/zero");
    show("/dev/full");

    // read() on /dev/zero: the driver's read handler fills the buffer with zeros
    unsigned char buf[4] = {0xaa, 0xaa, 0xaa, 0xaa};
    int fd = open("/dev/zero", O_RDONLY);
    ssize_t n = fd >= 0 ? read(fd, buf, sizeof buf) : -1;
    printf("read(/dev/zero) = %zd: %02x %02x %02x %02x\\n", n, buf[0], buf[1], buf[2], buf[3]);
    if (fd >= 0) close(fd);

    // write() on /dev/null succeeds and discards; on /dev/full it always fails
    fd = open("/dev/null", O_WRONLY);
    printf("write(/dev/null) = %zd\\n", fd >= 0 ? write(fd, "hello", 5) : (ssize_t)-1);
    if (fd >= 0) close(fd);
    fd = open("/dev/full", O_WRONLY);
    if (fd >= 0) {
        ssize_t w = write(fd, "hello", 5);
        printf("write(/dev/full) = %zd (%s)\\n", w, w < 0 ? strerror(errno) : "ok");
        close(fd);
    }

    // network devices: found by name/index, not by a file in /dev
    struct if_nameindex *ifs = if_nameindex();
    for (struct if_nameindex *p = ifs; p && p->if_index != 0; p++) {
        printf("network interface %u: %s\\n", p->if_index, p->if_name);
    }
    if (ifs) if_freenameindex(ifs);
    return 0;
}
` },
    internals: [
      "**Register a char driver.** The driver registers a range of device numbers and a `struct file_operations` (Linux 6.x API, listing):\n`static const struct file_operations mydev_fops = { .owner = THIS_MODULE, .open = mydev_open, .read = mydev_read, .write = mydev_write, .unlocked_ioctl = mydev_ioctl, .release = mydev_release };`\n`alloc_chrdev_region(&devt, 0, 1, \"mydev\");  cdev_init(&cdev, &mydev_fops);  cdev_add(&cdev, devt, 1);`\nWhen a program calls read() on the file, the VFS finds the cdev from the inode's major:minor and calls `mydev_read(file, user_buf, count, &pos)`. That function must copy data out with `copy_to_user()`: the user pointer cannot be trusted or dereferenced directly.",
      "**The mem driver.** `/dev/zero`'s read handler fills the user buffer with zeros. `/dev/null`'s write handler returns the byte count and discards the data. `/dev/full`'s write handler always fails with ENOSPC. All three live in drivers/char/mem.c. The program's output (`read(/dev/zero) = 4: 00 00 00 00`, `write(/dev/full) = -1 (No space left on device)`) is those functions running.",
      "**Block drivers.** Today they use **blk-mq**. They register a `struct blk_mq_ops` whose `queue_rq()` receives requests describing sectors and memory segments, and they complete them, often from an interrupt, with `blk_mq_end_request()`. The block layer merges adjacent requests and spreads them over hardware queues, so the driver sees far fewer, larger operations than the system calls programs make.",
      "**Network drivers.** They allocate a `struct net_device` (`alloc_etherdev()`), fill in `struct net_device_ops` (`ndo_open`, `ndo_stop`, `ndo_start_xmit`…) and call `register_netdev()`. Transmit is \"push\": the stack calls `ndo_start_xmit(skb, dev)`. Receive is driven by the hardware: an interrupt, then NAPI polling, then `napi_gro_receive()` or `netif_receive_skb()` hands packets up. Lessons m14-irq and m14-rings follow that path in detail.",
      "**Device files.** **udev** (or devtmpfs) creates them when the driver registers the device and the kernel sends a uevent. Their permissions (`crw-rw---- root dialout` for the serial port) are policy set by udev rules, not by the driver. `mknod` can create a device file by hand with any name: what matters is the type and the major:minor pair.",
    ],
    experiments: [
      "Add `show(\"/dev/random\")` and `show(\"/dev/tty\")`. Look up their majors in /proc/devices on your machine.",
      "Read 16 bytes from /dev/urandom instead of /dev/zero and print them. Run it twice. Why does the output change, while /dev/zero never does?",
      "Run `ls -l /dev/sd* /dev/vd* /dev/nvme* 2>/dev/null` on a Linux machine. Which entries start with b? Then run `ip -br link` and confirm that no interface has a /dev file.",
    ],
    debug: {
      brief: "A logger writes three entries to a device file and reports how many bytes it saved. The total is nonsense. Run it.",
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>

// A logger that writes to a device file and trusts write() blindly.
int main(void) {
    int fd = open("/dev/full", O_WRONLY);   // stands in for a full disk or a driver error
    long total = 0;
    for (int i = 0; i < 3; i++) {
        total += write(fd, "entry\\n", 6);
    }
    printf("logged %ld bytes\\n", total);
    close(fd);
    return 0;
}
`,
      realOnly: true,
      hint: "What does write() return when it fails, and what does the program do with that value?",
      rootCause: "write() on /dev/full returns -1 and sets errno to ENOSPC. The program adds the return value without checking it, so it reports \"logged -3 bytes\". Any driver can fail a write (device gone, disk full, I/O error); a negative return is not a byte count.",
      fix: "Check each result: if write() returns -1, report strerror(errno) and stop; if it returns fewer bytes than requested (a partial write), write the rest in a loop.",
    },
    quiz: [
      { q: "`brw-rw---- 1 root disk 253, 0 /dev/vda` — what is 253?", options: ["The size in GB", "The major number, selecting the driver (virtblk)", "The inode number", "The minor number"], answer: 1, explain: "Major 253 selects the driver; minor 0 selects the whole disk (partitions get other minors). virtblk asks for a dynamically assigned major, so the number can differ between machines." },
      { q: "How does a program reach a network card's driver?", options: ["open(\"/dev/eth0\")", "Through sockets; the stack picks the interface and calls the driver's ndo_start_xmit", "read() on /sys/class/net/eth0", "With mknod"], answer: 1, explain: "Network interfaces have no device file. Sockets and routing decide which driver gets each packet." },
      { q: "Why must a character driver's read() use copy_to_user() instead of memcpy() to fill the user's buffer?", options: ["It is faster", "The user pointer may be invalid or point into kernel memory; copy_to_user checks it and handles faults", "memcpy is not available in C17", "To convert endianness"], answer: 1, explain: "User pointers are untrusted. copy_to_user verifies the range belongs to user space and fails cleanly on a bad address." },
    ],
    practical: { task: "In `ls -l` output, which single character at the start of the line marks a block device?", accept: ['b'], hint: "Character devices start with c.", explain: "b = block device, c = character device. Network interfaces do not appear in /dev at all." },
  }),

  /* ------------------------------------------------------------------ 4 */
  L({
    id: 'm14-platform', title: 'Platform drivers and the device tree',
    summary: "Devices that no bus can discover are described by firmware (device tree or ACPI). Platform drivers handle them, matched on compatible strings.",
    prerequisites: ['m14-probe'],
    intro: [
      "On a PC most devices sit behind PCI, which can be enumerated. A system-on-chip (**SoC**) in a phone, router, switch or Raspberry Pi is different. Its UARTs, I2C controllers, GPIO blocks and Ethernet MACs are wired at fixed addresses inside the chip, and no protocol can ask \"what is at 0xfe650000?\". Linux calls such a device a **platform device**, and its driver a **platform driver**.",
      "So something must tell the kernel what exists and where. On ARM, RISC-V and many network devices this is a **device tree**: a data structure passed by the bootloader, written in source form as a `.dts` file. Each **node** describes one device: a **compatible** property naming what it is (most specific first), `reg` with its register address and size, `interrupts`, clocks and so on. On x86 PCs, **ACPI** tables play the same role. The course VM's sysfs has platform devices such as `serial8250`, `i8042` and `PNP0B00:00`, the real-time clock.",
      "A platform driver lists the compatible strings it supports in its **of_match_table** (\"OF\" = Open Firmware, where the device tree format comes from). The platform bus matches a node's compatible strings against those tables. Probe then asks for the node's resources: `devm_platform_ioremap_resource(pdev, 0)` maps the first `reg` range, and `platform_get_irq(pdev, 0)` returns the first interrupt.",
      "Example node, in the style of a Rockchip RK3568 board (example values, shown as a listing):\n`serial@fe650000 {`\n`    compatible = \"rockchip,rk3568-uart\", \"snps,dw-apb-uart\";`\n`    reg = <0x0 0xfe650000 0x0 0x100>;`\n`    interrupts = <GIC_SPI 117 IRQ_TYPE_LEVEL_HIGH>;`\n`};`\nThe first string names the exact chip. The second names a generic IP block (a Synopsys DesignWare UART) that a common driver supports. The program below models the matching in user space.",
    ],
    terms: [
      { term: 'Platform device', meaning: 'A device at a fixed address that no bus protocol can discover. Firmware describes it.' },
      { term: 'Device tree (DT)', meaning: 'A tree of nodes describing non-discoverable hardware, passed to the kernel at boot (.dts source, .dtb binary).' },
      { term: 'compatible', meaning: 'A DT property listing what a device is, most specific first, such as "vendor,chip-block".' },
      { term: 'reg / interrupts', meaning: 'DT properties giving a device\'s register address range and its interrupt line(s).' },
      { term: 'of_match_table', meaning: 'A platform driver\'s list of the compatible strings it supports.' },
      { term: 'ACPI', meaning: 'Firmware tables that describe hardware on PCs (and some ARM servers), in the role of the device tree.' },
      { term: 'SoC', meaning: 'System on chip: CPU cores plus many peripherals in one chip.' },
    ],
    program: { realOnly: true, note: 'A MODEL compiled with gcc: arrays of structs stand in for device-tree nodes and drivers\' of_match_tables. The node strings and addresses are examples in the style of real .dts files (the second node imitates QEMU\'s RISC-V "virt" board UART). Watch how the first node matches through its second, generic compatible string.', code: `#include <stdio.h>
#include <string.h>

// A user-space MODEL of platform-device matching through the device tree.
// Nodes and addresses are examples written in the style of a real .dts file.

struct dt_node {
    const char *name;
    const char *compatible[3];    // most specific first, NULL-terminated
    unsigned long reg_base, reg_size;
    int irq;
};

struct of_device_id { const char *compatible; };

struct platform_driver {
    const char *name;
    const struct of_device_id *of_match_table;   // ends with an empty entry
};

static const struct of_device_id dw_uart_ids[] = { {"snps,dw-apb-uart"}, {NULL} };
static const struct of_device_id ns16550_ids[] = { {"ns16550a"}, {"ns16550"}, {NULL} };
static const struct of_device_id gpio_ids[]    = { {"vendor,example-gpio"}, {NULL} };

static const struct platform_driver drivers[] = {
    {"dw-apb-uart", dw_uart_ids},
    {"of_serial", ns16550_ids},
    {"example-gpio", gpio_ids},
};
#define NDRV (sizeof drivers / sizeof drivers[0])

static const struct dt_node nodes[] = {
    {"serial@fe650000", {"rockchip,rk3568-uart", "snps,dw-apb-uart", NULL}, 0xfe650000, 0x100, 117},
    {"serial@10000000", {"ns16550a", NULL, NULL},                         0x10000000, 0x100, 10},
    {"gpio@ff000000",   {"vendor,other-gpio", NULL, NULL},                0xff000000, 0x1000, 20},
};
#define NNODE (sizeof nodes / sizeof nodes[0])

// Try the node's compatible strings in order; for each, look through every driver.
static const struct platform_driver *match(const struct dt_node *n, const char **why) {
    for (int c = 0; c < 3 && n->compatible[c]; c++) {
        for (size_t d = 0; d < NDRV; d++) {
            for (const struct of_device_id *id = drivers[d].of_match_table; id->compatible; id++) {
                if (strcmp(id->compatible, n->compatible[c]) == 0) {
                    *why = id->compatible;
                    return &drivers[d];
                }
            }
        }
    }
    return NULL;
}

int main(void) {
    for (size_t i = 0; i < NNODE; i++) {
        const char *why = NULL;
        const struct platform_driver *drv = match(&nodes[i], &why);
        printf("%s\\n", nodes[i].name);
        if (!drv) {
            printf("  no driver matches: stays unbound\\n");
            continue;
        }
        // what probe() would get with platform_get_resource() / platform_get_irq()
        printf("  matched \\"%s\\" -> driver %s\\n", why, drv->name);
        printf("  probe: MEM 0x%lx-0x%lx, IRQ %d\\n", nodes[i].reg_base,
               nodes[i].reg_base + nodes[i].reg_size - 1, nodes[i].irq);
    }
    return 0;
}
` },
    internals: [
      "**Skeleton.** A platform driver (Linux 6.x API, listing; not runnable here):\n`static const struct of_device_id myuart_of_match[] = { { .compatible = \"snps,dw-apb-uart\" }, { } };`\n`MODULE_DEVICE_TABLE(of, myuart_of_match);`\n`static int myuart_probe(struct platform_device *pdev) {`\n`    void __iomem *base = devm_platform_ioremap_resource(pdev, 0);`\n`    if (IS_ERR(base)) return PTR_ERR(base);`\n`    int irq = platform_get_irq(pdev, 0);`\n`    if (irq < 0) return irq;`\n`    return devm_request_irq(&pdev->dev, irq, myuart_irq, 0, dev_name(&pdev->dev), priv);`\n`}`\n`static struct platform_driver myuart_driver = { .probe = myuart_probe, .remove = myuart_remove, .driver = { .name = \"myuart\", .of_match_table = myuart_of_match } };`\n`module_platform_driver(myuart_driver);`\nSince Linux 6.11 the platform `.remove` callback returns void; older kernels used an int.",
      "**Populate.** When the kernel boots with a device tree, `of_platform_populate()` walks the tree and creates a `platform_device` for each node with a `compatible` property under a bus-like parent. The `reg` and `interrupts` properties become the device's `struct resource` entries, after translation through parent `ranges` and the interrupt controller's specifier format. That is why the driver asks for \"resource 0\" instead of parsing the tree itself.",
      "**Match.** **The most specific string wins.** The kernel scores each compatible entry by its position in the node's list, so a driver for \"rockchip,rk3568-uart\" (if one existed) would win over the generic \"snps,dw-apb-uart\" driver. A board can describe a chip precisely and still work with older kernels that only know the generic block. Platform devices can also match by ACPI ID or by plain name (`.driver.name` against the device name), which is how `serial8250` binds on a PC.",
      "**Other buses.** Nodes for devices on other buses are not platform devices. An I2C sensor is a child node of an I2C controller node, and the I2C core creates an `i2c_client` for it. Matching works the same way, with the I2C driver's of_match_table. Devices on discoverable buses (PCI, USB) usually need no DT node at all.",
    ],
    experiments: [
      "Add a driver whose of_match_table contains \"rockchip,rk3568-uart\" to the drivers array (before or after the others). Which driver does the first node match now? Does the array order matter in this model?",
      "Give the third node a second compatible string, \"vendor,example-gpio\", after its first one. Predict the output.",
      "On a Linux machine with a device tree (a Raspberry Pi, for example) run `ls /proc/device-tree/` and `cat /proc/device-tree/compatible | tr '\\0' '\\n'`. On a PC, list `/sys/bus/platform/devices/` instead.",
    ],
    debug: {
      brief: "A new UART driver never probes on a board whose node says compatible = \"rockchip,rk3568-uart\", \"snps,dw-apb-uart\". Run the model.",
      code: `#include <stdio.h>
#include <string.h>

// MODEL: a platform driver's of_match_table against a device-tree node.
struct of_device_id { const char *compatible; };
static const struct of_device_id my_uart_ids[] = { {"snps,dw-apb_uart"}, {NULL} };

int main(void) {
    const char *node_compat[] = {"rockchip,rk3568-uart", "snps,dw-apb-uart", NULL};
    for (int c = 0; node_compat[c]; c++) {
        for (const struct of_device_id *id = my_uart_ids; id->compatible; id++) {
            if (strcmp(id->compatible, node_compat[c]) == 0) {
                printf("matched %s: probe()\\n", id->compatible);
                return 0;
            }
        }
    }
    printf("no driver for serial@fe650000\\n");
    return 0;
}
`,
      realOnly: true,
      hint: "Compare the driver's string with the node's character by character.",
      rootCause: "The driver's table says \"snps,dw-apb_uart\" (underscore) but the node says \"snps,dw-apb-uart\" (hyphen). Compatible matching is an exact string comparison, so nothing matches and the device stays unbound, with no error message: the kernel cannot tell a typo from hardware the driver does not support.",
      fix: "Use exactly the string from the device-tree binding document (Documentation/devicetree/bindings/…). Check binding with ls -l /sys/bus/platform/devices/<node>/driver.",
    },
    quiz: [
      { q: "Why do SoC peripherals need a device tree (or ACPI) while PCI cards do not?", options: ["SoC peripherals are faster", "They sit at fixed addresses with no protocol to discover them, so firmware must describe them", "PCI cards have no registers", "The device tree is only used for networking"], answer: 1, explain: "PCI devices can be enumerated through configuration space; on-chip blocks cannot." },
      { q: "A node has compatible = \"acme,x200-i2c\", \"acme,generic-i2c\". Two drivers exist, one for each string. Which one binds?", options: ["The one for acme,generic-i2c", "The one for acme,x200-i2c, because earlier strings are more specific and preferred", "Both", "Neither"], answer: 1, explain: "Earlier entries rank higher. The generic driver is a fallback for kernels that lack the specific one." },
      { q: "In probe, what does devm_platform_ioremap_resource(pdev, 0) do?", options: ["Reads the first byte of the device", "Maps the device's first reg range into kernel virtual memory (and unmaps it automatically later)", "Requests an interrupt", "Parses the .dts file"], answer: 1, explain: "It gets resource 0 (from reg), reserves it and ioremaps it, with devres cleanup." },
    ],
    practical: { task: "Which device-tree property lists the strings a platform driver is matched against?", accept: ['compatible', 'the compatible property'], hint: "It usually looks like \"vendor,device\".", explain: "compatible, most specific first. The driver's of_match_table lists the strings it supports." },
  }),

  /* ------------------------------------------------------------------ 5 */
  L({
    id: 'm14-pci', title: 'PCI, PCIe, configuration space and BARs',
    summary: "PCI devices identify themselves through configuration space. Base Address Registers tell the system where a device's registers live and how big that window is.",
    prerequisites: ['m14-probe', 'm1-endian'],
    intro: [
      "**PCI** (Peripheral Component Interconnect) and its successor **PCI Express (PCIe)** connect network cards, NVMe drives, GPUs and many on-chip controllers to the CPU. Classic PCI was a shared parallel bus. PCIe replaces it with fast point-to-point serial **links** made of 1 to 16 **lanes**, with switches and **root ports** in between. Software sees both the same way, so Linux has one subsystem for PCI / PCIe.",
      "Every PCI device function has an address written **bus:device.function** (**BDF**), with a **domain** in front: `0000:01:00.0` is domain 0, bus 1, device 0, function 0. At each address sits a small **configuration space**: 256 bytes on classic PCI, 4096 bytes on PCIe. Its first 64 bytes are a standard **header**: the vendor ID / device ID pair, the **command register** and status register, the **class code** (what kind of device), the header type, and the **Base Address Registers (BARs)**.",
      "**A device's own registers are not in configuration space.** They live in one or more address windows that the device answers in the CPU's memory (or I/O port) address space. Each **BAR** holds the start address of one window, plus a few flag bits saying what kind of window it is: memory or I/O, 32- or 64-bit, **prefetchable** or not. Firmware or the kernel picks the addresses at boot. The driver later maps them and reads and writes registers there.",
      "On the course VM, a normal user can read the first 64 bytes of `/sys/bus/pci/devices/0000:01:00.0/config`. The kernel hides the rest, including the **capability list**, from non-root users, which is why `lspci -v` prints `Capabilities: <access denied>`. Captured `lspci -v -s 01:00.0` (pciutils 3.10.0):\n`01:00.0 Ethernet controller: Red Hat, Inc. Virtio 1.0 network device (rev 01)`\n`	Subsystem: Red Hat, Inc. Virtio 1.0 network device`\n`	Flags: bus master, fast devsel, latency 0, IRQ 22`\n`	Memory at fe880000 (32-bit, non-prefetchable) [size=4K]`\n`	Memory at 386800000000 (64-bit, prefetchable) [size=16K]`\n`	Expansion ROM at fe800000 [disabled] [size=512K]`\n`	Capabilities: <access denied>`\n`	Kernel driver in use: virtio-pci`\nThe lab decodes those same 64 bytes field by field.",
    ],
    terms: [
      { term: 'PCI / PCIe', meaning: 'The standard interconnect for add-in and on-chip devices. PCIe uses serial point-to-point links made of lanes.' },
      { term: 'BDF', meaning: 'Bus:device.function, the address of a PCI function (with a domain prefix in Linux: 0000:01:00.0).' },
      { term: 'Configuration space', meaning: 'Per-function registers (256 B on PCI, 4 KiB on PCIe) used to identify and set up the device.' },
      { term: 'Vendor ID / Device ID', meaning: '16-bit numbers identifying the maker (assigned by PCI-SIG) and the product.' },
      { term: 'Class code', meaning: 'Three bytes giving the device type: 02 00 00 = Ethernet controller.' },
      { term: 'BAR', meaning: 'Base Address Register: the start address and type of one of the device\'s register or memory windows.' },
      { term: 'Prefetchable', meaning: 'A BAR flag: reads have no side effects, so the window can be read ahead or combined.' },
      { term: 'Command register', meaning: 'Config-space register whose bits enable memory decoding, I/O decoding and bus mastering (DMA).' },
      { term: 'Capability list', meaning: 'A linked list in config space describing optional features: MSI, MSI-X, power management, PCIe.' },
    ],
    lab: { id: 'm14-bar', caption: 'Point at the captured bytes to see each header field, check the decoded BARs against lspci, then step through BAR sizing for the captured 4 KiB BAR, the 16 KiB 64-bit BAR, or an example BAR whose type and size you choose.' },
    program: { realOnly: true, note: 'REAL: reads /sys/bus/pci/devices/*/config like lspci does and decodes the header and BARs of up to 8 endpoint devices. On the course VM it found 26 PCI functions and printed, among others, "0000:01:00.0  1af4:1041  class 0200" with BAR1 at 0xfe880000 and a 64-bit prefetchable BAR4 at 0x386800000000. In the sandbox the list depends on what its /sys shows; it may be empty.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <dirent.h>

// REAL program: reads PCI configuration space through sysfs, as lspci does.
// Without root, the kernel returns only the first 64 bytes (the standard header).

static uint16_t rd16(const uint8_t *c, int o) { return (uint16_t)(c[o] | c[o + 1] << 8); }
static uint32_t rd32(const uint8_t *c, int o) { return (uint32_t)rd16(c, o) | (uint32_t)rd16(c, o + 2) << 16; }

static void decode(const char *bdf, const uint8_t *c) {
    printf("%s  %04x:%04x  class %02x%02x  header type %u\\n",
           bdf, rd16(c, 0), rd16(c, 2), c[0x0b], c[0x0a], c[0x0e] & 0x7f);
    if ((c[0x0e] & 0x7f) != 0) return;            // bridges have only 2 BARs; skip them
    for (int i = 0; i < 6; i++) {
        uint32_t bar = rd32(c, 0x10 + 4 * i);
        if (bar == 0) continue;
        if (bar & 1) {
            printf("    BAR%d  I/O  port 0x%x\\n", i, bar & ~3u);
        } else if (((bar >> 1) & 3) == 2) {           // 64-bit: next BAR is the high half
            uint64_t a = (uint64_t)rd32(c, 0x14 + 4 * i) << 32 | (bar & ~0xfu);
            printf("    BAR%d  64-bit memory 0x%llx%s\\n", i, (unsigned long long)a, bar & 8 ? " prefetchable" : "");
            i++;
        } else {
            printf("    BAR%d  32-bit memory 0x%x%s\\n", i, bar & ~0xfu, bar & 8 ? " prefetchable" : "");
        }
    }
}

int main(void) {
    DIR *dir = opendir("/sys/bus/pci/devices");
    int shown = 0, total = 0;
    struct dirent *e;
    while (dir && (e = readdir(dir)) != NULL) {
        if (e->d_name[0] == '.') continue;
        total++;
        char path[300];
        snprintf(path, sizeof path, "/sys/bus/pci/devices/%s/config", e->d_name);
        FILE *f = fopen(path, "rb");
        if (!f) continue;
        uint8_t c[256];
        size_t n = fread(c, 1, sizeof c, f);
        fclose(f);
        if (n >= 64 && shown < 8 && (c[0x0e] & 0x7f) == 0) {   // endpoints only, first 8
            if (shown == 0) printf("bytes readable from config: %zu\\n", n);
            decode(e->d_name, c);
            shown++;
        }
    }
    if (dir) closedir(dir);
    printf("%d PCI functions visible, %d endpoints decoded\\n", total, shown);
    return 0;
}
` },
    internals: [
      "**Reach config space.** PCIe defines **ECAM**, a memory-mapped window where each function's 4 KiB config space sits at base + (bus << 20 | device << 15 | function << 12) + offset. The course VM's /proc/iomem lists a \"PCI ECAM 0000 [bus 00-ff]\" region. Older x86 systems use two I/O ports, 0xCF8 (address) and 0xCFC (data). Drivers never do this themselves: they call `pci_read_config_dword(pdev, offset, &val)`.",
      "**Decode a BAR.** Look at the low bits. Bit 0 = 1 means an **I/O space** BAR (bits 1:0 are flags). Otherwise it is a memory BAR: bits 2:1 = 00 means 32-bit, 10 means 64-bit (the next BAR holds the upper 32 bits), and bit 3 = prefetchable. The captured virtio-net BAR 4 is 0x0000000c: binary 1100 → memory, 64-bit, prefetchable. BAR 5 (0x00003868) supplies the upper half, giving 0x386800000000.",
      "**Size a BAR.** The kernel does this once during enumeration: save the BAR, write 0xFFFFFFFF, read it back, restore it. The device ignores writes to the address bits that select bytes inside its window (they read as 0), so the read-back is a mask. For a 4 KiB memory BAR it is 0xFFFFF000. Clear the 4 flag bits and compute ~mask + 1: 0x1000. **So BAR sizes are powers of two, and each BAR's address is aligned to its size.** The kernel disables decoding in the Command register while it does this.",
      "**Enable.** The **Command register** at offset 4 must enable memory space decoding (bit 1) before the device answers at its BAR addresses, and bus mastering (bit 2) before it may start DMA. The captured value is 0x0507: I/O space, memory space, bus master, SERR# enable, and bit 10, INTx disable. The kernel sets bit 10 because this device uses MSI-X instead of the legacy interrupt pin. From a driver, `pci_enable_device()` and `pci_set_master()` set these bits.",
      "**PCIe extras.** PCIe adds a 4 KiB extended config space with extended capabilities (AER error reporting, SR-IOV, ATS…), link training and speed negotiation (`current_link_speed`, `max_link_width` in sysfs), and a packet-based protocol. A register read becomes a memory-read request TLP (transaction layer packet) that travels to the device and comes back as a completion. That round trip is why MMIO reads are slow, typically hundreds of nanoseconds to around a microsecond, while writes are \"posted\" and do not wait.",
    ],
    experiments: [
      "In the lab, switch to the example BAR and choose 1M, then 64K. How does the read-back mask change? Which bits are always zero?",
      "Choose an I/O BAR of 32 bytes. Why do only the low 2 bits count as flags?",
      "Run `lspci -nn` and `cat /sys/bus/pci/devices/*/class` on a Linux machine. Find the network controller by its class code 0x0200xx.",
      "In the program, also print the Command register (offset 4) of each device and decode bits 1 and 2.",
    ],
    debug: {
      brief: "A config-space decoder prints three memory BARs for the virtio-net device. lspci shows two. Run it.",
      code: `#include <stdio.h>
#include <stdint.h>

// Decoding BARs from config space (values captured from a virtio-net device).
int main(void) {
    uint32_t bar[6] = {0x00000000, 0xfe880000, 0x00000000, 0x00000000, 0x0000000c, 0x00003868};
    for (int i = 0; i < 6; i++) {
        if (bar[i] == 0) continue;
        printf("BAR%d memory at 0x%x\\n", i, bar[i] & 0xfffffff0u);
    }
    return 0;
}
`,
      hint: "Look at the type bits of BAR 4 (value 0x0000000c).",
      rootCause: "BAR 4 has bits 2:1 = 10: it is a 64-bit BAR, so BAR 5 is not a separate window but the upper 32 bits of BAR 4's address. The decoder treats every slot as a 32-bit BAR, prints BAR 4 as 0x0 and invents a \"BAR 5 at 0x3860\" (the flag-masking of 0x00003868 also corrupts it).",
      fix: "Check bits 2:1. For a 64-bit BAR combine (upper << 32) | (lower & ~0xF) using a 64-bit type, then skip the next slot.",
    },
    quiz: [
      { q: "A memory BAR reads back 0xFFFF0000 after writing all ones (flag bits are 0). How large is it?", options: ["64 KiB", "16 KiB", "4 GiB", "0xFFFF0000 bytes"], answer: 0, explain: "~0xFFFF0000 + 1 = 0x10000 = 65536 bytes = 64 KiB." },
      { q: "A BAR value is 0xfe880000. What do the low 4 bits (0000) tell you?", options: ["Unused BAR", "Memory BAR, 32-bit, non-prefetchable", "I/O BAR", "64-bit BAR"], answer: 1, explain: "Bit 0 = 0 memory; bits 2:1 = 00 32-bit; bit 3 = 0 non-prefetchable. This is BAR 1 of the captured virtio-net device." },
      { q: "Bytes at config offset 0 are `f4 1a 41 10`. What are the vendor and device IDs?", options: ["f41a:4110", "1af4:1041", "4110:f41a", "1041:1af4"], answer: 1, explain: "Config space is little-endian: f4 1a → 0x1af4 (vendor), 41 10 → 0x1041 (device)." },
      { q: "Why can a normal user see only 64 bytes of a device's config file?", options: ["The device only has 64 bytes", "The kernel limits unprivileged reads to the standard header; the rest can have side effects or sensitive state", "A bug in sysfs", "Because of endianness"], answer: 1, explain: "On this kernel the sysfs config file returns 64 bytes to non-root users (the VM's 'wc -c' gave 64). Root sees 256 or 4096." },
    ],
    practical: { task: "After writing 0xFFFFFFFF to a 32-bit memory BAR, it reads back 0xFFFFF000. What is the size of the BAR in bytes (decimal)?", accept: ['4096', '4 kib', '4kib', '4k', '4 kb', '0x1000'], hint: "Invert the mask and add one.", explain: "~0xFFFFF000 = 0x00000FFF; + 1 = 0x1000 = 4096 bytes, like the captured virtio-net BAR 1." },
  }),

  /* ------------------------------------------------------------------ 6 */
  L({
    id: 'm14-mmio', title: 'MMIO, port I/O, ioremap, readl and writel',
    summary: "Device registers look like memory addresses, but reading and writing them has side effects. Drivers map them and access them only through accessor functions.",
    prerequisites: ['m14-pci'],
    intro: [
      "With **memory-mapped I/O** (**MMIO**), a device's registers occupy a range of physical addresses. A load from such an address does not read RAM. The CPU sends a read request over the bus, and the device answers with the register's current value. A store sends a write that the device acts on: start a transfer, acknowledge an interrupt, reset itself. **An access to a register can have a side effect**: a read may clear a status bit or pop a FIFO.",
      "x86 also has a second, older address space for devices: **port I/O**, 65 536 byte-wide ports reached with the special instructions `in` and `out` (the legacy serial port COM1 at ports 0x3f8–0x3ff, for example). Linux exposes them as `inb()`/`outb()` and friends. New hardware uses MMIO, and most other architectures have only MMIO.",
      "Kernel code runs with virtual addresses too, so a driver cannot use a BAR's physical address as a pointer. **ioremap()** (or `pci_iomap()` for a BAR) creates a kernel virtual mapping of the device's physical range, marked **uncached**, so every access really reaches the device. The result is a pointer of type `void __iomem *`. The `__iomem` marker tells the checker tool sparse that the pointer must not be dereferenced directly.",
      "Accesses go through accessor functions: `readl(addr)` reads 32 bits, `writel(value, addr)` writes 32 bits (`readb/w/q` and `writeb/w/q` for 8, 16 and 64 bits). **Never a plain or volatile pointer.** The accessors make each access one real, correctly sized bus access that the compiler cannot remove, merge or reorder. They convert from little-endian (the PCI byte order) on big-endian CPUs, and they include the ordering guarantees drivers rely on. The program below is a user-space **model** of a register block with the side effects real registers have.",
    ],
    terms: [
      { term: 'MMIO', meaning: 'Memory-mapped I/O: device registers accessed with ordinary load/store instructions at special physical addresses.' },
      { term: 'Port I/O', meaning: 'A separate x86 address space of 64 Ki ports, accessed with in/out instructions.' },
      { term: 'ioremap / pci_iomap', meaning: 'Maps a device\'s physical register range into kernel virtual memory, uncached.' },
      { term: '__iomem', meaning: 'An annotation for pointers to device memory. Use them only through readl/writel-style accessors.' },
      { term: 'readl / writel', meaning: 'Kernel accessors for one 32-bit MMIO read or write, little-endian, with ordering guarantees.' },
      { term: 'Side effect', meaning: 'A change caused by the access itself, such as a read that clears a status bit or pops a FIFO.' },
      { term: 'Write-1-to-clear (W1C)', meaning: 'A register bit cleared by writing 1 to it. Writing 0 leaves it unchanged.' },
      { term: 'volatile', meaning: 'A C qualifier: every access to the object is a side effect the compiler must perform as written.' },
    ],
    lab: { id: 'm14-nic', props: { start: 'none' }, caption: 'Step through the bring-up of the simulated NIC. Every step is one MMIO access to a register at an offset in BAR 0: a read-modify-write of CTRL with a self-clearing reset bit, then the ring registers, the interrupt mask and finally RCTL.EN. The register table highlights each access.' },
    program: { note: 'A MODEL: readl()/writel() here are ordinary C functions that imitate a device. Step through and watch the side effects real registers have: a read-only ID register, a self-clearing reset bit, a write-1-to-clear status register, and a data register that returns a different value on every read.', code: `#include <stdio.h>
#include <stdint.h>

// A user-space MODEL of a device's MMIO register block (like one BAR).
// readl()/writel() here are ordinary functions that imitate what the
// device does when the CPU reads or writes each register offset.
#define REG_ID     0x00   // read-only: identifies the chip
#define REG_CTRL   0x04   // bit 0 = enable, bit 31 = reset (self-clearing)
#define REG_STATUS 0x08   // bit 0 = rx ready, bit 1 = error; write 1 to clear
#define REG_DATA   0x0c   // reading pops the next byte from a receive FIFO

uint32_t regs[4] = {0xc0de0001, 0, 0, 0};    // example ID value
uint32_t fifo[4] = {0x48, 0x69, 0x21, 0};    // bytes the device has received
int fifo_len = 3;
int fifo_pos = 0;

uint32_t readl(int off) {
    if (off == REG_DATA) {                    // a read with a side effect
        if (fifo_pos == fifo_len) return 0;
        uint32_t v = fifo[fifo_pos];
        fifo_pos++;
        if (fifo_pos == fifo_len) regs[REG_STATUS / 4] &= ~1u;   // FIFO empty
        return v;
    }
    return regs[off / 4];
}

void writel(uint32_t val, int off) {
    if (off == REG_ID) return;                       // read-only: write ignored
    if (off == REG_STATUS) {                         // write-1-to-clear
        regs[off / 4] &= ~val;
        return;
    }
    if (off == REG_CTRL && (val & 0x80000000u)) {    // reset: device clears it itself
        regs[REG_STATUS / 4] = 0;
        val &= ~0x80000000u;
    }
    regs[off / 4] = val;
}

int main(void) {
    printf("ID      = 0x%08x\\n", readl(REG_ID));
    writel(0xdeadbeef, REG_ID);
    printf("ID      = 0x%08x after writing to it\\n", readl(REG_ID));

    writel(0x80000000u | 1, REG_CTRL);               // reset + enable
    printf("CTRL    = 0x%08x (reset bit already clear)\\n", readl(REG_CTRL));

    regs[REG_STATUS / 4] = 0x3;                      // the device raises rx ready + error
    printf("STATUS  = 0x%x\\n", readl(REG_STATUS));
    writel(0x2, REG_STATUS);                         // acknowledge the error only
    printf("STATUS  = 0x%x after writing 0x2\\n", readl(REG_STATUS));

    // the same address, read three times, gives three different values
    for (int i = 0; i < 3; i++) {
        uint32_t b = readl(REG_DATA);
        printf("DATA    = 0x%02x '%c'\\n", b, (char)b);
    }
    printf("STATUS  = 0x%x (rx ready cleared by the device)\\n", readl(REG_STATUS));
    return 0;
}
` },
    internals: [
      "**Why not a pointer.** With `uint32_t *status = base + 8; while (!(*status & 1)) ;` the compiler may load *status once and loop forever: as far as C is concerned, nothing in the loop changes it. `volatile` forbids that, and readl() uses volatile accesses internally. But volatile alone gives no ordering against DMA memory, may still let the compiler split or merge accesses on some architectures, and does no byte swapping. So kernel code uses the accessors and never plain or volatile pointer dereferences (Documentation/process/volatile-considered-harmful.rst).",
      "**Map uncached.** ioremap() maps the range **uncached**: every read goes to the device and writes are not combined, which registers require. `ioremap_wc()` maps with **write-combining**, allowed only for prefetchable BARs such as a frame buffer, where the CPU may merge consecutive writes into bigger bus transactions. Mapping registers cached would be a bug: the CPU could return a stale cached value, or write back later at an unpredictable time.",
      "**Reads wait, writes are posted.** Each MMIO read is a request that travels to the device and back (on PCIe a non-posted read with a completion), typically hundreds of nanoseconds or more, while the CPU waits. MMIO writes are **posted**: the CPU continues immediately and the write is delivered later. So drivers avoid reads on the fast path (status lives in DMA-written descriptors instead). When they must be sure a write has arrived, they read back a register from the same device, which forces earlier posted writes to complete first.",
      "**Find the ranges.** /proc/iomem lists physical MMIO and RAM ranges; /proc/ioports lists port I/O. Captured on the course VM as a normal user, every address is zeros, for example `00000000-00000000 : PCI Bus 0000:01` and `00000000-00000000 : 0000:01:00.0`. The kernel shows real addresses only to readers with CAP_SYS_ADMIN, because physical addresses help attackers. As root the same lines show the real ranges, such as the fe880000-fe880fff window of the NIC. (On this VM the PCI sysfs resource files still showed BAR addresses to a normal user.)",
      "**Either space.** `pci_iomap(pdev, bar, maxlen)` works for both kinds of BAR. For a memory BAR it ioremaps; for an I/O BAR it returns a cookie, and `ioread32()/iowrite32()` then pick MMIO or port instructions at run time. One driver can then support hardware variants that expose the same registers through either space.",
    ],
    experiments: [
      "In the program, write 0x1 to REG_STATUS instead of 0x2. Predict STATUS afterwards.",
      "Read REG_DATA a fourth time. What does the model return, and what might real hardware do (look at the comment in readl)?",
      "Change readl so that REG_ID returns a different value after a reset. Why do drivers read an ID register first during probe?",
    ],
    debug: {
      brief: "An interrupt handler reads the cause register and handles nothing, although both causes were pending. Someone added a debug print. Run it.",
      code: `#include <stdio.h>
#include <stdint.h>

// MODEL: ICR is read-to-clear. Bit 7 = packet received, bit 2 = link change.
uint32_t icr = 0x84;                  // both causes pending

uint32_t readl_icr(void) {
    uint32_t v = icr;
    icr = 0;                          // the device clears ICR when it is read
    return v;
}

int main(void) {
    printf("debug: ICR = 0x%x\\n", readl_icr());   // added while debugging
    uint32_t cause = readl_icr();
    if (cause & 0x80) printf("handle RX\\n");
    if (cause & 0x04) printf("handle link change\\n");
    printf("handler done, cause was 0x%x\\n", cause);
    return 0;
}
`,
      hint: "What does reading ICR do to its value?",
      rootCause: "ICR is read-to-clear. The debug printf reads it once (getting 0x84) and the device clears it; the handler's own read then returns 0, so neither the RX nor the link-change cause is handled. With real hardware those events are lost (a received packet may sit in the ring until the next interrupt).",
      fix: "Read side-effecting registers exactly once into a variable and use (and print) that variable. Never add \"harmless\" reads of status, FIFO or read-to-clear registers in debug code.",
    },
    quiz: [
      { q: "Why does a driver call ioremap() (or pci_iomap()) before accessing a BAR?", options: ["To copy the registers into RAM", "To create an uncached kernel virtual mapping of the device's physical address range", "To allocate a DMA buffer", "To enable interrupts"], answer: 1, explain: "Kernel code uses virtual addresses; ioremap maps the physical MMIO range with attributes suitable for device registers." },
      { q: "Which access type returns before the device has received it?", options: ["An MMIO read", "A posted MMIO write", "A config-space read", "None"], answer: 1, explain: "Writes are posted. Reads must wait for the device's reply, and also push earlier writes to the same device ahead of them." },
      { q: "A status register's bit 0 is write-1-to-clear and reads 0b11. The driver writes 0b01. What does it read next (if nothing new happens)?", options: ["0b01", "0b10", "0b00", "0b11"], answer: 1, explain: "Writing 1 clears bit 0; writing 0 to bit 1 leaves it set." },
    ],
    practical: { task: "Which kernel accessor writes a 32-bit value to an MMIO register? (function name only)", accept: ['writel', 'writel()', 'iowrite32', 'iowrite32()'], hint: "b/w/l/q = 8/16/32/64 bits.", explain: "writel(value, addr). iowrite32() is the variant that also works with port I/O cookies from pci_iomap." },
  }),

  /* ------------------------------------------------------------------ 7 */
  L({
    id: 'm14-regbits', title: 'Register bit masking', level: 'intermediate',
    summary: "One register packs many control bits and multi-bit fields into one word. Masks and shifts set, clear, test and replace them without disturbing the others.",
    prerequisites: ['m1-bitmask', 'm3-bitwise'],
    intro: [
      "One 32-bit device register usually holds many independent settings. Take the Intel e1000 receive-control register **RCTL**. Bit 1 (EN) enables the receiver. Bit 15 (BAM) accepts broadcast frames. Bits 17:16 (BSIZE) are a two-bit **field** that selects the receive buffer size. A driver that changes one of them must leave all the others as they are.",
      "Four operations cover almost everything. Each uses a **mask**, a stencil with 1s where the bits of interest are. **Set** bits: `reg |= MASK`. **Clear** bits: `reg &= ~MASK`. **Test** a bit: `if (reg & MASK)`. **Replace a field**: clear it first, then insert the new value moved into position by its **shift**: `reg = (reg & ~FIELD_MASK) | ((val << SHIFT) & FIELD_MASK)`.",
      "On hardware these operations work on a copy: **read-modify-write**. `v = readl(r); v |= EN; writel(v, r);` reads the current register value, changes one bit in a CPU register, and writes the whole word back. **The register cannot be OR-ed in place**: the device only sees a read and a write.",
      "The kernel has helpers so masks and shifts are written once. `BIT(n)` is `1UL << n`. `GENMASK(h, l)` builds a mask with bits h..l set (GENMASK(17, 16) = 0x30000). `FIELD_PREP(mask, val)` and `FIELD_GET(mask, reg)` (from linux/bitfield.h) compute the shift from the mask. The simulator program below uses plain functions instead, because the simulator does not support function-like macros.",
    ],
    terms: [
      { term: 'Mask', meaning: 'A value with 1s in the bit positions an operation should affect.' },
      { term: 'Field', meaning: 'A group of adjacent bits in a register that together hold one value, such as BSIZE in bits 17:16.' },
      { term: 'Shift', meaning: 'The position of a field\'s lowest bit. Shift left by it to insert a value, right to extract one.' },
      { term: 'Read-modify-write', meaning: 'Read a register, change some bits in the copy, write the whole value back.' },
      { term: 'BIT() / GENMASK()', meaning: 'Kernel macros for a single-bit mask and a contiguous multi-bit mask.' },
      { term: 'FIELD_PREP / FIELD_GET', meaning: 'Kernel macros that insert a value into, or extract it from, a field described by its mask.' },
    ],
    lab: { id: 'bitmask', caption: 'Reuse of the Module 1 bit-masking lab on an 8-bit value: set, clear, toggle and check single bits, then extract and insert a multi-bit field with a shift and width you choose. The same operations apply bit for bit to a 32-bit register.' },
    program: { note: 'Runs in the simulator. The bit positions are the real e1000 RCTL fields; the starting value 0x00038000 is an example. Watch each step change only the intended bits, and the last part show the classic bug of OR-ing a field without clearing it first.', code: `#include <stdio.h>
#include <stdint.h>

// Register bit masking on a copy of a register value.
// Field positions follow the e1000 RCTL (receive control) register:
//   bit 1 EN (receiver enable), bit 15 BAM (accept broadcast),
//   bits 17:16 BSIZE (buffer size: 00 = 2048, 01 = 1024, 10 = 512, 11 = 256 bytes)
#define RCTL_EN       (1u << 1)
#define RCTL_BAM      (1u << 15)
#define BSIZE_SHIFT   16
#define BSIZE_MASK    0x00030000u             // 3u << 16: two bits at 17:16

// the kernel has FIELD_GET/FIELD_PREP macros for these two
uint32_t field_get(uint32_t reg, uint32_t mask, int shift) {
    return (reg & mask) >> shift;
}

uint32_t field_set(uint32_t reg, uint32_t mask, int shift, uint32_t val) {
    reg &= ~mask;                        // 1. clear the old field
    reg |= (val << shift) & mask;        // 2. insert the new value, kept inside the field
    return reg;
}

int main(void) {
    uint32_t rctl = 0x00038000;          // example value read with readl(): BAM set, BSIZE = 3
    printf("read      0x%08x  EN=%u BAM=%u BSIZE=%u\\n", rctl,
           (rctl & RCTL_EN) != 0, (rctl & RCTL_BAM) != 0, field_get(rctl, BSIZE_MASK, BSIZE_SHIFT));

    rctl |= RCTL_EN;                     // set one bit, keep the rest
    printf("set EN    0x%08x\\n", rctl);

    rctl &= ~RCTL_BAM;                   // clear one bit, keep the rest
    printf("clear BAM 0x%08x\\n", rctl);

    rctl = field_set(rctl, BSIZE_MASK, BSIZE_SHIFT, 1);   // 1024-byte buffers
    printf("BSIZE=1   0x%08x  BSIZE now %u\\n", rctl, field_get(rctl, BSIZE_MASK, BSIZE_SHIFT));

    // the common bug: OR the new value in without clearing the field first
    uint32_t bad = 0x00038000 | (1u << BSIZE_SHIFT);
    printf("bug: OR   0x%08x  BSIZE still %u\\n", bad, field_get(bad, BSIZE_MASK, BSIZE_SHIFT));

    if (rctl & RCTL_EN) {
        printf("receiver enabled\\n");
    }
    return 0;
}
` },
    internals: [
      "**Clear first.** OR can only turn bits on. If BSIZE is 11 (256-byte buffers) and you OR in 01 << 16, the field stays 11. The program's \"bug: OR\" line shows exactly that: 0x00038000 | 0x00010000 = 0x00038000. Clearing with `& ~mask` first guarantees the field ends up equal to the new value.",
      "**Mask the value.** `(val << shift) & mask` protects the neighbours from an out-of-range value: inserting 5 into a two-bit field would otherwise spill a 1 into bit 18. FIELD_PREP goes further: the compiler rejects constant values that do not fit (a build-time check).",
      "**Stay unsigned.** Use unsigned types and unsigned constants. `1 << 31` shifts into the sign bit of a 32-bit int, which is undefined behaviour in C17; `1u << 31` is well defined. Likewise `~mask` on an int mask gives a negative int, which is then converted when combined with a wider unsigned type and can set unexpected upper bits in a 64-bit register. Register code uses `u32`/`u64` (uint32_t/uint64_t) throughout.",
      "**Not atomic.** If an interrupt handler or another CPU modifies the same register between your readl and writel, one of the two updates is lost. Drivers protect shared registers with a spinlock. Or the hardware provides separate SET and CLEAR registers (writing 1s to a SET register sets those bits only), so each update is a single write. The e1000's IMS (mask set) and IMC (mask clear) registers in the NIC lab are such a pair.",
      "**Do not write back blindly.** Some bits must not be written back with the value read: write-1-to-clear status bits (writing back a 1 you read would clear an event you have not handled) and bits documented as \"reserved, write 0\". Datasheets mark register access types (RW, RO, W1C, RC = read-clear, SC = self-clearing) for exactly this reason.",
    ],
    experiments: [
      "Set BSIZE to 2 (512-byte buffers) with field_set. Predict the hex value of rctl first.",
      "Call field_set with the value 5 for BSIZE. What ends up in the register, and which line of field_set kept bit 18 clean?",
      "Add a test for BAM after it was cleared and print the result. Rewrite the EN test as a shift: `(rctl >> 1) & 1`.",
    ],
    debug: {
      brief: "Extracting the BSIZE field (bits 17:16) from 0x00018002 prints 2, but the field is 01. Run it.",
      code: `#include <stdio.h>
#include <stdint.h>

#define BSIZE_MASK 0x00030000u
#define BSIZE_SHIFT 16

int main(void) {
    uint32_t rctl = 0x00018002;                  // BSIZE field = 01
    uint32_t bsize = rctl & BSIZE_MASK >> BSIZE_SHIFT;
    printf("BSIZE = %u\\n", bsize);
    return 0;
}
`,
      hint: "Which binds tighter in C: & or >>?",
      rootCause: "Shift operators have higher precedence than &, so `rctl & BSIZE_MASK >> BSIZE_SHIFT` means `rctl & (BSIZE_MASK >> 16)` = 0x18002 & 0x3 = 2. The mask is shifted instead of the masked value.",
      fix: "Parenthesise: `(rctl & BSIZE_MASK) >> BSIZE_SHIFT`, or use FIELD_GET(BSIZE_MASK, rctl) in kernel code. gcc's -Wparentheses does not catch this combination, so it is worth knowing the table.",
    },
    quiz: [
      { q: "reg = 0x0000000F. After `reg &= ~0x6;`, reg is…", options: ["0x9", "0x6", "0xF", "0x0"], answer: 0, explain: "~0x6 clears bits 1 and 2: 1111 → 1001 = 0x9." },
      { q: "Field MODE is bits 5:4. Which expression sets it to 2 without touching other bits?", options: ["reg |= 2 << 4", "reg = (reg & ~(3u << 4)) | (2u << 4)", "reg = 2 << 4", "reg &= 2 << 4"], answer: 1, explain: "Clear the two bits, then OR in the new value. The first option fails if the field was 1 or 3." },
      { q: "Two contexts do read-modify-write on the same register at the same time. What can happen?", options: ["Nothing; registers are atomic", "One update can be lost, because each writes back a copy that lacks the other's change", "The device resets", "The compiler reports an error"], answer: 1, explain: "The sequence read-change-write is three steps; without a lock the second writer overwrites the first's change." },
    ],
    practical: { task: "Write the C expression that extracts a field at bits 17:16 of `reg` as a number 0–3 (use the shift 16 and mask 0x3 after shifting).", accept: ['(reg >> 16) & 0x3', '(reg>>16)&0x3', '(reg >> 16) & 3', '(reg>>16)&3', '(reg & 0x30000) >> 16', '(reg&0x30000)>>16'], hint: "Shift the field down to bit 0, then keep two bits.", explain: "(reg >> 16) & 0x3, or equivalently (reg & 0x30000) >> 16. FIELD_GET(GENMASK(17, 16), reg) does the same in the kernel." },
  }),

  /* ------------------------------------------------------------------ 8 */
  L({
    id: 'm14-irq', title: 'Interrupts, IRQ handlers, MSI and MSI-X',
    summary: "How a device gets the CPU's attention, what an interrupt handler may and may not do, and how message-signalled interrupts replaced shared wires.",
    prerequisites: ['m14-mmio'],
    intro: [
      "A device cannot call a kernel function. When it needs attention (a packet arrived, a transfer finished, the link went down) it raises an **interrupt**: a hardware signal that makes a CPU stop at the next instruction boundary, save its state and jump to the kernel's interrupt entry code. The kernel looks up which **IRQ** (interrupt request number) fired and calls the **handler** functions registered for it. To a driver, **an interrupt is a callback**.",
      "A driver registers its **interrupt handler** with `request_irq(irq, handler, flags, name, dev_id)`. The handler has the signature `irqreturn_t handler(int irq, void *dev_id)`. It returns `IRQ_HANDLED` if its device really raised the interrupt, or `IRQ_NONE` if not. The `dev_id` pointer comes back to the handler unchanged, so it can find its device's data.",
      "Handlers run in **interrupt context**. **They cannot sleep**, cannot wait for a mutex, and should be short, because that interrupt is blocked on that CPU while they run. So the work is split. The **top half** (the handler) acknowledges the device and schedules work. The **bottom half** (a softirq, tasklet, threaded handler or workqueue) does the heavy processing later, with interrupts enabled. Network drivers use **NAPI**: the handler masks the device's interrupt and schedules a poll function that processes many packets in one go.",
      "Older PCI devices signal through physical wires, **INTx** (INTA#…INTD#). A wire is often a **shared interrupt** for several devices, so every handler on the line must check whether its own device raised it. Modern devices use **MSI** and **MSI-X**: the device writes a small message to a special address, and the interrupt controller turns it into an interrupt on a chosen CPU, set by the **interrupt affinity**. Captured from /proc/interrupts on the course VM: the virtio NIC has three MSI-X vectors, `65: … PCI-MSIX-0000:01:00.0 0-edge virtio1-config`, `66: … 1-edge virtio1-input.0` and `67: … 2-edge virtio1-output.0`. The receive vector had counted about 423 million interrupts, all on CPU20, when captured.",
    ],
    terms: [
      { term: 'Interrupt / IRQ', meaning: 'A hardware signal that makes the CPU run a kernel handler. IRQ also names the number identifying the source.' },
      { term: 'Interrupt handler (top half)', meaning: 'The function registered with request_irq. It runs in interrupt context and must be short.' },
      { term: 'Bottom half', meaning: 'Deferred work (softirq, tasklet, threaded IRQ, workqueue) that runs later with interrupts enabled.' },
      { term: 'IRQ_HANDLED / IRQ_NONE', meaning: 'Handler return values: "it was my device" or "not mine".' },
      { term: 'Shared interrupt', meaning: 'One interrupt line used by several devices. Each handler checks its own device (IRQF_SHARED).' },
      { term: 'Level / edge triggered', meaning: 'Level: asserted as long as the condition exists. Edge: signalled once by a transition.' },
      { term: 'MSI / MSI-X', meaning: 'Message-signalled interrupts: the device writes to a special address. MSI-X gives each vector its own address, data and mask.' },
      { term: 'NAPI', meaning: 'Linux networking\'s interrupt-then-poll scheme that processes packets in batches.' },
      { term: 'Interrupt affinity', meaning: 'The set of CPUs an interrupt may be delivered to (/proc/irq/N/smp_affinity).' },
    ],
    lab: { id: 'm14-nic', caption: 'Press "Packet arrives" twice before "Driver services IRQ": the second packet finds an interrupt already pending, so one interrupt covers both. Then follow the handler: read-to-clear ICR, mask with IMC, schedule NAPI, return IRQ_HANDLED; the poll loop does the real work and unmasks at the end.' },
    program: { realOnly: true, note: 'A MODEL compiled with gcc: an array of function pointers plays the role of the kernel\'s interrupt descriptor table. Two NIC instances share line 2 (legacy INTx), so the dispatcher calls both handlers and each checks its own cause register. The bottom half runs afterwards.', code: `#include <stdio.h>

// A user-space MODEL of interrupt delivery: an interrupt is a callback.
// Kernel names: request_irq(), irqreturn_t, IRQ_NONE, IRQ_HANDLED, napi_schedule().
typedef enum { IRQ_NONE, IRQ_HANDLED } irqreturn_t;
typedef irqreturn_t (*irq_handler_t)(int irq, void *dev_id);

struct nic { const char *name; unsigned icr; int poll_pending; int packets; };

#define NR_IRQS 4
#define MAX_SHARED 2
static irq_handler_t handlers[NR_IRQS][MAX_SHARED];   // like irq_desc[].action
static void *cookies[NR_IRQS][MAX_SHARED];

static int request_irq(int irq, irq_handler_t h, void *dev_id) {
    for (int i = 0; i < MAX_SHARED; i++) {
        if (!handlers[irq][i]) { handlers[irq][i] = h; cookies[irq][i] = dev_id; return 0; }
    }
    return -16;                                      // -EBUSY
}

// top half: runs in interrupt context, must be quick and must not sleep
static irqreturn_t nic_irq(int irq, void *dev_id) {
    struct nic *n = dev_id;
    unsigned icr = n->icr;                           // readl(ICR): read-to-clear
    n->icr = 0;
    if (!icr) {
        printf("  irq %d: %s says IRQ_NONE (not mine)\\n", irq, n->name);
        return IRQ_NONE;
    }
    printf("  irq %d: %s acks cause 0x%x, schedules poll\\n", irq, n->name, icr);
    n->poll_pending = 1;                             // napi_schedule()
    return IRQ_HANDLED;
}

// what the CPU's interrupt entry code does for a line: call every handler on it
static void generic_handle_irq(int irq) {
    int handled = 0;
    printf("CPU takes irq %d\\n", irq);
    for (int i = 0; i < MAX_SHARED && handlers[irq][i]; i++) {
        handled |= handlers[irq][i](irq, cookies[irq][i]) == IRQ_HANDLED;
    }
    if (!handled) printf("  nobody handled irq %d (spurious)\\n", irq);
}

// bottom half: runs later with interrupts enabled (softirq / NAPI)
static void run_softirqs(struct nic *n) {
    if (n->poll_pending) {
        n->poll_pending = 0;
        n->packets++;
        printf("softirq: %s poll processes the ring (%d packet so far)\\n", n->name, n->packets);
    }
}

int main(void) {
    struct nic a = {"eth0", 0, 0, 0}, b = {"eth1", 0, 0, 0};
    request_irq(2, nic_irq, &a);                     // legacy INTx: two devices
    request_irq(2, nic_irq, &b);                     // share line 2

    b.icr = 0x80;                                    // eth1 received a packet
    generic_handle_irq(2);
    run_softirqs(&a);
    run_softirqs(&b);

    generic_handle_irq(2);                           // line fires, nothing pending
    return 0;
}
` },
    internals: [
      "**Request.** A PCI driver requests MSI-X vectors (Linux 6.x API, listing; not runnable here):\n`nvec = pci_alloc_irq_vectors(pdev, 1, nqueues + 1, PCI_IRQ_MSIX | PCI_IRQ_MSI);`\n`if (nvec < 0) return nvec;`\n`for (i = 0; i < nvec; i++)`\n`    err = request_irq(pci_irq_vector(pdev, i), mynic_queue_irq, 0, names[i], &queues[i]);`\nOn teardown: `free_irq()` each vector, then `pci_free_irq_vectors(pdev)`. PCI_IRQ_INTX (called PCI_IRQ_LEGACY in older kernels) can be added as a last fallback.",
      "**Signal.** MSI on x86 is an ordinary memory write by the device. The address is in the range 0xFEExxxxx, which the CPU's local APICs decode, and selects the target CPU; the data selects the interrupt vector. Because it is a write, it travels the same PCIe path as the device's DMA writes and cannot overtake them. **When the handler runs, data the device wrote before the interrupt is already in memory.** A level-triggered INTx wire gives no such guarantee.",
      "**Spread.** MSI allows up to 32 vectors per function with one address. MSI-X allows up to 2048, each with its own address, data and mask bit, stored in a table inside one of the device's BARs. Multi-queue NICs give each RX/TX queue its own vector and spread the vectors over CPUs (receive-side scaling), so packet processing runs in parallel. The captured virtio-net device shows this pattern: one config vector and one vector per direction. Its captured config space also has the Command register's INTx-disable bit set, because MSI-X is in use.",
      "**Observe.** /proc/interrupts lists every IRQ with one counter per CPU, the controller (IO-APIC, PCI-MSI, PCI-MSIX), the hardware number and trigger type, and the names given in request_irq. The `LOC` line counts local timer interrupts. Affinity is in /proc/irq/<n>/smp_affinity_list and is often managed by irqbalance. For MSI-X queue interrupts the kernel may pin them itself (\"managed affinity\").",
      "**Storms.** If a level-triggered interrupt is not acknowledged at the device, the line stays asserted and the CPU re-enters the handler immediately, forever: an **interrupt storm**. If handlers keep returning IRQ_NONE for an interrupt that keeps firing, the kernel's spurious-interrupt detector eventually prints \"irq N: nobody cared\" and disables that IRQ, which then stops every device on the line.",
    ],
    experiments: [
      "In the program, set both a.icr and b.icr before the first generic_handle_irq. Predict which handlers print IRQ_HANDLED and how many softirq lines appear.",
      "Give each device its own line (request_irq(2, …, &a) and request_irq(3, …, &b)), as MSI-X vectors would be. Which handler calls disappear?",
      "On Linux, run `grep -E 'MSI|LOC' /proc/interrupts | head` twice, a few seconds apart, and see which counters move.",
    ],
    debug: {
      brief: "A level-triggered device interrupt makes the system almost unusable: the handler runs again and again. Run the model.",
      code: `#include <stdio.h>

// MODEL: a level-triggered interrupt line stays asserted while the
// device's cause bit is set. The handler forgets to acknowledge it.
typedef enum { IRQ_NONE, IRQ_HANDLED } irqreturn_t;
static unsigned icr = 0x80;            // device: "packet received" pending

static irqreturn_t buggy_handler(int irq, void *dev) {
    (void)dev;
    printf("irq %d: handler runs, schedules poll\\n", irq);
    return IRQ_HANDLED;                  // bug: never reads/clears ICR
}

int main(void) {
    irqreturn_t (*handler)(int, void *) = buggy_handler;
    int runs = 0;
    while (icr != 0 && runs < 5) {       // line still asserted -> CPU re-enters
        handler(11, NULL);
        runs++;
    }
    if (icr != 0) printf("interrupt storm: line still asserted after %d runs\\n", runs);
    return 0;
}
`,
      realOnly: true,
      hint: "What keeps a level-triggered line asserted, and does the handler change it?",
      rootCause: "The handler never reads or clears the device's cause register (icr), so the device keeps the level-triggered line asserted and the CPU re-enters the handler as soon as it returns: an interrupt storm. Returning IRQ_HANDLED hides the problem from the kernel's \"nobody cared\" detector.",
      fix: "In the handler, read the cause register, return IRQ_NONE if it is 0, and acknowledge (clear) the cause in the device before returning IRQ_HANDLED. Prefer MSI/MSI-X, which are edge-like messages.",
    },
    quiz: [
      { q: "Which of these may an interrupt handler do?", options: ["Sleep waiting for a mutex", "Call copy_to_user", "Read and acknowledge the device's status register and schedule NAPI", "Allocate memory with GFP_KERNEL"], answer: 2, explain: "Handlers run in atomic context. Anything that may sleep (mutexes, GFP_KERNEL, user copies) belongs in a bottom half or threaded handler." },
      { q: "Two devices share a legacy interrupt line. Device A's handler is called but A did not raise it. What should it return?", options: ["IRQ_HANDLED", "IRQ_NONE", "-EBUSY", "0"], answer: 1, explain: "IRQ_NONE says \"not mine\"; the kernel calls the other handler(s) on the line as well." },
      { q: "With MSI, how does the device signal an interrupt?", options: ["By pulling a dedicated wire low", "By writing a message to a special memory address", "By setting a bit in config space that the CPU polls", "Through the BIOS"], answer: 1, explain: "Message-signalled interrupts are memory writes, which also keeps them ordered after the device's earlier DMA writes." },
      { q: "Why does a NAPI driver mask the RX interrupt in its handler?", options: ["To save power only", "So that under load the poll loop processes many packets without one interrupt per packet", "Because MSI cannot be unmasked", "To drop packets"], answer: 1, explain: "Interrupts are expensive. Masking and polling turns one interrupt per packet into one per batch; the poll unmasks when it runs out of work." },
    ],
    practical: { task: "Which return value tells the kernel that an interrupt handler did not recognise the interrupt as coming from its device?", accept: ['irq_none'], hint: "The other value is IRQ_HANDLED.", explain: "IRQ_NONE. It matters for shared lines and feeds the kernel's spurious-interrupt detection." },
  }),

  /* ------------------------------------------------------------------ 9 */
  L({
    id: 'm14-dma', title: 'DMA, DMA mapping and the IOMMU',
    summary: "Devices copy data to and from RAM themselves. The DMA API gives them usable addresses, hands buffers back and forth between CPU and device, and works with the IOMMU that confines them.",
    prerequisites: ['m14-mmio'],
    intro: [
      "Copying a 1500-byte packet out of a device register one word at a time would cost the CPU hundreds of slow MMIO reads. With **direct memory access** (**DMA**) the device reads and writes system RAM itself, over PCIe, while the CPU does other work. The driver only tells the device where in memory to put the data or find it, and the device reports when it is done.",
      "The address the device uses is not the CPU's virtual address, and not always the physical address either. It is a **DMA address** (type `dma_addr_t`, also called a bus address or IOVA). The **DMA API** produces them. `dma_alloc_coherent()` gives a buffer both sides can use at any time: **coherent DMA**, used for descriptor rings. `dma_map_single(dev, ptr, len, dir)` turns an existing buffer, such as a packet, into a DMA address for one transfer: **streaming DMA**. The driver writes that address into a descriptor or register. How many address bits the device can drive is its **DMA mask**.",
      "A streaming mapping is an **ownership handoff**. **After mapping, the buffer belongs to the device.** The CPU must not read or write it until `dma_unmap_single()` (or `dma_sync_single_for_cpu()`) gives it back. On some systems the API copies data through a **bounce buffer** or flushes CPU caches at those points, so touching the buffer outside them can read stale data or lose writes. The **DMA direction** argument (`DMA_TO_DEVICE`, `DMA_FROM_DEVICE`, `DMA_BIDIRECTIONAL`) tells the API what to copy or flush.",
      "An **IOMMU** (Intel VT-d, AMD-Vi, Arm SMMU) is to devices what the MMU is to programs. It translates the DMA addresses a device uses into physical addresses through per-device page tables, caches recent translations in its **IOTLB**, and blocks accesses that are not mapped. That protects memory from buggy or malicious devices and lets a device with a 32-bit address limit reach any RAM. The course VM has no IOMMU enabled (`/sys/class/iommu` is empty and the NIC's sysfs directory has no `iommu_group`), so there its DMA addresses are physical addresses. The lab models a small IOMMU; the program models the bounce-buffer handoff.",
    ],
    terms: [
      { term: 'DMA', meaning: 'Direct memory access: a device reads or writes RAM itself, without the CPU copying the data.' },
      { term: 'dma_addr_t / IOVA', meaning: 'The address a device uses for DMA. With an IOMMU it is an I/O virtual address.' },
      { term: 'Coherent DMA', meaning: 'Memory from dma_alloc_coherent that CPU and device can both access at any time. Used for rings and shared state.' },
      { term: 'Streaming DMA', meaning: 'A temporary mapping of an existing buffer for one transfer, with explicit ownership handoff (map/unmap/sync).' },
      { term: 'DMA direction', meaning: 'DMA_TO_DEVICE (device reads), DMA_FROM_DEVICE (device writes) or DMA_BIDIRECTIONAL.' },
      { term: 'Bounce buffer (swiotlb)', meaning: 'A buffer the device can reach. The DMA API copies data between it and the real buffer.' },
      { term: 'DMA mask', meaning: 'The number of address bits a device can drive (sysfs dma_mask_bits: 64 for the captured NIC).' },
      { term: 'IOMMU', meaning: 'Hardware that translates and checks device DMA addresses with per-device page tables.' },
      { term: 'IOTLB', meaning: 'The IOMMU\'s cache of recent translations.' },
    ],
    lab: { id: 'm14-iommu', caption: 'Pick an IOVA (try the presets) and an access type, and step the translation: split, IOTLB lookup, two-level table walk, permission check, physical address. Try a device write to the TX buffer (read-only mapping) and an unmapped address to see faults; use "Keep in IOTLB" to see a hit.' },
    program: { realOnly: true, note: 'A MODEL compiled with gcc of streaming DMA through a bounce buffer (what swiotlb does): bounce[] is the memory the device can reach. It shows that reading an RX buffer before unmap returns stale data, and that writing a TX buffer after mapping does not change what the device sends.', code: `#include <stdio.h>
#include <string.h>

// A user-space MODEL of streaming DMA with a bounce buffer (what swiotlb does
// when a device cannot reach the driver's buffer directly).
// "Device memory view" = bounce[]; "CPU's buffer" = rx[] / tx[].
enum dir { TO_DEVICE, FROM_DEVICE };
enum owner { CPU, DEVICE };

static char bounce[2][32];            // memory the device can reach
static enum owner own[2];

// dma_map_single(): hand the buffer to the device; returns a "bus address" (slot)
static int dma_map(int slot, char *buf, size_t len, enum dir d) {
    if (d == TO_DEVICE) memcpy(bounce[slot], buf, len);   // device must see CPU's data
    own[slot] = DEVICE;
    printf("map    slot %d for %s: device owns it\\n", slot, d == TO_DEVICE ? "TX" : "RX");
    return slot;
}

// dma_unmap_single(): take the buffer back; for RX copy what the device wrote
static void dma_unmap(int slot, char *buf, size_t len, enum dir d) {
    if (d == FROM_DEVICE) memcpy(buf, bounce[slot], len);
    own[slot] = CPU;
    printf("unmap  slot %d: CPU owns it again\\n", slot);
}

// the "device": reads or writes only through the bus address
static void device_receive(int slot, const char *frame) {
    strcpy(bounce[slot], frame);
    printf("device DMA-writes \\"%s\\" into slot %d\\n", frame, slot);
}
static void device_transmit(int slot) {
    printf("device DMA-reads \\"%s\\" from slot %d and sends it\\n", bounce[slot], slot);
}

int main(void) {
    char rx[32] = "(old data)";
    int h = dma_map(0, rx, sizeof rx, FROM_DEVICE);
    device_receive(h, "hello");
    printf("CPU reads before unmap: \\"%s\\"  <- stale, not allowed\\n", rx);
    dma_unmap(h, rx, sizeof rx, FROM_DEVICE);
    printf("CPU reads after unmap:  \\"%s\\"\\n\\n", rx);

    char tx[32] = "reply";
    h = dma_map(1, tx, sizeof tx, TO_DEVICE);
    strcpy(tx, "CHANGED");                // CPU writes after mapping: device never sees it
    device_transmit(h);
    dma_unmap(h, tx, sizeof tx, TO_DEVICE);
    return 0;
}
` },
    internals: [
      "**Map and unmap.** Driver-side code for one receive buffer (Linux 6.x API, listing; not runnable here):\n`err = dma_set_mask_and_coherent(&pdev->dev, DMA_BIT_MASK(64));   /* once, in probe */`\n`dma = dma_map_single(&pdev->dev, buf, BUF_LEN, DMA_FROM_DEVICE);`\n`if (dma_mapping_error(&pdev->dev, dma)) goto drop;`\n`rx_desc->addr = cpu_to_le64(dma);                 /* device now owns buf */`\n`/* … device writes, sets DD, interrupt … */`\n`dma_unmap_single(&pdev->dev, dma, BUF_LEN, DMA_FROM_DEVICE);   /* CPU owns it again */`\nDrivers that recycle buffers keep the mapping and call `dma_sync_single_for_cpu()` / `dma_sync_single_for_device()` instead of unmapping each time.",
      "**Platform work.** What map/unmap actually do depends on the platform. On x86 with coherent PCIe and no IOMMU they are nearly free: the DMA address equals the physical address, and hardware keeps caches coherent. On non-coherent ARM systems they clean or invalidate CPU cache lines. With swiotlb they copy through bounce buffers (needed when the device's DMA mask cannot reach the buffer, or for confidential-computing guests). With an IOMMU they create and remove page-table entries and flush the IOTLB. **The same driver code is correct in all four cases only if it respects the ownership rules.**",
      "**Translate.** The IOMMU finds a device's page table through the device's **requester ID** (its bus:device.function), so each device or group gets its own address space. Linux's IOVA allocator typically hands out addresses from the top of the device's DMA mask downwards. A device access to an unmapped or wrongly-permissioned IOVA is blocked and logged instead of silently corrupting memory: for example \"DMAR: [DMA Write] Request device [01:00.0] fault addr …\" on Intel, or \"IO_PAGE_FAULT\" on AMD.",
      "**Isolate.** IOMMUs also make it safe to assign devices to virtual machines and user-space drivers (VFIO, DPDK): the device's page table maps only the guest's or process's memory. The cost is translation overhead. IOTLB misses need table walks, and unmapping requires IOTLB invalidations. That is why high-speed drivers recycle mapped pages and why Linux batches invalidations (\"lazy\" mode).",
      "**Never.** Never give a device a virtual address (a `kmalloc` pointer or a user pointer), and never a physical address obtained with `virt_to_phys()`. Neither accounts for an IOMMU or bounce buffering, and the second is wrong whenever DMA and physical addresses differ. DMA memory must also not be on the stack: with vmapped stacks it may not be physically contiguous, and it shares cache lines with unrelated data.",
    ],
    experiments: [
      "In the program, move the CPU read of rx after dma_unmap() only, and remove the early read. Which line now shows the received data?",
      "Map the TX buffer, then change it, then call a model of dma_sync_single_for_device (memcpy into bounce) before device_transmit. What is sent now?",
      "In the lab, uncheck \"IOMMU enabled\" and try 0x00400000. What protection is gone?",
    ],
    debug: {
      brief: "A receive path never sees the frame the device wrote: the buffer still holds its old contents. Run it.",
      code: `#include <stdio.h>
#include <string.h>

// MODEL (bounce-buffer DMA): the RX buffer is mapped with the wrong direction.
enum dir { TO_DEVICE, FROM_DEVICE };
static char bounce[32];

static void dma_map(char *buf, size_t len, enum dir d) {
    if (d == TO_DEVICE) memcpy(bounce, buf, len);
}
static void dma_unmap(char *buf, size_t len, enum dir d) {
    if (d == FROM_DEVICE) memcpy(buf, bounce, len);   // copy back only for RX
}

int main(void) {
    char rx[32] = "(old data)";
    dma_map(rx, sizeof rx, TO_DEVICE);         // bug: this buffer is for receiving
    strcpy(bounce, "hello");                   // the device DMA-writes a frame
    dma_unmap(rx, sizeof rx, TO_DEVICE);
    printf("driver sees: \\"%s\\"\\n", rx);
    return 0;
}
`,
      realOnly: true,
      hint: "Which direction was the buffer mapped with, and what does unmap do for that direction?",
      rootCause: "The RX buffer was mapped DMA_TO_DEVICE. For that direction, unmap has nothing to copy back (and on non-coherent systems would not invalidate caches), so the CPU never sees what the device wrote into the bounce buffer. With an IOMMU the mapping would even be read-only for the device, and its write would fault.",
      fix: "Map receive buffers DMA_FROM_DEVICE (or DMA_BIDIRECTIONAL if both sides write) and use the same direction for unmap/sync. Enable CONFIG_DMA_API_DEBUG while developing: it reports direction mismatches and CPU access to mapped buffers.",
    },
    quiz: [
      { q: "Which DMA allocation would you use for a descriptor ring that both the driver and the device read and write all the time?", options: ["dma_map_single on a stack buffer", "dma_alloc_coherent", "kmalloc and pass virt_to_phys()", "ioremap"], answer: 1, explain: "Coherent memory is shared continuously without map/unmap handoffs, which suits rings and status blocks." },
      { q: "After dma_map_single(dev, buf, len, DMA_FROM_DEVICE), when may the CPU read buf?", options: ["Immediately", "After dma_unmap_single (or dma_sync_single_for_cpu)", "Never", "Only from an interrupt handler"], answer: 1, explain: "Until then the device owns the buffer; reading earlier may return stale data (bounce buffers, caches)." },
      { q: "With an IOMMU, the device writes to an IOVA that is mapped read-only. What happens?", options: ["The write goes to physical address 0", "The IOMMU blocks it and reports a fault", "The CPU gets an exception", "The device resets"], answer: 1, explain: "Permissions are checked per page; violations are blocked and logged (DMAR / IO_PAGE_FAULT)." },
      { q: "What does `dma_mask_bits` = 64 in sysfs mean for a device?", options: ["It can transfer 64 bytes at a time", "It can generate 64-bit DMA addresses, so no bouncing is needed for high memory", "It has 64 DMA channels", "It uses 64 KiB pages"], answer: 1, explain: "The mask is the address range the device can reach. A 32-bit device would need an IOMMU or bounce buffers for RAM above 4 GiB." },
    ],
    practical: { task: "Name the DMA direction constant for a buffer that the device writes and the CPU reads (a receive buffer).", accept: ['dma_from_device'], hint: "The data comes from the device.", explain: "DMA_FROM_DEVICE. A transmit buffer is DMA_TO_DEVICE." },
  }),

  /* ------------------------------------------------------------------ 10 */
  L({
    id: 'm14-rings', title: 'Descriptor rings and RX/TX queues',
    summary: "A NIC driver and its device exchange buffers through shared circular arrays: head and tail registers, ownership, the DD bit, refill and the doorbell.",
    prerequisites: ['m14-dma', 'm14-irq', 'm7-queue'],
    intro: [
      "A network card receives millions of packets per second, too many to set up each transfer with register writes. So driver and device share a **descriptor ring**: a circular array in RAM (allocated with `dma_alloc_coherent`), like a conveyor belt of trays. Each **descriptor** describes one buffer: its DMA address, and later the length of the packet the device put there and a status byte. There is one ring per **queue**, separately for receive (RX) and transmit (TX). The **ring size** is its number of descriptors.",
      "Two indexes in device registers decide **ownership**: who may touch which descriptor. The **head** (RDH on e1000) is advanced by the device as it fills descriptors. The **tail** (RDT) is written by the driver to hand descriptors to the device. **The device owns the descriptors from head up to, but not including, tail; the driver owns the rest.** When head reaches tail, the device has no free buffers and must **drop** incoming packets.",
      "When the device has filled a descriptor it writes back the length and sets the **DD bit** (descriptor done) in its status. The driver does not read the head register, an expensive MMIO read. It keeps its own indexes, next_to_clean / next_to_use, and checks DD in RAM at next_to_clean. It passes each completed buffer up the stack, puts a fresh buffer in the slot (**refill**), and finally writes the new tail: the **doorbell**. The NIC lab below is the centerpiece of this module and shows all of it step by step.",
      "Transmit works the same way in reverse. The driver fills TX descriptors with the addresses and lengths of packets to send and rings the TX tail doorbell. The device fetches the packets by DMA, sends them, and marks the descriptors done so the driver can free the buffers. Captured on the course VM: `ethtool -g enp1s0` (ethtool 6.7) reports `Pre-set maximums: RX: 256 … TX: 256` and `Current hardware settings: RX: 256 … TX: 256` for its virtio NIC.",
    ],
    terms: [
      { term: 'Descriptor', meaning: 'A small record in RAM describing one buffer: DMA address, length, status/command bits.' },
      { term: 'Descriptor ring', meaning: 'A circular array of descriptors shared between driver and device.' },
      { term: 'Head / tail (RDH / RDT)', meaning: 'Device-register indexes. The device advances head as it consumes; the driver writes tail to give descriptors.' },
      { term: 'Ownership', meaning: 'Which side may currently read and write a descriptor and its buffer.' },
      { term: 'DD bit', meaning: 'Descriptor done: set by the device in a descriptor\'s status after it has written the data.' },
      { term: 'next_to_clean / next_to_use', meaning: 'Driver-side indexes: the next descriptor to check for completion, and the next to refill.' },
      { term: 'Doorbell', meaning: 'An MMIO write (here, to the tail register) that tells the device new work is available.' },
      { term: 'Queue', meaning: 'One RX or TX ring with its registers and interrupt. Multi-queue NICs have many.' },
      { term: 'Ring size', meaning: 'The number of descriptors in a ring (ethtool -g shows it, -G changes it).' },
    ],
    lab: { id: 'm14-nic', caption: 'The simulated NIC: watch bring-up (reset, ring registers, posting buffers, the tail doorbell, unmasking, RCTL.EN), then press "Packet arrives" (the device reads a descriptor, DMAs the frame, writes back DD, advances RDH, raises an interrupt) and "Driver services IRQ" (read ICR, mask, NAPI poll, deliver, refill, bump RDT, unmask). Uncheck "driver refills buffers" and send packets until the ring runs dry and the device drops one.' },
    program: { note: 'A MODEL in the simulator: plain arrays are the ring, rdh/rdt stand for the device registers and ntc/ntu for the driver\'s indexes. It follows the same ownership rule as the lab, keeps one slot empty, and shows a drop when the ring is full.', code: `#include <stdio.h>

// A user-space MODEL of an RX descriptor ring shared by a driver and a NIC.
// The device owns descriptors from head (RDH) up to, not including, tail (RDT).
#define N 4
#define DD 1                       // status bit: descriptor done

int buf_addr[N];                   // where each buffer is (example bus addresses)
int length[N];
int status[N];
int rdh = 0, rdt = 0;              // device registers: head and tail
int ntc = 0, ntu = 0;              // driver: next_to_clean, next_to_use
int next_buf = 0x3000;
int dropped = 0;

void refill(void) {                // driver: give buffers, keep one slot empty
    while ((ntu + 1) % N != ntc) {
        buf_addr[ntu] = next_buf;
        next_buf += 0x800;
        status[ntu] = 0;
        ntu = (ntu + 1) % N;
    }
    rdt = ntu;                     // the doorbell: writel(ntu, hw + RDT)
    printf("driver: RDT = %d\\n", rdt);
}

void device_rx(int len) {          // device: a frame arrives
    if (rdh == rdt) {
        dropped++;
        printf("device: no buffer, frame dropped\\n");
        return;
    }
    length[rdh] = len;             // (DMA the data to buf_addr[rdh] first)
    status[rdh] = DD;              // then write back DD last
    printf("device: %d bytes -> desc %d (buffer 0x%x), DD set\\n", len, rdh, buf_addr[rdh]);
    rdh = (rdh + 1) % N;
}

int clean(void) {                  // driver: NAPI poll
    int done = 0;
    while (status[ntc] & DD) {
        printf("driver: desc %d has %d bytes\\n", ntc, length[ntc]);
        status[ntc] = 0;
        buf_addr[ntc] = 0;         // buffer handed to the stack
        ntc = (ntc + 1) % N;
        done++;
    }
    return done;
}

int main(void) {
    refill();                      // posts N - 1 = 3 buffers
    device_rx(60);
    device_rx(1514);
    printf("cleaned %d\\n", clean());
    refill();
    device_rx(98);
    device_rx(64);
    device_rx(128);
    device_rx(70);                 // the ring is full now
    printf("cleaned %d, dropped %d\\n", clean(), dropped);
    printf("head %d tail %d ntc %d\\n", rdh, rdt, ntc);
    return 0;
}
` },
    internals: [
      "**Descriptor layout.** An e1000 legacy receive descriptor is 16 bytes: a 64-bit buffer address, a 16-bit length, a 16-bit packet checksum, an 8-bit status (bit 0 DD, bit 1 EOP = end of packet), an 8-bit errors field and a 16-bit VLAN tag. Newer NICs use larger \"advanced\" descriptors with a read format (what the driver writes) and a write-back format (what the device overwrites the slot with), carrying RSS hash, packet type and offload results.",
      "**One empty slot.** If the driver handed over all N descriptors, the tail would equal the head, which the device must read as \"no descriptors\". So a ring of N carries at most N - 1 buffers. Some designs instead put a wrap or phase bit in each descriptor (NVMe completion queues, many modern NICs). That lets the ring be completely full, and lets the driver detect new entries without any index register.",
      "**Order.** The order of operations makes the shared ring safe. The device writes the packet data first and the DD bit last. The driver checks DD first, then (after `dma_rmb()`) reads length and data. In the other direction, the driver writes the descriptor fields first and the tail register last. Lesson m14-barriers explains why that order needs barriers on real CPUs.",
      "**Batch.** The driver need not write the tail after every refill: writing it once for 16 or 32 descriptors saves MMIO writes. Likewise the device can delay the interrupt (**interrupt moderation** / coalescing, `ethtool -c`) so that one interrupt covers many packets, and NAPI keeps polling while there is work. Bigger rings absorb bursts (fewer drops) but use more memory and can add latency. `ethtool -G eth0 rx 4096` changes the size on drivers that support it.",
      "**Drops.** When the ring runs dry the device counts the drops in a register (MPC, missed packets, on e1000). The driver reports them through `ethtool -S` (names such as rx_missed_errors or rx_no_buffer_count) and `ip -s link`. Growing drop counters usually mean the CPU or the driver's refill cannot keep up.",
    ],
    experiments: [
      "In the program, call refill() after every clean but make N = 8. How many frames fit before a drop now?",
      "In the lab, set ring size 4, uncheck refill, and press \"Packet arrives\" four times before servicing. Which packet is dropped, and what happens to MPC?",
      "In the lab, send three packets, then service. How many times does the poll loop run, and how many interrupts were raised?",
      "On Linux, run `ethtool -g <iface>` and `ethtool -S <iface> | grep -i -E 'drop|miss|no_buf'`.",
    ],
    debug: {
      brief: "After the second packet, the driver delivers four packets, including the old 60-byte one twice. Run the model.",
      code: `#include <stdio.h>

// MODEL: an RX ring of 2 descriptors. The driver recycles a descriptor
// but forgets to clear its DD bit.
#define DD 1
#define BUDGET 4                    // NAPI-style limit on work per poll
int status[2];
int length[2];
int rdh = 0, ntc = 0;

void device_rx(int len) { length[rdh] = len; status[rdh] = DD; rdh = (rdh + 1) % 2; }

void clean(void) {
    int work = 0;
    while (work < BUDGET && (status[ntc] & DD)) {
        printf("deliver %d bytes from desc %d\\n", length[ntc], ntc);
        ntc = (ntc + 1) % 2;            // bug: status of the old slot not cleared
        work++;
    }
}

int main(void) {
    device_rx(60);
    clean();
    printf("-- one more packet --\\n");
    device_rx(1500);
    clean();
    return 0;
}
`,
      hint: "When the driver recycles a descriptor, what must it reset so that it does not look completed?",
      rootCause: "clean() moves on without clearing status in the slot it just processed. On the next lap the stale DD bit makes the driver believe the device filled the slot again, so it delivers old data (here until the NAPI budget stops it; without a budget it would loop forever).",
      fix: "Clear the status (DD) of each descriptor when processing or refilling it, before handing it back to the device. Real drivers write the whole descriptor fresh on refill.",
    },
    quiz: [
      { q: "A ring has 8 descriptors, RDH = 3, RDT = 6. Which descriptors does the device own?", options: ["3, 4, 5", "3, 4, 5, 6", "6, 7, 0, 1, 2", "All 8"], answer: 0, explain: "The device owns [head, tail): 3, 4 and 5." },
      { q: "Why does the device write the DD bit after the packet data and length?", options: ["DD is in a different BAR", "So that when the driver sees DD, the data before it is already complete", "To save power", "It does not matter"], answer: 1, explain: "DD is the handoff signal. Setting it last guarantees the driver never processes a half-written buffer." },
      { q: "RDH == RDT on an RX ring. What does the device do with an incoming frame?", options: ["Overwrites the oldest buffer", "Drops it (and counts a missed packet)", "Waits for the CPU", "Sends it back"], answer: 1, explain: "Head == tail means no free descriptors. The frame is dropped." },
      { q: "Why does the driver check DD in RAM instead of reading RDH?", options: ["RDH is write-only", "Reading a device register is a slow MMIO round trip; DD is in memory the CPU caches", "DD is more accurate", "RDH is only for TX"], answer: 1, explain: "Hot paths avoid MMIO reads. The device writes status into RAM precisely so the driver can poll it cheaply." },
    ],
    practical: { task: "Which status bit does an e1000-style device set in a receive descriptor to say it has finished filling it? (two letters)", accept: ['dd', 'descriptor done'], hint: "Descriptor D…", explain: "DD, descriptor done (bit 0 of the status byte). EOP (bit 1) marks the last descriptor of a packet." },
  }),

  /* ------------------------------------------------------------------ 11 */
  L({
    id: 'm14-barriers', title: 'Hardware synchronization and barriers',
    summary: "CPUs and compilers may reorder memory accesses. When a device watches memory, the driver must enforce the order with barriers and ordered accessors.",
    prerequisites: ['m14-rings'],
    intro: [
      "Within one thread, C promises only that the program behaves as if its statements ran in order. The compiler may reorder independent stores. A **weakly ordered CPU** (ARM, POWER, RISC-V; x86 much less so) may make writes visible to other observers in a different order than the program issued them, or perform loads early. This **reordering** is invisible to a single-threaded program. A device that reads the same memory through DMA can see it.",
      "Take posting a transmit descriptor: write the buffer address, write the length, then ring the doorbell (write the tail register). If the doorbell write reaches the device before the address and length reach memory, the device reads a half-filled descriptor and DMAs from a wrong address. Receive has the same problem. If the CPU reads the packet length before it sees the DD bit set (because it loaded early), it may use a stale length.",
      "A **memory barrier** forbids such reordering at one point in the code. Linux provides `wmb()`/`rmb()`/`mb()` (order writes, reads, or both, including against MMIO), and the lighter `dma_wmb()`/`dma_rmb()` for ordering accesses to coherent DMA memory only. A **compiler barrier**, `barrier()`, stops only the compiler, not the CPU. The MMIO accessors are ordered too: `writel()` is guaranteed to happen after the CPU's earlier writes to normal memory, and `readl()` before later reads. A **relaxed accessor**, `writel_relaxed()`/`readl_relaxed()`, drops those guarantees for speed.",
      "An honest note about the program below: it is single-threaded and runs in order, so it **cannot** show a CPU or compiler reordering anything. It shows the consequence instead. The device acts the moment the doorbell becomes visible; if that happens before the descriptor is complete, the device sees garbage. **Barriers make the safe order also the order the device observes.**",
    ],
    terms: [
      { term: 'Reordering', meaning: 'The compiler or CPU performing or exposing memory accesses in an order different from the program text.' },
      { term: 'Memory barrier', meaning: 'An instruction or compiler directive that forbids reordering of certain accesses across it.' },
      { term: 'wmb / rmb / mb', meaning: 'Linux barriers for writes, reads, or all accesses, valid also against device (MMIO) accesses.' },
      { term: 'dma_wmb / dma_rmb', meaning: 'Lighter barriers ordering CPU accesses to coherent DMA memory as seen by a device.' },
      { term: 'Relaxed accessor', meaning: 'readl_relaxed/writel_relaxed: MMIO accesses without the ordering guarantees of readl/writel.' },
      { term: 'Compiler barrier', meaning: 'barrier() in Linux: stops the compiler, not the CPU, from moving accesses across it.' },
      { term: 'Weakly ordered CPU', meaning: 'A CPU (ARM, POWER, RISC-V) that may make memory accesses visible out of program order.' },
    ],
    program: { note: 'A single-threaded MODEL in the simulator. It cannot demonstrate reordering (nothing runs concurrently and the simulator executes in order); it shows what the device would see if the doorbell became visible before the descriptor, which is the outcome barriers prevent.', code: `#include <stdio.h>

// A single-threaded MODEL of why the order of "fill descriptor" and
// "ring doorbell" matters. The device acts at the instant the doorbell
// (tail register) is written and reads whatever the descriptor holds then.
// Limitation: one thread runs in program order, so this model CANNOT show
// the CPU or compiler reordering writes. It shows what the device would see
// IF the doorbell became visible before the descriptor: the exact situation
// wmb() / dma_wmb() exist to prevent.
int desc_addr = 0;
int desc_len = 0;

void device_sees_doorbell(void) {
    if (desc_addr == 0) {
        printf("  device reads desc: addr=0x%x len=%d -> device DMA-reads address 0 (garbage, or an IOMMU fault)\\n", desc_addr, desc_len);
    } else {
        printf("  device reads desc: addr=0x%x len=%d -> ok\\n", desc_addr, desc_len);
    }
}

void post_tx(int addr, int len, int doorbell_first) {
    desc_addr = 0;
    desc_len = 0;
    if (doorbell_first) {
        printf("order: doorbell, then descriptor\\n");
        device_sees_doorbell();          // writel(tail) became visible first
        desc_addr = addr;
        desc_len = len;
    } else {
        printf("order: descriptor, barrier, doorbell\\n");
        desc_addr = addr;
        desc_len = len;
        // dma_wmb() / wmb() here in a real driver
        device_sees_doorbell();
    }
}

int main(void) {
    post_tx(0x3000, 60, 0);
    post_tx(0x3000, 60, 1);
    return 0;
}
` },
    internals: [
      "**Receive.** In the style of the e1000e driver (Linux 6.x, listing; not runnable here):\n`staterr = le32_to_cpu(rx_desc->wb.upper.status_error);`\n`if (!(staterr & E1000_RXD_STAT_DD)) break;`\n`dma_rmb();   /* read descriptor and buffer only after DD was seen */`\n`length = le16_to_cpu(rx_desc->wb.upper.length);`\nWithout dma_rmb() a weakly ordered CPU may load the length before the status and combine an old length with a new DD bit. Some drivers (igb, ixgbe) test for a nonzero written-back length instead of DD, followed by the same dma_rmb().",
      "**Transmit.** `tx_desc->addr = cpu_to_le64(dma); tx_desc->cmd_len = …; dma_wmb(); tx_desc->flags |= OWN;` when the device polls an ownership bit in memory, or `writel(tail, hw + TDT)` when it waits for a doorbell. On current Linux, writel() already orders the earlier descriptor stores before the MMIO write (Documentation/memory-barriers.txt, \"KERNEL I/O BARRIER EFFECTS\"). Many drivers still contain an explicit `wmb()` there, written before that guarantee was documented or to also cover writel_relaxed().",
      "**x86 vs the rest.** x86 is strongly ordered for normal write-back memory: stores become visible in program order and loads are not reordered with other loads. So on x86 `dma_rmb()`/`dma_wmb()` compile to compiler barriers only. They are still needed, because the compiler can still reorder. Code that is \"correct\" on x86 without them routinely breaks on ARM servers and SoCs. Writing them is how drivers stay portable.",
      "**volatile is not a barrier.** It stops the compiler from removing or merging accesses to that object, but it does not order those accesses against other memory, and it does nothing about CPU reordering. Kernel code uses READ_ONCE()/WRITE_ONCE() for single accesses to shared variables, plus explicit barriers for ordering.",
      "**Pairs.** Barriers come in pairs: a write barrier on the producer side only helps if the consumer uses a matching read barrier (or a dependency) when reading. Device ordering rules matter too. PCIe keeps posted writes in order and makes a read push earlier writes ahead of it, and MSI messages follow the device's DMA writes. That is why the driver can trust data in memory once its interrupt handler runs.",
    ],
    experiments: [
      "In the program, make post_tx write desc_len before desc_addr in the correct branch. Does the device still see a complete descriptor? Why does the order of the two field writes not matter here, while the position of the doorbell does?",
      "Add a third case where only desc_len is written before the doorbell and desc_addr after. Predict the device's output.",
      "Read the section \"KERNEL I/O BARRIER EFFECTS\" in the kernel's Documentation/memory-barriers.txt and find the guarantee writel() gives.",
    ],
    debug: {
      brief: "A receive path sometimes reports 0-byte frames, although the device always writes the length before DD. This model replays one interleaving. Run it.",
      code: `#include <stdio.h>

// MODEL of one interleaving: the driver reads the length BEFORE checking DD.
#define DD 1
int status = 0, length = 0;

int main(void) {
    int len = length;              // driver: reads the length too early
    length = 1514;                 // device: writes data, length ...
    status = DD;                   // ... and finally DD
    if (status & DD) {             // driver: sees DD
        printf("received a %d-byte frame\\n", len);
    }
    return 0;
}
`,
      hint: "In which order does the driver read length and status?",
      rootCause: "The driver reads the length before it checks DD. In the interleaving shown, the device completes the descriptor between those two reads, so the driver sees DD set but uses the stale length 0. On a weakly ordered CPU this can happen even if the source checks DD first, because the CPU may perform the length load early; that is what dma_rmb() after the DD check prevents.",
      fix: "Check DD first, then dma_rmb(), then read length and data: `if (!(status & DD)) break; dma_rmb(); len = length;`.",
    },
    quiz: [
      { q: "Which barrier belongs between checking a descriptor's DD bit and reading its length?", options: ["dma_wmb()", "dma_rmb()", "None, volatile is enough", "barrier() only"], answer: 1, explain: "It orders the two reads of coherent DMA memory as the device wrote them." },
      { q: "On x86, dma_rmb() compiles to a compiler barrier only. Why is it still needed in x86 code?", options: ["It is not; remove it", "The compiler may still reorder the loads, and the same driver runs on weakly ordered CPUs", "It flushes the cache", "It slows down the device"], answer: 1, explain: "The CPU keeps the order on x86, the compiler does not have to. Portable drivers state the requirement explicitly." },
      { q: "What is the difference between writel() and writel_relaxed()?", options: ["writel is 32-bit, relaxed is 64-bit", "writel is ordered after earlier normal-memory writes; writel_relaxed has no such guarantee", "writel_relaxed is faster because it skips the bus", "None"], answer: 1, explain: "Relaxed accessors still reach the device but may be reordered with respect to DMA memory accesses." },
    ],
    practical: { task: "Name the Linux barrier a driver puts after filling a descriptor in coherent DMA memory and before setting its ownership bit for the device.", accept: ['dma_wmb', 'dma_wmb()', 'wmb', 'wmb()'], hint: "It orders writes to DMA memory.", explain: "dma_wmb() (wmb() also works but is stronger than needed). It makes the field writes visible before the ownership flag." },
  }),

  /* ------------------------------------------------------------------ 12 */
  L({
    id: 'm14-phy', title: 'Firmware, PHY, MAC and MDIO',
    summary: "An Ethernet port has a MAC in the NIC or SoC, a PHY that drives the wire, and an MDIO bus between them. Many devices also load firmware at probe time.",
    prerequisites: ['m14-regbits'],
    intro: [
      "An Ethernet port is built from two main blocks. The **MAC** (media access controller) handles frames: it adds the preamble and checksum (FCS), checks received frames, filters addresses, and moves data to and from the descriptor rings. The **PHY** (physical layer device) turns bits into signals on copper or fibre and back. It also agrees on speed and duplex with the link partner: **auto-negotiation**. The two are connected by a data interface (MII / RGMII / SGMII…, depending on speed) and a separate slow management bus, **MDIO**.",
      "**MDIO** (management data input/output, IEEE 802.3 clause 22) is a two-wire serial bus: MDC (clock, driven by the MAC) and MDIO (data). Each PHY has a 5-bit address and 32 16-bit registers, and the first few have standard meanings. Register 0 is **BMCR** (control: reset, loopback, speed, auto-negotiation enable/restart). Register 1 is **BMSR** (status: link up, auto-negotiation complete, abilities); its link bit is a **latching-low bit**. Registers 2–3 hold the **PHY ID**. Clause 45 extends this to many more registers for 10G and faster PHYs.",
      "In Linux, MAC drivers do not usually program PHYs themselves. The **phylib / phylink** frameworks scan the MDIO bus (`mdiobus_register()`), read the PHY ID, and bind a PHY driver matched on that ID (for example 0x001cc916 for a Realtek RTL8211F). They run auto-negotiation and call the MAC driver back when the link comes up or down. The course VM has no MDIO devices (`/sys/bus/mdio_bus/devices` is empty): its virtio NIC is emulated and has no PHY.",
      "Many devices also need **firmware**: code that runs on a processor inside the device (NICs, Wi-Fi chips, GPUs, switch ASICs). The driver loads it at probe with `request_firmware(&fw, \"vendor/file.bin\", dev)`, which reads it from `/lib/firmware` (570 entries on the course VM, many of them compressed `.zst` files), and writes it to the device through registers or DMA. `ethtool -i` reports the running firmware version where the driver provides it. For the VM's virtio NIC the field is empty.",
    ],
    terms: [
      { term: 'MAC', meaning: 'Media access controller: frames, FCS, address filtering, DMA to and from rings.' },
      { term: 'PHY', meaning: 'Physical-layer device: line coding, signal levels, link detection and auto-negotiation.' },
      { term: 'MII / RGMII / SGMII', meaning: 'Standard data interfaces between MAC and PHY for different speeds and pin counts.' },
      { term: 'MDIO / MDC', meaning: 'The two-wire management bus (data and clock) used to read and write PHY registers.' },
      { term: 'BMCR / BMSR', meaning: 'PHY registers 0 and 1: basic mode control and basic mode status.' },
      { term: 'Auto-negotiation', meaning: 'The exchange in which two PHYs agree on speed, duplex and pause settings.' },
      { term: 'phylib / phylink', meaning: 'Linux frameworks that manage PHYs and link state on behalf of MAC drivers.' },
      { term: 'Firmware', meaning: 'Software that runs inside a device. The driver loads it with request_firmware().' },
      { term: 'Latching-low bit', meaning: 'A status bit that stays 0 after a failure until it is read, so short drops are not missed.' },
    ],
    program: { note: 'Runs in the simulator. It builds clause-22 MDIO frames bit by bit and decodes a PHY ID and a BMSR value. The register values (PHY ID 0x001cc916 as on a Realtek RTL8211F, BMSR 0x796d) are typical examples, not read from hardware.', code: `#include <stdio.h>
#include <stdint.h>

// MDIO (IEEE 802.3 clause 22) frames and PHY register decoding.
// The register values below are EXAMPLES of what a PHY typically returns.
#define BMCR 0          // basic mode control
#define BMSR 1          // basic mode status
#define PHYID1 2
#define PHYID2 3

// 32 bits after the preamble: ST(2) OP(2) PHYAD(5) REGAD(5) TA(2) DATA(16)
uint32_t mdio_frame(int op, int phy, int reg, int data) {
    uint32_t f = 1u << 30;                 // ST = 01
    f |= (uint32_t)op << 28;               // OP: 01 write, 10 read
    f |= (uint32_t)phy << 23;
    f |= (uint32_t)reg << 18;
    f |= 2u << 16;                         // TA = 10 (for a read the PHY drives the 0)
    f |= (uint32_t)data & 0xffff;
    return f;
}

void print_bits(uint32_t f) {
    for (int i = 31; i >= 0; i--) {
        putchar(((f >> i) & 1) ? '1' : '0');
        if (i == 30 || i == 28 || i == 23 || i == 18 || i == 16) putchar(' ');
    }
    putchar('\\n');
}

int main(void) {
    int phy = 1;
    printf("write BMCR = 0x1200 (autoneg enable + restart):\\n  ");
    print_bits(mdio_frame(1, phy, BMCR, 0x1200));
    printf("read BMSR (data comes from the PHY):\\n  ");
    print_bits(mdio_frame(2, phy, BMSR, 0));

    uint32_t id = (0x001cu << 16) | 0xc916u;   // example PHYID1:PHYID2
    printf("PHY id 0x%08x -> OUI field 0x%x, model %u, revision %u\\n",
           id, id >> 10, (id >> 4) & 0x3f, id & 0xf);

    uint16_t bmsr = 0x796d;                // example BMSR value
    printf("BMSR 0x%04x:\\n", bmsr);
    printf("  link up             %d\\n", (bmsr >> 2) & 1);
    printf("  autoneg complete    %d\\n", (bmsr >> 5) & 1);
    printf("  100BASE-TX full     %d\\n", (bmsr >> 14) & 1);
    printf("  10BASE-T full       %d\\n", (bmsr >> 12) & 1);
    return 0;
}
` },
    internals: [
      "**MDIO frame.** A clause-22 frame on the wire: 32 bits of preamble (all 1s, optional for some PHYs), ST = 01, OP = 10 for read or 01 for write, 5-bit PHY address, 5-bit register address, a 2-bit turnaround (TA: 10 driven by the MAC for writes; for reads the MAC releases the line and the PHY drives 0 in the second bit), then 16 data bits, most significant first. At the common 2.5 MHz MDC rate one access takes roughly 26 µs, so drivers poll PHYs rarely or use the PHY's interrupt pin.",
      "**Latching link bit.** BMSR bit 2 (link status) is **latching low**: once the link drops, the bit reads 0 until it has been read, even if the link came back meanwhile. Short outages stay visible. Drivers that want the current state read BMSR twice and use the second value; phylib's genphy_update_link() does exactly that.",
      "**Kernel side.** (Linux 6.x API, listing; not runnable here.) A PHY driver is a `struct phy_driver` with `.phy_id`/`.phy_id_mask` (or PHY_ID_MATCH_EXACT), `.config_aneg` and `.read_status`. MAC drivers call `phy_connect()` / `phylink_create()` and get link changes through a callback. Register access goes through `phy_read(phydev, MII_BMSR)` and `phy_write(phydev, MII_BMCR, val)`, which use the MDIO bus driver's read/write functions.",
      "**Firmware load.** request_firmware() looks up the file under /lib/firmware (also /lib/firmware/updates and the kernel's firmware search path), may decompress it, and returns a `struct firmware` with data and size. The driver must call `release_firmware()`. Because it reads from the root filesystem, drivers that are built in or probe early may need the firmware in the initramfs. Network switch ASICs and SmartNICs carry megabytes of firmware, and the firmware version is part of what a network operating system has to track.",
      "**Placement.** Where the MAC and PHY live varies. A PCIe NIC usually contains both plus an internal MDIO bus. An SoC has the MAC on-chip and an external PHY described in the device tree (`phy-handle`, `phy-mode = \"rgmii-id\"`). A switch ASIC has many MACs and connects to PHYs or directly to optical modules (SFP), whose own management uses I2C.",
    ],
    experiments: [
      "Build the read frame for PHY address 3, register 2 (PHYID1). Predict the bits before running.",
      "Decode BMSR = 0x7949 (link bit clear). Which line changes?",
      "Change the BMCR write to 0x8000 (software reset). Which field of the frame changes?",
    ],
    debug: {
      brief: "A driver reports the link as down, although the cable is plugged in and traffic flows. The link dropped briefly a minute ago. Run the model.",
      code: `#include <stdio.h>

// MODEL: BMSR bit 2 (link status) latches low. The link dropped briefly
// earlier and is up again now.
int latched_down = 1;
int link_now = 1;

int read_bmsr(void) {
    int link = latched_down ? 0 : link_now;
    latched_down = 0;              // reading clears the latch
    return 0x7949 | (link << 2);   // example value, link bit inserted
}

int main(void) {
    int bmsr = read_bmsr();
    printf("BMSR 0x%04x: link %s\\n", bmsr, (bmsr & 4) ? "up" : "down");
    return 0;
}
`,
      hint: "Read about BMSR bit 2 above: what does \"latching low\" mean for the first read?",
      rootCause: "BMSR's link-status bit latches low after an outage and keeps reading 0 until it has been read once. The driver reads BMSR a single time, gets the latched 0, and reports \"down\" although the link is up now.",
      fix: "Read BMSR twice and use the second value for the current link state (the first tells you a drop happened). In kernel code, use phylib's genphy_update_link() / genphy_read_status().",
    },
    quiz: [
      { q: "Which block negotiates 1000 Mb/s full duplex with the link partner?", options: ["The MAC", "The PHY", "The MDIO bus", "The driver's NAPI poll"], answer: 1, explain: "Auto-negotiation is a PHY function; the MAC is configured to match the result." },
      { q: "In a clause-22 MDIO frame, how many bits select the PHY register?", options: ["3", "5", "8", "16"], answer: 1, explain: "5 bits: 32 registers per PHY. Clause 45 adds device and 16-bit register addresses." },
      { q: "BMSR = 0x796d. Is bit 2 (link status) set?", options: ["Yes", "No"], answer: 0, explain: "0x6d = 0110 1101; bit 2 is 1." },
      { q: "Where does request_firmware() normally find its file?", options: ["In the device's BAR", "Under /lib/firmware on the root filesystem (or initramfs)", "In /proc", "On the network"], answer: 1, explain: "The firmware loader reads files from the firmware search path, typically /lib/firmware." },
    ],
    practical: { task: "Which standard PHY register number (decimal) holds the basic mode status (BMSR), including the link bit?", accept: ['1', 'register 1', 'reg 1', '0x1', '0x01'], hint: "BMCR is 0.", explain: "Register 1, BMSR. Bit 2 is link status (latching low), bit 5 auto-negotiation complete." },
  }),

  /* ------------------------------------------------------------------ 13 */
  L({
    id: 'm14-ethtool', title: 'ethtool', level: 'intermediate',
    summary: "ethtool is the standard tool and kernel interface for querying and configuring network drivers: driver info, link settings, rings, offloads, statistics.",
    prerequisites: ['m14-rings', 'm14-phy'],
    intro: [
      "**ethtool** asks a network driver about itself and changes driver-level settings that `ip` does not cover: driver name and firmware version (`-i`), link speed and auto-negotiation (no option, or `-s` to set), ring sizes (`-g`/`-G`), **offload** features (`-k`/`-K`), driver statistics (`-S`), interrupt coalescing (`-c`/`-C`), queue/channel counts (`-l`/`-L`) and more. **Each query ends up in a callback of the driver's ethtool_ops table** (`struct ethtool_ops`). A driver that lacks the callback answers EOPNOTSUPP.",
      "Captured on the course VM (ethtool 6.7, normal user), `ethtool -i enp1s0`:\n`driver: virtio_net`\n`version: 1.0.0`\n`firmware-version: `\n`bus-info: 0000:01:00.0`\n`supports-statistics: yes`\n`supports-test: no`\n`supports-eeprom-access: no`\n`supports-register-dump: no`\n`supports-priv-flags: no`\nThe bus-info is the PCI address decoded in lesson m14-pci. The empty firmware version reflects an emulated device with no firmware.",
      "`ethtool enp1s0` (link settings) printed `netlink error: Operation not permitted` first, then `Speed: Unknown!`, `Duplex: Unknown! (255)`, `Auto-negotiation: off`, `Port: Other` and `Link detected: yes`. The error line comes from one of the queries ethtool makes that requires the **CAP_NET_ADMIN** capability (most likely Wake-on-LAN settings), which a normal user does not have. A virtual NIC has no real speed, hence \"Unknown!\". `ethtool -S enp1s0` printed virtio-specific counters such as `rx_drops: 0`, `rx_kicks: 7403` and `tx_kicks: 270753735` at the time of capture: **each driver chooses its own statistic names**.",
      "There are two kernel interfaces. The original is an ioctl with the request SIOCETHTOOL, `ioctl(fd, SIOCETHTOOL, &ifr)` on any socket, with a command number (`ETHTOOL_GDRVINFO`, `ETHTOOL_GLINK`, `ETHTOOL_GRINGPARAM`…) in the structure `ifr.ifr_data` points to. Since Linux 5.6 there is also an **ethtool netlink** family, which the ethtool program tries first. **Queries are allowed for everyone; changes require CAP_NET_ADMIN.** The program below uses the ioctl interface on the loopback device.",
    ],
    terms: [
      { term: 'ethtool', meaning: 'The user-space tool for querying and configuring network drivers.' },
      { term: 'ethtool_ops', meaning: 'The driver\'s table of callbacks (get_drvinfo, get_link, get_ringparam, get_ethtool_stats…).' },
      { term: 'SIOCETHTOOL', meaning: 'The ioctl request that carries ethtool commands to the kernel.' },
      { term: 'ethtool netlink', meaning: 'The newer, message-based kernel interface for the same operations (Linux 5.6+).' },
      { term: 'Offload', meaning: 'Work done by the NIC instead of the CPU, such as checksums or TCP segmentation (TSO).' },
      { term: 'CAP_NET_ADMIN', meaning: 'The Linux capability required to change network configuration.' },
      { term: 'EOPNOTSUPP', meaning: '"Operation not supported": the driver does not implement that ethtool callback.' },
    ],
    program: { realOnly: true, note: 'REAL: sends ethtool ioctls to the loopback interface. On the course VM as a normal user it printed "GDRVINFO: Operation not supported", "GLINK: link up", "GRINGPARAM: Operation not supported" and "SSG: Operation not permitted". Loopback has no ring and no parent device, and changing settings needs CAP_NET_ADMIN. The sandbox should print the same; if it runs with more privileges, the last line may differ.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <unistd.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <net/if.h>
#include <linux/ethtool.h>
#include <linux/sockios.h>

// REAL program: the classic ethtool ioctl interface (SIOCETHTOOL).
// Each request carries a command number; the kernel calls the matching
// ethtool_ops callback of the interface's driver, if it has one.
static int fd;
static struct ifreq ifr;

static int ethtool(void *cmd) {
    ifr.ifr_data = cmd;
    return ioctl(fd, SIOCETHTOOL, &ifr);
}

int main(void) {
    fd = socket(AF_INET, SOCK_DGRAM, 0);
    strncpy(ifr.ifr_name, "lo", IFNAMSIZ - 1);       // loopback exists everywhere

    struct ethtool_drvinfo di = { .cmd = ETHTOOL_GDRVINFO };
    if (ethtool(&di) == 0) printf("GDRVINFO: driver %s\\n", di.driver);
    else printf("GDRVINFO: %s\\n", strerror(errno));

    struct ethtool_value link = { .cmd = ETHTOOL_GLINK };
    if (ethtool(&link) == 0) printf("GLINK: link %s\\n", link.data ? "up" : "down");
    else printf("GLINK: %s\\n", strerror(errno));

    struct ethtool_ringparam ring = { .cmd = ETHTOOL_GRINGPARAM };
    if (ethtool(&ring) == 0) printf("GRINGPARAM: rx %u tx %u\\n", ring.rx_pending, ring.tx_pending);
    else printf("GRINGPARAM: %s\\n", strerror(errno));

    struct ethtool_value sg = { .cmd = ETHTOOL_SSG, .data = 0 };   // try to turn off scatter-gather
    if (ethtool(&sg) == 0) printf("SSG: changed\\n");
    else printf("SSG: %s\\n", strerror(errno));

    close(fd);
    return 0;
}
` },
    internals: [
      "**Dispatch.** Inside the kernel, `dev_ethtool()` copies the command number from user space, checks permission (set commands need CAP_NET_ADMIN in the network namespace's user namespace), and dispatches. ETHTOOL_GLINK calls `ops->get_link()` (many drivers use the generic `ethtool_op_get_link()`, which reports the carrier state), ETHTOOL_GRINGPARAM calls `ops->get_ringparam()`, and so on. A missing callback gives -EOPNOTSUPP. For GDRVINFO the core can fall back to the parent device's driver name. That is why a PCI NIC always answers, and loopback, which has neither the callback nor a parent device, does not.",
      "**Features.** The core handles feature flags (`ethtool -k`) from `netdev->features`; the driver declares what it can do in `hw_features`. Captured from `ethtool -k enp1s0`: `rx-checksumming: on [fixed]`, `tx-checksumming: on`, `scatter-gather: on`, `tcp-segmentation-offload: on`, `generic-receive-offload: on`, `large-receive-offload: off [fixed]`. \"[fixed]\" means the driver does not allow changing it.",
      "**Statistics.** `ethtool -S` calls `get_sset_count()` for the number of counters, `get_strings()` for their names and `get_ethtool_stats()` for the values. The names are not standardized across drivers (rx_missed_errors, rx_no_buffer_count, rx_drops…), so monitoring tools map them per driver. Standard counters live in `ip -s link` and, on new kernels, in the netlink \"standard stats\" groups.",
      "**Rings and channels.** These settings map directly onto the structures of lesson m14-rings. `-G rx N` asks the driver to rebuild its RX rings with N descriptors (usually by stopping the interface briefly). `-L combined N` changes the number of queue pairs. `-c`/`-C` adjust interrupt moderation. `ethtool -g enp1s0` on the VM reported 256 RX and 256 TX descriptors, both as maximum and current.",
    ],
    experiments: [
      "Change the interface name in the program to \"eth0\", or to a name that does not exist. Which error do you get, and from which layer?",
      "Add ETHTOOL_GTSO and ETHTOOL_GTXCSUM queries (struct ethtool_value) and print the results for lo.",
      "On a Linux machine run `ethtool -i`, `ethtool -g`, `ethtool -k` and `ethtool -S` on your real NIC and match each to an ethtool_ops callback.",
    ],
    debug: {
      brief: "A link checker gets \"No such device\" for every query. Run it.",
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <unistd.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <net/if.h>
#include <linux/ethtool.h>
#include <linux/sockios.h>

int main(void) {
    int fd = socket(AF_INET, SOCK_DGRAM, 0);
    struct ifreq ifr;
    memset(&ifr, 0, sizeof ifr);
    struct ethtool_value link = { .cmd = ETHTOOL_GLINK };
    ifr.ifr_data = (void *)&link;
    if (ioctl(fd, SIOCETHTOOL, &ifr) != 0) {
        printf("link query failed: %s\\n", strerror(errno));
    } else {
        printf("link %u\\n", link.data);
    }
    close(fd);
    return 0;
}
`,
      realOnly: true,
      hint: "Which interface is the ioctl about?",
      rootCause: "ifr.ifr_name is left empty (memset to zero), so the kernel cannot find a network device with that name and returns ENODEV (\"No such device\") before any driver code runs.",
      fix: "Copy the interface name into ifr.ifr_name (bounded by IFNAMSIZ) before each SIOCETHTOOL ioctl, as the main program does with \"lo\".",
    },
    quiz: [
      { q: "Which ethtool option shows a NIC's RX/TX ring sizes?", options: ["-i", "-g", "-k", "-S"], answer: 1, explain: "-g shows ring parameters, -G changes them." },
      { q: "A query returns EOPNOTSUPP. What does that usually mean?", options: ["You need root", "The driver does not implement that ethtool callback", "The cable is unplugged", "The interface is down"], answer: 1, explain: "Missing callbacks give \"Operation not supported\". Permission problems give EPERM." },
      { q: "Why did `ethtool enp1s0` print a netlink error as a normal user but still show the link settings?", options: ["The NIC is broken", "One of its several queries needs CAP_NET_ADMIN; the others are allowed for everyone", "ethtool is not installed correctly", "Netlink is disabled"], answer: 1, explain: "Reading most settings is unprivileged. Queries that could reveal sensitive data, and all changes, require CAP_NET_ADMIN." },
    ],
    practical: { task: "Which ethtool option prints the driver name, version, firmware version and bus address of an interface?", accept: ['-i', '--driver', 'ethtool -i'], hint: "i for info.", explain: "ethtool -i <iface>. On the course VM it printed driver virtio_net and bus-info 0000:01:00.0." },
  }),

  /* ------------------------------------------------------------------ 14 */
  L({
    id: 'm14-lowspeed', title: 'GPIO, I2C, SPI and UART', level: 'intermediate',
    summary: "Simple buses connect sensors, EEPROMs, optical modules, fans and consoles. How each one puts bits on the wire, and how Linux drivers use them.",
    prerequisites: ['m14-platform', 'm1-shifts'],
    intro: [
      "Not every device needs PCIe. Temperature sensors, power controllers, EEPROMs holding a board's serial number, the management interface of SFP optical modules, LEDs and reset lines use simple, slow buses with few wires. Every network switch and server board is full of them, and their drivers are among the most common drivers you will write.",
      "**GPIO** (general-purpose input/output) is the simplest: one pin. Software sets it high or low or reads its level, often with an interrupt on a change. **UART** is an asynchronous serial port: one wire per direction, no clock, and both ends agree on a **baud rate** in advance. It is the console of almost every embedded system, `/dev/ttyS0`. **I2C** is a two-wire bus (SCL clock, SDA data) shared by many devices, each with a 7-bit address, typically at 100 or 400 kHz. **SPI** uses a clock, two data lines (MOSI, MISO) and a chip-select line (CS) per device, and runs much faster, often tens of MHz.",
      "I2C's two lines are **open-drain**: a device can only pull a line low. Each transaction is framed by **START / STOP** conditions, and every byte is answered with an **ACK / NACK** bit. In Linux each bus has a controller driver (the adapter or master, for example the PC's SMBus controller) and device drivers for the chips on the bus. Captured on the course VM: `/sys/bus/i2c/devices/i2c-0` exists, its name is `SMBus I801 adapter at 0000:00:1f.3`, and that PCI device is bound to the `i801_smbus` driver. `/sys/bus/spi/devices` and `/sys/bus/gpio/devices` are empty. **SMBus** is a stricter subset of I2C used on PC motherboards.",
      "The lab draws the waveforms of an I2C register write, an SPI byte exchange and a UART character, bit time by bit time. The program prints the same framing as bit strings: a model of what the controller puts on the wire, not real pin control.",
    ],
    terms: [
      { term: 'GPIO', meaning: 'A general-purpose digital pin that software can drive or read.' },
      { term: 'UART', meaning: 'Universal asynchronous receiver/transmitter: serial port with start/stop bits and no clock line.' },
      { term: 'Baud rate', meaning: 'The bit rate of a UART link, agreed in advance, e.g. 115200 bit/s.' },
      { term: 'I2C (SCL, SDA)', meaning: 'Two-wire shared bus with open-drain lines, 7-bit addresses and ACK bits.' },
      { term: 'SMBus', meaning: 'A subset of I2C with stricter timing and defined transactions, used on PC boards.' },
      { term: 'SPI (SCLK, MOSI, MISO, CS)', meaning: 'Four-wire full-duplex bus. A chip-select line chooses the device.' },
      { term: 'Open-drain', meaning: 'An output that can only pull a line low; a resistor pulls it high. Lets several devices share a wire safely.' },
      { term: 'ACK / NACK', meaning: 'In I2C, the receiver pulls SDA low in the ninth clock to acknowledge a byte. Leaving it high is a NACK.' },
      { term: 'START / STOP', meaning: 'I2C conditions: SDA falling or rising while SCL is high, marking the start and end of a transaction.' },
    ],
    lab: { id: 'm14-serial', caption: 'Choose I2C, SPI or UART and the bytes to send, then step bit time by bit time. Watch START/STOP and ACK on I2C, simultaneous MOSI and MISO bits on SPI, and the start bit, LSB-first data and stop bit on a UART.' },
    program: { note: 'Runs in the simulator. A MODEL that prints the bit sequences a controller would send: UART 8N1 frames, I2C address bytes for a write and a read, and a GPIO data register. Nothing drives real pins.', code: `#include <stdio.h>

// How bytes become bits on three low-speed buses (a MODEL: it prints the
// bit sequence a controller would put on the wire, it drives no pins).

// UART 8N1: start bit 0, 8 data bits LSB first, stop bit 1
void uart_frame(int c) {
    printf("UART '%c' 0x%02x: ", c, c);
    putchar('0');                               // start
    putchar(' ');
    for (int i = 0; i < 8; i++) {
        putchar(((c >> i) & 1) ? '1' : '0');    // LSB first
    }
    putchar(' ');
    putchar('1');                               // stop
    putchar('\\n');
}

// I2C: first byte after START = 7-bit address, then R/W bit (0 write, 1 read), MSB first
void i2c_addr_byte(int addr, int read) {
    int b = (addr << 1) | read;
    printf("I2C addr 0x%02x %s -> byte 0x%02x: ", addr, read ? "read " : "write", b);
    for (int i = 7; i >= 0; i--) {
        putchar(((b >> i) & 1) ? '1' : '0');
    }
    printf(" + ACK\\n");
}

// GPIO: one bit of a (modelled) data register is one pin
int gpio_set(int reg, int pin, int value) {
    if (value) return reg | (1 << pin);
    return reg & ~(1 << pin);
}

int main(void) {
    uart_frame('A');
    uart_frame('K');
    i2c_addr_byte(0x50, 0);      // e.g. an EEPROM at address 0x50
    i2c_addr_byte(0x50, 1);
    int gpio = 0;
    gpio = gpio_set(gpio, 3, 1);
    gpio = gpio_set(gpio, 5, 1);
    gpio = gpio_set(gpio, 3, 0);
    printf("GPIO data register 0x%02x: pin 5 high, pin 3 low\\n", gpio);
    // bit times: 10 bits per character at 115200 bit/s
    printf("UART at 115200 bit/s: %d characters per second at most\\n", 115200 / 10);
    return 0;
}
` },
    internals: [
      "**I2C driver.** A client driver skeleton (Linux 6.x API, listing; not runnable here). Since Linux 6.3 probe takes only the client:\n`static int mysensor_probe(struct i2c_client *client) {`\n`    int v = i2c_smbus_read_byte_data(client, 0x00);   /* START, addr+W, reg, rSTART, addr+R, data, NACK, STOP */`\n`    if (v < 0) return v;`\n`    return 0;`\n`}`\n`static const struct of_device_id mysensor_of[] = { { .compatible = \"vendor,mysensor\" }, { } };`\n`static struct i2c_driver mysensor_driver = { .driver = { .name = \"mysensor\", .of_match_table = mysensor_of }, .probe = mysensor_probe };`\n`module_i2c_driver(mysensor_driver);`",
      "**I2C on the wire.** Both lines are open-drain with pull-ups. A device that holds SCL low can slow the controller down (**clock stretching**), and two controllers can arbitrate. Every byte is followed by an ACK bit from the receiver. A NACK after the address means no device answered (Linux returns -ENXIO or -EREMOTEIO depending on the controller driver). Reading a register is usually a write of the register number, then a **repeated START** and a read, with no STOP in between. `i2cdetect`, `i2cget` and `i2cset` from i2c-tools do this from user space through `/dev/i2c-N` (root by default).",
      "**SPI on the wire.** There is no addressing and no acknowledgement. The chip-select line picks the device, and the controller simply clocks bits out on MOSI while clocking bits in on MISO. The clock polarity and phase (CPOL, CPHA: modes 0–3) must match the device's datasheet. Linux SPI drivers (`struct spi_driver`, probe(struct spi_device *spi)) build `struct spi_transfer`s and submit them with `spi_sync()`, or use helpers such as `spi_write_then_read()`. Flash chips, displays and many ADCs use SPI for its speed.",
      "**UART on the wire.** 8N1 means 8 data bits, no parity, 1 stop bit, so each byte costs 10 bit times: at 115200 bit/s, at most 11520 characters per second. The receiver resynchronises on every start bit and samples in the middle of each bit, so the two clocks may differ slightly (a few percent) before errors appear. Linux serial drivers plug into serial_core and appear as /dev/ttyS*, /dev/ttyAMA* or /dev/ttyUSB*. The 16550-compatible UART at I/O ports 0x3f8 is the classic PC COM1.",
      "**GPIO consumers.** They use descriptors: `struct gpio_desc *reset = devm_gpiod_get(dev, \"reset\", GPIOD_OUT_HIGH); gpiod_set_value_cansleep(reset, 0);` The device tree says which pin is the \"reset\" line and whether it is active-low, so the driver writes logical values. The old global GPIO numbers and /sys/class/gpio export interface are deprecated; user space should use the character device /dev/gpiochipN (libgpiod).",
    ],
    experiments: [
      "Print the UART frame for '\\n' (0x0a). Where does the single 1 data bit appear, and why is it not on the left?",
      "Compute the I2C address bytes for a device at 0x68 (a common real-time clock address) for write and read.",
      "In the lab, choose SPI with MOSI 0x9f (a common \"read JEDEC ID\" command for SPI flash) and MISO 0xff. Step through: what does the controller receive while it sends the command?",
    ],
    debug: {
      brief: "An EEPROM driver gets NACK on every access. The datasheet says \"device address 0xA0 (write), 0xA1 (read)\". Run the model.",
      code: `#include <stdio.h>

// MODEL: the datasheet says "device address 0xA0 (write), 0xA1 (read)".
// The driver passes 0xA0 where a 7-bit address is expected.
int main(void) {
    int addr = 0xa0;                    // bug: this is already the shifted byte
    int byte = ((addr << 1) | 0) & 0xff; // what the controller puts on the wire
    printf("address byte on the wire: 0x%02x -> targets 7-bit address 0x%02x\\n", byte, byte >> 1);
    printf("EEPROM at 0x50 sees no match: NACK, -ENXIO / -EREMOTEIO\\n");
    return 0;
}
`,
      hint: "Is 0xA0 a 7-bit address or already the byte that goes on the wire?",
      rootCause: "Datasheets often give the 8-bit form: the 7-bit address already shifted left with the R/W bit appended. 0xA0 is 0x50 << 1. Linux and most controllers expect the 7-bit address 0x50 and do the shift themselves, so passing 0xA0 sends (0xA0 << 1) & 0xFF = 0x40, which addresses device 0x20. No device answers there, so every transfer is NACKed.",
      fix: "Use the 7-bit address 0x50 in the device tree (reg = <0x50>) or in i2c_new_client_device(); i2cdetect also shows 7-bit addresses.",
    },
    quiz: [
      { q: "How many bit times does one UART 8N1 character take?", options: ["8", "9", "10", "11"], answer: 2, explain: "1 start + 8 data + 1 stop = 10." },
      { q: "In I2C, what does the target do in the ninth clock of a byte it received correctly?", options: ["Drives SDA high", "Pulls SDA low (ACK)", "Stops the clock", "Nothing"], answer: 1, explain: "ACK is SDA low during the ninth clock; a high level there is a NACK." },
      { q: "Which bus has no addressing at all and selects devices with a separate wire each?", options: ["I2C", "SPI", "MDIO", "SMBus"], answer: 1, explain: "SPI uses one chip-select line per device." },
      { q: "A UART sends 0x41 ('A'). Which data bit is sent first?", options: ["Bit 7 (0)", "Bit 0 (1)", "The parity bit", "The stop bit"], answer: 1, explain: "UART is LSB first: bit 0 of 0x41 is 1. I2C and (usually) SPI are MSB first." },
    ],
    practical: { task: "An I2C device has the 7-bit address 0x50. Which byte (in hex) goes on the wire to start a read from it?", accept: ['0xa1', 'a1', '161'], hint: "(address << 1) | 1.", explain: "(0x50 << 1) | 1 = 0xA1. For a write it is 0xA0." },
  }),
];
