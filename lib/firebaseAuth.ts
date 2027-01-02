import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { Platform } from "react-native";
import { firebaseApp } from "./firebaseApp";

export const firebaseAuth = getAuth(firebaseApp);

export async function signOutFirebase() {
  await signOut(firebaseAuth);
}

function requireVerifiedEmail(user: User) {
  if (!user.emailVerified) {
    const error = new Error("Firebase email address is not verified") as Error & { code: string };
    error.code = "auth/email-not-verified";
    throw error;
  }
}

export async function signInWithGoogleIdToken(googleIdToken: string): Promise<{ idToken: string; user: User }> {
  const credential = GoogleAuthProvider.credential(googleIdToken);
  const result = await signInWithCredential(firebaseAuth, credential);
  requireVerifiedEmail(result.user);
  return { idToken: await result.user.getIdToken(true), user: result.user };
}

export async function signInWithGoogleWeb(): Promise<{ idToken: string; user: User }> {
  const provider = new GoogleAuthProvider();
  provider.addScope("email");
  provider.addScope("profile");
  provider.setCustomParameters({ prompt: "select_account" });
  const result = await signInWithPopup(firebaseAuth, provider);
  requireVerifiedEmail(result.user);
  return { idToken: await result.user.getIdToken(true), user: result.user };
}

export async function signInWithFirebasePassword(email: string, password: string): Promise<{ idToken: string; user: User }> {
  const result = await signInWithEmailAndPassword(firebaseAuth, email, password);
  await result.user.reload();
  requireVerifiedEmail(result.user);
  return { idToken: await result.user.getIdToken(true), user: result.user };
}

export async function signUpWithFirebasePassword(email: string, password: string, name: string): Promise<void> {
  const result = await createUserWithEmailAndPassword(firebaseAuth, email, password);
  await updateProfile(result.user, { displayName: name });
  await sendEmailVerification(result.user);
  await signOut(firebaseAuth);
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(firebaseAuth, email);
}

export async function resendFirebaseVerification(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("Sign in to resend the verification email");
  await sendEmailVerification(user);
}
