/**
 * Static data for the Module 16 labs: the container map, example Redis entries per database, and the
 * packet paths of a hardware switch vs SONiC VS. Process lists come from the supervisord files under
 * dockers/ in this tree; Redis entries are EXAMPLES of the format built from the code's table and field
 * names (sonic-swss-common/common/schema.h and the daemons that write them), not captures from a device.
 */

export interface Container {
  id: string; name: string; image: string; kind: 'data' | 'cpu' | 'ctl' | 'io' | 'mem' | 'neutral';
  role: string; processes: string[]; reads: string[]; writes: string[]; note?: string;
}

export const CONTAINERS: Container[] = [
  { id: 'database', name: 'database', image: 'dockers/docker-database', kind: 'data',
    role: 'Runs the Redis server that holds every table. All other containers talk to it over the Unix socket /var/run/redis/redis.sock (or TCP 127.0.0.1:6379). It is the only way SONiC daemons share state.',
    processes: ['redis-server (instance "redis")', 'redis-server (instance "redis_bmp", if enabled)'],
    reads: [], writes: [], note: 'database_config.json maps names to numbers: APPL_DB 0, ASIC_DB 1, COUNTERS_DB 2, CONFIG_DB 4, STATE_DB 6, …' },
  { id: 'swss', name: 'swss', image: 'dockers/docker-orchagent', kind: 'cpu',
    role: 'Switch State Service. The *mgrd daemons turn CONFIG_DB intent into Linux configuration and APPL_DB entries; the *syncd daemons copy kernel state (links, neighbors) into APPL_DB/STATE_DB; orchagent turns APPL_DB into SAI calls.',
    processes: ['orchagent', 'portsyncd', 'neighsyncd', 'fdbsyncd', 'vlanmgrd', 'intfmgrd', 'portmgrd', 'vrfmgrd', 'nbrmgrd', 'buffermgrd', 'coppmgrd', 'vxlanmgrd', 'tunnelmgrd', 'fabricmgrd', 'gearsyncd', 'swssconfig', 'restore_neighbors', 'enable_counters'],
    reads: ['CONFIG_DB', 'APPL_DB', 'STATE_DB'], writes: ['APPL_DB', 'STATE_DB', 'ASIC_DB (via sairedis)', 'COUNTERS_DB maps'] },
  { id: 'syncd', name: 'syncd', image: 'platform/<vendor>/docker-syncd-*', kind: 'ctl',
    role: 'The only process that talks to the ASIC. It applies ASIC_DB operations through the vendor SAI library, keeps the VID↔RID maps, polls counters (flex counters) and forwards ASIC events (port up/down, FDB learn) back to orchagent.',
    processes: ['syncd (+ vendor libsai.so + SDK)', 'dsserve / vendor helpers (platform-specific)'],
    reads: ['ASIC_DB', 'FLEX_COUNTER_DB'], writes: ['ASIC_DB (VIDTORID, RIDTOVID)', 'COUNTERS_DB'] },
  { id: 'bgp', name: 'bgp', image: 'dockers/docker-fpm-frr', kind: 'cpu',
    role: 'The routing stack (FRR). Protocol daemons compute routes, zebra installs them in the kernel and streams them to fpmsyncd, which writes APPL_DB ROUTE_TABLE. In this tree frrcfgd translates CONFIG_DB routing tables into FRR configuration.',
    processes: ['zebra', 'bgpd', 'staticd', 'mgmtd', 'bfdd', 'ospfd', 'isisd', 'fpmsyncd', 'frrcfgd', 'staticroutebfd (when frrcfgd mode is off)', 'bgpmon'],
    reads: ['CONFIG_DB'], writes: ['APPL_DB ROUTE_TABLE', 'STATE_DB'] },
  { id: 'teamd', name: 'teamd', image: 'dockers/docker-teamd', kind: 'cpu',
    role: 'Link aggregation (PortChannels). One teamd process per PortChannel runs LACP on the member netdevs; teamsyncd reports the result.',
    processes: ['teammgrd', 'teamsyncd', 'teamd (one per PortChannel)', 'tlm_teamd'], reads: ['CONFIG_DB'], writes: ['APPL_DB LAG_TABLE, LAG_MEMBER_TABLE', 'STATE_DB'] },
  { id: 'lldp', name: 'lldp', image: 'dockers/docker-lldp', kind: 'io',
    role: 'Discovers directly connected neighbors with LLDP and publishes them for show commands and SNMP.',
    processes: ['lldpd', 'lldp-syncd', 'lldpmgrd', 'lbdmgrd (loopback detection, present in this tree)'], reads: ['CONFIG_DB'], writes: ['APPL_DB LLDP_ENTRY_TABLE'] },
  { id: 'pmon', name: 'pmon', image: 'dockers/docker-platform-monitor', kind: 'io',
    role: 'Platform monitor: optics, power supplies, fans, temperatures, LEDs, EEPROM. Uses the vendor platform API (sonic_platform Python package), not SAI.',
    processes: ['xcvrd', 'psud', 'thermalctld', 'ledd', 'syseepromd', 'pcied', 'chassisd', 'sensormond', 'stormond', 'lm-sensors / fancontrol'],
    reads: ['CONFIG_DB', 'APPL_DB'], writes: ['STATE_DB (TRANSCEIVER_INFO, PSU_INFO, TEMPERATURE_INFO …)'] },
  { id: 'mgmt', name: 'mgmt-framework', image: 'dockers/docker-sonic-mgmt-framework', kind: 'ctl',
    role: 'The management framework: the KLISH CLI with its Python actioners, and the REST server (RESTCONF, port 443 by default) built on translib, the transformer and CVL.',
    processes: ['rest-server', 'KLISH CLI sessions (sonic-cli) + actioner scripts'], reads: ['CONFIG_DB', 'APPL_DB', 'STATE_DB', 'COUNTERS_DB'], writes: ['CONFIG_DB'] },
  { id: 'gnmi', name: 'gnmi', image: 'dockers/docker-sonic-gnmi', kind: 'ctl',
    role: 'gNMI server (sonic-gnmi): Get/Set/Subscribe over gRPC, also on top of translib. Listens on port 8080 when CONFIG_DB has no GNMI settings (gnmi-native.sh).',
    processes: ['gnmi-native (gNMI server)', 'dialout'], reads: ['all DBs'], writes: ['CONFIG_DB (Set)'] },
  { id: 'snmp', name: 'snmp', image: 'dockers/docker-snmp', kind: 'io',
    role: 'SNMP agent. Answers MIB queries from the Redis databases (interface counters from COUNTERS_DB, neighbors from LLDP tables).',
    processes: ['snmpd', 'sonic snmp agent (snmp_ax_impl)'], reads: ['COUNTERS_DB', 'APPL_DB', 'STATE_DB', 'CONFIG_DB'], writes: [] },
  { id: 'sflow', name: 'sflow', image: 'dockers/docker-sflow', kind: 'io',
    role: 'sFlow: sflowmgrd turns CONFIG_DB sampling settings into APPL_DB sessions; hsflowd receives sampled packets from the kernel psample module and exports them.',
    processes: ['sflowmgrd', 'hsflowd', 'port_index_mapper'], reads: ['CONFIG_DB'], writes: ['APPL_DB SFLOW_TABLE, SFLOW_SESSION_TABLE'] },
  { id: 'host', name: 'host OS (not a container)', image: 'Debian + SONiC kernel', kind: 'neutral',
    role: 'systemd starts each container as a service (FEATURE table in CONFIG_DB says which are enabled). The kernel holds the netdevs (Ethernet0 …), the Linux Bridge, routes and neighbors, and the vendor ASIC drivers. The click "config"/"show" commands (sonic-utilities) also run here.',
    processes: ['systemd', 'hostcfgd', 'kernel + ASIC driver modules', 'config / show (sonic-utilities)'], reads: ['CONFIG_DB'], writes: ['CONFIG_DB (config CLI)'] },
];

