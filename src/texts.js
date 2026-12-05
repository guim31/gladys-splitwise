// -----------------------------------------------------------------------------
// Texts produced by the container, in the four languages of Gladys (the
// language of the configuration for the feature names and the scene texts, the
// language of the dashboard for the widget), the number and date formats, and
// the error a failed action throws (shown in red by Gladys).
// -----------------------------------------------------------------------------

export const LOCALES = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' };
export const LANGS = Object.keys(LOCALES);

/**
 * A failed action: Gladys shows the message in red, in the language of the
 * user. Thrown with the multi-language object as message.
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

// Feature names, frozen at creation in Gladys. Keyed by feature key
// (src/devices.js).
export const NAMES = {
  en: {
    you_owe: 'You owe',
    owed_to_you: 'You are owed',
    total_balance: 'Total balance',
    last_expense: 'Last expense',
    last_expense_cost: 'Cost of the last expense',
    balance: 'Balance',
  },
  fr: {
    you_owe: 'Vous devez',
    owed_to_you: 'On vous doit',
    total_balance: 'Solde total',
    last_expense: 'Dernière dépense',
    last_expense_cost: 'Montant de la dernière dépense',
    balance: 'Solde',
  },
  de: {
    you_owe: 'Du schuldest',
    owed_to_you: 'Dir wird geschuldet',
    total_balance: 'Gesamtsaldo',
    last_expense: 'Letzte Ausgabe',
    last_expense_cost: 'Betrag der letzten Ausgabe',
    balance: 'Saldo',
  },
  es: {
    you_owe: 'Usted debe',
    owed_to_you: 'Le deben',
    total_balance: 'Saldo total',
    last_expense: 'Último gasto',
    last_expense_cost: 'Importe del último gasto',
    balance: 'Saldo',
  },
};

// Sentences of the scene actions and of the scene triggers. Functions take `p`.
export const PHRASES = {
  en: {
    summary: (p) => `You owe ${p.owe} and you are owed ${p.owed}`,
    owesYou: (p) => `${p.name} owes you ${p.amount}`,
    youOwe: (p) => `you owe ${p.name} ${p.amount}`,
    groupOwed: (p) => `${p.name}: you are owed ${p.amount}`,
    groupOwe: (p) => `${p.name}: you owe ${p.amount}`,
    settled: 'All settled up',
    newExpense: (p) => `${p.payer} added "${p.description}": ${p.cost}, your share ${p.share}.`,
    paymentReceived: (p) => `${p.name} paid you ${p.amount}.`,
    added: (p) => `Expense "${p.description}" of ${p.cost} added to ${p.group}, split equally.`,
  },
  fr: {
    summary: (p) => `Vous devez ${p.owe} et on vous doit ${p.owed}`,
    owesYou: (p) => `${p.name} vous doit ${p.amount}`,
    youOwe: (p) => `vous devez ${p.amount} à ${p.name}`,
    groupOwed: (p) => `${p.name} : on vous doit ${p.amount}`,
    groupOwe: (p) => `${p.name} : vous devez ${p.amount}`,
    settled: 'Tout est réglé',
    newExpense: (p) =>
      `${p.payer} a ajouté « ${p.description} » : ${p.cost}, votre part ${p.share}.`,
    paymentReceived: (p) => `${p.name} vous a remboursé ${p.amount}.`,
    added: (p) =>
      `Dépense « ${p.description} » de ${p.cost} ajoutée dans ${p.group}, à parts égales.`,
  },
  de: {
    summary: (p) => `Du schuldest ${p.owe} und dir wird ${p.owed} geschuldet`,
    owesYou: (p) => `${p.name} schuldet dir ${p.amount}`,
    youOwe: (p) => `du schuldest ${p.name} ${p.amount}`,
    groupOwed: (p) => `${p.name}: dir wird ${p.amount} geschuldet`,
    groupOwe: (p) => `${p.name}: du schuldest ${p.amount}`,
    settled: 'Alles beglichen',
    newExpense: (p) =>
      `${p.payer} hat „${p.description}“ hinzugefügt: ${p.cost}, dein Anteil ${p.share}.`,
    paymentReceived: (p) => `${p.name} hat dir ${p.amount} zurückgezahlt.`,
    added: (p) =>
      `Ausgabe „${p.description}“ über ${p.cost} in ${p.group} hinzugefügt, zu gleichen Teilen.`,
  },
  es: {
    summary: (p) => `Usted debe ${p.owe} y le deben ${p.owed}`,
    owesYou: (p) => `${p.name} le debe ${p.amount}`,
    youOwe: (p) => `usted debe ${p.amount} a ${p.name}`,
    groupOwed: (p) => `${p.name}: le deben ${p.amount}`,
    groupOwe: (p) => `${p.name}: usted debe ${p.amount}`,
    settled: 'Todo saldado',
    newExpense: (p) => `${p.payer} añadió «${p.description}»: ${p.cost}, su parte ${p.share}.`,
    paymentReceived: (p) => `${p.name} le ha pagado ${p.amount}.`,
    added: (p) => `Gasto «${p.description}» de ${p.cost} añadido en ${p.group}, a partes iguales.`,
  },
};

// Connection status and configuration action messages, keyed by message.
export const STATUS = {
  en: {
    initFailed: 'The integration could not start: see its logs.',
    noKey: 'Enter the API key of your Splitwise app.',
    invalidCurrency: 'The currency is not understood: a three-letter code such as EUR, or empty.',
    unauthorized: 'Splitwise refuses the API key: generate a new one on the page of your app.',
    forbidden: 'Splitwise refuses the access of this API key.',
    rateLimited: 'Splitwise asks to slow down: the next reading will try again.',
    unavailable: 'Splitwise does not answer: the last values are kept.',
    summary: (p) =>
      `Connected to Splitwise as ${p.name}: ${p.friends} friend(s), ${p.groups} group(s), amounts in ${p.currency}.`,
  },
  fr: {
    initFailed: "L'intégration n'a pas pu démarrer : voir ses journaux.",
    noKey: "Indiquez la clé d'API de votre application Splitwise.",
    invalidCurrency: "La devise n'est pas comprise : un code de trois lettres comme EUR, ou vide.",
    unauthorized:
      "Splitwise refuse la clé d'API : générez-en une nouvelle sur la page de votre application.",
    forbidden: "Splitwise refuse l'accès de cette clé d'API.",
    rateLimited: 'Splitwise demande de ralentir : la prochaine lecture réessaiera.',
    unavailable: 'Splitwise ne répond pas : les dernières valeurs sont gardées.',
    summary: (p) =>
      `Connecté à Splitwise en tant que ${p.name} : ${p.friends} ami(s), ${p.groups} groupe(s), montants en ${p.currency}.`,
  },
  de: {
    initFailed: 'Die Integration konnte nicht starten: siehe ihre Protokolle.',
    noKey: 'Gib den API-Schlüssel deiner Splitwise-App an.',
    invalidCurrency:
      'Die Währung wird nicht verstanden: ein Code aus drei Buchstaben wie EUR, oder leer.',
    unauthorized:
      'Splitwise lehnt den API-Schlüssel ab: erzeuge einen neuen auf der Seite deiner App.',
    forbidden: 'Splitwise verweigert diesem API-Schlüssel den Zugriff.',
    rateLimited: 'Splitwise bittet um weniger Anfragen: die nächste Abfrage versucht es erneut.',
    unavailable: 'Splitwise antwortet nicht: die letzten Werte bleiben erhalten.',
    summary: (p) =>
      `Mit Splitwise verbunden als ${p.name}: ${p.friends} Freund(e), ${p.groups} Gruppe(n), Beträge in ${p.currency}.`,
  },
  es: {
    initFailed: 'La integración no pudo iniciarse: consulte sus registros.',
    noKey: 'Indique la clave de API de su aplicación Splitwise.',
    invalidCurrency: 'La divisa no se entiende: un código de tres letras como EUR, o vacío.',
    unauthorized:
      'Splitwise rechaza la clave de API: genere una nueva en la página de su aplicación.',
    forbidden: 'Splitwise deniega el acceso a esta clave de API.',
    rateLimited: 'Splitwise pide ir más despacio: la próxima lectura lo volverá a intentar.',
    unavailable: 'Splitwise no responde: se conservan los últimos valores.',
    summary: (p) =>
      `Conectado a Splitwise como ${p.name}: ${p.friends} amigo(s), ${p.groups} grupo(s), importes en ${p.currency}.`,
  },
};

// Why the scene action "add an expense" did not add it. Functions take `p`.
export const FAILURES = {
  en: {
    disabled:
      'Adding expenses is off: enable it in the configuration of the Splitwise integration.',
    badCost: 'The cost is not understood: a positive amount such as 12.50.',
    tooExpensive: (p) => `The cost is over the limit of the configuration (${p.max}).`,
    noDescription: 'The description of the expense is empty.',
    notGroup: 'Choose a Splitwise group added to Gladys, not a friend or the account.',
    dailyLimit: (p) =>
      `Already ${p.limit} expense(s) added in 24 hours: limit of the configuration reached.`,
    duplicate: 'The same expense was just sent, or is not confirmed yet: not sent twice.',
    noStorage: 'The integration cannot write to its /data volume: no expense is sent without it.',
    refused: 'Splitwise refused the expense (closed group or unknown currency?).',
    uncertain:
      'Splitwise did not confirm the expense: check in Splitwise before trying again. It is not sent again.',
  },
  fr: {
    disabled:
      "L'ajout de dépenses est désactivé : activez-le dans la configuration de l'intégration Splitwise.",
    badCost: "Le montant n'est pas compris : un montant positif comme 12,50.",
    tooExpensive: (p) => `Le montant dépasse le plafond de la configuration (${p.max}).`,
    noDescription: 'La description de la dépense est vide.',
    notGroup: 'Choisissez un groupe Splitwise ajouté à Gladys, pas un ami ni le compte.',
    dailyLimit: (p) =>
      `Déjà ${p.limit} dépense(s) ajoutée(s) en 24 heures : plafond de la configuration atteint.`,
    duplicate:
      'La même dépense vient d’être envoyée, ou n’est pas encore confirmée : elle ne part pas deux fois.',
    noStorage:
      "L'intégration ne peut pas écrire dans son volume /data : aucune dépense ne part sans lui.",
    refused: 'Splitwise a refusé la dépense (groupe fermé ou devise inconnue ?).',
    uncertain:
      "Splitwise n'a pas confirmé la dépense : vérifiez dans Splitwise avant de recommencer. Elle n'est pas renvoyée.",
  },
  de: {
    disabled:
      'Das Hinzufügen von Ausgaben ist aus: aktiviere es in der Konfiguration der Splitwise-Integration.',
    badCost: 'Der Betrag wird nicht verstanden: ein positiver Betrag wie 12,50.',
    tooExpensive: (p) => `Der Betrag liegt über der Grenze der Konfiguration (${p.max}).`,
    noDescription: 'Die Beschreibung der Ausgabe ist leer.',
    notGroup:
      'Wähle eine zu Gladys hinzugefügte Splitwise-Gruppe, keinen Freund und nicht das Konto.',
    dailyLimit: (p) =>
      `Schon ${p.limit} Ausgabe(n) in 24 Stunden hinzugefügt: Grenze der Konfiguration erreicht.`,
    duplicate:
      'Dieselbe Ausgabe wurde gerade gesendet oder ist noch nicht bestätigt: sie wird nicht zweimal gesendet.',
    noStorage:
      'Die Integration kann nicht in ihr Volume /data schreiben: ohne es wird keine Ausgabe gesendet.',
    refused: 'Splitwise hat die Ausgabe abgelehnt (geschlossene Gruppe oder unbekannte Währung?).',
    uncertain:
      'Splitwise hat die Ausgabe nicht bestätigt: prüfe in Splitwise, bevor du es erneut versuchst; sie wird nicht erneut gesendet.',
  },
  es: {
    disabled:
      'Añadir gastos está desactivado: actívelo en la configuración de la integración Splitwise.',
    badCost: 'El importe no se entiende: un importe positivo como 12,50.',
    tooExpensive: (p) => `El importe supera el límite de la configuración (${p.max}).`,
    noDescription: 'La descripción del gasto está vacía.',
    notGroup: 'Elija un grupo de Splitwise añadido a Gladys, no un amigo ni la cuenta.',
    dailyLimit: (p) =>
      `Ya hay ${p.limit} gasto(s) añadido(s) en 24 horas: límite de la configuración alcanzado.`,
    duplicate:
      'El mismo gasto se acaba de enviar, o aún no está confirmado: no se envía dos veces.',
    noStorage:
      'La integración no puede escribir en su volumen /data: sin él no se envía ningún gasto.',
    refused: 'Splitwise rechazó el gasto (¿grupo cerrado o divisa desconocida?).',
    uncertain:
      'Splitwise no confirmó el gasto: compruébelo en Splitwise antes de volver a intentarlo. No se vuelve a enviar.',
  },
};

/** A STATUS, PHRASES or FAILURES entry as a multi-language object. */
export function render(table, key, params = {}) {
  return Object.fromEntries(
    LANGS.map((language) => {
      const entry = table[language][key];
      return [language, typeof entry === 'function' ? entry(params) : entry];
    }),
  );
}

/** Throws the failure `key` of FAILURES (or STATUS) in the four languages. */
export function fail(key, params, table = FAILURES) {
  throw new ActionFailure(render(table, key, params));
}

const locale = (language) => LOCALES[language] ?? LOCALES.en;
const ISO_CURRENCY = /^[A-Z]{3}$/;

/** An amount with its currency: "1 234,56 €", "-12.30 CHF". */
export function formatAmount(value, currency, language) {
  if (value === null || value === undefined) {
    return '–';
  }
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  if (currency && ISO_CURRENCY.test(currency)) {
    try {
      return new Intl.NumberFormat(locale(language), {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        ...digits,
      }).format(value);
    } catch {
      // An unknown code falls back on the plain number.
    }
  }
  const number = new Intl.NumberFormat(locale(language), digits).format(value);
  return currency ? `${number} ${currency}` : number;
}

/** Date and time in the time zone of Gladys (TZ): "15/10 17:38". */
export function formatDate(ms, language) {
  return new Intl.DateTimeFormat(locale(language), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export const clip = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);
