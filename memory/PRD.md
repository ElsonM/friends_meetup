# Hangout — Friends Meetup Manager (PRD)

## Problem statement
Build an application to manage meetups for a group of friends. The application should offer the possibility to set up a time and place, and for people to show their availability. Also, it should include important events such as birthdays.

## User choices
- Auth: JWT-based custom email/password
- Availability: both simple Yes/No/Maybe and Doodle-like date polls
- Events: dashboard reminders + email notifications (Resend)
- Design: Warm & playful (neo-brutalist, Fredoka + Nunito)
- Groups: multiple groups / circles support

## Personas
- The Planner — creates meetups and polls
- The Friend — votes availability, RSVPs, remembers birthdays
- The Host — owns a group, shares invite code

## Core requirements (static)
- Email/password auth with JWT (httpOnly cookies, secure + samesite=none)
- Groups: create, list, join by invite code, leave, members list
- Meetups: single-date OR date-poll; yes/no/maybe availability; per-option date votes
- Events: birthdays (recurring yearly) and one-off events
- Dashboard summary with upcoming meetups, events (days_until), groups
- Email reminders via Resend (silent no-op when key missing)

## What's implemented (Feb 2026)
- Backend (`/app/backend/server.py`): auth, groups, meetups (single + poll), votes, events, dashboard summary, admin seed, MongoDB indexes.
- Frontend: Login, Register, Dashboard, Groups list, Group detail, Meetups list, Meetup detail (voting + poll), Events, Profile, Layout w/ sidebar, AuthContext, ProtectedRoute, Sonner toasts.
- Design: Neo-brutalist warm-and-playful theme with Fredoka + Nunito, hard shadows, rounded tactile cards/buttons.
- Admin seeded: `admin@meetup.app` / `admin123`.
- 14/14 backend tests pass; frontend smoke test pass.

## Backlog / P1 / P2
- P1: Resend API key setup for real email delivery; group owner transfer on leave; edit-meetup flow.
- P1: Mark final chosen date from a poll (close the poll) and notify members.
- P2: Calendar month view for events; reactions/comments on meetups; ICS export; push notifications.
- P2: Pin explicit CORS origins in production.

## Next tasks
- Hook up Resend with a real API key (user provides `RESEND_API_KEY` in backend/.env).
- Add "close poll" / pick winning date flow.
- Optional: avatars and image uploads.
