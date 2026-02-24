import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { Player, PlayerCreate, FirestorePlayer, PlayerSeasonStats } from './types';

const COLLECTION = 'players';

export const playersService = {
  async getAll(team?: string): Promise<Player[]> {
    let q = query(collection(getDb(), COLLECTION), orderBy('name'));
    if (team) {
      q = query(collection(getDb(), COLLECTION), where('team', '==', team), orderBy('name'));
    }
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Player));
  },

  async getOne(id: string): Promise<Player> {
    const snap = await getDoc(doc(getDb(), COLLECTION, id));
    if (!snap.exists()) throw new Error('Player not found');
    return { id: snap.id, ...snap.data() } as Player;
  },

  async create(data: PlayerCreate): Promise<Player> {
    const now = new Date().toISOString();
    const docData: FirestorePlayer = {
      name: data.name,
      number: data.number ?? null,
      position: data.position ?? null,
      alternativePositions: data.alternativePositions ?? null,
      team: data.team ?? null,
      photoUrl: data.photoUrl ?? null,
      createdAt: now,
    };
    const ref = await addDoc(collection(getDb(), COLLECTION), docData);
    return { id: ref.id, ...docData };
  },

  async update(id: string, data: Partial<PlayerCreate>): Promise<Player> {
    const ref = doc(getDb(), COLLECTION, id);
    await updateDoc(ref, data as Record<string, unknown>);
    const snap = await getDoc(ref);
    return { id: snap.id, ...snap.data() } as Player;
  },

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },

  /** Compute season stats for a player by aggregating player_stats */
  async getSeasonStats(playerId: string): Promise<PlayerSeasonStats> {
    const player = await this.getOne(playerId);
    const statsSnap = await getDocs(
      query(collection(getDb(), 'player_stats'), where('playerId', '==', playerId))
    );

    let matchesPlayed = 0;
    let totalMinutes = 0;
    let totalGoals = 0;
    let totalAssists = 0;
    let totalShots = 0;
    let totalPassesCompleted = 0;
    let totalPassesAttempted = 0;
    let totalDistance = 0;

    // Track unique matches
    const matchIds = new Set<string>();

    statsSnap.docs.forEach(d => {
      const s = d.data();
      if (!matchIds.has(s.matchId)) {
        matchIds.add(s.matchId);
        matchesPlayed++;
      }
      totalMinutes += s.minutesPlayed || 0;
      totalGoals += s.goals || 0;
      totalAssists += s.assists || 0;
      totalShots += s.shots || 0;
      totalPassesCompleted += s.passesCompleted || 0;
      totalPassesAttempted += s.passesAttempted || 0;
      totalDistance += s.distanceCovered || 0;
    });

    return {
      playerId,
      playerName: player.name,
      matchesPlayed,
      totalMinutes,
      totalGoals,
      totalAssists,
      totalShots,
      totalPassesCompleted,
      totalPassesAttempted,
      passAccuracy: totalPassesAttempted > 0
        ? Math.round((totalPassesCompleted / totalPassesAttempted) * 100)
        : 0,
      totalDistance,
      avgDistancePerMatch: matchesPlayed > 0
        ? Math.round((totalDistance / matchesPlayed) * 100) / 100
        : 0,
    };
  },
};
