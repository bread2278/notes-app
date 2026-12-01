import type { Metadata } from "next";
import Link from "next/link";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What this notes app stores, who can see it, and how to delete it.",
};

// Plain-language privacy page. Keep it in sync with what the code actually
// does (SECURITY.md has the technical version). Static: no cookies or data.
export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
      <p className="mb-6 text-sm">
        <Link href="/" className="underline underline-offset-4">
          ← Back to Notes
        </Link>
      </p>
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated December 1, 2026</p>

      <div className="mt-8 flex flex-col gap-8 text-sm leading-relaxed [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5">
        <section>
          <h2>The short version</h2>
          <p>
            Your notes are private. Only you can see them. We don&apos;t run ads, use analytics
            or tracking, or sell your data.
          </p>
        </section>

        <section>
          <h2>What we store</h2>
          <ul>
            <li>
              <strong>Your account:</strong> your email address and your password. Your password is
              stored scrambled (hashed) by our sign-in provider, Supabase, so even we can&apos;t read
              it. If you sign in with GitHub, we also get the basic profile GitHub shares, such as
              your username and email.
            </li>
            <li>
              <strong>Your notes:</strong> the title, the text, and when you created each one.
            </li>
            <li>
              <strong>Weather stamps:</strong> when you create a note, we save the weather in
              Dickson, Tennessee at that moment (temperature, conditions, and the city name). This
              is always Dickson&apos;s weather. We never ask for or store your location.
            </li>
          </ul>
        </section>

        <section>
          <h2>Who can see your notes</h2>
          <p>
            Only you. Each note is tied to your account, and the database itself refuses to show or
            change a note for anyone else, not just the app&apos;s screens.
          </p>
        </section>

        <section>
          <h2>Deleted notes</h2>
          <ul>
            <li>
              When you delete a note, it moves to <strong>Recently deleted</strong>, where you can
              restore it for 7 days.
            </li>
            <li>
              After 7 days it&apos;s erased automatically (within about an hour). You can also
              choose <strong>Delete forever</strong> to erase it right away.
            </li>
            <li>
              We don&apos;t keep backups of the database, so once a note is erased it&apos;s gone for
              good and can&apos;t be recovered.
            </li>
          </ul>
        </section>

        <section>
          <h2>Deleting your account</h2>
          <p>
            There&apos;s no delete-account button yet. Email{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-4">
              {SUPPORT_EMAIL}
            </a>{" "}
            from the address you signed up with, and we&apos;ll delete your account. Deleting your
            account also deletes all of your notes.
          </p>
        </section>

        <section>
          <h2>Other things we keep briefly or locally</h2>
          <ul>
            <li>
              <strong>A sign-in cookie</strong> that keeps you logged in. It&apos;s needed for the
              app to work; we use no tracking cookies.
            </li>
            <li>
              <strong>Your theme choice</strong>, saved only in your browser. It&apos;s never sent
              to us.
            </li>
            <li>
              <strong>Your IP address and a scrambled form of your email</strong>, kept for up to an
              hour to limit repeated login and sign-up attempts.
            </li>
            <li>
              <strong>The weather icon</strong> loads from WeatherAPI.com&apos;s servers, so they
              see your IP address when your browser fetches it.
            </li>
          </ul>
        </section>

        <section>
          <h2>Services we use</h2>
          <ul>
            <li>Supabase: accounts, sign-in, and the database that stores your notes</li>
            <li>Upstash: short-lived counters for limiting login attempts</li>
            <li>WeatherAPI.com: the weather for Dickson, Tennessee</li>
            <li>GitHub: only if you choose to sign in with GitHub</li>
            <li>Vercel: hosts and runs the app</li>
          </ul>
        </section>

        <section>
          <h2>Questions</h2>
          <p>
            Email{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-4">
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
