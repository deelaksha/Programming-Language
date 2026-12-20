import type { StrictRun } from './gcc';

// What each real-only debug program in module 16 must show (the lesson text relies on it).
export const DEBUG_M16: Record<string, (r: StrictRun) => boolean> = {
  // "not ready" returns 0, so the member entry is erased: the VLAN is created, the member never is
  'm16-orchagent': r => r.ok && r.diag === '' && r.status === 0
    && r.out.includes('Vlan100 does not exist yet') && r.out.includes('create VLAN ->')
    && !r.out.includes('create VLAN_MEMBER') && !r.out.includes('doTask pass 2'),
  // VIDs passed to the vendor untranslated: gcc warns vid_to_rid is unused, references are rejected
  'm16-syncd': r => r.ok && r.status === 0 && r.diag.includes('vid_to_rid')
    && r.out.includes('BRIDGE_PORT refers to unknown object') && r.out.includes('VLAN_MEMBER refers to unknown object')
    && r.out.includes('2 VID<->RID pairs stored'),
  // descriptors are not re-posted: the second burst of 5 delivers only 1
  'm16-sdk': r => r.ok && r.diag === '' && r.status === 0
    && r.out.includes('delivered 3') && r.out.includes('delivered 1')
    && (r.out.match(/no free RX descriptor/g) || []).length === 4,
  // 1514-byte buffer: the 9100-byte jumbo frame arrives truncated
  'm16-vs': r => r.ok && r.diag === '' && r.status === 0
    && !r.out.includes('9100-byte') && (r.out.match(/received a 1514-byte frame/g) || []).length === 2
    && r.out.includes('3092 bytes'),
};
