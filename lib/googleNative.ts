import {
  GoogleOneTapSignIn,
  isCancelledResponse,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
  statusCodes,
} from "react-native-nitro-google-signin";

export const googleStatusCodes = statusCodes;

export function configureGoogleNative(webClientId: string) {
  const normalizedWebClientId = webClientId.trim();
  if (!normalizedWebClientId) {
    throw new Error("Google Web OAuth client ID is missing.");
  }
  GoogleOneTapSignIn.configure({
    webClientId: normalizedWebClientId,
    scopes: ["openid", "profile", "email"],
  });
}

export async function signInWithGoogleNative(): Promise<string | null> {
  await GoogleOneTapSignIn.checkPlayServices();
  // Credential Manager first tries a saved credential. If none exists, fall
  // back to the account picker instead of calling createAccount directly.
  // Calling createAccount alone can return a non-session response on Android.
  let response = await GoogleOneTapSignIn.signIn();
  if (isNoSavedCredentialFoundResponse(response)) {
    response = await GoogleOneTapSignIn.createAccount();
  }
  if (isNoSavedCredentialFoundResponse(response)) {
    response = await GoogleOneTapSignIn.presentExplicitSignIn();
  }
  if (isCancelledResponse(response)) {
    const error = new Error("Google Android returned a cancelled result after account selection. The release APK signing SHA-1 is likely missing from the Android OAuth client.") as Error & { code?: string };
    error.code = "GOOGLE_ANDROID_OAUTH_SHA1_MISMATCH";
    throw error;
  }
  if (!isSuccessResponse(response)) {
    throw new Error("Google did not return a successful sign-in response.");
  }
  const idToken = response.data?.idToken;
  if (typeof idToken !== "string" || idToken.length < 100) {
    throw new Error("Google sign-in completed without returning a valid ID token. Check the Web OAuth client ID and Android OAuth configuration.");
  }
  return idToken;
}
