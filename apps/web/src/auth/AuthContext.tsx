import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { logoutUser, type AuthTokenResponse, type AuthUser } from "../lib/api";

const STORAGE_KEY = "ifind_web_session";

interface StoredSession {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

interface AuthContextValue {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  setSession: (res: AuthTokenResponse) => void;
  updateUser: (user: AuthUser) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed.accessToken || !parsed.refreshToken || !parsed.user) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<StoredSession | null>(() => readStoredSession());

  const setSession = useCallback((res: AuthTokenResponse) => {
    const next: StoredSession = {
      accessToken: res.access_token,
      refreshToken: res.refresh_token,
      user: res.user,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSessionState(next);
  }, []);

  const updateUser = useCallback((user: AuthUser) => {
    setSessionState((prev) => {
      if (!prev) return prev;
      const next = { ...prev, user };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const signOut = useCallback(async () => {
    const currentRefresh = session?.refreshToken;
    window.localStorage.removeItem(STORAGE_KEY);
    setSessionState(null);
    if (currentRefresh) {
      await logoutUser(currentRefresh).catch(() => undefined);
    }
  }, [session?.refreshToken]);

  return (
    <AuthContext.Provider
      value={{
        accessToken: session?.accessToken ?? null,
        refreshToken: session?.refreshToken ?? null,
        user: session?.user ?? null,
        setSession,
        updateUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
