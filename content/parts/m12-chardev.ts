import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 12, status: 'ready' });

// m12-chardev split into two parts: Character device -> File operations. Programs are user-space models.
// Kernel APIs checked against the Linux 7.0 headers (include/linux/fs.h, cdev.h, device.h, device/class.h,
// kdev_t.h) and mainline source v6.6 (fs/char_dev.c), v6.3/v6.4 (class_create). /dev and /proc/devices
// facts were read on the course machine (Ubuntu, Linux 7.0).
export const parts: Lesson[] = [
  L({
    id: 'm12-chardev.1', title: 'Character device',
    summary: 'A character device is a file in /dev named by a major and a minor number. A driver reserves the numbers, registers a cdev and asks udev to create the file.',
    prerequisites: ['m12-uaccess', 'm12-locking'],
    intro: [
      "Unix treats devices as files. A **character device** is one you read and write as a stream of bytes: terminals, serial ports, `/dev/null`, `/dev/zero`. A disk is a **block device**, and network interfaces have no /dev file at all. `ls -l` on the course machine shows the type letter `c` and two numbers where the size would be: `crw-rw-rw- 1 root root 1, 3 … /dev/null` and `crw-rw-rw- 1 root root 1, 5 … /dev/zero`.",
      "The two numbers are the **major / minor number** pair, like a street and a house number. **The major selects the driver; the minor selects a device within it.** Major 1 is the \"mem\" driver behind null, zero and others, and `/proc/devices` lists each registered major with its name. Minor 3 is null, 5 is zero. The file in /dev is only a name plus these numbers. When it is opened, the kernel uses the numbers to find the driver. Inside the kernel both numbers travel together in one **dev_t**.",
      "A driver becomes a character device in three steps. **Reserve:** `alloc_chrdev_region(&devno, 0, 1, \"b2h\")` picks a free major. **Register:** a **cdev** connects those numbers to the driver's functions, through `cdev_init` and `cdev_add`. **Announce:** `class_create(\"b2h\")` and `device_create(…, devno, NULL, \"b2h0\")` make the kernel tell **udev**, which creates `/dev/b2h0`.",
      "For a driver with a single device there is a shortcut: a **misc device** shares major 10. `misc_register` gives the driver one minor under it and creates the node.",
    ],
    terms: [
      { term: 'Character device', meaning: 'A device accessed as a byte stream through a file in /dev.' },
      { term: 'Block device', meaning: 'A device accessed in fixed-size blocks through the block layer, such as a disk.' },
      { term: 'Major / minor number', meaning: 'The driver number and the device-within-driver number of a device file.' },
      { term: 'dev_t', meaning: 'The kernel type holding a major and a minor number; MKDEV() builds one, MAJOR() and MINOR() take it apart.' },
      { term: 'cdev', meaning: 'The kernel structure linking a range of device numbers to a driver\'s file operations.' },
      { term: 'udev', meaning: 'The user-space daemon that creates and removes /dev files when the kernel announces devices.' },
      { term: 'misc device', meaning: 'A simple character device registered under the shared major 10 with misc_register().' },
    ],
    program: { code: "#include <stdio.h>\n\n// A user-space model of the kernel's dev_t (include/linux/kdev_t.h):\n// 12 bits of major number above 20 bits of minor number.\n#define MINORBITS 20\n#define MINORMASK ((1U << MINORBITS) - 1)\n#define MKDEV(ma, mi) (((ma) << MINORBITS) | (mi))\n#define MAJOR(dev) ((unsigned)((dev) >> MINORBITS))\n#define MINOR(dev) ((unsigned)((dev) & MINORMASK))\n\nint main(void) {\n    const char *name[3] = {\"/dev/null\", \"/dev/zero\", \"/dev/b2h0\"};\n    unsigned major[3] = {1, 1, 240};           // 240: an example dynamic major\n    unsigned minor[3] = {3, 5, 0};\n    for (int i = 0; i < 3; i++) {\n        unsigned dev = MKDEV(major[i], minor[i]);\n        printf(\"%-10s dev_t 0x%08x -> MAJOR %u, MINOR %u\\n\", name[i], dev, MAJOR(dev), MINOR(dev));\n    }\n    return 0;\n}\n", note: 'A user-space model of the kernel\'s dev_t macros from include/linux/kdev_t.h. Step MKDEV for /dev/null: 1 shifted left by 20 bits is 0x100000, OR 3 gives 0x00100003, and MAJOR and MINOR take it apart again. 240 is only an example of a major alloc_chrdev_region might pick.' },
    internals: [
      "**Register.** From chardev.c (in the m12-chardev lesson's lab; kernel code, compile-checked against the Linux 7.0 headers, never loaded):\n```\n\terr = alloc_chrdev_region(&devno, 0, 1, \"b2h\");   /* dynamic major */\n\tif (err)\n\t\treturn err;\n\tcdev_init(&b2h_cdev, &b2h_fops);\n\tb2h_cdev.owner = THIS_MODULE;\n\terr = cdev_add(&b2h_cdev, devno, 1);              /* live from here on */\n\tif (err)\n\t\tgoto unregister;\n\n\tb2h_class = class_create(\"b2h\");                  /* one argument since 6.4 */\n\t...\n\tdev = device_create(b2h_class, NULL, devno, NULL, \"b2h0\");  /* udev makes /dev/b2h0 */\n```\nOnce `cdev_add` returns, an open() can arrive at any moment, so everything the driver's functions use must be ready before it.",
      "**Tear down.** Teardown runs in exactly the reverse order: `device_destroy`, `class_destroy`, `cdev_del`, `unregister_chrdev_region`. The init error path undoes only the steps that succeeded, with the gotos in reverse order.",
      "**Numbers.** In the 7.0 headers (include/linux/kdev_t.h) `MINORBITS` is 20: the minor is the low 20 bits and the major the bits above. In Linux 6.6 (fs/char_dev.c) a dynamic major is the first free one searched from 254 down to 234, then from 511 down to 384. `/proc/devices` on the course machine lists `1 mem` and `10 misc`. The **misc device** API (`misc_register`) gives a driver one minor under major 10 and creates the node for it. That is enough for most single-device drivers.",
      "**Versions.** Details (optional): `class_create` changed in Linux 6.4. Up to 6.3, including the 6.1 kernel SONiC uses, it is a macro taking two arguments, `class_create(THIS_MODULE, \"b2h\")`. From 6.4 it is a function taking only the name. Code that must build on both needs a version check. Also, the kernel's internal dev_t layout is not what user space sees in `st_rdev`: user programs should use `major()` and `minor()` from `<sys/sysmacros.h>`.",
    ],
    experiments: [
      "Example 1: `MKDEV(1, 5)` is (1 << 20) | 5 = 0x00100005. `MAJOR(0x00100005)` shifts right by 20 and gives 1. `MINOR` keeps the low 20 bits and gives 5: /dev/zero.",
      "Example 2: `ls -l /dev/null` prints `crw-rw-rw- 1 root root 1, 3 …`. The leading c means character device. `1, 3` is major 1 (mem) and minor 3 (null), printed where a regular file shows its size.",
      "Example 3: a driver calls `alloc_chrdev_region(&devno, 0, 1, \"b2h\")` and gets major 240. `/proc/devices` then has a line `240 b2h`, but no /dev file exists until `device_create` makes udev create `/dev/b2h0`.",
      "In the program, add /dev/urandom (major 1, minor 9) and predict its dev_t in hex before running it.",
    ],
    debug: {
      brief: "A driver's init fails because cdev_add returns -12 (-ENOMEM). After three failed insmod attempts, `/proc/devices` lists b2h three times. Run the model.",
      code: "#include <stdio.h>\n\n// A model of a chardev init whose cdev_add() fails. Each counter stands for\n// something the kernel keeps until it is released.\nstatic int regions_reserved;\n\nstatic int alloc_chrdev_region_model(void) { regions_reserved++; return 0; }\nstatic int cdev_add_model(void) { return -12; }            // -ENOMEM\n\nstatic int chardev_init(void) {\n    int err = alloc_chrdev_region_model();\n    if (err)\n        return err;\n    err = cdev_add_model();\n    if (err)\n        return err;\n    return 0;\n}\n\nint main(void) {\n    for (int i = 1; i <= 3; i++) {\n        int err = chardev_init();\n        printf(\"insmod #%d: init = %d, regions still reserved: %d\\n\", i, err, regions_reserved);\n    }\n    return 0;\n}\n",
      hint: "On the cdev_add error path, what happens to the numbers alloc_chrdev_region reserved?",
      rootCause: "When cdev_add fails, init returns the error straight away. The region reserved by alloc_chrdev_region is never released, and because the module failed to load, its exit function will never run either. Every failed attempt leaks one major number.",
      fix: "Undo the steps that succeeded, in reverse order: `err = cdev_add(&b2h_cdev, devno, 1); if (err) goto unregister; … unregister: unregister_chrdev_region(devno, 1); return err;`, as chardev.c does.",
    },
    quiz: [
      { q: "`ls -l /dev/zero` shows `1, 5`. What are 1 and 5?", options: ["Major number (mem driver) and minor number (zero device)", "Size and permissions", "Owner and group IDs", "Link count and inode number"], answer: 0, explain: "For device files ls prints major, minor where the size would be." },
      { q: "With MINORBITS = 20, what is MKDEV(2, 1)?", options: ["0x00200001", "0x00020001", "0x00100002", "0x21"], answer: 0, explain: "2 << 20 = 0x200000, OR 1 = 0x00200001." },
      { q: "Which call makes /dev/b2h0 appear?", options: ["device_create, which makes udev create the node", "alloc_chrdev_region", "cdev_add", "class_create"], answer: 0, explain: "alloc_chrdev_region reserves numbers and cdev_add connects them to the driver; the /dev file appears when device_create announces the device to udev." },
      { q: "How many arguments does class_create take on Linux 6.1, the kernel SONiC uses?", options: ["Two: THIS_MODULE and the name", "One: the name", "Three: owner, name and mode", "None: classes are created by udev"], answer: 0, explain: "The one-argument form arrived in 6.4; 6.1 still uses class_create(THIS_MODULE, name)." },
    ],
    practical: { task: "What is the major number of /dev/null on Linux?", accept: ['1'], hint: "Look at the ls -l line in the intro or at the program's output.", explain: "1, the mem driver. /dev/null is minor 3." },
  }),

  L({
    id: 'm12-chardev.2', title: 'File operations',
    summary: 'struct file_operations is the table of driver functions the kernel calls for open, read and write. read must honour the file position; write must bound what it stores.',
    prerequisites: ['m12-chardev.1'],
    intro: [
      "**file_operations** is a switchboard: a table of function pointers, `.open`, `.release`, `.read`, `.write`, `.llseek`, `.unlocked_ioctl`, `.poll`, `.mmap` and more. The cdev from m12-chardev.1 points at this table. When a program calls read() on the device file, the kernel's **VFS** (virtual filesystem layer) calls the driver's `.read`. Commands that fit neither read nor write go through **ioctl**.\nFrom chardev.c (kernel code, compile-checked against the Linux 7.0 headers, never loaded):\n```\nstatic const struct file_operations b2h_fops = {\n\t.owner   = THIS_MODULE,\n\t.open    = b2h_open,\n\t.read    = b2h_read,\n\t.write   = b2h_write,\n\t.llseek  = default_llseek,\n};\n```",
      "`.read` has the type `ssize_t (*read)(struct file *, char __user *buf, size_t count, loff_t *ppos)`. The **struct file** is this one open() of the device. Its file position (*ppos) says how far this open file has already been read. The driver copies at most count bytes starting at *ppos with copy_to_user, advances *ppos by the number copied, and returns that number. When `*ppos` reaches the end of the data, **read returns 0: end of file.**",
      "`.write` gets the user's buffer and its length. A driver must never trust that length. chardev.c stores at most `MSG_MAX` (128) bytes and returns `-EINVAL` for anything longer; otherwise it copies with copy_from_user. Errors are negative values (`-EFAULT` for a bad user pointer). User space sees -1 with errno set.",
    ],
    terms: [
      { term: 'file_operations', meaning: 'A table of function pointers the VFS calls for open, read, write, ioctl and the rest.' },
      { term: 'VFS', meaning: 'The virtual filesystem layer: the kernel code that turns system calls on files into calls to the right filesystem or driver.' },
      { term: 'struct file', meaning: 'The kernel object for one open() of a file: position, flags, f_op and a private_data pointer for the driver.' },
      { term: 'File position (*ppos)', meaning: 'How far into the data this open file has read or written; the driver reads it and advances it.' },
      { term: 'ioctl', meaning: 'A system call for device-specific commands that do not fit read and write.' },
    ],
    lab: { id: 'm12-callpath', props: { dev: 'b2h', listing: 'chardev' }, caption: 'Pick /dev/null, /dev/zero or the example driver and a byte count, and step one read() from the program to the driver function and back. Open "How open() connected this fd to the driver" to see where f_op was set.' },
    program: { code: "#include <stdio.h>\n#include <string.h>\n\n// A user-space model of a char driver's .read and .write (like chardev.c):\n// read honours the file position *ppos; write stores a bounded message.\n#define MSG_MAX 16\nstatic char msg[MSG_MAX] = \"hello\\n\";\nstatic long msg_len = 6;\n\nstatic long b2h_read(char *ubuf, long len, long *ppos) {\n    if (*ppos >= msg_len)\n        return 0;                              // end of file\n    if (len > msg_len - *ppos)\n        len = msg_len - *ppos;\n    memcpy(ubuf, msg + *ppos, (size_t)len);    // copy_to_user in the kernel\n    *ppos += len;\n    return len;\n}\n\nstatic long b2h_write(const char *ubuf, long len) {\n    if (len > MSG_MAX)\n        return -22;                            // -EINVAL: too long\n    memcpy(msg, ubuf, (size_t)len);            // copy_from_user in the kernel\n    msg_len = len;\n    return len;\n}\n\nint main(void) {\n    char buf[4];\n    long pos = 0, n;\n    while ((n = b2h_read(buf, 4, &pos)) > 0)   // like cat with a 4-byte buffer\n        printf(\"read -> %ld, pos now %ld\\n\", n, pos);\n    printf(\"read -> 0: end of file\\n\");\n    printf(\"write(\\\"bye\\\\n\\\", 4) -> %ld\\n\", b2h_write(\"bye\\n\", 4));\n    printf(\"write(40 bytes) -> %ld\\n\", b2h_write(\"0123456789012345678901234567890123456789\", 40));\n    pos = 0;                                   // a new open() starts at 0\n    n = b2h_read(buf, 4, &pos);\n    printf(\"new open, read -> %ld: %.3s\\n\", n, buf);\n    return 0;\n}\n", note: 'A user-space model of chardev.c\'s b2h_read and b2h_write (memcpy stands in for copy_to_user and copy_from_user; MSG_MAX is 16 here, 128 in chardev.c). Step the read loop and watch pos: 4 bytes, then the remaining 2, then 0 for end of file. The 40-byte write is refused with -22 (-EINVAL) and leaves the stored message alone.' },
    internals: [
      "**Open.** open() of a device file finds the inode, sees it is a character device and calls `chrdev_open` (fs/char_dev.c). That looks up the cdev registered for the inode's dev_t, replaces the file's f_op with the cdev's table (`replace_fops`) and calls the driver's .open if there is one. From then on every read on that fd goes straight to the driver. For major 1, the mem driver's open picks a second table by minor: `read_null` simply returns 0.",
      "**Read.** `vfs_read` checks that the file was opened for reading and that the buffer is a user address, then calls `f_op->read`. Each open() has its own struct file and so its own position, starting at 0. Two programs reading the same device each see the message from the start. `.llseek = default_llseek` lets lseek() change the position.",
      "**Lock.** Several processes can open the device, and two threads can read or write the same fd at once, so the message needs a lock. chardev.c holds a mutex around it. A mutex is allowed because read and write run in process context, and copy_to_user may sleep. Per-open state goes in `file->private_data`, set in .open and freed in .release.",
      "**Pin the module.** `.owner = THIS_MODULE` makes the VFS hold a reference on the module while the file is open. rmmod then fails instead of freeing code that an open file still uses.",
    ],
    experiments: [
      "Example 1: the message is `hello\\n` (6 bytes) and cat reads with a 4-byte buffer. The first read copies 4 bytes and sets *ppos to 4. The second copies the remaining 2 and sets it to 6. The third finds *ppos >= 6 and returns 0, so cat stops.",
      "Example 2: `echo bye > /dev/b2h0` calls write with the 4 bytes `bye\\n`. 4 is within MSG_MAX, so the driver copies them, sets the length to 4 and returns 4. A later `cat /dev/b2h0` opens the file again at position 0 and prints `bye`.",
      "Example 3: a program calls write(fd, buf, 4096) on the device. 4096 > MSG_MAX, so b2h_write returns -EINVAL before copying anything. write() returns -1 with errno EINVAL, and the stored message is unchanged.",
      "In the program, change the read buffer size from 4 to 1. Predict how many read lines are printed before end of file.",
    ],
    debug: {
      brief: "A model of a char driver whose read() ignores the file position: it copies the whole message and returns its length on every call. `cat /dev/b2h0` prints the message over and over and never stops. Run it.",
      code: "#include <stdio.h>\n#include <string.h>\n\n// A model of a char driver read() that ignores the file position,\n// and of cat, which reads until read() returns 0 (end of file).\nstatic const char msg[] = \"hi\\n\";\n\nstatic long b2h_read(char *ubuf, long len, long *ppos) {\n    (void)ppos;                                // *ppos never checked or advanced\n    if (len > (long)strlen(msg))\n        len = (long)strlen(msg);\n    memcpy(ubuf, msg, (size_t)len);\n    return len;\n}\n\nint main(void) {\n    char buf[64];\n    long pos = 0, n;\n    int reads = 0;\n    while ((n = b2h_read(buf, 64, &pos)) > 0) {\n        printf(\"read %d -> %ld bytes\\n\", ++reads, n);\n        if (reads == 5) {\n            printf(\"still no end of file: cat would never stop\\n\");\n            break;\n        }\n    }\n    return 0;\n}\n",
      hint: "How does cat decide that it has reached the end of a file?",
      rootCause: "cat calls read() until it returns 0. This driver never checks or advances `*ppos`, so every call returns 3 bytes and end of file never comes. The model stops after 5 reads; the real cat would loop forever.",
      fix: "Use the file position: return 0 when `*ppos >= len`, copy at most `len - *ppos` bytes from `msg + *ppos`, then `*ppos += n`. That is what b2h_read in chardev.c does; the kernel helper `simple_read_from_buffer()` does all of it in one call.",
    },
    quiz: [
      { q: "A driver's read returns 0. What does the calling program conclude?", options: ["End of file: there is no more data", "An error occurred", "Try again immediately", "The device was removed"], answer: 0, explain: "read() returning 0 means end of file. Errors are negative return values in the driver (-1 with errno in user space)." },
      { q: "The message is 10 bytes long and *ppos is 8. A program calls read with count 5. What does a correct driver return?", options: ["2", "5", "0", "10"], answer: 0, explain: "Only 10 - 8 = 2 bytes are left, so it copies 2, sets *ppos to 10 and returns 2. The next read returns 0." },
      { q: "Where is file->f_op set to the driver's table for a character device?", options: ["In chrdev_open, during open(), using the device number", "In the driver's read()", "At boot", "By udev"], answer: 0, explain: "chrdev_open finds the cdev for the dev_t and installs its file_operations." },
      { q: "What does `.owner = THIS_MODULE` in file_operations achieve?", options: ["Keeps the module from being unloaded while the device is open", "Sets the device file's owner to root", "Makes the device appear in /dev", "Nothing in modern kernels"], answer: 0, explain: "The VFS takes a module reference on open and drops it on the last close." },
    ],
    practical: { task: "What value should a driver's .read return when *ppos has reached the end of the data?", accept: ['0', 'zero'], hint: "It is what makes cat stop.", explain: "0: read() returning 0 means end of file." },
  }),
];
