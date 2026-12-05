// -----------------------------------------------------------------------------
// Client of the Splitwise API v3.0 (https://dev.splitwise.com), with a
// personal API key sent as a Bearer token, and the normalization of its
// answers into what the integration uses.
//
//   GET  /get_current_user   who the key belongs to, the default currency
//   GET  /get_friends        balance with every friend, per currency
//   GET  /get_groups         the groups, and the balance of each member
//   GET  /get_expenses       the latest expenses (new ones, payments)
//   POST /create_expense     an expense split equally in a group
//
// Amounts are decimal strings ("414.5"): they are summed in cents. A positive
// balance is money owed TO the user, a negative one money the user owes.
// Group 0 of /get_groups gathers the expenses outside any group: it is not a
// group of the user, and is left out.
// -----------------------------------------------------------------------------

import { NetworkError, httpRequest } from './http.js';

export const API_BASE = 'https://secure.splitwise.com/api/v3.0';

export class SplitwiseError extends Error {
  /**
   * @param {string} message
   * @param {object} details
   * @param {number} [details.status] HTTP status
   * @param {string} details.kind unauthorized | forbidden | rateLimited | refused | unavailable | badAnswer
   * @param {boolean} [details.maybeSent] a write that may have been applied
   */
  constructor(message, { status, kind, maybeSent = false }) {
    super(message);
    this.name = 'SplitwiseError';
    this.status = status;
    this.kind = kind;
    this.maybeSent = maybeSent;
  }
}

/** Decimal string or number → cents (integer). */
export function toCents(value) {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? Math.round(number * 100) : 0;
}

const fromCents = (cents) => cents / 100;

/** Sum of the balances of one currency, in units. */
export function balanceIn(balances, currency) {
  return fromCents(
    (Array.isArray(balances) ? balances : [])
      .filter((entry) => entry?.currency_code === currency)
      .reduce((sum, entry) => sum + toCents(entry.amount), 0),
  );
}

/** The other currencies with a balance that is not zero. */
const otherCurrencies = (balances, currency) =>
  [
    ...new Set(
      (Array.isArray(balances) ? balances : [])
        .filter((entry) => entry?.currency_code !== currency && toCents(entry?.amount) !== 0)
        .map((entry) => entry.currency_code),
    ),
  ].sort();

export const fullName = (user) =>
  [user?.first_name, user?.last_name]
    .filter((part) => typeof part === 'string' && part.trim() !== '')
    .join(' ')
    .trim() || `#${user?.id ?? '?'}`;

/** A friend of /get_friends, in the chosen currency. */
export function normalizeFriend(friend, currency) {
  return {
    id: String(friend.id),
    name: fullName(friend),
    balance: balanceIn(friend.balance, currency),
    otherCurrencies: otherCurrencies(friend.balance, currency),
  };
}

/** A group of /get_groups, with the balance of the user in it. */
export function normalizeGroup(group, userId, currency) {
  const me = (group.members ?? []).find((member) => String(member.id) === String(userId));
  return {
    id: String(group.id),
    name: String(group.name ?? `#${group.id}`),
    balance: balanceIn(me?.balance, currency),
    otherCurrencies: otherCurrencies(me?.balance, currency),
    members: (group.members ?? []).length,
  };
}

/** An expense of /get_expenses (or of /create_expense). */
export function normalizeExpense(expense, userId) {
  const users = (expense.users ?? []).map((share) => ({
    id: String(share.user_id ?? share.user?.id),
    name: fullName(share.user ?? { id: share.user_id }),
    paid: fromCents(toCents(share.paid_share)),
    owed: fromCents(toCents(share.owed_share)),
  }));
  const me = users.find((share) => share.id === String(userId));
  const others = users.filter((share) => share !== me);
  const payer = [...users].sort((a, b) => b.paid - a.paid)[0];
  return {
    id: String(expense.id),
    groupId: expense.group_id ? String(expense.group_id) : null,
    description: String(expense.description ?? '').trim(),
    cost: fromCents(toCents(expense.cost)),
    currency: String(expense.currency_code ?? ''),
    payment: expense.payment === true,
    createdAt: Date.parse(expense.created_at) || 0,
    createdBy: expense.created_by?.id ? String(expense.created_by.id) : null,
    deleted: Boolean(expense.deleted_at),
    involved: Boolean(me),
    myPaid: me?.paid ?? 0,
    myOwed: me?.owed ?? 0,
    payerId: payer?.id ?? null,
    payerName: payer?.name ?? '',
    // The friend of an expense outside any group: the one other person in it.
    friendId: !expense.group_id && others.length === 1 ? others[0].id : null,
  };
}

