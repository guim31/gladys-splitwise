// -----------------------------------------------------------------------------
// The refresh cycle against the fake Splitwise: requests, devices, states of
// the devices added in Gladys, connection status, scene triggers, the
// container's own timer, and what is kept under /data.
// -----------------------------------------------------------------------------

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  API_KEY,
  CONFIG,
  createAll,
  createApi,
  createClock,
  createWorld,
  cycle,
  deviceOf,
  featureId,
  newExpense,
} from './helpers/world.js';
import { registerHandlers } from '../src/app.js';
import { Store } from '../src/store.js';

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

const last = (w, type, id, key) => w.fake.lastState(featureId(deviceOf(w, type, id), key));
// Intl separates thousands and currencies with narrow no-break spaces.
const plain = (value) => JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' '));
const events = (w, key) => plain(w.fake.sceneEvents.filter((event) => event.key === key));

test('the requests carry the key as a Bearer token, read only', async (t) => {
  const w = await world(t);
  assert.deepEqual(w.api.routes(), [
    'get_current_user',
    'get_friends',
    'get_groups',
    'get_expenses',
  ]);
  for (const { headers, method, url } of w.api.requests) {
    assert.equal(headers.authorization, `Bearer ${API_KEY}`);
    assert.equal(method, 'GET');
    assert.equal(url.origin, 'https://secure.splitwise.com');
  }
  assert.equal(w.api.requests[3].url.searchParams.get('updated_after'), null);
  assert.equal(w.fake.connectionStatus.connected, true);
  // The next readings only ask the expenses updated since the previous one.
  await cycle(w);
  const query = w.api.requests.at(-1).url.searchParams;
  assert.equal(query.get('updated_after'), '2026-12-05T08:50:00.000Z');
});

test('devices: the account, every friend, every group but group 0', async (t) => {
  const w = await world(t);
  assert.deepEqual(
    w.fake.discoveredDevices.map((device) => device.name),
    [
      'Splitwise',
      'Camille Durand',
      'Léo Bernard',
      'Sam',
      'Bob Petit',
      'Coloc rue des Lilas',
      'Week-end Annecy',
      'Vacances 2025',
    ],
  );
  assert.equal(deviceOf(w, 'group', 0), undefined);
  assert.equal(deviceOf(w, 'friend', 1000002).features[0].unit, 'euro');
  assert.ok(!JSON.stringify(w.fake.discoveredDevices).includes('@example'), 'no email');
});

test('only the devices added in Gladys get states, with the balances of Splitwise', async (t) => {
  const w = await world(t);
  assert.equal(w.fake.states.length, 0);
  await createAll(w);
  assert.equal(last(w, 'account', 1000001, 'you_owe'), 12.5);
  assert.equal(last(w, 'account', 1000001, 'owed_to_you'), 27.3);
  assert.equal(last(w, 'account', 1000001, 'total_balance'), 14.8);
  assert.equal(plain(last(w, 'account', 1000001, 'last_expense')), 'Courses Biocoop · 45,00 €');
  assert.equal(last(w, 'account', 1000001, 'last_expense_cost'), 45);
  assert.equal(last(w, 'friend', 1000002, 'balance'), 20);
  assert.equal(last(w, 'friend', 1000003, 'balance'), -12.5);
  assert.equal(last(w, 'friend', 1000004, 'balance'), 0);
  assert.equal(last(w, 'group', 501, 'balance'), 7.5);
  // Only dollars in this group: nothing in euros.
  assert.equal(last(w, 'group', 502, 'balance'), 0);
});

test('the currency of the configuration chooses the balances', async (t) => {
  const w = await world(t, { config: { ...CONFIG, currency: 'usd' } });
  await createAll(w);
  assert.equal(last(w, 'friend', 1000002, 'balance'), 5);
  assert.equal(last(w, 'group', 502, 'balance'), 5);
  assert.equal(last(w, 'account', 1000001, 'owed_to_you'), 5);
  // The last expense is in euros: its text, not its cost in dollars.
  assert.equal(last(w, 'account', 1000001, 'last_expense_cost'), undefined);
  assert.equal(deviceOf(w, 'friend', 1000002).features[0].unit, 'dollar');
});

test('only the groups followed are devices, by name or id', async (t) => {
  const w = await world(t, { config: { ...CONFIG, groups: 'coloc rue des lilas; 503' } });
  assert.deepEqual(
    w.fake.discoveredDevices.filter((d) => d.external_id.includes(':group:')).map((d) => d.name),
    ['Coloc rue des Lilas', 'Vacances 2025'],
  );
});

