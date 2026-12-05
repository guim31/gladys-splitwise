# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-05

### Added

- Your Splitwise balances in Gladys, read every 15, 30 or 60 minutes with a
  personal API key: an account device (you owe, you are owed, total balance,
  last expense and its cost), one device per friend and one per group
  followed, in the currency of your choice.
- A dashboard widget with the totals, the last expense, and the friends and
  groups added; each block can be hidden.
- Scene triggers: a new expense involving you, a payment received.
- Scene actions: read the balances as a sentence, and add an expense split
  equally in a group — off by default, capped per expense and per 24 hours,
  never sent twice when Splitwise did not confirm it.
- A connection test in the configuration.
- Texts and documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-splitwise/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-splitwise/releases/tag/v1.0.0
