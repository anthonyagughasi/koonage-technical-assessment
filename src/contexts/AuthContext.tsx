import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi, setInMemoryToken, setOnUnauthorized } from '../services/api';
import type { UserProfile, UserRole } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  isDemo: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  enterDemo: (role: UserRole) => Promise<UserProfile>;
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
  const [isDemo, setIsDemo] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();

  const refreshUser = useCallback(async () => {
    try {
      const data = await authApi.me();
      setUser(data.user);
      setIsDemo(Boolean(data.is_demo));
    } catch {
      setUser(null);
      setIsDemo(false);
      setInMemoryToken(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setOnUnauthorized(() => {
      setUser(null);
      setIsDemo(false);
      queryClient.clear();
    });

    (async () => {
      try {
        const data = await authApi.me();
        if (active) {
          setUser(data.user);
          setIsDemo(Boolean(data.is_demo));
        }
      } catch {
        if (active) {
          setUser(null);
          setIsDemo(false);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
      setOnUnauthorized(null);
    };
  }, [queryClient]);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await authApi.login({ email, password });
      setInMemoryToken(data.token);
      setUser(data.user);
      setIsDemo(false);
      queryClient.clear();
      return data.user;
    },
    [queryClient]
  );

  const enterDemo = useCallback(
    async (role: UserRole) => {
      const data = await authApi.demo(role);
      setInMemoryToken(data.token);
      setUser(data.user);
      setIsDemo(true);
      queryClient.clear();
      return data.user;
    },
    [queryClient]
  );

  const register = useCallback(
    async (payload: {
      full_name: string;
      email: string;
      password: string;
      company?: string;
      phone?: string;
    }) => {
      const data = await authApi.register(payload);
      setInMemoryToken(data.token);
      setUser(data.user);
      setIsDemo(false);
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
      setInMemoryToken(null);
      setUser(null);
      setIsDemo(false);
      queryClient.clear();
    }
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isDemo,
        isLoading,
        login,
        enterDemo,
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
