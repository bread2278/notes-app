# Security

This document describes the security of this notes app as it exists in the
code today (commit history up to the security-headers change, November 2026).
It describes what the code does, and calls out anything that depends on
configuration outside this repository (the Supabase project, the hosting
platform) instead of assuming it is set up correctly.

**Status: live on Vercel** at <https://notes-app-hazel-xi-42.vercel.app>.
Checked against the live site on 2026-12-01: plain HTTP redirects to HTTPS
(308), and every response sends HSTS, the CSP (with this project's real
Supabase URL in `connect-src`), `X-Content-Type-Options`, `Referrer-Policy`
and `Permissions-Policy`, with no `X-Powered-By`; robots.txt, sitemap.xml and
the Open Graph tags use the production URL (`SITE_URL`). The maintainer
confirmed the dashboard settings: the Upstash variables are set in Vercel,
Supabase's Site URL and redirect URLs and the GitHub OAuth app point at the
production URL (GitHub sign-in works live), and a two-account RLS test passed
in production. What's still to confirm is under [Deferred](#deferred).

## Reporting a vulnerability

Please don't open a public GitHub issue. Report it privately through the
repository's **Security → Report a vulnerability** page (GitHub private
vulnerability reporting). That feature has to be turned on in the repository
settings; it isn't yet (see [Deferred](#deferred)).

## Overview

| Component | Role |
|---|---|
| Next.js 16 (App Router) | Renders the single page on the server; Server Actions for log in, sign up, and note writes |
| Supabase Auth | Email + password and GitHub OAuth accounts, sessions, password hashing |
| Supabase Postgres | `notes` (user data, RLS) and `weather_cache` (server-only) |
| Upstash Redis | Rate-limit counters (server-side only) |
| WeatherAPI.com | Weather for one fixed city, called from the server only |

The browser only ever holds the Supabase **publishable** key. It talks to
Supabase directly for two things: starting GitHub sign-in and signing out.
Reading notes happens in a Server Component, and every note write goes through
a Server Action.

---

## Authentication

**Methods.** Email + password, and GitHub OAuth. Both are handled by
Supabase Auth; the app never stores or hashes passwords itself.

**Email + password** (`app/actions/auth.ts`). Log in and sign up run as Server
Actions, not from the browser, so every attempt can be rate limited and
validated. Each action:

1. Counts the attempt against the rate limits *before* validating, so junk
   requests are limited too.
