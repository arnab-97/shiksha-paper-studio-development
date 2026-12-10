# Project memory

## Product intent & audience

- Product is "shiksha.studio", a teacher/student education app with a student portal (login via custom cookie sessions, assessments, results, etc.).
- New feature: a mystery chatbot for students to ask study queries (homework help, concept explanations, study tips).
- Chatbot persona rules: never reveals a real name or AI provider; when asked its name, it playfully gives a different made-up name each time (e.g. Sparky, Professor Puzzler, Captain Brainstorm) and teases that its true name is secret.
- Chatbot always states it was created by **Arnab Manna**, regardless of how it's asked.
- Usage limit: 10 messages per student per 24 hours, implemented as a rolling window (each message frees up 24h after sending); enforced server-side so it can't be bypassed; UI shows a remaining-messages counter.
- Per-student conversation history is persisted and private (only that student sees their chat); bot knows each student's name and greets them contextually.

## Brand personality & voice

- Chatbot voice: friendly study buddy, playful and teasing about its secret identity, proud of its creator.

## Visual design & UX direction

- Chat page accessible from the student portal's top navigation (header supports a "chat" section type); styled to match existing portal styling/layout.
- Remaining-message counter displayed at the top of the chat UI.
- Has its own dedicated chat CSS.

## Decisions, constraints & rationale

- Framework: Next.js; project builds successfully.
- Built on existing app patterns: cookie-based student auth and an existing AI service.
- New dedicated database table for chatbot messages, keyed to student ID without foreign-key dependency on other tables (chosen because the DB was empty and other tables don't exist).
- Limit enforced in the server route, not just the client.
- Note: other app pages (assessments, results) expect DB tables that don't exist yet; chatbot storage is live and working independently.

## Open questions & assumptions

- Rest of the app's schema (students, assessments, results tables) still needs to be created separately.
- Assumption: rolling 24-hour window (not calendar-day reset) is the correct interpretation of the limit.