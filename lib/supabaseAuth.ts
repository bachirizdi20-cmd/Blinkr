const SUPABASE_URL = "https://cwedxlfrhzsgfgkywlxx.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_hh_ZB_pLfI9mj611p1LNVQ_oAsO_4gu";

type SupabaseAuthResponse = {
  access_token?: string;
  msg?: string;
  message?: string;
  error_description?: string;
  error?: string;
  code?: string;
};

async function authRequest(path: string, body: Record<string, unknown>): Promise<SupabaseAuthResponse> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({})) as SupabaseAuthResponse;
  if (!response.ok) {
    const message = result.msg || result.message || result.error_description || result.error || "Supabase authentication failed";
    const error = new Error(message) as Error & { code?: string };
    error.code = result.code || result.error || String(response.status);
    throw error;
  }
  return result;
}

export async function signInWithPassword(email: string, password: string): Promise<{ accessToken: string }> {
  const result = await authRequest("token?grant_type=password", { email, password });
  if (!result.access_token) throw new Error("Supabase did not return an access token");
  return { accessToken: result.access_token };
}

export async function signUpWithPassword(email: string, password: string, name: string): Promise<{ accessToken?: string }> {
  const result = await authRequest("signup", { email, password, data: { full_name: name } });
  return { accessToken: result.access_token };
}

export async function resendSignupConfirmation(email: string): Promise<void> {
  await authRequest("resend", { type: "signup", email });
}


/**
 * Build the hosted Supabase OAuth URL. The same Web OAuth client works for
 * browser sign-in and the Android browser/deep-link flow.
 */
export function createGoogleOAuthUrl(redirectTo: string): string {
  const url = new URL(`${SUPABASE_URL}/auth/v1/authorize`);
  url.searchParams.set("provider", "google");
  url.searchParams.set("redirect_to", redirectTo);
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

/**
 * Read the Supabase implicit-flow access token from the redirect URL without
 * logging or persisting provider tokens in the URL or application logs.
 */
export function getSupabaseAccessTokenFromUrl(callbackUrl: string): string {
  const url = new URL(callbackUrl);
  const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
  const accessToken = fragment.get("access_token") || url.searchParams.get("access_token");
  const error = fragment.get("error_description") || fragment.get("error")
    || url.searchParams.get("error_description") || url.searchParams.get("error");
  if (error) throw new Error(error);
  if (!accessToken || accessToken.length < 20) {
    throw new Error("Supabase OAuth callback did not contain an access token");
  }
  return accessToken;
}
