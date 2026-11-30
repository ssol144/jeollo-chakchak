import * as React from 'react';
import type { AuthResponse, UserDTO } from '@jeollo/shared';
import { api, hasToken, logoutRemote, platform, saveTokens, setLogoutHandler } from './api';

interface AuthCtx {
  user: UserDTO | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const Ctx = React.createContext<AuthCtx>(null as unknown as AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<UserDTO | null>(null);
  const [loading, setLoading] = React.useState(true);

  const refreshUser = React.useCallback(async () => {
    try {
      setUser((await hasToken()) ? await api.get<UserDTO>('/api/me') : null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    setLogoutHandler(() => setUser(null));
    void refreshUser();
  }, [refreshUser]);

  const value: AuthCtx = {
    user,
    loading,
    refreshUser,
    login: async (email, password) => {
      const r = await api.post<AuthResponse>('/api/auth/login', { email, password, platform });
      await saveTokens(r);
      setUser(r.user);
    },
    signup: async (name, email, password) => {
      const r = await api.post<AuthResponse>('/api/auth/signup', {
        name,
        email,
        password,
        agreeTerms: true,
        platform,
      });
      await saveTokens(r);
      setUser(r.user);
    },
    logout: async () => {
      await logoutRemote();
      setUser(null);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => React.useContext(Ctx);
