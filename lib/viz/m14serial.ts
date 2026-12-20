/**
 * Bit-level timing of three low-speed serial links (Module 14): an I2C register write, an SPI mode-0
 * full-duplex byte, and a UART 8N1 character. Each slot is one bit time split into two halves, so that
 * clock edges and the I2C START/STOP conditions (SDA changing while SCL is high) can be drawn.
 */

export type Proto = 'i2c' | 'spi' | 'uart';
export interface Slot {
  label: string;              // short text under the slot (A6, R/W, ACK, D0…)
  group: string;              // which field it belongs to (address, register, data…)
  lv: Record<string, [number, number]>;   // level of each line in the first and second half
  by: 'controller' | 'target' | 'both' | 'idle';
  note: string;
}
export interface Trace { lines: string[]; slots: Slot[] }

const bitsMsb = (v: number, n: number) => Array.from({ length: n }, (_, k) => (v >> (n - 1 - k)) & 1);

/** I2C: write `data` to register `reg` of the target at 7-bit address `addr`. Every byte is acknowledged here. */
export function i2cWrite(addr: number, reg: number, data: number): Trace {
  const slots: Slot[] = [];
  slots.push({ label: 'S', group: 'start', by: 'controller', lv: { SCL: [1, 1], SDA: [1, 0] },
    note: 'START: the controller pulls SDA low while SCL is high. Data bits never change while SCL is high, so this pattern can only mean "a transaction begins".' });
  const byte = (v: number, group: string, names: string[], what: string) => {
    bitsMsb(v, 8).forEach((b, k) => slots.push({ label: names[k], group, by: 'controller', lv: { SCL: [0, 1], SDA: [b, b] },
      note: `${what}: bit ${names[k]} = ${b}. The controller sets SDA while SCL is low; the target samples it while SCL is high. Bytes go most significant bit first.` }));
    slots.push({ label: 'ACK', group, by: 'target', lv: { SCL: [0, 1], SDA: [0, 0] },
      note: 'ACK: the controller releases SDA (it is open-drain, pulled up to 1) and the target pulls it low during the ninth clock to say "received". A 1 here (NACK) would mean nobody answered, or the target refused the byte.' });
  };
  byte((addr << 1) | 0, 'address', ['A6', 'A5', 'A4', 'A3', 'A2', 'A1', 'A0', 'W'],
    `Address byte 0x${((addr << 1) & 0xff).toString(16).padStart(2, '0')} = 7-bit address 0x${addr.toString(16).padStart(2, '0')} shifted left, plus R/W = 0 (write)`);
  byte(reg, 'register', ['R7', 'R6', 'R5', 'R4', 'R3', 'R2', 'R1', 'R0'], `Register number 0x${reg.toString(16).padStart(2, '0')} inside the target`);
  byte(data, 'data', ['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'], `Data 0x${data.toString(16).padStart(2, '0')} for that register`);
  slots.push({ label: 'P', group: 'stop', by: 'controller', lv: { SCL: [0, 1], SDA: [0, 1] },
    note: 'STOP: with SCL high, the controller lets SDA rise. The bus is free again. In Linux this whole sequence is one call: i2c_smbus_write_byte_data(client, reg, data).' });
  return { lines: ['SCL', 'SDA'], slots };
}

/** SPI mode 0 (CPOL = 0, CPHA = 0): controller sends `out`, target answers `in` at the same time. */
export function spiXfer(out: number, inp: number): Trace {
  const slots: Slot[] = [];
  slots.push({ label: 'CS↓', group: 'select', by: 'controller', lv: { CS: [1, 0], SCLK: [0, 0], MOSI: [0, 0], MISO: [0, 0] },
    note: 'The controller pulls this target\'s chip-select (CS, active low) down. Only the selected target drives MISO; every other target ignores the clock.' });
  const o = bitsMsb(out, 8), i = bitsMsb(inp, 8);
  for (let k = 0; k < 8; k++) slots.push({ label: `b${7 - k}`, group: 'byte', by: 'both', lv: { CS: [0, 0], SCLK: [0, 1], MOSI: [o[k], o[k]], MISO: [i[k], i[k]] },
    note: `Bit ${7 - k}: MOSI = ${o[k]} (controller → target) and MISO = ${i[k]} (target → controller). In mode 0 both sides put the bit out while SCLK is low and sample it on the rising edge. SPI is full duplex: a byte goes out and a byte comes in at the same time.` });
  slots.push({ label: 'CS↑', group: 'select', by: 'controller', lv: { CS: [0, 1], SCLK: [0, 0], MOSI: [0, 0], MISO: [0, 0] },
    note: `CS goes high: the transfer is over. The controller sent 0x${out.toString(16).padStart(2, '0')} and received 0x${inp.toString(16).padStart(2, '0')}. There is no address and no ACK: the chip-select line chooses the target, and nothing confirms that it listened.` });
  return { lines: ['CS', 'SCLK', 'MOSI', 'MISO'], slots };
}

/** UART 8N1: start bit, 8 data bits least significant first, no parity, 1 stop bit. */
export function uartChar(v: number): Trace {
  const slots: Slot[] = [];
  slots.push({ label: 'idle', group: 'idle', by: 'idle', lv: { TX: [1, 1] }, note: 'Idle: the line rests at 1 (mark). There is no clock wire: both ends must agree on the baud rate beforehand, for example 115200 bit/s, so one bit lasts about 8.68 µs.' });
  slots.push({ label: 'start', group: 'start', by: 'controller', lv: { TX: [0, 0] }, note: 'Start bit (0): the falling edge tells the receiver a character begins. It then samples each following bit near its middle, timed by its own clock.' });
  for (let k = 0; k < 8; k++) {
    const b = (v >> k) & 1;
    slots.push({ label: `D${k}`, group: 'data', by: 'controller', lv: { TX: [b, b] }, note: `Data bit ${k} = ${b}. UART sends the least significant bit first (the opposite of I2C and usual SPI).` });
  }
  slots.push({ label: 'stop', group: 'stop', by: 'controller', lv: { TX: [1, 1] }, note: `Stop bit (1): the line returns to idle. If the receiver sees 0 here it reports a framing error, usually a sign of a wrong baud rate. Character 0x${v.toString(16).padStart(2, '0')}${v >= 32 && v < 127 ? ` ('${String.fromCharCode(v)}')` : ''} took 10 bit times for 8 bits of data.` });
  return { lines: ['TX'], slots };
}

export function trace(p: Proto, a: number, b: number, c: number): Trace {
  return p === 'i2c' ? i2cWrite(a & 0x7f, b & 0xff, c & 0xff) : p === 'spi' ? spiXfer(b & 0xff, c & 0xff) : uartChar(b & 0xff);
}
