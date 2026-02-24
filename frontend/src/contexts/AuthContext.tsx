import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useRouter } from 'next/router';
import { User as FirebaseUser } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/auth';
import type { User, UserRole, UserStatus } from '@/lib/firebase/types';

export type { UserRole, UserStatus, User };

type AuthMode = 'firebase' | 'legacy';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  authMode: AuthMode;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithAccessCode: (accessCode: string) => Promise<void>;
  signUp: (data: { email: string; password: string; name: string; requestedRole?: UserRole; teamCodes?: string[] }) => Promise<void>;
  logout: () => void;
  isAdmin: boolean;
  isCoach: boolean;
  isPlayer: boolean;
  isAnalyst: boolean;
  /** Get Firebase ID token for FastAPI calls */
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>('firebase');
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  // Firebase Auth state listener
  useEffect(() => {
    const unsubscribe = firebaseAuth.onAuthStateChanged(async (firebaseUser: FirebaseUser | null) => {
      if (firebaseUser) {
        try {
          const profile = await firebaseAuth.getUserProfile(firebaseUser.uid);
          if (profile && profile.status === 'approved') {
            setUser(profile);
            setAuthMode('firebase');
            const idToken = await firebaseUser.getIdToken();
            setToken(idToken);
          } else {
            // User exists in Firebase but not approved or no profile
            setUser(null);
            setToken(null);
          }
        } catch {
          setUser(null);
          setToken(null);
        }
      } else {
        // Check for legacy auth (access code)
        const storedToken = localStorage.getItem('auth_token');
        const storedUser = localStorage.getItem('auth_user');
        if (storedToken && storedUser) {
          try {
            const res = await fetch(`${API_BASE}/api/auth/me`, {
              headers: { 'Authorization': `Bearer ${storedToken}` },
            });
            if (res.ok) {
              const userData = await res.json();
              // Map legacy user to Firebase-compatible shape
              setUser({
                id: String(userData.id),
                name: userData.name,
                email: userData.email,
                role: userData.role,
                status: userData.status,
                playerId: userData.player_id ? String(userData.player_id) : null,
                team: userData.team,
                legacyId: userData.id,
                accessCode: null,
                createdAt: userData.created_at,
                lastLogin: userData.last_login,
              });
              setToken(storedToken);
              setAuthMode('legacy');
            } else {
              localStorage.removeItem('auth_token');
              localStorage.removeItem('auth_user');
            }
          } catch {
            // Network error, keep existing legacy state if stored
          }
        }
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  /** Firebase email/password login (primary) */
  const loginWithEmail = useCallback(async (email: string, password: string) => {
    const profile = await firebaseAuth.loginWithEmail(email, password);
    setUser(profile);
    setAuthMode('firebase');
    const firebaseUser = firebaseAuth.getCurrentUser();
    if (firebaseUser) {
      setToken(await firebaseUser.getIdToken());
    }
    router.push('/');
  }, [router]);

  /** Legacy access code login (fallback via FastAPI) */
  const loginWithAccessCode = useCallback(async (accessCode: string) => {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_code: accessCode }),
    });

    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: 'Login failed' }));
      throw new Error(error.detail || 'Login failed');
    }

    const data = await res.json();
    const legacyUser: User = {
      id: String(data.user.id),
      name: data.user.name,
      email: data.user.email,
      role: data.user.role,
      status: data.user.status,
      playerId: data.user.player_id ? String(data.user.player_id) : null,
      team: data.user.team,
      legacyId: data.user.id,
      accessCode: null,
      createdAt: data.user.created_at,
      lastLogin: data.user.last_login,
    };

    setToken(data.access_token);
    setUser(legacyUser);
    setAuthMode('legacy');

    localStorage.setItem('auth_token', data.access_token);
    localStorage.setItem('auth_user', JSON.stringify(data.user));

    router.push('/');
  }, [router]);

  /** Firebase registration */
  const signUp = useCallback(async (data: {
    email: string;
    password: string;
    name: string;
    requestedRole?: UserRole;
    teamCodes?: string[];
  }) => {
    await firebaseAuth.signUp(data);
  }, []);

  const logout = useCallback(() => {
    if (authMode === 'legacy' && token) {
      fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
      }).catch(() => {});
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
    }

    firebaseAuth.logout().catch(() => {});
    setToken(null);
    setUser(null);
    router.push('/login');
  }, [authMode, token, router]);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (authMode === 'firebase') {
      return firebaseAuth.getIdToken();
    }
    // Legacy mode — return the stored token
    return token;
  }, [authMode, token]);

  const value: AuthContextType = {
    user,
    token,
    isLoading,
    isAuthenticated: !!user && !!token,
    authMode,
    loginWithEmail,
    loginWithAccessCode,
    signUp,
    logout,
    isAdmin: user?.role === 'admin',
    isCoach: user?.role === 'coach',
    isPlayer: user?.role === 'player',
    isAnalyst: user?.role === 'analyst',
    getIdToken,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
