import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy,
} from 'firebase/firestore';
import { ref, getDownloadURL, deleteObject, uploadBytesResumable } from 'firebase/storage';
import { getDb, getStorage } from '../firebase';
import type { VideoClip, VideoClipCreate, FirestoreVideoClip, ShareResponse } from './types';

const COLLECTION = 'video_clips';

function generateShareToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let token = '';
  for (let i = 0; i < 12; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

export const clipsService = {
  async create(data: VideoClipCreate): Promise<VideoClip> {
    const now = new Date().toISOString();
    const docData: FirestoreVideoClip = {
      videoId: data.videoId,
      eventId: data.eventId || null,
      title: data.title,
      startTime: data.startTime,
      endTime: data.endTime,
      storagePath: null,
      thumbnailPath: null,
      status: 'pending',
      playerName: data.playerName || null,
      eventType: data.eventType || null,
      shareToken: null,
      createdAt: now,
    };
    const docRef = await addDoc(collection(getDb(), COLLECTION), docData);
    return { id: docRef.id, ...docData };
  },

  /** Upload a processed clip Blob to Firebase Storage and update the clip doc. */
  async uploadProcessedClip(
    clipId: string,
    _videoId: string,
    blob: Blob,
  ): Promise<void> {
    // Storage rules expect: clips/{clipId}/{filename} (2 segments)
    const storagePath = `clips/${clipId}/clip.mp4`;
    const storageRef = ref(getStorage(), storagePath);

    await new Promise<void>((resolve, reject) => {
      const uploadTask = uploadBytesResumable(storageRef, blob);
      uploadTask.on('state_changed', null,
        (error) => reject(error),
        () => resolve(),
      );
    });

    await updateDoc(doc(getDb(), COLLECTION, clipId), {
      storagePath,
      status: 'ready',
    });
  },

  async getAll(filters?: {
    videoId?: string;
    playerName?: string;
    eventType?: string;
    status?: string;
  }): Promise<VideoClip[]> {
    const constraints = [];
    if (filters?.videoId) constraints.push(where('videoId', '==', filters.videoId));
    if (filters?.playerName) constraints.push(where('playerName', '==', filters.playerName));
    if (filters?.eventType) constraints.push(where('eventType', '==', filters.eventType));
    if (filters?.status) constraints.push(where('status', '==', filters.status));
    constraints.push(orderBy('createdAt', 'desc'));

    const q = query(collection(getDb(), COLLECTION), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as VideoClip));
  },

  async getOne(id: string): Promise<VideoClip> {
    const snap = await getDoc(doc(getDb(), COLLECTION, id));
    if (!snap.exists()) throw new Error('Clip not found');
    return { id: snap.id, ...snap.data() } as VideoClip;
  },

  async getStreamUrl(id: string): Promise<string> {
    const clip = await this.getOne(id);
    if (!clip.storagePath) throw new Error('Clip not yet processed');
    return getDownloadURL(ref(getStorage(), clip.storagePath));
  },

  async getThumbnailUrl(id: string): Promise<string | null> {
    const clip = await this.getOne(id);
    if (!clip.thumbnailPath) return null;
    return getDownloadURL(ref(getStorage(), clip.thumbnailPath));
  },

  async share(id: string): Promise<ShareResponse> {
    const clip = await this.getOne(id);
    const token = clip.shareToken || generateShareToken();

    if (!clip.shareToken) {
      await updateDoc(doc(getDb(), COLLECTION, id), { shareToken: token });
    }

    return {
      shareToken: token,
      shareUrl: `${window.location.origin}/share/${token}`,
    };
  },

  async delete(id: string): Promise<void> {
    const clip = await this.getOne(id);
    if (clip.storagePath) {
      try { await deleteObject(ref(getStorage(), clip.storagePath)); } catch { /* ok */ }
    }
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },

  /** Find clip by share token */
  async getByShareToken(token: string): Promise<VideoClip | null> {
    const q = query(collection(getDb(), COLLECTION), where('shareToken', '==', token));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return { id: snap.docs[0].id, ...snap.docs[0].data() } as VideoClip;
  },
};
