# Splitwise for Gladys Assistant

An external integration for [Gladys Assistant](https://gladysassistant.com) that brings your
[Splitwise](https://www.splitwise.com) balances into Gladys, and adds an expense from a scene.

> Developed without a Splitwise account: feedback welcome. It was tested against a fake Splitwise
> built from the official API documentation, not against the real service.

## What it does

- **Devices**: your account (you owe, you are owed, total balance, last expense and its cost), one
  device per friend (balance with that friend) and one per group followed (your balance in it). Every
  amount is in one currency, the default currency of your account or the one you choose.
- **Dashboard widget**: the totals, the last expense, and the friends and groups added, green when
  you are owed and red when you owe.
- **Scene triggers**: a new expense involving you (filter on the group or friend, and on who added
  it), a payment received from a friend.
- **Scene actions**: read the balances as a sentence; add an expense paid by you, split equally in a
  group. Adding expenses is off by default, capped per expense and per 24 hours, and an expense that
  Splitwise did not confirm is never sent again.

It reads the official API v3.0 (`https://secure.splitwise.com/api/v3.0`) with a personal API key,
every 15 minutes by default (cloud transport).

## Requirements

- Gladys Assistant 5.1.0 or later.
- A Splitwise account, and an API key from an app registered on
  [secure.splitwise.com/apps](https://secure.splitwise.com/apps).

## Installation

In Gladys, open **Integrations → Install from GitHub** and enter the address of this repository:

```
https://github.com/guim31/gladys-splitwise
```

Then paste the API key in the configuration, click **Test the connection**, and add the friends and
groups you want from the **Discover** tab. The full guide is in [docs/en.md](docs/en.md) (also in
[French](docs/fr.md), [German](docs/de.md) and [Spanish](docs/es.md)).

## Limits

- One currency at a time: balances in other currencies are not converted.
- A new expense is seen at the next reading (15 minutes by default).
- The scene action only splits equally, paid by you, between all the members of a group.
- The Splitwise API terms apply: personal, non-commercial use, with rate limits.

## Development

```bash
npm install
npm test
npm run lint
npm run format:check
npx github:GladysAssistant/integration-store .
```

The tests run against the fake Gladys of the SDK and an in-memory Splitwise
(`test/helpers/world.js`); nothing touches the network. See [CLAUDE.md](CLAUDE.md) for the
architecture and the rules of the repository.

## Credits

- [Splitwise API documentation](https://dev.splitwise.com)
  ([splitwise/api-docs](https://github.com/splitwise/api-docs)): the shape of the answers used for
  the test fixtures, which are invented and anonymized.
- Built from the official
  [integration template](https://github.com/GladysAssistant/integration-template-js) and the
  [Gladys integration SDK](https://github.com/GladysAssistant/integration-sdk-js).
- The Splitwise name and logo belong to Splitwise, Inc.; the cover uses the official logo of the
  [Splitwise press kit](https://www.splitwise.com/press).

Not affiliated with Splitwise, Inc.

## License

[Apache-2.0](LICENSE)