2. Validates input with Zod (`credentialsSchema` in `lib/validation.ts`):
   email must be a valid address of at most 254 characters, password 1–72
   characters (72 is bcrypt's input limit), no extra fields.
3. Calls `signInWithPassword` / `signUp` with the server Supabase client,
   which writes the session cookies.
4. Returns one generic message on any failure ("Couldn't log you in. Check
   your email and password and try again."), so the response doesn't say
   whether the email exists.

The app does not enforce a minimum password length or complexity. Those rules,
and whether new accounts must confirm their email, are **settings in the
Supabase project**, not in this repository. The code handles both cases (it
shows "Check your inbox to confirm your email" when Supabase returns no
session), but this repo can't show how the project is configured.

**GitHub OAuth** (`components/AuthForm.tsx`, `app/auth/callback/route.ts`).
The browser calls `signInWithOAuth`, Supabase redirects to GitHub, and GitHub
returns to `/auth/callback` with a one-time `code` (PKCE). The callback:

- validates the query string with `oauthCallbackSchema` (code limited to
  URL-safe characters, max 512; provider error fields length-capped);
- exchanges the code for a session with `exchangeCodeForSession`;
- always redirects to this site's own `/` (built from the request origin,
  never from a query parameter), so there is no open redirect;
- on any failure, sends only `?auth_error=github` back to the page, which
  shows a fixed friendly message, never text from the URL.

**Sessions.** Sessions live in cookies managed by `@supabase/ssr`.
`proxy.ts` (Next.js 16's replacement for middleware) refreshes the session
cookie on every non-static request. Access decisions use
`supabase.auth.getUser()`, which checks the token with Supabase Auth instead
of trusting the cookie. `app/page.tsx` also looks at whether an auth cookie
*exists*, but only to pick a loading skeleton; it never grants access.

**Log out** calls `supabase.auth.signOut()` from the browser and refreshes
the page.

**CSRF.** Server Actions are POST endpoints. Next.js rejects a Server Action
request whose `Origin` doesn't match the `Host` (or `X-Forwarded-Host`)
header. The app adds no CSRF token of its own and relies on that built-in
check. No `serverActions.allowedOrigins` is configured, so this needs another
look if the app is ever served behind a proxy on a different domain.

**Not built:** password reset, email change, account deletion, multi-factor
auth. See [Deferred](#deferred).

---

## Multi-tenancy isolation (RLS)

Each user may see and change only their own notes. That is enforced by
Postgres Row Level Security, defined in `supabase/schema.sql` (which is run by
hand in the Supabase SQL editor; it is not applied automatically).

**`notes` table**

- `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`
- `grant select, insert, update, delete ... to authenticated`. The `anon`
  role (logged-out requests) gets **no** grant.
- RLS is enabled, with four policies, all scoped `to authenticated`:
  - select: `(select auth.uid()) = user_id`
  - insert: `with check ((select auth.uid()) = user_id)`
  - update: `using` **and** `with check` on the same condition, so a user
    can't reassign a note to someone else
  - delete: `using ((select auth.uid()) = user_id)`

**Column-level UPDATE grant.** `authenticated` may update only `title` and
`content`, plus `deleted_at` for the recycle bin (see
[Privacy policy and data deletion](#privacy-policy-and-data-deletion)). Binned
notes are ordinary rows to RLS, so they stay owner-only. Restore, Delete
forever and edits also check the bin state in the query
(`.is("deleted_at", null)` / `.not("deleted_at", "is", null)`), and
`noteRefSchema` (Zod) requires a UUID id.
`user_id`, `created_at` and the weather stamp columns can't change after insert, even
through direct API calls. INSERT is still table-wide, so a user calling the API
directly could write a made-up weather stamp on their own new note. That only
affects their own data, and CHECK constraints bound the values (temperatures in
range, text ≤ 100 characters). The app itself only stores stamps built on the
server from the cached WeatherAPI lookup and checked with Zod
(`weatherStampSchema`).

**Defence in depth in the app.** RLS is the main control, but the app also
scopes every query to the verified session user (commit `bc497da`), so a
disabled or missing policy wouldn't expose other users' notes through the app:

- `app/page.tsx`: `.eq("user_id", user.id)` on the notes query
- `createNoteAction`: `user_id` comes from the session; the Zod schema is
  `.strict()`, so a client-supplied `user_id` is rejected
- `updateNoteAction` / `deleteNoteAction`: `.eq("id", id).eq("user_id", userId)`
- Writes check affected rows: update uses `.single()`, and delete requires
  exactly one deleted row (commit `f1f6527`). Writing to someone else's note
  therefore fails with a friendly error instead of "succeeding" with zero rows.

**`weather_cache` table.** Server-owned, holds no user data.
`revoke all ... from anon, authenticated`, `grant select, insert, update ...
to service_role`, and RLS enabled with **no** policies. Even if someone later
grants access by mistake, browser roles still see nothing.

**The service-role key is never used for notes.** `lib/supabase/admin.ts`
(secret key, bypasses RLS) is imported only by `lib/weather.ts`.

**Verification.** RLS was checked by hand with two test accounts during lab
step 4, and again against the production project on 2026-12-01: a second user
signed up from another state, and neither account could see the other's
notes (reported by the maintainer). **There are no automated tests** in this
repository, for RLS or anything else.

---

## Input validation

Validation happens in three layers:

1. **Form** (`components/Notes.tsx`): `maxLength` on the title and text
   fields. This is for user experience only and gives no protection.
2. **Server Actions** (`app/actions/notes.ts`, `lib/validation.ts`). Every
   note write goes through a Server Action, which:
   - re-checks the logged-in user;
   - validates with Zod: title ≤ 200 and text ≤ 20,000 characters after
     trimming, not both empty, ids must be UUIDs, no unknown fields
     (`.strict()`);
   - only shows its own friendly messages to users; Zod's built-in wording
     is replaced with a generic message (`firstIssue`).
3. **Database** (`supabase/schema.sql`): CHECK constraints
   `notes_title_length` (≤ 200), `notes_content_length` (≤ 20,000), and
   `notes_not_empty`. This layer matters because the publishable key is
   public: anyone logged in can call Supabase's REST API directly and skip the
   app's server entirely.

Caveats:

- The constraints were added `NOT VALID`. They apply to every new insert and
  update, but rows that existed before were not re-checked.
- Zod trims before checking lengths, but the database checks the raw value.
  A direct API call can therefore store leading or trailing whitespace the
  app would have removed, as long as the raw value stays within the limits.
- **XSS:** every note field is rendered as text by React, which escapes it.
  Nothing in the app uses `dangerouslySetInnerHTML` or renders raw HTML (lab
  step 3). The CSP is an extra layer, but a weak one (see
  [Encryption in transit](#encryption-in-transit-and-at-rest)).
- **SQL injection:** all database access goes through the Supabase client's
  query builder. There is no hand-written SQL at runtime.

---

## Rate limiting

Implemented in `lib/rate-limit.ts` (server-only) as sliding windows:

| Rule | Limit | Key |
|---|---|---|
| `loginByIp` | 20 per 15 min | client IP |
| `loginByAccount` | 5 per 15 min | SHA-256 of the lowercased email, first 32 hex chars |
| `signupByIp` | 5 per hour | client IP |
| `weatherByIp` | 60 per minute | client IP |

- **Backend:** Upstash Redis when `UPSTASH_REDIS_REST_URL` and
  `UPSTASH_REDIS_REST_TOKEN` are set. Otherwise an in-memory fallback is used,
  which counts per server process and resets on restart. It's fine for local
  development but **not suitable for production**. The app logs a warning at
  startup when it falls back, but it still runs.
- **Fail open:** if Upstash errors, the request is allowed, so an Upstash
  outage won't lock everyone out. Supabase Auth's own rate limits still apply.
- **Where:** only in the auth Server Actions and the weather widget. Nothing is
  limited in `proxy.ts`, so static assets are never throttled.

Known limitations:

- **Client IP comes from `x-forwarded-for`** (first entry), then `x-real-ip`,
  then the literal `"unknown"`. That's only trustworthy if the host overwrites
  those headers (Vercel does). On a host that passes them through, a client
  can spoof its IP and dodge the per-IP limits. If neither header is present,
  every client shares one `"unknown"` bucket.
- **Per-account lockout can be abused:** anyone who knows a user's email can
  use up that account's 5 attempts and block the real user from logging in
  with a password for 15 minutes. GitHub sign-in still works for them.
- **Not limited in the app:** GitHub OAuth (it starts in the browser), note
  create/update/delete, log out, and direct calls to Supabase's API with the
  publishable key. Supabase Auth's project-level rate limits (configured in
  the Supabase Dashboard, not in this repo) are the only guard on direct auth
  API calls.
- **Password reset:** doesn't exist, so it has no limit. Add one when it's
  built.

---

## Secret handling

| Variable | Exposure | Used in |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public (in the browser bundle) | all Supabase clients, CSP |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public by design; RLS protects the data | browser/server/proxy clients |
| `SUPABASE_SECRET_KEY` | Server-only, bypasses RLS | `lib/supabase/admin.ts` → `weather_cache` only |
| `WEATHER_API_KEY` | Server-only | `lib/weather.ts` |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Server-only | `lib/rate-limit.ts` |

- Every module that reads a server-only secret starts with `import
  "server-only"`, so the build fails if a Client Component imports it.
- No secret has a `NEXT_PUBLIC_` prefix.
- `.gitignore` ignores `.env*` except `.env.example`, which is committed with
  empty values. Git history shows no `.env.local` or other secret file ever
  committed (lab step 1).
- WeatherAPI requires its key in the request URL's query string. The code
  never logs that URL or the fetch error object, strips the key out of any
  error message it does log, and leaves Next's `logging.fetches` off.
- There is no secret manager and no rotation schedule. Keys live in
  `.env.local` locally, and will live in the hosting platform's environment
  variables once deployed.

---

## Logging

Rules (also in `CLAUDE.md`): never log passwords, tokens, emails, note text,
or full URLs.

- **`logDevError()`** (`lib/errors.ts`) logs the full error and a stack trace
  in development only. In production it does nothing.
- **Production server logs** contain only short fixed tags:
  `[weather] cache read failed`, `[weather] WeatherAPI returned 400`,
  `[weather] SUPABASE_SECRET_KEY not set; skipping cache`, and the
  rate-limit fallback warning. No user data, request bodies, URLs, or
  database error text (commit `3284b99`).
- **Next.js request logging** (`next.config.ts`): `serverFunctions: false`
  stops the dev log from printing Server Action arguments (it printed
  passwords and note text before commit `f0a0743`); `/auth/callback` is left
  out of incoming-request logs because its URL contains the one-time OAuth
  code; `fetches` is left unset.
- **Users** only see the fixed messages in `friendly` (`lib/errors.ts`) and
  `validationMessages` (`lib/validation.ts`), never `error.message`.
  Production weather failures show "Weather unavailable right now."

Gaps:

- These rules cover the app's own logs. **The hosting platform and Supabase
  keep their own logs** (request paths, IP addresses, auth events), which this
  repository doesn't control. Whether the host's access logs record
  `/auth/callback?code=…` (Vercel's request logs) hasn't been checked yet.
- There is **no security audit log** in the app (for example a record of
  failed logins, lockouts, or note deletions), and no error tracking or
  alerting. Supabase's Auth logs in its dashboard are the only record of
  authentication events.

---

## Encryption in transit and at rest

### In transit

- **Browser ↔ app:** Vercel terminates TLS. The app sends
  `Strict-Transport-Security: max-age=63072000; includeSubDomains` (no
  `preload`) on every route, and in production the CSP adds
  `upgrade-insecure-requests`. Verified on the live site on 2026-12-01: HTTP
  redirects to HTTPS (308) and both headers are present.
- **Server ↔ WeatherAPI:** hard-coded `https://api.weatherapi.com`.
- **Server/browser ↔ Supabase, server ↔ Upstash:** HTTPS, but only because
  the URLs in the environment variables are `https://…`. The code doesn't
  enforce the scheme.
- **Other headers** (`next.config.ts`): `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=()`,
  `frame-ancestors 'none'` (no framing), and no `X-Powered-By`.
- **CSP weakness:** `script-src 'self' 'unsafe-inline'` (plus `'unsafe-eval'`
  in development). The app doesn't use nonces, so that Partial Prerendering
  keeps working. The app's own pre-paint theme script is a same-origin file
  (`public/theme-init.js`), not an inline script, so it would keep working
  under a stricter nonce-based policy. As a result, the CSP would **not** stop an injected inline
  script. It still restricts where scripts load from and where the page can
  connect (`connect-src 'self'` plus this project's Supabase origin).

### At rest

- **No application-level encryption.** Note titles and text are stored as
  plain `text` in Postgres. Anyone with database access can read them:
  Supabase project admins or the service-role key.
- **No backups.** The project is on Supabase's free plan, which has no
  project backups (confirmed with Supabase, 2026-12-01). There are no backup
  copies of notes, and nothing can be restored after accidental deletion or
  data loss. Scheduled backups are under [Deferred](#deferred).
- **Passwords** are hashed by Supabase Auth (bcrypt). The app never sees a
  stored hash.
- **Disk encryption** is up to Supabase's infrastructure. It isn't
  configured or verifiable from this repository.
- **Upstash** keeps rate-limit keys (raw client IPs, hashed emails), which
  expire with their window.

---

## Privacy policy and data deletion

**Privacy policy:** a plain-language page at `/privacy` (`app/privacy/page.tsx`),
linked from the login screen and the site-wide footer. It covers the data below,
that only the owner can see their notes, the 7-day recycle bin, and how to ask
for account deletion (by email to `SUPPORT_EMAIL` in `lib/site.ts`). It hasn't
been reviewed by a lawyer. It names Vercel as the hosting provider. Keep it
in sync with this section when data handling changes.

What the app actually stores or sends, based on the code:

| Data | Where | Retention |
|---|---|---|
| Email, password hash, sign-in timestamps | Supabase Auth (`auth.users`) | Until the account is deleted |
| GitHub identity (the profile data GitHub returns at sign-in) | Supabase Auth | Until the account is deleted |
| Note title, text, `created_at` | Supabase `public.notes` | Until the note or account is deleted; a note in Recently deleted is kept up to 7 days, then purged hourly |
| Weather stamp on each note (temperature, condition, city: always the fixed `WEATHER_CITY`, never the user's location) | Supabase `public.notes` | Same as the note |
| Client IP address | Upstash rate-limit keys | At most the length of the rule's window (up to 1 hour) |
| SHA-256 of the email (truncated, **unsalted**) | Upstash rate-limit keys | Up to 15 minutes |
| Session tokens | Browser cookies | Until log out or expiry |
| Chosen color theme (`tempered`, `paper`, `ink` or `crimson`) | Browser `localStorage` (`theme`) | Until the user clears site data; never sent to the server |

- The email hash is pseudonymous, not anonymous: because it's unsalted,
  anyone with access to Redis and a list of candidate emails could match
  them.
- **WeatherAPI** receives only the fixed city name from the server, never
  user data. Browsers do load the weather icon from `cdn.weatherapi.com`,
  which shows that CDN the user's IP address and (per the Referrer-Policy)
  this site's origin.
- **Fonts** (`next/font/google`) are downloaded at build time and served
  from this site, so browsers don't contact Google at runtime.
- No analytics, tracking, or third-party scripts.

**Deletion:**

- **Single notes (recycle bin):** "Delete" sets `deleted_at` and moves the
  note to Recently deleted. It is **not** erased yet: it stays in the database,
  readable only by its owner (RLS doesn't look at `deleted_at`), until one of:
  - the user clicks **Delete forever** (confirmed in a dialog; a hard `DELETE`
    that `deleteForeverAction` only allows on a note that's already binned), or
  - the hourly **pg_cron** job `purge-deleted-notes` runs
    `delete from public.notes where deleted_at < now() - interval '7 days'`.
    The job runs as the database owner and bypasses RLS, which it needs to
    purge every user's old notes; it can only delete binned notes past 7 days.
  The app also hides binned notes older than 7 days, so a late job is never
  visible. A trigger (`notes_set_deleted_at`) sets `deleted_at` to the
  database's own `now()`, so a direct API call can't backdate a note or push
  the date forward to keep it past 7 days. If pg_cron isn't enabled, binned
  notes are hidden after 7 days but **not** erased. The current Supabase plan
  has no backups, so an erased note is gone for good (no copies remain).
- **Accounts:** there is **no self-service account deletion** and no data
  export. Today an operator has to delete the user in the Supabase Dashboard
  (Authentication → Users). `on delete cascade` on `notes.user_id` then
  deletes all of that user's notes automatically.
- `weather_cache` holds no personal data.

---

## Incident response

This is a minimal plan for a project with one maintainer. There is no on-call
rotation, no alerting, and no tested runbook.

**If a secret leaks** (committed, pasted, logged):

1. Rotate it at its source right away: Supabase (project API keys: secret
   key; publishable key if needed), WeatherAPI (account dashboard), Upstash
   (database → reset the REST token).
2. Update `.env.local` and the host's environment variables, then redeploy.
3. If it was committed, rotating is the fix. Rewriting git history doesn't
   un-leak a pushed secret.
4. For `SUPABASE_SECRET_KEY`, which bypasses RLS, assume every table was
   readable and writable, and review Supabase's API and database logs for the
   exposure window.

**If user data may have been accessed across accounts** (for example a broken
RLS policy):

1. Re-run `supabase/schema.sql` and confirm RLS is enabled and all four
   `notes` policies exist (Supabase Dashboard → Database → Policies). Re-test
   with two accounts.
2. Revoke sessions if accounts may be compromised (sign the affected users
   out from the Supabase Dashboard, or rotate the project's JWT signing key
   to invalidate every session).
3. Use Supabase logs to work out what was accessed and when.
4. Tell affected users what happened, which data was involved, and what to
   do. Check whether any legal notification duty applies to the users'
   locations.

**If the app is being abused** (credential stuffing, sign-up spam): tighten
`RULES` in `lib/rate-limit.ts` and redeploy, tighten Supabase Auth's rate
limits, and if needed turn off new sign-ups in the Supabase Auth settings.

**Afterwards:** write down what happened, the cause and the fix, and add the
missing control to this document.

---

## Deferred

Not done yet. The app has been live on Vercel since 2026-12-01. Deployment items
that are done (HTTPS and headers, `SITE_URL`, Upstash variables, Supabase and
GitHub OAuth redirect URLs, the production RLS test) have been removed.

**Deployment follow-ups**
- [ ] Re-check the Supabase project's Auth settings: email confirmation on,
      minimum password length, Auth rate limits.
- [ ] Confirm Vercel overwrites `x-forwarded-for` (needed for trustworthy
      per-IP limits; Vercel documents that it does) and check whether its
      request logs record the `/auth/callback?code=…` query string.
- [ ] **Scheduled backups.** The Supabase free plan has none, so accidental
      deletion, a bad schema change, or a bug in the purge job can't be undone.
      Supabase's Pro plan adds scheduled daily backups. When they're turned on,
      update `/privacy` and this document: backups would keep copies of erased
      notes for the backup retention period.

**Features and controls**
- [ ] **Password reset.** Not built. When it is, rate-limit it (per IP and
      per account), return the same response whether or not the email exists,
      and add the reset redirect URL to Supabase's allow list.
- [ ] Self-service account deletion and data export.
- [ ] Rate limits on note writes (none in the app or the database today).
- [ ] Multi-factor authentication (Supabase supports TOTP).
- [ ] A salted or keyed hash (HMAC) for the per-account rate-limit key.
- [ ] Nonce-based CSP to drop `'unsafe-inline'` (costs Partial Prerendering).
- [ ] HSTS `preload`, once every subdomain is permanently HTTPS.

**Process**
- [ ] Automated tests, especially an RLS test with two users.
- [ ] Dependabot (or similar) and `npm audit` in CI. There is no CI today;
      the last manual audit (commit `eac2dda`) found 0 vulnerabilities.
- [ ] Turn on GitHub private vulnerability reporting.
- [ ] Error tracking and alerting that keeps to the logging rules above.
- [ ] Rotation schedule for the Supabase secret key, WeatherAPI key, and
      Upstash token.
