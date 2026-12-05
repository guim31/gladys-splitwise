// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
//
// Select values are strings in the manifest (stored by Gladys as typed); the
// normalized config holds numbers.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Minutes between two readings: 15 at least. The API of Splitwise asks for a
// moderate use, and shared expenses do not move by the minute.
export const REFRESH_INTERVALS = ['15', '30', '60'];

// The scene action "add an expense": how many expenses it may create in 24
// hours, and the largest cost it accepts. Guards against a scene that loops.
export const DAILY_LIMITS = ['1', '3', '5', '10'];
export const MAX_COSTS = ['20', '50', '100', '200', '500'];

export const DEFAULT_CONFIG = {
  api_key: '',
  groups: '',
  currency: '',
  refresh_interval: '15',
  language: 'fr',
  allow_add_expense: false,
  daily_limit: '3',
  max_cost: '100',
};

const pick = (value, allowed, fallback) =>
  allowed.includes(String(value)) ? Number(value) : Number(fallback);

/** The groups typed by the user: names or ids, separated by commas or semicolons. */
export function parseGroups(text) {
  return String(text ?? '')
    .split(/[,;\n]/)
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

/** An ISO 4217 code (EUR, USD…), or null for "the default currency of the account". */
export function parseCurrency(text) {
  const value = String(text ?? '')
    .trim()
    .toUpperCase();
  return /^[A-Z]{3}$/.test(value) ? value : null;
}

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const typedCurrency = String(source.currency ?? '').trim();
  return {
    apiKey: String(source.api_key ?? '').trim(),
    groups: parseGroups(source.groups),
    currency: parseCurrency(typedCurrency),
    // A currency typed but not understood, told apart from no currency at all.
    invalidCurrency: typedCurrency !== '' && parseCurrency(typedCurrency) === null,
    refreshMinutes: pick(
      source.refresh_interval,
      REFRESH_INTERVALS,
      DEFAULT_CONFIG.refresh_interval,
    ),
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
    allowAddExpense: source.allow_add_expense === true || source.allow_add_expense === 'true',
    dailyLimit: pick(source.daily_limit, DAILY_LIMITS, DEFAULT_CONFIG.daily_limit),
    maxCost: pick(source.max_cost, MAX_COSTS, DEFAULT_CONFIG.max_cost),
  };
}
