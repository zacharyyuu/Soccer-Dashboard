import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc, setDoc,
  query, orderBy, where, writeBatch,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { Match, MatchCreate, MatchStatus, FirestoreMatch } from './types';

const COLLECTION = 'matches';

function buildDocData(data: MatchCreate): FirestoreMatch {
  return {
    date: data.date,
    opponent: data.opponent,
    team: data.team || '',
    homeScore: data.homeScore ?? 0,
    awayScore: data.awayScore ?? 0,
    venue: data.venue ?? null,
    notes: data.notes ?? null,
    status: data.status ?? 'completed',
    seasonId: data.seasonId ?? null,
    fixtureId: data.fixtureId ?? null,
    isPublished: data.isPublished ?? true,
    createdAt: new Date().toISOString(),
  };
}

export const matchesService = {
  async getAll(filters?: { status?: MatchStatus; seasonId?: string }): Promise<Match[]> {
    const constraints = [];
    if (filters?.status) constraints.push(where('status', '==', filters.status));
    if (filters?.seasonId) constraints.push(where('seasonId', '==', filters.seasonId));
    constraints.push(orderBy('date', 'desc'));

    const q = query(collection(getDb(), COLLECTION), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Match));
  },

  async getOne(id: string): Promise<Match> {
    const snap = await getDoc(doc(getDb(), COLLECTION, id));
    if (!snap.exists()) throw new Error('Match not found');
    return { id: snap.id, ...snap.data() } as Match;
  },

  async exists(id: string): Promise<boolean> {
    const snap = await getDoc(doc(getDb(), COLLECTION, id));
    return snap.exists();
  },

  async create(data: MatchCreate): Promise<Match> {
    const docData = buildDocData(data);
    const ref = await addDoc(collection(getDb(), COLLECTION), docData);
    return { id: ref.id, ...docData };
  },

  async createWithId(id: string, data: MatchCreate): Promise<Match> {
    const docData = buildDocData(data);
    const ref = doc(getDb(), COLLECTION, id);
    await setDoc(ref, docData);
    return { id, ...docData };
  },

  async update(id: string, data: Partial<MatchCreate>): Promise<Match> {
    const ref = doc(getDb(), COLLECTION, id);
    await updateDoc(ref, data as Record<string, unknown>);
    const snap = await getDoc(ref);
    return { id: snap.id, ...snap.data() } as Match;
  },

  async updateStatus(id: string, status: MatchStatus): Promise<Match> {
    return this.update(id, { status });
  },

  async togglePublish(id: string): Promise<Match> {
    const match = await this.getOne(id);
    return this.update(id, { isPublished: !match.isPublished });
  },

  async bulkImport(matches: MatchCreate[]): Promise<Match[]> {
    const results: Match[] = [];
    // Firestore batches max 500, chunk at 400 for safety
    for (let i = 0; i < matches.length; i += 400) {
      const chunk = matches.slice(i, i + 400);
      const batch = writeBatch(getDb());
      const chunkResults: Match[] = [];

      for (const data of chunk) {
        const docData = buildDocData(data);
        const ref = doc(collection(getDb(), COLLECTION));
        batch.set(ref, docData);
        chunkResults.push({ id: ref.id, ...docData });
      }

      await batch.commit();
      results.push(...chunkResults);
    }
    return results;
  },

  async exportAll(): Promise<Match[]> {
    return this.getAll();
  },

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },
};
