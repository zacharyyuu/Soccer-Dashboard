import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth as _getAuth, connectAuthEmulator, Auth } from 'firebase/auth';
import { getFirestore as _getFirestore, connectFirestoreEmulator, Firestore } from 'firebase/firestore';
import { getStorage as _getStorage, connectStorageEmulator, FirebaseStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'dummy-key-for-build',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'localhost',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'demo-project',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
};

let _app: FirebaseApp | null = null;
let _auth: Auth | null = null;
let _db: Firestore | null = null;
let _storage: FirebaseStorage | null = null;
let _emulatorsConnected = false;

function getFirebaseApp(): FirebaseApp {
  if (!_app) {
    _app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  }
  return _app;
}

function connectEmulators() {
  if (_emulatorsConnected) return;
  if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true') {
    _emulatorsConnected = true;
    if (_auth) connectAuthEmulator(_auth, 'http://localhost:9099', { disableWarnings: true });
    if (_db) connectFirestoreEmulator(_db, 'localhost', 8080);
    if (_storage) connectStorageEmulator(_storage, 'localhost', 9199);
  }
}

/** Lazy-initialized Firebase Auth */
export function getAuth(): Auth {
  if (!_auth) {
    _auth = _getAuth(getFirebaseApp());
    connectEmulators();
  }
  return _auth;
}

/** Lazy-initialized Firestore */
export function getDb(): Firestore {
  if (!_db) {
    _db = _getFirestore(getFirebaseApp());
    connectEmulators();
  }
  return _db;
}

/** Lazy-initialized Firebase Storage */
export function getStorage(): FirebaseStorage {
  if (!_storage) {
    _storage = _getStorage(getFirebaseApp());
    connectEmulators();
  }
  return _storage;
}

export default getFirebaseApp;
