import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { Season, SeasonCreate, FirestoreSeason } from './types';

const COLLECTION = 'seasons';

export const seasonsService = {
  async getAll(): Promise<Season[]> {
    const q = query(collection(getDb(), COLLECTION), orderBy('startDate', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Season));
  },

  async getActive(): Promise<Season | null> {
    const q = query(
      collection(getDb(), COLLECTION),
      where('isActive', '==', true),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...d.data() } as Season;
  },

  async create(data: SeasonCreate): Promise<Season> {
    const now = new Date().toISOString();
    const docData: FirestoreSeason = {
      name: data.name,
      startDate: data.startDate,
      endDate: data.endDate,
      isActive: data.isActive ?? false,
      teamId: data.teamId ?? null,
      createdAt: now,
    };
    const ref = await addDoc(collection(getDb(), COLLECTION), docData);
    return { id: ref.id, ...docData };
  },

  async update(id: string, data: Partial<SeasonCreate>): Promise<Season> {
    const ref = doc(getDb(), COLLECTION, id);
    await updateDoc(ref, data as Record<string, unknown>);
    const snap = await getDoc(ref);
    return { id: snap.id, ...snap.data() } as Season;
  },

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },
};
