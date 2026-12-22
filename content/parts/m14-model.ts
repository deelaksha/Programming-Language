import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 14, status: 'ready' });

// m14-model split into 2 one-idea lessons: module versus driver, and the device model.
// Programs are user-space MODELS (kernel code cannot be built or loaded here). sysfs facts were read as a
// normal user on the course VM (QEMU/KVM guest, Ubuntu 24.04, Linux 7.0.0-43-generic); kernel struct
// fields and function names were checked in that kernel's headers (/lib/modules/7.0.0-43-generic/build/include:
// linux/device.h, linux/device/bus.h, linux/device/driver.h, linux/device/class.h, linux/kobject.h, linux/pci.h).
export const parts: Lesson[] = [
  L({
    id: 'm14-model.1', title: 'Module versus driver',
    summary: 'A driver is code that operates one kind of hardware. A module is a loadable file of kernel code. One module can hold zero, one or many drivers, and a driver can be built in instead.',
    prerequisites: ['m3-struct', 'm3-functions'],
    intro: [
      'A **device driver** is the kernel code that operates one kind of hardware: which registers start it, how it reports that data arrived, how to stop it. Applications never touch a network card directly. They call `read()`, `write()` or `send()`, and the kernel hands the request to the right driver.',
      'A **kernel module (.ko)**, "kernel object", is a different thing: a file of kernel code that can be added to the running kernel and taken out again. The commands **modprobe / rmmod** load it and remove it, and **lsmod** lists what is loaded. Distributions build most drivers as modules, so one kernel supports thousands of devices without loading code for all of them. **Driver says what the code does; module says how it is packaged.**',
      'The two do not match one to one. A module can contain **no driver** (the `overlay` filesystem), **one** (`i2c_i801`, the Intel SMBus driver) or **several** (`parport_pc` registers a PCI driver and a platform driver). A driver can also be **built-in**: linked into the kernel image, always present, never loaded or unloaded. On the course VM `ata_piix` is built in. The program below is a small table of these four cases as /sys/module showed them.',
    ],
    terms: [
      { term: 'Device driver', meaning: 'Kernel code that operates one kind of hardware and offers it to the system through a standard interface.' },
      { term: 'Kernel module (.ko)', meaning: 'A loadable file of kernel code. modprobe loads it with its dependencies; rmmod removes it.' },
      { term: 'Built-in', meaning: 'Linked into the kernel image: always present, cannot be unloaded.' },
      { term: 'modprobe / rmmod', meaning: 'Load a module (resolving its dependencies) / remove a loaded module.' },
      { term: 'lsmod', meaning: 'Lists the loaded modules, read from /proc/modules. Built-in code never appears.' },
    ],
    program: { code: `#include <stdio.h>

// MODEL: four pieces of kernel code, described the way /sys/module showed them on
// the course VM (Linux 7.0). "Module" = how the code is packaged; "drivers" = what it does.
struct code { const char *name; int is_module; int drivers; const char *what; };
struct code k[4] = {
    {"overlay",    1, 0, "a filesystem"},
    {"parport_pc", 1, 2, "PC parallel port (a pci and a platform driver)"},
    {"i2c_i801",   1, 1, "Intel SMBus controller"},
    {"ata_piix",   0, 1, "Intel IDE/SATA controller"},
};

int main(void) {
    for (int i = 0; i < 4; i++) {
        printf("%-10s %-9s %d driver(s): %s\\n", k[i].name,
               k[i].is_module ? "module" : "built-in", k[i].drivers, k[i].what);
    }
    int modules = 0, drivers = 0;
    for (int i = 0; i < 4; i++) { modules += k[i].is_module; drivers += k[i].drivers; }
    printf("%d modules, %d drivers\\n", modules, drivers);
    return 0;
}
`, note: 'A MODEL: a table, not kernel code. The values were read from /sys/module on the course VM: /sys/module/parport_pc/drivers lists pci:parport_pc and platform:parport_pc, /sys/module/overlay has no drivers directory, and ata_piix has no initstate file because it is built in. Watch the totals: 3 modules but 4 drivers, so counting one never tells you the other.' },
    internals: [
      '**Configure.** When the kernel is configured, each driver is set to `=y` (built in) or `=m` (module) in the kernel\'s .config. The driver\'s code is the same either way.',
      '**Boot.** A driver that must work before the root filesystem is mounted, such as the disk controller holding it, is either built in or placed in the initramfs: a small file system the boot loader loads together with the kernel.',
      '**Record.** `/sys/module/<name>/` exists for every loaded module, and also for built-in code that has parameters, a version or drivers. Loaded modules have an `initstate` file (it reads `live`) and a `refcnt`; built-in entries do not. A `drivers/` subdirectory, when present, lists the drivers the code registered as `<bus>:<driver>`, for example `pci:i801_smbus` under i2c_i801.',
      '**List.** `lsmod` reads `/proc/modules`, which holds loaded modules only. On the course VM `virtio_net` drives the network card but is absent from lsmod. It is listed in `/lib/modules/7.0.0-43-generic/modules.builtin`, the file that records what was built in. `/sys/module/virtio_net/` still exists (it holds `parameters` and `uevent`) because built-in code with parameters gets an entry. `modinfo virtio_net` reports its filename as `(builtin)`.',
    ],
    experiments: [
      'Example 1: `overlay` is a module with 0 drivers. It adds the overlay filesystem that Docker uses and drives no hardware. Loading it with modprobe creates no entry under any /sys/bus/*/drivers directory.',
      'Example 2: `parport_pc` is one module with two drivers. Loading it registers a PCI driver (for parallel-port cards) and a platform driver (for the built-in port). Both are listed in /sys/module/parport_pc/drivers.',
      'Example 3: `ata_piix` is a driver that is not a module. `rmmod ata_piix` cannot remove it and lsmod never shows it. Yet `/sys/bus/pci/drivers/ata_piix` exists, because the driver registered itself at boot.',
      'Set ata_piix\'s is_module to 1 in the program. What do the totals become? Which real file would have to change for that to be true on a real system?',
    ],
    debug: {
      brief: 'A setup script reports the network driver "missing" and starts installing a driver package, although the network card works and is bound to virtio_net. Run the model of its check.',
      code: `#include <stdio.h>
#include <string.h>

// MODEL: a setup script decides whether the network driver is present by searching
// the names lsmod printed. lsmod lists loaded modules (from /proc/modules) only.
const char *lsmod[4] = {"overlay", "i2c_i801", "virtio_gpu", "virtio_rng"};

int main(void) {
    const char *want = "virtio_net";        // the NIC works, bound to virtio_net
    int found = 0;
    for (int i = 0; i < 4; i++)
        if (strcmp(lsmod[i], want) == 0) found = 1;
    if (found)
        printf("%s present\\n", want);
    else
        printf("%s missing: installing a driver package...\\n", want);
    return 0;
}
`,
      hint: 'Can a driver be present without being a loaded module?',
      rootCause: 'The script equates "driver present" with "module loaded". On this kernel virtio_net is built in, so it never appears in lsmod (/proc/modules) although it is running and bound to the card. The check confuses packaging (module) with function (driver).',
      fix: 'Ask about the driver, not the module: check that /sys/bus/virtio/drivers/virtio_net exists (or that the device\'s driver link points to it), or consult both lsmod and modules.builtin.',
    },
    quiz: [
      { q: 'Which statement is true?', options: ['A driver can be built into the kernel image or built as a module', 'Every module is a driver', 'Every driver must be a module', 'Modules run in user space'], answer: 0, explain: 'Driver describes what the code does; module describes how it is packaged. Module code runs in the kernel, like built-in code.' },
      { q: 'How many drivers can one kernel module contain?', options: ['Zero, one or many', 'Exactly one', 'At least one', 'At most one'], answer: 0, explain: 'overlay has none, i2c_i801 one, parport_pc two.' },
      { q: 'A driver is listed in modules.builtin. What does lsmod show for it?', options: ['Nothing: lsmod lists loaded modules only', 'Its name with size 0', 'Its name marked "builtin"', 'An error'], answer: 0, explain: 'lsmod reads /proc/modules, which has no entries for built-in code.' },
      { q: 'What does rmmod do to a built-in driver?', options: ['It cannot remove it: built-in code is part of the kernel image', 'It unloads it until the next boot', 'It unbinds it from all devices and unloads it', 'It deletes it from modules.builtin'], answer: 0, explain: 'Only modules can be unloaded; rmmod fails for built-in code.' },
    ],
    practical: { task: 'Which command lists the currently loaded kernel modules? Type it.', accept: ['lsmod', 'cat /proc/modules'], hint: 'ls + mod', explain: 'lsmod formats /proc/modules. Built-in drivers never appear in it.' },
  }),

  L({
    id: 'm14-model.2', title: 'Device model',
    summary: 'The device model links buses, devices, drivers and classes. The bus\'s match function pairs a device with a driver, probe binds them, and sysfs shows the result.',
    prerequisites: ['m14-model.1'],
    intro: [
      'Linux handles thousands of drivers the same way through the **device model**. A **bus** (PCI, USB, I2C, platform, virtio…) finds devices and knows how to compare a device with a driver. A **device** (`struct device`) is one piece of hardware the kernel knows about. A **driver** (`struct device_driver`) has `probe` and `remove` callbacks, and usually an **ID table** listing the devices it supports. A **class** groups devices by what they do for the user, such as `net` or `block`, whatever bus they sit on.',
      'When a device and a driver on the same bus **match**, the core calls the driver\'s probe callback. If probe returns 0, the device is **bound** to that driver. One device has at most one driver at a time. Matching runs in both directions: a new driver is tried against every unbound device on its bus, and a new device is tried against every registered driver. **Load order does not matter: whichever arrives second triggers the match.**',
      'Each of these objects contains a **kobject**: a small structure with a name, a parent and a reference count. Every kobject appears as a directory in **sysfs (/sys)**, so a normal user can browse the device model. The program below is a user-space model of one bus: arrays stand in for its device and driver lists, and `bus_match()` plays the bus\'s match function.',
    ],
    terms: [
      { term: 'Device model', meaning: 'The kernel framework of buses, devices, drivers and classes. It handles matching, probing, power management and sysfs.' },
      { term: 'Bus', meaning: 'A type of connection (PCI, USB, I2C, platform) with its own way to find devices and match drivers.' },
      { term: 'Class', meaning: 'Devices grouped by function (net, block, input), whatever their bus: /sys/class/<name>.' },
      { term: 'Probe', meaning: 'The driver callback that takes control of a matched device. Returning 0 means success.' },
      { term: 'Bound', meaning: 'A device whose driver probed successfully. One device has at most one driver at a time.' },
      { term: 'kobject', meaning: 'The structure inside every device, driver and bus that gives it a name, a parent, a reference count and a sysfs directory.' },
      { term: 'sysfs (/sys)', meaning: 'A virtual filesystem that shows the device model: buses, devices, drivers, classes and their attributes.' },
      { term: 'ID table', meaning: 'A driver\'s list of the devices it supports, such as PCI vendor:device pairs.' },
    ],
    lab: { id: 'm14-bind', caption: 'Choose one of the captured devices (virtio-net, ICH9 SMBus) or an example, then step through enumeration, the uevent, module loading, ID-table matching, probe and binding. Try the device that no driver claims, and the "then unbind" option.' },
    program: { code: `#include <stdio.h>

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
`, note: 'A MODEL, not kernel code: arrays stand in for the bus\'s device and driver lists. Step into register_driver() and add_device() and watch both directions of matching: a new driver is tried against unbound devices, and a new device against registered drivers. Device 1234:abcd matches no driver and stays unbound; 8086:100e waits until e1000 registers last.' },
    internals: [
      '**Register.** `driver_register()` walks the bus\'s unbound devices; `device_add()` walks its registered drivers. Each device-driver pair goes to the bus to compare.',
      '**Match.** In Linux 7.0 (include/linux/device/bus.h) a `struct bus_type` has, among others, `int (*match)(struct device *dev, const struct device_driver *drv)`, `probe`, `remove` and `uevent` callbacks. match returns a positive value for a match and 0 otherwise. PCI\'s match compares the device\'s vendor, device, subsystem and class codes with each entry of the driver\'s `id_table`. The driver core does not know those details: it only asks the bus, then calls probe.',
      '**Link.** `struct device` (include/linux/device.h) embeds `struct kobject kobj` and points to its `parent`, its `bus`, its bound `driver` and its `class`. `struct kobject` (include/linux/kobject.h) holds a name, a parent, a kset, a ktype and a `kref` reference count.',
      '**Show.** The parent pointers form a tree, and that tree is `/sys/devices`. The other directories are views into it made of symbolic links: `/sys/bus/<bus>/devices`, `/sys/bus/<bus>/drivers/<driver>` and `/sys/class/<class>`.',
      '**One card, four objects.** `readlink -f /sys/class/net/enp1s0` on the course VM gives `/sys/devices/pci0000:00/0000:00:02.0/0000:01:00.0/virtio1/net/enp1s0`. The PCI device 0000:01:00.0 (vendor 0x1af4, device 0x1041) is bound to the PCI driver `virtio-pci`, which creates a child device `virtio1` on the virtio bus. That device is bound to the virtio driver `virtio_net`, which registers the class `net` device enp1s0. The `driver` link of 0000:01:00.0 points to `../../../../bus/pci/drivers/virtio-pci`.',
    ],
    experiments: [
      'Example 1: register_driver(0) tries virtio-pci (vendor 0x1af4, any device) against the four unbound devices. Only 1af4:1041 has vendor 0x1af4, so it alone prints `virtio-pci: probe(1af4:1041) -> 0` and becomes bound.',
      'Example 2: add_device(0x1af4, 0x1042) arrives after two drivers are registered, so the new device is tried against both. virtio-pci matches because its ID entry uses ANY for the device ID; i801_smbus does not (wrong vendor). The match runs the other way, with the same result.',
      'Example 3: Device 8086:100e still shows `(no driver)` in the final list. Then register_driver(2) walks the unbound devices again, matches it, and the last line prints `e1000 device now bound to: e1000`. Load order does not decide the result: whichever comes second triggers the match.',
      'On any Linux machine run `ls -l /sys/bus/pci/devices/*/driver` and `ls /sys/class/net`. Pick one network interface and follow its `device` link back to the bus and driver.',
    ],
    debug: {
      brief: 'A new driver never binds to its device 1af4:1041, although the ID table seems to list it. Run the model.',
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
      hint: 'Look at what each array holds and compare it with the comment above them.',
      rootCause: 'The table stores the device ID in the vendor slot and the vendor ID in the device slot (0x1041 / 0x1af4), so the comparison never succeeds and probe() is never called. In real drivers the same thing happens with a hand-written struct pci_device_id initialiser in the wrong order; the device is simply left unbound and no error is printed.',
      fix: 'Store vendor first and device second. In kernel code use the PCI_DEVICE(vendor, device) macro, which names the fields (.vendor, .device, and PCI_ANY_ID for the subsystem IDs), and check the result in /sys/bus/pci/devices/<address>/driver.',
    },
    quiz: [
      { q: 'A PCI card is present at boot, but its driver module is loaded only later. What happens?', options: ['When the driver registers, the core tries it against unbound devices, matches the card and calls probe()', 'The card stays unbound until reboot', 'The kernel panics', 'udev must call probe() directly'], answer: 0, explain: 'driver_register() walks every unbound device on the bus, so the order of device and driver does not matter.' },
      { q: 'Which part of the kernel decides whether a PCI device and a PCI driver match?', options: ['The bus\'s match function, comparing IDs with the driver\'s id_table', 'The driver\'s probe()', 'udev', 'The BIOS'], answer: 0, explain: 'The driver core asks the bus to compare. Probe only runs after a match, and may still refuse the device.' },
      { q: 'What does /sys/class/net/enp1s0 contain on the course VM?', options: ['A symbolic link into the device tree under /sys/devices', 'The driver\'s code', 'A copy of the PCI configuration space only', 'The list of loaded modules'], answer: 0, explain: 'Class directories are views made of links; the real directory is where the device sits in /sys/devices.' },
      { q: 'What gives every device, driver and bus its own directory in sysfs?', options: ['The kobject embedded in it', 'The module it was loaded from', 'Its probe() callback', 'Its interrupt number'], answer: 0, explain: 'Each kobject has a name and a parent and appears as a sysfs directory in that place.' },
    ],
    practical: { task: 'In sysfs, each PCI device directory has a symlink pointing to the driver it is bound to. What is that entry called?', accept: ['driver', 'driver symlink'], hint: 'It links to /sys/bus/pci/drivers/…', explain: '/sys/bus/pci/devices/0000:01:00.0/driver → …/drivers/virtio-pci on the course VM. It disappears when the device is unbound.' },
  }),
];
