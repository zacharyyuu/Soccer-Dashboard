import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, writeBatch,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type {
  LeagueTable, LeagueTableCreate, LeagueStanding,
  LeagueStandingCreate, FirestoreLeagueTable,
} from './types';

const COLLECTION = 'league_tables';

export const leagueService = {
  async getTables(ourTeam?: string): Promise<LeagueTable[]> {
    let q;
    if (ourTeam) {
      q = query(collection(getDb(), COLLECTION), where('ourTeam', '==', ourTeam));
    } else {
      q = query(collection(getDb(), COLLECTION));
    }
    const snap = await getDocs(q);

    const tables: LeagueTable[] = [];
    for (const d of snap.docs) {
      const data = d.data() as FirestoreLeagueTable;
      // Fetch standings subcollection
      const standingsSnap = await getDocs(
        query(collection(getDb(), COLLECTION, d.id, 'standings'), orderBy('position', 'asc'))
      );
      const standings = standingsSnap.docs.map(s => ({
        id: s.id,
        leagueTableId: d.id,
        ...s.data(),
      } as LeagueStanding));

      tables.push({ id: d.id, ...data, standings });
    }

    return tables;
  },

  async getTable(id: string): Promise<LeagueTable> {
    const snap = await getDoc(doc(getDb(), COLLECTION, id));
    if (!snap.exists()) throw new Error('League table not found');

    const data = snap.data() as FirestoreLeagueTable;
    const standingsSnap = await getDocs(
      query(collection(getDb(), COLLECTION, id, 'standings'), orderBy('position', 'asc'))
    );
    const standings = standingsSnap.docs.map(s => ({
      id: s.id,
      leagueTableId: id,
      ...s.data(),
    } as LeagueStanding));

    return { id: snap.id, ...data, standings };
  },

  async createTable(data: LeagueTableCreate): Promise<LeagueTable> {
    const now = new Date().toISOString();
    const docData: FirestoreLeagueTable = {
      ourTeam: data.ourTeam,
      leagueName: data.leagueName,
      scrapeUrl: data.scrapeUrl || null,
      updatedAt: now,
    };
    const ref = await addDoc(collection(getDb(), COLLECTION), docData);

    // Add standings if provided
    const standings: LeagueStanding[] = [];
    if (data.standings && data.standings.length > 0) {
      const batch = writeBatch(getDb());
      data.standings.forEach(s => {
        const sRef = doc(collection(getDb(), COLLECTION, ref.id, 'standings'));
        const standingData = {
          position: s.position,
          teamName: s.teamName,
          played: s.played ?? 0,
          won: s.won ?? 0,
          drawn: s.drawn ?? 0,
          lost: s.lost ?? 0,
          goalsFor: s.goalsFor ?? 0,
          goalsAgainst: s.goalsAgainst ?? 0,
          goalDifference: s.goalDifference ?? 0,
          points: s.points ?? 0,
          isOurTeam: s.isOurTeam ?? false,
        };
        batch.set(sRef, standingData);
        standings.push({ id: sRef.id, leagueTableId: ref.id, ...standingData });
      });
      await batch.commit();
    }

    return { id: ref.id, ...docData, standings };
  },

  async updateTable(id: string, data: { ourTeam?: string; leagueName?: string; scrapeUrl?: string }): Promise<LeagueTable> {
    await updateDoc(doc(getDb(), COLLECTION, id), {
      ...data,
      updatedAt: new Date().toISOString(),
    });
    return this.getTable(id);
  },

  async deleteTable(id: string): Promise<void> {
    // Delete standings subcollection
    const standingsSnap = await getDocs(collection(getDb(), COLLECTION, id, 'standings'));
    if (!standingsSnap.empty) {
      const batch = writeBatch(getDb());
      standingsSnap.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },

  /** Replace all standings for a table */
  async updateStandings(tableId: string, standings: LeagueStandingCreate[]): Promise<LeagueTable> {
    // Delete existing standings
    const existing = await getDocs(collection(getDb(), COLLECTION, tableId, 'standings'));
    if (!existing.empty) {
      const deleteBatch = writeBatch(getDb());
      existing.docs.forEach(d => deleteBatch.delete(d.ref));
      await deleteBatch.commit();
    }

    // Create new standings
    const batch = writeBatch(getDb());
    standings.forEach(s => {
      const sRef = doc(collection(getDb(), COLLECTION, tableId, 'standings'));
      batch.set(sRef, {
        position: s.position,
        teamName: s.teamName,
        played: s.played ?? 0,
        won: s.won ?? 0,
        drawn: s.drawn ?? 0,
        lost: s.lost ?? 0,
        goalsFor: s.goalsFor ?? 0,
        goalsAgainst: s.goalsAgainst ?? 0,
        goalDifference: s.goalDifference ?? 0,
        points: s.points ?? 0,
        isOurTeam: s.isOurTeam ?? false,
      });
    });
    await batch.commit();

    // Update table timestamp
    await updateDoc(doc(getDb(), COLLECTION, tableId), { updatedAt: new Date().toISOString() });

    return this.getTable(tableId);
  },
};
