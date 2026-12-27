import { createContext, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { api, currentUserRequest, loginRequest, type LoginResponse } from "@erp/lib/api";
import { AUTH_CLEARED_EVENT, clearSession, readToken, saveTokens } from '@erp/lib/authSession';
import type { Role, User } from "@erp/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  sessionError: string;
  retrySession: () => void;
  login: (email: string, password: string, remember?: boolean, finance?: boolean) => Promise<void>;
  logout: () => void;
}

const ERP_ROLES = new Set<string>([
  'qc_inspector', 'qc_supervisor', 'receptionist', 'project_manager', 'production_manager',
  'store_keeper', 'production_operator', 'recycling_operator', 'accounts', 'admin',
]);

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function toUser(data: NonNullable<LoginResponse['user']>): User {
  if (!data.id || !data.role || !ERP_ROLES.has(data.role)) throw new Error('Invalid account profile.');
  return { id: String(data.id), name: data.name ?? data.username ?? '', role: data.role as Role, department: data.department };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    const onClear = () => { generation.current++; setUser(null); setSessionError(''); setLoading(false); };
    window.addEventListener(AUTH_CLEARED_EVENT, onClear);
    return () => window.removeEventListener(AUTH_CLEARED_EVENT, onClear);
  }, []);

  useEffect(() => {
    const attempt = ++generation.current;
    setLoading(true); setSessionError('');
    async function restore() {
      try {
        if (readToken('navapack_access') || readToken('navapack_refresh')) {
          const profile = await currentUserRequest();
          if (attempt === generation.current) setUser(toUser(profile));
        }
      } catch {
        if (attempt === generation.current) {
          if (readToken('navapack_access') || readToken('navapack_refresh')) setSessionError('Unable to restore your session. Check that the backend is running, then retry.');
        }
      } finally { if (attempt === generation.current) setLoading(false); }
    }
    void restore();
    return () => { generation.current++; };
  }, [restoreAttempt]);

  async function login(email: string, password: string, remember = false, finance = false) {
    setLoading(true);
    try {
      const data = await loginRequest({ username: email, password });
      const profile = data.user ?? await currentUserRequest();
      const nextUser = toUser(profile);
      if (finance && nextUser.role !== 'accounts') throw new Error('credentials');
      saveTokens(data.access, data.refresh, remember);
      generation.current++;
      setSessionError(''); setUser(nextUser);
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    const token = readToken('navapack_access');
    if (token) void api.post('/auth/logout/', {}, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }).catch(() => {});
    clearSession();
  }

  return (
    <AuthContext.Provider value={{ user, loading, sessionError, retrySession: () => setRestoreAttempt(n => n + 1), login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
