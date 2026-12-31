import { TRPCError } from "@trpc/server";
import { ENV } from "./env";

export type SupabaseIdentity = {
  id: string;
  email: string;
  name: string | null;
};

type SupabaseUserResponse = {
  id?: unknown;
  email?: unknown;
  email_confirmed_at?: unknown;
  confirmed_at?: unknown;
  user_metadata?: { full_name?: unknown; name?: unknown };
};

export async function verifySupabaseAccessToken(accessToken: string): Promise<SupabaseIdentity> {
  if (!ENV.supabaseUrl || !ENV.supabasePublishableKey) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Supabase authentication is not configured on the Blinkr server",
    });
  }

  let response: Response;
  try {
    response = await fetch(`${ENV.supabaseUrl.replace(/\/$/, "")}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: ENV.supabasePublishableKey,
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new TRPCError({ code: "TIMEOUT", message: "Supabase identity verification timed out" });
    }
    throw new TRPCError({ code: "BAD_GATEWAY", message: "Could not reach Supabase to verify the sign-in" });
  }

  if (!response.ok) {
    // Do not log or return the access token or the full provider response.
    if (response.status === 401 || response.status === 403) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Supabase access token is invalid or expired" });
    }
    if (response.status === 429) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Supabase authentication is rate limited" });
    }
    if (response.status >= 500) {
      throw new TRPCError({ code: "BAD_GATEWAY", message: "Supabase authentication service is temporarily unavailable" });
    }
    throw new TRPCError({ code: "BAD_REQUEST", message: `Supabase rejected the authentication request (${response.status})` });
  }

  let user: SupabaseUserResponse;
  try {
    user = await response.json() as SupabaseUserResponse;
  } catch {
    throw new TRPCError({ code: "BAD_GATEWAY", message: "Supabase returned an unreadable identity response" });
  }

  if (typeof user.id !== "string" || typeof user.email !== "string") {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Supabase did not return a valid user identity" });
  }
  if (!(user.email_confirmed_at || user.confirmed_at)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Supabase email confirmation is required before signing in" });
  }

  const metadataName = user.user_metadata?.full_name ?? user.user_metadata?.name;
  return {
    id: user.id,
    email: user.email.trim().toLowerCase(),
    name: typeof metadataName === "string" ? metadataName.trim().slice(0, 80) : null,
  };
}
