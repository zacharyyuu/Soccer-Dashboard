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
      youtubeUrl: null,
      youtubeVideoId: null,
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

  /** Create a Firestore doc for a YouTube video (no file upload). */
  async linkYouTube(
    youtubeUrl: string,
    youtubeVideoId: string,
    title: string,
    matchId: string | undefined,
    uploadedBy: string,
  ): Promise<MatchVideo> {
    const now = new Date().toISOString();
    const docData: FirestoreMatchVideo = {
      matchId: matchId || null,
      title,
      filename: '',
      storagePath: '',
      duration: null,
      thumbnailPath: null,
      uploadedBy,
      status: 'linked',
      youtubeUrl,
      youtubeVideoId,
      createdAt: now,
    };
    const docRef = await addDoc(collection(getDb(), COLLECTION), docData);
    return { id: docRef.id, ...docData };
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

  /** Get download/stream URL — from Firebase Storage or backend */
  async getStreamUrl(id: string): Promise<string> {
    const video = await this.getOne(id);
    // YouTube-downloaded videos are stored on the backend
    if (video.backendStreamUrl) {
      const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      // backendStreamUrl is a relative path like "/api/videos/firebase/stream/..."
      return video.backendStreamUrl.startsWith('http')
        ? video.backendStreamUrl
        : `${API_BASE}${video.backendStreamUrl}`;
    }
    if (!video.storagePath) {
      if (video.youtubeVideoId) {
        throw new Error('YouTube video — use embed player instead');
      }
      throw new Error('No storage path');
    }
    return getDownloadURL(ref(getStorage(), video.storagePath));
  },

  /** Get thumbnail URL from Storage */
  async getThumbnailUrl(id: string): Promise<string | null> {
    const video = await this.getOne(id);
    if (!video.thumbnailPath) return null;
    return getDownloadURL(ref(getStorage(), video.thumbnailPath));
  },

  /** Upload a Blob to Firebase Storage and update the Firestore video doc. */
  async uploadProcessedVideo(
    videoId: string,
    blob: Blob,
    matchId: string | null,
    duration: number | null,
    onProgress?: (pct: number) => void,
  ): Promise<MatchVideo> {
    const storagePath = `videos/${matchId || 'youtube'}/${videoId}/video.mp4`;
    const storageRef = ref(getStorage(), storagePath);

    console.log('[uploadProcessedVideo] Starting upload:', storagePath, 'size:', blob.size);

    await new Promise<void>((resolve, reject) => {
      const uploadTask = uploadBytesResumable(storageRef, blob);
      uploadTask.on('state_changed',
        (snapshot) => {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          console.log(`[uploadProcessedVideo] Upload progress: ${pct}%`);
          onProgress?.(pct);
        },
        (error) => {
          console.error('[uploadProcessedVideo] Upload failed:', error.code, error.message);
          reject(error);
        },
        () => {
          console.log('[uploadProcessedVideo] Upload complete');
          resolve();
        },
      );
    });

    console.log('[uploadProcessedVideo] Updating Firestore doc...');
    await updateDoc(doc(getDb(), COLLECTION, videoId), {
      storagePath,
      duration,
      status: 'ready',
    });

    const snap = await getDoc(doc(getDb(), COLLECTION, videoId));
    return { id: snap.id, ...snap.data() } as MatchVideo;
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
