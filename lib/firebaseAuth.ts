import { deleteUser, getAuth, signOut } from "firebase/auth";
import { firebaseApp } from "./firebaseApp";

export const firebaseAuth = getAuth(firebaseApp);

export async function signOutFirebase() {
  await signOut(firebaseAuth);
}


export async function deleteFirebaseAccount() {
  const currentUser = firebaseAuth.currentUser;
  if (!currentUser) return false;
  await deleteUser(currentUser);
  return true;
}
