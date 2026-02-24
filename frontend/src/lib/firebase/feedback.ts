import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { Feedback, FeedbackCreate, FirestoreFeedback, FeedbackStatus } from './types';

const COLLECTION = 'feedback';

export const feedbackService = {
  async getAll(filters?: { status?: FeedbackStatus; type?: string }): Promise<Feedback[]> {
    const constraints = [];
    if (filters?.status) constraints.push(where('status', '==', filters.status));
    if (filters?.type) constraints.push(where('type', '==', filters.type));
    constraints.push(orderBy('createdAt', 'desc'));

    const q = query(collection(getDb(), COLLECTION), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Feedback));
  },

  async getByUser(userId: string): Promise<Feedback[]> {
    const q = query(
      collection(getDb(), COLLECTION),
      where('submittedBy', '==', userId),
      orderBy('createdAt', 'desc'),
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Feedback));
  },

  async create(data: FeedbackCreate, userId: string, userName: string): Promise<Feedback> {
    const now = new Date().toISOString();
    const docData: FirestoreFeedback = {
      type: data.type,
      title: data.title,
      description: data.description,
      submittedBy: userId,
      submittedByName: userName,
      status: 'open',
      adminResponse: null,
      respondedBy: null,
      createdAt: now,
      updatedAt: now,
    };
    const ref = await addDoc(collection(getDb(), COLLECTION), docData);
    return { id: ref.id, ...docData };
  },

  async updateStatus(id: string, status: FeedbackStatus): Promise<Feedback> {
    const ref = doc(getDb(), COLLECTION, id);
    await updateDoc(ref, { status, updatedAt: new Date().toISOString() });
    const snap = await getDoc(ref);
    return { id: snap.id, ...snap.data() } as Feedback;
  },

  async addResponse(id: string, response: string, adminId: string): Promise<Feedback> {
    const ref = doc(getDb(), COLLECTION, id);
    await updateDoc(ref, {
      adminResponse: response,
      respondedBy: adminId,
      status: 'in_progress',
      updatedAt: new Date().toISOString(),
    });
    const snap = await getDoc(ref);
    return { id: snap.id, ...snap.data() } as Feedback;
  },

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(getDb(), COLLECTION, id));
  },
};
