import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { ApiError, authApi } from '../api/client.ts';
import type { LoginPayload, RegisterPayload, UserDTO } from '../types/api.ts';

interface AuthContextValue {
  user: UserDTO | null;
  loading: boolean;
  authNotice: string;
  sessionError: string;
  setUser: Dispatch<SetStateAction<UserDTO | null>>;
  login: (credentials: LoginPayload) => Promise<UserDTO>;
  register: (payload: RegisterPayload) => Promise<UserDTO>;
  logout: () => Promise<void>;
  clearSessionState: (notice?: string) => void;
  refreshUser: (signal?: AbortSignal) => Promise<UserDTO>;
  retrySession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SESSION_HINT_KEY = 'ptodo_session_hint';

function isProtectedPath(pathname: string): boolean {
  return (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/calendar') ||
    pathname.startsWith('/profile')
  );
}

function setSessionHint(active: boolean): void {
  try {
    if (active) {
      window.localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts.
  }
}

function hasSessionHint(): boolean {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function isTransientAuthFailure(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status >= 500;
  }
  return true;
}

function waitAbortable(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authNotice, setAuthNotice] = useState<string>('');
  const [sessionError, setSessionError] = useState<string>('');
  const [sessionAttempt, setSessionAttempt] = useState<number>(0);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function loadSession() {
      // Skip unnecessary /api/auth/me calls on public/guest routes when no session hint is present.
      if (!hasSessionHint() && !isProtectedPath(window.location.pathname)) {
        if (mounted) {
          setUser(null);
          setSessionError('');
          setLoading(false);
        }
        return;
      }

      setLoading(true);
      setSessionError('');
      try {
        const res = await authApi.me({ signal: controller.signal });
        if (mounted) {
          setSessionHint(true);
          setUser(res.user);
          setSessionError('');
        }
      } catch (err) {
        if (!mounted || (err instanceof DOMException && err.name === 'AbortError')) return;

        // Only clear auth on genuine 401/403; retry once before surfacing transient server/network drops.
        if (isTransientAuthFailure(err)) {
          try {
            await waitAbortable(600, controller.signal);
            const retryRes = await authApi.me({ signal: controller.signal });
            if (mounted) {
              setSessionHint(true);
              setUser(retryRes.user);
              setSessionError('');
            }
            return;
          } catch (retryErr) {
            if (!mounted || (retryErr instanceof DOMException && retryErr.name === 'AbortError')) {
              return;
            }
            if (isTransientAuthFailure(retryErr)) {
              setSessionError(
                'Unable to reach the server right now. Check your connection and retry.'
              );
              return;
            }
          }
        }

        if (mounted) {
          setSessionHint(false);
          setUser(null);
          setSessionError('');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void loadSession();
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [sessionAttempt]);

  const retrySession = useCallback(() => {
    setSessionAttempt((prev) => prev + 1);
  }, []);

  const login = useCallback(async (credentials: LoginPayload): Promise<UserDTO> => {
    const res = await authApi.login(credentials);
    setSessionHint(true);
    setAuthNotice('');
    setSessionError('');
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload): Promise<UserDTO> => {
    const res = await authApi.register(payload);
    setSessionHint(true);
    setAuthNotice('');
    setSessionError('');
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authApi.logout();
    } finally {
      setSessionHint(false);
      setAuthNotice('');
      setSessionError('');
      setUser(null);
    }
  }, []);

  const clearSessionState = useCallback((notice = '') => {
    setSessionHint(false);
    setAuthNotice(notice);
    setSessionError('');
    setUser(null);
  }, []);

  const refreshUser = useCallback(async (signal?: AbortSignal): Promise<UserDTO> => {
    const res = await authApi.me({ signal });
    setUser(res.user);
    return res.user;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      authNotice,
      sessionError,
      setUser,
      login,
      register,
      logout,
      clearSessionState,
      refreshUser,
      retrySession,
    }),
    [
      user,
      loading,
      authNotice,
      sessionError,
      login,
      register,
      logout,
      clearSessionState,
      refreshUser,
      retrySession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
