import type { RefEntry, RefCat } from './types';
import { ENTRIES as keywords } from './keywords';
import { ENTRIES as operators } from './operators';
import { ENTRIES as types } from './types-c';
import { ENTRIES as formats } from './formats';
import { ENTRIES as io } from './functions-io';
import { ENTRIES as str } from './functions-str';
import { ENTRIES as syscalls } from './syscalls';

export * from './types';
export const REFERENCE: RefEntry[] = [...keywords, ...operators, ...types, ...formats, ...io, ...str, ...syscalls];
export const refById = (id: string) => REFERENCE.find(e => e.id === id);
export const refByCat = (c: RefCat) => REFERENCE.filter(e => e.cat === c);
