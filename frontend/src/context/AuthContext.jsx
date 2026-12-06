import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../api/authApi';
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(AUTH_TOKEN_KEY));
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(AUTH_USER_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [initializing, setInitializing] = useState(() => Boolean(localStorage.getItem(AUTH_TOKEN_KEY)));

  const persistSession = useCallback((authData) => {
    localStorage.setItem(AUTH_TOKEN_KEY, authData.token);
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(authData.user));
    setToken(authData.token);
    setUser(authData.user);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const handleExpired = () => logout();
    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, [logout]);

  useEffect(() => {
    let active = true;
    const verifyExistingToken = async () => {
      if (!token) {
        if (active) setInitializing(false);
        return;
      }
      try {
        const res = await authApi.getCurrentUser();
        if (active && res?.data) {
          localStorage.setItem(AUTH_USER_KEY, JSON.stringify(res.data));
          setUser(res.data);
        }
      } catch (err) {
        if (active && err.status === 401) {
          logout();
        }
      } finally {
        if (active) setInitializing(false);
      }
    };
    verifyExistingToken();
    return () => {
      active = false;
    };
  }, [token, logout]);

  const login = async (credentials) => {
    const res = await authApi.login(credentials);
    persistSession(res.data);
    return res.data;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    persistSession(res.data);
    return res.data;
  };

  const loginDemo = async () => {
    const res = await authApi.loginDemo();
    persistSession(res.data);
    return res.data;
  };

  const loginDemoAdmin = async () => {
    const res = await authApi.loginDemoAdmin();
    persistSession(res.data);
    return res.data;
  };

  const loginWithGoogle = async (credential) => {
    const res = await authApi.loginWithGoogle(credential);
    persistSession(res.data);
    return res.data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        isAdmin: user?.role === 'ADMIN',
        initializing,
        login,
        register,
        loginDemo,
        loginDemoAdmin,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
