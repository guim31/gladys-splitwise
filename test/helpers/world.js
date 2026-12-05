// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake Splitwise serving
// answers shaped like the official API documentation (test/fixtures/splitwise,
// anonymized: no real person, key or address), a manual clock, a temporary
// /data, and the integration wired on top through registerHandlers. Nothing
// touches the network.
// -----------------------------------------------------------------------------

import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { NetworkError } from '../../src/http.js';
import { API_BASE } from '../../src/splitwise.js';
import { Store } from '../../src/store.js';

process.env.LOG_LEVEL ??= 'silent';
process.env.TZ = 'Europe/Paris';

export const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));

export const API_KEY = 'test-key-0000';
export const CONFIG = { api_key: API_KEY };
export const ME = 1000001;

// The answers are those of 5/12/2026 in the morning, Paris time.
export const START = Date.parse('2026-12-05T10:00:00+01:00');

const ROUTES = ['get_current_user', 'get_friends', 'get_groups', 'get_expenses'];
const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'CAD'];

/**
 * Fake Splitwise. `api.down`: 'network' (connection refused, nothing sent),
 * 'timeout' (maybe sent), a status (429, 500, 502) or false. `api.create`:
 * how create_expense answers: 'ok', 'timeout', a status, or 'errors' (HTTP
 * 200 with errors, as the documentation warns). `api.body(route)` gives the
 * answer to change.
 */
export function createApi(clock) {
  const bodies = new Map();
  let nextId = 4200000001;
  const api = {
    down: false,
    create: 'ok',
    requests: [],

    body(route) {
      if (!bodies.has(route)) {
        bodies.set(route, fixture(`splitwise/${route}.json`));
      }
      return bodies.get(route);
    },

    friend(id) {
      return api.body('get_friends').friends.find((friend) => friend.id === id);
    },

    /** Adds an expense as another app would (newest first). */
    addExpense(expense) {
      api.body('get_expenses').expenses.unshift(expense);
    },

    createExpense(body) {
      const allowed = ['cost', 'description', 'currency_code', 'group_id', 'split_equally'];
      const unknown = Object.keys(body).find((key) => !allowed.includes(key));
      if (unknown) {
        return [400, { errors: { base: [`Unrecognized parameter \`${unknown}\``] } }];
      }
      const group = api.body('get_groups').groups.find((entry) => entry.id === body.group_id);
      if (!group || body.group_id === 0 || body.split_equally !== true) {
        return [404, { errors: { base: ['Invalid API Request: record not found'] } }];
      }
      if (!/^\d+\.\d{2}$/.test(body.cost) || !body.description) {
        return [400, { errors: { base: ['Invalid API Request: cost and description required'] } }];
      }
      if (api.create === 'errors' || !CURRENCIES.includes(body.currency_code)) {
        return [200, { expenses: [], errors: { base: ['Currency code is not valid'] } }];
      }
      const cents = Math.round(Number(body.cost) * 100);
      const members = group.members;
      const share = Math.floor(cents / members.length);
      const created = new Date(clock.now()).toISOString().replace(/\.\d{3}Z$/, 'Z');
      const expense = {
        id: nextId++,
        group_id: group.id,
        friendship_id: null,
        description: body.description,
        payment: false,
        cost: (cents / 100).toFixed(2),
        currency_code: body.currency_code,
        date: created,
        created_at: created,
        updated_at: created,
        deleted_at: null,
        created_by: { id: ME, first_name: 'Alex', last_name: 'Martin' },
        users: members.map((member, index) => {
          const owed = share + (index === 0 ? cents - share * members.length : 0);
          const paid = member.id === ME ? cents : 0;
          return {
            user: { id: member.id, first_name: member.first_name, last_name: member.last_name },
            user_id: member.id,
            paid_share: (paid / 100).toFixed(2),
            owed_share: (owed / 100).toFixed(2),
            net_balance: ((paid - owed) / 100).toFixed(2),
          };
        }),
      };
      api.addExpense(expense);
      return [200, { expenses: [expense], errors: {} }];
    },

    async request(input, options = {}) {
      const url = new URL(input);
      const method = options.method ?? 'GET';
      const route = url.pathname.replace(new URL(API_BASE).pathname + '/', '');
      api.requests.push({ url, route, method, headers: options.headers ?? {}, body: options.body });
      const write = method === 'POST';
      const mode = write && api.create !== 'ok' && api.create !== 'errors' ? api.create : api.down;
      if (mode === 'network') {
        throw new NetworkError('Network error (ECONNREFUSED)', {
          code: 'ECONNREFUSED',
          maybeSent: false,
        });
      }
      if (mode === 'timeout') {
        if (write) {
          // Splitwise got it, the answer was lost.
          api.createExpense(JSON.parse(options.body));
        }
        throw new NetworkError('Timed out after 20000 ms', { code: 'ETIMEDOUT', maybeSent: true });
      }
      if (typeof mode === 'number') {
        return { status: mode, body: '<html>Oops</html>' };
      }
      if (options.headers?.authorization !== `Bearer ${API_KEY}`) {
        return {
          status: 401,
          body: '{"error":"Invalid API request: you are not logged in"}',
        };
      }
      if (write && route === 'create_expense') {
        const [status, json] = api.createExpense(JSON.parse(options.body));
        return { status, body: JSON.stringify(json) };
      }
      if (write || !ROUTES.includes(route)) {
        return {
          status: 404,
          body: '{"errors":{"base":["Invalid API Request: record not found"]}}',
        };
      }
      let json = api.body(route);
      if (route === 'get_expenses') {
        const after = url.searchParams.get('updated_after');
        const limit = Number(url.searchParams.get('limit') ?? 20);
        const offset = Number(url.searchParams.get('offset') ?? 0);
        // Newest `date` first, as Splitwise lists them.
        json = {
          expenses: json.expenses
            .filter((expense) => !after || Date.parse(expense.updated_at) > Date.parse(after))
            .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
            .slice(offset, offset + limit),
        };
      }
      return { status: 200, body: JSON.stringify(json) };
    },

    /** Routes requested so far, in order. */
    routes() {
      return api.requests.map(({ route }) => route);
    },
  };
  return api;
}

