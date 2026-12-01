# Groomio rebuild plan

The Customer and Business apps are being rebuilt to match the approved UpNext prototype
(screens, flows and interactions) under the **Groomio** brand, with every action backed by
Supabase. [Final.md](Final.md) is the backend and business-rule specification.

Decisions (1 December 2026): brand name Groomio with the tagline "Convenience Redefined.";
hosted development data is reset for a clean v2 schema; appointments and QR join stay, restyled;
private haircut collections become favourite catalogue styles plus the customer's own photo;
delivery is one reviewed PR per phase. AI features stay clearly marked unavailable until a
provider is configured ([Final.md §21, §36](Final.md)).

## Phase 1: brand, design system and catalogue assets (this PR)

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

Schema: businesses, branches (hours, coordinates, photos, status, arrival window), services and
per-branch starting prices, staff with owner/manager/receptionist/barber roles, queue entries
with public token, private key, hashed six-digit arrival code, deadline, status history and price
records, reviews, notifications, favourite styles, hairstyle catalogue tables and a public
storage bucket. Guest access uses a device-held private key, never the public token alone.

Customer screens: sign in (guest, log in, create account, forgot password, reopen queue),
Explore (greeting, search, Open now / Shortest queue / Top rated filters, salon list, active
ticket card), salon profile, six-step join, live queue (countdown, token, arrival code, ring,
lane, steps, price agreement, expiry and rejoin, review), hairstyle catalogue and detail,
favourites, visit history, notifications, profile, appointments and QR.

## Phase 3: Business app queue, roles and barber flow

Role sign-in, owner/manager/receptionist/barber tabs, queue management with filters, arrival
verification with lockout, walk-ins, assignment, absent/cancel/reinstate, barber My queue,
Now serving with price proposal and completion, availability, staff transfers.

## Phase 4: finance

Dashboard, sales, expenses with default and custom categories, assets and liabilities, profit,
commission records, performance, reports and exports.

## Phase 5: administration and extras

Platform admin, salon registration wizard and approval, hairstyle library management, AI Business
Assistant and AI Hairstyle Studio screens (marked unavailable without a provider), printable QR codes.
