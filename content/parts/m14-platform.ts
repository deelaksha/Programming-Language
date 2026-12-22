import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 14, status: 'ready' });

// m14-platform split into two one-idea parts: Platform driver -> Device tree.
// Programs are user-space MODELS. Kernel behaviour quoted in prose was checked against Linux 6.12 source
// (drivers/base/platform.c, drivers/base/dd.c, drivers/of/base.c) and the Linux 7.0 headers.
export const parts: Lesson[] = [
  L({
    id: 'm14-platform.1', title: 'Platform driver: devices at fixed addresses',
    summary: "A platform device sits at a fixed address that no bus can enumerate. Its platform driver's probe() asks for its memory range and interrupt as numbered resources.",
    prerequisites: ['m14-probe'],
    intro: [
      "On a PC most devices sit behind PCI, which can be enumerated. A **system-on-chip** (SoC) in a phone, router, switch or Raspberry Pi is different. Its UARTs, I2C controllers, GPIO blocks and Ethernet controllers are wired at fixed addresses inside the chip, and there is nothing to ask what is there. Linux calls these **platform devices**, and the drivers for them **platform drivers**.",
      "Firmware describes each platform device, and the kernel turns that description into a list of **resources**: memory ranges (the device's registers) and interrupt numbers. **A platform driver's probe() does not search for its hardware.** It asks for \"memory resource 0\" and \"interrupt 0\" and gets them from that list.",
      "If a resource the driver needs is missing, the lookup fails and probe returns the error, like any other probe failure. `platform_get_irq()` returns a negative error code such as -ENXIO (-6), so check its result before using it.",
    ],
    terms: [
      { term: 'SoC', meaning: 'System on chip: CPU cores plus many peripherals in one chip.' },
      { term: 'Platform device', meaning: 'A device at a fixed address that no bus protocol can discover; described by firmware.' },
      { term: 'Platform driver', meaning: 'A driver for platform devices, registered with struct platform_driver.' },
      { term: 'Resource', meaning: 'A memory range or interrupt assigned to a device, numbered per type: memory 0, memory 1, IRQ 0…' },
      { term: '-ENXIO', meaning: 'Error -6, "no such device or address"; platform_get_irq() returns it when the interrupt does not exist.' },
    ],
    program: { code: `#include <stdio.h>

// MODEL of a platform device's resources and the lookups probe() makes.
enum { RES_MEM, RES_IRQ };
struct resource { int type; unsigned long start, end; };
struct platform_device { const char *name; int nres; struct resource res[2]; };

// Like platform_get_resource(): the index-th resource of that type, or NULL.
static const struct resource *get_resource(const struct platform_device *pd, int type, int index) {
    for (int i = 0; i < pd->nres; i++) {
        if (pd->res[i].type == type && index-- == 0) return &pd->res[i];
    }
    return NULL;
}

static int my_probe(const struct platform_device *pd) {
    const struct resource *mem = get_resource(pd, RES_MEM, 0);
    const struct resource *irq = get_resource(pd, RES_IRQ, 0);
    printf("probe %s\\n", pd->name);
    if (mem == NULL || irq == NULL) return -6;               // -ENXIO: no such resource
    printf("  MEM 0x%lx-0x%lx (%lu bytes), IRQ %lu\\n", mem->start, mem->end,
           mem->end - mem->start + 1, irq->start);
    return 0;
}

int main(void) {
    const struct platform_device uart = {"fe650000.serial", 2,
        {{RES_MEM, 0xfe650000, 0xfe6500ff}, {RES_IRQ, 41, 41}}};
    const struct platform_device gpio = {"ff000000.gpio", 1, {{RES_MEM, 0xff000000, 0xff000fff}, {0, 0, 0}}};
    printf("  -> %d\\n", my_probe(&uart));
    printf("  -> %d\\n", my_probe(&gpio));
    return 0;
}
`, note: 'A MODEL: each platform_device carries a small resource array, and get_resource() finds the index-th resource of a type, like platform_get_resource(). The UART has a memory range and an IRQ, so probe succeeds; the GPIO block has no IRQ resource, so probe returns -6 (-ENXIO).' },
    internals: [
      "**Write the probe.** A platform driver skeleton (listing, Linux 6.x API, not runnable here):\n`static int myuart_probe(struct platform_device *pdev) {`\n`    void __iomem *base = devm_platform_ioremap_resource(pdev, 0);`\n`    if (IS_ERR(base)) return PTR_ERR(base);`\n`    int irq = platform_get_irq(pdev, 0);`\n`    if (irq < 0) return irq;`\n`    return devm_request_irq(&pdev->dev, irq, myuart_irq, 0, dev_name(&pdev->dev), priv);`\n`}`\n`static struct platform_driver myuart_driver = { .probe = myuart_probe, .remove = myuart_remove, .driver = { .name = \"myuart\" } };`\n`module_platform_driver(myuart_driver);`\n`devm_platform_ioremap_resource()` gets memory resource 0, reserves it and maps it, and devres undoes both after remove. Since Linux 6.11 the platform `.remove` callback returns void.",
      "**Handle a missing resource.** `platform_get_irq()` (drivers/base/platform.c, Linux 6.12) calls platform_get_irq_optional(), which returns -ENXIO when the interrupt does not exist, and prints an \"IRQ index … not found\" error before returning it. A missing memory resource makes devm_platform_ioremap_resource() return an error pointer, which IS_ERR() detects.",
      "**Find them in sysfs.** Platform devices exist on PCs too, created from ACPI or by drivers themselves. On this course's build machine (a QEMU guest) `ls /sys/bus/platform/devices/` lists entries such as `serial8250`, `i8042`, `pcspkr` and `PNP0B00:00` (the real-time clock). Devices created from a device tree are named after their address and node name, such as `fe650000.serial`.",
    ],
    experiments: [
      "Example 1: the UART's memory resource runs from 0xfe650000 to 0xfe6500ff. Resources store the first and last address, so the size is end - start + 1 = 0x100 = 256 bytes.",
      "Example 2: `get_resource(pd, RES_IRQ, 0)` on the GPIO block finds no IRQ entry and returns NULL, so my_probe returns -6 before printing the MEM line. The device stays unbound.",
      "Example 3: `get_resource(pd, RES_MEM, 1)` asks for the second memory range. `index-- == 0` is false for the first MEM entry (index becomes 0) and would be true for a second one. The UART has none, so the result is NULL.",
      "Give the GPIO block an IRQ resource {RES_IRQ, 42, 42} (set nres to 2). Predict the output.",
    ],
    debug: {
      brief: "A driver works on the UART but, on the GPIO block, tries to request interrupt -6 and fails in a confusing place. Run the model.",
      code: `#include <stdio.h>

// MODEL: probe() uses the result of platform_get_irq() without checking it.
static int model_platform_get_irq(int has_irq) { return has_irq ? 41 : -6; }   // -ENXIO if none

static void my_probe(const char *name, int has_irq) {
    int irq = model_platform_get_irq(has_irq);
    printf("%s: request_irq(%d)\\n", name, irq);
}

int main(void) {
    my_probe("fe650000.serial", 1);
    my_probe("ff000000.gpio", 0);
    return 0;
}
`,
      hint: "What does platform_get_irq() return when the device has no interrupt?",
      rootCause: "platform_get_irq() returns a negative error code (-ENXIO, -6) when there is no such interrupt. probe passes it straight to request_irq as if it were an interrupt number. The real error is hidden behind a later, more confusing failure.",
      fix: "Check the result first: int irq = platform_get_irq(pdev, 0); if (irq < 0) return irq;",
    },
    quiz: [
      { q: "Why are an SoC's UART and GPIO blocks platform devices?", options: ["They sit at fixed addresses with no protocol to discover them", "They are faster than PCI devices", "They have no registers", "They are only used on PCs"], answer: 0, explain: "Platform devices cannot be enumerated, so firmware describes them." },
      { q: "A memory resource has start 0x1000 and end 0x1fff. How many bytes is it?", options: ["4096", "4095", "8191", "0x1fff"], answer: 0, explain: "end is the last address, so the size is 0x1fff - 0x1000 + 1 = 0x1000 = 4096." },
      { q: "`int irq = platform_get_irq(pdev, 0);` returns -6. What should probe do?", options: ["Return -6", "Call request_irq(-6, ...)", "Use IRQ 0 instead", "Ignore it and continue"], answer: 0, explain: "A negative value is an error code (-ENXIO); probe passes it up." },
      { q: "In devm_platform_ioremap_resource(pdev, 0), what does the 0 select?", options: ["The device's first memory resource", "Interrupt 0", "Byte offset 0 in the registers", "The first driver"], answer: 0, explain: "Resources are numbered per type; 0 is the first memory range." },
    ],
    practical: { task: "What value (with its sign) does the model's my_probe return for the GPIO block?", accept: ['-6', '-enxio'], hint: "Read the last line of output.", explain: "-6 (-ENXIO): the GPIO block has no IRQ resource." },
  }),

  L({
    id: 'm14-platform.2', title: 'Device tree: compatible, reg and interrupts',
    summary: "A device-tree node describes one device with its compatible strings, reg range and interrupts. A driver matches when one of the node's compatible strings is in its of_match_table.",
    prerequisites: ['m14-platform.1'],
    intro: [
      "On ARM, RISC-V and many network switches, the firmware description is a **device tree (DT)**: a tree of **nodes** written in a `.dts` source file, compiled to a binary `.dtb` and handed to the kernel by the bootloader. Each node describes one device with **properties**:",
      "Example node (example values, in the style of a Rockchip RK3568 board):\n`serial@fe650000 {`\n`    compatible = \"rockchip,rk3568-uart\", \"snps,dw-apb-uart\";`\n`    reg = <0x0 0xfe650000 0x0 0x100>;`\n`    interrupts = <GIC_SPI 117 IRQ_TYPE_LEVEL_HIGH>;`\n`};`\n**compatible** says what the device is, most specific first: the exact chip, then a generic IP block (a Synopsys DesignWare UART). **reg** gives the register address and size, and **interrupts** the interrupt line, in the formats the parent nodes define.",
      "A driver lists the compatible strings it supports in its **of_match_table**. Matching walks the node's compatible list in order, and **the first string found in the driver's table wins**. So the order of the node's list matters; the order of the driver's table does not. Strings are compared exactly: one wrong character and nothing matches.",
    ],
    terms: [
      { term: 'Device tree (DT)', meaning: 'A tree of nodes describing non-discoverable hardware, passed to the kernel at boot (.dts source, .dtb binary).' },
      { term: 'compatible', meaning: 'A DT property listing what a device is, most specific first, such as "vendor,chip-block".' },
      { term: 'reg', meaning: 'A DT property with a device\'s register address and size, in cells of 32 bits.' },
      { term: 'interrupts', meaning: 'A DT property giving a device\'s interrupt line(s) in the format of its interrupt controller.' },
      { term: 'of_match_table', meaning: 'A driver\'s list of compatible strings it supports, ending with an empty entry ("OF" = Open Firmware).' },
    ],
    program: { code: `#include <stdio.h>
#include <string.h>

// MODEL of compatible matching: one driver's of_match_table against three nodes.
struct of_device_id { const char *compatible; int fifo_size; };   // fifo_size: per-chip data (example)
static const struct of_device_id my_uart_of_match[] = {
    {"snps,dw-apb-uart", 16}, {"rockchip,rk3568-uart", 64}, {NULL, 0},
};

// Walk the node's list in order: the first of its strings found in the table wins.
static const struct of_device_id *match(const char **compat) {
    for (; *compat != NULL; compat++) {
        for (const struct of_device_id *id = my_uart_of_match; id->compatible; id++) {
            if (strcmp(*compat, id->compatible) == 0) return id;
        }
    }
    return NULL;
}

int main(void) {
    const char *a[] = {"rockchip,rk3568-uart", "snps,dw-apb-uart", NULL};
    const char *b[] = {"vendor,new-uart", "snps,dw-apb-uart", NULL};
    const char *c[] = {"ns16550a", NULL};
    const char **nodes[3] = {a, b, c};
    for (int i = 0; i < 3; i++) {
        const struct of_device_id *id = match(nodes[i]);
        if (id) printf("node %d: matched \\"%s\\", fifo %d\\n", i, id->compatible, id->fifo_size);
        else printf("node %d: no match, not probed\\n", i);
    }
    return 0;
}
`, note: 'A MODEL of one driver\'s of_match_table, with a per-chip data value (fifo_size, an example) in each entry. For each node, match() tries the node\'s strings in order and returns the first one found in the table. Node 0 gets the specific RK3568 entry even though the table lists the generic one first; node 1 falls back to the generic entry; node 2 matches nothing.' },
    internals: [
      "**Decode reg.** `reg = <0x0 0xfe650000 0x0 0x100>` holds four 32-bit cells. The parent node's `#address-cells = <2>` and `#size-cells = <2>` say that the address and the size are two cells each, high cell first: address 0x0_fe650000, size 0x100.",
      "**Populate.** `of_platform_populate()` creates a platform device for each node with a compatible string, and its reg and interrupts become the memory and IRQ resources from m14-platform.1. On a machine with a device tree, `/proc/device-tree/` shows the tree the kernel booted with.",
      "**Rank.** In the kernel (drivers/of/base.c, Linux 6.12) `__of_device_is_compatible()` gives a match a score of `INT_MAX/2 - (index << 2)`, where index is the position of the matching string in the node's compatible list, and `__of_match_node()` keeps the table entry with the highest score. Earlier strings in the node's list therefore win, and the table order only breaks ties. The chosen entry's `.data` pointer is how one driver handles several chip variants (`of_device_get_match_data()`).",
      "**Bind.** This ranking happens inside one driver's table. Between different drivers there is no ranking: the driver core (drivers/base/dd.c) tries the bus's drivers in registration order and binds the first one that matches and whose probe succeeds. A generic driver that registered first can take a node even if a more specific driver is loaded later, so a specific driver should not rely on winning.",
    ],
    experiments: [
      "Example 1: node 0 lists \"rockchip,rk3568-uart\" first. match() checks it before \"snps,dw-apb-uart\", finds it in the table, and returns that entry with fifo 64, although the table lists the generic entry first.",
      "Example 2: node 1 lists \"vendor,new-uart\", which the table does not have, then \"snps,dw-apb-uart\". The second string matches, so a chip the driver has never heard of still works through its generic fallback.",
      "Example 3: `reg = <0x0 0x10000000 0x0 0x1000>` with two address cells and two size cells means address 0x10000000, size 0x1000 (4096 bytes), so the memory resource is 0x10000000-0x10000fff.",
      "Swap the two strings of node 0 so the generic one comes first. Predict its output line, then run it.",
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
      hint: "Compare the driver's string with the node's character by character.",
      rootCause: "The driver's table says \"snps,dw-apb_uart\" (underscore) but the node says \"snps,dw-apb-uart\" (hyphen). Compatible matching is an exact string comparison, so nothing matches and the device stays unbound, with no error message: the kernel cannot tell a typo from hardware the driver does not support.",
      fix: "Use exactly the string from the device-tree binding (Documentation/devicetree/bindings/…). Check the result with ls -l /sys/bus/platform/devices/<device>/driver.",
    },
    quiz: [
      { q: "A node has compatible = \"acme,x200-i2c\", \"acme,generic-i2c\". One driver's of_match_table lists both strings. Which entry does matching choose?", options: ["\"acme,x200-i2c\", because it comes first in the node's list", "\"acme,generic-i2c\", because generic entries win", "Whichever is first in the driver's table", "Neither: two matches are an error"], answer: 0, explain: "The node's list order ranks the matches; the earliest string wins." },
      { q: "What does the program print for node 1?", code: "const char *b[] = {\"vendor,new-uart\", \"snps,dw-apb-uart\", NULL};\n/* table: {\"snps,dw-apb-uart\", 16}, {\"rockchip,rk3568-uart\", 64} */", options: ["node 1: matched \"snps,dw-apb-uart\", fifo 16", "node 1: no match, not probed", "node 1: matched \"vendor,new-uart\", fifo 16", "node 1: matched \"rockchip,rk3568-uart\", fifo 64"], answer: 0, explain: "The first string is not in the table; the second is, with fifo 16." },
      { q: "Which property gives a device's register address and size?", options: ["reg", "compatible", "interrupts", "status"], answer: 0, explain: "reg holds address and size cells; compatible says what the device is." },
      { q: "Driver A (generic) registered first and Driver B (chip-specific) later; both match a node and both probes succeed. Which binds?", options: ["Driver A", "Driver B", "Both", "Neither"], answer: 0, explain: "The driver core binds the first matching driver whose probe succeeds; it does not compare drivers against each other." },
    ],
    practical: { task: "Which device-tree property lists the strings a driver's of_match_table is compared against?", accept: ['compatible', 'the compatible property'], hint: "It usually looks like \"vendor,device\".", explain: "compatible, most specific first. The driver's of_match_table lists the strings it supports." },
  }),
];
