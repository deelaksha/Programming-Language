# Deploying real C execution

The web app (Next.js) and the execution backend are separate:

```
browser ──HTTPS──▶ web app (Vercel or any Node host)          never runs Docker or student code
                     /api/run  ── validates, adds the learner's address,
                               ── HTTPS + bearer token ──▶ execution VM
                                                            Caddy :443 → exec-service (127.0.0.1:8787)
                                                              └─ docker run --rm b2h-sandbox (one per run)
                                                                   gcc → strace run → gdb trace → JSON
```

## Why it failed before

`/api/run` called `docker` directly on the web host. Vercel functions have no Docker binary or daemon,
so every run failed with `cannot start docker: spawn docker ENOENT`. Serverless platforms cannot host
this kind of sandbox at all, so the sandbox now runs on its own VM and the web app calls it over HTTPS.

## What the web app does without a backend

`GET /api/run` reports `{ available, backend, reason }`. With no service configured, lessons say
**Execution service unavailable**. For the 153 Real-only lesson programs, the app can replay a
**Recorded execution**: a genuine trace captured with the same sandbox (`public/recorded/*.json.gz`,
made by `npm run record:runs`). Recordings are labeled with their date and gcc version, and only the
unmodified lesson program can be replayed. Edited code needs the live service.

## Two ways to host it

| | A. VM with Docker (sections 1–4) | B. Single image, no Docker (section 5) |
|---|---|---|
| Where | any Linux VM you manage | a microVM container host such as Fly.io Machines |
| Per-run isolation | a fresh Docker container | bubblewrap namespaces inside the service's own image |
| Tested | yes: all 11 tests in `tests/exec-service.test.ts` | the run and isolation tests pass in a local test container; **not yet run on a real host** |

Both use the same `runner.mjs`, `run.sh` and `tracer.py`, so lessons behave the same.

## 1. The VM

- A dedicated small Linux VM that runs **nothing else**: no other services, no credentials, no access
  to other infrastructure. 2 vCPU and 2 GB RAM serve `B2H_MAX_CONCURRENT=2`.
- Ubuntu 24.04 or Debian 12, with Docker Engine and Node.js 18 or newer.
- Firewall: inbound 22 (admin, preferably from your address only) and 443; outbound only what updates need.
- Do not mount the Docker socket into any container. The service talks to dockerd as a host process.

## 2. Install

```sh
sudo useradd --system --create-home --groups docker b2hexec
sudo mkdir -p /opt/b2h && sudo chown b2hexec /opt/b2h
# copy this repository's sandbox/ and exec-service/ folders to /opt/b2h/
sudo -u b2hexec docker build -t b2h-sandbox:dev /opt/b2h/sandbox
sudo cp /opt/b2h/exec-service/b2h-exec.env.example /etc/b2h-exec.env
sudo chmod 600 /etc/b2h-exec.env
openssl rand -hex 32          # put this into B2H_EXEC_TOKEN in /etc/b2h-exec.env
sudo cp /opt/b2h/exec-service/b2h-exec.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now b2h-exec
curl -s http://127.0.0.1:8787/health          # {"ok":true,...}
```

HTTPS with Caddy (automatic certificates): install Caddy, adapt `Caddyfile.example` with your
domain, and reload. `curl https://exec.example.org/health` must answer from outside.

## 3. Connect the web app

In the Vercel project (Settings → Environment Variables), for Production:

| Variable | Value |
|---|---|
| `B2H_EXEC_URL` | `https://exec.example.org` |
| `B2H_EXEC_TOKEN` | the same secret as on the VM |

Redeploy. `https://<site>/api/run` should report `"available":true,"backend":"remote"`.
The token stays on the server: the browser only ever talks to `/api/run`.

## 4. Verify

```sh
# on the VM, from a checkout of the repository
npm ci && node --import tsx --test tests/exec-service.test.ts
```

The tests start a private copy of the service and check authentication, validation, a traced run
(real addresses and registers), compile errors, cancellation (no container left), and rate limiting.

