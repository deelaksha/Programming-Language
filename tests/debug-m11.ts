import type { StrictRun } from './gcc';

// What each real-only debug program in module 11 must show (the lesson text relies on it).
export const DEBUG_M11: Record<string, (r: StrictRun) => boolean> = {
  // /0 shifts by 32 (UB); on x86-64 gcc -O0 it printed 255.255.255.255
  'm11-ip': r => r.ok && r.status === 0 && r.out.includes('/24: mask 255.255.255.0') && r.out.includes('/0: mask 255.255.255.255'),
  // the port was copied but never converted with ntohs
  'm11-byteorder': r => r.ok && r.status === 0 && r.out.includes('destination port 13568') && r.out.includes('not DNS'),
  // the second bind to the same port fails
  'm11-sockets': r => r.ok && r.status === 0 && /server B bind to port \d+: Address already in use/.test(r.out),
  // copying the wire bytes over a padded struct puts seq and len at the wrong offsets
  'm11-serialize': r => r.ok && r.status === 0 && r.out.includes('type 2, seq 0x04012c00, len 0'),
  // port 5000 stored without htons: connect goes to 34835 and is refused
  'm11-tcpudp': r => r.ok && r.status === 0 && r.out.includes('connect to port 5000: Connection refused'),
  // the missing record header makes the reader see caplen 16777216
  'm11-pcap': r => r.ok && r.status === 0 && r.out.includes('caplen 16777216, len 4521992') && r.out.includes('the file is corrupt'),
};
