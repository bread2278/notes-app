"use server";

// Log in and sign up run on the server so every attempt can be rate limited
// (lib/rate-limit.ts) and validated before it reaches Supabase Auth. Like all
// Server Actions these are public POST endpoints, so they never trust input.
// GitHub sign-in stays in the browser (it's a redirect, not a password check).

import { friendly, logDevError } from "@/lib/errors";
import { accountKey, clientIp, rateLimitAll, waitText } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { credentialsSchema, firstIssue } from "@/lib/validation";
import type { ActionResult } from "@/app/actions/notes";

const tooMany = (what: string, seconds: number) =>
  `Too many ${what}. Please wait ${waitText(seconds)} and try again.`;

export async function logInAction(input: unknown): Promise<ActionResult<null>> {
  // Count the attempt before anything else, so junk requests are limited too.
  const ip = await clientIp();
  const email =
    typeof input === "object" && input && "email" in input ? String(input.email) : "";
  const limit = await rateLimitAll([
    ["loginByIp", ip],
    ["loginByAccount", accountKey(email)],
  ]);
  if (!limit.success) return { ok: false, message: tooMany("login attempts", limit.retryAfterSeconds) };

  const parsed = credentialsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

  // The server client writes the session cookies on success.
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    logDevError("log in (server action)", error);
    return { ok: false, message: friendly.logIn };
  }
  return { ok: true, data: null };
}

export async function signUpAction(
  input: unknown,
): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const limit = await rateLimitAll([["signupByIp", await clientIp()]]);
  if (!limit.success) return { ok: false, message: tooMany("sign-up attempts", limit.retryAfterSeconds) };

  const parsed = credentialsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp(parsed.data);
  if (error) {
    logDevError("sign up (server action)", error);
    return { ok: false, message: friendly.signUp };
  }
  // No session means Supabase wants the email confirmed first.
  return { ok: true, data: { needsConfirmation: !data.session } };
}
