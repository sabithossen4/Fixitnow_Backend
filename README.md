# FixItNow Backend

FixItNow is a REST API for booking home services. Customers choose a technician and a time slot, technicians manage availability and jobs, and administrators moderate users and service categories.

[Live backend](https://fixitnow-backend-35hi.onrender.com) · [Database health](https://fixitnow-backend-35hi.onrender.com/api/v1/health) · [Render environment](postman/Render.postman_environment.json)

[Repository](https://github.com/sabithossen4/Fixitnow_Backend) · [Postman collection](postman/FixItNow.postman_collection.json) · [Local environment](postman/Local.postman_environment.json) · [Verification checklist](tests/README.md)

**Base URLs**  Use `http://localhost:5000/api/v1` locally. The deployed API uses `https://fixitnow-backend-35hi.onrender.com/api/v1`. Check `GET /api/v1/health` before using a new deployment.

## Run locally

The project uses Node.js, Express 5, strict TypeScript, PostgreSQL, Prisma 7 with the pg adapter, Zod, bcrypt, JWT and Stripe. The local build was tested with Node 26.13.1 and PostgreSQL 19. Use a dedicated database whose owner can enable the PostgreSQL `btree_gist` extension.

1. Install dependencies with `npm ci --include=dev --ignore-scripts`.
2. Copy `.env.example` to `.env` only on a fresh checkout. Keep local values private.
3. Configure the environment below.
4. Run the following from the repository root.

```sh
npm run generate
npm run migrate
npm run seed
npm run typecheck
npm run build
npm start
```

Use `npm run dev` for source watching. The migration script runs `prisma migrate deploy --config prisma7.config.ts` against the configured database. It applies committed SQL in order without a shadow database. The seed creates an administrator and four categories. It rejects conflicting accounts and preserves existing credentials.

| Variable | Purpose |
| --- | --- |
| NODE_ENV | development, test or production |
| PORT | HTTP port, defaults to 5000 |
| DATABASE_URL | Private PostgreSQL connection URL with encoded credentials |
| JWT_SECRET | Random signing secret of at least 32 characters |
| ADMIN_EMAIL | Evaluator login `sabithossen.dev@gmail.com` (password supplied privately) |
| ADMIN_PASSWORD | Unique 16–64 character password for the seed |
| STRIPE_SECRET_KEY | Stripe sandbox secret starting with sk_test_. Required for payments |

Share evaluator credentials privately. Never publish a populated environment, JWT, Stripe key or payment client secret.

## API guide

Import the collection and either environment from `postman/`. Select **FixItNow local** or **FixItNow Render**, set the three private passwords and unique registration emails, and check the base URL. Login requests save separate two-hour bearer tokens. Requests capture resource IDs automatically. Use new email addresses when repeating registration. The slot request generates a future UTC range.

Run folders 01–06 in order. Complete payment in folder 07 before starting folder 08. Folder 09 contains alternative actions for independent scenarios. Decline a fresh request, or cancel a booking before work starts. The collection includes illustrative response excerpts.

All paths below use `/api/v1` except the root. Send JSON request bodies. Protected routes require `Authorization: Bearer <token>`.

| Access | Methods and paths |
| --- | --- |
| Public | GET / (root), GET /health, POST /auth/register, POST /auth/login |
| Signed in | GET /auth/me |
| Discovery | GET /categories, GET /services, GET /technicians, GET /technicians/:id |
| Customer | PATCH /users/me, POST /bookings, GET /bookings, GET /bookings/:id, PATCH /bookings/:id/cancel |
| Customer payments | POST /payments/create, POST /payments/confirm, GET /payments, GET /payments/:id |
| Customer feedback | POST /reviews |
| Technician profile | GET and PUT /technician/profile |
| Technician services | GET and POST /technician/services, PATCH /technician/services/:id |
| Technician schedule | GET and PUT /technician/availability |
| Technician jobs | GET /technician/bookings, PATCH /technician/bookings/:id |
| Administrator | GET /admin/users, PATCH /admin/users/:id, GET /admin/bookings |
| Category moderation | GET and POST /admin/categories, PATCH /admin/categories/:id |

Registration accepts CUSTOMER or TECHNICIAN. The server checks the current role and ban status on every protected request. Search services and technicians with `q`, `type`, `location`, `minPrice`, `maxPrice` and minimum average `rating` from 0 to 5. Use `isActive: false` to withdraw a service or category.

```http
GET /api/v1/services?location=Dhaka&type=Plumbing&minPrice=100&maxPrice=900&rating=0
```

Errors use HTTP 400 for invalid input, 401 for missing or invalid credentials, 403 for access restrictions, 404 for missing resources, 409 for conflicts, 413 for large request bodies, 415 for unsupported encodings and 5xx for server or gateway failures.

```json
{"success":false,"message":"Invalid booking transition","errorDetails":{}}
```

## Booking and payment rules

The eight application tables are users, technician_profiles, categories, services, availability_slots, bookings, payments and reviews. A booking ties a customer to a technician, service and future slot. The API snapshots the service price and claims the slot in one transaction. PostgreSQL excludes overlapping technician slots and enforces a single active booking per slot.

```text
REQUESTED -> ACCEPTED -> PAID -> IN_PROGRESS -> COMPLETED
REQUESTED -> DECLINED
REQUESTED / ACCEPTED / PAID -> CANCELLED
```

A cancellation or decline releases the slot. A paid cancellation preserves the payment history. Automatic refunds are outside this API. A customer can submit one rating from 1 to 5 per completed booking.

### Stripe sandbox

1. Configure a Stripe test secret in the server environment and restart. Use a sandbox supporting BDT card payments.
2. Send the accepted booking ID to `POST /payments/create`. The API derives the amount from the booking and returns a payment and a client secret.
3. Confirm the PaymentIntent through Stripe in test mode. The automated test uses Stripe's test payment methods directly. Never submit card details to this API.
4. Send the local payment ID to `POST /payments/confirm`. The server retrieves the intent from Stripe, checks customer and booking metadata, currency, amount and received funds, then records the result under a database lock. Only verified success advances an accepted booking to PAID. Repeating verification returns the completed record.

This is a client-triggered verification flow. Check payment status after confirmation. The server never trusts a client-supplied success flag.

## Testing and deployment

With the server running, use `npm test` and `node tests/postman.mjs` on a dedicated test instance. They create persistent test data. After a production build, `node tests/reviews.cjs` runs a local transaction-scoped review and rating test that rolls back its fixtures. See the [test matrix](tests/README.md) for coverage and exclusions.

The [Render blueprint](render.yaml) describes a free web service and a private free PostgreSQL database. Review availability and expiration before launch. Connect the complete main branch, enter a dedicated ADMIN_PASSWORD and Stripe test secret in Render, and confirm the resource summary is free. Render generates JWT_SECRET and supplies the internal database URL. The build generates Prisma Client and compiles TypeScript. Startup applies migrations and runs the idempotent seed. Verify `/api/v1/health`, admin login, all role flows and test payments before sharing the live URL.

The local and deployed Stripe sandbox suites verified both a declined card and a successful card, repeat verification, payment history, cancellation and a completed review. Tests use sandbox funds only. The dependency audit still reports four high findings. The submission package also needs the evaluator credentials through a private channel and a separate 3–5 minute walkthrough video.
