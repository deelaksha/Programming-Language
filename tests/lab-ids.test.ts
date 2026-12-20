import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readyLessons } from '../content/curriculum';

// Every lab a lesson names must be registered: module labs ("m<N>-…") in components/labs/m<N>*/index.tsx,
// which is loaded lazily, so a typo would otherwise only show up in the browser.
const labsDir = join(__dirname, '..', 'components', 'labs');
const moduleIndex = (n: string) => readdirSync(labsDir).filter(d => new RegExp(`^m${n}[a-z]?$`).test(d))
  .map(d => readFileSync(join(labsDir, d, 'index.tsx'), 'utf8')).join('\n');

test('every module lab used by a lesson is registered', () => {
  for (const l of readyLessons()) {
    const id = l.lab?.id; const m = id && /^m(\d+)-/.exec(id);
    if (!m) continue;
    assert.match(moduleIndex(m[1]), new RegExp(`['"]${id}['"]\\s*:`), `${l.id} uses unregistered lab ${id}`);
  }
});
