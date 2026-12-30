# Requirement verification

Run against an isolated assignment database. Tests add records and never reset tables.

| Requirement | Automated coverage | Local result |
| --- | --- | --- |
| Database tables and relations | Prisma validate, migrate status, PostgreSQL constraints and seed | Passed |
| Accounts, role selection, JWT and bans | api.mjs exercises three roles, invalid login, escalation and denied access | Passed |
| Profiles, categories, services and search | api.mjs creates and edits records, tests search filters and invalid ranges | Passed |
| Scheduling and booking | Two simultaneous booking attempts, invalid ownership, overlapping slots and past times | Passed |
| Booking state | Request, decline, rebook, accept, cancel and reject early progression | Passed |
| Stripe | Missing credentials, invalid confirmations and unacceptable bookings | Passed negative paths |
| Genuine decline, success and repeated verification | api.mjs uses the Stripe SDK only when a test key is configured | Passed with Stripe test methods |
| Work completion and rating | Reject premature and invalid reviews. Complete a paid job and reject a duplicate review after successful Stripe verification | Passed including completed jobs and duplicate rejection |
| API documentation | postman.mjs parses all saved response examples and replays folders 01–06 against localhost | 30 requests passed |
| Deployment | Both migrations, seed, and a database-backed health check on Render | Passed on the free Render service, including the full 121-check HTTP suite |

The local and Render sandbox suites each passed 121 HTTP checks, including concurrent cancellation and invalid search input. The deployed run included admin login, test-card decline, successful payment, repeat verification, paid and pending cancellation, work completion, and review creation. A separate null-character search regression returned HTTP 500 on the deployment and HTTP 400 after local validation was updated. Recheck it on the next release. Run `node tests/reviews.cjs` after building to test historical completed-job fixtures, review ownership, fractional and invalid ratings, aggregate filtering and duplicate handling in a transaction that rolls back. It never inserts payment records.

Run `npm test` with the API already listening. The default is localhost. For an authorized isolated deployment, set TEST_URL to its trusted HTTPS origin and supply that environment's own test credentials. The HTTP suite uses real requests and unique accounts. Without a Stripe sandbox key, it expects HTTP 503 on an accepted booking and reports the skipped scenarios.

The Postman replay uses Node fetch and the exported request definitions. It does not run the Postman desktop application or the Stripe payment step. The last collection folder contains mutually exclusive actions.

The local release checks also include `npm run typecheck`, `npm run build`, `npm audit` and `npm audit --omit=dev`. Both audit modes still report high findings in the Prisma dependency tree.
