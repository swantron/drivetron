"use client";

import { createContext, useEffect, useState } from "react";
import { onIdTokenChanged, type User } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/config";
// Notes a Google Play app launch on the first page load, before redirects drop the launch URL
import "@/lib/platform";

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  /** Started without an account (`startWithoutAccount`): the log is only in this browser until it's saved */
  anonymous: boolean;
}

export const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  anonymous: false,
});

/** localStorage key: "1" while this browser has a signed-in user. Read by an inline script on "/". */
export const SIGNED_IN_HINT = "drivetron.signedIn";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [anonymous, setAnonymous] = useState(false);

  useEffect(() => {
    // onIdTokenChanged rather than onAuthStateChanged: saving an anonymous log links an account to the
    // same user, which only shows up as a new token (isAnonymous flips on the same User object)
    const unsubscribe = onIdTokenChanged(getFirebaseAuth(), (u) => {
      setUser(u);
      setAnonymous(!!u?.isAnonymous);
      setLoading(false);
      // Lets the public landing page send a signed-in visitor (or an installed app that still
      // opens at "/") straight to the app before painting, instead of flashing the marketing page.
      try {
        if (u) localStorage.setItem(SIGNED_IN_HINT, "1");
        else localStorage.removeItem(SIGNED_IN_HINT);
      } catch {
        // Private mode: the landing page still redirects once auth resolves
      }
    });
    return unsubscribe;
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, anonymous }}>
      {children}
    </AuthContext.Provider>
  );
}
