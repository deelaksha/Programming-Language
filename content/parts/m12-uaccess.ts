import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 12, status: 'ready' });

// m12-uaccess split into two parts: Copy in -> Copy out. Programs are user-space MODELS with example
// addresses. Kernel claims were checked against the Linux 7.0.0-43 headers (include/linux/uaccess.h,
// arch/x86/include/asm/uaccess.h and uaccess_64.h, include/linux/string.h).
export const parts: Lesson[] = [
  L({
    id: 'm12-uaccess.1', title: 'Copy in: copy_from_user and get_user',
    summary: 'A driver reads data from a user program only through copy_from_user or get_user. They check the address, survive a bad page, and report how much was not copied.',
    prerequisites: ['m12-kmalloc', 'm12-arch'],
    intro: [
      "When a program calls `write(fd, buf, 100)`, the driver receives `buf`, an address in the program's memory. The program chose that number, and it might be anything: NULL, an unmapped address, or (deliberately) an address inside the kernel. **A user pointer is untrusted. Kernel code never reads through it directly.** Treat it like a parcel at the border: inspect it before it comes in.",
      "Instead the driver uses **copy_from_user** (`copy_from_user(to, from, n)`), which copies n bytes from the user address `from` into the kernel buffer `to`. For one simple value (an int, a long, a pointer) it uses **get_user** (`get_user(x, ptr)`). User pointers carry the **__user** annotation (`const char __user *buf`). The checker tool sparse uses it to flag code that dereferences them directly; gcc ignores it.",
      "copy_from_user does three things. First a **range check**, **access_ok**: the whole range must lie in user space (below 0x00007ffffffff000 on x86-64 with 4-level paging) and must not wrap around. Second, the copy itself. Third, **fault handling**: if a page is unmapped, the CPU faults, and instead of crashing, the kernel stops the copy.",
      "It **returns the number of bytes not copied**, so 0 means success. A driver turns anything else into **EFAULT** (`-EFAULT`, \"Bad address\"). get_user returns 0 or -EFAULT directly. The length is untrusted too: the driver must limit it to the size of its own buffer before copying. And it must copy the data in once: reading user memory twice is a **double fetch**, and the user can change it in between.",
    ],
    terms: [
      { term: 'User pointer', meaning: 'An address in the calling process\'s address space, received from a system call. Untrusted.' },
      { term: '__user', meaning: 'An annotation on pointer types marking user-space addresses. Checked by sparse, ignored by gcc.' },
      { term: 'copy_from_user', meaning: 'Safely copies n bytes from a user address into kernel memory. Returns the number of bytes NOT copied.' },
      { term: 'get_user', meaning: 'Safely reads one simple value (int, long, pointer) from a user address. Returns 0 or -EFAULT.' },
      { term: 'access_ok', meaning: 'Checks that an address range lies entirely in user space. Does not check that it is mapped.' },
      { term: 'EFAULT', meaning: 'Error code 14, "Bad address": a user pointer could not be accessed.' },
      { term: 'Double fetch', meaning: 'Reading the same user data twice. The user can change it in between, so checks on the first read do not hold for the second.' },
    ],
    lab: { id: 'm12-boundary', props: { listing: 'chardev' }, caption: 'Pick copy_from_user, an address and a length (or use a preset), and step through the range check, the page-by-page copy and the fault fix-up. The chardev.c listing shows b2h_write, which limits the length before calling copy_from_user.' },
    program: { code: "#include <stdio.h>\n#include <string.h>\n\n// A user-space model of copy_from_user (example addresses). One readable page\n// at 0x5000, nothing mapped at 0x6000, and user space ends at 0x8000.\nstatic char page_5000[4096] = \"mode=fast\";\n\nunsigned long copy_from_user_model(char *to, unsigned long from, unsigned long n) {\n    unsigned long done = 0;\n    if (from + n >= from && from + n <= 0x8000)          // access_ok: numbers only\n        for (; done < n && from + done < 0x6000 && from + done >= 0x5000; done++)\n            to[done] = page_5000[from + done - 0x5000];  // stops at the first bad page\n    memset(to + done, 0, n - done);                      // zero what was not copied\n    return n - done;                                     // bytes NOT copied\n}\n\nlong driver_write(unsigned long ubuf, unsigned long len) {\n    char kbuf[16];\n    if (len > sizeof kbuf - 1)\n        len = sizeof kbuf - 1;                           // never trust the user's length\n    if (copy_from_user_model(kbuf, ubuf, len))\n        return -14;                                      // -EFAULT\n    kbuf[len] = '\\0';\n    printf(\"  driver got \\\"%s\\\"\\n\", kbuf);\n    return (long)len;\n}\n\nint main(void) {\n    printf(\"write(0x5000, 500) = %ld\\n\", driver_write(0x5000, 500));\n    printf(\"write(0x5ffc, 8)   = %ld\\n\", driver_write(0x5ffc, 8));\n    printf(\"write(0x9000, 8)   = %ld\\n\", driver_write(0x9000, 8));\n    return 0;\n}\n", note: 'A user-space model with example addresses: one readable page at 0x5000, nothing at 0x6000, and user space ending at 0x8000. Step copy_from_user_model: the access_ok test only compares numbers; the loop stops at the first byte that is not in a mapped page; the rest of the kernel buffer is zeroed. driver_write first cuts the length to fit kbuf, then turns any non-zero result into -14 (-EFAULT).' },
    internals: [
      "**Check.** access_ok only compares numbers. In the 7.0 headers for x86-64 it checks that ptr + size does not wrap and does not go past the highest user address.",
      "**Copy.** Whether the pages are actually mapped is discovered during the copy, by the CPU's page-fault mechanism. A page that is valid but not yet present (never touched, or swapped out) is simply brought in, which may sleep. Only a truly invalid access ends the copy. Because it may sleep, copy_from_user may only be called in process context, never from an interrupt handler or with a spinlock held.",
      "**Zero-fill.** copy_from_user zero-fills the part of the kernel buffer it could not copy (the 7.0 code ends with `memset(to + (n - res), 0, res)`). Otherwise a partial copy would leave old kernel data in the buffer, which could later leak back to user space.",
      "**Use the copy.** Never read user memory twice and assume it is unchanged: another thread of the same process can modify it between the two reads (a **double fetch**). Copy the data into a kernel buffer once, validate the copy, and use only the copy. `memdup_user(ptr, len)` and `strndup_user(ptr, max)` copy into a fresh kmalloc buffer for you.",
      "**Masking.** Details (optional): in the 7.0 headers, when the architecture supports it (x86-64 does), copy_from_user may skip the access_ok branch and instead mask the address (mask_user_address). An address above the user limit is replaced by one that is guaranteed to fault. The result is the same: nothing is copied from a kernel address.",
    ],
    experiments: [
      "Example 1: `copy_from_user(kbuf, ubuf, 16)` with ubuf pointing at 16 readable bytes returns 0: everything was copied. The driver goes on and uses kbuf.",
      "Example 2: the user passes 0x5ffc with length 8, and the page at 0x6000 is unmapped. The first 4 bytes can be read, then the copy faults. copy_from_user returns 4 (bytes not copied) and zeroes the last 4 bytes of the kernel buffer. The driver returns -EFAULT.",
      "Example 3: `int v; if (get_user(v, (int __user *)arg)) return -EFAULT;` reads one int from user space. get_user returns 0 on success or -EFAULT, not a byte count.",
      "In the program, add a call driver_write(0x5004, 4). Predict both lines it prints.",
    ],
    debug: {
      brief: "A model of a driver's write(). The program passes a 46-byte buffer. The driver copies it into a 16-byte kernel buffer. Step it: the simulator reports a buffer overflow (compiled with gcc on the course machine, the program aborts with \"stack smashing detected\").",
      code: "#include <stdio.h>\n#include <string.h>\n\n// A user-space model of a driver's write(). The user passes a buffer and a length.\nstatic const char user_data[64] = \"a command much longer than the driver expects\";\n\nunsigned long copy_from_user_model(char *to, const char *from, unsigned long n) {\n    memcpy(to, from, n);\n    return 0;                           // bytes NOT copied: all were readable\n}\n\nlong driver_write(const char *ubuf, unsigned long len) {\n    char kbuf[16];\n    if (copy_from_user_model(kbuf, ubuf, len))\n        return -14;                     // -EFAULT\n    kbuf[sizeof kbuf - 1] = '\\0';\n    printf(\"driver got \\\"%s\\\"\\n\", kbuf);\n    return (long)len;\n}\n\nint main(void) {\n    printf(\"write returned %ld\\n\", driver_write(user_data, 46));\n    return 0;\n}\n",
      hint: "Who decided how many bytes are copied into kbuf?",
      rootCause: "The driver trusts the user-supplied length. copy_from_user_model writes 46 bytes into a 16-byte stack buffer, overwriting whatever follows it. In a real driver that is a kernel stack overflow that a user program controls, both the length and the bytes: a classic security hole.",
      fix: "Check the length before copying: `if (len > sizeof kbuf - 1) len = sizeof kbuf - 1;` (or return -EINVAL), then copy only len bytes.",
    },
    quiz: [
      { q: "copy_from_user(kbuf, ubuf, 32) returns 0. What does that mean?", options: ["All 32 bytes were copied", "No bytes were copied", "An error occurred", "0 bytes are left in the user buffer"], answer: 0, explain: "The return value counts the bytes NOT copied; 0 means the copy is complete." },
      { q: "access_ok(0x5ff0, 32) succeeds. Does that guarantee the copy will succeed?", options: ["No: it only checks the range is in user space, not that the pages are mapped", "Yes", "Only for get_user", "Only if the length is a multiple of 8"], answer: 0, explain: "The mapping and permissions are only discovered when the copy touches each page." },
      { q: "copy_from_user could copy only 10 of 16 bytes. What is in the last 6 bytes of the kernel buffer?", options: ["Zeros", "Whatever was there before", "The first 6 bytes again", "Undefined: copy_from_user never copies part of a buffer"], answer: 0, explain: "copy_from_user zero-fills the part it could not copy, so no old kernel data is left behind." },
      { q: "A driver's write() receives len = 1000 and has `char kbuf[64]`. What must it do before copy_from_user?", options: ["Limit len to the buffer size (or reject it with -EINVAL)", "Nothing: copy_from_user knows kbuf's size", "Call access_ok on kbuf", "Call get_user 1000 times"], answer: 0, explain: "copy_from_user copies exactly the n it is given. The length comes from user space and must be checked against the kernel buffer." },
    ],
    practical: { task: "copy_from_user returned 0. How many bytes were NOT copied?", accept: ['0', 'zero', 'none'], hint: "The return value counts what is left over.", explain: "0: everything was copied." },
  }),

  L({
    id: 'm12-uaccess.2', title: 'Copy out: copy_to_user and put_user',
    summary: 'copy_to_user writes kernel data to a user address and returns the bytes it could not copy. A driver turns a partial copy into -EFAULT and returns the byte count on success.',
    prerequisites: ['m12-uaccess.1'],
    intro: [
      "The other direction works the same way. **copy_to_user** (`copy_to_user(to, from, n)`) copies n bytes from kernel memory `from` to the user address `to`. **put_user** (`put_user(x, ptr)`) writes one simple value. They do the same range check, the same page-by-page copy and the same fault handling as copy_from_user. Two CPU and kernel features make this safe: **SMAP** blocks stray kernel access to user pages, and the **exception table** turns a fault in a copy routine into a clean stop.",
      "copy_to_user also **returns the number of bytes not copied**. A user page can be mapped but read-only, so a write can fault where a read would not. A driver's read() turns any non-zero result into -EFAULT, which read() returns to the program as -1 with errno EFAULT.\nFrom b2h_read in chardev.c (kernel code, compile-checked against the Linux 7.0 headers, not runnable here):\n```\n\tif (copy_to_user(ubuf, msg + *pos, len)) {   /* returns bytes NOT copied */\n\t\tret = -EFAULT;\n\t\tgoto out;\n\t}\n\t*pos += len;\n\tret = len;\n```",
      "**On success, read() returns the number of bytes it delivered, not copy_to_user's result.** Returning that result is a classic bug. On success it is 0, and a read() that returns 0 means **end of file (EOF)**.",
      "Never copy more than you have. Limit the length to the size of the kernel data, as b2h_read does with `if (len > msg_len - *pos) len = msg_len - *pos;`.",
    ],
    terms: [
      { term: 'copy_to_user', meaning: 'Safely copies n bytes from kernel memory to a user address. Returns the number of bytes NOT copied.' },
      { term: 'put_user', meaning: 'Safely writes one simple value to a user address. Returns 0 or -EFAULT.' },
      { term: 'End of file (EOF)', meaning: 'What a read() return value of 0 means to the caller: there is no more data.' },
      { term: 'SMAP', meaning: 'Supervisor Mode Access Prevention: a CPU feature that makes kernel accesses to user pages fault unless explicitly allowed (stac/clac on x86).' },
      { term: 'Exception table', meaning: 'A kernel table of instructions allowed to fault, each with fix-up code to run instead of an Oops.' },
    ],
    lab: { id: 'm12-boundary', props: { listing: 'chardev' }, caption: 'Pick copy_to_user, an address and a length (or use a preset), and step through the range check, the page-by-page copy and the fault fix-up. Try the read-only page: reading it is fine, writing it faults.' },
    program: { code: "#include <stdio.h>\n\n// A user-space model of copy_to_user (example addresses). The process may write\n// only the page at 0x5000; the page at 0x6000 is read-only.\nstatic char page_5000[4096];\n\nunsigned long copy_to_user_model(unsigned long to, const char *from, unsigned long n) {\n    unsigned long done = 0;\n    while (done < n && to + done >= 0x5000 && to + done < 0x6000) {\n        page_5000[to + done - 0x5000] = from[done];\n        done++;\n    }                                   // a write fault at 0x6000 stops the copy\n    return n - done;                    // bytes NOT copied\n}\n\nlong driver_read(unsigned long ubuf, unsigned long len) {\n    static const char msg[] = \"hello from the kernel\";\n    if (len > sizeof msg)\n        len = sizeof msg;               // at most what we have\n    unsigned long left = copy_to_user_model(ubuf, msg, len);\n    printf(\"  copy_to_user: %lu of %lu bytes not copied\\n\", left, len);\n    if (left)\n        return -14;                     // -EFAULT\n    return (long)len;                   // bytes read, not the copy's result\n}\n\nint main(void) {\n    printf(\"read(0x5f00, 64) = %ld\\n\", driver_read(0x5f00, 64));\n    printf(\"read(0x5ff0, 64) = %ld\\n\", driver_read(0x5ff0, 64));\n    printf(\"user sees: \\\"%s\\\"\\n\", page_5000 + 0xf00);\n    return 0;\n}\n", note: 'A user-space model with example addresses: the process may write only the page at 0x5000. Step driver_read for 0x5ff0: 16 bytes fit before 0x6000, the next byte faults, copy_to_user_model returns 6, and driver_read returns -14 (-EFAULT). For 0x5f00 the copy is complete and driver_read returns the byte count, 22.' },
    internals: [
      "**Open the gate.** On x86 with **SMAP**, the CPU faults whenever kernel code touches a user page, even a valid one. The copy routines briefly lift that protection (the stac and clac instructions) only around the copy itself. An accidental direct dereference of a user pointer anywhere else faults at once.",
      "**Fault and fix up.** The copy routines are listed in the kernel's **exception table**. When one of their instructions faults, the page-fault handler finds the instruction there and resumes at its fix-up code, which returns the count of bytes left. Without that entry the same fault would be an Oops. The real routines copy in chunks, so on a fault the returned count may be somewhat larger than the exact number that could have been copied. Callers must only rely on 0 meaning complete.",
      "**Initialise.** Anything copied to user space must be fully initialised. A structure with padding bytes, copied with copy_to_user, leaks whatever old kernel data sat in the padding. Clear it first (kzalloc, or memset before filling in the fields).",
    ],
    experiments: [
      "Example 1: `copy_to_user(ubuf, msg, 22)` into a writable buffer returns 0, and read() returns 22. The program receives 22 bytes.",
      "Example 2: the user buffer starts 16 bytes before a read-only page. copy_to_user writes 16 bytes, faults on the 17th, and returns 6 for a 22-byte copy. The driver returns -EFAULT, and the program's read() returns -1 with errno EFAULT.",
      "Example 3: `if (put_user(42, (int __user *)arg)) return -EFAULT;` writes one int to user space, as an ioctl often does to return a value. put_user returns 0 or -EFAULT.",
      "In the program, add a call driver_read(0x5000, 5). Predict both lines it prints, and what the last line shows.",
    ],
    debug: {
      brief: "A model of a char driver's read(). It copies the message to user space and returns. Every copy succeeds, yet `cat /dev/b2h0` prints nothing at all.",
      code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL of a character driver's read() and of cat reading from it.\n// copy_to_user_model behaves like copy_to_user: returns bytes NOT copied.\nstatic unsigned long copy_to_user_model(char *to, const char *from, unsigned long n) {\n    memcpy(to, from, n);\n    return 0;                                      // success: nothing left uncopied\n}\n\nstatic const char msg[] = \"hello from the kernel\\n\";\n\nstatic long b2h_read(char *ubuf, unsigned long len, long *pos) {\n    if (*pos >= (long)strlen(msg))\n        return 0;\n    if (len > strlen(msg) - *pos)\n        len = strlen(msg) - *pos;\n    long ret = copy_to_user_model(ubuf, msg + *pos, len);   // BUG\n    *pos += len;\n    return ret;\n}\n\nint main(void) {\n    char buf[64];\n    long pos = 0;\n    long n = b2h_read(buf, sizeof buf, &pos);\n    printf(\"read returned %ld\\n\", n);\n    if (n == 0)\n        printf(\"cat sees end of file and prints nothing\\n\");\n    return 0;\n}\n",
      hint: "What does copy_to_user return on success, and what does read() have to return?",
      rootCause: "The driver returns copy_to_user's result, the number of bytes NOT copied. On success that is 0, and a read() that returns 0 means end of file. cat stops immediately and prints nothing, although the data was copied into its buffer.",
      fix: "Check the result and return the byte count: `if (copy_to_user(ubuf, msg + *pos, len)) return -EFAULT; *pos += len; return len;`",
    },
    quiz: [
      { q: "copy_to_user(buf, data, 32) returns 16. What does that mean?", options: ["16 bytes were not copied (at most 16 were copied)", "16 bytes were copied successfully", "The call succeeded with 16 extra bytes", "Error code 16"], answer: 0, explain: "The return value counts the bytes NOT copied. The driver should return -EFAULT." },
      { q: "A driver's read() ends with `return copy_to_user(ubuf, msg, len);`. The copy succeeds. What does the calling program see?", options: ["read() returns 0: end of file", "read() returns len", "read() returns -1 with EFAULT", "read() returns 1"], answer: 0, explain: "On success copy_to_user returns 0, and that 0 becomes read()'s result, which means end of file." },
      { q: "Why can't a driver just `memcpy(ubuf, data, n)`?", options: ["The user pointer is untrusted: it may be unmapped or point into the kernel, and with SMAP the access faults", "memcpy is too slow", "memcpy does not exist in the kernel", "It works the same"], answer: 0, explain: "Direct access skips the range check and the fault fix-up; the result is an Oops at best and a security hole at worst." },
      { q: "Can an interrupt handler call copy_to_user?", options: ["No: the copy may sleep, and there is no meaningful user address space in interrupt context", "Yes, if the buffer is small", "Only with GFP_ATOMIC", "Only on x86"], answer: 0, explain: "User access needs process context: the right process's memory, and the ability to sleep for a page fault." },
    ],
    practical: { task: "In the program, what does driver_read(0x5ff0, 64) return?", accept: ['-14', '-efault'], hint: "Only 16 of the 22 bytes fit before the read-only page.", explain: "-14 (-EFAULT): 6 bytes could not be copied, so the read fails." },
  }),
];
