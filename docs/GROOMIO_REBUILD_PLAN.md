# Groomio rebuild plan

The Customer and Business apps are being rebuilt to match the approved UpNext prototype
(screens, flows and interactions) under the **Groomio** brand, with every action backed by
Supabase. [Final.md](Final.md) is the backend and business-rule specification.

Decisions (1 December 2026): brand name Groomio with the tagline "Convenience Redefined.";
hosted development data is reset for a clean v2 schema; appointments and QR join stay, restyled;
private haircut collections become favourite catalogue styles plus the customer's own photo;
delivery is one reviewed PR per phase. AI features stay clearly marked unavailable until a
provider is configured ([Final.md §21, §36](Final.md)).

## Phase 1: brand, design system and catalogue assets

- [x] App icon, Android adaptive icon, favicon, white mark and transparent wordmark generated
  from `logos/` by `npm run assets --workspace=@bookmyturn/customer`.
- [x] Groomio name in both app configs, permission prompts and visible screen text.
- [x] Prototype design tokens in the shared theme: teal `#069494`, dark teal `#047575`,
  light teal `#DDF3F1`, steel `#607D8B`, background `#F7FAFA`, text `#24343A`; Sora headings,
  Manrope body; the prototype's radii, borders and shadows.
- [x] Component kit (`apps/customer/src/components/kit.tsx`): buttons (primary, ghost, soft,
  danger; small and block), cards, pills, dots, chips, segmented control, fields with focus
  ring, notes, gradient, progress bar, switch, skeleton, avatar, brand mark, wordmark, bottom
  sheet and toast.
- [x] Hairstyle catalogue seed: 9 categories, 99 styles, 281 angle photos and 99 thumbnails in
  `supabase/seed/hairstyles/` (`catalogue.json` plus `images/`).

## Phase 2: v2 schema and Customer app

- [x] v2 schema replacing v1 (reset migration, then core, queue engine and customer API); details in
  [supabase/README.md](../supabase/README.md).
- [x] Queue engine: UN tokens per branch per day, hashed private queue keys, six-digit arrival
  codes stored only as hashes, 20-minute server deadline, branch verification lockout, expire or
  move-back late policy, price proposal and agreement, idempotent completion with one sale and one
  commission record, walk-ins, absence and reinstatement.
- [x] Seeds: hairstyle catalogue (9 categories, 99 styles, 281 angles) and the prototype's sample
  salons marked `is_demo`; an image upload script that needs the service-role key.
- [x] SQL test suite (`supabase/tests/groomio_customer.sql`) in CI on PostgreSQL 17.
- [x] Customer screens rebuilt to the prototype: welcome (guest, log in, create account, forgot
  password with a 6-digit code, reopen a queue with token and key), Home (greeting, search, Open now
  / Shortest queue / Top rated, active ticket card, selected style), salon profile, six-step join,
  My queue (countdown, token ticket, private code, verified arrival, turn banner, price
  agreement, progress ring, lane, steps, bill, hairstyle, private key, expiry/absent/cancelled,
  rejoin, review, leave), Styles catalogue with favourites and angle gallery, style detail, Visits,
  Profile, notifications, appointments and QR scanning, which opens the salon page only.
- [x] Browser tests rewritten for v2 (23 tests in Edge).
- [x] Applied to the hosted development project with both seeds (1 December 2026).
  `npm run check:supabase` passes.
- [x] Hairstyle images uploaded (380 files: angle images and thumbnails).
- [ ] Deferred: reset-code email template. Hosted Supabase only allows template edits after custom
  SMTP is set up (Gmail for now, Resend once Groomio has a domain). Until then the default reset
  email sends a link, so password reset by code does not work on hosted. Sign-up and sign-in work.

Not in the prototype, kept by decision: appointments (request, list, cancel) and QR scanning.
Changed from the prototype: sign-in uses an email address, because mobile-number accounts need an
SMS provider, which is not configured yet.

## Phase 3: Business app queue, roles and barber flow

- [x] Staff API `groomio_staff(action, data)` with every role and branch check on the server
  ([supabase/README.md](../supabase/README.md)); SQL tests in `supabase/tests/groomio_staff.sql`.
- [x] Staff accounts: the owner adds a staff member with their email; signing in with that confirmed
  email links the account. Demo Royal Salon staff have `firstname.area@royalsalon.example` emails.
- [x] Business sign-in, forgot password with a 6-digit code, and a screen for accounts that are not on
  any staff list.
- [x] Role tabs from the prototype: owner (Dashboard, Queue, Branches, Staff, Services), manager (Branch
  overview, Queue, Barbers, Assist), receptionist (Queue, Barbers, Assist), barber (My queue, Now serving).
- [x] Queue management with status and branch filters, arrival verification with the five-attempt branch
  lockout, walk-ins (named or anonymous), barber assignment, absent, cancel, reinstate with a new code.
- [x] Barber personal dashboard (remote and in-salon lists, breaks, shifts) and Now serving: hairstyle
  gallery, customer photo and instructions, price proposal or in-person agreement, revised prices with a
  reason, completion with amount collected and payment method, cancel or return to the queue.
- [x] Barber availability by managers, customer assistance search with queue alert resend, owner branch
  selector, branch editing, new branches pending approval, staff add/edit/remove/transfer, services and
  per-branch starting prices.
- [x] Live updates: the board refreshes every 5 seconds and after every action.
- [x] Browser tests rewritten for the Business app (20 tests in Edge); the v1 cross-app tests are replaced
  by the SQL test that joins as a customer and serves as staff.

Deferred to Phase 4 (prototype tabs not shown yet): Expenses, Finance, Performance, My performance and
Reports, plus the dashboard's money summary. Deferred to Phase 5: Hairstyles, AI Assistant, admin and
salon registration.

## Phase 4: finance

Dashboard, sales, expenses with default and custom categories, assets and liabilities, profit,
commission records, performance, reports and exports.

## Phase 5: administration and extras

Platform admin, salon registration wizard and approval, hairstyle library management, AI Business
Assistant and AI Hairstyle Studio screens (marked unavailable without a provider), printable QR codes.
