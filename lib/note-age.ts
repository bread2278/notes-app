// How old a note is, for the Tempered theme's "cooling" card line (see the
// [data-age] rules in app/globals.css). Elapsed time, not calendar days, so
// the server and browser agree whatever their time zones (no hydration
// mismatch, no color flicker). "today" therefore means the last 24 hours.

export type NoteAge = "today" | "week" | "month" | "older";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function noteAge(createdAt: string): NoteAge {
  const age = Date.now() - Date.parse(createdAt);
  if (age < DAY_MS) return "today";
  if (age < 7 * DAY_MS) return "week";
  if (age < 30 * DAY_MS) return "month";
  return "older";
}
