// Reference-counting lifetime model: one heap object, several holders, get/put/use.
// It shows correct use and the two classic bugs: an unbalanced put (freed while others still hold it) and use after free.
import { DsStep, Rec, deep } from '../ds/oplab';

export const HOLDERS = ['creator', 'queue', 'logger'] as const;
export type Holder = typeof HOLDERS[number];
export type Hold = 'none' | 'ref' | 'dangling';
export interface RcS { alive: boolean; allocated: boolean; rc: number; holds: Record<Holder, Hold>; frees: number; log: string[] }
export type RcOp = { kind: 'alloc' } | { kind: 'get' | 'put' | 'use'; who: Holder };

export const newRc = (): RcS => ({ alive: false, allocated: false, rc: 0, holds: { creator: 'none', queue: 'none', logger: 'none' }, frees: 0, log: [] });

export function traceRc(s0: RcS, op: RcOp): DsStep<RcS>[] {
  const R = new Rec<RcS>(deep(s0), deep);
  const s = R.s;
  if (op.kind === 'alloc') {
    if (s.alive) { R.step('The object is still alive. This model has a single object: put every reference first.', { tone: 'warn' }); return R.steps; }
    s.alive = true; s.allocated = true; s.rc = 1; s.holds = { creator: 'ref', queue: 'none', logger: 'none' };
    R.step('obj_new(): malloc the object and set refcount = 1. That one reference belongs to the creator.', { tone: 'ok' });
    return R.steps;
  }
  const who = op.who;
  const h = s.holds[who];
  if (op.kind === 'get') {
    if (!s.alive) {
      R.step(s.allocated ? `${who} calls obj_get(), but the object was already freed: this increments a counter inside freed memory. Use after free: undefined behaviour.` : 'There is no object yet: alloc first.', { tone: 'err' });
      return R.steps;
    }
    if (h === 'ref') { R.step(`${who} already holds a reference. In this model each holder takes at most one (a real program may take several, as long as every get has its own put).`, { tone: 'warn' }); return R.steps; }
    R.step(`${who} wants to keep a pointer to the object, so it must own a reference: obj_get(obj).`);
    s.rc++; s.holds[who] = 'ref';
    R.step(`refcount++ → ${s.rc}. The object now cannot be freed until ${who} also calls obj_put().`, { tone: 'ok' });
    return R.steps;
  }
  if (op.kind === 'use') {
    if (h === 'ref' && s.alive) { R.step(`${who} reads obj->data. Safe: ${who} owns one of the ${s.rc} references, so the object is alive.`, { tone: 'ok' }); return R.steps; }
    if (h === 'dangling' || (h === 'ref' && !s.alive)) {
      R.step(`${who} still has the pointer, but the object was freed. Reading it is a use after free: undefined behaviour. The memory may already belong to another allocation; AddressSanitizer reports heap-use-after-free.`, { tone: 'err' });
      return R.steps;
    }
    R.step(`${who} holds no reference. It must not touch the object: obj_get() first.`, { tone: 'warn' });
    return R.steps;
  }
  // put
  if (!s.alive) {
    R.step(s.allocated ? `${who} calls obj_put() on an object that is already freed. Decrementing freed memory is a use after free, and reaching zero again would call free() twice (double free): undefined behaviour, often an abort from glibc ("free(): double free detected").` : 'There is no object yet.', { tone: 'err' });
    return R.steps;
  }
  if (h !== 'ref') R.step(`${who} calls obj_put() WITHOUT owning a reference. Nothing stops it: the counter does not know who owns what. This is the unbalanced-put bug.`, { tone: 'warn' });
  else R.step(`${who} is done with the object: obj_put(obj). After this call ${who} must forget the pointer.`);
  s.rc--;
  if (h === 'ref') s.holds[who] = 'none';
  if (s.rc > 0) { R.step(`refcount-- → ${s.rc}. Other holders still own references, so the object stays alive.`, { tone: h === 'ref' ? 'ok' : 'warn' }); return R.steps; }
  R.step('refcount-- → 0. That was the last reference: obj_put() calls the destructor and free().');
  s.alive = false; s.frees++;
  const victims = HOLDERS.filter(x => s.holds[x] === 'ref');
  victims.forEach(x => { s.holds[x] = 'dangling'; });
  R.step(victims.length
    ? `Freed, but ${victims.join(' and ')} still hold${victims.length === 1 ? 's' : ''} a pointer they believe is valid. Those pointers now dangle: the next use is a use after free.`
    : 'Freed. No one holds a pointer to it any more: the lifetime ended exactly when the last user let go.', { tone: victims.length ? 'err' : 'ok' });
  return R.steps;
}
