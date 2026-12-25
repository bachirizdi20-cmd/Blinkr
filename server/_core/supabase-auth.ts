import { TRPCError } from "@trpc/server";
import { ENV } from "./env";

export type SupabaseIdentity = {
  id: string;
  email: string;
  name: string | null;
};

export async function verifySupabaseAccessToken(accessToken: string): Promise<SupabaseIdentity> {
  if (!ENV.supabaseUrl || !ENV.supabasePublishableKey) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Supabase authentication is not configured" });
  }

  try {
    const response = await fetch(`${ENV.supabaseUrl.replace(/\/$/, "")}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: ENV.supabasePublishableKey,
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Supabase rejected the access token (${response.status})`);

    const user = await response.json() as {
      id?: unknown;
      email?: unknown;
      email_confirmed_at?: unknown;
      confirmed_at?: unknown;
      user_metadata?: { full_name?: unknown; name?: unknown };
    };
    if (typeof user.id !== "string" || typeof user.email !== "string" || !(user.email_confirmed_at || user.confirmed_at)) {
      throw new Error("Supabase identity is missing a confirmed email");
    }

    const metadataName = user.user_metadata?.full_name ?? user.user_metadata?.name;
    return {
      id: user.id,
      email: user.email.trim().toLowerCase(),
      name: typeof metadataName === "string" ? metadataName.trim().slice(0, 80) : null,
    };
  } catch (error) {
    console.warn("[Auth] Supabase token verification failed", error instanceof Error ? error.message : "unknown error");
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Supabase sign-in is invalid or the email is not verified" });
  }
}
