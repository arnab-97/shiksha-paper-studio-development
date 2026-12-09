/*
# Create chatbot_messages table (student AI chatbot with daily quota)

1. New Tables
- `chatbot_messages`: every message exchanged between a student and the chatbot.
  - `id` (uuid, primary key, default gen_random_uuid())
  - `student_id` (uuid, not null) — the student who owns the conversation
  - `role` (text, not null, check 'user' or 'assistant') — who sent the message
  - `content` (text, not null) — the message text
  - `created_at` (timestamptz, not null, default now()) — used for the rolling 24-hour message quota
- Index `chatbot_messages_student_recent_idx` on (student_id, created_at) for fast quota counts and history loading.

2. Security
- Row Level Security is ENABLED.
- No SELECT/INSERT/UPDATE/DELETE grants or policies are given to `anon` or `authenticated`: students sign in with a custom signed-cookie session (not Supabase auth), so all reads and writes happen server-side through route handlers using the service-role client, scoped by the verified student session. Direct browser access to this table is denied by default.
- `service_role` is granted only SELECT and INSERT, the only verbs the server uses.

3. Notes
- No foreign key to a `students` table is added on purpose: this database currently has no other tables, and the chatbot must work standalone. `student_id` stores the student's id from the verified signed session cookie.
- The 10-messages-per-24-hours quota is enforced in the server route by counting `role = 'user'` rows in the trailing 24 hours; no extra table is needed.
*/

CREATE TABLE IF NOT EXISTS chatbot_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chatbot_messages_student_recent_idx
  ON chatbot_messages (student_id, created_at);

ALTER TABLE chatbot_messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON chatbot_messages TO service_role;
