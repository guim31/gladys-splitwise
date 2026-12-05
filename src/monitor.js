// -----------------------------------------------------------------------------
// The monitor: reads Splitwise every `refresh_interval` minutes, publishes the
// devices and their states, fires the scene triggers and serves the widget
// and the actions.
//
// Devices are published with should_poll: false: the container runs its own
// timer (the core only polls up to one minute, and see the 5.2.0 trap in
// CLAUDE.md). Only the devices added in Gladys get states and a place in the
// widget and the actions: the Discover tab is where the user picks what Gladys
// shows.
//
// Triggers, from the expenses created since the previous reading:
//   - new_expense: an expense (not a payment) involving the user;
//   - payment_received: a payment to the user.
// The first reading is the starting point: nothing before it is news. The
// expenses created by the scene action of this integration fire nothing (a
// scene adding an expense on a new expense would loop). What was seen is kept
// under /data: a restart fires nothing twice.
//
// Money is private: the logs only ever hold counts, ids and kinds of errors,
// never an amount, a name, a description or the API key.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { DEVICE_TYPES, buildDevice, deviceIds } from './devices.js';
import {
  SplitwiseClient,
  SplitwiseError,
  normalizeExpense,
  normalizeFriend,
  normalizeGroup,
} from './splitwise.js';
import { PHRASES, STATUS, clip, formatAmount, render } from './texts.js';

const logger = createLogger({ name: 'splitwise' });

export const WIDGET_KEY = 'overview';
export const TRIGGERS = { EXPENSE: 'new_expense', PAYMENT: 'payment_received' };
export const AUTHORS = { YOU: 'you', SOMEONE_ELSE: 'someone_else' };

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const DEFAULT_TIMINGS = {
  heartbeatMs: 12 * HOUR,
  // requestWidgetRefresh is rate-limited to one call every 10 s by the core.
  widgetRefreshMs: 10000,
};

// The expenses updated since the previous reading are asked again with this
// margin (clocks differ); a restart after a long stop looks back a week at most.
const OVERLAP_MS = 10 * MINUTE;
const MAX_LOOKBACK_MS = 7 * DAY;
// An expense created this long before the starting point is not news, even if
// it shows up later (edited): margin for the clock of the container.
const BASELINE_MARGIN_MS = HOUR;
const SEEN_DAYS = 60;
// An expense created up to this long before its add_expense attempt is its result (clocks).
const ATTEMPT_MARGIN_MS = 10 * MINUTE;
const MAX_SEEN = 1000;
const DEFAULT_CURRENCY = 'USD';