export interface DbEntry { key: string; fields: [string, string][]; writer: string; reader: string; note?: string }
export interface DbInfo { name: string; id: number; sep: string; purpose: string; entries: DbEntry[] }

/** Example entries (format from the code; values are examples). */
export const DB_EXAMPLES: DbInfo[] = [
  { name: 'CONFIG_DB', id: 4, sep: '|', purpose: 'Intent: what the operator configured. Saved to /etc/sonic/config_db.json by "config save" and loaded at boot.',
    entries: [
      { key: 'DEVICE_METADATA|localhost', fields: [['hostname', 'sonic'], ['mac', '52:54:00:12:34:56'], ['hwsku', '<hwsku>'], ['platform', '<platform>'], ['type', 'LeafRouter']], writer: 'config load / minigraph at boot', reader: 'almost every daemon' },
      { key: 'PORT|Ethernet0', fields: [['alias', 'etp1'], ['lanes', '0,1,2,3'], ['speed', '100000'], ['mtu', '9100'], ['admin_status', 'up'], ['index', '1']], writer: 'port_config / config CLI', reader: 'portmgrd, orchagent (PortsOrch)' },
      { key: 'VLAN|Vlan100', fields: [['vlanid', '100'], ['admin_status', 'up']], writer: 'mgmt-framework (create_vlan.py → REST)', reader: 'vlanmgrd' },
      { key: 'VLAN_MEMBER|Vlan100|Ethernet0', fields: [['tagging_mode', 'tagged']], writer: 'CLI actioner', reader: 'vlanmgrd' },
      { key: 'INTERFACE|Ethernet4|10.0.0.1/24', fields: [['NULL', 'NULL']], writer: 'CLI actioner', reader: 'intfmgrd', note: 'NULL=NULL is a placeholder: Redis cannot store an empty hash.' },
      { key: 'STATIC_ROUTE|default|192.168.10.0/24', fields: [['nexthop', '10.0.0.2']], writer: 'CLI actioner', reader: 'frrcfgd (bgp container)' },
      { key: 'ACL_RULE|BLOCK_SSH_ACL_IPV4|RULE_10', fields: [['PRIORITY', '65526'], ['PACKET_ACTION', 'DROP'], ['IP_PROTOCOL', '6'], ['SRC_IP', '10.0.0.0/24'], ['L4_DST_PORT', '22'], ['IP_TYPE', 'IPV4ANY']], writer: 'translib acl_app.go', reader: 'orchagent (AclOrch) directly' },
      { key: 'COPP_TRAP|bgp', fields: [['trap_ids', 'bgp,bgpv6,ospf,ospfv6'], ['trap_group', 'queue4_group1']], writer: 'copp_cfg.j2 at boot', reader: 'coppmgrd' },
      { key: 'FEATURE|bgp', fields: [['state', 'enabled'], ['auto_restart', 'enabled']], writer: 'init_cfg.json at first boot', reader: 'hostcfgd / featured (starts the container)' },
    ] },
  { name: 'APPL_DB', id: 0, sep: ':', purpose: 'Application state for orchagent: the result of config managers, routing and kernel syncers. Written with ProducerStateTable, read with ConsumerStateTable.',
    entries: [
      { key: 'PORT_TABLE:Ethernet0', fields: [['alias', 'etp1'], ['lanes', '0,1,2,3'], ['speed', '100000'], ['mtu', '9100'], ['admin_status', 'up']], writer: 'portmgrd / portsyncd', reader: 'orchagent (PortsOrch)' },
      { key: 'VLAN_TABLE:Vlan100', fields: [['admin_status', 'up'], ['mtu', '9100'], ['mac', '52:54:00:12:34:56'], ['host_ifname', '']], writer: 'vlanmgrd', reader: 'PortsOrch' },
      { key: 'VLAN_MEMBER_TABLE:Vlan100:Ethernet0', fields: [['tagging_mode', 'tagged']], writer: 'vlanmgrd', reader: 'PortsOrch' },
      { key: 'INTF_TABLE:Ethernet4:10.0.0.1/24', fields: [['scope', 'global'], ['family', 'IPv4']], writer: 'intfmgrd', reader: 'IntfsOrch' },
      { key: 'NEIGH_TABLE:Ethernet4:10.0.0.2', fields: [['neigh', '00:11:22:33:44:55'], ['family', 'IPv4']], writer: 'neighsyncd', reader: 'NeighOrch' },
      { key: 'ROUTE_TABLE:192.168.10.0/24', fields: [['nexthop', '10.0.0.2'], ['ifname', 'Ethernet4'], ['protocol', 'static']], writer: 'fpmsyncd (bgp container)', reader: 'RouteOrch' },
      { key: 'COPP_TABLE:queue4_group1', fields: [['trap_ids', 'bgp,bgpv6,lacp,…'], ['trap_action', 'trap'], ['trap_priority', '4'], ['queue', '4'], ['meter_type', 'packets'], ['mode', 'sr_tcm'], ['cir', '6000'], ['cbs', '6000'], ['red_action', 'drop']], writer: 'coppmgrd', reader: 'CoppOrch' },
      { key: 'VLAN_TABLE_KEY_SET', fields: [['(set member)', 'Vlan100']], writer: 'ProducerStateTable', reader: 'ConsumerStateTable', note: 'Exists only between a producer write and the consumer pop.' },
    ] },
  { name: 'STATE_DB', id: 6, sep: '|', purpose: 'Operational state: what is actually up and ready. Daemons check it before acting (dependencies) and show commands read it.',
    entries: [
      { key: 'PORT_TABLE|Ethernet0', fields: [['state', 'ok'], ['admin_status', 'up'], ['netdev_oper_status', 'up'], ['mtu', '9100']], writer: 'portsyncd', reader: 'vlanmgrd, intfmgrd (readiness checks)' },
      { key: 'VLAN_TABLE|Vlan100', fields: [['state', 'ok']], writer: 'vlanmgrd', reader: 'vlanmgrd (member task), intfmgrd' },
      { key: 'VLAN_MEMBER_TABLE|Vlan100|Ethernet0', fields: [['state', 'ok']], writer: 'vlanmgrd', reader: 'vlanmgrd' },
      { key: 'INTERFACE_TABLE|Ethernet4|10.0.0.1/24', fields: [['state', 'ok']], writer: 'intfmgrd', reader: 'show commands, other managers' },
      { key: 'TRANSCEIVER_INFO|Ethernet0', fields: [['type', 'QSFP28 or later'], ['manufacturer', '<vendor>'], ['serial', '<serial>']], writer: 'xcvrd (pmon)', reader: 'show interfaces transceiver' },
    ] },
  { name: 'ASIC_DB', id: 1, sep: ':', purpose: 'SAI objects as orchagent created them, keyed by virtual object id (VID), plus the VID↔RID maps that only syncd understands.',
    entries: [
      { key: 'ASIC_STATE:SAI_OBJECT_TYPE_VLAN:oid:0x26000000000024', fields: [['SAI_VLAN_ATTR_VLAN_ID', '100']], writer: 'sairedis (orchagent) / syncd pop', reader: 'syncd' },
      { key: 'ASIC_STATE:SAI_OBJECT_TYPE_ROUTE_ENTRY:{"dest":"192.168.10.0/24","switch_id":"oid:0x21000000000000","vr":"oid:0x3000000000022"}', fields: [['SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID', 'oid:0x4000000000028']], writer: 'sairedis', reader: 'syncd' },
      { key: 'VIDTORID', fields: [['oid:0x26000000000024', 'oid:0x… (vendor RID)']], writer: 'syncd', reader: 'syncd (warm restart, translation)' },
      { key: 'RIDTOVID', fields: [['oid:0x… (vendor RID)', 'oid:0x26000000000024']], writer: 'syncd', reader: 'syncd' },
      { key: 'VIDCOUNTER', fields: [['(string)', '44']], writer: 'sairedis (INCR)', reader: 'sairedis', note: 'Next VID index: RedisVidIndexGenerator uses INCR on this key.' },
    ] },
  { name: 'COUNTERS_DB', id: 2, sep: ':', purpose: 'Statistics polled from the ASIC by syncd\'s flex-counter threads, and name→OID maps so tools can find them.',
    entries: [
      { key: 'COUNTERS_PORT_NAME_MAP', fields: [['Ethernet0', 'oid:0x1000000000100'], ['Ethernet4', 'oid:0x1000000000104']], writer: 'orchagent (PortsOrch)', reader: 'show interfaces counters, SNMP' },
      { key: 'COUNTERS:oid:0x1000000000100', fields: [['SAI_PORT_STAT_IF_IN_UCAST_PKTS', '123456'], ['SAI_PORT_STAT_IF_OUT_UCAST_PKTS', '654321'], ['SAI_PORT_STAT_IF_IN_ERRORS', '0']], writer: 'syncd (flex counter)', reader: 'portstat, SNMP, gNMI' },
    ] },
];

