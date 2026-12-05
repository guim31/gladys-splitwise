# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

The integration talks to one service only, the Splitwise API
(`https://secure.splitwise.com/api/v3.0`), with the personal API key you give
it. Gladys stores that key in its configuration; the integration never writes
it to the logs or to disk. It writes to your Splitwise account only through the
"add an expense" scene action, which is off by default.

Under `/data` (its only writable volume) it keeps the ids of the expenses
already seen, the description and cost of the last expense, and the expenses
its scene action added in the last 24 hours. The logs hold ids and error kinds,
never names, amounts or descriptions.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
and Splitwise, its apps and its API.