test('an unchanged cycle publishes nothing, a new balance publishes only it', async (t) => {
  const w = await world(t);
  await createAll(w);
  const before = w.fake.states.length;
  await cycle(w);
  assert.equal(w.fake.states.length, before);
  w.api.friend(1000003).balance = [{ currency_code: 'EUR', amount: '-2.5' }];
  await cycle(w);
  assert.deepEqual(
    w.fake.states.slice(before).map((s) => [s.device_feature_external_id, s.state]),
    [
      [featureId(deviceOf(w, 'account', 1000001), 'you_owe'), 2.5],
      [featureId(deviceOf(w, 'account', 1000001), 'total_balance'), 24.8],
      [featureId(deviceOf(w, 'friend', 1000003), 'balance'), -2.5],
    ],
  );
});

test('new_expense: an expense of a friend in a group followed, once', async (t) => {
  const w = await world(t);
  assert.deepEqual(w.fake.sceneEvents, [], 'the first reading is the starting point');
  w.clock.advance(5 * 60 * 1000);
  w.api.addExpense(newExpense(w));
  await cycle(w);
  await cycle(w);
  assert.deepEqual(events(w, 'new_expense'), [
    {
      key: 'new_expense',
      data: {
        device: deviceOf(w, 'group', 501).external_id,
        added_by: 'someone_else',
        description: 'Électricité',
        cost: 60,
        your_share: 20,
        currency: 'EUR',
        paid_by: 'Camille Durand',
        group: 'Coloc rue des Lilas',
        text: 'Camille Durand a ajouté « Électricité » : 60,00 €, votre part 20,00 €.',
      },
    },
  ]);
  await createAll(w, (device) => device.external_id.includes(':account:'));
  assert.equal(plain(last(w, 'account', 1000001, 'last_expense')), 'Électricité · 60,00 €');
});

test('new_expense: nothing for a group not followed, a deleted or an old edited expense', async (t) => {
  const w = await world(t, { config: { ...CONFIG, groups: '502' } });
  w.api.addExpense(newExpense(w, { id: 1 }));
  w.api.addExpense(newExpense(w, { id: 2, group_id: 502, deleted_at: '2026-12-05T09:05:00Z' }));
  const old = newExpense(w, { id: 3, group_id: 502 });
  w.api.addExpense({ ...old, created_at: '2026-10-01T10:00:00Z' });
  await cycle(w);
  assert.deepEqual(w.fake.sceneEvents, []);
});

test('payment_received: a friend settling up with the user', async (t) => {
  const w = await world(t);
  w.api.addExpense(
    newExpense(w, {
      id: 4300000010,
      group_id: null,
      payment: true,
      description: 'Payment',
      cost: '7.3',
      created_by: { id: 1000005, first_name: 'Bob', last_name: 'Petit' },
      users: [
        {
          user: { id: 1000005, first_name: 'Bob', last_name: 'Petit' },
          user_id: 1000005,
          paid_share: '7.3',
          owed_share: '0.0',
        },
        {
          user: { id: 1000001, first_name: 'Alex', last_name: 'Martin' },
          user_id: 1000001,
          paid_share: '0.0',
          owed_share: '7.3',
        },
      ],
    }),
  );
  // The user paying a friend is no payment received.
  w.api.addExpense(
    newExpense(w, {
      id: 4300000011,
      group_id: null,
      payment: true,
      cost: '12.5',
      users: [
        {
          user: { id: 1000001, first_name: 'Alex' },
          user_id: 1000001,
          paid_share: '12.5',
          owed_share: '0.0',
        },
        {
          user: { id: 1000003, first_name: 'Léo' },
          user_id: 1000003,
          paid_share: '0.0',
          owed_share: '12.5',
        },
      ],
    }),
  );
  await cycle(w);
  assert.deepEqual(events(w, 'payment_received'), [
    {
      key: 'payment_received',
      data: {
        device: deviceOf(w, 'friend', 1000005).external_id,
        name: 'Bob Petit',
        amount: 7.3,
        currency: 'EUR',
        text: 'Bob Petit vous a remboursé 7,30 €.',
      },
    },
  ]);
  assert.deepEqual(events(w, 'new_expense'), [], 'a payment is no expense');
});

test('a restart fires nothing twice (what was seen is under /data)', async (t) => {
  const clock = createClock();
  const api = createApi(clock);
  const dataDir = mkdtempSync(join(tmpdir(), 'gladys-splitwise-'));
  const first = await createWorld({ api, clock, dataDir });
  clock.advance(60000);
  api.addExpense(newExpense(first));
  await cycle(first);
  assert.equal(first.fake.sceneEvents.length, 1);
  await first.app.stop();
  clock.advance(60 * 60 * 1000);
  const second = await world(t, { api, clock, dataDir });
  assert.deepEqual(second.fake.sceneEvents, []);
  // ...and it asks what changed during the stop (last reading 09:16, 10 minutes of margin).
  const query = api.requests.at(-1).url.searchParams;
  assert.equal(query.get('updated_after'), '2026-12-05T09:06:00.000Z');
});

