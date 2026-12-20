import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLOWS } from '../content/flows';
import { lessonById } from '../content/catalog';

test('every system data path belongs to a lesson and is consistent', () => {
  for (const [id, f] of Object.entries(FLOWS)) {
    assert.ok(lessonById(id), `${id} exists`);
    const ids = new Set(f.nodes.map(n => n.id));
    assert.equal(ids.size, f.nodes.length, `${id}: unique node ids`);
    for (const n of f.nodes) assert.ok(f.lanes.includes(n.lane), `${id}/${n.id}: lane ${n.lane}`);
    f.steps.forEach((s, i) => {
      assert.ok(ids.has(s.at), `${id} step ${i}: node ${s.at}`);
      if (s.from) assert.ok(ids.has(s.from) && s.from !== s.at, `${id} step ${i}: hop from ${s.from}`);
      assert.ok(s.text.length > 20);
    });
    assert.ok(f.steps.filter(s => s.from).length >= f.steps.length / 2, `${id}: most steps are hops`);
    for (const n of f.nodes) assert.ok(f.steps.some(s => s.at === n.id), `${id}/${n.id}: every node is visited`);
  }
});
