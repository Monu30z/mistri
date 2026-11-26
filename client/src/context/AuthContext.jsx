import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from '../api/client.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  useEffect(() => {
    if (!tokenStore.get()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onExpired = () => {
      tokenStore.clear();
      setUser(null);
    };
    window.addEventListener('mistri:unauthorized', onExpired);
    return () => window.removeEventListener('mistri:unauthorized', onExpired);
  }, []);

  const authenticate = useCallback(async (path, body) => {
    const d = await api(path, { method: 'POST', body });
    tokenStore.set(d.token);
    setUser(d.user);
    return d.user;
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login: (email, password) => authenticate('/auth/login', { email, password }),
      register: (data) => authenticate('/auth/register', data),
      logout: () => {
        tokenStore.clear();
        setUser(null);
      },
      updateProfile: async (patch) => {
        const d = await api('/auth/me', { method: 'PATCH', body: patch });
        setUser(d.user);
        return d.user;
      },
    }),
    [user, loading, authenticate]
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
