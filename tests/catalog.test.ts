import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { catalogSource } from '../content/catalog-build';

test('content/catalog.data.ts is up to date (run: npx tsx scripts/gen-catalog.ts)', () => {
  assert.equal(readFileSync(join(__dirname, '..', 'content', 'catalog.data.ts'), 'utf8'), catalogSource());
});