/** A manual clock. */
export function createClock(start = START) {
  const clock = {
    time: start,
    now: () => clock.time,
    advance(ms) {
      clock.time += ms;
    },
  };
  return clock;
}

/**
 * @param {object} [options]
 * @param {object} [options.config] raw integration config
 * @param {Array} [options.devices] devices already created in Gladys
 * @param {object} [options.api] from createApi
 * @param {boolean} [options.connect]
 */
export async function createWorld({
  config = CONFIG,
  devices = [],
  clock = createClock(),
  api = createApi(clock),
  connect = true,
  dataDir = mkdtempSync(join(tmpdir(), 'gladys-splitwise-')),
} = {}) {
  const gladys = createFakeGladys({ config, devices });
  const store = new Store(dataDir);
  const app = registerHandlers(gladys, {
    store,
    request: api.request,
    timers: false,
    now: clock.now,
  });
  if (connect) {
    await gladys.connect();
    await app.ready;
    await app.monitor.running;
  }
  return { gladys, fake: gladys.fake, app, monitor: app.monitor, api, clock, store, dataDir };
}

/** Create discovered devices in Gladys, as the user would (all, or those matching). */
export async function createAll(world, filter = () => true) {
  const devices = world.fake.discoveredDevices.filter(filter);
  for (const device of devices) {
    await world.fake.deviceCreated(device);
  }
  return devices;
}

/** The discovered device of a Splitwise object: type and id. */
export const deviceOf = (world, type, id) =>
  world.fake.discoveredDevices.find((device) => device.external_id.endsWith(`:${type}:${id}`));

/** External id of one feature of a device. */
export const featureId = (device, key) =>
  device.features.find((feature) => feature.external_id.endsWith(`:${key}`))?.external_id;

/** Run one refresh cycle, `minutes` later. */
export async function cycle(world, minutes = 15) {
  world.clock.advance(minutes * 60 * 1000);
  await world.monitor.runCycle();
}

/** An expense of another member, created now, in the API format. */
export function newExpense(world, overrides = {}) {
  const created = new Date(world.clock.now()).toISOString().replace(/\.\d{3}Z$/, 'Z');
  return {
    id: 4300000001,
    group_id: 501,
    friendship_id: null,
    description: 'Électricité',
    payment: false,
    cost: '60.0',
    currency_code: 'EUR',
    date: created,
    created_at: created,
    updated_at: created,
    deleted_at: null,
    created_by: { id: 1000002, first_name: 'Camille', last_name: 'Durand' },
    users: [
      {
        user: { id: 1000002, first_name: 'Camille', last_name: 'Durand' },
        user_id: 1000002,
        paid_share: '60.0',
        owed_share: '20.0',
        net_balance: '40.0',
      },
      {
        user: { id: ME, first_name: 'Alex', last_name: 'Martin' },
        user_id: ME,
        paid_share: '0.0',
        owed_share: '20.0',
        net_balance: '-20.0',
      },
      {
        user: { id: 1000003, first_name: 'Léo', last_name: 'Bernard' },
        user_id: 1000003,
        paid_share: '0.0',
        owed_share: '20.0',
        net_balance: '-20.0',
      },
    ],
    ...overrides,
  };
}

/**
 * Capture the integration's log lines at `level` and above (LOG_LEVEL is read
 * at every call). Returns the lines as `{ level, text }`.
 */
export function captureLogs(t, level = 'info') {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = level;
  const lines = [];
  const record = (...args) => {
    const text = args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(' ');
    const match = /^\[[^\]]+\] \[(\w+)\]/.exec(text);
    lines.push({ level: match ? match[1].toLowerCase() : 'raw', text });
  };
  t.mock.method(console, 'log', record);
  t.mock.method(console, 'error', record);
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  return lines;
}