/* ---------------- VS vs hardware forwarding ---------------- */
export interface PathStep { where: string; what: string; cpu: boolean }
export interface PacketCase { id: string; label: string; packet: string; asic: PathStep[]; vs: PathStep[]; lesson: string }

export const PACKET_CASES: PacketCase[] = [
  { id: 'route', label: 'Routed transit packet', packet: '10.0.0.2 → 192.168.10.5 (arrives on Ethernet4)',
    asic: [
      { where: 'Port Ethernet4 MAC/PHY', what: 'Frame received at line rate, FCS checked.', cpu: false },
      { where: 'Ingress parser', what: 'Ethernet + IPv4 headers parsed; dst MAC = router MAC, so the packet goes to L3.', cpu: false },
      { where: 'Ingress ACL (TCAM)', what: 'All entries bound to Ethernet4 compared in parallel; none match → continue.', cpu: false },
      { where: 'LPM route table', what: '192.168.10.5 matches 192.168.10.0/24 → next hop 10.0.0.2 … (the route the trace lab created).', cpu: false },
      { where: 'Next hop / egress table', what: 'Rewrite dst MAC from the neighbor entry, src MAC = router MAC, TTL − 1, new checksum.', cpu: false },
      { where: 'Egress queue → port', what: 'Scheduled on the egress port. The CPU never saw the packet.', cpu: false },
    ],
    vs: [
      { where: 'eth interface (VM NIC or veth)', what: 'Frame arrives on the Linux interface mapped to Ethernet4 by lanemap.ini (eth1, eth2, …).', cpu: true },
      { where: 'vslib veth2tap thread', what: 'syncd (libsaivs) reads it from a packet socket and writes it into the tap device named Ethernet4.', cpu: true },
      { where: 'Linux kernel IP stack', what: 'The kernel routes it with its own FIB (installed by zebra) and ARP table. vslib keeps the SAI route only as state.', cpu: true },
      { where: 'Linux kernel → tap', what: 'Transmitted on the egress tap netdev.', cpu: true },
      { where: 'vslib tap2veth thread', what: 'Copied out to the paired eth interface. Every packet crossed user space twice: fine for tests, not for performance.', cpu: true },
    ],
    lesson: 'Same APPL_DB and ASIC_DB contents; completely different data plane.' },
  { id: 'tome', label: 'Packet to the switch (BGP)', packet: '10.0.0.2 → 10.0.0.1 TCP port 179',
    asic: [
      { where: 'Ingress parser + LPM', what: '10.0.0.1/32 is the "IP to me" route created by IntfsOrch → action: trap to CPU.', cpu: false },
      { where: 'Host-interface trap (CoPP)', what: 'BGP trap belongs to trap group queue4_group1: CPU queue 4, policer 6000 packets/s (copp_cfg.j2). Excess is dropped in hardware.', cpu: false },
      { where: 'CPU port, DMA', what: 'The packet is DMA-written into host memory with metadata (ingress port, trap id).', cpu: true },
      { where: 'Vendor kernel driver (e.g. Broadcom KNET)', what: 'Builds an skb and delivers it on the netdev Ethernet4 created for the SAI host interface.', cpu: true },
      { where: 'Linux TCP → bgpd', what: 'bgpd in the bgp container receives it on its socket, exactly as on a server.', cpu: true },
    ],
    vs: [
      { where: 'eth → tap Ethernet4', what: 'vslib copies the frame into the tap.', cpu: true },
      { where: 'Linux TCP → bgpd', what: 'Kernel delivers it to bgpd. There is no hardware policer: CoPP objects exist only as state.', cpu: true },
    ],
    lesson: 'On hardware the CPU only sees packets the ASIC decides to trap, rate-limited by CoPP.' },
  { id: 'bridge', label: 'Bridged packet in VLAN 100', packet: 'host A → host B, both in VLAN 100 (Ethernet0 tagged)',
    asic: [
      { where: 'Ingress VLAN classification', what: 'Tag VID 100 accepted because Ethernet0 is a member of VLAN 100.', cpu: false },
      { where: 'FDB (MAC table)', what: 'Learn src MAC on Ethernet0 in hardware; look up dst MAC in VLAN 100 → egress port (flood to VLAN members if unknown).', cpu: false },
      { where: 'Egress tagging', what: 'Tagged member: keep the tag; untagged member: strip it.', cpu: false },
    ],
    vs: [
      { where: 'tap Ethernet0', what: 'Frame enters the kernel on netdev Ethernet0.', cpu: true },
      { where: 'Linux "Bridge" (vlan_filtering 1)', what: 'The kernel bridge that vlanmgrd configured with bridge vlan add … performs learning and forwarding.', cpu: true },
      { where: 'tap → eth', what: 'Out through the member\'s tap and vslib thread.', cpu: true },
    ],
    lesson: 'vlanmgrd\'s kernel bridge setup is what actually forwards in VS; on hardware it is only the host\'s view.' },
];
