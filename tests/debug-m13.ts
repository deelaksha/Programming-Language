import type { StrictRun } from './gcc';

// What each real-only debug program in module 13 must show (the lesson text relies on it).
export const DEBUG_M13: Record<string, (r: StrictRun) => boolean> = {
  // the module tag is taken for the handler and the handler for the device
  'm13-netsrc': r => r.ok && r.status === 0 && r.out.includes('0004 -> [llc] (device llc_rcv)') && r.out.includes('0800 -> ip_rcv'),
  // reserving after the put leaves data pointing past the payload: an empty string is printed
  'm13-skb': r => r.ok && r.status === 0 && r.out.includes('len 5, headroom 64, tailroom 59') && r.out.includes('payload at data: ""'),
  // too little headroom: the IPv4 push hits skb_under_panic and abort() kills the process
  'm13-skbops': r => r.ok && r.diag === '' && r.status === null && r.out.includes('skb_under_panic: len 20, headroom 6'),
  // the IPv4 header is in a fragment; reading it through data gives version 0
  'm13-nonlinear': r => r.ok && r.status === 0 && r.out.includes('len 98, headlen 14, in frags 84') && r.out.includes('version 0, header length 0: dropped'),
  // the driver's ndo_change_mtu never stores the MTU
  'm13-netdev': r => r.ok && r.status === 0 && r.out.includes('dev_set_mtu(9000) returned 0') && r.out.includes('toy0: mtu 1500'),
  // %u on hexadecimal text: 013396aa -> 13396, and the later columns stay 0
  'm13-softirq': r => r.ok && r.status === 0 && r.out.includes('cpu0: processed 13396, dropped 0, time_squeeze 0') && r.out.includes('cpu2: processed 12,'),
  // learning the destination: every frame is filtered
  'm13-bridge': r => r.ok && r.status === 0 && (r.out.match(/filter \(same port\)/g) ?? []).length === 4,
  // TCI written in host (little-endian) order
  'm13-vlan': r => r.ok && r.status === 0 && r.out.includes('tag bytes: 81 00 64 a0') && r.out.includes('receiver sees PCP 3, VID 1184'),
  // 0xffffffffu << 32 (UB): on x86-64 gcc -O0 the shl uses count mod 32, so the default route never matches
  'm13-fib': r => r.ok && r.status === 0 && r.out.includes('8.8.8.8     -> no route') && r.out.includes('10.1.2.3    -> 10.0.0.0/8'),
  // the DROP hook sits at FORWARD; local telnet is still delivered
  'm13-netfilter': r => r.ok && r.status === 0 && r.out.includes('port 23: delivered to a local socket'),
  // nlmsg_len omits the attribute: the controller replies -EINVAL
  'm13-genl': r => r.ok && r.status === 0 && r.out.includes('not registered here (error -22)'),
  // checksum computed with the old checksum still in the header
  'm13-offload': r => r.ok && r.status === 0 && r.out.includes('stored checksum 0x0100') && r.out.includes('header: 0xac46'),
};
