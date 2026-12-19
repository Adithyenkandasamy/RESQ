import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CitizenApi, type CitizenUser } from '../api/citizen';
import { clearStoredToken, getStoredToken, setStoredToken } from '../api/client';

interface AuthContextValue {
  user: CitizenUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CitizenUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const token = await getStoredToken();
        if (!token) {
          setLoading(false);
          return;
        }
        const me = await CitizenApi.me();
        if (me.role !== 'CITIZEN') {
          await clearStoredToken();
          setUser(null);
        } else {
          setUser(me);
        }
      } catch {
        await clearStoredToken();
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const tokenRes = await CitizenApi.login(email.trim().toLowerCase(), password);
    await setStoredToken(tokenRes.access_token);
    const me = await CitizenApi.me();
    if (me.role !== 'CITIZEN') {
      await clearStoredToken();
      throw new Error('Please use a Citizen account for this app.');
    }
    setUser(me);
  }, []);

  const register = useCallback(
    async (email: string, password: string) => {
      await CitizenApi.register(email.trim().toLowerCase(), password);
      await login(email, password);
    },
    [login]
  );

  const logout = useCallback(async () => {
    await clearStoredToken();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
