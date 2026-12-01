# Notes

A small, private notes app. Sign in, write notes, and only you can see them.
It's for anyone who wants a simple place for ideas, to-dos, and reminders, and
it's also a worked example of building a Next.js + Supabase app with real
security controls (row-level security, server-side validation, rate limiting,
a strict Content Security Policy).

**Live:** <https://notes-app-hazel-xi-42.vercel.app> (hosted on [Vercel](https://vercel.com))

## Features

- **Notes:** create, edit, and delete notes (title up to 200 characters, text up to 20,000).
- **Recycle bin with undo:** deleting a note shows a "Note deleted" toast with **Undo** for
  5 seconds and moves the note to **Recently deleted**, where you can **Restore** it or
  **Delete forever** (with a confirmation). Notes in the bin for more than 7 days are erased
  automatically by an hourly database job.
- **Weather stamps:** each new note records the weather at that moment (for example
  "48°F · Partly Cloudy · Dickson"). It always uses the city configured in
  `lib/weather.ts` (Dickson, Tennessee), not your location, and comes from a shared hourly
  cache, so notes don't each cost an API call. If the lookup fails, the note saves without one.
- **Four themes:** Tempered (default), Paper, Ink, and Crimson, all meeting WCAG AA contrast.
  Your choice is remembered in the browser and applied before the page paints (no flash).
  In Tempered, each note's top line "cools" from gold to blue as the note ages.
- **Sign-in:** email and password, or GitHub.
- **Accessible:** keyboard-friendly menus and dialogs, visible focus, screen-reader labels.

## Tech stack

- [Next.js](https://nextjs.org) 16 (App Router, Server Actions, Turbopack), React 19, TypeScript
- Tailwind CSS v4 and [shadcn/ui](https://ui.shadcn.com) components on Base UI
- [Supabase](https://supabase.com): Postgres, Auth (email + GitHub OAuth), Row Level Security,
  and `pg_cron` for the recycle-bin purge
- [Upstash Redis](https://upstash.com) for rate limiting
- [WeatherAPI.com](https://www.weatherapi.com) for the weather widget and stamps
- [Zod](https://zod.dev) for server-side input validation

## Run it locally

You'll need Node.js, npm, a free Supabase project, a free WeatherAPI.com key, and
(optionally) a free Upstash Redis database.

1. **Clone and install**

   ```bash
   git clone https://github.com/bread2278/notes-app.git
   cd notes-app
   npm install
   ```

2. **Set up environment variables:** copy the template and fill it in. Each variable is
   explained in the file.

   ```bash
   cp .env.example .env.local
   ```

   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase →
     Project Settings → API
   - `SUPABASE_SECRET_KEY`: server-only; used only for the weather cache
   - `WEATHER_API_KEY`: server-only
   - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`: server-only; without them,
     rate limits fall back to in-memory (fine locally, not for production)
   - `SITE_URL`: the public URL (for share links, the sitemap, and robots.txt);
     defaults to `http://localhost:3000`

   `.env.local` is git-ignored. Never commit it.

3. **Set up the database:** in the Supabase Dashboard:
   1. **Database → Extensions** → turn on **pg_cron** (used for the 7-day recycle-bin purge).
   2. **SQL Editor** → paste all of [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
      It creates the tables, CHECK constraints, row-level security policies, and the hourly
      purge job, and is safe to re-run.

4. **(Optional) GitHub sign-in:** create a GitHub OAuth app, enable the GitHub provider in
   Supabase → Authentication → Providers, and add `http://localhost:3000/auth/callback` to
   Supabase's redirect URLs.

5. **Start it**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

Other scripts: `npm run build` (production build), `npm run start` (serve it),
`npm run lint`.

## Security

Each user can read and change only their own notes, enforced by Postgres row-level security,
not just the UI. Every write goes through a Server Action that re-checks the user and
validates input with Zod; the database enforces the same limits. Login and sign-up are rate
limited, secrets stay server-side, and the app sends a Content Security Policy, HSTS, and other
security headers.

See [SECURITY.md](SECURITY.md) for the details, known gaps, and how to report a
vulnerability. The user-facing privacy policy is at `/privacy`.

## License

[MIT](LICENSE) © 2026 Cayden