export class Monitor {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK fake)
   * @param {object} options.store see src/store.js
   * @param {Function} [options.request] httpRequest (the tests pass a fake Splitwise)
   * @param {boolean} [options.timers] false: no background timer (tests drive the cycles)
   * @param {Function} [options.now] clock in ms
   * @param {object} [options.timings] overrides of DEFAULT_TIMINGS
   */
  constructor({ gladys, store, request, timers = true, now, timings }) {
    this.gladys = gladys;
    this.store = store;
    this.request = request;
    this.timers = timers;
    this.now = now ?? (() => Date.now());
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.config = null;
    this.client = null;
    this.data = emptyData();
    this.snapshot = null;
    this.problem = null;
    this.lastSuccessAt = null;
    this.lastCycleAt = -Infinity;
    this.discovered = null;
    this.statusMessage = undefined;
    this.cycleTimer = null;
    this.running = null;
    this.lastRefreshAt = -Infinity;
    this.refreshTimer = null;
    this.signature = null;
    this.stopped = false;
    // Keys of the failures already logged, so a repeated one is not logged again.
    this.failing = new Set();
  }

  /** Log a failure once (warn or error), then at debug until `recovered(key)`. */
  failed(key, level, message) {
    if (this.failing.has(key)) {
      logger.debug(message);
      return;
    }
    this.failing.add(key);
    logger[level](message);
  }

  /** One line when a failure logged by `failed(key)` is over. */
  recovered(key, message) {
    if (this.failing.delete(key)) {
      logger.info(message);
    }
  }

  // --- Lifecycle -------------------------------------------------------------

  async start(config) {
    const saved = await this.store.load();
    if (saved?.version === 1) {
      const object = (value) =>
        value && typeof value === 'object' && !Array.isArray(value) ? value : {};
      this.data = {
        ...emptyData(),
        userId: typeof saved.userId === 'string' ? saved.userId : null,
        baselineAt: Number.isFinite(saved.baselineAt) ? saved.baselineAt : null,
        readAt: Number.isFinite(saved.readAt) ? saved.readAt : null,
        seen: object(saved.seen),
        created: object(saved.created),
        attempts: Array.isArray(saved.attempts) ? saved.attempts : [],
        lastExpense:
          saved.lastExpense && typeof saved.lastExpense === 'object' ? saved.lastExpense : null,
      };
    }
    this.configure(config);
    logger.info(`Started: Splitwise read every ${config.refreshMinutes} min`);
    this.schedule();
    this.runCycle();
  }

  configure(config) {
    this.config = config;
    this.client = config.apiKey
      ? new SplitwiseClient({
          apiKey: config.apiKey,
          ...(this.request ? { request: this.request } : {}),
        })
      : null;
    if (!this.client) {
      this.problem = 'noKey';
      logger.warn('API key of Splitwise missing');
    } else if (config.invalidCurrency) {
      // Amounts in a currency the user did not ask for would be misleading.
      this.client = null;
      this.problem = 'invalidCurrency';
      logger.warn('The currency of the configuration is not understood');
    }
  }

  /** Reconnection: Gladys may have restarted, publish everything again. */
  async resync(config) {
    if (connectionOf(config) !== connectionOf(this.config)) {
      // The configuration changed while Gladys was away.
      await this.reconfigure(config);
      return;
    }
    this.config = config;
    this.discovered = null;
    await this.publishDiscovered();
    this.statusMessage = undefined;
    await this.updateConnectionStatus();
    this.gladys.forgetPublishedStates?.();
    await this.publishStates();
    this.requestRefresh();
  }

  async reconfigure(config) {
    await this.running;
    this.problem = null;
    this.failing.delete('splitwise');
    logger.info('Configuration saved');
    if (connectionOf(config) !== connectionOf(this.config)) {
      // Another key or currency: the old values must not be shown under it.
      this.snapshot = null;
      this.signature = null;
      this.lastSuccessAt = null;
    }
    this.configure(config);
    // The language or the groups may have changed: the devices again.
    this.discovered = null;
    this.schedule();
    await this.runCycle();
    this.requestRefresh();
  }

  async stop() {
    this.stopped = true;
    clearInterval(this.cycleTimer);
    clearTimeout(this.refreshTimer);
    this.cycleTimer = null;
    await this.running?.catch(() => {});
    await this.store.flush();
  }

  schedule() {
    if (!this.timers || this.stopped) {
      return;
    }
    clearInterval(this.cycleTimer);
    this.cycleTimer = setInterval(() => this.runCycle(), this.config.refreshMinutes * MINUTE);
    this.cycleTimer.unref?.();
  }

  // --- Devices ----------------------------------------------------------------

  /** Every object of the last snapshot with its type: [{ type, item, ids }]. */
  entries() {
    if (!this.snapshot) {
      return [];
    }
    const { user, friends, groups } = this.snapshot;
    return [
      { type: DEVICE_TYPES.ACCOUNT, item: { id: user.id, name: user.firstName } },
      ...friends.map((item) => ({ type: DEVICE_TYPES.FRIEND, item })),
      ...groups.map((item) => ({ type: DEVICE_TYPES.GROUP, item })),
    ].map((entry) => ({ ...entry, ids: deviceIds(this.gladys, entry.type, entry.item.id) }));
  }

  /** The device added in Gladys with this external id, or undefined. */
  gladysDevice(externalId) {
    return (this.gladys.devices ?? []).find((device) => device.external_id === externalId);
  }

  isCreated(externalId) {
    return this.gladysDevice(externalId) !== undefined;
  }

  /** The objects of one type whose device is added in Gladys, with the name given in Gladys. */
  created(type) {
    return this.entries()
      .filter((entry) => entry.type === type && this.isCreated(entry.ids.device))
      .map((entry) => ({
        ...entry.item,
        name: this.gladysDevice(entry.ids.device).name || entry.item.name,
      }));
  }

  /** Whether an external id is a device of this integration. */
  owns(externalId) {
    return this.entries().some((entry) => entry.ids.device === externalId);
  }

  /** The group followed whose device has this external id, or undefined. */
  groupOf(externalId) {
    return this.entries().find(
      (entry) => entry.type === DEVICE_TYPES.GROUP && entry.ids.device === externalId,
    )?.item;
  }

  // --- Cycles -----------------------------------------------------------------

  runCycle() {
    if (this.running || this.stopped) {
      return this.running;
    }
    this.running = this.cycle()
      .catch((err) => this.failed('cycle', 'error', `Refresh cycle failed: ${err.message}`))
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }

  /** Whether a group is followed: all of them when the configuration lists none. */
  follows(group) {
    const wanted = this.config.groups;
    return (
      wanted.length === 0 || wanted.includes(group.name.toLowerCase()) || wanted.includes(group.id)
    );
  }

  async read(now) {
    const user = await this.client.currentUser();
    const currency = this.config.currency ?? (user.defaultCurrency || DEFAULT_CURRENCY);
    const friends = (await this.client.friends()).map((friend) =>
      normalizeFriend(friend, currency),
    );
    const groups = (await this.client.groups())
      .filter((group) => group?.id && String(group.id) !== '0')
      .map((group) => normalizeGroup(group, user.id, currency))
      .filter((group) => this.follows(group));
    const sameUser = this.data.userId === user.id;
    const since =
      sameUser && this.data.baselineAt !== null && this.data.readAt !== null
        ? Math.max(this.data.readAt - OVERLAP_MS, now - MAX_LOOKBACK_MS)
        : null;
    const expenses = (
      await this.client.expenses(
        since === null ? { limit: 20 } : { updatedAfter: since, limit: 50, pages: 4 },
      )
    )
      .map((expense) => normalizeExpense(expense, user.id))
      .filter((expense) => expense.involved);
    // Splitwise counts the total balance on the friends: every group is in it.
    const balances = friends.map((friend) => friend.balance);
    const owe = balances.filter((value) => value < 0).reduce((sum, value) => sum - value, 0);
    const owed = balances.filter((value) => value > 0).reduce((sum, value) => sum + value, 0);
    const round = (value) => Math.round(value * 100) / 100;
    return {
      user,
      currency,
      friends,
      groups,
      expenses,
      totals: { owe: round(owe), owed: round(owed), net: round(owed - owe) },
    };
  }

  async cycle() {
    const now = this.now();
    this.lastCycleAt = now;
    if (!this.client) {
      await this.updateConnectionStatus();
      return;
    }
    let snapshot;
    try {
      snapshot = await this.read(now);
      this.problem = null;
      this.lastSuccessAt = this.now();
      this.recovered('splitwise', 'Splitwise answers again');
    } catch (err) {
      this.problem = problemOf(err);
      this.failed(
        'splitwise',
        'warn',
        err instanceof SplitwiseError ? err.message : `Reading Splitwise failed: ${err.message}`,
      );
      await this.updateConnectionStatus();
      return;
    }
    this.snapshot = snapshot;
    logger.debug(
      `Refresh cycle: ${snapshot.friends.length} friends, ${snapshot.groups.length} groups, ${snapshot.expenses.length} expenses`,
    );
    this.recovered('cycle', 'Refresh cycles work again');
    await this.checkExpenses(snapshot, now);
    this.store.save(this.data);
    await this.publishDiscovered();
    await this.publishStates();
    await this.updateConnectionStatus();
    const signature = JSON.stringify([
      snapshot.friends,
      snapshot.groups,
      snapshot.totals,
      this.data.lastExpense,
    ]);
    if (signature !== this.signature) {
      this.signature = signature;
      this.requestRefresh();
    }
  }

  async publishDiscovered() {
    if (!this.config || !this.snapshot) {
      return;
    }
    const devices = this.entries().map(({ type, item }) =>
      buildDevice(this.gladys, type, item, this.snapshot.currency, this.config.language),
    );
    const signature = JSON.stringify(devices);
    if (signature === this.discovered) {
      return;
    }
    try {
      await this.gladys.publishDiscoveredDevices(devices);
      this.discovered = signature;
      this.recovered('discovery', 'Publishing the devices works again');
    } catch (err) {
      this.failed('discovery', 'warn', `Publishing the devices failed: ${err.message}`);
    }
  }

  /** The text of the last expense: "Groceries · 42,50 €". */
  lastExpenseText(language = this.config.language) {
    const last = this.data.lastExpense;
    if (!last || last.deleted) {
      return null;
    }
    return clip(
      `${last.description || '…'} · ${formatAmount(last.cost, last.currency, language)}`,
      100,
    );
  }

  /** The states of one object. */
  statesOf(type, item, ids) {
    if (type !== DEVICE_TYPES.ACCOUNT) {
      return [{ device_feature_external_id: ids.balance, state: item.balance }];
    }
    const { totals, currency } = this.snapshot;
    const states = [
      { device_feature_external_id: ids.you_owe, state: totals.owe },
      { device_feature_external_id: ids.owed_to_you, state: totals.owed },
      { device_feature_external_id: ids.total_balance, state: totals.net },
    ];
    const last = this.data.lastExpense;
    if (last?.deleted) {
      // Deleted in Splitwise: the feature must not keep showing it.
      states.push({ device_feature_external_id: ids.last_expense, text: '–' });
    } else if (last) {
      states.push({ device_feature_external_id: ids.last_expense, text: this.lastExpenseText() });
      // In another currency, the cost would be read in the wrong one.
      if (last.currency === currency) {
        states.push({ device_feature_external_id: ids.last_expense_cost, state: last.cost });
      }
    }
    return states;
  }

  async publishStates() {
    if (!this.snapshot) {
      return;
    }
    const states = this.entries()
      .filter(({ ids }) => this.isCreated(ids.device))
      .flatMap(({ type, item, ids }) => this.statesOf(type, item, ids));
    if (states.length === 0) {
      return;
    }
    try {
      await this.gladys.publishChangedStates(states, { heartbeat: this.timings.heartbeatMs });
      this.recovered('publish', 'Publishing the states works again');
    } catch (err) {
      // Sent again at the next cycle (the SDK forgets what Gladys refused).
      this.failed('publish', 'warn', `Publishing the states failed: ${err.message}`);
    }
  }

  async updateConnectionStatus() {
    const connected = this.problem === null && this.lastSuccessAt !== null;
    const message = this.problem ? render(STATUS, this.problem) : undefined;
    const key = JSON.stringify([connected, message]);
    if (key === this.statusMessage) {
      return;
    }
    this.statusMessage = key;
    await this.gladys.setConnectionStatus(connected, message).catch(() => {});
  }

  // --- Expenses and scene triggers ---------------------------------------------

  /** Whether an expense is in a group followed, or outside any group. */
  inScope(expense) {
    return (
      expense.groupId === null || this.snapshot.groups.some((group) => group.id === expense.groupId)
    );
  }

  /** The device an expense belongs to: its group, or the friend outside any group. */
  deviceOfExpense(expense) {
    if (expense.groupId) {
      return deviceIds(this.gladys, DEVICE_TYPES.GROUP, expense.groupId).device;
    }
    if (
      expense.friendId &&
      this.snapshot.friends.some((friend) => friend.id === expense.friendId)
    ) {
      return deviceIds(this.gladys, DEVICE_TYPES.FRIEND, expense.friendId).device;
    }
    return '';
  }

  /** The attempt of add_expense this expense of the user is the result of, if any. */
  attemptOf(expense, userId) {
    if (expense.payment || expense.createdBy !== userId || !expense.groupId) {
      return undefined;
    }
    const key = expenseKey(expense.groupId, expense.cost, expense.currency, expense.description);
    return this.data.attempts.find(
      (attempt) =>
        attempt.key === key &&
        (attempt.status !== 'done' || attempt.id === expense.id) &&
        expense.createdAt >= attempt.at - ATTEMPT_MARGIN_MS,
    );
  }

  async checkExpenses(snapshot, now) {
    const data = this.data;
    const previousReadAt = data.readAt;
    if (data.userId !== snapshot.user.id) {
      // Another account (or the first reading): this reading is the starting point.
      Object.assign(data, {
        userId: snapshot.user.id,
        baselineAt: null,
        seen: {},
        lastExpense: null,
      });
    }
    const expenses = [...snapshot.expenses].sort((a, b) => a.createdAt - b.createdAt);
    const first = data.baselineAt === null;
    if (first) {
      data.baselineAt = now;
    }
    for (const expense of expenses) {
      if (expense.deleted) {
        if (data.lastExpense?.id === expense.id) {
          data.lastExpense = { id: expense.id, deleted: true, createdAt: expense.createdAt };
        }
        continue;
      }
      // An expense of add_expense, even if its answer was lost or is still on
      // its way: recorded as such, it fires nothing.
      const attempt = this.attemptOf(expense, snapshot.user.id);
      if (attempt && data.created[expense.id] === undefined) {
        Object.assign(attempt, { status: 'done', id: expense.id });
        data.created[expense.id] = now;
      }
      if (
        !expense.payment &&
        this.inScope(expense) &&
        expense.createdAt >= (data.lastExpense?.createdAt ?? 0)
      ) {
        data.lastExpense = {
          id: expense.id,
          description: clip(expense.description, 200),
          cost: expense.cost,
          currency: expense.currency,
          createdAt: expense.createdAt,
        };
      }
      if (data.seen[expense.id] !== undefined) {
        continue;
      }
      data.seen[expense.id] = expense.createdAt;
      // News is recent: an old expense edited now comes back through
      // updated_after, and may have left `seen` long ago.
      const since = Math.max(data.baselineAt, previousReadAt ?? 0) - OVERLAP_MS;
      if (
        first ||
        expense.createdAt < since - BASELINE_MARGIN_MS ||
        data.created[expense.id] !== undefined ||
        // A payment to the user counts in any group: its filter is the friend.
        (!expense.payment && !this.inScope(expense))
      ) {
        continue;
      }
      if (expense.payment) {
        if (expense.myOwed > 0) {
          await this.firePayment(expense, snapshot);
        }
      } else {
        await this.fireExpense(expense, snapshot);
      }
    }
    data.readAt = now;
    this.prune(now);
  }

  async fireExpense(expense, snapshot) {
    const language = this.config.language;
    const amount = (value) => formatAmount(value, expense.currency, language);
    const group = snapshot.groups.find((entry) => entry.id === expense.groupId);
    await this.fire(TRIGGERS.EXPENSE, `New expense #${expense.id}`, {
      device: this.deviceOfExpense(expense),
      added_by: expense.createdBy === snapshot.user.id ? AUTHORS.YOU : AUTHORS.SOMEONE_ELSE,
      description: clip(expense.description, 500),
      cost: expense.cost,
      your_share: expense.myOwed,
      currency: expense.currency,
      paid_by: expense.payerName,
      group: group?.name ?? '',
      text: PHRASES[language].newExpense({
        payer: expense.payerName,
        description: clip(expense.description, 300),
        cost: amount(expense.cost),
        share: amount(expense.myOwed),
      }),
    });
  }

  async firePayment(expense) {
    const language = this.config.language;
    const amount = formatAmount(expense.myOwed, expense.currency, language);
    const payer = { id: expense.payerId, name: expense.payerName };
    const known = this.snapshot.friends.some((friend) => friend.id === payer.id);
    await this.fire(TRIGGERS.PAYMENT, `Payment received #${expense.id}`, {
      device: known ? deviceIds(this.gladys, DEVICE_TYPES.FRIEND, payer.id).device : '',
      name: payer.name,
      amount: expense.myOwed,
      currency: expense.currency,
      text: PHRASES[language].paymentReceived({ name: payer.name, amount }),
    });
  }

  async fire(key, line, data) {
    // Ids only: names, descriptions and amounts stay out of the logs.
    logger.info(`Scene trigger: ${line}`);
    try {
      await this.gladys.publishSceneEvent(key, data);
      this.recovered('scene', 'Scene triggers work again');
    } catch (err) {
      // Not fired again: an expense is news once, and the next one will come.
      this.failed('scene', 'warn', `Firing the scene trigger failed: ${err.message}`);
    }
  }

  /** Forgets what is too old to matter. */
  prune(now) {
    const data = this.data;
    const seen = Object.entries(data.seen)
      .filter(([, at]) => now - at < SEEN_DAYS * DAY)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_SEEN);
    data.seen = Object.fromEntries(seen);
    data.created = Object.fromEntries(
      Object.entries(data.created).filter(([, at]) => now - at < SEEN_DAYS * DAY),
    );
    data.attempts = data.attempts.filter((attempt) => now - attempt.at < DAY);
  }

  // --- Gladys events --------------------------------------------------------------

  async onDeviceCreated(device) {
    if (!this.owns(device?.external_id)) {
      return;
    }
    // The SDK forgot the states of the device: everything is published again.
    await this.publishStates();
    this.requestRefresh();
  }

  /** onPoll fallback: should_poll is false, but a Gladys polling anyway gets an answer. */
  async poll(device) {
    if (!this.owns(device?.external_id)) {
      return;
    }
    if (this.now() - this.lastCycleAt >= (this.config.refreshMinutes * MINUTE) / 2) {
      await this.runCycle();
    } else {
      await this.publishStates();
    }
  }

  /** The snapshot, read again if the last cycle is older than one interval (or `force`). */
  async fresh(force = false) {
    await this.running;
    if (force || this.now() - this.lastCycleAt >= this.config.refreshMinutes * MINUTE) {
      await this.runCycle();
    }
    return this.snapshot;
  }

  // --- Widget -------------------------------------------------------------------

  requestRefresh() {
    if (this.stopped) {
      return;
    }
    const now = this.now();
    const wait = this.lastRefreshAt + this.timings.widgetRefreshMs - now;
    if (wait <= 0) {
      this.lastRefreshAt = now;
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    } else if (this.timers && !this.refreshTimer) {
      this.refreshTimer = setTimeout(() => {
        this.refreshTimer = null;
        this.requestRefresh();
      }, wait);
      this.refreshTimer.unref?.();
    }
  }
}

/** What identifies an expense of add_expense: group, cost, currency, description. */
export const expenseKey = (groupId, cost, currency, description) =>
  JSON.stringify([String(groupId), Number(cost), currency, description.trim().toLowerCase()]);

/** What identifies the account, the currency and the reading pace of a configuration. */
const connectionOf = (config) =>
  config && JSON.stringify([config.apiKey, config.currency, config.refreshMinutes]);

/** The STATUS key of a failed reading. */
export function problemOf(err) {
  if (
    err instanceof SplitwiseError &&
    ['unauthorized', 'forbidden', 'rateLimited'].includes(err.kind)
  ) {
    return err.kind;
  }
  return 'unavailable';
}

function emptyData() {
  return {
    version: 1,
    userId: null,
    baselineAt: null,
    readAt: null,
    seen: {},
    created: {},
    attempts: [],
    lastExpense: null,
  };
}
