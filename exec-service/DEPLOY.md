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

## Refreshing the recordings

After changing a Real-only lesson program (on a machine with Docker and the image):

```sh
npm run record:runs                # all lessons, about 10 minutes
npm run record:runs -- '^m5-'      # only matching lesson ids
```

`tests/recordings.test.ts` fails if a Real-only lesson has no recording or if its recording was made
from different code.
