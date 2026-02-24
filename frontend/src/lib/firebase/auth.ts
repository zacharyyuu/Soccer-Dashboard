import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, setDoc, collection, getDocs, limit, query } from 'firebase/firestore';
import { getAuth, getDb } from '../firebase';
import type { User, FirestoreUser, UserRole } from './types';

/**
 * Check if this is the first user (for admin bootstrap).
 * The users collection query may fail due to security rules
 * (no approved user exists yet to pass isApproved() check).
 * If the query fails, assume bootstrap mode (first user).
 */
async function checkIsFirstUser(): Promise<boolean> {
  try {
    const usersSnapshot = await getDocs(query(collection(getDb(), 'users'), limit(1)));
    return usersSnapshot.empty;
  } catch {
    // Query denied by security rules = no approved users exist yet = bootstrap
    return true;
  }
}

export const firebaseAuth = {
  /** Listen to auth state changes */
  onAuthStateChanged(callback: (user: FirebaseUser | null) => void) {
    return onAuthStateChanged(getAuth(), callback);
  },

  /** Sign in with email and password */
  async loginWithEmail(email: string, password: string): Promise<User> {
    const credential = await signInWithEmailAndPassword(getAuth(), email, password);
    let userDocSnap = await getDoc(doc(getDb(), 'users', credential.user.uid));

    // Auto-create profile for orphaned accounts (Auth exists, Firestore doc missing)
    if (!userDocSnap.exists()) {
      const isFirstUser = await checkIsFirstUser();

      const newProfile: FirestoreUser = {
        name: email.split('@')[0],
        email: email,
        role: isFirstUser ? 'admin' : 'player',
        status: isFirstUser ? 'approved' : 'pending',
        playerId: null,
        team: null,
        legacyId: null,
        accessCode: null,
        createdAt: new Date().toISOString(),
        lastLogin: new Date().toISOString(),
      };

      await setDoc(doc(getDb(), 'users', credential.user.uid), newProfile);
      userDocSnap = await getDoc(doc(getDb(), 'users', credential.user.uid));
    }

    if (!userDocSnap.exists()) {
      await signOut(getAuth());
      throw new Error('Failed to create user profile. Please try again.');
    }

    const data = userDocSnap.data() as FirestoreUser;
    if (data.status !== 'approved') {
      await signOut(getAuth());
      throw new Error('Your account is pending approval.');
    }

    // Update last login
    await setDoc(doc(getDb(), 'users', credential.user.uid), {
      lastLogin: new Date().toISOString(),
    }, { merge: true });

    return { id: credential.user.uid, ...data };
  },

  /** Register a new user with email and password */
  async signUp(data: {
    email: string;
    password: string;
    name: string;
    requestedRole?: UserRole;
    teamCodes?: string[];
  }): Promise<void> {
    let uid: string;

    try {
      const credential = await createUserWithEmailAndPassword(getAuth(), data.email, data.password);
      uid = credential.user.uid;
    } catch (err: any) {
      // Handle orphaned Auth account (Auth exists but Firestore doc missing)
      if (err?.code === 'auth/email-already-in-use') {
        const credential = await signInWithEmailAndPassword(getAuth(), data.email, data.password);
        const existing = await getDoc(doc(getDb(), 'users', credential.user.uid));
        if (existing.exists()) {
          throw new Error('An account with this email already exists. Please log in instead.');
        }
        // Auth account exists but no Firestore doc — recover
        uid = credential.user.uid;
      } else {
        throw err;
      }
    }

    const isFirstUser = await checkIsFirstUser();

    const userDoc: FirestoreUser = {
      name: data.name,
      email: data.email,
      role: isFirstUser ? 'admin' : (data.requestedRole || 'player'),
      status: isFirstUser ? 'approved' : 'pending',
      playerId: null,
      team: null,
      legacyId: null,
      accessCode: null,
      createdAt: new Date().toISOString(),
      lastLogin: isFirstUser ? new Date().toISOString() : null,
    };

    await setDoc(doc(getDb(), 'users', uid), userDoc);

    if (!isFirstUser) {
      // Sign out — user needs approval first
      await signOut(getAuth());
    }
  },

  /** Get user profile from Firestore */
  async getUserProfile(uid: string): Promise<User | null> {
    const userDoc = await getDoc(doc(getDb(), 'users', uid));
    if (!userDoc.exists()) return null;
    return { id: userDoc.id, ...userDoc.data() as FirestoreUser };
  },

  /** Sign out */
  async logout(): Promise<void> {
    await signOut(getAuth());
  },

  /** Get current Firebase user */
  getCurrentUser(): FirebaseUser | null {
    return getAuth().currentUser;
  },

  /** Get Firebase ID token for FastAPI calls */
  async getIdToken(): Promise<string | null> {
    const user = getAuth().currentUser;
    if (!user) return null;
    return user.getIdToken();
  },
};
