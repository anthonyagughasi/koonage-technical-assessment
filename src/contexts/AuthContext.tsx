import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { useQueryClient } from '@tanstack/react-query';
import { auth } from '../lib/firebase';
import { authApi, ensureUserProfile } from '../services/api';
import type { UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  loginWithGoogle: () => Promise<UserProfile>;
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    company?: string;
    phone?: string;
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: UserProfile | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();

  const refreshUser = useCallback(async () => {
    try {
      const fbUser = auth.currentUser;
      if (!fbUser) {
        setUser(null);
        return;
      }
      const profile = await ensureUserProfile(fbUser);
      setUser(profile);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (!fbUser) {
        setUser(null);
        queryClient.clear();
        setIsLoading(false);
        return;
      }

      try {
        const profile = await ensureUserProfile(fbUser);
        if (active) {
          setUser(profile);
        }
      } catch {
        if (active) {
          setUser(null);
          queryClient.clear();
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [queryClient]);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await authApi.login({ email, password });
      setUser(data.user);
      queryClient.clear();
      return data.user;
    },
    [queryClient]
  );

  const loginWithGoogle = useCallback(async () => {
    const data = await authApi.loginWithGoogle();
    setUser(data.user);
    queryClient.clear();
    return data.user;
  }, [queryClient]);

  const register = useCallback(
    async (payload: {
      full_name: string;
      email: string;
      password: string;
      company?: string;
      phone?: string;
    }) => {
      const data = await authApi.register(payload);
      setUser(data.user);
      queryClient.clear();
      return data.user;
    },
    [queryClient]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local state regardless of network state
    } finally {
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        loginWithGoogle,
        register,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
