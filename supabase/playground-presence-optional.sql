-- Optional capability for existing deployments with a receive-only playground_listener.
-- The authenticated world endpoint still works without these permissions.
-- No new tables or columns. Only class members passing the existing gate may use the private topic.
begin;
grant insert on realtime.messages to playground_listener;

drop policy if exists playground_receive_presence on realtime.messages;
create policy playground_receive_presence on realtime.messages for select to playground_listener
  using (extension = 'presence' and public.playground_realtime_allowed(realtime.topic()));

drop policy if exists playground_send_motion on realtime.messages;
create policy playground_send_motion on realtime.messages for insert to playground_listener
  with check (extension in ('presence','broadcast') and public.playground_realtime_allowed(realtime.topic()));
commit;