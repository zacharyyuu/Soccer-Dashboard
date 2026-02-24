import {
  collection, doc, getDocs, getDoc, addDoc, deleteDoc, updateDoc,
  query, where, orderBy, limit as firestoreLimit, startAfter,
  writeBatch, DocumentSnapshot,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type {
  UnifiedEvent, UnifiedEventCreate, UnifiedEventFilter,
  UnifiedEventStats, EventTypesResponse, FirestoreUnifiedEvent,
  EVENT_CATEGORIES,
} from './types';

const COLLECTION = 'unified_events';
const DEFAULT_PAGE_SIZE = 200;

export const eventsService = {
  /** Get events with filter support and cursor-based pagination */
  async getAll(filters?: UnifiedEventFilter): Promise<{
    events: UnifiedEvent[];
    lastDoc: DocumentSnapshot | null;
  }> {
    const constraints = [];

    if (filters?.matchId) constraints.push(where('matchId', '==', filters.matchId));
    if (filters?.team) constraints.push(where('team', '==', filters.team));
    if (filters?.playerName) constraints.push(where('playerName', '==', filters.playerName));
    if (filters?.playerId) constraints.push(where('playerId', '==', filters.playerId));
    if (filters?.eventType) constraints.push(where('eventType', '==', filters.eventType));
    if (filters?.source) constraints.push(where('source', '==', filters.source));
    if (filters?.period) constraints.push(where('period', '==', filters.period));
    if (filters?.outcome) constraints.push(where('outcome', '==', filters.outcome));
    if (filters?.isProgressive !== undefined) constraints.push(where('isProgressive', '==', filters.isProgressive));

    constraints.push(orderBy('timestamp', 'asc'));

    const pageSize = filters?.limit || DEFAULT_PAGE_SIZE;
    constraints.push(firestoreLimit(pageSize));

    if (filters?.cursor) {
      constraints.push(startAfter(filters.cursor));
    }

    const q = query(collection(getDb(), COLLECTION), ...constraints);
    const snap = await getDocs(q);

    const events = snap.docs.map(d => ({ id: d.id, ...d.data() } as UnifiedEvent));
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;

    // Client-side category filter (category expands to multiple eventTypes)
    if (filters?.category) {
      const { EVENT_CATEGORIES } = await import('./types');
      const allowedTypes = EVENT_CATEGORIES[filters.category] as readonly string[];
      const filtered = events.filter(e => allowedTypes.includes(e.eventType));
      return { events: filtered, lastDoc };
    }

    return { events, lastDoc };
  },

  /** Get all events without pagination (for backward compat) */
  async getAllFlat(filters?: Omit<UnifiedEventFilter, 'cursor' | 'limit'>): Promise<UnifiedEvent[]> {
    const result = await this.getAll({ ...filters, limit: 10000 });
    return result.events;
  },

  async getOne(id: string): Promise<UnifiedEvent> {
    const snap = await getDoc(doc(getDb(), COLLECTION, id));
    if (!snap.exists()) throw new Error('Event not found');
    return { id: snap.id, ...snap.data() } as UnifiedEvent;
  },

  async create(event: UnifiedEventCreate): Promise<UnifiedEvent> {
    const now = new Date().toISOString();
    const docData: FirestoreUnifiedEvent = {
      matchId: event.matchId,
      timestamp: event.timestamp,
      period: event.period,
      team: event.team,
      eventType: event.eventType,
      x: event.x,
      y: event.y,
      source: event.source,
      playerName: event.playerName ?? null,
      playerId: event.playerId ?? null,
      endX: event.endX ?? null,
      endY: event.endY ?? null,
      outcome: event.outcome ?? null,
      bodyPart: event.bodyPart ?? null,
      subType: event.subType ?? null,
      xg: event.xg ?? null,
      isProgressive: event.isProgressive ?? false,
      confidence: event.confidence ?? null,
      createdAt: now,
      updatedAt: now,
    };
    const ref = await addDoc(collection(getDb(), COLLECTION), docData);
    return { id: ref.id, ...docData };
  },

  /** Bulk create events using batched writes (500 per batch) */
  async createBulk(events: UnifiedEventCreate[]): Promise<{ created: number; errors: Array<{ index: number; errors: string[] }> }> {
    const now = new Date().toISOString();
    let created = 0;
    const errors: Array<{ index: number; errors: string[] }> = [];

    // Process in batches of 20 (Firestore security rules limit get() calls to 20 per batch)
    for (let i = 0; i < events.length; i += 20) {
      const batch = writeBatch(getDb());
      const chunk = events.slice(i, i + 20);

      chunk.forEach((event, idx) => {
        const ref = doc(collection(getDb(), COLLECTION));
        const docData: FirestoreUnifiedEvent = {
          matchId: event.matchId,
          timestamp: event.timestamp,
          period: event.period,
          team: event.team,
          eventType: event.eventType,
          x: event.x,
          y: event.y,
          source: event.source,
          playerName: event.playerName ?? null,
          playerId: event.playerId ?? null,
          endX: event.endX ?? null,
          endY: event.endY ?? null,
          outcome: event.outcome ?? null,
          bodyPart: event.bodyPart ?? null,
          subType: event.subType ?? null,
          xg: event.xg ?? null,
          isProgressive: event.isProgressive ?? false,
          confidence: event.confidence ?? null,
          createdAt: now,
          updatedAt: now,
        };
        batch.set(ref, docData);
      });

      try {
        await batch.commit();
        created += chunk.length;
      } catch (err) {
        errors.push({ index: i, errors: [String(err)] });
      }
    }

    return { created, errors };
  },

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },

  /** Delete all events (admin operation) */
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

  /** Compute event statistics */
  async getStats(filters?: { matchId?: string; team?: string }): Promise<UnifiedEventStats> {
    const constraints = [];
    if (filters?.matchId) constraints.push(where('matchId', '==', filters.matchId));
    if (filters?.team) constraints.push(where('team', '==', filters.team));

    const q = query(collection(getDb(), COLLECTION), ...constraints);
    const snap = await getDocs(q);

    const stats: UnifiedEventStats = {
      totalEvents: snap.size,
      eventsByType: {},
      eventsByTeam: {},
      eventsBySource: {},
      eventsByOutcome: {},
    };

    snap.docs.forEach(d => {
      const data = d.data();
      stats.eventsByType[data.eventType] = (stats.eventsByType[data.eventType] || 0) + 1;
      stats.eventsByTeam[data.team] = (stats.eventsByTeam[data.team] || 0) + 1;
      stats.eventsBySource[data.source] = (stats.eventsBySource[data.source] || 0) + 1;
      if (data.outcome) {
        stats.eventsByOutcome[data.outcome] = (stats.eventsByOutcome[data.outcome] || 0) + 1;
      }
    });

    return stats;
  },

  /** Get event type definitions */
  getTypes(): EventTypesResponse {
    const { EVENT_CATEGORIES } = require('./types');
    return {
      eventTypes: Object.values(EVENT_CATEGORIES).flat() as any,
      categories: EVENT_CATEGORIES,
      outcomes: ['Success', 'Failure', 'Blocked', 'Saved', 'Off Target', 'On Target', 'Goal', 'Won', 'Lost'],
      bodyParts: ['Right Foot', 'Left Foot', 'Head', 'Chest', 'Other'],
      sources: ['manual', 'metrica', 'statsbomb', 'cv', 'gps', 'hybrid'],
    };
  },
};
