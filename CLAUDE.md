@AGENTS.md

# Notes app — Next.js + Supabase

A single-page notes app. Users sign up / log in / log out with Supabase Auth
(email + password, or GitHub OAuth) and can create, view, edit and delete only their own notes.
Ownership is enforced in Postgres with Row Level Security (RLS), not just in the UI.

## Stack

- **Next.js 16.4** (App Router, Turbopack) with **React 19.3** and **TypeScript**
- **Tailwind CSS v4** (configured via `@import "tailwindcss"` in `app/globals.css`; no `tailwind.config` file)
- **ESLint 9** (flat config, `eslint.config.mjs`)
- **Supabase**: Postgres database + Auth, accessed with `@supabase/supabase-js` and `@supabase/ssr`
- Package manager: **npm**

Next.js 16 differs from older versions: e.g. `middleware.ts` is now **`proxy.ts`**.
Check `node_modules/next/dist/docs/` before using an API you're unsure of.

## Folder structure

```
app/                 App Router: layout.tsx, page.tsx (the single page), globals.css
public/              Static assets
AGENTS.md            Next.js agent rules (auto-managed by `next dev`, don't edit)
next.config.ts       Next.js config
eslint.config.mjs    ESLint flat config
tsconfig.json        TypeScript config; `@/*` maps to the project root
.env.local           Supabase keys + WeatherAPI key (git-ignored, never commit)
app/auth/callback/   route.ts: GitHub OAuth callback; exchanges ?code= for a session, redirects to /
components/          AuthForm.tsx (email log in / sign up + Continue with GitHub), Notes.tsx (notes CRUD + log out),
                     WeatherWidget.tsx (server-rendered weather, top right)
lib/supabase/        client.ts (browser), server.ts (Server Components), proxy.ts (session refresh),
                     admin.ts (server-only, secret key / service_role; only for weather_cache)
lib/weather.ts       server-only: WEATHER_CITY, weather_cache lookup (1h TTL), WeatherAPI.com fallback
lib/weather-stamp.ts server-only: weather stamp for new notes (WEATHER_CITY via the same cache)
lib/themes.ts        color theme list (ids, names, descriptions, swatches); lib/use-theme.ts reads/sets it
components/ThemePicker.tsx  "Theme" menu in the notes header (shadcn DropdownMenu radio items)
public/theme-init.js applies the saved theme before first paint (blocking <script src> in layout.tsx)
lib/site.ts          SITE_NAME, SITE_DESCRIPTION, SUPPORT_EMAIL, siteUrl() (from SITE_URL), brand colors
app/privacy/         page.tsx: plain-language privacy policy (linked from login screen + footer);
                     keep it in sync with SECURITY.md when data handling changes
app/icon.svg, app/apple-icon.tsx, app/opengraph-image.tsx   favicon, home-screen icon, share image
                     (the PNGs are rendered at build with next/og; lib/brand-mark.tsx draws the mark)
app/sitemap.ts, app/robots.ts   /sitemap.xml and /robots.txt (robots blocks /auth/callback)
README.md, LICENSE   project overview / setup, MIT license
proxy.ts             Next.js 16 proxy (formerly middleware): refreshes the auth cookie on each request
supabase/schema.sql  notes + weather_cache tables, grants, RLS; run by hand in the Supabase SQL editor
```

`app/page.tsx` is the only page: it checks the user on the server and renders
`AuthForm` when logged out or `Notes` when logged in. `WeatherWidget` sits above
both in its own `<Suspense>`.

Tables:
- `notes`: per-user; `authenticated` has grants, RLS limits each user to their own rows.
  UPDATE is granted per column (only the note text, and `deleted_at` once the recycle bin
  exists), so `user_id`, `created_at` and the weather stamp can't change after insert.
  New columns that users should edit need adding to that column grant.
- Recycle bin: `deleted_at` null = active. Delete → `trashNoteAction` (toast with 5 s Undo),
  Recently deleted → `restoreNoteAction` / `deleteForeverAction` (AlertDialog confirm; only on
  binned notes). Trigger `notes_set_deleted_at` sets the time with the database's `now()`.
  pg_cron job `purge-deleted-notes` hard-deletes notes binned more than 7 days ago, hourly;
  `page.tsx` also hides them. `BIN_DAYS` in `lib/validation.ts` must match the job's interval.
  `components/RecentlyDeleted.tsx` is the section UI.
- Weather stamp (`weather_temp_f`, `weather_temp_c`, `weather_condition`, `weather_city`):
  set once by `createNoteAction` from `getWeatherStamp()` (WEATHER_CITY, cached lookup, shares
  the weather rate limit, 3 s timeout). Null on any failure; the note still saves. No location
  or coordinates are used or stored.
- `weather_cache`: one row per city (key `lower(trim(city))`), server-only. Only
  `service_role` has grants; `anon`/`authenticated` have none and RLS has no policies.

## Running it

```
npm install          # install dependencies
npm run dev          # dev server at http://localhost:3000
npm run build        # production build
npm run start        # serve the production build
npm run lint         # lint
```

Requires `.env.local` (copy `.env.example`, which is committed with empty values) with:

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_SECRET_KEY=...    # server-only; without it the weather cache is skipped
WEATHER_API_KEY=...        # server-only
UPSTASH_REDIS_REST_URL=... # server-only; rate limiting (in-memory fallback without it)
UPSTASH_REDIS_REST_TOKEN=...
SITE_URL=...               # server-only; public URL for og:image, sitemap, robots (defaults to localhost)
SIMULATE_DB_ERROR=false    # dev only: true = note saves/deletes fail, load = loading notes fails too
```

`SIMULATE_DB_ERROR` is read only when `NODE_ENV` is `development` (`lib/simulate.ts`), so it
can't affect production. `next dev` reloads `.env.local` automatically; refresh the page.

## Errors and feedback

- Users see short friendly messages only (`friendly` in `lib/errors.ts`), as sonner toasts
  (`<Toaster />` in `app/layout.tsx`) or an inline Alert. Never show `error.message`.
- `logDevError()` logs the full error and a stack trace in development only. Production logs
  are short tags with no user data, request bodies, URLs, or database error text.
- Never log passwords, tokens, emails, note text, or full URLs (OAuth codes, the WeatherAPI key).
  `next.config.ts` turns off Next's Server Function argument logging and hides `/auth/callback`
  from request logs; don't enable `logging.fetches`.
- Weather failures show details only in development; production shows "Weather unavailable
  right now."
- Wrap note queries in `runDb()` so the error simulation applies.

## Rate limiting

- `lib/rate-limit.ts` (server-only): Upstash Redis sliding windows when `UPSTASH_REDIS_REST_*`
  are set, otherwise an in-memory fallback (per process, dev only). Limits live in `RULES`:
  login 5 per account and 20 per IP per 15 min, sign-up 5 per IP per hour, weather 60 per IP
  per minute. Upstash errors fail open.
- Log in and sign up run as Server Actions (`app/actions/auth.ts`) so they can be limited;
  GitHub OAuth stays client-side. Limit hits return friendly "please wait N minutes" messages.
- Never rate-limit in `proxy.ts`; static assets must stay unlimited.
- There is no password reset flow yet; add a limit when one is built.
- Supabase Auth's own rate limits (Dashboard → Authentication → Rate Limits) still guard direct
  API calls that bypass the app.

## Input validation

- Note writes go through Server Actions in `app/actions/notes.ts`, never straight from the
  browser to Supabase. Each action re-checks the user, validates with Zod, then writes with the
  server Supabase client (RLS still applies). Server Actions are public POST endpoints: always
  validate and authenticate inside them.
- Schemas and limits live in `lib/validation.ts` (title ≤ 200, text ≤ 20,000, not both empty,
  ids are UUIDs). Forms mirror the limits with `maxLength`; `supabase/schema.sql` enforces the
  same limits with CHECK constraints, since the publishable key allows direct Supabase calls.
- `/auth/callback` query params are validated with `oauthCallbackSchema` before use.

## Themes

- Four themes: Tempered (default), Paper, Ink, Crimson. Colors are CSS variables in
  `[data-theme=...]` blocks in `app/globals.css`, so every shadcn component follows them.
  `dark:` utilities apply to every theme except Paper.
- The choice is stored in `localStorage.theme`. `public/theme-init.js` sets `<html data-theme>`
  before the first paint (no flash). It's a same-origin file, not an inline script, so it
  needs no CSP change; don't swap it for an inline script or `next-themes`.
- Tempered only: each note card's 2px top line "cools" with the note's age (`data-age` from
  `lib/note-age.ts`, elapsed time: under 24 h straw gold, 7 days bronze, 30 days purple, older
  blue). Only `--card-accent` changes; other cards keep the gradient, other themes ignore it.
- Adding or renaming a theme: update `lib/themes.ts`, `public/theme-init.js`, and
  `app/globals.css`. Every text pair must meet 4.5:1, and `--input`/`--ring` 3:1.

## Security headers

- `next.config.ts` sends a Content-Security-Policy (no nonces, so Partial Prerendering still
  works: `script-src 'self' 'unsafe-inline'`, plus `'unsafe-eval'` in dev only), HSTS
  (2 years, includeSubDomains, no preload), nosniff, Referrer-Policy and Permissions-Policy, and
  turns off `X-Powered-By`.
- `connect-src` allows only `'self'` and this project's Supabase URL; `img-src` allows
  `cdn.weatherapi.com`. Upstash and the WeatherAPI are server-side, so they're not in the CSP.
  If you add a new browser-side service, add its origin to the matching directive.

## Rules

- Never commit `.env.local` or any secret, and never print or log key values.
- The publishable key is the only Supabase key the browser may see. The secret key
  (`SUPABASE_SECRET_KEY`) is used **only** server-side via `lib/supabase/admin.ts`
  (which imports `server-only`), never with a `NEXT_PUBLIC_` prefix, and never for user data like `notes`.
- This project does not auto-grant table access: every new table needs explicit `grant`s for the roles that use it.
- Every query on `notes` must rely on RLS for access control; don't trust the client. Also
  filter by the session user's id (`.eq("user_id", userId)`, or set `user_id` on insert) as
  defence in depth, and check affected row counts (a write that matches 0 rows is not an error).
- Database schema changes go in `supabase/schema.sql` and are run by hand in the Supabase SQL editor.
- Ask before each change so the user can review it.
