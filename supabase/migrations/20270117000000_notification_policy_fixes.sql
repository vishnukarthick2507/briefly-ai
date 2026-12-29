-- Briefly AI — correct notification RLS policies from 20270115000002_notifications_table.sql
--
-- The original admin policies used `pm.project_id = pm.project_id`, which is
-- always true and does not restrict access to admins. Replace them with an
-- explicit admin check. Recipients can mark their own notifications as read.

drop policy if exists "admins view all notifications" on public.notifications;
drop policy if exists "admins insert notifications" on public.notifications;
drop policy if exists "users update own notifications" on public.notifications;

create policy "admins view all notifications" on public.notifications
for select to authenticated
using (public.is_admin());

create policy "admins insert notifications" on public.notifications
for insert to authenticated
with check (public.is_admin());

create policy "users update own notifications" on public.notifications
for update to authenticated
using (recipient_id = (select auth.uid()))
with check (recipient_id = (select auth.uid()));
