import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 16, status: 'ready' });

// m16-redis split into six one-idea parts: Redis key -> CONFIG_DB -> APPL_DB -> STATE_DB -> ASIC_DB -> COUNTERS_DB.
// Programs are user-space models: key parsers and formatters over fixed strings (no Redis server here).
// Every SONiC fact was checked against public upstream: sonic-buildimage dockers/docker-database/database_config.json.j2,
// sonic-swss-common common/schema.h, table.h, subscriberstatetable.cpp, sonic-swss cfgmgr/ and portsyncd/,
// sonic-sairedis lib/sairediscommon.h and lib/VirtualObjectIdManager.cpp, and opencomputeproject/SAI inc/saitypes.h.
export const parts: Lesson[] = [
  L({
    id: 'm16-redis.1', title: 'The Redis key: table, separator, key',
    summary: 'SONiC stores every table entry as one Redis hash. Its key is the table name, a separator, then the entry key.',
    prerequisites: ['m16-arch', 'm7-hash'],
    intro: [
      '**Redis** is an in-memory data-structure server. A client sends commands: `HSET key field value` sets one field of a **hash**, `HGETALL key` reads every field of it, `DEL key` removes it (together, **HSET / HGETALL / DEL**). Redis finds a key through a hash table, so a lookup by key is O(1) on average. That is the m7-hash lesson at work.',
      'SONiC keeps all of its shared state in Redis and names everything the same way. One table entry is one hash (Redis): a map from field names to string values. Its key is the **table name**, a **separator**, then the **entry key**. `PORT|Ethernet0` is the entry `Ethernet0` of the table `PORT`. The hash fields are the entry\'s attributes, such as `mtu` = `9100`.',
      'One Redis server holds several independent key spaces, each with a **database number**: 0, 1, 2 … SONiC gives each database a role and a name (CONFIG_DB, APPL_DB …). Each database uses one separator, either "|" or ":". The next parts take the databases one at a time. This part is about reading a key.',
      'The rule: **split a key at the FIRST separator**. Before it is the table name. After it is the entry key, which may contain more separators of its own.',
    ],
    terms: [
      { term: 'Redis', meaning: 'An in-memory key/value server; values can be strings, hashes, sets or lists.' },
      { term: 'Hash (Redis)', meaning: 'A Redis value that maps field names to string values. Each SONiC table entry is one hash.' },
      { term: 'HSET / HGETALL / DEL', meaning: 'Set one field of a hash / read all fields of a hash / delete a key.' },
      { term: 'Database number', meaning: 'One of several independent Redis key spaces, numbered 0, 1, 2 …; redis-cli -n <number> selects it.' },
      { term: 'Separator', meaning: 'The character between table name and entry key: "|" or ":", depending on the database.' },
    ],
    program: { note: 'A model of reading a SONiC Redis key: split at the first separator. Step split() for "VLAN_MEMBER|Vlan100|Ethernet0" and watch i stop at the first "|": the rest, separators included, is the entry key.', code: `#include <stdio.h>

// Split a SONiC Redis key "TABLE<sep>entry" at the FIRST separator.
void split(const char *full, char sep) {
    int i = 0;
    printf("%s -> table=", full);
    while (full[i] != '\\0' && full[i] != sep) {
        putchar(full[i]);
        i++;
    }
    if (full[i] == sep) {
        printf(" entry=%s\\n", full + i + 1);
    } else {
        printf(" (no separator)\\n");
    }
}

int main(void) {
    split("PORT|Ethernet0", '|');
    split("VLAN|Vlan100", '|');
    split("VLAN_MEMBER|Vlan100|Ethernet0", '|');
    return 0;
}
` },
    internals: [
      '**Store.** Redis keeps each database as its own dictionary (a hash table) from key strings to values. It knows nothing about "tables": `PORT|Ethernet0` is just a 14-byte key.',
      '**Name.** The table is a naming convention of SONiC\'s library, swss-common. Its `Table` class joins table name, the database\'s separator and entry key into the Redis key, and splits them again when reading.',
      '**List.** Because the table is only a key prefix, "all entries of a table" means "all keys that start with the table name and the separator". On a switch, `redis-cli -n 4 KEYS \'PORT|*\'` lists them. KEYS scans the whole database: fine for a person at a prompt, not for a daemon.',
      '**Read.** Hash field values are always strings in Redis. `mtu` = `9100` is stored as the four characters "9100"; the daemon that reads it converts it to a number.',
    ],
    experiments: [
      'Example 1: `PORT|Ethernet0` split at the first "|" gives table `PORT` and entry `Ethernet0`. On a switch, `redis-cli -n 4 HGETALL "PORT|Ethernet0"` prints the hash\'s fields and values in pairs.',
      'Example 2: `VLAN_MEMBER|Vlan100|Ethernet0` split at the first "|" gives table `VLAN_MEMBER` and entry `Vlan100|Ethernet0`. The entry key has two parts of its own: the VLAN and the port.',
      'Example 3: `split("PORT|Ethernet0", \':\')` uses the wrong separator. It never finds ":" and prints `table=PORT|Ethernet0 (no separator)`. A key with the wrong separator is simply a different key, and Redis returns nothing.',
      'In the program, add `split("PORTCHANNEL|PortChannel1", \'|\');` and predict the output before you run it.',
    ],
    debug: {
      brief: 'This splitter works for "VLAN|Vlan100" but misbehaves on the second call, a name with no separator. Find the bug before running it.',
      code: `#include <stdio.h>

void split(const char *full, char sep) {
    int i = 0;
    printf("table=");
    while (full[i] != sep) {
        putchar(full[i]);
        i++;
    }
    printf(" entry=%s\\n", full + i + 1);
}

int main(void) {
    split("VLAN|Vlan100", '|');
    split("Vlan100", '|');
    return 0;
}`,
      hint: 'What does the while loop do when the string has no separator at all?',
      rootCause: 'The loop stops only at the separator. "Vlan100" contains no "|", so i runs past the terminating \'\\0\' and the program reads memory beyond the string. The first call is fine; the second one is the bug.',
      fix: 'Stop at the end of the string too: `while (full[i] != \'\\0\' && full[i] != sep)`, and print the entry only if `full[i] == sep`.',
    },
    quiz: [
      { q: 'In SONiC, what is one table entry in Redis?', options: ['One hash whose key is table name + separator + entry key', 'One string holding JSON', 'One Redis database', 'One line in a text file'], answer: 0, explain: 'Each entry is a hash; its fields are the entry\'s attributes.' },
      { q: 'What does the lesson program print for this call?', code: `split("INTERFACE|Ethernet4|10.0.0.1/24", '|');`, options: ['INTERFACE|Ethernet4|10.0.0.1/24 -> table=INTERFACE entry=Ethernet4|10.0.0.1/24', 'INTERFACE|Ethernet4|10.0.0.1/24 -> table=INTERFACE|Ethernet4 entry=10.0.0.1/24', 'INTERFACE|Ethernet4|10.0.0.1/24 -> table=INTERFACE entry=Ethernet4', 'INTERFACE|Ethernet4|10.0.0.1/24 -> table=INTERFACE (no separator)'], answer: 0, explain: 'Only the first "|" separates table from entry; the rest belongs to the entry key.' },
      { q: 'Which command reads all fields of one hash?', options: ['HGETALL', 'HSET', 'SADD', 'PUBLISH'], answer: 0, explain: 'HGETALL key returns every field and value of the hash.' },
      { q: 'Why is a lookup by key fast in Redis?', options: ['Redis keeps keys in a hash table, O(1) on average', 'Keys are sorted on disk', 'Redis scans every key, but quickly', 'SONiC caches keys in the ASIC'], answer: 0, explain: 'The m7-hash idea: hash the key, go to its bucket.' },
    ],
    practical: { task: 'Split the key PORT|Ethernet8 at the first separator. What is the entry key?', accept: ['ethernet8'], hint: 'Everything after the first "|".', explain: 'Table PORT, entry Ethernet8.' },
  }),

  L({
    id: 'm16-redis.2', title: 'CONFIG_DB: what the operator configured',
    summary: 'CONFIG_DB (database 4, separator "|") holds the configuration the operator asked for. Keys with several parts just add more "|".',
    prerequisites: ['m16-redis.1'],
    intro: [
      '**CONFIG_DB** is Redis database **4**, separator **"|"**. It holds **intent**: what the operator asked for, such as ports, VLANs, VLAN members and IP addresses. The CLI writes it (`config vlan add 100`), so do the management interfaces. At boot it is loaded from the saved file `/etc/sonic/config_db.json`; `config save` writes the database back to that config_db.json file.',
      'Table names are plain nouns: `PORT`, `VLAN`, `VLAN_MEMBER`, `INTERFACE`, `PORTCHANNEL`. Entry keys come from SONiC\'s YANG models. `sonic-vlan.yang` declares `VLAN_MEMBER_LIST` with `key "name port"`, so the Redis key is `VLAN_MEMBER|Vlan100|Ethernet0`: VLAN name and port name joined with "|".',
      'Some entries carry no attributes. `INTERFACE|Ethernet4` only has to exist: it makes the port a routed interface. The address is its own entry, `INTERFACE|Ethernet4|10.0.0.1/24`. **Redis cannot store an empty hash**, so SONiC writes a placeholder, **"NULL": "NULL"** (field `NULL`, value `NULL`). Readers ignore it.',
    ],
    terms: [
      { term: 'CONFIG_DB', meaning: 'Redis database 4: the operator\'s configuration (intent). Separator "|".' },
      { term: 'Intent', meaning: 'What should be true (configured), as opposed to what is true right now (state).' },
      { term: 'config_db.json', meaning: '/etc/sonic/config_db.json: the saved copy of CONFIG_DB, loaded at boot.' },
      { term: '"NULL": "NULL"', meaning: 'Placeholder field for an entry with no attributes, because a Redis hash cannot be empty.' },
    ],
    lab: { id: 'm16-redisdb', props: { db: 'CONFIG_DB' }, caption: 'CONFIG_DB is open. Click PORT, VLAN, VLAN_MEMBER and INTERFACE entries: note the "|" separators, the multi-part keys and the NULL placeholder.' },
    program: { note: 'A model that splits a CONFIG_DB key at EVERY "|": the first part is the table, the others are the parts of the entry key (as listed in the YANG key statement). Step it for the VLAN_MEMBER key and watch part grow at each "|".', code: `#include <stdio.h>

// Print each "|"-separated part of a CONFIG_DB key.
void parts(const char *key) {
    int part = 0;
    printf("%s\\n  part 0 (table): ", key);
    for (int i = 0; key[i] != '\\0'; i++) {
        if (key[i] == '|') {
            part++;
            printf("\\n  part %d: ", part);
        } else {
            putchar(key[i]);
        }
    }
    printf("\\n");
}

int main(void) {
    parts("VLAN|Vlan100");
    parts("VLAN_MEMBER|Vlan100|Ethernet0");
    parts("INTERFACE|Ethernet4|10.0.0.1/24");
    return 0;
}
` },
    internals: [
      '**Configure.** The separator is not hard-coded in each daemon. Every SONiC container reads a database configuration file, rendered from `dockers/docker-database/database_config.json.j2` in sonic-buildimage. It maps each name to a Redis instance, a number and a separator: `"CONFIG_DB" : { "id" : 4, "separator": "|", "instance" : "redis" }`.',
      '**Subscribe.** Daemons do not poll CONFIG_DB. They subscribe to Redis **keyspace notifications**: swss-common\'s `SubscriberStateTable` pattern-subscribes to `__keyspace@4__:VLAN|*`.',
      '**Notify.** Whenever a key changes, Redis publishes an event such as `hset` or `del` on `__keyspace@4__:VLAN|Vlan100`. The subscriber reads the key and hands the change to its daemon.',
      '**Split.** CONFIG_DB entry keys can contain ":" themselves, for example IPv6 addresses in `INTERFACE|Ethernet4|fc00::1/64`. The separator is "|", so splitting at every "|" still keeps the address whole.',
    ],
    experiments: [
      'Example 1: `config vlan add 100` creates `VLAN|Vlan100` with the field `vlanid` = `100`. Read it on a switch with `redis-cli -n 4 HGETALL "VLAN|Vlan100"`. The quotes matter: to the shell, "|" is a pipe.',
      'Example 2: `config vlan member add -u 100 Ethernet0` creates `VLAN_MEMBER|Vlan100|Ethernet0` with `tagging_mode` = `untagged`. The program splits it into table `VLAN_MEMBER`, then `Vlan100`, then `Ethernet0`.',
      'Example 3: `INTERFACE|Ethernet4|fc00::1/64` split at every "|" gives three parts: `INTERFACE`, `Ethernet4`, `fc00::1/64`. The colons in the address are not separators in CONFIG_DB.',
      'In the lab, find an entry whose only field is NULL. What does the existence of that entry mean?',
    ],
    debug: {
      brief: 'A script lists the members of Vlan100 with `redis-cli -n 4 KEYS VLAN_MEMBER|Vlan100*` and gets a shell error instead of keys. What went wrong at the prompt?',
      hint: 'What does an unquoted "|" mean to the shell?',
      rootCause: 'The shell treats the unquoted "|" as a pipe: it runs `redis-cli -n 4 KEYS VLAN_MEMBER` and pipes its output into a command named `Vlan100*`, which does not exist. Redis never sees the intended pattern.',
      fix: 'Quote the pattern: `redis-cli -n 4 KEYS \'VLAN_MEMBER|Vlan100|*\'`. The same applies to every CONFIG_DB and STATE_DB key typed in a shell.',
    },
    quiz: [
      { q: 'Which database number and separator does CONFIG_DB use?', options: ['4 and "|"', '0 and ":"', '6 and "|"', '1 and ":"'], answer: 0, explain: 'database_config.json: "CONFIG_DB" : { "id" : 4, "separator": "|" }.' },
      { q: 'What does CONFIG_DB describe?', options: ['What the operator configured (intent)', 'What the hardware reports right now', 'Packet counters', 'SAI objects in the ASIC'], answer: 0, explain: 'Intent. State and counters live in other databases.' },
      { q: 'How many parts does the lesson program print for this key?', code: `parts("VLAN_MEMBER|Vlan100|Ethernet0");`, options: ['3 (part 0 to part 2)', '2', '1', '4'], answer: 0, explain: 'Two "|" give three parts: the table and the two parts of the entry key.' },
      { q: 'Why does INTERFACE|Ethernet4 hold the field NULL with the value NULL?', options: ['Redis cannot store an empty hash, so a placeholder field is needed', 'It marks a deleted entry', 'NULL is the VRF name', 'It is an error'], answer: 0, explain: 'The entry only needs to exist; a hash needs at least one field.' },
    ],
    practical: { task: 'Write the CONFIG_DB key for VLAN 200 member Ethernet8.', accept: ['vlan_member|vlan200|ethernet8'], hint: 'Table VLAN_MEMBER, then the VLAN name, then the port, joined with "|".', explain: 'VLAN_MEMBER|Vlan200|Ethernet8.' },
  }),

  L({
    id: 'm16-redis.3', title: 'APPL_DB: what applications computed',
    summary: 'APPL_DB (database 0, separator ":") holds what daemons computed for orchagent. Its table names end in _TABLE.',
    prerequisites: ['m16-redis.2'],
    intro: [
      '**APPL_DB** is Redis database **0**, separator **":"**. It holds what SONiC\'s applications have **computed** for **orchagent**, the daemon that programs the switch chip: VLANs ready to create, ports with their final settings, routes learned by BGP, neighbors learned by the kernel. Operators do not write it; daemons do.',
      'APPL_DB tables carry a **_TABLE suffix**: `PORT_TABLE`, `VLAN_TABLE`, `VLAN_MEMBER_TABLE`, `ROUTE_TABLE`, `NEIGH_TABLE`. The VLAN from the previous part is `VLAN_TABLE:Vlan100` here, and the member is `VLAN_MEMBER_TABLE:Vlan100:Ethernet0`.',
      'With ":" as separator, **split at the first ":" only**. A route key such as `ROUTE_TABLE:fc00:1::/64` has more colons inside its entry key, an IPv6 prefix. The first ":" gives table `ROUTE_TABLE` and entry `fc00:1::/64`. Splitting at every ":" would cut the address apart.',
    ],
    terms: [
      { term: 'APPL_DB', meaning: 'Redis database 0: entries computed by SONiC daemons for orchagent. Separator ":".' },
      { term: 'orchagent', meaning: 'The daemon that reads APPL_DB and programs the switch chip through SAI (lesson m16-orchagent).' },
      { term: '_TABLE suffix', meaning: 'Naming habit of APPL_DB (and STATE_DB) tables: VLAN_TABLE, PORT_TABLE, ROUTE_TABLE.' },
    ],
    program: { note: 'A model of a key parser that takes the separator from the database, as swss-common does. Step parse() for the route key: the loop stops at the first ":", so the IPv6 prefix stays whole.', code: `#include <stdio.h>
#include <string.h>

// Separator per database, as in database_config.json.
char sep_of(const char *db) {
    return (strcmp(db, "CONFIG_DB") == 0 || strcmp(db, "STATE_DB") == 0) ? '|' : ':';
}

void parse(const char *db, const char *full) {
    char sep = sep_of(db);
    int i = 0;
    while (full[i] != '\\0' && full[i] != sep) {
        i++;
    }
    printf("%-9s %-34s table=%.*s entry=%s\\n", db, full, i, full,
           full[i] == sep ? full + i + 1 : "(none)");
}

int main(void) {
    parse("CONFIG_DB", "VLAN|Vlan100");
    parse("APPL_DB", "VLAN_TABLE:Vlan100");
    parse("APPL_DB", "VLAN_MEMBER_TABLE:Vlan100:Ethernet0");
    parse("APPL_DB", "ROUTE_TABLE:fc00:1::/64");
    return 0;
}
` },
    internals: [
      '**Configure.** sonic-buildimage\'s `database_config.json.j2` says `"APPL_DB" : { "id" : 0, "separator": ":", "instance" : "redis" }`.',
      '**Name.** The table names are C macros in sonic-swss-common\'s `common/schema.h`: `APP_PORT_TABLE_NAME "PORT_TABLE"`, `APP_VLAN_TABLE_NAME "VLAN_TABLE"`, `APP_VLAN_MEMBER_TABLE_NAME "VLAN_MEMBER_TABLE"`, `APP_ROUTE_TABLE_NAME "ROUTE_TABLE"`, `APP_NEIGH_TABLE_NAME "NEIGH_TABLE"`. CONFIG_DB\'s names, the `CFG_*` macros, are generated from the YANG models into `cfg_schema.h`, which schema.h includes.',
      '**Write.** Two kinds of daemon write APPL_DB. Manager daemons (vlanmgrd, portmgrd, intfmgrd …) turn a CONFIG_DB entry into something orchagent can use. Syncers such as fpmsyncd (routes from FRR) and neighsyncd (neighbors from the kernel) bring in learned state. All of them use a special writer, `ProducerStateTable`, that stages changes and notifies orchagent; m16-swss.1 takes it apart.',
      '**Enrich.** An APPL_DB entry usually has more fields than its CONFIG_DB source: vlanmgrd adds `mtu`, `mac` and `host_ifname` to `VLAN_TABLE:Vlan100` before publishing it.',
    ],
    experiments: [
      'Example 1: `parse("APPL_DB", "VLAN_TABLE:Vlan100")` prints `table=VLAN_TABLE entry=Vlan100`. Same VLAN as `VLAN|Vlan100` in CONFIG_DB, with a different table name and separator.',
      'Example 2: `parse("APPL_DB", "ROUTE_TABLE:fc00:1::/64")` prints `entry=fc00:1::/64`. The loop stops at the first ":", so the colons of the IPv6 prefix stay in the entry.',
      'Example 3: `parse("APPL_DB", "VLAN_TABLE|Vlan100")` uses the CONFIG_DB separator. It finds no ":" and prints `table=VLAN_TABLE|Vlan100 entry=(none)`. On a switch, `redis-cli -n 0 HGETALL "VLAN_TABLE|Vlan100"` returns an empty result: no such key.',
      'Change sep_of so that every database uses "|", run it, and see which lines break.',
    ],
    debug: {
      brief: 'A monitoring script reads Vlan100 from CONFIG_DB fine, but its APPL_DB read always comes back empty although orchagent has created the VLAN. The script builds its keys like this.',
      code: `#include <stdio.h>

char key[64];

void make_key(const char *table, const char *entry) {
    int n = 0;
    for (int i = 0; table[i] != '\\0'; i++) {
        key[n++] = table[i];
    }
    key[n++] = '|';
    for (int i = 0; entry[i] != '\\0'; i++) {
        key[n++] = entry[i];
    }
    key[n] = '\\0';
}

int main(void) {
    make_key("VLAN", "Vlan100");
    printf("redis-cli -n 4 HGETALL \\"%s\\"\\n", key);
    make_key("VLAN_TABLE", "Vlan100");
    printf("redis-cli -n 0 HGETALL \\"%s\\"\\n", key);
    return 0;
}`,
      hint: 'Which separator does each database use?',
      rootCause: 'make_key always uses "|". That is right for CONFIG_DB (VLAN|Vlan100), but APPL_DB uses ":": the entry is VLAN_TABLE:Vlan100, and HGETALL "VLAN_TABLE|Vlan100" asks for a key that does not exist. Redis answers with an empty result, not an error, so the bug is silent.',
      fix: 'Pass the separator per database (or use swss-common\'s Table / sonic-db-cli, which read it from the database configuration): make_key(table, entry, \':\') for APPL_DB.',
    },
    quiz: [
      { q: 'Which is the APPL_DB key of VLAN 100?', options: ['VLAN_TABLE:Vlan100', 'VLAN|Vlan100', 'VLAN_TABLE|Vlan100', 'VLAN:Vlan100'], answer: 0, explain: 'APPL_DB: table VLAN_TABLE, separator ":".' },
      { q: 'What does the lesson program print as the entry for this call?', code: `parse("APPL_DB", "NEIGH_TABLE:Ethernet4:10.0.0.2");`, options: ['Ethernet4:10.0.0.2', 'Ethernet4', '10.0.0.2', '(none)'], answer: 0, explain: 'Split at the first ":" only: the entry key is Ethernet4:10.0.0.2 (interface and neighbor address).' },
      { q: 'Who normally writes APPL_DB?', options: ['SONiC daemons such as vlanmgrd and fpmsyncd', 'The operator, with config commands', 'The ASIC', 'syncd, from counters'], answer: 0, explain: 'Operators write CONFIG_DB; daemons compute APPL_DB.' },
      { q: 'A script reads `redis-cli -n 0 HGETALL "PORT_TABLE|Ethernet0"`. What does Redis return?', options: ['An empty result: no such key in APPL_DB', 'An error about the separator', 'The CONFIG_DB entry', 'The STATE_DB entry'], answer: 0, explain: 'Redis has no idea of separators; that key simply does not exist in database 0.' },
    ],
    practical: { task: 'Write the APPL_DB key for the member Ethernet8 of Vlan200.', accept: ['vlan_member_table:vlan200:ethernet8'], hint: 'VLAN_MEMBER_TABLE, ":" separators.', explain: 'VLAN_MEMBER_TABLE:Vlan200:Ethernet8.' },
  }),

  L({
    id: 'm16-redis.4', title: 'STATE_DB: what is ready right now',
    summary: 'STATE_DB (database 6, separator "|") records what really exists and is ready, so daemons can check their dependencies first.',
    prerequisites: ['m16-redis.3'],
    intro: [
      '**STATE_DB** is Redis database **6**, separator **"|"**. It records **state**: what really exists and is usable right now, not what was configured. Daemons write it after they have done something. Other daemons read it before doing something that depends on it.',
      'The common pattern is a **readiness entry**: a hash with the field `state` = `ok`. **portsyncd** writes `PORT_TABLE|Ethernet0` with `state` = `ok` once the port\'s Linux network interface exists (plus `admin_status` and `netdev_oper_status`). vlanmgrd writes `VLAN_TABLE|Vlan100` with `state` = `ok` after it has created the VLAN in Linux.',
      'A VLAN member has a **dependency** on both its VLAN and its port. So before adding Ethernet0 to Vlan100, a daemon checks both entries. **No entry and "not ok" both mean: wait.**',
      'STATE_DB reuses some APPL_DB table names (`PORT_TABLE`, `VLAN_TABLE`) with a different separator. `PORT_TABLE|Ethernet0` in database 6 and `PORT_TABLE:Ethernet0` in database 0 are two different entries in two different databases.',
    ],
    terms: [
      { term: 'STATE_DB', meaning: 'Redis database 6: what exists and is ready now. Separator "|".' },
      { term: 'Readiness entry', meaning: 'A STATE_DB entry with state=ok: it tells other daemons an object exists and can be used.' },
      { term: 'portsyncd', meaning: 'The swss daemon that watches Linux network interfaces and writes port state into STATE_DB.' },
      { term: 'Dependency', meaning: 'Something that must exist first: a VLAN member needs both its VLAN and its port.' },
    ],
    program: { note: 'A model of a readiness check: build the STATE_DB key with "|" and look for state=ok in a fixed list of entries. Step ready() for Ethernet4: its key is present but its state is not ok yet.', code: `#include <stdio.h>
#include <string.h>

// A few STATE_DB entries (key, value of the "state" field) at one moment.
const char *keys[3]  = {"PORT_TABLE|Ethernet0", "PORT_TABLE|Ethernet4", "VLAN_TABLE|Vlan100"};
const char *state[3] = {"ok", "", "ok"};

int ready(const char *table, const char *entry) {
    char key[64];
    snprintf(key, sizeof key, "%s|%s", table, entry);
    for (int i = 0; i < 3; i++) {
        if (strcmp(keys[i], key) == 0) {
            return strcmp(state[i], "ok") == 0;
        }
    }
    return 0;                       // no entry at all: not ready
}

int main(void) {
    printf("Ethernet0: %s\\n", ready("PORT_TABLE", "Ethernet0") ? "ready" : "wait");
    printf("Ethernet4: %s\\n", ready("PORT_TABLE", "Ethernet4") ? "ready" : "wait");
    printf("Vlan100:   %s\\n", ready("VLAN_TABLE", "Vlan100") ? "ready" : "wait");
    printf("Vlan200:   %s\\n", ready("VLAN_TABLE", "Vlan200") ? "ready" : "wait");
    return 0;
}
` },
    internals: [
      '**Configure.** sonic-buildimage\'s `database_config.json.j2` says `"STATE_DB" : { "id" : 6, "separator": "|", "instance" : "redis" }`. The table names are in swss-common\'s `schema.h`: `STATE_PORT_TABLE_NAME "PORT_TABLE"`, `STATE_VLAN_TABLE_NAME "VLAN_TABLE"`, `STATE_VLAN_MEMBER_TABLE_NAME "VLAN_MEMBER_TABLE"`.',
      '**Write.** In sonic-swss, portsyncd\'s `linksync.cpp` writes the port entry with the fields `state` = `ok`, `admin_status` and `netdev_oper_status`.',
      '**Check.** vlanmgrd\'s `isMemberStateOk()` and `isVlanStateOk()` read STATE_DB before configuring a member. A missing dependency is not an error: the daemon keeps the work and retries later (m16-swss.2).',
      '**React.** Unlike APPL_DB, STATE_DB is written with plain HSET/DEL. Readers that must react to changes subscribe to keyspace notifications for database 6, the same way as for CONFIG_DB.',
    ],
    experiments: [
      'Example 1: `ready("PORT_TABLE", "Ethernet0")` builds `PORT_TABLE|Ethernet0`, finds it with state ok and returns 1: the port\'s Linux interface exists.',
      'Example 2: `ready("PORT_TABLE", "Ethernet4")` finds the key, but its state is empty, so it returns 0: configured, but not ready yet.',
      'Example 3: `ready("VLAN_TABLE", "Vlan200")` finds no key at all and returns 0. To a dependent daemon, "no entry" and "not ok" mean the same thing: wait.',
      'In the program, set Ethernet4\'s state to "ok" and predict the output.',
    ],
    debug: {
      brief: 'This readiness check reports Ethernet0 as not ready although STATE_DB says state=ok. Find the mistake.',
      code: `#include <stdio.h>
#include <string.h>

const char *keys[1]  = {"PORT_TABLE|Ethernet0"};
const char *state[1] = {"ok"};

int ready(const char *table, const char *entry) {
    char key[64];
    snprintf(key, sizeof key, "%s:%s", table, entry);
    for (int i = 0; i < 1; i++) {
        if (strcmp(keys[i], key) == 0) {
            return strcmp(state[i], "ok") == 0;
        }
    }
    return 0;
}

int main(void) {
    printf("Ethernet0: %s\\n", ready("PORT_TABLE", "Ethernet0") ? "ready" : "wait");
    return 0;
}`,
      hint: 'Compare the key the function builds with the key that is stored.',
      rootCause: 'The key is built with ":" (the APPL_DB habit), giving PORT_TABLE:Ethernet0. STATE_DB uses "|", so no key matches and the function falls through to "not ready". The daemon would wait forever.',
      fix: 'Use the STATE_DB separator: snprintf(key, sizeof key, "%s|%s", table, entry);',
    },
    quiz: [
      { q: 'Which database number and separator does STATE_DB use?', options: ['6 and "|"', '0 and ":"', '4 and "|"', '2 and ":"'], answer: 0, explain: 'database_config.json: "STATE_DB" : { "id" : 6, "separator": "|" }.' },
      { q: 'STATE_DB VLAN_TABLE|Vlan100 has state=ok. What does it tell other daemons?', options: ['vlanmgrd has created the VLAN in Linux', 'The operator saved the configuration', 'The VLAN has counters', 'BGP is up'], answer: 0, explain: 'vlanmgrd writes it after creating the VLAN on the Linux side.' },
      { q: 'What does the lesson program print for Vlan200?', options: ['Vlan200:   wait', 'Vlan200:   ready', 'nothing', 'an error'], answer: 0, explain: 'There is no VLAN_TABLE|Vlan200 entry, so ready() returns 0.' },
      { q: 'Are PORT_TABLE|Ethernet0 (db 6) and PORT_TABLE:Ethernet0 (db 0) the same entry?', options: ['No: different databases, different keys, different roles', 'Yes, Redis merges them', 'Yes, the separator is ignored', 'Only on a virtual switch'], answer: 0, explain: 'Same table name, but one is state and the other is computed configuration for orchagent.' },
    ],
    practical: { task: 'Write the STATE_DB key that says whether Ethernet8 is ready.', accept: ['port_table|ethernet8'], hint: 'Table PORT_TABLE, separator "|".', explain: 'PORT_TABLE|Ethernet8, written by portsyncd with state=ok.' },
  }),

  L({
    id: 'm16-redis.5', title: 'ASIC_DB: SAI objects and their ids',
    summary: 'ASIC_DB (database 1, separator ":") holds the SAI objects orchagent created, keyed by object type and virtual object id.',
    prerequisites: ['m16-redis.4'],
    intro: [
      '**ASIC_DB** is Redis database **1**, separator **":"**. It holds the switch chip\'s view of the world as **SAI** objects: ports, VLANs, VLAN members, routes. SAI (Switch Abstraction Interface) is the vendor-neutral C API that orchagent calls. Every object it creates gets a 64-bit **object id**.',
      'All objects live in one table, **ASIC_STATE**. The entry key is the SAI object type, then the object id: `ASIC_STATE:SAI_OBJECT_TYPE_VLAN:oid:0x26000000000024` (an example id). The fields are SAI attributes, such as `SAI_VLAN_ATTR_VLAN_ID` = `100`.',
      'The id in ASIC_DB is a **virtual object id** (VID) made by the sairedis library, not the chip\'s own real id (RID). Together they are the **VID / RID** pair. **A VID carries its object type in bits 55..48**, the second-highest byte: `0x26` = 38 = `SAI_OBJECT_TYPE_VLAN`, `0x01` = `SAI_OBJECT_TYPE_PORT`. You can tell what an id is just by reading it.',
    ],
    terms: [
      { term: 'ASIC_DB', meaning: 'Redis database 1: the SAI objects orchagent asked for. Separator ":".' },
      { term: 'SAI', meaning: 'Switch Abstraction Interface: the vendor-neutral C API for programming a switch chip.' },
      { term: 'ASIC_STATE', meaning: 'The single ASIC_DB table that holds every SAI object, keyed by type and id.' },
      { term: 'VID / RID', meaning: 'Virtual object id (made by sairedis, used in ASIC_DB) / real id returned by the vendor\'s SAI.' },
    ],
    lab: { id: 'm16-redisdb', props: { db: 'ASIC_DB' }, caption: 'ASIC_DB is open. Click an ASIC_STATE entry and decode its object id in the OID decoder: the second byte is the SAI object type.' },
    program: { note: 'A model of decoding an ASIC_DB key: skip "ASIC_STATE:", read the type up to the next ":", then take the two hex digits for bits 55..48 of the id (the 13th and 14th digits from the right). Step type_of() for the port id: it has only 13 digits, so its top digit is 0.', code: `#include <stdio.h>
#include <string.h>

int hexval(char c) { return c <= '9' ? c - '0' : c - 'a' + 10; }

// Object type of a VID = bits 55..48 = hex digits 14 and 13 from the right.
int type_of(const char *id) {
    int n = (int)strlen(id);
    int hi = n >= 14 ? hexval(id[n - 14]) : 0;
    return hi * 16 + hexval(id[n - 13]);
}

void decode(const char *key) {
    const char *p = key + strlen("ASIC_STATE:");   // skip the table name
    int i = 0;
    while (p[i] != ':') {                          // the object type ends at the next ':'
        putchar(p[i]);
        i++;
    }
    printf(" -> type byte %d\\n", type_of(p + i + strlen(":oid:0x")));
}

int main(void) {
    decode("ASIC_STATE:SAI_OBJECT_TYPE_VLAN:oid:0x26000000000024");
    decode("ASIC_STATE:SAI_OBJECT_TYPE_PORT:oid:0x1000000000002");
    decode("ASIC_STATE:SAI_OBJECT_TYPE_SWITCH:oid:0x21000000000000");
    return 0;
}
` },
    internals: [
      '**Configure.** `database_config.json.j2` says `"ASIC_DB" : { "id" : 1, "separator": ":", "instance" : "redis" }`. The table name comes from sonic-sairedis `lib/sairediscommon.h`: `#define ASIC_STATE_TABLE "ASIC_STATE"`.',
      '**Type.** Object type numbers are SAI\'s `sai_object_type_t` in opencomputeproject/SAI `inc/saitypes.h`: PORT = 1, VIRTUAL_ROUTER = 3, SWITCH = 33, ROUTE_ENTRY = 37, VLAN = 38, VLAN_MEMBER = 39.',
      '**Build.** sairedis builds a VID in `lib/VirtualObjectIdManager.cpp` from bit fields: switch index in the top byte, object type in the next byte (bits 55..48), then a global context, and a running object index in the low bits. syncd owns the real chip and keeps two hashes in ASIC_DB, `VIDTORID` and `RIDTOVID`, to translate between virtual and real ids.',
      '**Key by content.** Objects without an id of their own, such as routes and neighbors, use a JSON key: `ASIC_STATE:SAI_OBJECT_TYPE_ROUTE_ENTRY:{"dest":"0.0.0.0/0","switch_id":"oid:0x21000000000000","vr":"oid:0x3000000000002"}`, as in sonic-sairedis test recordings. Splitting this at every ":" is hopeless. A reader splits off "ASIC_STATE" and the object type, and keeps the rest whole.',
    ],
    experiments: [
      'Example 1: `oid:0x26000000000024` has 14 hex digits. Digits 14 and 13 from the right are "2" and "6", so the type byte is 0x26 = 38 = SAI_OBJECT_TYPE_VLAN.',
      'Example 2: `oid:0x1000000000002` has 13 digits, because the leading zero is not written. The type byte is 0x01 = 1 = SAI_OBJECT_TYPE_PORT.',
      'Example 3: `oid:0x3000000000002` (the vr in the route key) decodes to 0x03 = SAI_OBJECT_TYPE_VIRTUAL_ROUTER, and `oid:0x21000000000000` to 0x21 = 33 = SAI_OBJECT_TYPE_SWITCH.',
      'Add a decode() call for "ASIC_STATE:SAI_OBJECT_TYPE_VLAN_MEMBER:oid:0x27000000000600" and predict the type byte.',
    ],
    debug: {
      brief: 'A script decodes object types by taking the FIRST two hex digits after "0x". It says oid:0x1000000000002 is type 16, which does not exist as a port. Why?',
      hint: 'Leading zeros are not printed in a hex number.',
      rootCause: 'The id is printed without leading zeros, so the number of digits varies. For 0x1000000000002 the first two digits "10" are the type nibble 1 plus the first nibble of the next field. Reading from the left only works when the id has exactly 14 digits (or 16, with a switch index).',
      fix: 'Count from the right, where bit positions are fixed (digits 14 and 13 from the right), or parse the whole id into a 64-bit integer and take (vid >> 48) & 0xff.',
    },
    quiz: [
      { q: 'Which database number and separator does ASIC_DB use?', options: ['1 and ":"', '4 and "|"', '0 and ":"', '6 and "|"'], answer: 0, explain: '"ASIC_DB" : { "id" : 1, "separator": ":" }.' },
      { q: 'Which SAI object type is oid:0x26000000000024?', options: ['VLAN', 'PORT', 'ROUTE_ENTRY', 'SWITCH'], answer: 0, explain: 'Bits 55..48 hold 0x26 = 38 = SAI_OBJECT_TYPE_VLAN.' },
      { q: 'What does the lesson program print for the SWITCH key?', options: ['SAI_OBJECT_TYPE_SWITCH -> type byte 33', 'SAI_OBJECT_TYPE_SWITCH -> type byte 21', 'SAI_OBJECT_TYPE_SWITCH -> type byte 2', 'SAI_OBJECT_TYPE_SWITCH -> type byte 0'], answer: 0, explain: 'Type byte 0x21, printed in decimal with %d: 33.' },
      { q: 'Where does syncd keep the mapping from virtual to real object ids?', options: ['In the VIDTORID and RIDTOVID hashes in ASIC_DB', 'In CONFIG_DB', 'In config_db.json', 'Nowhere: VIDs are real ids'], answer: 0, explain: 'The VID is sairedis\'s; the RID belongs to the vendor SAI.' },
    ],
    practical: { task: 'What SAI object type number is stored in bits 55..48 of oid:0x27000000000600? (decimal)', accept: ['39'], hint: '0x27 in decimal.', explain: '0x27 = 39 = SAI_OBJECT_TYPE_VLAN_MEMBER.' },
  }),

  L({
    id: 'm16-redis.6', title: 'COUNTERS_DB: statistics by object id',
    summary: 'COUNTERS_DB (database 2, separator ":") holds statistics keyed by SAI object id. Name maps such as COUNTERS_PORT_NAME_MAP turn a port name into that id.',
    prerequisites: ['m16-redis.5'],
    intro: [
      '**COUNTERS_DB** is Redis database **2**, separator **":"**. It holds statistics read from the switch chip: packets and bytes in and out per port, drops, queue counters. syncd\'s **flex counter** code refreshes them periodically, not on every packet.',
      'Counters are stored per SAI object, keyed by the object id from ASIC_DB. `COUNTERS:oid:0x1000000000002` holds fields such as `SAI_PORT_STAT_IF_IN_UCAST_PKTS` and `SAI_PORT_STAT_IF_IN_OCTETS`, named after SAI\'s statistics enums.',
      'People think in names (Ethernet0), not ids. So COUNTERS_DB also has **name maps**, one hash per object kind. **COUNTERS_PORT_NAME_MAP** maps `Ethernet0` to its port id. Reading a port\'s counters is a **two-step lookup: name → id in the map, then id → counters**. `show interfaces counters`, SNMP and streaming telemetry all do this.',
    ],
    terms: [
      { term: 'COUNTERS_DB', meaning: 'Redis database 2: statistics per SAI object id. Separator ":".' },
      { term: 'COUNTERS_PORT_NAME_MAP', meaning: 'A COUNTERS_DB hash with one field per port: port name → port object id.' },
      { term: 'Flex counter', meaning: 'syncd\'s mechanism that polls SAI statistics at a set interval and writes them into COUNTERS_DB.' },
    ],
    program: { note: 'A model of the two-step lookup with made-up counter values: find the port id in the name map, build the COUNTERS key with ":", then find the counters. Step lookup() for Ethernet4 and watch the key change from a name to an id.', code: `#include <stdio.h>
#include <string.h>

// COUNTERS_PORT_NAME_MAP: field = port name, value = port object id
const char *map_name[2] = {"Ethernet0", "Ethernet4"};
const char *map_oid[2]  = {"oid:0x1000000000002", "oid:0x1000000000003"};
// COUNTERS:<oid> -> SAI_PORT_STAT_IF_IN_UCAST_PKTS (example values)
const char *ctr_key[2]  = {"COUNTERS:oid:0x1000000000002", "COUNTERS:oid:0x1000000000003"};
int in_ucast[2]         = {1200, 37};

void lookup(const char *port) {
    char key[64];
    for (int i = 0; i < 2; i++) {
        if (strcmp(map_name[i], port) != 0) continue;
        snprintf(key, sizeof key, "COUNTERS:%s", map_oid[i]);
        for (int j = 0; j < 2; j++) {
            if (strcmp(ctr_key[j], key) == 0) {
                printf("%s -> %s -> IN_UCAST_PKTS=%d\\n", port, key, in_ucast[j]);
                return;
            }
        }
    }
    printf("%s -> not in COUNTERS_PORT_NAME_MAP\\n", port);
}

int main(void) {
    lookup("Ethernet4");
    lookup("Ethernet0");
    lookup("Ethernet8");
    return 0;
}
` },
    internals: [
      '**Configure.** `database_config.json.j2` says `"COUNTERS_DB" : { "id" : 2, "separator": ":", "instance" : "redis" }`. The names are in swss-common\'s `schema.h`: `COUNTERS_TABLE "COUNTERS"` and `COUNTERS_PORT_NAME_MAP "COUNTERS_PORT_NAME_MAP"`.',
      '**Map.** orchagent\'s PortsOrch fills `COUNTERS_PORT_NAME_MAP` as it creates ports, and sets up which counters syncd should collect.',
      '**Poll.** syncd\'s flex counter code (`syncd/FlexCounter.cpp` in sonic-sairedis) calls the SAI get-stats functions at the configured interval and writes the results into the `COUNTERS` table.',
      '**Read.** Counters are polled, so a value is a snapshot from the last poll. Two reads a few milliseconds apart can return the same number while traffic flows.',
    ],
    experiments: [
      'Example 1: `lookup("Ethernet4")` finds oid:0x1000000000003 in the map, builds `COUNTERS:oid:0x1000000000003` and prints 37. Name → id → counters.',
      'Example 2: `lookup("Ethernet8")` is not in the map and prints `not in COUNTERS_PORT_NAME_MAP`. Without the id there is no way to find the counters.',
      'Example 3: on a switch, `redis-cli -n 2 HGET COUNTERS_PORT_NAME_MAP Ethernet0` prints the id. `redis-cli -n 2 HGET COUNTERS:oid:<that id> SAI_PORT_STAT_IF_IN_UCAST_PKTS` then prints the count. The program does the same two steps.',
      'Decode oid:0x1000000000003 as in the previous part: what object type is it?',
    ],
    debug: {
      brief: 'A script builds the counters key as "COUNTERS|oid:0x1000000000002" and always finds nothing. Explain.',
      hint: 'Which separator does COUNTERS_DB use?',
      rootCause: 'COUNTERS_DB uses ":", like APPL_DB and ASIC_DB. "COUNTERS|oid:…" is a different key that does not exist, and Redis returns an empty result without an error.',
      fix: 'Build COUNTERS:oid:0x1000000000002 (table, ":", the id exactly as stored in the name map).',
    },
    quiz: [
      { q: 'Which database number and separator does COUNTERS_DB use?', options: ['2 and ":"', '4 and "|"', '6 and "|"', '0 and ":"'], answer: 0, explain: '"COUNTERS_DB" : { "id" : 2, "separator": ":" }.' },
      { q: 'What is the key of a port\'s counters?', options: ['COUNTERS:<port object id>', 'COUNTERS:Ethernet0', 'PORT|Ethernet0', 'COUNTERS_PORT_NAME_MAP:Ethernet0'], answer: 0, explain: 'Counters are keyed by object id; the name map gives the id.' },
      { q: 'What does the lesson program print for Ethernet0?', options: ['Ethernet0 -> COUNTERS:oid:0x1000000000002 -> IN_UCAST_PKTS=1200', 'Ethernet0 -> COUNTERS:oid:0x1000000000003 -> IN_UCAST_PKTS=37', 'Ethernet0 -> not in COUNTERS_PORT_NAME_MAP', 'Ethernet0 -> COUNTERS:Ethernet0 -> IN_UCAST_PKTS=1200'], answer: 0, explain: 'Ethernet0 maps to …0002, whose example count is 1200.' },
      { q: 'Who writes the counter values into COUNTERS_DB?', options: ['syncd, polling SAI statistics (flex counters)', 'The operator', 'vlanmgrd', 'portsyncd'], answer: 0, explain: 'syncd owns the chip and polls its statistics at the configured interval.' },
    ],
    practical: { task: 'Which COUNTERS_DB hash maps a port name such as Ethernet0 to its object id?', accept: ['counters_port_name_map'], hint: 'COUNTERS_…_NAME_MAP.', explain: 'COUNTERS_PORT_NAME_MAP, filled by orchagent\'s PortsOrch.' },
  }),
];