test('a refused key: the status says it, then the reason clears on a new key', async (t) => {
  const w = await world(t, { config: { ...CONFIG, api_key: 'wrong' } });
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.fr, /refuse la clé/);
  assert.equal(w.fake.discoveredDevices.length, 0);
  await w.fake.configUpdated(CONFIG);
  await w.monitor.running;
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('no key, 429 and Splitwise down: told in the status, the last values kept', async (t) => {
  const none = await world(t, { config: {} });
  assert.match(none.fake.connectionStatus.message.en, /Enter the API key/);
  assert.equal(none.api.requests.length, 0);
  const w = await world(t);
  await createAll(w);
  w.api.down = 429;
  await cycle(w);
  assert.match(w.fake.connectionStatus.message.en, /slow down/);
  w.api.down = 502;
  await cycle(w);
  assert.match(w.fake.connectionStatus.message.de, /antwortet nicht/);
  assert.equal(last(w, 'friend', 1000002, 'balance'), 20);
  w.api.down = false;
  await cycle(w);
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('the container reads Splitwise on its own timer, without onPoll', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const clock = createClock();
  const api = createApi(clock);
  const gladys = createFakeGladys({ config: { ...CONFIG, refresh_interval: '30' } });
  const app = registerHandlers(gladys, {
    store: new Store(mkdtempSync(join(tmpdir(), 'gladys-splitwise-'))),
    request: api.request,
    now: clock.now,
  });
  t.after(() => app.stop());
  await gladys.connect();
  await app.ready;
  await app.monitor.running;
  const first = api.requests.length;
  t.mock.timers.tick(30 * 60 * 1000);
  await app.monitor.running;
  assert.equal(api.requests.length, first * 2);
  assert.equal(
    gladys.fake.discoveredDevices.every((device) => device.should_poll === false),
    true,
  );
});

test('onDeviceCreated publishes the states of the new device and refreshes the widget', async (t) => {
  const w = await world(t);
  const refreshes = w.fake.widgetRefreshes.length;
  w.clock.advance(20000);
  await w.fake.deviceCreated(deviceOf(w, 'friend', 1000005));
  assert.equal(last(w, 'friend', 1000005, 'balance'), 7.3);
  assert.equal(w.fake.widgetRefreshes.length, refreshes + 1);
});

test('an old expense edited long after is no news, even forgotten from what was seen', async (t) => {
  const w = await world(t);
  w.api.addExpense(newExpense(w));
  await cycle(w);
  assert.equal(w.fake.sceneEvents.length, 1);
  w.clock.advance(90 * 24 * 60 * 60 * 1000);
  await cycle(w);
  const edited = w.api.body('get_expenses').expenses[0];
  edited.description = 'Électricité (corrigée)';
  edited.updated_at = new Date(w.clock.now()).toISOString();
  await cycle(w);
  assert.equal(w.fake.sceneEvents.length, 1);
});

test('a payment received in a group not followed still fires', async (t) => {
  const w = await world(t, { config: { ...CONFIG, groups: '502' } });
  w.api.addExpense(
    newExpense(w, {
      id: 4300000020,
      payment: true,
      cost: '20.0',
      users: [
        {
          user: { id: 1000002, first_name: 'Camille' },
          user_id: 1000002,
          paid_share: '20.0',
          owed_share: '0.0',
        },
        {
          user: { id: 1000001, first_name: 'Alex' },
          user_id: 1000001,
          paid_share: '0.0',
          owed_share: '20.0',
        },
      ],
    }),
  );
  await cycle(w);
  assert.deepEqual(
    w.fake.sceneEvents.map((e) => [e.key, e.data.amount]),
    [['payment_received', 20]],
  );
});

test('more than one page of changed expenses: every new one fires', async (t) => {
  const w = await world(t);
  for (let i = 0; i < 60; i += 1) {
    w.api.addExpense(newExpense(w, { id: 4400000000 + i, description: `E${i}` }));
  }
  await cycle(w);
  assert.equal(w.fake.sceneEvents.length, 60);
  assert.ok(w.api.requests.some((r) => r.url.searchParams.get('offset') === '50'));
});

test('a currency not understood is told, nothing is read', async (t) => {
  const w = await world(t, { config: { ...CONFIG, currency: 'EURO' } });
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.fr, /devise n'est pas comprise/);
  assert.equal(w.api.requests.length, 0);
});

test('a deleted last expense is no longer shown', async (t) => {
  const w = await world(t);
  await createAll(w);
  const last = w.api.body('get_expenses').expenses[0];
  last.deleted_at = new Date(w.clock.now()).toISOString();
  last.updated_at = last.deleted_at;
  await cycle(w);
  assert.equal(w.fake.lastState(featureId(deviceOf(w, 'account', 1000001), 'last_expense')), '–');
});
