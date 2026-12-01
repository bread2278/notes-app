"use server";

// Server Actions for every note write. Each action is a public POST endpoint
// (see the Next.js data-security guide), so each one:
//   1. re-checks who is logged in (never trusts the page),
//   2. validates its input with Zod (never trusts the client),
//   3. writes with the server Supabase client, where RLS still limits the
//      user to their own rows,
//   4. returns only friendly messages; details are logged in development.

import { friendly, logDevError, runDb } from "@/lib/errors";
import { getSimulateDbError } from "@/lib/simulate";
import { createClient } from "@/lib/supabase/server";
import {
  createNoteSchema,
  deleteNoteSchema,
  firstIssue,
  updateNoteSchema,
} from "@/lib/validation";
import { getWeatherStamp } from "@/lib/weather-stamp";
import type { Note } from "@/components/Notes";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };

const NOT_LOGGED_IN = "You're logged out. Refresh the page and log in again.";

/**
 * The server Supabase client (acting as the logged-in user, so RLS applies)
 * plus that user's id, or null when nobody is logged in.
 *
 * Every query below also filters by user_id. RLS already limits each user to
 * their own notes; the explicit filter is defence in depth, so a disabled or
 * missing policy can't expose or change another user's notes.
 */
async function getUserClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { supabase, userId: user.id } : null;
}

export async function createNoteAction(input: unknown): Promise<ActionResult<Note>> {
  const parsed = createNoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

  const session = await getUserClient();
  if (!session) return { ok: false, message: NOT_LOGGED_IN };
  const { supabase, userId } = session;

  // Weather in WEATHER_CITY right now, from the shared cache. Null on any
  // failure, in which case the note is saved without a stamp.
  const stamp = await getWeatherStamp();

  // user_id is set from the verified session (never from client input; the
  // schema rejects a user_id field). RLS's with check also requires it.
  const { data, error } = await runDb<Note>(getSimulateDbError().writes, () =>
    supabase
      .from("notes")
      .insert({ ...parsed.data, ...stamp, user_id: userId })
      .select()
      .single(),
  );
  if (error || !data) {
    logDevError("create note (server action)", error);
    return { ok: false, message: friendly.saveNote };
  }
  return { ok: true, data };
}

export async function updateNoteAction(input: unknown): Promise<ActionResult<Note>> {
  const parsed = updateNoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

  const session = await getUserClient();
  if (!session) return { ok: false, message: NOT_LOGGED_IN };
  const { supabase, userId } = session;

  const { id, title, content } = parsed.data;
  const { data, error } = await runDb<Note>(getSimulateDbError().writes, () =>
    supabase
      .from("notes")
      .update({ title, content })
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .single(),
  );
  if (error || !data) {
    // Also covers "no row": the id isn't this user's (RLS hides it).
    logDevError("update note (server action)", error);
    return { ok: false, message: friendly.saveNote };
  }
  return { ok: true, data };
}

export async function deleteNoteAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = deleteNoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

  const session = await getUserClient();
  if (!session) return { ok: false, message: NOT_LOGGED_IN };
  const { supabase, userId } = session;

  // .select() returns the deleted rows. A delete that matches nothing (a note
  // that isn't this user's, or one already deleted) is not an error to
  // Postgres, so check that exactly one row was actually removed.
  const { data, error } = await runDb<{ id: string }[]>(getSimulateDbError().writes, () =>
    supabase.from("notes").delete().eq("id", parsed.data.id).eq("user_id", userId).select("id"),
  );
  if (error || data?.length !== 1) {
    logDevError(
      "delete note (server action)",
      error ?? new Error(`Delete matched ${data?.length ?? 0} rows (expected 1)`),
    );
    return { ok: false, message: friendly.deleteNote };
  }
  return { ok: true, data: { id: parsed.data.id } };
}
