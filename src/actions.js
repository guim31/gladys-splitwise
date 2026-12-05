// -----------------------------------------------------------------------------
// The scene actions `add_expense` and `read_balances`, and the configuration
// action `check_now`. A failure throws an ActionFailure (shown in red by
// Gladys); only a real success resolves.
//
// add_expense writes to the Splitwise account of the user, so it is guarded:
//   - off until the user enables it in the configuration;
//   - a cost cap per expense and a cap of expenses per 24 hours (rolling),
//     counted under /data so a restart does not reset them;
//   - the same expense twice within two minutes is refused (a scene run twice);
//   - an attempt is written under /data before the request leaves, and a
//     request that may have reached Splitwise without a clear answer (timeout,
//     connection cut, HTTP 5xx) is never sent again: the user is told to check
//     in Splitwise. It counts in the cap of 24 hours.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { DEVICE_TYPES } from './devices.js';
import { expenseKey } from './monitor.js';
import { ActionFailure, PHRASES, STATUS, clip, fail, formatAmount, render } from './texts.js';

const logger = createLogger({ name: 'splitwise-actions' });

export const SCENE_ACTIONS = { ADD_EXPENSE: 'add_expense', BALANCES: 'read_balances' };
export const CONFIG_ACTION = 'check_now';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const DUPLICATE_MS = 2 * MINUTE;
const MAX_DESCRIPTION = 200;

/** "12", "12.5", "12,50" → 12.5; null when it is not a positive amount with 2 decimals at most. */
export function parseCost(value) {
  const text = String(value ?? '')
    .trim()
    .replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(text)) {
    return null;
  }
  const cost = Number(text);
  return cost > 0 ? cost : null;
}

/** The snapshot, or the reason there is none, thrown. */
async function snapshotOf(monitor, force = false) {
  const snapshot = await monitor.fresh(force);
  const problem = monitor.problem;
  // The last values are better than nothing for a reading, but not a refused key.
  if (!snapshot || (problem && problem !== 'unavailable')) {
    throw new ActionFailure(render(STATUS, problem ?? 'unavailable'));
  }
  return snapshot;
}

/** Scene action: an expense paid by the user, split equally in a group. */
export async function addExpense(monitor, fields = {}) {
  const config = monitor.config;
  if (!config.allowAddExpense) {
    fail('disabled');
  }
  const description = clip(String(fields.description ?? '').trim(), MAX_DESCRIPTION);
  if (description === '') {
    fail('noDescription');
  }
  const cost = parseCost(fields.cost);
  if (cost === null) {
    fail('badCost');
  }
  // No new reading here: the last one has the groups and the currency, and
  // the request must leave well within the timeout of the scene action.
  // At boot, the first reading may still run: waited for, 10 s at most.
  await Promise.race([
    monitor.running,
    new Promise((resolve) => setTimeout(resolve, 10_000).unref()),
  ]);
  const snapshot = monitor.snapshot;
  if (!snapshot || (monitor.problem && monitor.problem !== 'unavailable')) {
    throw new ActionFailure(render(STATUS, monitor.problem ?? 'unavailable'));
  }
  const currency = snapshot.currency;
  if (cost > config.maxCost) {
    fail('tooExpensive', { max: `${config.maxCost} ${currency}` });
  }
  const group = monitor.groupOf(fields.device);
  if (!group) {
    fail('notGroup');
  }

  // Checks and record without any await in between: two scenes running at
  // the same time cannot both pass the cap.
  const data = monitor.data;
  const now = monitor.now();
  data.attempts = data.attempts.filter((attempt) => now - attempt.at < DAY);
  if (data.attempts.length >= config.dailyLimit) {
    logger.warn('Add expense: refused, daily limit reached');
    fail('dailyLimit', { limit: config.dailyLimit });
  }
  const key = expenseKey(group.id, cost, currency, description);
  // The same expense: refused for two minutes, and for 24 hours while one may
  // exist in Splitwise without its answer (a scene run again must not add it
  // twice). The next reading clears the doubt when the expense shows up.
  if (
    data.attempts.some(
      (attempt) =>
        attempt.key === key &&
        (now - attempt.at < DUPLICATE_MS || ['pending', 'uncertain'].includes(attempt.status)),
    )
  ) {
    logger.warn('Add expense: refused, same expense just sent or not confirmed');
    fail('duplicate');
  }
  const attempt = { at: now, key, status: 'pending' };
  data.attempts.push(attempt);
  try {
    // On disk before the request leaves: the cap survives a restart.
    await monitor.store.saveNow(data);
  } catch (err) {
    data.attempts = data.attempts.filter((entry) => entry !== attempt);
    logger.warn(`Add expense: refused, /data cannot be written (${err.code ?? 'error'})`);
    fail('noStorage');
  }

  let expense;
  try {
    expense = await monitor.client.createExpense({
      groupId: group.id,
      cost,
      description,
      currency,
    });
  } catch (err) {
    const kind = err.kind ?? 'error';
    // Only a failure known to have left nothing in Splitwise is certain.
    if (err.maybeSent !== false) {
      if (attempt.status === 'pending') {
        attempt.status = 'uncertain';
      }
      monitor.store.save(data);
      logger.warn(
        `Add expense in group #${group.id}: not confirmed by Splitwise (${kind}), not sent again`,
      );
      fail('uncertain');
    }
    // Certainly not created: it does not count in the cap.
    data.attempts = data.attempts.filter((entry) => entry !== attempt);
    monitor.store.save(data);
    logger.warn(`Add expense in group #${group.id}: refused by Splitwise (${kind})`);
    if (['unauthorized', 'forbidden', 'rateLimited'].includes(kind)) {
      fail(kind, {}, STATUS);
    }
    fail('refused');
  }
  const id = String(expense.id);
  Object.assign(attempt, { status: 'done', id });
  // Fires no "new expense" trigger: a scene adding an expense on one would loop.
  data.created[id] = now;
  monitor.store.save(data);
  logger.info(`Expense #${id} added in group #${group.id} by a scene`);
  // The balances move: read them again, without making the scene wait.
  monitor.runCycle();
  const language = config.language;
  return {
    text: PHRASES[language].added({
      description,
      cost: formatAmount(cost, currency, language),
      group: group.name,
    }),
    expense_id: id,
    cost,
  };
}

