import { doc, getDoc, setDoc, onSnapshot, collection, getDocs, Unsubscribe } from 'firebase/firestore';
import { getDb } from '../firebase';
import type { RolePermissions, UserRole } from './types';
import { DEFAULT_PERMISSIONS } from './types';

const COLLECTION = 'role_permissions';

function db() {
  return getDb();
}

export const permissionsService = {
  /** Get permissions for a single role (returns defaults if doc missing) */
  async getPermissions(role: UserRole): Promise<RolePermissions> {
    const snap = await getDoc(doc(db(), COLLECTION, role));
    if (!snap.exists()) return DEFAULT_PERMISSIONS[role];
    return snap.data() as RolePermissions;
  },

  /** Get permissions for all roles */
  async getAllPermissions(): Promise<Record<string, RolePermissions>> {
    const snap = await getDocs(collection(db(), COLLECTION));
    const result: Record<string, RolePermissions> = { ...DEFAULT_PERMISSIONS };
    snap.forEach((d) => {
      result[d.id] = d.data() as RolePermissions;
    });
    return result;
  },

  /** Update permissions for a role (admin-only in Firestore rules) */
  async updatePermissions(
    role: UserRole,
    perms: Partial<Pick<RolePermissions, 'pages' | 'capabilities'>>,
    updatedBy: string,
  ): Promise<void> {
    const current = await this.getPermissions(role);
    await setDoc(doc(db(), COLLECTION, role), {
      pages: { ...current.pages, ...perms.pages },
      capabilities: { ...current.capabilities, ...perms.capabilities },
      updatedAt: new Date().toISOString(),
      updatedBy,
    });
  },

  /** Seed default permissions into Firestore for all roles */
  async seedDefaults(updatedBy: string): Promise<void> {
    for (const role of Object.keys(DEFAULT_PERMISSIONS)) {
      const snap = await getDoc(doc(db(), COLLECTION, role));
      if (!snap.exists()) {
        await setDoc(doc(db(), COLLECTION, role), {
          ...DEFAULT_PERMISSIONS[role],
          updatedAt: new Date().toISOString(),
          updatedBy,
        });
      }
    }
  },

  /** Subscribe to real-time updates for all role permissions */
  onAllPermissions(
    callback: (perms: Record<string, RolePermissions>) => void,
    onError?: (err: Error) => void,
  ): Unsubscribe {
    return onSnapshot(
      collection(db(), COLLECTION),
      (snap) => {
        const result: Record<string, RolePermissions> = { ...DEFAULT_PERMISSIONS };
        snap.forEach((d) => {
          result[d.id] = d.data() as RolePermissions;
        });
        callback(result);
      },
      (err) => {
        console.warn('role_permissions listener failed, using defaults:', err.message);
        // Fall back to defaults so the app keeps working
        callback({ ...DEFAULT_PERMISSIONS });
        onError?.(err);
      },
    );
  },
};
