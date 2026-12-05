// -----------------------------------------------------------------------------
// The store under /data: saveNow (used before add_expense sends) shares the
// queue of save(), so writes never interleave on the temporary file.
// -----------------------------------------------------------------------------

import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.js';

test('save() during saveNow(): both resolve, the file is whole and the newest', async () => {
  for (let round = 0; round < 100; round += 1) {
    const dir = mkdtempSync(join(tmpdir(), 'gladys-splitwise-store-'));
    const store = new Store(dir);
    const data = { version: 1, round, filler: 'x'.repeat(20000) };
    const now = store.saveNow(data);
    await new Promise((resolve) => setImmediate(resolve));
    data.after = true;
    const later = store.save(data);
    await now;
    await later;
    await store.flush();
    const written = JSON.parse(readFileSync(join(dir, 'splitwise.json'), 'utf8'));
    assert.equal(written.after, true);
  }
});

test('saveNow rejects when /data cannot be written, and the queue goes on', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gladys-splitwise-store-'));
  const store = new Store(join(dir, 'missing', '\0bad'));
  await assert.rejects(store.saveNow({ version: 1 }));
  await store.flush();
});
