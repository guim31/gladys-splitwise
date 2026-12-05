// -----------------------------------------------------------------------------
// The scene actions and the configuration action against the fake Splitwise.
// add_expense writes to the account: off by default, capped, never sent twice
// when the outcome is uncertain. Every failure is an error (shown in red by
// Gladys) with its message in the four languages; only a success resolves.
// -----------------------------------------------------------------------------

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCost } from '../src/actions.js';
import {
  CONFIG,
  createAll,
  createApi,
  createClock,
  createWorld,
  cycle,
  deviceOf,
} from './helpers/world.js';

const ENABLED = { ...CONFIG, allow_add_expense: true };
const plain = (value) => JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' '));

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  await createAll(w);
  return w;
}

const posts = (w) => w.api.requests.filter((request) => request.method === 'POST');
const add = (w, fields = {}) =>
  w.fake.sceneAction('add_expense', {
    device: deviceOf(w, 'group', 501).external_id,
    cost: '12,50',
    description: 'Courses',
    ...fields,
  });

test('parseCost: positive amounts with two decimals at most, comma or point', () => {
  assert.equal(parseCost('12,50'), 12.5);
  assert.equal(parseCost(' 7 '), 7);
  assert.equal(parseCost(30), 30);
  for (const bad of ['', '0', '-3', '1.234', '12 €', 'abc', '1e3', null]) {
    assert.equal(parseCost(bad), null, String(bad));
  }
});

test('add_expense is off by default: refused, nothing sent', async (t) => {
  const w = await world(t);
  const ack = await add(w);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /désactivé/);
  assert.equal(posts(w).length, 0);
});

test('add_expense: an expense split equally in the group, as the documentation asks', async (t) => {
  const w = await world(t, { config: ENABLED });
  const ack = await add(w);
  assert.equal(ack.success, true);
  assert.deepEqual(JSON.parse(posts(w)[0].body), {
    cost: '12.50',
    description: 'Courses',
    currency_code: 'EUR',
    group_id: 501,
    split_equally: true,
  });
  assert.equal(posts(w)[0].url.pathname, '/api/v3.0/create_expense');
  assert.deepEqual(plain(ack.data.outputs), {
    text: 'Dépense « Courses » de 12,50 € ajoutée dans Coloc rue des Lilas, à parts égales.',
    expense_id: '4200000001',
    cost: 12.5,
  });
  // It fires no "new expense" trigger (a scene could loop on it).
  await cycle(w);
  assert.deepEqual(w.fake.sceneEvents, []);
});

test('add_expense: wrong cost, too expensive, empty description, not a group', async (t) => {
  const w = await world(t, { config: { ...ENABLED, max_cost: '50' } });
  const cases = [
    [{ cost: 'douze' }, /montant n'est pas compris/],
    [{ cost: '50.01' }, /dépasse le plafond de la configuration \(50 EUR\)/],
    [{ description: '  ' }, /description de la dépense est vide/],
    [{ device: deviceOf(w, 'friend', 1000002).external_id }, /Choisissez un groupe/],
    [{ device: 'ext:other:device' }, /Choisissez un groupe/],
  ];
  for (const [fields, message] of cases) {
    const ack = await add(w, fields);
    assert.equal(ack.success, false, JSON.stringify(fields));
    assert.match(ack.error.fr, message);
    assert.ok(ack.error.en && ack.error.de && ack.error.es);
  }
  assert.equal(posts(w).length, 0);
  assert.equal((await add(w, { cost: '50' })).success, true);
});

test('add_expense: the cap of 24 hours holds, also across a restart', async (t) => {
  const clock = createClock();
  const api = createApi(clock);
  const dataDir = mkdtempSync(join(tmpdir(), 'gladys-splitwise-'));
  const config = { ...ENABLED, daily_limit: '1' };
  const first = await world(t, { config, api, clock, dataDir });
  assert.equal((await add(first)).success, true);
  await first.app.stop();
  const second = await world(t, { config, api, clock, dataDir });
  const ack = await add(second, { description: 'Autre chose' });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /Already 1 expense\(s\) added in 24 hours/);
  assert.equal(posts(second).length, 1, 'still the first one only');
  clock.advance(24 * 60 * 60 * 1000 + 1);
  assert.equal((await add(second, { description: 'Autre chose' })).success, true);
});

test('add_expense: the same expense twice in two minutes is sent once', async (t) => {
  const w = await world(t, { config: ENABLED });
  const [one, two] = await Promise.all([add(w), add(w)]);
  assert.deepEqual([one.success, two.success].sort(), [false, true]);
  assert.match((one.success ? two : one).error.fr, /ne part pas deux fois/);
  assert.equal(posts(w).length, 1);
  w.clock.advance(3 * 60 * 1000);
  assert.equal((await add(w)).success, true);
});

