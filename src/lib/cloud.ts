// Firebase is loaded lazily so local mode never downloads it.
import type { User } from "firebase/auth";
import type { Firestore } from "firebase/firestore";

const env = import.meta.env;
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};
export const cloudEnabled = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.authDomain);
export const allowedEmails = String(env.VITE_ALLOWED_EMAILS ?? "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

export const isAllowed = (u: User | null) =>
  !!u && !!u.email && (allowedEmails.length === 0 || allowedEmails.includes(u.email.toLowerCase()));

let cached: Promise<{ auth: import("firebase/auth").Auth; db: Firestore }> | null = null;

export function firebase() {
  if (!cached) {
    cached = (async () => {
      const [{ initializeApp }, authMod, fsMod] = await Promise.all([
        import("firebase/app"),
        import("firebase/auth"),
        import("firebase/firestore"),
      ]);
      const app = initializeApp(firebaseConfig as Record<string, string>);
      const auth = authMod.getAuth(app);
      let db: Firestore;
      try {
        // Offline-first: reads and writes work without a network and sync later.
        db = fsMod.initializeFirestore(app, {
          localCache: fsMod.persistentLocalCache({ tabManager: fsMod.persistentMultipleTabManager() }),
        });
      } catch {
        db = fsMod.getFirestore(app);
      }
      return { auth, db };
    })();
  }
  return cached;
}

export async function signInWithGoogle() {
  const { auth } = await firebase();
  const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } = await import("firebase/auth");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment" || code === "auth/cancelled-popup-request")
      await signInWithRedirect(auth, provider);
    else if (code !== "auth/popup-closed-by-user") throw e;
  }
}

export async function signOutUser() {
  const { auth } = await firebase();
  const { signOut } = await import("firebase/auth");
  await signOut(auth);
}

export async function watchAuth(cb: (u: User | null) => void) {
  const { auth } = await firebase();
  const { onAuthStateChanged, getRedirectResult } = await import("firebase/auth");
  getRedirectResult(auth).catch(() => undefined);
  return onAuthStateChanged(auth, cb);
}
