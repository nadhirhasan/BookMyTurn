-- Groomio v2, step 1: remove the BookMyTurn v1 schema.
-- Approved on 1 December 2026: hosted development data is reset for a clean v2 schema.
-- Every statement is conditional, so this also runs on an empty database (CI).
-- Auth users are kept. Old storage buckets are kept because hosted Storage does not
-- allow deleting objects from SQL; only their v1 policies are removed.

drop trigger if exists bookmyturn_create_customer_profile on auth.users;

drop policy if exists barber_avatar_read on storage.objects;
drop policy if exists barber_avatar_insert on storage.objects;
drop policy if exists barber_avatar_delete on storage.objects;
drop policy if exists salon_media_read on storage.objects;
drop policy if exists salon_media_insert on storage.objects;
drop policy if exists salon_media_delete on storage.objects;
drop policy if exists manager_avatar_read on storage.objects;
drop policy if exists manager_avatar_insert on storage.objects;
drop policy if exists manager_avatar_delete on storage.objects;
drop policy if exists haircut_photo_read on storage.objects;
drop policy if exists haircut_photo_insert on storage.objects;
drop policy if exists haircut_photo_delete on storage.objects;

drop function if exists public.barber_command cascade;
drop function if exists public.barber_context cascade;
drop function if exists public.barber_invitation cascade;
drop function if exists public.barber_state cascade;
drop function if exists public.barber_team cascade;
drop function if exists public.customer_catalog cascade;
drop function if exists public.customer_collections cascade;
drop function if exists public.customer_command cascade;
drop function if exists public.customer_gallery cascade;
drop function if exists public.customer_quote cascade;
drop function if exists public.customer_slots cascade;
drop function if exists public.customer_state cascade;
drop function if exists public.manager_command cascade;
drop function if exists public.manager_state cascade;
drop function if exists public.manager_visit_command cascade;
drop function if exists public.owner_finance cascade;
drop function if exists public.qr_visit cascade;
drop function if exists public.setup_salon cascade;
drop function if exists public.staff_alert_read cascade;

drop view if exists public.barber_review_stats cascade;
drop view if exists public.salon_review_stats cascade;

drop table if exists
  public.appointment_proposals, public.appointments, public.barber_hours, public.barber_services,
  public.barber_status, public.barbers, public.customer_haircuts, public.customer_profiles,
  public.haircut_collections, public.hairstyle_categories, public.hairstyles, public.notifications,
  public.published_reviews, public.queue_entries, public.review_reports, public.reviews,
  public.salon_date_exceptions, public.salon_hours, public.salons, public.service_items,
  public.service_sessions, public.services, public.style_request_items, public.style_requests
  cascade;

drop schema if exists bookmyturn_private cascade;