/** Scene action: the balances of the friends and groups added, in one sentence. */
export async function readBalances(monitor) {
  const snapshot = await snapshotOf(monitor);
  const language = monitor.config.language;
  const phrases = PHRASES[language];
  const amount = (value) => formatAmount(Math.abs(value), snapshot.currency, language);
  const { totals } = snapshot;
  const parts = [];
  if (totals.owe === 0 && totals.owed === 0) {
    parts.push(phrases.settled);
  } else {
    parts.push(phrases.summary({ owe: amount(totals.owe), owed: amount(totals.owed) }));
  }
  for (const friend of monitor.created(DEVICE_TYPES.FRIEND)) {
    if (friend.balance > 0) {
      parts.push(phrases.owesYou({ name: friend.name, amount: amount(friend.balance) }));
    } else if (friend.balance < 0) {
      parts.push(phrases.youOwe({ name: friend.name, amount: amount(friend.balance) }));
    }
  }
  for (const group of monitor.created(DEVICE_TYPES.GROUP)) {
    if (group.balance > 0) {
      parts.push(phrases.groupOwed({ name: group.name, amount: amount(group.balance) }));
    } else if (group.balance < 0) {
      parts.push(phrases.groupOwe({ name: group.name, amount: amount(group.balance) }));
    }
  }
  return {
    text: `${parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('. ')}.`,
    you_owe: totals.owe,
    owed_to_you: totals.owed,
    total_balance: totals.net,
  };
}

/** Configuration action: a reading now, and what the account holds, in every language. */
export async function checkNow(monitor) {
  const snapshot = await monitor.fresh(true);
  if (monitor.problem || !snapshot) {
    logger.info(`Connection test: failed (${monitor.problem ?? 'unavailable'})`);
    throw new ActionFailure(render(STATUS, monitor.problem ?? 'unavailable'));
  }
  logger.info('Connection test: Splitwise answers');
  return render(STATUS, 'summary', {
    name: snapshot.user.firstName || `#${snapshot.user.id}`,
    friends: snapshot.friends.length,
    groups: snapshot.groups.length,
    currency: snapshot.currency,
  });
}
