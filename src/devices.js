// -----------------------------------------------------------------------------
// The Gladys devices built from what Splitwise answers (src/splitwise.js):
//
//   account  one, the user of the API key: total owed, total owed to the
//            user, total balance (their difference), and the last expense
//            (description and cost);
//   friend   one per friend: the balance with that friend (positive: the
//            friend owes the user);
//   group    one per group followed: the balance of the user in it.
//
// Every amount is in the currency of the configuration (the default currency
// of the Splitwise account when empty). The platform id is the id Splitwise
// gives the user, friend or group: renaming a group keeps its device. Every
// feature is read-only, with should_poll: false: the readings run in the
// container (src/monitor.js).
//
// Couples checked against the Gladys front in test/gladys-rules.test.js.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { NAMES } from './texts.js';

export const DEVICE_TYPES = { ACCOUNT: 'account', FRIEND: 'friend', GROUP: 'group' };

export const FEATURE_KEYS = {
  account: ['you_owe', 'owed_to_you', 'total_balance', 'last_expense', 'last_expense_cost'],
  friend: ['balance'],
  group: ['balance'],
};

// Display bounds only (the core never applies them), symmetric for the
// balances, which can be negative.
const MAX_AMOUNT = 1e9;

const CURRENCY_UNITS = { EUR: UNITS.EURO, USD: UNITS.DOLLAR, GBP: UNITS.POUND_STERLING };

/** The unit of an amount in this currency, or undefined. */
export const unitOf = (currency) => CURRENCY_UNITS[currency];

/** External ids of the device of an object and of its features. */
export function deviceIds(gladys, type, id) {
  const ids = gladys.externalIds(type, String(id).replace(/[^A-Za-z0-9-]/g, '_'));
  return {
    device: ids.device,
    ...Object.fromEntries(FEATURE_KEYS[type].map((key) => [key, ids.feature(key)])),
  };
}

const feature = (name, externalId, category, type, extra) => ({
  name,
  external_id: externalId,
  category,
  type,
  read_only: true,
  has_feedback: false,
  ...extra,
});

const MODELS = {
  account: 'Splitwise account',
  friend: 'Splitwise friend',
  group: 'Splitwise group',
};

/**
 * The discovery payload of an object.
 * @param {object} gladys
 * @param {string} type one of DEVICE_TYPES
 * @param {object} item `{ id, name }` of the user, friend or group
 * @param {string} currency ISO code of the amounts
 * @param {string} language of the feature names
 */
export function buildDevice(gladys, type, item, currency, language = 'fr') {
  const ids = deviceIds(gladys, type, item.id);
  const names = NAMES[language] ?? NAMES.fr;
  const unit = unitOf(currency);
  const money = (key, min = -MAX_AMOUNT) =>
    feature(names[key], ids[key], CATEGORIES.CURRENCY, TYPES.CURRENCY.DECIMAL, {
      keep_history: true,
      min,
      max: MAX_AMOUNT,
      ...(unit ? { unit } : {}),
    });
  const features =
    type === DEVICE_TYPES.ACCOUNT
      ? [
          money('you_owe', 0),
          money('owed_to_you', 0),
          money('total_balance'),
          feature(names.last_expense, ids.last_expense, CATEGORIES.TEXT, TYPES.TEXT.TEXT, {
            keep_history: false,
            min: 0,
            max: 0,
          }),
          money('last_expense_cost', 0),
        ]
      : [money('balance')];
  // Without a Gladys unit, the currency goes in the device name.
  const suffix = unit ? '' : ` (${currency})`;
  return {
    name: `${type === DEVICE_TYPES.ACCOUNT ? 'Splitwise' : item.name}${suffix}`,
    external_id: ids.device,
    model: MODELS[type],
    should_poll: false,
    params: [],
    features,
  };
}
