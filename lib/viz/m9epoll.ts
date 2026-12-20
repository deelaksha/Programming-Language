// Model of epoll for the m9-epoll lab: sockets with queued bytes, the epoll interest list, the
// kernel's ready list, and what epoll_wait returns, level-triggered or edge-triggered. All sockets
// are non-blocking. fd numbers are examples; fd 3 is a listening socket.

export interface Sock { fd: number; kind: 'listen' | 'conn'; bytes: number; hup: boolean; backlog: number; edge: boolean }
export interface Interest { fd: number; et: boolean }
export interface EpState { socks: Record<number, Sock>; interest: Interest[]; incoming: number; nextFd: number; lastReturned: number[] }
export interface EpStep { line: number; text: string; call: string; ret: string; note: string; tone?: 'ok' | 'warn' | 'err'; st: EpState; ready: number[]; scanned: number }

export const LISTEN_FD = 3;
const clone = (s: EpState): EpState => JSON.parse(JSON.stringify(s));

export function initialEp(): EpState {
  return { socks: { [LISTEN_FD]: { fd: LISTEN_FD, kind: 'listen', bytes: 0, hup: false, backlog: 0, edge: false } }, interest: [], incoming: 0, nextFd: 4, lastReturned: [] };
}

/** Is the fd readable right now (what level-triggered mode reports)? */
export function readable(s: Sock) { return s.kind === 'listen' ? s.backlog > 0 : s.bytes > 0 || s.hup; }

/** The kernel's ready list: watched fds that are readable (LT) or got new data since last reported (ET). */
export function readyList(st: EpState): number[] {
  return st.interest.filter(i => { const s = st.socks[i.fd]; return s && (i.et ? s.edge && readable(s) : readable(s)); }).map(i => i.fd);
}

