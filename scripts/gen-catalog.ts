// Writes content/catalog.data.ts: lesson metadata only (no lesson bodies), so client components such as the
// sidebar, search and dashboard do not ship every lesson to the browser. Run by predev/prebuild/pretest;
// tests/catalog.test.ts fails if the file is stale.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { catalogSource } from '../content/catalog-build';

const out = join(__dirname, '..', 'content', 'catalog.data.ts');
writeFileSync(out, catalogSource());
console.log(`wrote ${out}`);