## Isolation and limits

Each run gets a fresh container, removed afterwards:

| Control | Setting |
|---|---|
| Network | `--network none` |
| Filesystem | read-only root; `/work` tmpfs 16 MB, `/tmp` 8 MB; no host mounts |
| Privileges | non-root uid 10001, `--cap-drop ALL`, `no-new-privileges` |
| Resources | 1 CPU, 256 MB RAM (no swap), 64 processes, 256 open files, 16 MB max file size |
| Time | program 5 s, gdb trace 25 s, whole container 45 s, 2 s per traced line |
| Output | result capped at 24 MB; source 64 KiB; stdin 4 KiB |
| Abuse | bearer token; per-learner and global rate limits per minute; 2 concurrent runs |
| Cleanup | container removed on finish, timeout, cancel (learner presses Stop or leaves) and at service start |

Residual risks:

- Containers share the VM's kernel. A kernel exploit inside a sandbox would reach the VM, which is why
  the VM must hold nothing of value and be easy to rebuild.
- For stronger isolation, Docker can use gVisor (`B2H_DOCKER_RUNTIME=runsc`). gdb and strace rely on
  `ptrace`, which gVisor implements only partly, so run the verification tests before switching.
  That has not been tested here.
- A member of the `docker` group can control dockerd, which is equivalent to root on the VM. Only the
  service account is in it.
- Kernel modules are never built or loaded by this service. Module 12 uses user-space models;
  learners load real modules only in their own disposable VM.

## 5. Option B: single image (no Docker on the host)

`exec-service/Dockerfile` packages gcc, gdb, strace, bubblewrap and the service into one image. Set
`B2H_ISOLATION=bwrap` (the image does this). Each run then starts:

```
prlimit (address space 2 GB per process, CPU 40 s, 128 processes, 256 files, 16 MB files, no core)
  └─ bwrap --unshare-all --die-with-parent --clearenv
       read-only /usr /etc /lib /bin and the sandbox scripts; fresh /proc, /dev, /tmp; /work tmpfs 16 MB
       uid 10001, no network except an empty loopback, no service files, no token in the environment
```

Build and deploy (Fly.io example; any host that runs an image in its own microVM works the same way):

```sh
docker build -f exec-service/Dockerfile -t b2h-exec .
cp exec-service/fly.toml.example fly.toml   # edit the app name
fly launch --no-deploy --copy-config
fly secrets set B2H_EXEC_TOKEN=$(openssl rand -hex 32)
fly deploy
curl https://<app>.fly.dev/health           # must say "ok":true
```

Then set `B2H_EXEC_URL=https://<app>.fly.dev` and the token in Vercel (section 3) and verify:

```sh
B2H_TEST_EXEC_URL=https://<app>.fly.dev B2H_TEST_EXEC_TOKEN=<token> \
  node --import tsx --test tests/exec-service.test.ts
```

If `/health` says the host does not allow unprivileged user namespaces, this host cannot run option B.
That is the case for a plain `docker run` on Ubuntu 24.04 (AppArmor restricts user namespaces, and
Docker's default seccomp profile blocks them), so use a microVM host or option A.

How option B differs from option A:

- Memory is limited per process (2 GB of address space; gdb with Python needs about that), not as a
  256 MB total; the Machine's own memory size is the overall cap. AddressSanitizer needs far more address
  space, so the sanitizer option is turned off in this mode.
- The process limit counts every process of the service's user, including the service itself.
- A run that ends or is cancelled is killed with its whole namespace (`--die-with-parent`), so no
  sandbox outlives its request.
- ASLR can be turned off for gdb runs, so traced addresses repeat between runs.

## Refreshing the recordings

After changing a Real-only lesson program (on a machine with Docker and the image):

```sh
npm run record:runs                # all lessons, about 10 minutes
npm run record:runs -- '^m5-'      # only matching lesson ids
```

`tests/recordings.test.ts` fails if a Real-only lesson has no recording or if its recording was made
from different code.
