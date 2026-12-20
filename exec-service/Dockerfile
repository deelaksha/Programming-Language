# Execution service as ONE image, for container hosts that cannot run Docker inside (for example a
# Fly.io Machine or another microVM-based host). Each run is isolated with bubblewrap namespaces.
# Build from the repository root:   docker build -f exec-service/Dockerfile -t b2h-exec .
# The host must allow unprivileged user namespaces (true on most microVM hosts; plain Docker blocks them
# with its default seccomp profile, see DEPLOY.md).
FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends gcc libc6-dev gdb strace coreutils bubblewrap util-linux nodejs ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -u 10002 -m -s /usr/sbin/nologin svc
COPY sandbox/run.sh sandbox/tracer.py /opt/b2h/
COPY exec-service/server.mjs exec-service/runner.mjs /srv/exec/
RUN chmod 0555 /opt/b2h/run.sh && chmod 0444 /opt/b2h/tracer.py
ENV B2H_ISOLATION=bwrap B2H_SANDBOX_DIR=/opt/b2h B2H_EXEC_HOST=0.0.0.0 B2H_EXEC_PORT=8787 B2H_MAX_CONCURRENT=2
USER svc
WORKDIR /srv/exec
EXPOSE 8787
CMD ["node", "server.mjs"]
