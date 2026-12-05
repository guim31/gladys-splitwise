# Splitwise

Vos soldes [Splitwise](https://www.splitwise.com) dans Gladys Assistant : ce
que vous devez, ce qu'on vous doit, le solde avec chaque ami et dans chaque
groupe, la dernière dépense, des déclencheurs de scène sur les nouvelles
dépenses et les remboursements reçus, et une action de scène qui ajoute une
dépense partagée à parts égales dans un groupe.

Développée sans compte Splitwise : vos retours sont bienvenus. L'intégration a
été testée contre un faux Splitwise qui suit la documentation officielle de
l'API, pas contre le vrai service. Non affiliée à Splitwise.

## Ce que vous obtenez

- Un appareil **Splitwise** pour votre compte : vous devez, on vous doit,
  solde total, dernière dépense (description et montant) et son montant seul.
- Un appareil par **ami** : le solde avec cet ami (positif : l'ami vous doit,
  négatif : vous lui devez).
- Un appareil par **groupe** suivi : votre solde dans ce groupe.
- Un **widget** de tableau de bord avec les totaux, la dernière dépense et les
  amis et groupes ajoutés.
- Deux **déclencheurs de scène** : nouvelle dépense, remboursement reçu.
- Deux **actions de scène** : ajouter une dépense (désactivée tant que vous ne
  l'activez pas), lire les soldes en une phrase.

## Prérequis

- Gladys Assistant 5.1.0 ou plus récent.
- Un compte Splitwise, et Gladys capable de joindre `secure.splitwise.com` sur
  Internet (service cloud : rien ne tourne sur votre réseau local).

## Configuration

### Créer une clé d'API

1. Connectez-vous sur
   [secure.splitwise.com/apps](https://secure.splitwise.com/apps) et cliquez
   sur **Register your application**.
2. Donnez-lui un nom, une description et une adresse au choix (par exemple
   `https://gladysassistant.com`) : vous seul l'utilisez.
3. Sur la page de l'application, générez la **clé d'API** (API key) et
   copiez-la.

La clé donne accès à tout votre compte Splitwise : gardez-la comme un mot de
passe. En cas de fuite, générez-en une nouvelle sur la même page ; l'ancienne
cesse de fonctionner.

### Réglages

- **Clé d'API** : la clé de l'étape ci-dessus.
- **Groupes suivis** : noms ou identifiants des groupes à suivre, séparés par
  des virgules (par exemple `Coloc, 12345`). Vide : tous les groupes.
- **Devise** : le code à trois lettres des montants affichés et des dépenses
  ajoutées (`EUR`, `USD`, `CHF`…). Vide : la devise par défaut de votre compte
  Splitwise. Un solde dans une autre devise n'est pas converti : il est laissé
  de côté (voir Limites).
- **Fréquence de mise à jour** : 15, 30 ou 60 minutes.
- **Langue des textes** : noms des fonctionnalités (fixés à l'ajout d'un
  appareil) et textes envoyés aux scènes.
- **Autoriser les scènes à ajouter des dépenses** : désactivé par défaut (voir
  Actions de scène).
- **Dépenses par 24 heures, au plus** et **Montant maximal d'une dépense** :
  les limites de l'action de scène.

Enregistrez, cliquez sur **Tester la connexion**, puis ajoutez les appareils
voulus depuis l'onglet **Découverte**.

## Appareils

| Appareil  | Fonctionnalité                 | Sens                                                |
| --------- | ------------------------------ | --------------------------------------------------- |
| Splitwise | Vous devez                     | Somme de ce que vous devez à vos amis               |
| Splitwise | On vous doit                   | Somme de ce que vos amis vous doivent               |
| Splitwise | Solde total                    | On vous doit moins vous devez                       |
| Splitwise | Dernière dépense               | Description et montant de la dernière dépense       |
| Splitwise | Montant de la dernière dépense | Son montant, quand il est dans la devise configurée |
| Ami       | Solde                          | Positif : l'ami vous doit                           |
| Groupe    | Solde                          | Positif : le groupe vous doit                       |

Les totaux sont comptés sur vos amis, comme le fait Splitwise : tous les
groupes y sont. Le groupe 0 de Splitwise (dépenses hors groupe) n'est pas un
appareil ; ces soldes sont dans les amis.

## Widget du tableau de bord

**Soldes Splitwise** affiche ce que vous devez et ce qu'on vous doit, la
dernière dépense, et les amis et groupes ajoutés (huit lignes au plus, les plus
gros soldes d'abord) : en vert quand on vous doit, en rouge quand vous devez.
Chaque bloc peut être masqué dans les réglages du widget. Les noms sont ceux
donnés dans Gladys.

## Déclencheurs de scène

- **Splitwise : nouvelle dépense** : une dépense qui vous concerne a été
  ajoutée dans un groupe suivi ou entre amis. Filtres : le groupe ou l'ami, et
  qui l'a ajoutée (vous ou quelqu'un d'autre). Variables : description,
  montant, votre part, devise, payée par, groupe, et une phrase toute prête.
- **Splitwise : remboursement reçu** : un ami a enregistré un remboursement en
  votre faveur (« régler »). Filtre : l'ami. Variables : nom, montant, devise,
  et une phrase.

La première lecture sert de point de départ : ce qui existait avant ne
déclenche rien. Chaque dépense déclenche une seule fois, même après un
redémarrage. Les dépenses ajoutées par l'action de scène ci-dessous ne
déclenchent rien : une scène ne peut pas boucler dessus.

## Actions de scène

- **Splitwise : lire les soldes** : ce que vous devez et ce qu'on vous doit,
  puis chaque ami et groupe ajouté, en une phrase à envoyer ou à lire à voix
  haute. Sorties : la phrase, vous devez, on vous doit, solde total.
- **Splitwise : ajouter une dépense** : une dépense payée par vous, partagée à
  parts égales entre tous les membres du groupe choisi, dans la devise
  configurée. Champs : le groupe, le montant (`12,50` ou `12.50`) et une
  description. Sorties : une phrase, l'identifiant Splitwise de la dépense, le
  montant.

### Ajouter une dépense en sécurité

Cette action écrit dans votre compte Splitwise, et vos amis voient la
dépense. Donc :

- elle est **désactivée** tant que vous ne l'activez pas dans la
  configuration ;
- elle refuse un montant au-dessus du montant maximal configuré, et plus de
  dépenses que le nombre configuré sur 24 heures (glissantes, gardées après un
  redémarrage) ;
- la même dépense envoyée deux fois en deux minutes ne part qu'une fois, et
  elle est refusée pendant 24 heures tant qu'une précédente n'est pas confirmée ;
- quand Splitwise ne confirme pas la dépense (délai dépassé, connexion coupée,
  erreur du serveur), elle n'est **jamais renvoyée** : l'action échoue et vous
  invite à vérifier dans Splitwise. Elle compte dans la limite de 24 heures.

Chaque refus s'affiche en rouge dans les journaux de la scène, avec sa raison.

## Exemples de scènes

- Le premier du mois à 9 h, ajouter le loyer de la colocation : action
  **ajouter une dépense** dans le groupe, puis envoyer sa phrase par message.
- Quand **nouvelle dépense** se déclenche avec « quelqu'un d'autre », envoyer
  la phrase sur votre téléphone.
- Quand **remboursement reçu** se déclenche, dire la phrase sur une enceinte.
- Chaque dimanche soir, **lire les soldes** et les envoyer par message.

## Confidentialité et données

L'intégration n'appelle que l'API officielle,
`https://secure.splitwise.com/api/v3.0`, avec votre clé d'API :
`get_current_user`, `get_friends`, `get_groups`, `get_expenses` à chaque
lecture, et `create_expense` seulement quand l'action de scène s'exécute.
Gladys garde la clé ; elle n'est jamais écrite dans les journaux.

Sous `/data` (le volume de l'intégration), elle garde : les identifiants des
dépenses déjà vues, la description et le montant de la dernière dépense, et
les dépenses ajoutées par l'action de scène dans les dernières 24 heures. Les
journaux contiennent des identifiants et des types d'erreur, jamais de noms,
de montants ni de descriptions.

Les [conditions de l'API Splitwise](https://dev.splitwise.com) s'appliquent :
usage personnel, non commercial, avec des limites de débit que Splitwise peut
changer.

## Dépannage

- **« Splitwise refuse la clé d'API »** : générez une nouvelle clé sur la page
  de votre application et collez-la de nouveau.
- **« Splitwise demande de ralentir »** : limite de débit atteinte ; la
  prochaine lecture réessaie. Choisissez une fréquence plus longue si cela se
  répète.
- **Un solde reste à 0** : il est dans une autre devise que celle configurée.
- **Un groupe manque** : vérifiez **Groupes suivis** (les noms sont comparés
  sans tenir compte des majuscules).
- **« Splitwise n'a pas confirmé la dépense »** : regardez dans Splitwise si
  elle existe avant de relancer la scène.

Pour plus de détail, réglez `LOG_LEVEL=debug` et lisez les journaux de
l'intégration.

## Limites

- Une devise à la fois : pas de conversion des soldes dans d'autres devises.
- Une nouvelle dépense est vue à la lecture suivante (15 minutes au plus par
  défaut). Quand plus de 50 dépenses changent entre deux lectures, les plus
  anciennes ne déclenchent rien.
- L'action de scène ne partage qu'à parts égales, payé par vous, entre tous
  les membres d'un groupe.
- Développée et testée sans compte Splitwise, d'après la documentation de
  l'API.
