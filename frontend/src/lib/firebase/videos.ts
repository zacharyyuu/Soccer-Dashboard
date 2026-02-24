import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy,
} from 'firebase/firestore';
import {
  ref, uploadBytesResumable, getDownloadURL, deleteObject,
} from 'firebase/storage';
import { getDb, getStorage } from '../firebase';
import type { MatchVideo, FirestoreMatchVideo, UploadProgress } from './types';

const COLLECTION = 'match_videos';

export const videosService = {
  /** Upload a video to Firebase Storage with progress */
  async upload(
    file: File,
    title: string,
    matchId: string | undefined,
    uploadedBy: string,
    onProgress?: (progress: UploadProgress) => void,
  ): Promise<MatchVideo> {
    // Create Firestore doc first
    const now = new Date().toISOString();
    const docData: FirestoreMatchVideo = {
      matchId: matchId || null,
      title,
      filename: file.name,
      storagePath: '', // Will update after upload
      duration: null,
      thumbnailPath: null,
      uploadedBy,
      status: 'pending',
      createdAt: now,
    };
    const docRef = await addDoc(collection(getDb(), COLLECTION), docData);

    // Upload to Storage
    const storagePath = `videos/${matchId || 'unlinked'}/${docRef.id}/${file.name}`;
    const storageRef = ref(getStorage(), storagePath);

    onProgress?.({ phase: 'uploading', progress: 0, message: 'Starting upload...' });

    return new Promise((resolve, reject) => {
      const uploadTask = uploadBytesResumable(storageRef, file);

      uploadTask.on('state_changed',
        (snapshot) => {
          const progress = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 90);
          onProgress?.({ phase: 'uploading', progress, message: `Uploading... ${progress}%` });
        },
        (error) => {
          onProgress?.({ phase: 'error', progress: 0, message: error.message });
          reject(error);
        },
        async () => {
          onProgress?.({ phase: 'processing', progress: 95, message: 'Finalizing...' });

          // Update Firestore doc with storage path
          await updateDoc(doc(getDb(), COLLECTION, docRef.id), {
            storagePath,
            status: 'ready',
          });

          onProgress?.({ phase: 'complete', progress: 100, message: 'Upload complete!' });

          resolve({
            id: docRef.id,
            ...docData,
            storagePath,
            status: 'ready',
          });
        },
      );
    });
  },

  async getAll(matchId?: string): Promise<MatchVideo[]> {
    let q;
    if (matchId) {
      q = query(collection(getDb(), COLLECTION), where('matchId', '==', matchId), orderBy('createdAt', 'desc'));
    } else {
      q = query(collection(getDb(), COLLECTION), orderBy('createdAt', 'desc'));
    }
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as MatchVideo));
  },

  async getOne(id: string): Promise<MatchVideo> {
    const snap = await getDoc(doc(getDb(), COLLECTION, id));
    if (!snap.exists()) throw new Error('Video not found');
    return { id: snap.id, ...snap.data() } as MatchVideo;
  },

  /** Get download/stream URL from Storage */
  async getStreamUrl(id: string): Promise<string> {
    const video = await this.getOne(id);
    if (!video.storagePath) throw new Error('No storage path');
    return getDownloadURL(ref(getStorage(), video.storagePath));
  },

  /** Get thumbnail URL from Storage */
  async getThumbnailUrl(id: string): Promise<string | null> {
    const video = await this.getOne(id);
    if (!video.thumbnailPath) return null;
    return getDownloadURL(ref(getStorage(), video.thumbnailPath));
  },

  async delete(id: string): Promise<void> {
    const video = await this.getOne(id);
    // Delete from Storage
    if (video.storagePath) {
      try {
        await deleteObject(ref(getStorage(), video.storagePath));
      } catch {
        // Storage file may already be deleted
      }
    }
    // Delete Firestore doc
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },
};