export class SplitwiseClient {
  /**
   * @param {object} options
   * @param {string} options.apiKey personal API key
   * @param {Function} [options.request] httpRequest (the tests pass a fake Splitwise)
   * @param {string} [options.base]
   */
  constructor({ apiKey, request = httpRequest, base = API_BASE }) {
    this.apiKey = apiKey;
    this.request = request;
    this.base = base;
  }

  async call(path, { method = 'GET', query, body } = {}) {
    const url = new URL(`${this.base}/${path}`);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
    const write = method !== 'GET';
    const headers = { authorization: `Bearer ${this.apiKey}` };
    if (body) {
      headers['content-type'] = 'application/json';
    }
    let response;
    try {
      response = await this.request(url.href, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      if (err instanceof NetworkError) {
        throw new SplitwiseError(`Splitwise unreachable: ${err.message}`, {
          kind: 'unavailable',
          maybeSent: write && err.maybeSent,
        });
      }
      throw err;
    }
    const { status } = response;
    let json = null;
    try {
      json = JSON.parse(response.body);
    } catch {
      // Not JSON: a proxy or maintenance page; the status says the rest.
    }
    if (status === 401) {
      throw new SplitwiseError('Splitwise refused the API key (HTTP 401)', {
        status,
        kind: 'unauthorized',
      });
    }
    if (status === 403) {
      throw new SplitwiseError('Splitwise refused the request (HTTP 403)', {
        status,
        kind: 'forbidden',
      });
    }
    if (status === 429) {
      throw new SplitwiseError('Splitwise asks to slow down (HTTP 429)', {
        status,
        kind: 'rateLimited',
      });
    }
    if (status >= 400 && status < 500) {
      throw new SplitwiseError(`Splitwise refused the request (HTTP ${status})`, {
        status,
        kind: 'refused',
      });
    }
    if (status !== 200) {
      throw new SplitwiseError(`Splitwise answered HTTP ${status}`, {
        status,
        kind: 'unavailable',
        maybeSent: write,
      });
    }
    if (!json || typeof json !== 'object') {
      throw new SplitwiseError('Splitwise answered something that is not JSON', {
        status,
        kind: 'badAnswer',
        maybeSent: write,
      });
    }
    return json;
  }

  async currentUser() {
    const { user } = await this.call('get_current_user');
    if (!user?.id) {
      throw new SplitwiseError('No user in the answer of Splitwise', { kind: 'badAnswer' });
    }
    return {
      id: String(user.id),
      firstName: String(user.first_name ?? ''),
      defaultCurrency: String(user.default_currency ?? ''),
    };
  }

  async friends() {
    const { friends } = await this.call('get_friends');
    return Array.isArray(friends) ? friends : [];
  }

  async groups() {
    const { groups } = await this.call('get_groups');
    return Array.isArray(groups) ? groups : [];
  }

  /** The latest expenses (newest first), or those updated after `updatedAfter` (ms). */
  async expenses({ updatedAfter, limit = 20, pages = 1 } = {}) {
    const all = [];
    for (let page = 0; page < pages; page += 1) {
      const { expenses } = await this.call('get_expenses', {
        query: {
          limit,
          offset: page === 0 ? undefined : page * limit,
          updated_after: updatedAfter ? new Date(updatedAfter).toISOString() : undefined,
        },
      });
      const list = Array.isArray(expenses) ? expenses : [];
      all.push(...list);
      if (list.length < limit) {
        break;
      }
    }
    return all;
  }

  /**
   * Creates an expense paid by the user and split equally in a group.
   * Splitwise answers 200 even when it refuses one: the expense exists only
   * if `errors` is empty (API documentation).
   */
  async createExpense({ groupId, cost, description, currency }) {
    const answer = await this.call('create_expense', {
      method: 'POST',
      body: {
        cost: cost.toFixed(2),
        description,
        currency_code: currency,
        group_id: Number(groupId),
        split_equally: true,
      },
    });
    const errors = answer.errors && typeof answer.errors === 'object' ? answer.errors : {};
    const messages = Object.values(errors).flat().filter(Boolean);
    const [expense] = Array.isArray(answer.expenses) ? answer.expenses : [];
    // An expense with an id exists, whatever `errors` says.
    if (messages.length > 0 && !expense?.id) {
      throw new SplitwiseError(`Splitwise refused the expense: ${messages.join(' ')}`, {
        status: 200,
        kind: 'refused',
      });
    }
    if (!expense?.id) {
      // No error and no expense: nothing tells whether it exists.
      throw new SplitwiseError('Splitwise answered without the expense', {
        status: 200,
        kind: 'badAnswer',
        maybeSent: true,
      });
    }
    return expense;
  }
}
