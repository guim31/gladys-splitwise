// -----------------------------------------------------------------------------
// What the integration writes to `docker logs`: at info, only the lifecycle
// (the start, Splitwise lost and back, a scene trigger, a user action), never
// one line per refresh cycle; a failure that repeats at every cycle is logged
// once, plus one line when it is over. Money is private: no amount, no name,
// no description, no email and no API key, even at debug.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  API_KEY,
  CONFIG,
  captureLogs,
  createAll,
  createWorld,
  cycle,
  deviceOf,
  newExpense,
} from './helpers/world.js';

const strip = (line) => line.text.replace(/^\[[^\]]+\] /, '');

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

test('the start is one info line', async (t) => {
  const lines = captureLogs(t, 'info');
  await world(t);
  assert.deepEqual(lines.map(strip), ['[INFO] [splitwise] Started: Splitwise read every 15 min']);
});

test('normal refresh cycles write nothing at info', async (t) => {
  const w = await world(t);
  await createAll(w);
  const lines = captureLogs(t, 'info');
  w.api.friend(1000003).balance = [];
  for (let i = 0; i < 4; i += 1) {
    await cycle(w);
  }
  assert.deepEqual(lines, []);
});

test('a scene trigger is one info line, with the id only', async (t) => {
  const w = await world(t);
  const lines = captureLogs(t, 'info');
  w.api.addExpense(newExpense(w));
  await cycle(w);
  assert.deepEqual(lines.map(strip), ['[INFO] [splitwise] Scene trigger: New expense #4300000001']);
});

test('Splitwise down at every cycle: one warning, then one line at recovery', async (t) => {
  const w = await world(t);
  const lines = captureLogs(t, 'info');
  w.api.down = 502;
  for (let i = 0; i < 4; i += 1) {
    await cycle(w);
  }
  assert.deepEqual(lines.map(strip), ['[WARN] [splitwise] Splitwise answered HTTP 502']);
  w.api.down = false;
  await cycle(w);
  assert.deepEqual(lines.slice(1).map(strip), ['[INFO] [splitwise] Splitwise answers again']);
});

test('even at debug: no amount, no name, no description, no key', async (t) => {
  const lines = captureLogs(t, 'debug');
  const config = { ...CONFIG, allow_add_expense: true };
  const w = await world(t, { config });
  await createAll(w);
  w.api.addExpense(newExpense(w));
  await cycle(w);
  const group = deviceOf(w, 'group', 501).external_id;
  await w.fake.sceneAction('add_expense', { device: group, cost: '33.33', description: 'Loyer' });
  w.api.create = 'timeout';
  await w.fake.sceneAction('add_expense', { device: group, cost: '44.44', description: 'Gaz' });
  await w.fake.sceneAction('read_balances', {});
  await w.fake.action('check_now', {});
  w.api.down = 'network';
  await cycle(w);
  await w.fake.configUpdated({ ...config, api_key: 'wrong-key' });
  const text = lines.map(strip).join('\n');
  assert.ok(lines.length > 5);
  for (const secret of [
    API_KEY,
    'wrong-key',
    'example.com',
    'Camille',
    'Alex',
    'Coloc',
    'Biocoop',
    'Électricité',
    'Loyer',
    'Gaz',
    '33.33',
    '44.44',
    '27.3',
    '12.5',
  ]) {
    assert.ok(!text.includes(secret), `"${secret}" in the logs`);
  }
});
