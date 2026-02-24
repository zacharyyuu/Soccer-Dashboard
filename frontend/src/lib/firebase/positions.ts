import {
  collection, getDocs, addDoc, query, where, orderBy, writeBatch, doc,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { PositionBatch, PositionCreate, PositionPoint, FirestorePositionBatch } from './types';

const COLLECTION = 'position_batches';
const BATCH_SIZE = 500;

export const positionsService = {
  /** Get all positions for a player/match, flattened from batches */
  async getAll(filters?: { playerId?: string; matchId?: string }): Promise<Array<PositionPoint & { playerId: string; matchId: string }>> {
    const constraints = [];
    if (filters?.playerId) constraints.push(where('playerId', '==', filters.playerId));
    if (filters?.matchId) constraints.push(where('matchId', '==', filters.matchId));
    constraints.push(orderBy('batchIndex', 'asc'));

    const q = query(collection(getDb(), COLLECTION), ...constraints);
    const snap = await getDocs(q);

    const result: Array<PositionPoint & { playerId: string; matchId: string }> = [];
    snap.docs.forEach(d => {
      const data = d.data() as FirestorePositionBatch;
      data.positions.forEach(pos => {
        result.push({ ...pos, playerId: data.playerId, matchId: data.matchId });
      });
    });

    return result;
  },

  /** Create a single position (adds to the current batch or starts a new one) */
  async create(data: PositionCreate): Promise<void> {
    // Find the latest batch for this player/match
    const q = query(
      collection(getDb(), COLLECTION),
      where('playerId', '==', data.playerId),
      where('matchId', '==', data.matchId),
      orderBy('batchIndex', 'desc'),
    );
    const snap = await getDocs(q);

    const point: PositionPoint = { timestamp: data.timestamp ?? null, x: data.x, y: data.y };

    if (snap.empty) {
      // Create first batch
      await addDoc(collection(getDb(), COLLECTION), {
        playerId: data.playerId,
        matchId: data.matchId,
        batchIndex: 0,
        positions: [point],
      } as FirestorePositionBatch);
    } else {
      const latestDoc = snap.docs[0];
      const latestData = latestDoc.data() as FirestorePositionBatch;

      if (latestData.positions.length < BATCH_SIZE) {
        // Append to existing batch
        const { updateDoc } = await import('firebase/firestore');
        const { arrayUnion } = await import('firebase/firestore');
        await updateDoc(latestDoc.ref, {
          positions: arrayUnion(point),
        });
      } else {
        // Start new batch
        await addDoc(collection(getDb(), COLLECTION), {
          playerId: data.playerId,
          matchId: data.matchId,
          batchIndex: latestData.batchIndex + 1,
          positions: [point],
        } as FirestorePositionBatch);
      }
    }
  },

  /** Bulk create positions, automatically batching into groups of 500 */
  async createBulk(positions: PositionCreate[]): Promise<void> {
    // Group by player+match
    const groups = new Map<string, PositionCreate[]>();
    positions.forEach((p: PositionCreate) => {
      const key = `${p.playerId}_${p.matchId}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(p);
    });

    for (const [, group] of Array.from(groups)) {
      const playerId = group[0].playerId;
      const matchId = group[0].matchId;

      // Chunk into batches of BATCH_SIZE
      for (let i = 0; i < group.length; i += BATCH_SIZE) {
        const chunk = group.slice(i, i + BATCH_SIZE);
        const batchIndex = Math.floor(i / BATCH_SIZE);
        const points: PositionPoint[] = chunk.map((p: PositionCreate) => ({
          timestamp: p.timestamp ?? null,
          x: p.x,
          y: p.y,
        }));

        await addDoc(collection(getDb(), COLLECTION), {
          playerId,
          matchId,
          batchIndex,
          positions: points,
        } as FirestorePositionBatch);
      }
    }
  },
};