test('add_expense: an uncertain outcome is never sent again, and counts in the cap', async (t) => {
  const w = await world(t, { config: { ...ENABLED, daily_limit: '3' } });
  w.api.create = 'timeout';
  const ack = await add(w);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /vérifiez dans Splitwise/);
  assert.equal(posts(w).length, 1, 'one request, no retry');
  w.api.create = 500;
  assert.match((await add(w, { description: 'B' })).error.en, /did not confirm/);
  assert.equal(w.monitor.data.attempts.filter((a) => a.status === 'uncertain').length, 2);
  w.api.create = 'ok';
  assert.equal((await add(w, { description: 'C' })).success, true);
  assert.equal((await add(w, { description: 'D' })).success, false, 'cap of 3 reached');
});

test('add_expense: a certain refusal is told and does not count in the cap', async (t) => {
  const w = await world(t, { config: { ...ENABLED, daily_limit: '1' } });
  w.api.create = 'errors';
  const ack = await add(w);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Splitwise a refusé la dépense/);
  w.api.create = 'network';
  assert.equal((await add(w, { description: 'B' })).success, false);
  assert.equal(w.monitor.data.attempts.length, 0);
  w.api.create = 'ok';
  assert.equal((await add(w)).success, true);
});

test('add_expense with a refused key: the reason, nothing created', async (t) => {
  const w = await world(t, { config: ENABLED });
  await w.fake.configUpdated({ ...ENABLED, api_key: 'wrong' });
  await w.monitor.running;
  const ack = await add(w);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /refuse la clé/);
  assert.equal(posts(w).length, 0);
});

test('read_balances: the totals, then each friend and group added', async (t) => {
  const w = await world(t);
  const ack = await w.fake.sceneAction('read_balances', {});
  assert.equal(ack.success, true);
  assert.deepEqual(plain(ack.data.outputs), {
    text:
      'Vous devez 12,50 € et on vous doit 27,30 €. Camille Durand vous doit 20,00 €. ' +
      'Vous devez 12,50 € à Léo Bernard. Bob Petit vous doit 7,30 €. ' +
      'Coloc rue des Lilas : on vous doit 7,50 €.',
    you_owe: 12.5,
    owed_to_you: 27.3,
    total_balance: 14.8,
  });
});

test('read_balances fails in red when Splitwise was never read', async (t) => {
  const w = await world(t, { config: { ...CONFIG, api_key: 'wrong' } });
  const ack = await w.fake.sceneAction('read_balances', {});
  assert.equal(ack.success, false);
  assert.match(ack.error.es, /rechaza la clave/);
});

test('check_now says who is connected, and fails in red when Splitwise is down', async (t) => {
  const w = await world(t);
  const ok = await w.fake.action('check_now', {});
  assert.equal(ok.success, true);
  assert.equal(
    ok.data.message.fr,
    'Connecté à Splitwise en tant que Alex : 4 ami(s), 3 groupe(s), montants en EUR.',
  );
  w.api.down = 'network';
  const failed = await w.fake.action('check_now', {});
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /Splitwise ne répond pas/);
});

test('add_expense: a reading while the request is on its way fires no trigger for it', async (t) => {
  const w = await world(t, { config: ENABLED });
  const request = w.api.request;
  let release;
  const held = new Promise((resolve) => (release = resolve));
  w.api.request = async (url, options) => {
    if (options.method === 'POST') {
      const answer = await request(url, options); // created in Splitwise...
      await held; // ...but the answer is late
      return answer;
    }
    return request(url, options);
  };
  w.monitor.client.request = w.api.request;
  const pending = add(w);
  await new Promise((resolve) => setImmediate(resolve));
  await cycle(w);
  release();
  assert.equal((await pending).success, true);
  await cycle(w);
  assert.deepEqual(w.fake.sceneEvents, []);
});

test('add_expense: an uncertain expense that did reach Splitwise fires nothing and unblocks', async (t) => {
  const w = await world(t, { config: ENABLED });
  w.api.create = 'timeout'; // created, answer lost
  assert.equal((await add(w)).success, false);
  w.api.create = 'ok';
  w.clock.advance(3 * 60 * 1000);
  const again = await add(w);
  assert.equal(again.success, false, 'not confirmed yet: not sent twice');
  assert.match(again.error.fr, /pas encore confirmée/);
  await cycle(w);
  assert.deepEqual(w.fake.sceneEvents, [], 'its own expense is no news');
  assert.equal(w.monitor.data.attempts[0].status, 'done');
  assert.equal(posts(w).length, 1);
});

test('add_expense: nothing is sent when /data cannot be written', async (t) => {
  const w = await world(t, { config: ENABLED });
  w.store.saveNow = async () => {
    throw Object.assign(new Error('read-only'), { code: 'EROFS' });
  };
  const ack = await add(w);
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /cannot write to its \/data volume/);
  assert.equal(posts(w).length, 0);
});
