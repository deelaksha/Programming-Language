'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { Proto, trace } from '@/lib/viz/m14serial';

const W = 34, ROW = 40, LEFT = 56, TOP = 26;
const NAMES: Record<Proto, string> = { i2c: 'I2C register write', spi: 'SPI mode 0 byte', uart: 'UART 8N1 character' };

function HexIn({ label, value, set, max }: { label: string; value: number; set: (v: number) => void; max: number }) {
  return <label className="small">{label} 0x<input className="mono m14-in m14-in-s" value={value.toString(16)} maxLength={2}
    onChange={e => { const v = parseInt(e.target.value || '0', 16); if (!Number.isNaN(v)) set(Math.min(max, v)); }} aria-label={`${label} in hex`} /></label>;
}

export function SerialLab({ proto: initial = 'i2c' }: { proto?: Proto }) {
  const [proto, setProto] = useState<Proto>(initial);
  const [addr, setAddr] = useState(0x50);
  const [reg, setReg] = useState(0x10);
  const [data, setData] = useState(0xa5);
  const [spiOut, setSpiOut] = useState(0x9f);
  const [spiIn, setSpiIn] = useState(0x3c);
  const [ch, setCh] = useState(0x41);
  const t = useMemo(() => proto === 'i2c' ? trace('i2c', addr, reg, data) : proto === 'spi' ? trace('spi', 0, spiOut, spiIn) : trace('uart', 0, ch, 0), [proto, addr, reg, data, spiOut, spiIn, ch]);
  const { i, controls } = useStepper(t.slots.length, `${proto}-${addr}-${reg}-${data}-${spiOut}-${spiIn}-${ch}`, 'bit time');
  const cur = i - 1;
  const st = i === 0 ? null : t.slots[cur];
  const width = LEFT + t.slots.length * W + 10, height = TOP + t.lines.length * ROW + 24;
  // group spans for the header
  const groups: { name: string; a: number; b: number }[] = [];
  t.slots.forEach((s, k) => { const g = groups[groups.length - 1]; if (g && g.name === s.group) g.b = k; else groups.push({ name: s.group, a: k, b: k }); });
  return (
    <LabFrame title="I2C, SPI and UART on the wire" kind="sim"
      objective="Choose a bus and the bytes to send, then step bit time by bit time through the waveform: who drives each line, when it is sampled, and what each field means.">
      <p className="small muted">Idealised logic-level waveforms (no rise times, no clock stretching, equal bit times). Addresses and data are example values you can change. Real timing depends on the bus speed: for example 100 kHz or 400 kHz for I2C, tens of MHz for SPI, 115200 bit/s for a typical console UART.</p>
      <LabInputs>
        <div className="seg sm m14-seg" role="group" aria-label="Protocol">
          {(['i2c', 'spi', 'uart'] as Proto[]).map(p => <button key={p} className={proto === p ? 'on' : ''} aria-pressed={proto === p} onClick={() => setProto(p)}>{NAMES[p]}</button>)}
        </div>
        {proto === 'i2c' && <><HexIn label="7-bit address" value={addr} set={setAddr} max={0x7f} /><HexIn label="register" value={reg} set={setReg} max={0xff} /><HexIn label="data" value={data} set={setData} max={0xff} /></>}
        {proto === 'spi' && <><HexIn label="MOSI byte" value={spiOut} set={setSpiOut} max={0xff} /><HexIn label="MISO byte" value={spiIn} set={setSpiIn} max={0xff} /></>}
        {proto === 'uart' && <HexIn label="character" value={ch} set={setCh} max={0xff} />}
      </LabInputs>
      {controls}
      <StepNote>{st ? <><b>{st.label}</b> <span className="muted">({st.group}, driven by {st.by})</span>: {st.note}</> : `Start: the bus is idle. ${proto === 'uart' ? 'A UART line idles high.' : proto === 'i2c' ? 'Both I2C lines idle high: they are open-drain with pull-up resistors, so any device can pull them low but none drives them high.' : 'SPI chip-select is high (inactive) and the clock idles low in mode 0.'}`}</StepNote>
      <div className="m14-wave-wrap">
        <svg className="m14-wave" viewBox={`0 0 ${width} ${height}`} style={{ minWidth: Math.min(width, 640) }} role="img"
          aria-label={`${NAMES[proto]} waveform, ${t.slots.length} bit times${st ? `, current: ${st.label}` : ''}`}>
          {groups.map(g => (
            <g key={`${g.name}${g.a}`}>
              <line x1={LEFT + g.a * W + 2} x2={LEFT + (g.b + 1) * W - 2} y1={12} y2={12} className="m14-wv-grp" />
              <text x={LEFT + ((g.a + g.b + 1) / 2) * W} y={9} textAnchor="middle" className="m14-wv-gt">{g.name}</text>
            </g>))}
          {cur >= 0 && <rect x={LEFT + cur * W} y={16} width={W} height={t.lines.length * ROW + 8} className="m14-wv-cur" />}
          {t.lines.map((ln, r) => {
            const y0 = TOP + r * ROW, hi = y0 + 4, lo = y0 + 24;
            let d = '', prev: number | null = null;
            t.slots.forEach((s, k) => {
              s.lv[ln].forEach((v, half) => {
                const x = LEFT + k * W + half * (W / 2), y = v ? hi : lo;
                if (prev === null) d += `M ${x} ${y}`; else if (prev !== v) d += ` L ${x} ${prev ? hi : lo} L ${x} ${y}`;
                d += ` L ${x + W / 2} ${y}`; prev = v;
              });
            });
            return (
              <g key={ln}>
                <text x={4} y={y0 + 19} className="m14-wv-name">{ln}</text>
                <path d={d} className="m14-wv-line" />
                {t.slots.map((s, k) => k > cur ? <rect key={k} x={LEFT + k * W} y={y0} width={W} height={28} className="m14-wv-dim" /> : null)}
              </g>
            );
          })}
          {t.slots.map((s, k) => <text key={k} x={LEFT + k * W + W / 2} y={height - 6} textAnchor="middle" className={`m14-wv-lab ${k === cur ? 'on' : ''}`}>{s.label}</text>)}
        </svg>
      </div>
      <p className="tiny muted">The shaded column is the current bit time; greyed-out bits have not been sent yet. In Linux the transfer you are stepping is a single call: {proto === 'i2c' ? 'i2c_smbus_write_byte_data(client, reg, data)' : proto === 'spi' ? 'spi_sync() with one spi_transfer that has both a tx_buf and an rx_buf' : 'a write() to /dev/ttyS0, which the serial driver feeds into the UART\'s transmit FIFO'}.</p>
    </LabFrame>
  );
}
