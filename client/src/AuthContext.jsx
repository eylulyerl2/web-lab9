import { useCallback, useEffect, useMemo, useState } from 'react';
import * as authApi from './api/auth.js';
import { setAuthToken, setUnauthorizedHandler } from './api/request.js';
import { AuthContext } from './useAuth.js';

const STORAGE_KEY = 'readingList.session';

// Reads the saved session. Only the token and the user object are ever stored, never the password.
// localStorage can be missing or throw (for example in a private window), so every access is guarded.
function readSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved.token === 'string' && saved.user && typeof saved.user === 'object') {
      return { token: saved.token, user: saved.user };
    }
  } catch {
    // Unreadable or no storage: start without a session.
  }
  return null;
}

function writeSession(session) {
  try {
    if (session) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: session.token, user: session.user }));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage is not available: the session still works until the page is reloaded.
  }
}

// Read once when the app starts, and hand the token to the request helper right away,
// so even the very first request of a reloaded page is sent with it.
const initialSession = readSession();
setAuthToken(initialSession?.token ?? null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(initialSession);
  // A short message for the login page, for example after the session has expired.
  const [notice, setNotice] = useState(null);

  const saveSession = useCallback((next) => {
    setAuthToken(next?.token ?? null);
    writeSession(next);
    setSession(next);
  }, []);

  const login = useCallback(
    async (email, password) => {
      const { token, user } = await authApi.login(email, password);
      saveSession({ token, user });
      setNotice(null);
      return user;
    },
    [saveSession]
  );

  // Creates the account, then logs in with the same credentials.
  const register = useCallback(
    async (email, password) => {
      await authApi.register(email, password);
      return login(email, password);
    },
    [login]
  );

  const logout = useCallback(
    (message = null) => {
      saveSession(null);
      setNotice(message);
    },
    [saveSession]
  );

  const clearNotice = useCallback(() => setNotice(null), []);

  // Replaces the stored user with a fresh copy from GET /api/me (for example after a role change).
  const updateUser = useCallback(
    (user) => {
      setSession((current) => {
        if (!current) return current;
        const next = { token: current.token, user };
        writeSession(next);
        return next;
      });
    },
    []
  );

  // When the API answers 401 for a token we sent, the session is over: log out and say why.
  useEffect(() => {
    setUnauthorizedHandler(() => logout('Your session has expired. Please log in again.'));
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      login,
      register,
      logout,
      updateUser,
      notice,
      clearNotice,
    }),
    [session, login, register, logout, updateUser, notice, clearNotice]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}