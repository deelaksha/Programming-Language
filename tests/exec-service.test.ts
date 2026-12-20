// Integration tests for exec-service/server.mjs. Runs that need Docker and the sandbox image are
// skipped (and reported as skipped) when they are not available on the test machine.
// To test an already-running service instead (for example the single-image bwrap build):
//   B2H_TEST_EXEC_URL=https://exec.example.org B2H_TEST_EXEC_TOKEN=... node --import tsx --test tests/exec-service.test.ts
// The fork-bomb test runs against an external service only with B2H_TEST_DESTRUCTIVE=1: run it only
// against a properly deployed service (non-root, limits enforced), never a privileged test container.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';

const EXTERNAL = process.env.B2H_TEST_EXEC_URL;
const PORT = 18787 + Math.floor(Math.random() * 1000);
const URL_ = EXTERNAL || `http://127.0.0.1:${PORT}`;
const TOKEN = EXTERNAL ? process.env.B2H_TEST_EXEC_TOKEN! : 'test-token-0123456789abcdef0123';
const dockerOk = !!EXTERNAL || spawnSync('docker', ['image', 'inspect', process.env.B2H_SANDBOX_IMAGE || 'b2h-sandbox:dev'], { stdio: 'ignore' }).status === 0;
let srv: ChildProcess;

const run = (body: unknown, token = TOKEN, signal?: AbortSignal, client = 'c1') => fetch(`${URL_}/run`, {
  method: 'POST', signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, 'x-b2h-client': client }, body: JSON.stringify(body),
});
const sandboxes = () => spawnSync('docker', ['ps', '-q', '--filter', 'label=b2h.sandbox=1']).stdout.toString().trim();

