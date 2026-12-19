# Sandbox image for Real C execution mode. Pinned toolchain: Debian 12 (bookworm) ships
# GCC 12.2, GDB 13.1, glibc 2.36 and strace 6.1 — versions are reported in every run.
FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends gcc libc6-dev gdb strace coreutils \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -u 10001 -M -s /usr/sbin/nologin student
COPY tracer.py /opt/b2h/tracer.py
COPY run.sh /opt/b2h/run.sh
RUN chmod 0555 /opt/b2h/run.sh && chmod 0444 /opt/b2h/tracer.py
USER 10001
WORKDIR /work
ENTRYPOINT ["/opt/b2h/run.sh"]
