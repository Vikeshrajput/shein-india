"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { readStorageSnapshot, subscribeToStorage, writeStorageSnapshot } from "@/components/localStorageStore";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  mobile?: string | null;
  role?: string;
  created_at?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  error: string;
  authenticate: (token: string, user: AuthUser) => void;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== "object") return false;
  const user = value as Partial<AuthUser>;
  return (
    Number.isInteger(user.id) &&
    typeof user.email === "string" &&
    typeof user.name === "string" &&
    (user.mobile === undefined || user.mobile === null || typeof user.mobile === "string")
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const token = useSyncExternalStore(
    (callback) => subscribeToStorage("shein_token", callback),
    () => readStorageSnapshot("shein_token"),
    () => undefined,
  );
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const [session, setSession] = useState<{ token: string; user: AuthUser } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (typeof token !== "string" || !token || verifiedToken === token) return;
    let active = true;

    void fetch(`${apiBaseUrl}/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!active) return;
        if (response.status === 401) {
          writeStorageSnapshot("shein_token", null);
          setSession(null);
          setVerifiedToken(null);
          setError("Your session expired. Please log in again.");
          return;
        }
        if (!response.ok || !isAuthUser(result)) {
          throw new Error("Unable to verify your account right now.");
        }
        setSession({ token, user: result });
        setVerifiedToken(token);
        setError("");
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to verify your account right now.",
        );
        setVerifiedToken(token);
      });

    return () => {
      active = false;
    };
  }, [token, verifiedToken]);

  const authenticate = useCallback((authToken: string, authenticatedUser: AuthUser) => {
    setSession({ token: authToken, user: authenticatedUser });
    setVerifiedToken(authToken);
    setError("");
    writeStorageSnapshot("shein_token", authToken);
  }, []);

  const signOut = useCallback(() => {
    setSession(null);
    setVerifiedToken(null);
    setError("");
    writeStorageSnapshot("shein_token", null);
  }, []);

  const user =
    typeof token === "string" && session?.token === token ? session.user : null;
  const isLoading = token === undefined || (!!token && verifiedToken !== token);

  return (
    <AuthContext.Provider value={{ user, isLoading, error, authenticate, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