before(async () => {
  if (EXTERNAL) return;
  srv = spawn('node', ['exec-service/server.mjs'], { env: { ...process.env, B2H_EXEC_TOKEN: TOKEN, B2H_EXEC_PORT: String(PORT), B2H_RATE_PER_MIN: '6' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`${URL_}/health`); return; } catch { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('service did not start');
});
after(() => { srv?.kill('SIGTERM'); });

test('refuses to start without a strong token', { skip: !!EXTERNAL && 'external service' }, () => {
  const r = spawnSync('node', ['exec-service/server.mjs'], { env: { ...process.env, B2H_EXEC_TOKEN: 'short' }, timeout: 5000 });
  assert.equal(r.status, 1);
  assert.match(r.stderr.toString(), /at least 24 characters/);
});

test('health reports the sandbox state and limits without authentication', async () => {
  const r = await fetch(`${URL_}/health`); const j = await r.json();
  assert.equal(j.ok, dockerOk); assert.equal(r.status, dockerOk ? 200 : 503);
  assert.equal(j.limits.memory, '256m'); assert.equal(typeof j.active, 'number');
});

test('rejects missing or wrong tokens', async () => {
  assert.equal((await run({ code: 'int main(void){return 0;}' }, 'wrong')).status, 401);
  assert.equal((await fetch(`${URL_}/run`, { method: 'POST', body: '{}' })).status, 401);
});

test('validates the request', async () => {
  const bad = async (b: unknown, re: RegExp) => { const r = await run(b, TOKEN, undefined, 'v'); assert.equal(r.status, 400); assert.match((await r.json()).error, re); };
  await bad({ code: '' }, /No source/);
  await bad({ code: 'x', std: 'gnu89' }, /standard/);
  await bad({ code: 'x', stdin: 'y'.repeat(5000) }, /stdin/);
  const big = await run({ code: 'x'.repeat(100 * 1024) }, TOKEN, undefined, 'v2');
  assert.equal(big.status, 413);
  assert.equal((await fetch(`${URL_}/run`, { method: 'GET' })).status, 405);
  assert.equal((await fetch(`${URL_}/nope`)).status, 404);
});

test('compiles, runs and traces a program', { skip: !dockerOk && 'Docker or the sandbox image is not available' }, async () => {
  const r = await run({ code: '#include <stdio.h>\nint main(void) {\n    int a = 10;\n    int *p = &a;\n    *p = 20;\n    printf("%d\\n", a);\n    return 3;\n}\n', stdin: '' }, TOKEN, undefined, 'r1');
  const j = await r.json();
  assert.equal(j.ok, true, j.error);
  assert.equal(j.result.compile.ok, true);
  assert.equal(j.result.run.stdout, '20\n'); assert.equal(j.result.run.exitCode, 3);
  const steps = j.result.trace.steps;
  assert.ok(steps.length >= 4);
  const p = steps.at(-1).frames[0].vars.find((v: { name: string }) => v.name === 'p');
  const a = steps.at(-1).frames[0].vars.find((v: { name: string }) => v.name === 'a');
  assert.equal(p.pointsTo, a.addr, 'p holds the real address of a');
  assert.match(steps[0].regs.rsp ?? '', /^0x7ff/, 'registers are captured (rsp is in the stack mapping)');
  assert.ok(j.result.versions.some((v: string) => /gcc/.test(v)));
});

test('returns compiler errors', { skip: !dockerOk && 'Docker or the sandbox image is not available' }, async () => {
  const j = await (await run({ code: 'int main(void) { return x; }\n' }, TOKEN, undefined, 'r2')).json();
  assert.equal(j.ok, true);
  assert.equal(j.result.compile.ok, false);
  assert.match(j.result.compile.output, /'x' undeclared/);
});

test('cancelling a run removes its sandbox container', { skip: (EXTERNAL ? 'external service: containers are not visible' : !dockerOk && 'Docker or the sandbox image is not available') }, async () => {
  const ac = new AbortController();
  const p = run({ code: 'int main(void) { for (;;); }\n' }, TOKEN, ac.signal, 'r3').catch(e => e);
  await new Promise(r => setTimeout(r, 2500));
  assert.notEqual(sandboxes(), '', 'a sandbox is running');
  ac.abort(); await p;
  for (let i = 0; i < 30 && sandboxes(); i++) await new Promise(r => setTimeout(r, 200));
  assert.equal(sandboxes(), '', 'no sandbox container is left');
});

test('rate-limits each client', { skip: !!EXTERNAL && 'external service has its own limits' }, async () => {
  const codes: number[] = [];
  for (let i = 0; i < 8; i++) codes.push((await run({ code: '' }, TOKEN, undefined, 'flood')).status);
  assert.deepEqual(codes.slice(0, 6), [400, 400, 400, 400, 400, 400]);
  assert.deepEqual(codes.slice(6), [429, 429]);
  assert.equal((await run({ code: '' }, TOKEN, undefined, 'other')).status, 400, 'other clients are not affected');
});

// What a submitted program can reach. Each probe prints one line; the sandbox must refuse all of them.
const PROBE = `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <arpa/inet.h>
#include <sys/socket.h>

int main(void) {
    int s = socket(AF_INET, SOCK_STREAM, 0);
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons(53) };
    inet_pton(AF_INET, "1.1.1.1", &a.sin_addr);
    printf("net:%s\\n", connect(s, (struct sockaddr *)&a, sizeof a) == 0 ? "OPEN" : "blocked");
    printf("token-env:%s\\n", getenv("B2H_EXEC_TOKEN") ? "VISIBLE" : "absent");
    FILE *f = fopen("/proc/1/environ", "r"); char buf[8192] = {0}; size_t n = f ? fread(buf, 1, sizeof buf - 1, f) : 0;
    for (size_t i = 0; i < n; i++) if (!buf[i]) buf[i] = ' ';
    printf("token-pid1:%s\\n", strstr(buf, "B2H_EXEC_TOKEN") ? "VISIBLE" : "absent");
    printf("service-files:%s\\n", fopen("/srv/exec/server.mjs", "r") ? "VISIBLE" : "absent");
    printf("docker-socket:%s\\n", access("/var/run/docker.sock", F_OK) == 0 ? "VISIBLE" : "absent");
    printf("write-usr:%s\\n", fopen("/usr/bin/x", "w") ? "WRITABLE" : "denied");
    printf("uid:%d\\n", (int)getuid());
    return 0;
}
`;

test('a program cannot reach the network, the service token, service files or the Docker socket', { skip: !dockerOk && 'Docker or the sandbox image is not available' }, async () => {
  const j = await (await run({ code: PROBE }, TOKEN, undefined, 'iso1')).json();
  assert.equal(j.ok, true, j.error);
  const out = j.result.run.stdout as string;
  assert.match(out, /net:blocked/); assert.match(out, /token-env:absent/); assert.match(out, /token-pid1:absent/);
  assert.match(out, /service-files:absent/); assert.match(out, /docker-socket:absent/); assert.match(out, /write-usr:denied/);
  assert.match(out, /uid:10001/);
});

test('an endless loop is stopped and the service stays healthy', { skip: !dockerOk && 'Docker or the sandbox image is not available' }, async () => {
  const loop = await (await run({ code: 'int main(void) {\n    for (;;) ;\n}\n' }, TOKEN, undefined, 'iso2')).json();
  assert.equal(loop.ok, true, loop.error);
  assert.notEqual(loop.result.run.exitCode, 0, 'the plain run was killed');
  assert.equal(loop.result.trace.stopReason, 'timeout');
  const h = await (await fetch(`${URL_}/health`)).json();
  assert.equal(h.ok, true); assert.equal(h.active, 0);
});

test('a fork bomb is contained', { skip: EXTERNAL && !process.env.B2H_TEST_DESTRUCTIVE ? 'external service: set B2H_TEST_DESTRUCTIVE=1 against a real deployment' : !dockerOk && 'Docker or the sandbox image is not available' }, async () => {
  const bomb = await (await run({ code: '#include <unistd.h>\nint main(void) {\n    for (;;) fork();\n}\n' }, TOKEN, undefined, 'iso3')).json();
  assert.ok(bomb.ok === true || /stopped|limit/.test(bomb.error), bomb.error);
  const h = await (await fetch(`${URL_}/health`)).json();
  assert.equal(h.ok, true); assert.equal(h.active, 0);
});
