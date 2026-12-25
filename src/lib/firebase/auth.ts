import {
  deleteUser,
  EmailAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  linkWithCredential,
  linkWithPopup,
  sendSignInLinkToEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { clearIndexedDbPersistence, terminate } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseDb } from "./config";
import { PLAY_PACKAGE } from "@/lib/platform";

/**
 * A log can be started before signing in ("Start without an account" on the login page): the person
 * gets an anonymous Firebase account, which the rules treat like any other. Signing in later links
 * Google or email to that same account (same uid), so the family, its owner and its drives stay put.
 * Until then the log lives only in this browser, so the app asks for that before an unlock, and
 * signing out isn't offered.
 */
export async function startWithoutAccount() {
  return signInAnonymously(getFirebaseAuth());
}

/** The current user once persistence has restored it (currentUser is null until then) */
async function restoredUser(): Promise<User | null> {
  const auth = getFirebaseAuth();
  await auth.authStateReady();
  return auth.currentUser;
}

/**
 * Thrown when saving an anonymous log to a Google account or address that already has a Drivetron
 * account: Firebase won't merge two accounts, and signing in to the other one would leave this log
 * behind, so the person picks another account instead.
 */
export const ACCOUNT_EXISTS = "drivetron/account-exists";
/** Thrown when a save link (save=1) is opened where there's no anonymous log to save: another browser or phone */
export const SAVE_ELSEWHERE = "drivetron/save-elsewhere";

const alreadyUsed = (e: unknown) =>
  ["auth/credential-already-in-use", "auth/email-already-in-use", "auth/account-exists-with-different-credential"].includes(
    (e as { code?: string })?.code ?? ""
  );
const codeError = (code: string) => Object.assign(new Error(code), { code });

export async function signInWithGoogle() {
  const current = await restoredUser();
  if (current?.isAnonymous) {
    try {
      const cred = await linkWithPopup(current, new GoogleAuthProvider());
      await afterLink(cred.user);
      return cred;
    } catch (e) {
      throw alreadyUsed(e) ? codeError(ACCOUNT_EXISTS) : e;
    }
  }
  return signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
}

/**
 * Linking doesn't fire onAuthStateChanged (it's the same user), and the user's isAnonymous and email
 * change in place, so the token is refreshed to tell AuthProvider (it listens to onIdTokenChanged).
 */
async function afterLink(user: User) {
  await user.reload();
  await user.getIdToken(true);
}

/**
 * Google Play's reviewers can't make their own account or open an emailed link, so they get one
 * password account, created by hand in the Firebase console, with a made-up family
 * (`scripts/seed-review.mjs`). Typing this address in the email sign-in form asks for its password
 * instead of sending a link; nobody else sees a password field.
 */
export const REVIEW_EMAIL = "review@drivetron.app";

export function isReviewEmail(email: string): boolean {
  return email.trim().toLowerCase() === REVIEW_EMAIL;
}

export async function signInWithPassword(email: string, password: string) {
  return signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
}

export async function signOut() {
  return firebaseSignOut(getFirebaseAuth());
}

/**
 * Passwordless sign-in for families without a Google account: Firebase emails a one-time link that
 * comes back to `continueUrl` (/login, which finishes the sign-in). The address is remembered on this
 * device so the link opened here needn't ask for it again.
 */
const EMAIL_KEY = "drivetron.emailForSignIn";

/** The site's own domain, for sign-in links that open the Play app (`sendEmailSignInLink`) */
const APP_LINK_DOMAIN = "drivetron.app";

/**
 * `forPlayApp`: asked for in the Play app. By default the emailed link is on
 * mt-services-swantron.firebaseapp.com (Firebase refuses a custom action URL for this project), so
 * Android opens it in the default browser, whose storage isn't the app's Chrome, and the app stays
 * signed out. A link on drivetron.app (`linkDomain`, which only applies with an Android package) is
 * one Android hands to the app, which then follows it to the same sign-in page.
 */
export async function sendEmailSignInLink(email: string, continueUrl: string, forPlayApp = false) {
  const appLink = forPlayApp && window.location.hostname === APP_LINK_DOMAIN;
  await sendSignInLinkToEmail(getFirebaseAuth(), email, {
    url: continueUrl,
    handleCodeInApp: true,
    ...(appLink && { linkDomain: APP_LINK_DOMAIN, android: { packageName: PLAY_PACKAGE, installApp: false } }),
  });
  try {
    localStorage.setItem(EMAIL_KEY, email);
  } catch {
    // Opened on this device, the link will just ask for the address again
  }
}

export function isEmailSignInLink(href: string): boolean {
  return isSignInWithEmailLink(getFirebaseAuth(), href);
}

/** The address the link was sent to from this device, if any */
export function rememberedSignInEmail(): string | null {
  try {
    return localStorage.getItem(EMAIL_KEY);
  } catch {
    return null;
  }
}

/**
 * Finishes an emailed link. Opened where an anonymous log was started, it saves that log to the address
 * (links it) instead of signing in to a new, empty account. A link sent to save a log (save=1) that
 * opens anywhere else stops rather than signing in to an account without the log.
 */
export async function finishEmailSignIn(email: string, href: string, saving = false) {
  const current = await restoredUser();
  let cred;
  if (current?.isAnonymous) {
    try {
      cred = await linkWithCredential(current, EmailAuthProvider.credentialWithLink(email, href));
      await afterLink(cred.user);
    } catch (e) {
      throw alreadyUsed(e) ? codeError(ACCOUNT_EXISTS) : e;
    }
  } else if (saving && !current) {
    throw codeError(SAVE_ELSEWHERE);
  } else {
    cred = await signInWithEmailLink(getFirebaseAuth(), email, href);
  }
  try {
    localStorage.removeItem(EMAIL_KEY);
  } catch {
    // nothing to clear
  }
  return cred;
}

/**
 * Firebase only deletes an account that signed in recently (about five minutes), so the deletion page
 * asks for a fresh sign-in first instead of failing halfway through.
 */
const RECENT_MS = 4 * 60 * 1000;
export function signedInRecently(user: User, now: number): boolean {
  const at = Date.parse(user.metadata.lastSignInTime ?? "");
  return Number.isFinite(at) && now - at < RECENT_MS;
}

/** Deletes the signed-in Firebase Auth account, then this device's cached copy of the log and settings. */
export async function deleteMyAccount() {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error("Not signed in");
  try {
    await deleteUser(user);
  } catch (e) {
    // An anonymous account can't sign in again for Firebase's recent-sign-in check. Its log is already
    // deleted by now, so signing out leaves an empty account nobody can reach again.
    if (!(user.isAnonymous && (e as { code?: string })?.code === "auth/requires-recent-login")) throw e;
    await firebaseSignOut(getFirebaseAuth());
  }
  try {
    const db = getFirebaseDb();
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch {
    // Another tab still has the cache open; it holds nothing the deleted account can read
  }
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith("drivetron.")) localStorage.removeItem(key);
    sessionStorage.clear();
  } catch {
    // Storage blocked: nothing to clear
  }
}
