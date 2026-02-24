import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, writeBatch,
} from 'firebase/firestore';
import { ref, getDownloadURL, deleteObject } from 'firebase/storage';
import { getDb, getStorage } from '../firebase';
import type {
  Highlight, HighlightCreate, FirestoreHighlight,
  HighlightClipInfo, ShareResponse, VideoClip,
} from './types';

const COLLECTION = 'highlights';

function generateShareToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let token = '';
  for (let i = 0; i < 12; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

export const highlightsService = {
  async create(data: HighlightCreate, createdBy: string): Promise<Highlight> {
    const now = new Date().toISOString();
    const docData: FirestoreHighlight = {
      title: data.title,
      highlightType: data.highlightType || 'custom',
      matchId: data.matchId || null,
      playerId: data.playerId || null,
      storagePath: null,
      thumbnailPath: null,
      status: 'pending',
      shareToken: null,
      createdBy,
      createdAt: now,
    };
    const docRef = await addDoc(collection(getDb(), COLLECTION), docData);

    // Add clips if provided
    if (data.clipIds && data.clipIds.length > 0) {
      const batch = writeBatch(getDb());
      data.clipIds.forEach((clipId, index) => {
        const clipRef = doc(collection(getDb(), COLLECTION, docRef.id, 'clips'));
        batch.set(clipRef, { clipId, orderIndex: index });
      });
      await batch.commit();
    }

    return { id: docRef.id, ...docData, clips: [] };
  },

  async getAll(filters?: {
    highlightType?: string;
    matchId?: string;
    playerId?: string;
  }): Promise<Highlight[]> {
    const constraints = [];
    if (filters?.highlightType) constraints.push(where('highlightType', '==', filters.highlightType));
    if (filters?.matchId) constraints.push(where('matchId', '==', filters.matchId));
    if (filters?.playerId) constraints.push(where('playerId', '==', filters.playerId));
    constraints.push(orderBy('createdAt', 'desc'));

    const q = query(collection(getDb(), COLLECTION), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Highlight));
  },

  async getOne(id: string): Promise<Highlight> {
    const snap = await getDoc(doc(getDb(), COLLECTION, id));
    if (!snap.exists()) throw new Error('Highlight not found');

    const data = snap.data() as FirestoreHighlight;

    // Fetch clips subcollection
    const clipsSnap = await getDocs(
      query(collection(getDb(), COLLECTION, id, 'clips'), orderBy('orderIndex', 'asc'))
    );
    const clips: HighlightClipInfo[] = clipsSnap.docs.map(d => ({
      ...d.data() as { clipId: string; orderIndex: number },
    }));

    return { id: snap.id, ...data, clips };
  },

  async addClips(highlightId: string, clipIds: string[]): Promise<void> {
    // Get current max orderIndex
    const clipsSnap = await getDocs(
      query(collection(getDb(), COLLECTION, highlightId, 'clips'), orderBy('orderIndex', 'desc'))
    );
    let maxIndex = clipsSnap.empty ? -1 : (clipsSnap.docs[0].data().orderIndex as number);

    const batch = writeBatch(getDb());
    clipIds.forEach(clipId => {
      maxIndex++;
      const clipRef = doc(collection(getDb(), COLLECTION, highlightId, 'clips'));
      batch.set(clipRef, { clipId, orderIndex: maxIndex });
    });
    await batch.commit();
  },

  async reorderClips(highlightId: string, clipOrder: string[]): Promise<void> {
    // Delete existing clips and recreate with new order
    const existing = await getDocs(collection(getDb(), COLLECTION, highlightId, 'clips'));
    const batch = writeBatch(getDb());
    existing.docs.forEach(d => batch.delete(d.ref));
    clipOrder.forEach((clipId, index) => {
      const clipRef = doc(collection(getDb(), COLLECTION, highlightId, 'clips'));
      batch.set(clipRef, { clipId, orderIndex: index });
    });
    await batch.commit();
  },

  async removeClip(highlightId: string, clipId: string): Promise<void> {
    const clipsSnap = await getDocs(
      query(collection(getDb(), COLLECTION, highlightId, 'clips'), where('clipId', '==', clipId))
    );
    const batch = writeBatch(getDb());
    clipsSnap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
  },

  async getStreamUrl(id: string): Promise<string> {
    const highlight = await this.getOne(id);
    if (!highlight.storagePath) throw new Error('Highlight not yet rendered');
    return getDownloadURL(ref(getStorage(), highlight.storagePath));
  },

  async getThumbnailUrl(id: string): Promise<string | null> {
    const highlight = await this.getOne(id);
    if (!highlight.thumbnailPath) return null;
    return getDownloadURL(ref(getStorage(), highlight.thumbnailPath));
  },

  async share(id: string): Promise<ShareResponse> {
    const highlight = await this.getOne(id);
    const token = highlight.shareToken || generateShareToken();

    if (!highlight.shareToken) {
      await updateDoc(doc(getDb(), COLLECTION, id), { shareToken: token });
    }

    return {
      shareToken: token,
      shareUrl: `${window.location.origin}/share/${token}`,
    };
  },

  async delete(id: string): Promise<void> {
    const highlight = await this.getOne(id);

    // Delete clips subcollection
    const clipsSnap = await getDocs(collection(getDb(), COLLECTION, id, 'clips'));
    if (!clipsSnap.empty) {
      const batch = writeBatch(getDb());
      clipsSnap.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
    }

    // Delete storage file
    if (highlight.storagePath) {
      try { await deleteObject(ref(getStorage(), highlight.storagePath)); } catch { /* ok */ }
    }

    await deleteDoc(doc(getDb(), COLLECTION, id));
  },
};
