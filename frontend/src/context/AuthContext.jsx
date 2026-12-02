import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { api, getToken, setToken, touchActivity, getLastActivity } from '../api/client';

const AuthContext = createContext(null);
const INACTIVITY_LIMIT_MS = 30 * 60 * 1000; // 30 minutes inactivity timeout

export function dashboardPathForUser(user) {
  if (!user) return '/login';
  switch (user.role) {
    case 'admin':
      return '/dashboard/admin';
    case 'academic_director':
      return '/dashboard/director';
    case 'department_head':
      return '/dashboard/department';
    case 'teacher':
      return user.profile?.is_homeroom ? '/dashboard/homeroom' : '/dashboard/teacher';
    case 'student':
      return '/dashboard/student';
    case 'parent':
      return '/portal';
    default:
      return '/';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem('salasmart_user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(getToken()));
  const [idleLoggedOut, setIdleLoggedOut] = useState(false);
  const idleTimerRef = useRef(null);

  const clearSession = useCallback(() => {
    setToken(null);
    localStorage.removeItem('salasmart_user');
    setUser(null);
  }, []);

  const logout = useCallback(async (dueToInactivity = false) => {
    try {
      if (getToken()) await api.post('/auth/logout', {});
    } catch {
      // Ignore network errors on logout
    }
    clearSession();
    if (dueToInactivity) setIdleLoggedOut(true);
  }, [clearSession]);

  const refreshMe = useCallback(async () => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    // Check if idle timeout expired while tab was closed
    const last = getLastActivity();
    if (last && Date.now() - last > INACTIVITY_LIMIT_MS) {
      await logout(true);
      setLoading(false);
      return;
    }
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      localStorage.setItem('salasmart_user', JSON.stringify(data.user));
      touchActivity();
    } catch (err) {
      if (err.status === 401) {
        clearSession();
      }
    } finally {
      setLoading(false);
    }
  }, [clearSession, logout]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  // Auto-logout after inactivity
  useEffect(() => {
    if (!user) return undefined;

    const resetTimer = () => {
      touchActivity();
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        logout(true);
      }, INACTIVITY_LIMIT_MS);
    };

    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [user, logout]);

  const login = async (identifier, password) => {
    setIdleLoggedOut(false);
    const data = await api.post('/auth/login', { identifier, password });
    setToken(data.token);
    setUser(data.user);
    localStorage.setItem('salasmart_user', JSON.stringify(data.user));
    touchActivity();
    return data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        idleLoggedOut,
        clearIdleNotice: () => setIdleLoggedOut(false),
        login,
        logout: () => logout(false),
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
