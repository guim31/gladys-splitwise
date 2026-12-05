// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): `overview`.
//
// A `status` list with what the user owes and is owed (and the last expense),
// then the friends and groups added in Gladys as one `card-list` (8 rows at
// most, the core's cap; the largest balances first): the name, who owes whom,
// the amount as a badge, green when the user is owed, red when the user owes.
// The footer gives the time of the reading. Each block can be hidden in the
// widget settings. Budget: 1 status, 1 card-list, 2 texts at most.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { DEVICE_TYPES } from './devices.js';
import { WIDGET_KEY } from './monitor.js';
import { clip, formatAmount, formatDate } from './texts.js';

export const MAX_ROWS = 8;
export const TTL_SECONDS = 300;
export const SETTINGS = ['show_last_expense', 'show_friends', 'show_groups'];

export const TEXT = {
  waiting: {
    en: 'Waiting for Splitwise…',
    fr: 'En attente de Splitwise…',
    de: 'Warte auf Splitwise…',
    es: 'Esperando a Splitwise…',
  },
  unavailable: {
    en: 'Splitwise does not answer',
    fr: 'Splitwise ne répond pas',
    de: 'Splitwise antwortet nicht',
    es: 'Splitwise no responde',
  },
  youOwe: { en: 'You owe', fr: 'Vous devez', de: 'Du schuldest', es: 'Usted debe' },
  owedToYou: { en: 'You are owed', fr: 'On vous doit', de: 'Dir geschuldet', es: 'Le deben' },
  lastExpense: {
    en: 'Last expense',
    fr: 'Dernière dépense',
    de: 'Letzte Ausgabe',
    es: 'Último gasto',
  },
  owesYou: { en: 'owes you', fr: 'vous doit', de: 'schuldet dir', es: 'le debe' },
  youOweThem: { en: 'you owe', fr: 'vous devez', de: 'du schuldest', es: 'usted debe' },
  settled: { en: 'settled up', fr: 'réglé', de: 'beglichen', es: 'saldado' },
  group: { en: 'Group', fr: 'Groupe', de: 'Gruppe', es: 'Grupo' },
  readAt: { en: 'Read', fr: 'Lu le', de: 'Gelesen', es: 'Leído' },
};

const t = (text, language) => text[language] ?? text.en;

/** A setting of the widget: shown unless set to false. */
const shown = (settings, key) => settings?.[key] !== false && settings?.[key] !== 'false';

/** The colour of a balance: green when owed to the user, red when the user owes. */
export function balanceColor(balance) {
  if (balance > 0) {
    return WIDGET_COLORS.SUCCESS;
  }
  return balance < 0 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.NEUTRAL;
}

/** One row of the list: a friend or a group. */
export function balanceItem(type, item, currency, language) {
  const who =
    item.balance > 0
      ? t(TEXT.owesYou, language)
      : item.balance < 0
        ? t(TEXT.youOweThem, language)
        : t(TEXT.settled, language);
  const subtitle = type === DEVICE_TYPES.GROUP ? `${t(TEXT.group, language)} · ${who}` : who;
  const row = { title: clip(item.name, 60), subtitle: clip(subtitle, 60) };
  if (item.balance !== 0) {
    row.badge = {
      text: clip(formatAmount(Math.abs(item.balance), currency, language), 16),
      color: balanceColor(item.balance),
    };
  }
  return row;
}

export const WIDGETS = {
  [WIDGET_KEY]: {
    async get(monitor, { language = 'en', settings = {} } = {}) {
      const lang = TEXT.group[language] ? language : 'en';
      const snapshot = monitor.snapshot;
      if (!snapshot) {
        const text = monitor.problem ? t(TEXT.unavailable, lang) : t(TEXT.waiting, lang);
        return { ttl_seconds: 60, components: [{ type: 'text', variant: 'heading', text }] };
      }
      const { currency, totals } = snapshot;
      const amount = (value) => clip(formatAmount(value, currency, lang), 40);
      const status = [
        {
          label: t(TEXT.youOwe, lang),
          value: amount(totals.owe),
          icon: 'arrow-up-right',
          color: totals.owe > 0 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.NEUTRAL,
        },
        {
          label: t(TEXT.owedToYou, lang),
          value: amount(totals.owed),
          icon: 'arrow-down-left',
          color: totals.owed > 0 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
        },
      ];
      const last = monitor.lastExpenseText(lang);
      if (last && shown(settings, 'show_last_expense')) {
        status.push({
          label: t(TEXT.lastExpense, lang),
          value: clip(last, 40),
          icon: 'shopping-cart',
          color: WIDGET_COLORS.NEUTRAL,
        });
      }
      const components = [{ type: 'status', items: status }];
      const rows = [
        ...(shown(settings, 'show_friends') ? monitor.created(DEVICE_TYPES.FRIEND) : []).map(
          (item) => ({ type: DEVICE_TYPES.FRIEND, item }),
        ),
        ...(shown(settings, 'show_groups') ? monitor.created(DEVICE_TYPES.GROUP) : []).map(
          (item) => ({ type: DEVICE_TYPES.GROUP, item }),
        ),
      ]
        .sort((a, b) => Math.abs(b.item.balance) - Math.abs(a.item.balance))
        .slice(0, MAX_ROWS);
      if (rows.length > 0) {
        components.push({
          type: 'card-list',
          display: 'list',
          items: rows.map(({ type, item }) => balanceItem(type, item, currency, lang)),
        });
      }
      const unavailable = monitor.problem ? ` · ${t(TEXT.unavailable, lang)}` : '';
      components.push({
        type: 'text',
        variant: 'caption',
        text: clip(
          `Splitwise · ${t(TEXT.readAt, lang)} ${formatDate(monitor.lastSuccessAt, lang)}${unavailable}`,
          80,
        ),
      });
      return { ttl_seconds: TTL_SECONDS, components };
    },
  },
};
