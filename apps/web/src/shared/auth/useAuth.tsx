import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { authApi, type AccountType, type RegisterOptions, type User } from '@cabmora/api-client';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (
    email: string,
    firstName: string,
    lastName: string,
    password: string,
    accountType?: AccountType,
    options?: RegisterOptions,
  ) => Promise<User>;
  logout: () => Promise<void>;
  /** Re-read the session — for flows that set the cookie outside `login`. */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // The session lives in an HttpOnly cookie, so the app cannot inspect it — it
  // has to ask. One /auth/me on mount: a 200 means signed in, a 401 means not,
  // and either way `loading` clears. The old version short-circuited on a
  // readable localStorage token, which is exactly the readability we gave up
  // on purpose.
  const refresh = useCallback(async () => {
    try {
      setUser(await authApi.fetchMe());
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        try {
          const bc = new BroadcastChannel('cabmora-auth-sync');
          bc.postMessage({ type: 'refresh' });
          bc.close();
        } catch {
          // ignore
        }
      }
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      authApi
        .fetchMe()
        .then((me) => {
          if (!cancelled) setUser(me);
        })
        .catch(() => {
          if (!cancelled) setUser(null);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };
    sync();

    let bc: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        bc = new BroadcastChannel('cabmora-auth-sync');
        bc.onmessage = () => sync();
      } catch {
        bc = null;
      }
    }
    const onFocus = () => sync();
    window.addEventListener('focus', onFocus);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
      bc?.close();
    };
  }, []);

  const clearAccountCaches = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.sessionStorage.removeItem('cabmora_creator_briefing_seen_v2');
    window.sessionStorage.removeItem('cabmora_client_briefing_seen_v1');
    const staleLocalKeys = [
      'cabmora_creator_studio_bookings_live_v1',
      'cabmora_brief_dismissed_message_ids_v1',
      'cabmora_saved_gallery_template_v1',
      'cabmora_invoices_v1',
      'cabmora_messages_v1',
      'cabmora_calls_v1',
      'cabmora_bookings_v1',
      'cabmora_team_v1',
      'cabmora_referrals_v1',
      'cabmora_new_clients_v1',
      'cabmora_community_feed_v3',
    ];
    for (const key of staleLocalKeys) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await authApi.login(email, password);
    clearAccountCaches();
    setUser(result.user);
    return result.user;
  }, [clearAccountCaches]);

  const register = useCallback(
    async (
      email: string,
      firstName: string,
      lastName: string,
      password: string,
      accountType: AccountType = 'customer',
      options?: RegisterOptions,
    ) => {
      await authApi.register(email, firstName, lastName, password, accountType, options);
      const result = await authApi.login(email, password);
      clearAccountCaches();
      setUser(result.user);
      return result.user;
    },
    [clearAccountCaches],
  );

  const logout = useCallback(async () => {
    // Only the server can clear an HttpOnly cookie, so signing out is a request
    // rather than a local delete. Clear locally regardless — a failed logout
    // should still drop the user out of the UI.
    try {
      await authApi.logout();
    } finally {
      clearAccountCaches();
      setUser(null);
    }
  }, [clearAccountCaches]);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