/** Script: add FD [et] | del FD | connect | accept | data FD N | hup FD | wait | read FD N | close FD. */
export function runEpScript(script: string, idle = 0): { steps: EpStep[]; error?: string } {
  let st = initialEp();
  const steps: EpStep[] = [];
  const lines = script.split('\n');
  for (let ln = 0; ln < lines.length; ln++) {
    const raw = lines[ln].replace(/#.*$/, '').trim();
    if (!raw) continue;
    const [cmd, a, b] = raw.split(/\s+/);
    const fd = Number(a);
    const s2 = clone(st);
    const sock = s2.socks[fd];
    let r: { call: string; ret: string; note: string; tone?: EpStep['tone'] };
    const needSock = () => { if (!sock) throw new Error(`fd ${a ?? '?'} is not an open socket`); };
    try {
      switch (cmd) {
        case 'add': {
          needSock();
          if (s2.interest.some(i => i.fd === fd)) { r = { call: `epoll_ctl(ep, EPOLL_CTL_ADD, ${fd}, ...)`, ret: '-1 (EEXIST)', note: `fd ${fd} is already in the interest list.`, tone: 'err' }; break; }
          const et = b === 'et';
          s2.interest.push({ fd, et }); sock.edge = readable(sock);
          r = { call: `epoll_ctl(ep, EPOLL_CTL_ADD, ${fd}, {EPOLLIN${et ? ' | EPOLLET' : ''}})`, ret: '0', note: `fd ${fd} joins the interest list. The kernel hooks a callback into the socket's wait queue: from now on, whenever data arrives on fd ${fd}, the socket itself puts it on the ready list. Registering happens once, not on every wait.${et ? ' EPOLLET = edge-triggered: report only when NEW data arrives.' : ' Level-triggered (the default): report it as long as data is waiting.'}` };
          break;
        }
        case 'del': {
          needSock();
          s2.interest = s2.interest.filter(i => i.fd !== fd);
          r = { call: `epoll_ctl(ep, EPOLL_CTL_DEL, ${fd}, NULL)`, ret: '0', note: `fd ${fd} is no longer watched.` };
          break;
        }
        case 'connect': {
          const l = s2.socks[LISTEN_FD]; l.backlog++; l.edge = true;
          r = { call: 'a client calls connect()', ret: '', note: `The kernel completes the TCP handshake on its own and queues the new connection on the listening socket (backlog: ${l.backlog}). The listening socket is now readable: accept() will not block.` };
          break;
        }
        case 'accept': {
          const l = s2.socks[LISTEN_FD];
          if (!l.backlog) { r = { call: `accept(${LISTEN_FD}, ...)`, ret: '-1 (EAGAIN)', note: 'No connection is waiting. On a non-blocking listening socket accept fails with EAGAIN: stop accepting and go back to epoll_wait.', tone: 'warn' }; break; }
          l.backlog--; const nfd = s2.nextFd++;
          s2.socks[nfd] = { fd: nfd, kind: 'conn', bytes: 0, hup: false, backlog: 0, edge: false };
          r = { call: `accept(${LISTEN_FD}, ...)`, ret: String(nfd), note: `accept takes one queued connection and returns a NEW socket, fd ${nfd}, for talking to that client. fd ${nfd} is not watched yet: add it to the interest list.`, tone: 'ok' };
          break;
        }
        case 'data': {
          needSock(); const n = Math.max(1, Math.min(9999, Number(b) || 1));
          sock.bytes += n; sock.edge = true;
          r = { call: `client sends ${n} bytes to fd ${fd}`, ret: '', note: `${n} bytes arrive and wait in fd ${fd}'s receive buffer (${sock.bytes} now).${s2.interest.some(i => i.fd === fd) ? ` The socket's callback puts fd ${fd} on epoll's ready list — no scanning needed.` : ` fd ${fd} is not in the interest list, so epoll does not notice.`}` };
          break;
        }
        case 'hup': {
          needSock(); sock.hup = true; sock.edge = true;
          r = { call: `client closes fd ${fd}'s connection`, ret: '', note: `The peer closed its end. fd ${fd} becomes readable: after the queued bytes, read() will return 0 (end of file). epoll also reports EPOLLRDHUP if asked for it.` };
          break;
        }
        case 'wait': {
          const ready = readyList(s2);
          const max = Math.max(1, Number(a) || 8);
          const ret = ready.slice(0, max);
          for (const f of ret) s2.socks[f].edge = false;
          s2.lastReturned = ret;
          const scanned = s2.interest.length + idle;
          if (!ret.length) {
            const et = s2.interest.filter(i => i.et && readable(s2.socks[i.fd])).map(i => i.fd);
            r = { call: 'epoll_wait(ep, events, 8, -1)', ret: 'BLOCKS', tone: et.length ? 'err' : 'warn', note: `Nothing is ready, so the thread sleeps until a watched socket becomes ready.${et.length ? ` But fd ${et.join(', ')} still hold${et.length === 1 ? 's' : ''} unread data! It is edge-triggered and no NEW data arrived since it was reported, so epoll stays silent. This is the classic edge-triggered bug: after an event you must read until EAGAIN.` : ''}` };
          } else {
            r = { call: 'epoll_wait(ep, events, 8, -1)', ret: String(ret.length), tone: 'ok',
              note: `epoll_wait copies the ready list out: fd ${ret.join(', fd ')}. Cost: proportional to the ${ret.length} ready fd(s). poll() would have passed and checked all ${scanned} watched fds on every call.` };
          }
          steps.push({ line: ln + 1, text: raw, ...r, st: clone(s2), ready: readyList(s2), scanned });
          st = s2; continue;
        }
        case 'read': {
          needSock(); const n = Math.max(1, Number(b) || 1);
          const call = `read(${fd}, buf, ${n})`;
          if (sock.kind === 'listen') { r = { call, ret: '-1 (EINVAL)', note: 'A listening socket carries no data: use accept().', tone: 'err' }; break; }
          if (sock.bytes) { const got = Math.min(n, sock.bytes); sock.bytes -= got; r = { call, ret: String(got), note: `Took ${got} byte(s); ${sock.bytes} left in the receive buffer.${sock.bytes ? ' Level-triggered epoll will report this fd again; edge-triggered will NOT, until more data arrives.' : ''}` }; break; }
          if (sock.hup) { r = { call, ret: '0', note: `End of file: the client has gone. Now close(${fd}) (closing also removes it from the interest list). If you forget, level-triggered epoll returns this fd again and again.`, tone: 'warn' }; break; }
          r = { call, ret: '-1 (EAGAIN)', note: 'Nothing left to read: a non-blocking read fails with EAGAIN instead of sleeping. This is the signal to stop reading and return to epoll_wait.', tone: 'ok' };
          break;
        }
        case 'close': {
          needSock(); delete s2.socks[fd]; s2.interest = s2.interest.filter(i => i.fd !== fd);
          r = { call: `close(${fd})`, ret: '0', note: `fd ${fd} is closed. Because this was the last reference to the socket, epoll removes it from the interest list automatically.` };
          break;
        }
        default: throw new Error(`unknown command "${cmd}" (add, del, connect, accept, data, hup, wait, read, close)`);
      }
    } catch (e) { return { steps, error: `line ${ln + 1}: ${(e as Error).message}` }; }
    st = s2;
    steps.push({ line: ln + 1, text: raw, ...r!, st: clone(st), ready: readyList(st), scanned: st.interest.length + idle });
  }
  return { steps };
}

export const EP_PRESETS: Record<string, { label: string; script: string }> = {
  level: { label: 'Level-triggered basics', script: `add 3
connect
wait
accept
add 4
data 4 10
wait
read 4 4
wait
read 4 100
read 4 100
wait` },
  edge: { label: 'Edge-triggered trap', script: `connect
accept
add 4 et
data 4 10
wait
read 4 4
wait
data 4 2
wait
read 4 100
read 4 100` },
  server: { label: 'Echo server loop', script: `add 3
connect
connect
wait
accept
accept
accept
add 4
add 5
data 4 6
data 5 9
wait
read 4 512
read 4 512
read 5 512
read 5 512
hup 4
wait
read 4 512
close 4
wait` },
  forgot: { label: 'Forgot to close on EOF', script: `connect
accept
add 4
hup 4
wait
read 4 100
wait
read 4 100
wait
close 4
wait` },
};
