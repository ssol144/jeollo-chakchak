'use client';
import * as React from 'react';
import type { UserDTO } from '@jeollo/shared';
import { api } from './api';

interface AuthState {
  user: UserDTO | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = React.createContext<AuthState>({
  user: null,
  loading: true,
  refresh: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<UserDTO | null>(null);
  const [loading, setLoading] = React.useState(true);
  const refresh = React.useCallback(async () => {
    try {
      setUser(await api.get<UserDTO>('/api/me'));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);
  React.useEffect(() => {
    void refresh();
  }, [refresh]);
  const logout = React.useCallback(async () => {
    await api.post('/api/auth/logout').catch(() => undefined);
    setUser(null);
    window.location.href = '/login';
  }, []);
  return <Ctx.Provider value={{ user, loading, refresh, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => React.useContext(Ctx);
