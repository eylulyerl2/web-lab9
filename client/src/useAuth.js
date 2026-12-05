import { createContext, useContext } from 'react';

// The context object and the hook live in this plain module; the provider component is in AuthContext.jsx.
export const AuthContext = createContext(null);

// Gives any component the session: { user, token, login, register, logout, notice, clearNotice }.
export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return auth;
}