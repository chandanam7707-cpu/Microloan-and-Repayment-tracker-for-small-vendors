import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from '../api.js';
import { clearApiCache } from '../hooks/useApi.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setTok] = useState(getToken());

  useEffect(() => {
    if (!token) { setUser(null); return; }
    api('/auth/me').then(setUser).catch(() => {});
  }, [token]);

  const signIn = useCallback(({ token: t, user: u }) => {
    setToken(t); clearApiCache(); setUser(u); setTok(t);
  }, []);
  const signOut = useCallback(() => {
    setToken(null); clearApiCache(); setUser(null); setTok(null);
  }, []);

  const value = useMemo(() => ({ user, setUser, signIn, signOut, authed: !!token }), [user, signIn, signOut, token]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
