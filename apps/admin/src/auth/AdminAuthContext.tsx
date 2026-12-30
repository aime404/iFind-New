import { createContext, useContext, useState, type ReactNode } from "react";
import { adminLogin, type AdminAuthResponse } from "../lib/api";

export const ADMIN_TOKEN_KEY = "ifind_admin_token";
export const ADMIN_ROLE_KEY = "ifind_admin_role";
export const ADMIN_NAME_KEY = "ifind_admin_name";

interface AdminAuthContextValue {
  token: string | null;
  role: string | null;
  fullName: string | null;
  signIn: (email: string, password: string) => Promise<AdminAuthResponse>;
  signOut: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [role, setRole] = useState<string | null>(() => window.localStorage.getItem(ADMIN_ROLE_KEY));
  const [fullName, setFullName] = useState<string | null>(() => window.localStorage.getItem(ADMIN_NAME_KEY));

  const signIn = async (email: string, password: string) => {
    const res = await adminLogin(email, password);
    window.localStorage.setItem(ADMIN_TOKEN_KEY, res.access_token);
    window.localStorage.setItem(ADMIN_ROLE_KEY, res.user.role);
    window.localStorage.setItem(ADMIN_NAME_KEY, res.user.full_name);
    setToken(res.access_token);
    setRole(res.user.role);
    setFullName(res.user.full_name);
    return res;
  };

  const signOut = () => {
    window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    window.localStorage.removeItem(ADMIN_ROLE_KEY);
    window.localStorage.removeItem(ADMIN_NAME_KEY);
    setToken(null);
    setRole(null);
    setFullName(null);
  };

  return (
    <AdminAuthContext.Provider value={{ token, role, fullName, signIn, signOut }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used within AdminAuthProvider");
  return ctx;
}
