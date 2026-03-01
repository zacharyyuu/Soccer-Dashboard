import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc, writeBatch,
  query, where, orderBy,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { PlayerStats, PlayerStatsCreate, FirestorePlayerStats, TeamPlayerStats } from './types';

const COLLECTION = 'player_stats';

const STAT_DEFAULTS: Omit<FirestorePlayerStats, 'playerId' | 'matchId' | 'createdAt'> = {
  half: null,
  positionPlayed: null,
  minutesPlayed: 0,
  goals: 0,
  assists: 0,
  shots: 0,
  shotsOnTarget: 0,
  xg: 0,
  passesCompleted: 0,
  passesAttempted: 0,
  longPassesCompleted: 0,
  longPassesAttempted: 0,
  dribblesCompleted: 0,
  dribblesAttempted: 0,
  duelsWon: 0,
  duelsTotal: 0,
  interceptions: 0,
  clearances: 0,
  tackles: 0,
  tacklesWon: 0,
  fouls: 0,
  foulsSuffered: 0,
  distanceCovered: 0,
  highSpeedDistance: 0,
  sprints: 0,
  crossesCompleted: 0,
  crossesAttempted: 0,
  passesFinalThirdCompleted: 0,
  passesFinalThirdAttempted: 0,
  yellowCards: 0,
  redCards: 0,
};

export const statsService = {
  async getAll(filters?: { playerId?: string; matchId?: string }): Promise<PlayerStats[]> {
    const constraints = [];
    if (filters?.playerId) constraints.push(where('playerId', '==', filters.playerId));
    if (filters?.matchId) constraints.push(where('matchId', '==', filters.matchId));

    const q = query(collection(getDb(), COLLECTION), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as PlayerStats));
  },

  async getOne(id: string): Promise<PlayerStats> {
    const snap = await getDoc(doc(getDb(), COLLECTION, id));
    if (!snap.exists()) throw new Error('Stats not found');
    return { id: snap.id, ...snap.data() } as PlayerStats;
  },

  async create(data: PlayerStatsCreate): Promise<PlayerStats> {
    const now = new Date().toISOString();
    const docData: FirestorePlayerStats = {
      ...STAT_DEFAULTS,
      ...data,
      half: data.half ?? null,
      positionPlayed: data.positionPlayed ?? null,
      createdAt: now,
    };
    const ref = await addDoc(collection(getDb(), COLLECTION), docData);
    return { id: ref.id, ...docData };
  },

  async update(id: string, data: Partial<PlayerStatsCreate>): Promise<PlayerStats> {
    const ref = doc(getDb(), COLLECTION, id);
    await updateDoc(ref, data as Record<string, unknown>);
    const snap = await getDoc(ref);
    return { id: snap.id, ...snap.data() } as PlayerStats;
  },

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },

  /** Delete all player stats for a given match. */
  async deleteByMatch(matchId: string): Promise<{ deleted: number }> {
    const q = query(collection(getDb(), COLLECTION), where('matchId', '==', matchId));
    const snap = await getDocs(q);
    let deleted = 0;
    for (let i = 0; i < snap.docs.length; i += 20) {
      const batch = writeBatch(getDb());
      snap.docs.slice(i, i + 20).forEach(d => batch.delete(d.ref));
      await batch.commit();
      deleted += Math.min(20, snap.docs.length - i);
    }
    return { deleted };
  },

  /** Delete all player stats across all matches. */
  async deleteAll(): Promise<{ deleted: number }> {
    const snap = await getDocs(collection(getDb(), COLLECTION));
    let deleted = 0;
    for (let i = 0; i < snap.docs.length; i += 20) {
      const batch = writeBatch(getDb());
      snap.docs.slice(i, i + 20).forEach(d => batch.delete(d.ref));
      await batch.commit();
      deleted += Math.min(20, snap.docs.length - i);
    }
    return { deleted };
  },

  /** Get aggregated season stats for all players (for team-stats page) */
  async getTeamSeasonStats(): Promise<TeamPlayerStats[]> {
    const [allStats, allPlayers] = await Promise.all([
      getDocs(collection(getDb(), COLLECTION)),
      getDocs(query(collection(getDb(), 'players'), orderBy('name'))),
    ]);

    const playerMap = new Map<string, { name: string; position: string | null; number: number | null }>();
    allPlayers.docs.forEach(d => {
      const p = d.data();
      playerMap.set(d.id, { name: p.name, position: p.position, number: p.number });
    });

    // Aggregate per player — only full-match records (half === null) to avoid
    // double-counting per-half breakdowns
    const agg = new Map<string, { matches: Set<string>; goals: number; assists: number; minutes: number }>();

    allStats.docs.forEach(d => {
      const s = d.data();
      if (s.half !== null && s.half !== undefined) return; // skip per-half records
      const pid = s.playerId as string;
      if (!agg.has(pid)) {
        agg.set(pid, { matches: new Set(), goals: 0, assists: 0, minutes: 0 });
      }
      const a = agg.get(pid)!;
      a.matches.add(s.matchId);
      a.goals += s.goals || 0;
      a.assists += s.assists || 0;
      a.minutes += s.minutesPlayed || 0;
    });

    const result: TeamPlayerStats[] = [];
    agg.forEach((val, playerId) => {
      const info = playerMap.get(playerId);
      result.push({
        playerId,
        name: info?.name || 'Unknown',
        position: info?.position || null,
        number: info?.number || null,
        matches: val.matches.size,
        goals: val.goals,
        assists: val.assists,
        minutes: val.minutes,
      });
    });

    return result.sort((a, b) => a.name.localeCompare(b.name));
  },
};
