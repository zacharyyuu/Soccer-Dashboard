import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, writeBatch,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { Fixture, FixtureCreate, FirestoreFixture } from './types';

const COLLECTION = 'fixtures';

function buildDocData(data: FixtureCreate): FirestoreFixture {
  return {
    seasonId: data.seasonId,
    matchId: null,
    date: data.date,
    opponent: data.opponent,
    team: data.team,
    venue: data.venue ?? null,
    competition: data.competition ?? null,
    status: data.status ?? 'scheduled',
    notes: data.notes ?? null,
    createdAt: new Date().toISOString(),
  };
}

export const fixturesService = {
  async getAll(filters?: { seasonId?: string; status?: string; team?: string }): Promise<Fixture[]> {
    const constraints = [];
    if (filters?.seasonId) constraints.push(where('seasonId', '==', filters.seasonId));
    if (filters?.status) constraints.push(where('status', '==', filters.status));
    if (filters?.team) constraints.push(where('team', '==', filters.team));
    constraints.push(orderBy('date', 'asc'));

    const q = query(collection(getDb(), COLLECTION), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Fixture));
  },

  async create(data: FixtureCreate): Promise<Fixture> {
    const docData = buildDocData(data);
    const ref = await addDoc(collection(getDb(), COLLECTION), docData);
    return { id: ref.id, ...docData };
  },

  async update(id: string, data: Partial<FixtureCreate>): Promise<Fixture> {
    const ref = doc(getDb(), COLLECTION, id);
    await updateDoc(ref, data as Record<string, unknown>);
    const snap = await getDoc(ref);
    return { id: snap.id, ...snap.data() } as Fixture;
  },

  async linkToMatch(id: string, matchId: string): Promise<Fixture> {
    const ref = doc(getDb(), COLLECTION, id);
    await updateDoc(ref, { matchId, status: 'completed' });
    const snap = await getDoc(ref);
    return { id: snap.id, ...snap.data() } as Fixture;
  },

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },

  async bulkCreate(fixtures: FixtureCreate[]): Promise<Fixture[]> {
    const results: Fixture[] = [];
    // Firestore batches max 500, chunk at 400 for safety
    for (let i = 0; i < fixtures.length; i += 400) {
      const chunk = fixtures.slice(i, i + 400);
      const batch = writeBatch(getDb());
      const chunkResults: Fixture[] = [];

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
};
