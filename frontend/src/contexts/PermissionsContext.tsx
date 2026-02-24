import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { permissionsService } from '@/lib/firebase/permissions';
import type { RolePermissions, PageKey, CapabilityKey, UserRole } from '@/lib/firebase/types';
import { DEFAULT_PERMISSIONS } from '@/lib/firebase/types';

interface PermissionsContextType {
  /** Check if the current user's role can access a page */
  canAccessPage: (pageKey: PageKey) => boolean;
  /** Check if the current user's role has a capability */
  hasCapability: (capKey: CapabilityKey) => boolean;
  /** All role permissions (for the admin editor) */
  allPermissions: Record<string, RolePermissions>;
  /** Whether Firestore permissions have loaded (defaults are used until then) */
  isLoaded: boolean;
  /** Force refresh from Firestore */
  refreshPermissions: () => void;
}

const PermissionsContext = createContext<PermissionsContextType | undefined>(undefined);

export function PermissionsProvider({ children }: { children: ReactNode }) {
  const { user, authMode } = useAuth();
  const [allPermissions, setAllPermissions] = useState<Record<string, RolePermissions>>(DEFAULT_PERMISSIONS);
  const [isLoaded, setIsLoaded] = useState(false);

  // Subscribe to real-time updates from Firestore
  useEffect(() => {
    // Only subscribe if user is authenticated with Firebase
    if (!user || authMode !== 'firebase') {
      // For legacy auth or no user, stick with defaults
      setAllPermissions(DEFAULT_PERMISSIONS);
      setIsLoaded(false);
      return;
    }

    const unsubscribe = permissionsService.onAllPermissions(
      (perms) => {
        setAllPermissions(perms);
        setIsLoaded(true);
      },
      () => {
        // On error (e.g. rules not deployed), keep defaults — don't crash the app
        setAllPermissions(DEFAULT_PERMISSIONS);
        setIsLoaded(false);
      },
    );

    return () => unsubscribe();
  }, [user, authMode]);

  const canAccessPage = useCallback(
    (pageKey: PageKey): boolean => {
      if (!user) return false;
      const role: UserRole = user.role;
      const perms = allPermissions[role] ?? DEFAULT_PERMISSIONS[role];
      if (!perms) return false;
      return perms.pages[pageKey] ?? false;
    },
    [user, allPermissions],
  );

  const hasCapability = useCallback(
    (capKey: CapabilityKey): boolean => {
      if (!user) return false;
      const role: UserRole = user.role;
      const perms = allPermissions[role] ?? DEFAULT_PERMISSIONS[role];
      if (!perms) return false;
      return perms.capabilities[capKey] ?? false;
    },
    [user, allPermissions],
  );

  const refreshPermissions = useCallback(() => {
    permissionsService.getAllPermissions().then(setAllPermissions).catch(() => {
      // Silently fall back to defaults
    });
  }, []);

  return (
    <PermissionsContext.Provider
      value={{ canAccessPage, hasCapability, allPermissions, isLoaded, refreshPermissions }}
    >
      {children}
    </PermissionsContext.Provider>
  );
}

export function usePermissions() {
  const context = useContext(PermissionsContext);
  if (context === undefined) {
    throw new Error('usePermissions must be used within a PermissionsProvider');
  }
  return context;
}
