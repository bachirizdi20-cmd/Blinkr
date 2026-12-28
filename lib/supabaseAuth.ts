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


export async function signInWithGoogleIdToken(idToken: string): Promise<{ accessToken: string }> {
  const result = await authRequest("token?grant_type=id_token", {
    provider: "google",
    id_token: idToken,
  });
  if (!result.access_token) throw new Error("Supabase did not return an access token");
  return { accessToken: result.access_token };
}

export function getGoogleOAuthUrl(redirectTo: string): string {
  const params = new URLSearchParams({
    provider: "google",
    redirect_to: redirectTo,
    flow_type: "implicit",
  });
  return `${SUPABASE_URL}/auth/v1/authorize?${params.toString()}`;
}

export function consumeSupabaseOAuthAccessToken(): string | null {
  if (typeof window === "undefined" || !window.location.hash) return null;
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const accessToken = hash.get("access_token");
  if (accessToken) {
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  }
  return accessToken;
}
