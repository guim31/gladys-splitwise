# Splitwise

Deine [Splitwise](https://www.splitwise.com)-Salden in Gladys Assistant: was
du schuldest, was dir geschuldet wird, der Saldo mit jedem Freund und in jeder
Gruppe, die letzte Ausgabe, Szenen-Auslöser bei neuen Ausgaben und erhaltenen
Zahlungen, und eine Szenenaktion, die eine zu gleichen Teilen geteilte Ausgabe
in einer Gruppe hinzufügt.

Ohne Splitwise-Konto entwickelt: Rückmeldungen willkommen. Die Integration
wurde gegen ein nachgebildetes Splitwise getestet, das der offiziellen
API-Dokumentation folgt, nicht gegen den echten Dienst.
Nicht mit Splitwise verbunden.

## Was du bekommst

- Ein Gerät **Splitwise** für dein Konto: du schuldest, dir wird geschuldet,
  Gesamtsaldo, letzte Ausgabe (Beschreibung und Betrag) und ihr Betrag allein.
- Ein Gerät pro **Freund**: der Saldo mit diesem Freund (positiv: der Freund
  schuldet dir etwas, negativ: du schuldest ihm etwas).
- Ein Gerät pro verfolgter **Gruppe**: dein Saldo in dieser Gruppe.
- Ein **Dashboard-Widget** mit den Summen, der letzten Ausgabe und den
  hinzugefügten Freunden und Gruppen.
- Zwei **Szenen-Auslöser**: neue Ausgabe, Zahlung erhalten.
- Zwei **Szenenaktionen**: Ausgabe hinzufügen (aus, bis du sie aktivierst),
  Salden als Satz lesen.

## Voraussetzungen

- Gladys Assistant 5.1.0 oder neuer.
- Ein Splitwise-Konto, und Gladys muss `secure.splitwise.com` im Internet
  erreichen (Cloud-Dienst: nichts läuft in deinem lokalen Netz).

## Konfiguration

### Einen API-Schlüssel erzeugen

1. Melde dich auf
   [secure.splitwise.com/apps](https://secure.splitwise.com/apps) an und
   klicke auf **Register your application**.
2. Gib ihr einen beliebigen Namen, eine Beschreibung und eine Adresse (zum
   Beispiel `https://gladysassistant.com`): nur du benutzt sie.
3. Erzeuge auf der Seite der App den **API-Schlüssel** (API key) und kopiere
   ihn.

Der Schlüssel öffnet dein ganzes Splitwise-Konto: bewahre ihn wie ein Passwort
auf. Wenn er bekannt wird, erzeuge auf derselben Seite einen neuen; der alte
funktioniert dann nicht mehr.

### Einstellungen

- **API-Schlüssel**: der Schlüssel aus dem Schritt oben.
- **Verfolgte Gruppen**: Namen oder IDs der zu verfolgenden Gruppen, durch
  Kommas getrennt (zum Beispiel `WG, 12345`). Leer: alle Gruppen.
- **Währung**: der Code aus drei Buchstaben der angezeigten Beträge und der
  hinzugefügten Ausgaben (`EUR`, `USD`, `CHF`…). Leer: die Standardwährung
  deines Splitwise-Kontos. Ein Saldo in einer anderen Währung wird nicht
  umgerechnet: er bleibt außen vor (siehe Grenzen).
- **Aktualisierungsintervall**: 15, 30 oder 60 Minuten.
- **Sprache der Texte**: Namen der Funktionen (beim Hinzufügen eines Geräts
  festgelegt) und Texte für die Szenen.
- **Szenen dürfen Ausgaben hinzufügen**: standardmäßig aus (siehe
  Szenenaktionen).
- **Ausgaben pro 24 Stunden, höchstens** und **Höchstbetrag einer Ausgabe**:
  die Grenzen der Szenenaktion.

Speichere, klicke auf **Verbindung testen** und füge dann die gewünschten
Geräte im Tab **Entdecken** hinzu.

## Geräte

| Gerät     | Funktion                   | Bedeutung                                      |
| --------- | -------------------------- | ---------------------------------------------- |
| Splitwise | Du schuldest               | Summe dessen, was du deinen Freunden schuldest |
| Splitwise | Dir wird geschuldet        | Summe dessen, was deine Freunde dir schulden   |
| Splitwise | Gesamtsaldo                | Dir geschuldet minus du schuldest              |
| Splitwise | Letzte Ausgabe             | Beschreibung und Betrag der letzten Ausgabe    |
| Splitwise | Betrag der letzten Ausgabe | Der Betrag, wenn in der eingestellten Währung  |
| Freund    | Saldo                      | Positiv: der Freund schuldet dir etwas         |
| Gruppe    | Saldo                      | Positiv: die Gruppe schuldet dir etwas         |

Die Summen werden über deine Freunde gezählt, wie Splitwise es tut: alle
Gruppen sind darin enthalten. Gruppe 0 von Splitwise (Ausgaben außerhalb
einer Gruppe) ist kein Gerät; diese Salden stecken in den Freunden.

## Dashboard-Widget

**Splitwise-Salden** zeigt, was du schuldest und was dir geschuldet wird, die
letzte Ausgabe und die hinzugefügten Freunde und Gruppen (höchstens acht
Zeilen, die größten Salden zuerst): grün, wenn dir etwas geschuldet wird, rot,
wenn du etwas schuldest. Jeder Block lässt sich in den Einstellungen des
Widgets ausblenden. Die Namen sind die in Gladys vergebenen.

## Szenen-Auslöser

- **Splitwise: neue Ausgabe**: eine Ausgabe, die dich betrifft, wurde in einer
  verfolgten Gruppe oder unter Freunden hinzugefügt. Filter: die Gruppe oder
  der Freund, und wer sie hinzugefügt hat (du oder jemand anderes). Variablen:
  Beschreibung, Betrag, dein Anteil, Währung, bezahlt von, Gruppe und ein
  fertiger Satz.
- **Splitwise: Zahlung erhalten**: ein Freund hat eine Zahlung an dich erfasst
  („begleichen“). Filter: der Freund. Variablen: Name, Betrag, Währung und ein
  Satz.

Die erste Abfrage ist der Ausgangspunkt: was vorher existierte, löst nichts
aus. Jede Ausgabe löst nur einmal aus, auch nach einem Neustart. Die von der
Szenenaktion unten hinzugefügten Ausgaben lösen nichts aus: eine Szene kann
sich darauf nicht in einer Schleife aufrufen.

## Szenenaktionen

- **Splitwise: Salden lesen**: was du schuldest und was dir geschuldet wird,
  dann jeder hinzugefügte Freund und jede Gruppe, als Satz zum Senden oder
  Vorlesen. Ausgaben: der Satz, du schuldest, dir wird geschuldet,
  Gesamtsaldo.
- **Splitwise: Ausgabe hinzufügen**: eine von dir bezahlte Ausgabe, zu
  gleichen Teilen unter allen Mitgliedern der gewählten Gruppe geteilt, in der
  eingestellten Währung. Felder: die Gruppe, der Betrag (`12,50` oder
  `12.50`) und eine Beschreibung. Ausgaben: ein Satz, die Splitwise-ID der
  Ausgabe, der Betrag.

### Sicher eine Ausgabe hinzufügen

Diese Aktion schreibt in dein Splitwise-Konto, und deine Freunde sehen die
Ausgabe. Deshalb:

- ist sie **aus**, bis du sie in der Konfiguration aktivierst;
- lehnt sie einen Betrag über dem eingestellten Höchstbetrag ab, und mehr
  Ausgaben als die eingestellte Anzahl in 24 Stunden (gleitend, auch nach
  einem Neustart);
- geht dieselbe Ausgabe, zweimal innerhalb von zwei Minuten gesendet, nur
  einmal raus, und sie wird 24 Stunden lang abgelehnt, solange eine frühere
  nicht bestätigt ist;
- wenn Splitwise die Ausgabe nicht bestätigt (Zeitüberschreitung, Verbindung
  abgebrochen, Serverfehler), wird sie **nie erneut gesendet**: die Aktion
  schlägt fehl und bittet dich, in Splitwise nachzusehen. Die Ausgabe zählt zur Grenze
  von 24 Stunden.

Jede Ablehnung erscheint rot in den Protokollen der Szene, mit ihrem Grund.

## Szenenbeispiele

- Am Ersten jedes Monats um 9 Uhr die Miete der WG hinzufügen: Aktion
  **Ausgabe hinzufügen** in der Gruppe, dann ihren Satz per Nachricht senden.
- Wenn **neue Ausgabe** mit „jemand anderes“ auslöst, den Satz an dein
  Telefon senden.
- Wenn **Zahlung erhalten** auslöst, den Satz auf einem Lautsprecher sagen.
- Jeden Sonntagabend die **Salden lesen** und per Nachricht senden.

## Datenschutz und Daten

Die Integration ruft nur die offizielle API auf,
`https://secure.splitwise.com/api/v3.0`, mit deinem API-Schlüssel:
`get_current_user`, `get_friends`, `get_groups`, `get_expenses` bei jeder
Abfrage, und `create_expense` nur, wenn die Szenenaktion läuft. Gladys
speichert den Schlüssel; er wird nie in die Protokolle geschrieben.

Unter `/data` (dem Volume der Integration) speichert sie: die IDs der schon
gesehenen Ausgaben, Beschreibung und Betrag der letzten Ausgabe, und die von
der Szenenaktion in den letzten 24 Stunden hinzugefügten Ausgaben. Die
Protokolle enthalten IDs und Fehlerarten, nie Namen, Beträge oder
Beschreibungen.

Es gelten die [API-Bedingungen von Splitwise](https://dev.splitwise.com):
persönliche, nicht kommerzielle Nutzung, mit Ratenbegrenzungen, die Splitwise
ändern kann.

## Fehlerbehebung

- **„Splitwise lehnt den API-Schlüssel ab“**: erzeuge auf der Seite deiner App
  einen neuen Schlüssel und füge ihn erneut ein.
- **„Splitwise bittet um weniger Anfragen“**: Ratenbegrenzung erreicht; die
  nächste Abfrage versucht es erneut. Wähle ein längeres Intervall, wenn es
  sich wiederholt.
- **Ein Saldo bleibt bei 0**: er ist in einer anderen als der eingestellten
  Währung.
- **Eine Gruppe fehlt**: prüfe **Verfolgte Gruppen** (Namen werden ohne
  Groß- und Kleinschreibung verglichen).
- **„Splitwise hat die Ausgabe nicht bestätigt“**: sieh in Splitwise nach, ob
  sie existiert, bevor du die Szene erneut startest.

Für mehr Details setze `LOG_LEVEL=debug` und lies die Protokolle der
Integration.

## Grenzen

- Eine Währung auf einmal: keine Umrechnung der Salden in anderen Währungen.
- Eine neue Ausgabe wird bei der nächsten Abfrage gesehen (standardmäßig
  höchstens 15 Minuten). Ändern sich zwischen zwei Abfragen mehr als 50
  Ausgaben, lösen die ältesten nichts aus.
- Die Szenenaktion teilt nur zu gleichen Teilen, von dir bezahlt, unter allen
  Mitgliedern einer Gruppe.
- Ohne Splitwise-Konto entwickelt und getestet, nach der API-Dokumentation.
