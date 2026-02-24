import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
  query, orderBy, onSnapshot, arrayUnion, Unsubscribe,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { Announcement, AnnouncementCreate, FirestoreAnnouncement } from './types';

const COLLECTION = 'announcements';

function isActive(a: Announcement): boolean {
  if (!a.expiresAt) return true;
  return new Date(a.expiresAt) > new Date();
}

function matchesRole(a: Announcement, userRole: string): boolean {
  if (a.targetRoles.length === 0) return true;
  return a.targetRoles.includes(userRole);
}

export const announcementsService = {
  async getAll(): Promise<Announcement[]> {
    const q = query(collection(getDb(), COLLECTION), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Announcement));
  },

  async getActive(userRole: string): Promise<Announcement[]> {
    const all = await this.getAll();
    return all.filter(a => isActive(a) && matchesRole(a, userRole));
  },

  async create(data: AnnouncementCreate, createdBy: string): Promise<Announcement> {
    const now = new Date().toISOString();
    const docData: FirestoreAnnouncement = {
      title: data.title,
      content: data.content,
      type: data.type ?? 'info',
      targetRoles: data.targetRoles ?? [],
      targetTeamIds: data.targetTeamIds ?? [],
      createdBy,
      createdAt: now,
      expiresAt: data.expiresAt ?? null,
      readBy: [],
    };
    const ref = await addDoc(collection(getDb(), COLLECTION), docData);
    return { id: ref.id, ...docData };
  },

  async update(id: string, data: Partial<AnnouncementCreate>): Promise<Announcement> {
    const ref = doc(getDb(), COLLECTION, id);
    await updateDoc(ref, data as Record<string, unknown>);
    const snap = await getDoc(ref);
    return { id: snap.id, ...snap.data() } as Announcement;
  },

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },

  async markRead(id: string, userId: string): Promise<void> {
    const ref = doc(getDb(), COLLECTION, id);
    await updateDoc(ref, { readBy: arrayUnion(userId) });
  },

  async getUnreadCount(userId: string, userRole: string): Promise<number> {
    const active = await this.getActive(userRole);
    return active.filter(a => !a.readBy.includes(userId)).length;
  },

  onActiveSnapshot(
    userRole: string,
    callback: (announcements: Announcement[]) => void,
  ): Unsubscribe {
    const q = query(collection(getDb(), COLLECTION), orderBy('createdAt', 'desc'));
    return onSnapshot(q, snap => {
      const all = snap.docs.map(d => ({ id: d.id, ...d.data() } as Announcement));
      const active = all.filter(a => isActive(a) && matchesRole(a, userRole));
      callback(active);
    });
  },
};
