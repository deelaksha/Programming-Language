import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 14, status: 'ready' });

// m14-devtypes split into three one-idea parts: Character device -> Block device -> Network device.
// Programs are user-space MODELS of driver callbacks. Kernel names and values quoted in prose were checked
// against the Linux 7.0 headers (include/linux/fs.h, uaccess.h, blk_types.h, blk-mq.h, netdevice.h) and
// fs/libfs.c from Linux 6.12; the same names exist throughout Linux 6.x.
export const parts: Lesson[] = [
  L({
    id: 'm14-devtypes.1', title: 'Character device: file_operations and a read handler',
    summary: "A character device is a byte stream in /dev. Its open, read, write, ioctl and release calls go straight to the driver's file_operations callbacks.",
    prerequisites: ['m14-model'],
    intro: [
      "A **character device** is a stream of bytes. Programs `open()` a file in `/dev`, then `read()`, `write()` and `close()` it. Serial ports, terminals, `/dev/null` and `/dev/zero` are character devices. In `ls -l` their line starts with `c`, and where a file shows its size, a device file shows its **major / minor number** pair: the major picks the driver, the minor the device instance.",
      "The driver hands the kernel a switchboard: **file_operations**, a table of function pointers with fields `open`, `read`, `write`, `unlocked_ioctl` and `release`. Each system call on the file is routed to one entry. read() calls the driver's read, ioctl() calls unlocked_ioctl, and the last close() calls release.",
      "A read handler gets a pointer to the program's buffer, a byte count and the **file position (offset)**. It copies up to count bytes starting at the offset, advances the offset and returns how many bytes it copied. **Returning 0 means end of file.**",
      "The buffer is a user-space address that may be invalid, so the copy must go through **copy_to_user()**. It returns the number of bytes it could **not** copy, so 0 means success. If it is not 0, the handler returns -EFAULT.",
    ],
    terms: [
      { term: 'Character device', meaning: 'A device used as a stream of bytes through its driver\'s read/write/ioctl callbacks.' },
      { term: 'file_operations', meaning: 'The table of callbacks (open, read, write, unlocked_ioctl, release…) a character driver provides.' },
      { term: 'File position (offset)', meaning: 'Where the next read or write starts. The kernel keeps it per open file and passes it to the handler.' },
      { term: 'copy_to_user()', meaning: 'Copies kernel data into a user buffer. Returns the number of bytes NOT copied (0 = all copied).' },
      { term: '-EFAULT', meaning: 'The error (value -14) a handler returns when the user buffer is a bad address.' },
      { term: 'Major / minor number', meaning: 'The pair that identifies a device file: major selects the driver, minor the device instance.' },
    ],
    program: { code: `#include <stdio.h>
#include <string.h>

// MODEL of a character driver's read handler. The device holds 11 bytes.
static const char data[] = "hello world";
#define DATA_LEN 11

// Like copy_to_user(): returns how many bytes were NOT copied (0 = all of them).
// 'writable' models how much of the user's buffer is really valid memory.
static unsigned long copy_to_user_model(char *to, unsigned long writable, const char *from, unsigned long n) {
    unsigned long done = n < writable ? n : writable;
    memcpy(to, from, done);
    return n - done;
}

static long dev_read(char *ubuf, unsigned long writable, unsigned long count, long *pos) {
    if (*pos >= DATA_LEN) return 0;                         // end of file
    if (count > (unsigned long)(DATA_LEN - *pos)) count = (unsigned long)(DATA_LEN - *pos);
    if (copy_to_user_model(ubuf, writable, data + *pos, count) != 0) return -14;  // -EFAULT
    *pos += (long)count;
    return (long)count;
}

int main(void) {
    char buf[4];
    long pos = 0, n;
    while ((n = dev_read(buf, 4, 4, &pos)) > 0) {
        printf("read %ld: \\"%.*s\\"  pos now %ld\\n", n, (int)n, buf, pos);
    }
    printf("read %ld: end of file\\n", n);
    pos = 0;
    printf("bad buffer: read %ld\\n", dev_read(buf, 2, 4, &pos));
    return 0;
}
`, note: 'A MODEL of a read handler. dev_read() clamps count to what is left, copies with a copy_to_user stand-in, advances *pos and returns the byte count. Watch pos grow 4, 8, 11 and the fourth call return 0 (end of file). The last call passes a buffer with only 2 valid bytes: the stand-in reports 2 bytes not copied, so the handler returns -14 (-EFAULT).' },
    internals: [
      "**Register.** The real prototypes (include/linux/fs.h) are `ssize_t (*read)(struct file *, char __user *, size_t, loff_t *);` and `long (*unlocked_ioctl)(struct file *, unsigned int, unsigned long);`. A driver fills a table and registers it (listing, Linux 6.x API):\n`static const struct file_operations mydev_fops = { .owner = THIS_MODULE, .open = mydev_open, .read = mydev_read, .write = mydev_write, .unlocked_ioctl = mydev_ioctl, .release = mydev_release };`\n`alloc_chrdev_region(&devt, 0, 1, \"mydev\");  cdev_init(&cdev, &mydev_fops);  cdev_add(&cdev, devt, 1);`",
      "**Route.** When a program opens the device file, the kernel finds the cdev from the file's major:minor pair. From then on it routes the file's calls to these functions.",
      "**Copy.** `copy_to_user(to, from, n)` checks that the destination range is user memory, then copies. If a page is missing it stops at the fault and returns how many of the n bytes were left uncopied. The common handler pattern is `if (copy_to_user(buf, data + *pos, count)) return -EFAULT;`, as in the model. The kernel's helper `simple_read_from_buffer()` (fs/libfs.c) does the whole clamp-copy-advance sequence. It is slightly kinder: it returns -EFAULT only if nothing was copied, otherwise the number of bytes that were.",
      "**Real devices.** `/dev/null`, `/dev/zero` and `/dev/full` are implemented in drivers/char/mem.c. On the course VM, `ls -l /dev/null /dev/zero` showed `crw-rw-rw- 1 root root 1, 3` and `1, 5`: c for character device, major 1 (the mem driver), minors 3 and 5. The file name does not matter. `mknod` can create a file with any name for the same major:minor pair.",
    ],
    experiments: [
      "Example 1: the first call asks for 4 bytes at pos 0 and gets \"hell\". pos becomes 4. The third call asks for 4 at pos 8, but only 3 bytes are left, so count is clamped to 3 and it returns \"rld\".",
      "Example 2: at pos 11 the handler returns 0. A program like cat reads until read() returns 0, so 0 is how a driver says end of file. A negative value is an error, never a byte count.",
      "Example 3: `copy_to_user_model(buf, 2, data, 4)` copies 2 bytes and returns 2, the number NOT copied. The result is not 0, so dev_read returns -14 (-EFAULT) and does not advance pos.",
      "Change the reads to ask for 5 bytes at a time. Predict every line of output, then run it.",
    ],
    debug: {
      brief: "A tool reads a device \"until end of file\", like cat, but never stops. The model caps it at 4 calls. Run it.",
      code: `#include <stdio.h>
#include <string.h>

// MODEL: a read handler that forgets to advance the file position.
static const char data[] = "hi!";
#define DATA_LEN 3

static long dev_read(char *ubuf, unsigned long count, long *pos) {
    if (*pos >= DATA_LEN) return 0;                       // end of file
    if (count > (unsigned long)(DATA_LEN - *pos)) count = (unsigned long)(DATA_LEN - *pos);
    memcpy(ubuf, data + *pos, count);                     // stands for copy_to_user()
    return (long)count;
}

int main(void) {                       // like cat: read until read() returns 0
    char buf[8];
    long pos = 0;
    for (int call = 1; call <= 4; call++) {
        long n = dev_read(buf, sizeof buf, &pos);
        if (n == 0) { printf("EOF\\n"); return 0; }
        printf("call %d: %ld bytes\\n", call, n);
    }
    printf("still no EOF after 4 calls\\n");
    return 0;
}
`,
      hint: "Compare this dev_read with the one in the lesson program. What happens to *pos?",
      rootCause: "The handler copies from data + *pos but never advances *pos. Every call starts again at offset 0 and returns the same 3 bytes, so read() never returns 0 and cat prints the same data forever.",
      fix: "After a successful copy, add the count to the position: *pos += (long)count; before return (long)count;.",
    },
    quiz: [
      { q: "copy_to_user(ubuf, kbuf, 16) returns 0. What does that mean?", options: ["All 16 bytes were copied", "No bytes were copied", "An error occurred", "The buffer is empty"], answer: 0, explain: "copy_to_user returns the number of bytes NOT copied; 0 means everything was copied." },
      { q: "What does a read handler return to signal end of file?", options: ["0", "-1", "-EFAULT", "The file size"], answer: 0, explain: "read() returning 0 is end of file. Negative values are errors." },
      { q: "Which file_operations field handles the ioctl() system call?", options: ["unlocked_ioctl", "release", "open", "write"], answer: 0, explain: "unlocked_ioctl(struct file *, unsigned int cmd, unsigned long arg) receives ioctl calls." },
      { q: "The device holds 11 bytes, pos is 8, and the program asks for 4 bytes. What does the model's dev_read return?", options: ["3", "4", "0", "-14"], answer: 0, explain: "Only 11 - 8 = 3 bytes are left, so count is clamped to 3." },
    ],
    practical: { task: "copy_to_user(to, from, 8) returned 3. How many bytes were copied?", accept: ['5', 'five', '5 bytes'], hint: "The return value counts the bytes that were NOT copied.", explain: "8 - 3 = 5 bytes were copied before the fault. A typical handler then returns -EFAULT." },
  }),

  L({
    id: 'm14-devtypes.2', title: 'Block device: sectors and requests',
    summary: "A block device stores fixed-size blocks addressed by 512-byte sector numbers. Its driver receives requests from the block layer, not individual read() calls.",
    prerequisites: ['m14-devtypes.1'],
    intro: [
      "A **block device** is a shelf of numbered boxes: fixed-size blocks that can be read and written in any order. Disks, SSDs, their partitions and the virtio disk `/dev/vda` on a virtual machine are block devices. In `ls -l` their line starts with `b`.",
      "The kernel numbers the boxes in units of one **sector**: **512 bytes, always**, even when the hardware itself uses 4096-byte blocks. Sector n starts at byte n × 512. A sector number and a count describe any range on the disk.",
      "A block driver does not see each read() call. Programs and filesystems go through the **page cache** and the **block layer**, which collect, merge and order the I/O. The driver receives one **request** at a time, such as \"read 8 sectors starting at sector 2048\". It carries it out and reports it complete with a status.",
      "The block layer that hands requests to drivers is **blk-mq**, the multi-queue block layer. It calls the driver's `queue_rq()` callback for each request.",
    ],
    terms: [
      { term: 'Block device', meaning: 'A device of fixed-size blocks with random access, used through the page cache and the block layer.' },
      { term: 'Sector', meaning: 'The block layer\'s unit of addressing: 512 bytes (SECTOR_SIZE in the kernel).' },
      { term: 'Request', meaning: 'One I/O operation handed to a block driver: direction, starting sector, length and memory.' },
      { term: 'Page cache', meaning: 'RAM the kernel uses to cache file and block-device data.' },
      { term: 'blk-mq', meaning: 'The multi-queue block layer. It hands requests to a driver\'s queue_rq() callback.' },
    ],
    program: { code: `#include <stdio.h>
#include <string.h>

// MODEL of a block driver: a RAM "disk" of 8 sectors and a queue_rq()-like handler.
#define SECTOR_SIZE 512                          // the block layer always counts in 512-byte sectors
#define NSECT 8
static unsigned char disk[NSECT * SECTOR_SIZE];

struct request { int write; unsigned long sector; unsigned long nr_sectors; unsigned char *buf; };

static const char *queue_rq(const struct request *rq) {
    if (rq->sector + rq->nr_sectors > NSECT) return "BLK_STS_IOERR";   // past the end
    unsigned char *p = disk + rq->sector * SECTOR_SIZE;               // sector -> byte offset
    if (rq->write) memcpy(p, rq->buf, rq->nr_sectors * SECTOR_SIZE);
    else memcpy(rq->buf, p, rq->nr_sectors * SECTOR_SIZE);
    return "BLK_STS_OK";
}

int main(void) {
    static unsigned char out[2 * SECTOR_SIZE], in[2 * SECTOR_SIZE];
    out[0] = 'A';
    out[SECTOR_SIZE] = 'B';
    struct request w = {1, 3, 2, out}, r = {0, 3, 2, in}, bad = {0, 7, 2, in};
    printf("write sectors 3-4: %s\\n", queue_rq(&w));
    const char *st = queue_rq(&r);
    printf("read  sectors 3-4: %s, first bytes %c %c\\n", st, in[0], in[SECTOR_SIZE]);
    printf("sector 3 starts at byte %lu\\n", 3UL * SECTOR_SIZE);
    printf("read  sectors 7-8: %s\\n", queue_rq(&bad));
    return 0;
}
`, note: 'A MODEL of a RAM disk: an 8-sector byte array and a queue_rq()-like function that turns a sector number into a byte offset (sector × 512) and copies. Watch sector 3 start at byte 1536, and the request for sectors 7-8 fail with BLK_STS_IOERR because the disk has only sectors 0-7.' },
    internals: [
      "**Address.** include/linux/blk_types.h defines `SECTOR_SHIFT` as 9 and `SECTOR_SIZE` as 1 << 9 = 512, so converting a sector to bytes is a shift: `pos = (loff_t)sector << SECTOR_SHIFT`. `/sys/block/<disk>/size` reports the size in these 512-byte sectors on every disk, whatever its physical block size.",
      "**Queue.** A blk-mq driver registers a `struct blk_mq_ops` whose `queue_rq()` receives each request. It calls `blk_mq_start_request()`, then programs the hardware (or, for a RAM disk, copies).",
      "**Complete.** When the I/O is done, often later from an interrupt, the driver calls `blk_mq_end_request(rq, status)` with a `blk_status_t` such as `BLK_STS_OK` or `BLK_STS_IOERR`. The block layer can run several hardware queues in parallel, for example one per CPU on an NVMe SSD.",
      "**Merge and cache.** The block layer merges adjacent requests and the page cache absorbs repeated reads. So a driver sees far fewer and larger operations than the read() and write() calls programs make. A write() to a file usually just changes the page cache; the request to the driver comes later, when the kernel writes the dirty pages back.",
    ],
    experiments: [
      "Example 1: sector 3 starts at byte 3 × 512 = 1536, so `disk + rq->sector * SECTOR_SIZE` points 1536 bytes into the array. The program prints `sector 3 starts at byte 1536`.",
      "Example 2: a request for sectors 7-8 has sector 7 and nr_sectors 2. 7 + 2 = 9 > 8 sectors, so it would run past the end of the disk. The handler returns BLK_STS_IOERR without copying.",
      "Example 3: the write puts 'A' at the start of sector 3 and 'B' at the start of sector 4 (byte 512 of the buffer). Reading sectors 3-4 back gives the same bytes: `first bytes A B`.",
      "Change the read request to start at sector 4 with nr_sectors 1. What is the first byte now, and why?",
    ],
    debug: {
      brief: "A RAM-disk driver loses data: after writing sector 1 full of 'A' and sector 2 full of 'B', sector 1 holds only one 'A'. Run it.",
      code: `#include <stdio.h>
#include <string.h>

// MODEL: a RAM-disk queue_rq() with a bug in the sector -> byte conversion.
#define SECTOR_SIZE 512
#define NSECT 4
static unsigned char disk[NSECT * SECTOR_SIZE];

static void do_rq(int write, unsigned long sector, unsigned char *buf) {   // one sector
    unsigned char *p = disk + sector;                  // position of the sector on the disk
    if (write) memcpy(p, buf, SECTOR_SIZE);
    else memcpy(buf, p, SECTOR_SIZE);
}

int main(void) {
    static unsigned char a[SECTOR_SIZE], b[SECTOR_SIZE], back[SECTOR_SIZE];
    memset(a, 'A', SECTOR_SIZE);
    memset(b, 'B', SECTOR_SIZE);
    do_rq(1, 1, a);                                    // write sector 1: all 'A'
    do_rq(1, 2, b);                                    // write sector 2: all 'B'
    do_rq(0, 1, back);                                 // read sector 1 back
    int count = 0;
    for (int i = 0; i < SECTOR_SIZE; i++) count += back[i] == 'A';
    printf("sector 1 holds %d of 512 'A' bytes\\n", count);
    return 0;
}
`,
      hint: "Where in the disk array does sector 1 start, and where does the code put it?",
      rootCause: "`disk + sector` treats the sector number as a byte offset. Sector 1 is written at byte 1 and sector 2 at byte 2, so the second 512-byte write overwrites all but the first byte of the first one. Sector numbers count 512-byte units.",
      fix: "Multiply by the sector size: unsigned char *p = disk + sector * SECTOR_SIZE; (the kernel writes sector << SECTOR_SHIFT).",
    },
    quiz: [
      { q: "At what byte offset does sector 10 start?", options: ["5120", "10", "4096", "40960"], answer: 0, explain: "10 × 512 = 5120. The kernel's sector is 512 bytes." },
      { q: "A disk has 4096-byte physical blocks. How big is a sector in the Linux block layer's numbering?", options: ["512 bytes", "4096 bytes", "It depends on the disk", "1 byte"], answer: 0, explain: "SECTOR_SIZE is always 512 in the block layer; a 4096-byte block spans 8 sectors." },
      { q: "What does a blk-mq driver's queue_rq() receive?", options: ["A request: direction, starting sector, length and memory", "Every individual read() call from programs", "A network packet", "A file name"], answer: 0, explain: "The block layer turns program I/O into requests, merging and ordering them first." },
      { q: "`ls -l /dev/vda` prints a line starting with `b`. What does b mean?", options: ["Block device", "Binary file", "Busy device", "Bridge"], answer: 0, explain: "b = block device, c = character device." },
    ],
    practical: { task: "A request starts at sector 2048. At what byte offset on the disk does it start?", accept: ['1048576', '1 mib', '1mib', '1048576 bytes'], hint: "Multiply by 512.", explain: "2048 × 512 = 1048576 bytes, exactly 1 MiB: the start of the first partition on many disks." },
  }),

  L({
    id: 'm14-devtypes.3', title: 'Network device: net_device and transmit',
    summary: "A network interface has no /dev file. The stack calls the driver's net_device_ops and hands each outgoing packet to ndo_start_xmit, which returns NETDEV_TX_OK.",
    prerequisites: ['m14-devtypes.2'],
    intro: [
      "A **network device** (`eth0`, `enp1s0`, `lo`) is the third family, and **it has no file in /dev**. Programs use sockets, the network stack decides which interface a packet leaves through, and you find interfaces by name or index with `ip link` or `if_nameindex()`.",
      "The driver describes the interface with two structures, **net_device / net_device_ops**: the interface itself and its table of callbacks. `ndo_open` runs when the interface is brought up (`ip link set eth0 up`), `ndo_stop` when it goes down, and `ndo_start_xmit` each time the stack has a packet to send. The packet travels in an **sk_buff**.",
      "ndo_start_xmit answers with **NETDEV_TX_OK / NETDEV_TX_BUSY**. NETDEV_TX_OK (0x00) means \"I took the packet\": from then on the driver owns it and must free it after the hardware sends it. NETDEV_TX_BUSY (0x10) means \"I did not take it, try again\".",
      "The hardware sends from a **transmit ring**, a fixed number of slots in memory. When the ring is full, the driver calls `netif_stop_queue()` so the stack stops sending, and `netif_wake_queue()` when the hardware has freed slots. That is **queue stop / wake**. **A driver that stops the queue in time never needs NETDEV_TX_BUSY.**",
    ],
    terms: [
      { term: 'Network device', meaning: 'An interface that sends and receives packets for the network stack. It has no /dev node.' },
      { term: 'net_device / net_device_ops', meaning: 'The kernel structure for an interface, and its table of driver callbacks (ndo_open, ndo_stop, ndo_start_xmit…).' },
      { term: 'sk_buff', meaning: 'The kernel structure that holds one network packet and its metadata.' },
      { term: 'Transmit ring', meaning: 'A fixed number of slots in memory from which the NIC sends packets.' },
      { term: 'NETDEV_TX_OK / NETDEV_TX_BUSY', meaning: 'ndo_start_xmit results: 0x00 = packet taken, 0x10 = not taken, retry later.' },
      { term: 'Queue stop / wake', meaning: 'netif_stop_queue() pauses the stack\'s transmissions to a device; netif_wake_queue() resumes them.' },
    ],
    program: { code: `#include <stdio.h>

// MODEL of a NIC's transmit path: a ring with room for 2 packets.
#define NETDEV_TX_OK   0x00                  // values from include/linux/netdevice.h
#define NETDEV_TX_BUSY 0x10
#define RING 2
static int ring_used, queue_stopped = 1;

static int ndo_open(void) { queue_stopped = 0; printf("ndo_open: queue started\\n"); return 0; }

static int ndo_start_xmit(int pkt) {
    if (ring_used == RING) return NETDEV_TX_BUSY;    // only if we failed to stop in time
    ring_used++;
    printf("xmit packet %d (ring %d/%d)\\n", pkt, ring_used, RING);
    if (ring_used == RING) { queue_stopped = 1; printf("  ring full: netif_stop_queue\\n"); }
    return NETDEV_TX_OK;
}
static void tx_done_irq(void) { ring_used = 0; queue_stopped = 0; printf("tx-done irq: netif_wake_queue\\n"); }

int main(void) {
    ndo_open();
    for (int pkt = 1; pkt <= 3; pkt++) {
        if (queue_stopped) { printf("stack: queue stopped, packet %d waits\\n", pkt); tx_done_irq(); }
        printf("  returned %d\\n", ndo_start_xmit(pkt));
    }
    return 0;
}
`, note: 'A MODEL of the transmit path with a 2-slot ring. Packets 1 and 2 fill the ring; the driver stops the queue right after the second, so the stack holds packet 3 until the tx-done interrupt wakes the queue. Every call returns 0, NETDEV_TX_OK: the BUSY branch never runs.' },
    internals: [
      "**Declare.** From include/linux/netdevice.h: `enum netdev_tx { NETDEV_TX_OK = 0x00, NETDEV_TX_BUSY = 0x10 };`, and the callbacks `int (*ndo_open)(struct net_device *dev);`, `int (*ndo_stop)(struct net_device *dev);`, `netdev_tx_t (*ndo_start_xmit)(struct sk_buff *skb, struct net_device *dev);`. The header's own comment says ndo_start_xmit is required, returns NETDEV_TX_OK, and may return NETDEV_TX_BUSY but should stop the queue before that can happen.",
      "**Register.** Setup (listing, Linux 6.x API): `netdev = alloc_etherdev(sizeof(struct mynic));` then `netdev->netdev_ops = &mynic_netdev_ops;` then `register_netdev(netdev);`. After registration the interface appears in `ip link`. In ndo_open a driver typically allocates its rings, requests its interrupt and calls `netif_start_queue()`.",
      "**Receive.** Receive goes the other way and is driven by the hardware: an interrupt, then NAPI polling, then `napi_gro_receive()` or `netif_receive_skb()` hands each packet up to the stack. Lessons m14-irq and m14-rings follow both paths in detail.",
    ],
    experiments: [
      "Example 1: packet 2 makes ring_used equal RING (2), so the driver calls netif_stop_queue and prints `ring full`. It still returns NETDEV_TX_OK, because it did take packet 2.",
      "Example 2: before packet 3 the stack sees the queue stopped and waits. In the model the tx-done interrupt then empties the ring and wakes the queue, and packet 3 goes into slot 1.",
      "Example 3: `ip link` lists lo, eth0 and so on, but `ls /dev/eth0` fails: network interfaces have no device file. Programs reach the driver only through sockets.",
      "Raise RING to 3. Which lines disappear from the output?",
    ],
    debug: {
      brief: "Under load, one packet in three never reaches the wire, yet the stack's counters say all were sent. Run the model.",
      code: `#include <stdio.h>

// MODEL: a driver that says NETDEV_TX_OK even when it has no room.
#define NETDEV_TX_OK 0x00
#define RING 2
static int ring_used, sent_by_stack, on_the_wire;

static int ndo_start_xmit(int pkt) {
    if (ring_used == RING) return NETDEV_TX_OK;      // "no room: just say OK"
    ring_used++;
    printf("packet %d placed in ring\\n", pkt);
    return NETDEV_TX_OK;
}

int main(void) {
    for (int pkt = 1; pkt <= 3; pkt++) {
        if (ndo_start_xmit(pkt) == NETDEV_TX_OK) sent_by_stack++;   // stack forgets it
    }
    on_the_wire = ring_used;
    printf("stack handed over %d, NIC will send %d\\n", sent_by_stack, on_the_wire);
    return 0;
}
`,
      hint: "What does the stack do with a packet after ndo_start_xmit returns NETDEV_TX_OK?",
      rootCause: "When the ring is full, the driver returns NETDEV_TX_OK without placing the packet anywhere. NETDEV_TX_OK tells the stack \"I took it\", so the stack forgets the packet; nobody will send it. (A real driver would also leak or have to free the sk_buff.)",
      fix: "Never get there: call netif_stop_queue() when the ring becomes full, and netif_wake_queue() when slots free up. If a driver really cannot take a packet, it returns NETDEV_TX_BUSY so the stack keeps it and retries.",
    },
    quiz: [
      { q: "What does ndo_start_xmit returning NETDEV_TX_OK tell the stack?", options: ["The driver took the packet and now owns it", "The packet has already been received by the other host", "The queue is full", "The interface is down"], answer: 0, explain: "TX_OK means accepted; the driver must send and free it." },
      { q: "What is the value of NETDEV_TX_BUSY in include/linux/netdevice.h?", options: ["0x10", "0x00", "-16", "1"], answer: 0, explain: "enum netdev_tx { NETDEV_TX_OK = 0x00, NETDEV_TX_BUSY = 0x10 }." },
      { q: "How does a program send data through a network card's driver?", options: ["Through a socket; the stack picks the interface and calls ndo_start_xmit", "open(\"/dev/eth0\") and write()", "read() on /sys/class/net/eth0", "With mknod"], answer: 0, explain: "Network interfaces have no device file." },
      { q: "In the program, which packet waits for the queue to be woken?", options: ["Packet 3", "Packet 1", "Packet 2", "None"], answer: 0, explain: "Packet 2 fills the 2-slot ring and the driver stops the queue, so packet 3 waits for the tx-done interrupt." },
    ],
    practical: { task: "Which net_device_ops callback runs when you bring an interface up with `ip link set eth0 up`?", accept: ['ndo_open', 'ndo_open()'], hint: "Its counterpart for going down is ndo_stop.", explain: "ndo_open: the driver typically allocates rings, requests its interrupt and starts the transmit queue." },
  }),
];
