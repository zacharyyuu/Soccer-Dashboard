import {
  collection, doc, getDocs, getDoc, addDoc, deleteDoc,
  query, where, orderBy,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { Team, TeamMember, FirestoreTeam, FirestoreTeamMember } from './types';

const COLLECTION = 'teams';

export const teamsService = {
  async getAll(): Promise<Team[]> {
    const q = query(collection(getDb(), COLLECTION), orderBy('name'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Team));
  },

  async getOne(id: string): Promise<Team> {
    const snap = await getDoc(doc(getDb(), COLLECTION, id));
    if (!snap.exists()) throw new Error('Team not found');
    return { id: snap.id, ...snap.data() } as Team;
  },

  /** Get teams for a user (by checking members subcollection) */
  async getMyTeams(userId: string): Promise<Team[]> {
    const allTeams = await getDocs(collection(getDb(), COLLECTION));
    const result: Team[] = [];

    for (const teamDoc of allTeams.docs) {
      const memberSnap = await getDocs(
        query(collection(getDb(), COLLECTION, teamDoc.id, 'members'), where('userId', '==', userId))
      );
      if (!memberSnap.empty) {
        result.push({ id: teamDoc.id, ...teamDoc.data() } as Team);
      }
    }

    return result;
  },

  /** Join a team by code */
  async joinTeam(teamCode: string, userId: string, role: string): Promise<Team> {
    const q = query(collection(getDb(), COLLECTION), where('teamCode', '==', teamCode));
    const snap = await getDocs(q);
    if (snap.empty) throw new Error('Invalid team code');

    const teamDoc = snap.docs[0];

    // Check if already a member
    const existingMember = await getDocs(
      query(collection(getDb(), COLLECTION, teamDoc.id, 'members'), where('userId', '==', userId))
    );
    if (!existingMember.empty) throw new Error('Already a member of this team');

    const memberData: FirestoreTeamMember = {
      userId,
      role: role as any,
      joinedAt: new Date().toISOString(),
    };
    await addDoc(collection(getDb(), COLLECTION, teamDoc.id, 'members'), memberData);

    return { id: teamDoc.id, ...teamDoc.data() } as Team;
  },

  /** Leave a team */
  async leaveTeam(teamId: string, userId: string): Promise<void> {
    const memberSnap = await getDocs(
      query(collection(getDb(), COLLECTION, teamId, 'members'), where('userId', '==', userId))
    );
    for (const d of memberSnap.docs) {
      await deleteDoc(d.ref);
    }
  },
};
