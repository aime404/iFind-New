import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchMyProfile, logoutUser, type MobileAuthResponse, type MobileUserProfile } from "../services/api";
import { clearSessionTokens, getAccessToken, getRefreshToken, saveSessionTokens } from "../services/secureStorage";

interface MobileAuthContextValue {
  accessToken: string | null;
  profile: MobileUserProfile | null;
  loading: boolean;
  setSession: (auth: MobileAuthResponse) => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<MobileAuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<MobileUserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (token: string) => {
    try {
      const prof = await fetchMyProfile(token);
      setProfile(prof);
    } catch {
      await clearSessionTokens();
      setAccessToken(null);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getAccessToken()
      .then(async (tok) => {
        if (!active) return;
        if (tok) {
          setAccessToken(tok);
          await loadProfile(tok);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadProfile]);

  const setSession = useCallback(
    async (auth: MobileAuthResponse) => {
      await saveSessionTokens(auth.access_token, auth.refresh_token);
      setAccessToken(auth.access_token);
      await loadProfile(auth.access_token);
    },
    [loadProfile]
  );

  const refreshProfile = useCallback(async () => {
    if (!accessToken) return;
    await loadProfile(accessToken);
  }, [accessToken, loadProfile]);

  const signOut = useCallback(async () => {
    const refresh = await getRefreshToken();
    if (accessToken && refresh) {
      await logoutUser(accessToken, refresh).catch(() => undefined);
    }
    await clearSessionTokens();
    setAccessToken(null);
    setProfile(null);
  }, [accessToken]);

  return (
    <AuthContext.Provider value={{ accessToken, profile, loading, setSession, refreshProfile, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useMobileAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useMobileAuth must be used inside AuthProvider");
  return ctx;
}
