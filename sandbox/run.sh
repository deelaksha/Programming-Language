#!/bin/sh
# Runs INSIDE the sandbox container as an unprivileged user; /work is a small tmpfs.
# Input: C source on stdin. Options (validated by the server): B2H_STD, B2H_SAN, B2H_STDIN (base64).
# Output: one JSON document, printed by tracer.py after the marker @@B2H@@.
cd /work || exit 1
head -c 65536 > prog.c
printf '%s' "${B2H_STDIN:-}" | base64 -d > stdin.txt 2>/dev/null || : > stdin.txt
STD="${B2H_STD:-c17}"

# This script is PID 1 in the container. kill -1 signals every other process, so children
# that the student's program left behind (for example a fork loop) cannot outlive a run.
reap() { for _ in 1 2 3; do kill -9 -1 2>/dev/null; sleep 0.1; done; }

{ gcc --version | head -n1; gdb --version | head -n1; strace -V | head -n1; ldd --version | head -n1; } > versions.txt 2>&1

# 1. compile for tracing: debug info, no optimization, frame pointers kept
gcc -std="$STD" -g -O0 -Wall -Wextra -fno-omit-frame-pointer -o prog prog.c > cc.txt 2>&1
echo $? > cc.rc

if [ "$(cat cc.rc)" = 0 ]; then
  # 2. a normal run under strace: the real system calls and the real (fully buffered) output
  timeout -s KILL 5 strace -f -qq -s 40 -o strace.txt ./prog < stdin.txt > run.out 2> run.err
  echo $? > run.rc
  reap
  # 3. optional sanitizer build and run
  if [ "${B2H_SAN:-0}" = 1 ]; then
    if gcc -std="$STD" -g -O0 -fsanitize=address,undefined -fno-omit-frame-pointer -o prog_san prog.c > san_cc.txt 2>&1; then
      ASAN_OPTIONS=detect_leaks=0:color=never UBSAN_OPTIONS=print_stacktrace=1:color=never \
        timeout -s KILL 5 ./prog_san < stdin.txt > san.out 2> san.err
      echo $? > san.rc
      reap
    fi
  fi
fi

# 4. step-by-step trace with gdb (also emits the JSON result, including a failed compile)
exec timeout -s KILL 25 gdb -nx -q -batch -x /opt/b2h/tracer.py
