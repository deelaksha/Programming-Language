import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 14, status: 'ready' });

// m14-lowspeed split into 4 parts: GPIO -> I2C -> SPI -> UART.
// Every program is a user-space MODEL that prints the bits a controller would use; nothing drives pins.
// Kernel APIs checked against Linux v6.6 headers (include/linux/gpio/consumer.h, i2c.h, spi/spi.h,
// serdev.h, include/uapi/linux/spi/spi.h) and drivers/gpio/gpiolib.c.
export const parts: Lesson[] = [
  L({
    id: 'm14-lowspeed.1', title: 'GPIO: active-low pins and debouncing',
    summary: 'A GPIO is one digital pin that software drives or reads. Active-low wiring inverts its meaning, and mechanical switches need debouncing.',
    prerequisites: ['m14-platform', 'm1-shifts'],
    intro: [
      'Not every device needs PCIe. LEDs, reset lines, buttons and "module present" signals are single wires. A **GPIO** (general-purpose input/output) is a pin that software can set high or low (output) or read (input). A GPIO controller usually packs 32 pins into one data register, one bit per pin. So setting a pin is the bit masking you already know.',
      'Many signals are **active-low**: the "on" or "asserted" state is the low voltage. A button wired between the pin and ground, with a **pull-up resistor**, reads 1 when released and 0 when pressed. The pin reads upside down: the physical level (0) and the logical meaning ("pressed", 1) are opposites. **Never mix up the physical vs logical value.**',
      'A mechanical contact does not close cleanly. For a few milliseconds it **bounces** between open and closed, so a naive reader sees one press as several. **Debouncing** accepts a new level only after it has stayed the same for a while, for example for several samples in a row. The bounce / debouncing pair is the reason one press counts once.',
    ],
    terms: [
      { term: 'GPIO', meaning: 'A general-purpose digital pin that software can drive or read.' },
      { term: 'Active-low', meaning: 'A signal whose asserted (true) state is the low voltage level.' },
      { term: 'Pull-up resistor', meaning: 'A resistor that holds a line high when nothing drives it low.' },
      { term: 'Physical vs logical value', meaning: 'The voltage level on the pin versus what it means ("asserted"). They differ for active-low pins.' },
      { term: 'Bounce / debouncing', meaning: 'A switch contact flickering for a few ms, and filtering that flicker so one press counts once.' },
    ],
    program: {
      note: 'A MODEL: raw[] is the pin level of an active-low button sampled every 1 ms, with bounce on the press. The program counts raw falling edges (what a naive reader sees) and reports a change only after 3 equal samples in a row. Watch t=2 to t=5: the bounce is ignored.',
      code: `#include <stdio.h>

// MODEL: active-low button sampled every 1 ms (1 = released, 0 = pressed).
int raw[12] = { 1, 1, 0, 1, 0, 0, 0, 0, 0, 1, 1, 1 };

int main(void) {
    int stable = 1, last = 1, count = 0, edges = 0;
    for (int t = 0; t < 12; t++) {
        if (t > 0 && raw[t - 1] == 1 && raw[t] == 0) edges++;   // naive press count
        count = (raw[t] == last) ? count + 1 : 1;
        last = raw[t];
        if (count == 3 && raw[t] != stable) {                   // 3 equal samples
            stable = raw[t];
            printf("t=%2d ms: pin %d -> logical %d (%s)\\n", t, stable, !stable,
                   stable ? "released" : "pressed");
        }
    }
    printf("raw falling edges: %d, real presses: 1\\n", edges);
    return 0;
}
`,
    },
    internals: [
      '**Describe.** The device tree line `reset-gpios = <&gpio0 5 GPIO_ACTIVE_LOW>;` marks the pin active-low.',
      '**Get.** Linux GPIO consumers use descriptors (Linux 6.6, include/linux/gpio/consumer.h): `struct gpio_desc *reset = devm_gpiod_get(dev, "reset", GPIOD_OUT_HIGH);` then `gpiod_set_value_cansleep(reset, 0);`. **The values are logical**, and gpiolib inverts them for the driver. So GPIOD_OUT_HIGH on an active-low reset line asserts reset by driving the pin to 0 V, and `gpiod_get_value()` returns the logical value with the active-low flag applied.',
      '**Debounce.** `gpiod_set_debounce(desc, usec)` asks the GPIO controller to filter in hardware (the time is in microseconds). It returns an error if the controller cannot. Drivers such as gpio-keys then fall back to a software timer, the same idea as the program.',
      '**Controller.** The GPIO controller itself is often a memory-mapped device with data, direction and interrupt registers, and a pin can raise an interrupt on an edge (`gpiod_to_irq()`). User space should use the GPIO character device /dev/gpiochipN (through libgpiod); the old /sys/class/gpio export interface and global GPIO numbers are deprecated.',
    ],
    experiments: [
      'Example 1: a GPIO data register holds 0x00. Setting pin 3 is `reg |= 1 << 3` (0x08), setting pin 5 is `reg |= 1 << 5` (0x28), clearing pin 3 is `reg &= ~(1 << 3)` (0x20). Each pin is one bit.',
      'Example 2: an LED is wired active-low (pin to LED to 3.3 V), so writing physical 0 lights it. A driver that declared the line GPIO_ACTIVE_LOW calls gpiod_set_value(led, 1) to light it, and gpiolib drives the pin to 0.',
      'Example 3: with raw = 1 1 0 1 0 0 0 0 0 1 1 1, a naive reader counts the 1→0 changes at t=2 and t=4: two presses. The debounced reader waits for 3 equal samples. It reports one press at t=6 and one release at t=11.',
      'Change the threshold in the program from 3 to 6 and run it. Is the press still reported? (Count the longest run of 0s in raw[].)',
    ],
    debug: {
      brief: 'A "factory reset" button is wired active-low. The program should report the button as not pressed while nobody touches it, but it reports "pressed" all the time. Run the model.',
      code: `#include <stdio.h>

// MODEL: the pin level read from the GPIO data register (bit 4).
int main(void) {
    int reg = 0x10;                      // nobody is pressing: pull-up keeps bit 4 high
    int pressed = (reg >> 4) & 1;        // physical level used as "pressed"
    printf("button %s\\n", pressed ? "pressed" : "not pressed");
    return 0;
}
`,
      hint: 'For an active-low button, which voltage level means "pressed"?',
      rootCause: 'The button pulls the pin to 0 V when pressed; the pull-up holds it at 1 otherwise. The code treats the physical level 1 as "pressed", so the logic is inverted.',
      fix: 'int pressed = !((reg >> 4) & 1); In a kernel driver, declare the line GPIO_ACTIVE_LOW in the device tree and use gpiod_get_value(), which returns the logical value.',
    },
    quiz: [
      { q: 'An active-low button with a pull-up is pressed. What level does the pin read?', options: ['0 (low)', '1 (high)', 'It alternates', 'It depends on the GPIO controller'], answer: 0, explain: 'Pressing connects the pin to ground, so it reads 0. Released, the pull-up makes it read 1.' },
      { q: 'What does this print?', code: `int reg = 0;\nreg |= 1 << 3;\nreg |= 1 << 5;\nreg &= ~(1 << 3);\nprintf("0x%02x\\n", reg);`, options: ['0x20', '0x28', '0x08', '0x00'], answer: 0, explain: 'Pins 3 and 5 are set (0x28), then pin 3 is cleared, leaving bit 5: 0x20.' },
      { q: 'A reset line is declared GPIO_ACTIVE_LOW. The driver calls gpiod_set_value(reset, 1). What voltage does the pin get?', options: ['Low: logical 1 is the asserted state, which is 0 V for an active-low line', 'High: 1 always means high', 'It is left floating', 'The call fails'], answer: 0, explain: 'gpiod_* values are logical; gpiolib inverts them for active-low lines.' },
      { q: 'Why does a mechanical button need debouncing?', options: ['Its contacts open and close several times in the first milliseconds of a press', 'GPIO pins lose their value over time', 'The pull-up resistor is too weak', 'Interrupts cannot be used with buttons'], answer: 0, explain: 'Contact bounce produces several edges per press; debouncing waits until the level is stable.' },
    ],
    practical: { task: 'An active-low "module present" pin reads physical level 0. Is the module present? (yes or no)', accept: ['yes', 'y', 'present'], hint: 'Active-low: low means asserted.', explain: 'Yes. The asserted state of an active-low signal is the low level, so 0 means "present".' },
  }),

  L({
    id: 'm14-lowspeed.2', title: 'I2C: addresses, START/STOP and ACK',
    summary: 'I2C shares two wires among many devices. Each transaction starts with START, then a byte holding the 7-bit address shifted left plus a read/write bit, then an ACK.',
    prerequisites: ['m14-lowspeed.1'],
    intro: [
      '**I2C** connects many slow chips over two shared wires: **SCL** (clock, driven by the controller) and **SDA** (data). Think of a party line: everyone hears everything, and each chip answers only to its own name. Temperature sensors, EEPROMs with a board\'s serial number, power controllers and the management interface of SFP optical modules all sit on I2C. Typical clock rates are 100 kHz and 400 kHz. Both lines are **open-drain**, so several devices can share them safely.',
      'A transaction begins with a **START** condition (SDA falls while SCL is high) and ends with a **STOP** (SDA rises while SCL is high). The first byte after START selects the device. **The address byte is the 7-bit address in the top 7 bits plus the R/W bit in bit 0** (0 = write, 1 = read). In C that byte is `addr << 1 | rw`. Bytes are sent most significant bit first.',
      'After every byte the receiver answers in a ninth clock. Pulling SDA low is an **ACK** ("got it"); leaving it high is a **NACK**. If no device has the address, nobody pulls SDA low, and the controller sees a NACK right after the address byte.',
    ],
    terms: [
      { term: 'I2C (SCL, SDA)', meaning: 'Two-wire shared bus with open-drain lines, 7-bit addresses and ACK bits.' },
      { term: 'Open-drain', meaning: 'An output that can only pull a line low, while a resistor pulls it high. Lets several devices share a wire safely.' },
      { term: 'START / STOP', meaning: 'SDA falling or rising while SCL is high: the start and end of a transaction.' },
      { term: 'R/W bit', meaning: 'Bit 0 of the address byte: 0 for a write, 1 for a read.' },
      { term: 'ACK / NACK', meaning: 'The receiver pulls SDA low in the ninth clock to acknowledge a byte; leaving it high is a NACK.' },
    ],
    lab: { id: 'm14-serial', props: { proto: 'i2c' }, caption: 'Step an I2C register write bit time by bit time: START, the address byte with its R/W bit, ACK from the target, register and data bytes, STOP.' },
    program: {
      note: 'A MODEL that prints the bits of an I2C register write (write 0xa5 to register 0x10 of the device at 0x50): S is START, A is the target\'s ACK, P is STOP. Watch the first byte: 0x50 shifted left one place, with R/W = 0 in bit 0.',
      code: `#include <stdio.h>

// MODEL: the bits a controller sends for one I2C register write.
void send_byte(int b) {
    for (int i = 7; i >= 0; i--) putchar(((b >> i) & 1) ? '1' : '0');   // MSB first
    printf(" A ");                                                    // target ACKs
}

int main(void) {
    int addr = 0x50, reg = 0x10, data = 0xa5;
    int first = (addr << 1) | 0;           // 7-bit address, then R/W = 0 (write)
    printf("write address byte 0x%02x, read address byte 0x%02x\\n", first, (addr << 1) | 1);
    printf("S ");
    send_byte(first);
    send_byte(reg);
    send_byte(data);
    printf("P\\n");
    return 0;
}
`,
    },
    internals: [
      '**Wires.** Both lines are open-drain with pull-up resistors: a device can only pull a line low or let go. That is why ACK is "pull low", and why a slow device can hold SCL low to make the controller wait (**clock stretching**). Addresses 0x00–0x07 and 0x78–0x7F are reserved by the I2C specification, so normal devices use 0x08–0x77.',
      '**Register read.** Reading a register is two steps in one transaction. Write the register number, then send a **repeated START** (a START without a STOP before it) and the address byte with R/W = 1. The target sends the data. The controller NACKs the last byte it wants and sends STOP.',
      '**Kernel call.** In Linux 6.6, `i2c_smbus_read_byte_data(client, reg)` performs exactly this sequence and returns the byte, or a negative error code. A NACK on the address typically gives -ENXIO, though the exact code depends on the controller driver.',
      '**Driver and tools.** An I2C client driver in Linux 6.6 has `int probe(struct i2c_client *client)` in its `struct i2c_driver` and is registered with `module_i2c_driver()`. `client->addr` holds the 7-bit address; the core adds the R/W bit. From user space, `i2cdetect`, `i2cget` and `i2cset` (i2c-tools) use /dev/i2c-N and also show 7-bit addresses.',
    ],
    experiments: [
      'Example 1: a real-time clock at 7-bit address 0x68. Write byte: 0x68 << 1 | 0 = 0xd0. Read byte: 0x68 << 1 | 1 = 0xd1.',
      'Example 2: a datasheet says "device address 0xA0 (write), 0xA1 (read)". That is the 8-bit form, already shifted. The 7-bit address is 0xA0 >> 1 = 0x50. Linux, the device tree (reg = <0x50>) and i2cdetect all use that form.',
      'Example 3: the controller sends 0xa0 and no device is at 0x50. Nobody pulls SDA low in the ninth clock, so the controller sees a NACK and sends STOP. The transfer fails with a negative error code.',
      'In the lab, change the address to 0x68 and step to the ninth clock of the first byte. What does SDA do there?',
    ],
    debug: {
      brief: 'A new EEPROM driver gets NACK on every access to the chip at 7-bit address 0x50. The developer builds the address byte by hand. Run the model.',
      code: `#include <stdio.h>

int main(void) {
    int addr = 0x50;                     // 7-bit address from the board schematic
    int byte = addr | 0;                 // address byte for a write
    printf("address byte 0x%02x -> targets 7-bit address 0x%02x\\n", byte, byte >> 1);
    return 0;
}
`,
      hint: 'Where in the address byte do the 7 address bits go, and where does the R/W bit go?',
      rootCause: 'The 7-bit address belongs in bits 7–1 of the byte, with R/W in bit 0. Without the shift the byte is 0x50, which on the wire means address 0x28 with R/W = 0. No device answers at 0x28, so every transfer is NACKed.',
      fix: 'int byte = (addr << 1) | 0; gives 0xa0. In a Linux driver, pass the 7-bit address and let the I2C core add the R/W bit.',
    },
    quiz: [
      { q: 'What does this print?', code: `int addr = 0x50;\nprintf("0x%02x\\n", (addr << 1) | 1);`, options: ['0xa1', '0x51', '0xa0', '0x28'], answer: 0, explain: '0x50 << 1 = 0xa0, and | 1 sets the R/W bit for a read: 0xa1.' },
      { q: 'What does the target do in the ninth clock of a byte it received correctly?', options: ['Pulls SDA low (ACK)', 'Drives SDA high', 'Stops the clock forever', 'Sends a STOP'], answer: 0, explain: 'ACK is SDA low during the ninth clock; a high level there is a NACK.' },
      { q: 'How is a START condition made?', options: ['SDA falls while SCL is high', 'SCL falls while SDA is high', 'SDA rises while SCL is high', 'Both lines go low together'], answer: 0, explain: 'Data normally changes only while SCL is low. SDA changing while SCL is high is a START (falling) or STOP (rising).' },
      { q: 'A datasheet gives the write address as 0xD0. What 7-bit address goes in the device tree?', options: ['0x68', '0xd0', '0xd1', '0x1a'], answer: 0, explain: '0xD0 is the 8-bit form; 0xD0 >> 1 = 0x68.' },
    ],
    practical: { task: 'An I2C device has the 7-bit address 0x50. Which byte (in hex) goes on the wire to start a read from it?', accept: ['0xa1', 'a1', '161'], hint: '(address << 1) | 1.', explain: '(0x50 << 1) | 1 = 0xA1. For a write it is 0xA0.' },
  }),

  L({
    id: 'm14-lowspeed.3', title: 'SPI: chip select and modes 0–3',
    summary: 'SPI moves one bit each way on every clock and selects the device with a chip-select line. Clock polarity and phase (mode 0–3) must match the device.',
    prerequisites: ['m14-lowspeed.2'],
    intro: [
      '**SPI** is faster and simpler than I2C. It uses four wires: **SCLK** (clock, from the controller), **MOSI** (controller to device), **MISO** (device to controller) and a **chip select** (CS, usually active-low) for each device. There are no addresses and no ACKs. Pulling one device\'s CS low selects it, and the others ignore the bus.',
      'SPI is **full duplex**. On each clock, one bit goes out on MOSI and one bit comes in on MISO, like two people swapping cards one at a time: **sending a byte always receives a byte.** Flash chips, displays and many ADCs use SPI, often at tens of MHz.',
      'Devices differ in when they expect the clock to idle and on which edge data is sampled. Two settings, **CPOL / CPHA**, describe it. CPOL is the clock polarity: 0 = clock idles low, 1 = idles high. CPHA is the clock phase: 0 = sample on the first edge after CS goes low, 1 = sample on the second. Together they give the **SPI mode**: **mode = CPOL × 2 + CPHA**, so modes 0 to 3.',
    ],
    terms: [
      { term: 'SPI (SCLK, MOSI, MISO, CS)', meaning: 'Four-wire full-duplex bus. A chip-select line chooses the device.' },
      { term: 'Chip select (CS)', meaning: 'A per-device line, usually active-low, that selects which device takes part.' },
      { term: 'Full duplex', meaning: 'Both directions transfer at the same time: one bit each way per clock.' },
      { term: 'CPOL / CPHA', meaning: 'Clock polarity (idle level) and clock phase (first or second edge samples data).' },
      { term: 'SPI mode', meaning: 'CPOL × 2 + CPHA, a number 0–3 that a device\'s datasheet specifies.' },
    ],
    lab: { id: 'm14-serial', props: { proto: 'spi' }, caption: 'Step an SPI mode 0 byte exchange: CS goes low, and on every clock one MOSI bit goes out while one MISO bit comes in.' },
    program: {
      note: 'Prints the four SPI modes from CPOL and CPHA, then the bit pairs of one full-duplex byte exchange (controller sends 0x9f, the device sends 0x3c, both MSB first). Watch that each clock moves one bit in each direction.',
      code: `#include <stdio.h>

int main(void) {
    for (int mode = 0; mode < 4; mode++) {
        int cpol = (mode >> 1) & 1, cpha = mode & 1;
        const char *first = cpol ? "falling" : "rising";    // first edge after idle
        const char *second = cpol ? "rising" : "falling";
        printf("mode %d: CPOL %d CPHA %d, clock idles %s, sample on %s edge\\n",
               mode, cpol, cpha, cpol ? "high" : "low ", cpha ? second : first);
    }
    int mosi = 0x9f, miso = 0x3c;           // one byte each way, MSB first
    printf("MOSI/MISO per clock:");
    for (int i = 7; i >= 0; i--) printf(" %d/%d", (mosi >> i) & 1, (miso >> i) & 1);
    printf("\\n");
    return 0;
}
`,
    },
    internals: [
      '**Mode bits.** In Linux 6.6 the mode bits are defined in include/uapi/linux/spi/spi.h: `SPI_CPHA` is bit 0 and `SPI_CPOL` is bit 1. So `SPI_MODE_0` = 0, `SPI_MODE_1` = SPI_CPHA, `SPI_MODE_2` = SPI_CPOL and `SPI_MODE_3` = SPI_CPOL | SPI_CPHA. The device tree sets them per device with the properties `spi-cpol` and `spi-cpha`, next to `spi-max-frequency`.',
      '**Transfer.** A Linux SPI device driver (`struct spi_driver`, with `int probe(struct spi_device *spi)`) describes each transfer as a `struct spi_transfer` (tx_buf, rx_buf, len). It collects them in a `struct spi_message` and submits it with `spi_sync(spi, &msg)`, which waits for completion. For the common "send a command, read the answer" pattern there is `spi_write_then_read(spi, &cmd, 1, buf, n)`.',
      '**Wrong mode.** A wrong mode usually does not fail loudly. The device and the controller sample at different moments, so the received value is shifted by one bit or garbled, while the transfer itself "succeeds". Checking a known register (such as a flash chip\'s JEDEC ID, command 0x9f) after setting the mode catches it.',
    ],
    experiments: [
      'Example 1: a datasheet says "CPOL = 1, CPHA = 1". Mode = 1 × 2 + 1 = 3. The clock idles high, and data is sampled on the second edge, which is the rising edge.',
      'Example 2: the controller sends 0x9f while the device sends 0x3c. After 8 clocks the controller has sent 1001 1111 and received 0011 1100: one byte each way, in the same 8 clocks.',
      'Example 3: to read a byte from a device, the controller must still send one, often 0x00 or 0xff (a dummy byte). There is no "read only" clock in SPI: clocking is what moves the bits.',
      'In the lab, set MOSI to 0x00 and MISO to 0xa5 and step through. What does the controller receive?',
    ],
    debug: {
      brief: 'A driver computes the SPI mode from the datasheet\'s CPOL = 1, CPHA = 0, and the sensor returns garbage. Run the model.',
      code: `#include <stdio.h>

int main(void) {
    int cpol = 1, cpha = 0;              // from the datasheet
    int mode = (cpha << 1) | cpol;       // SPI mode for the driver
    printf("using SPI mode %d\\n", mode);
    return 0;
}
`,
      hint: 'In Linux, which bit is SPI_CPOL and which is SPI_CPHA?',
      rootCause: 'The bits are swapped. SPI_CPHA is bit 0 and SPI_CPOL is bit 1, so CPOL = 1, CPHA = 0 is mode 2. The code computes mode 1 (clock idles low, samples on the falling edge), so the sensor and the controller sample at different moments and the data is wrong.',
      fix: 'int mode = (cpol << 1) | cpha; which gives 2. In a driver, use the names: spi->mode = SPI_MODE_2; or SPI_CPOL without SPI_CPHA, then call spi_setup(spi).',
    },
    quiz: [
      { q: 'Which SPI mode has CPOL = 0 and CPHA = 1?', options: ['Mode 1', 'Mode 2', 'Mode 0', 'Mode 3'], answer: 0, explain: 'mode = CPOL × 2 + CPHA = 0 + 1 = 1.' },
      { q: 'How does a SPI controller choose which device it talks to?', options: ['It pulls that device\'s chip-select line low', 'It sends a 7-bit address first', 'It waits for an ACK', 'It changes the clock mode'], answer: 0, explain: 'SPI has no addresses; each device has its own chip-select line.' },
      { q: 'What does this print?', code: `int mode = 3;\nprintf("%d %d\\n", (mode >> 1) & 1, mode & 1);`, options: ['1 1', '0 1', '1 0', '3 3'], answer: 0, explain: 'Bit 1 is CPOL and bit 0 is CPHA; mode 3 has both set.' },
      { q: 'The controller sends 2 bytes to a SPI device. How many bytes does it receive in the same transfer?', options: ['2', '0', '1', 'It depends on the device\'s address'], answer: 0, explain: 'SPI is full duplex: every clock moves one bit each way, so 16 clocks also bring in 16 bits.' },
    ],
    practical: { task: 'A datasheet says CPOL = 1 and CPHA = 0. Which SPI mode number is that?', accept: ['2', 'mode 2', 'spi_mode_2'], hint: 'mode = CPOL × 2 + CPHA.', explain: '1 × 2 + 0 = 2: SPI_MODE_2 in Linux.' },
  }),

  L({
    id: 'm14-lowspeed.4', title: 'UART: 8N1 framing',
    summary: 'A UART sends each character as a start bit, 8 data bits LSB first and a stop bit. There is no clock wire, only a baud rate both ends agree on.',
    prerequisites: ['m14-lowspeed.3'],
    intro: [
      'A **UART** is the serial port: one wire per direction (TX and RX) and no clock line. Both ends agree in advance on a **baud rate**, such as 115200 bits per second, and each times the bits with its own clock, like two musicians who agreed on the tempo before playing. It is the console of almost every embedded board and switch.',
      'The line **idles** at 1. A character starts with a **start bit** (0), which tells the receiver "a character begins now". Then come the data bits, **LSB first** (least significant bit first). Finally a **stop bit** (1) returns the line to idle. The common format is **8N1**: 8 data bits, no parity, 1 stop bit. **Every 8N1 character takes 10 bit times.**',
      'With no clock wire, the receiver resynchronises on every start bit. It waits for the falling edge, then samples each bit in the middle of its bit time. Small differences between the two clocks (a few percent) are tolerated within one character.',
    ],
    terms: [
      { term: 'UART', meaning: 'Universal asynchronous receiver/transmitter: serial port with start/stop bits and no clock line.' },
      { term: 'Baud rate', meaning: 'Bit rate of a UART link, agreed in advance, e.g. 115200 bit/s.' },
      { term: 'Start bit / stop bit', meaning: 'The 0 that begins a character and the 1 that ends it and returns the line to idle.' },
      { term: '8N1', meaning: '8 data bits, no parity bit, 1 stop bit: 10 bit times per character.' },
      { term: 'LSB first', meaning: 'Bit 0 of the byte is sent first, bit 7 last.' },
    ],
    lab: { id: 'm14-serial', props: { proto: 'uart' }, caption: 'Step a UART 8N1 character: the line idles high, the start bit pulls it low, the 8 data bits follow LSB first, and the stop bit returns it high.' },
    program: {
      note: 'A MODEL of a UART transmitter: it prints the 10 bits of each character in the order they leave the TX pin (start, 8 data bits LSB first, stop), then the timing at 115200 bit/s. Watch "A" (0x41 = 0100 0001): its data bits appear as 10000010, mirrored.',
      code: `#include <stdio.h>

// MODEL: UART 8N1 frame = start 0, 8 data bits LSB first, stop 1.
void frame(int c) {
    printf("'%c' 0x%02x: 0 ", c, c);
    for (int i = 0; i < 8; i++) putchar(((c >> i) & 1) ? '1' : '0');
    printf(" 1\\n");
}

int main(void) {
    frame('A');
    frame('O');
    frame('K');
    int baud = 115200;
    printf("%d bit/s / 10 bits per character = %d characters/s\\n", baud, baud / 10);
    printf("one bit lasts %d ns\\n", 1000000000 / baud);
    return 0;
}
`,
    },
    internals: [
      '**Clock.** A UART controller has a shift register and a baud-rate divider: the input clock divided by a programmed value gives the bit rate. On 16550-compatible UARTs (the classic PC COM port at I/O port 0x3f8) the clock is divided by 16 × the divisor. The receiver samples the line many times per bit to find the middle of each bit.',
      '**Driver.** Linux serial drivers plug into serial_core and appear as /dev/ttyS*, /dev/ttyAMA* or /dev/ttyUSB*. User programs set the baud rate and 8N1 through termios.',
      '**Attached device.** Kernel drivers for a device attached to a UART (a Bluetooth or GNSS chip, for example) use **serdev** (Linux 6.6, include/linux/serdev.h). That means a `struct serdev_device_driver` with `probe(struct serdev_device *)`, then `serdev_device_open()`, `serdev_device_set_baudrate()`, `serdev_device_write_buf()`, and a `receive_buf` callback in `struct serdev_device_ops` for incoming bytes.',
      '**Errors.** Other formats exist: 7E1 (7 data bits, even parity, 1 stop bit) or 8N2. A receiver that sees 0 where it expects the stop bit reports a **framing error**. A common cause is a wrong baud rate on one side, which also shows up as garbage characters on the console.',
    ],
    experiments: [
      'Example 1: "A" is 0x41 = 0100 0001. LSB first, the data bits are 1000 0010. The full frame on the wire is 0 10000010 1.',
      'Example 2: "\\n" is 0x0a = 0000 1010. LSB first: 0101 0000. Its only 1 bits are bit 1 and bit 3. They appear second and fourth, not near the right end as in the hex form.',
      'Example 3: at 9600 bit/s, 8N1 gives 9600 / 10 = 960 characters per second. A 1000-character boot log takes just over a second.',
      'Add frame(\'U\') to the program (0x55 = 0101 0101). Why do engineers like this character for measuring a baud rate with an oscilloscope?',
    ],
    debug: {
      brief: 'A bit-banged UART transmitter (software toggling a GPIO) sends "A", but the terminal shows a different character. Run the model.',
      code: `#include <stdio.h>

// MODEL: the bits the software puts on the TX pin, and what an 8N1 receiver rebuilds.
int main(void) {
    int c = 'A', rx = 0;
    printf("0 ");
    for (int i = 7; i >= 0; i--) {                 // send the data bits
        int bit = (c >> i) & 1;
        putchar(bit ? '1' : '0');
        rx |= bit << (7 - i);                      // receiver: first bit is bit 0
    }
    printf(" 1 -> receiver gets 0x%02x\\n", rx);
    return 0;
}
`,
      hint: 'Which bit of the byte does a UART send first, and which does this loop send first?',
      rootCause: 'The loop sends bit 7 first (MSB first), but UART is LSB first: the receiver stores the first data bit as bit 0. 0x41 = 0100 0001 arrives mirrored as 1000 0010 = 0x82, which the terminal does not show as "A".',
      fix: 'Send bit 0 first: for (int i = 0; i < 8; i++) { int bit = (c >> i) & 1; ... }.',
    },
    quiz: [
      { q: 'How many bit times does one UART 8N1 character take?', options: ['10', '8', '9', '11'], answer: 0, explain: '1 start + 8 data + 1 stop = 10.' },
      { q: 'A UART sends 0x41 ("A"). Which data bit is sent first?', options: ['Bit 0 (1)', 'Bit 7 (0)', 'The parity bit', 'The stop bit'], answer: 0, explain: 'UART is LSB first: bit 0 of 0x41 is 1. I2C and (usually) SPI are MSB first.' },
      { q: 'What does this print?', code: `int baud = 115200;\nprintf("%d\\n", baud / 10);`, options: ['11520', '115200', '14400', '12800'], answer: 0, explain: '10 bit times per 8N1 character: 115200 / 10 = 11520 characters per second at most.' },
      { q: 'What level does an idle UART line have?', options: ['1 (high)', '0 (low)', 'It alternates every bit time', 'Floating'], answer: 0, explain: 'The line idles at 1; the start bit (0) marks the beginning of a character, and the stop bit (1) returns to idle.' },
    ],
    practical: { task: 'Write the 10-bit UART 8N1 frame for "A" (0x41) in the order the bits leave the pin, start bit first, without spaces.', accept: ['0100000101', '0 10000010 1'], hint: 'Start 0, then 0x41 LSB first, then stop 1.', explain: '0x41 = 0100 0001; LSB first is 10000010. With start and stop: 0 10000010 1 = 0100000101.' },
  }),
];
