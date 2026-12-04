# Groomio database (v2)

The v2 schema replaces BookMyTurn v1 (development data reset approved on 1 December 2026).
The v1 migrations and tests are in git history before commit `936791c`.
The business rules come from [docs/Final.md](../docs/Final.md).

## Layout

| Migration | What it does |
| --- | --- |
| `20261201090000_groomio_v2_reset.sql` | Removes every v1 object: tables, functions, views, the `bookmyturn_private` schema, the auth trigger and the storage policies. Auth users are kept. Old storage buckets are kept, because hosted Storage does not allow deleting objects from SQL. Every statement is conditional, so it also runs on an empty database. |
| `20261201090100_groomio_core.sql` | The `groomio_private` schema: businesses, branches, services and per-branch starting prices (with price history), staff roles, hairstyle catalogue, favourites, queue entries and events, verification attempts, reviews, notifications, sales, commission records and appointments. It also creates the public `hairstyles` and `branch-media` buckets. |
| `20261201090200_groomio_queue_engine.sql` | Private functions that own every queue status transition. |
| `20261201090300_groomio_customer_api.sql` | The public functions the Customer app calls. |
| `20261202090000_groomio_staff_api.sql` | `groomio_staff`, the one function the Business app calls, with role and branch checks. |

### Access model

- **Tables:** client roles cannot reach the tables at all. They live in `groomio_private`, which the Data API does not expose. RLS is on everywhere with no policies, as a second barrier.
- **Public reads:** `groomio_salons()`, `groomio_salon(slug)` and `groomio_hairstyles()` return no customer data.
- **Customer actions:** everything else goes through `groomio_customer(action, data)`. A queue entry opens only for its signed-in owner, or with its private queue key. The public `UN` token alone opens nothing.
- **Staff actions:** `groomio_staff(action, data)` needs a signed-in account with an active staff record. Signed-out callers cannot execute it.

### Staff roles (Final.md §4)

| Role | Can do |
| --- | --- |
| Owner | Everything in their own business, across all branches: queue, setup (branches, staff, transfers, services, starting prices) and dashboards. |
| Manager | Their branch only: queue, arrivals, walk-ins, assignment, cancellation, absent, barber availability, branch overview. |
| Receptionist | Their branch only: queue, arrivals, walk-ins, assignment, cancellation, absent. |
| Barber | Their branch only: their own and unassigned customers, walk-ins, arrivals, absent, starting and completing their own service, their own availability. |

Staff accounts link by email. The owner adds a staff member with an email address; when someone signed in with that confirmed email first opens the Business app, the record is linked to their account. Turn on email confirmation before launch, so an address cannot be claimed by someone who does not own it.

### Queue rules (Final.md §10–§15)

- **Tokens:** `UN001`, `UN002` and so on, sequential per branch per service day (Asia/Colombo). They are unique in the database.
- **Private queue key:** 6 characters. Only its SHA-256 hash is stored.
- **Arrival code:** 6 digits (leading zeros kept), derived from a server secret and stored only as a salted hash. It is unique among a branch's live codes and spent on verification, expiry or cancellation.
- **Verification:** five wrong codes lock the branch for 5 minutes. Every attempt is audited in `verify_attempts`.
- **Arrival deadline:** 20 minutes by default, enforced on the server at the start of every API call. Late arrivals follow the branch policy: expire, or move to the back once. Expired records are kept.
- **Completion:** the price must be agreed first. Completion writes exactly one sale and one commission record per entry, so a repeated request changes nothing.
- **Walk-ins:** start as `waiting`, already present, with no code.

## Seed data

```sh
node supabase/seed/build-seed.mjs   # regenerates hairstyles.sql and demo-salons.sql
```

- **`hairstyles.sql`:** 9 categories, 99 styles and 281 angle images, from `seed/hairstyles/catalogue.json`.
- **`demo-salons.sql`:** the approved prototype's 6 sample businesses, 11 branches, staff and starting prices. Every business is marked `is_demo` so it can be removed before launch. Royal Salon's staff have demo sign-in emails, for example `owner@royalsalon.example` and `rizwan.akurana@royalsalon.example`.

Both files are safe to run again. Image files are uploaded separately. This needs the service-role key from the dashboard. Keep it out of the repository and out of the app:

```sh
SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node supabase/seed/upload-hairstyles.mjs
```

## Password reset email

The app resets passwords with a 6-digit code (Final.md §3.3). `config.toml` sets a 10-minute code and points the recovery email at `templates/recovery.html`, which includes `{{ .Token }}`. On the hosted project, apply it with `supabase config push`, or paste the template into Dashboard → Authentication → Email Templates → Reset Password.

## Tests

CI applies `tests/bootstrap-ci.sql`, every migration in order, and both seeds, then runs `tests/groomio_*.sql` on PostgreSQL 17. `groomio_staff.sql` covers staff linking, role and branch limits, verification lockout, walk-ins, assignment, the barber service flow, availability, transfers, branch and service setup, and isolation between businesses. To run the same steps locally with Docker:

```sh
docker run -d --name groomio-pg -e POSTGRES_DB=bookmyturn_test -e POSTGRES_PASSWORD=local -p 55432:5432 postgres:17
# then pipe bootstrap-ci.sql, migrations/*.sql, seed/*.sql and tests/groomio_*.sql into psql in that order
```

`groomio_customer.sql` covers:
- Private schema and function denial for `anon` and `authenticated`.
- Public listings without private data.
- Tokens, keys, codes and deadlines.
- Key-only access and the reopen lockout.
- Verification limits, replay and branch lockout.
- Expiry and move-back.
- One active queue per account, and price agreement.
- Idempotent completion with a single sale and commission.
- Reviews, visits, favourites and profiles isolated per customer.
- Walk-ins, absence, reinstatement and returning a customer to the queue.
- Appointment slots, requests and cancellation.

After applying to the hosted project, run the read-only probe with `npm run check:supabase`.
