import {
  collection, doc, getDocs, getDoc, updateDoc, deleteDoc, setDoc,
  query, where, orderBy, writeBatch,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { User, UserRole, UserWithAccessCode, Team, FirestoreUser } from './types';

function generateAccessCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export const adminService = {
  /** Get users pending approval */
  async getPendingRegistrations(): Promise<User[]> {
    const q = query(collection(getDb(), 'users'), where('status', '==', 'pending'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as User));
  },

  /** Approve a user registration */
  async approveRegistration(userId: string, data: { role?: string; playerId?: string }): Promise<UserWithAccessCode> {
    const accessCode = generateAccessCode();
    const updateData: Partial<FirestoreUser> = {
      status: 'approved',
      accessCode,
    };
    if (data.role) updateData.role = data.role as User['role'];
    if (data.playerId) updateData.playerId = data.playerId;

    await updateDoc(doc(getDb(), 'users', userId), updateData);

    const snap = await getDoc(doc(getDb(), 'users', userId));
    return { id: snap.id, ...snap.data() } as UserWithAccessCode;
  },

  /** Reject a user registration */
  async rejectRegistration(userId: string): Promise<void> {
    await updateDoc(doc(getDb(), 'users', userId), { status: 'rejected' });
  },

  /** Get all users with optional filters */
  async getUsers(filters?: { status?: string; role?: string }): Promise<UserWithAccessCode[]> {
    const constraints = [];
    if (filters?.status) constraints.push(where('status', '==', filters.status));
    if (filters?.role) constraints.push(where('role', '==', filters.role));

    const q = query(collection(getDb(), 'users'), ...constraints, orderBy('name'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as UserWithAccessCode));
  },

  /** Get a single user */
  async getUser(id: string): Promise<UserWithAccessCode> {
    const snap = await getDoc(doc(getDb(), 'users', id));
    if (!snap.exists()) throw new Error('User not found');
    return { id: snap.id, ...snap.data() } as UserWithAccessCode;
  },

  /** Update user details */
  async updateUser(id: string, data: Partial<User>): Promise<UserWithAccessCode> {
    await updateDoc(doc(getDb(), 'users', id), data as Record<string, unknown>);
    return this.getUser(id);
  },

  /** Update a user's profile (name, email, role, team) */
  async updateUserProfile(id: string, data: { name?: string; email?: string; role?: UserRole; team?: string | null; playerId?: string | null }): Promise<UserWithAccessCode> {
    const updateData: Record<string, unknown> = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.role !== undefined) updateData.role = data.role;
    if (data.team !== undefined) updateData.team = data.team;
    if (data.playerId !== undefined) updateData.playerId = data.playerId;
    await updateDoc(doc(getDb(), 'users', id), updateData);
    return this.getUser(id);
  },

  /** Deactivate a user */
  async deactivateUser(id: string): Promise<UserWithAccessCode> {
    await updateDoc(doc(getDb(), 'users', id), { status: 'deactivated' });
    return this.getUser(id);
  },

  /** Reactivate a deactivated user */
  async reactivateUser(id: string): Promise<UserWithAccessCode> {
    await updateDoc(doc(getDb(), 'users', id), { status: 'approved' });
    return this.getUser(id);
  },

  /** Regenerate access code for a user */
  async regenerateCode(id: string): Promise<UserWithAccessCode> {
    const accessCode = generateAccessCode();
    await updateDoc(doc(getDb(), 'users', id), { accessCode });
    return this.getUser(id);
  },

  /** Delete a user */
  async deleteUser(id: string): Promise<void> {
    await deleteDoc(doc(getDb(), 'users', id));
  },

  /** Get user stats (counts by role and status) */
  async getUserStats(): Promise<{ byRole: Record<string, number>; byStatus: Record<string, number> }> {
    const snap = await getDocs(collection(getDb(), 'users'));
    const byRole: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    snap.docs.forEach(d => {
      const data = d.data();
      byRole[data.role] = (byRole[data.role] || 0) + 1;
      byStatus[data.status] = (byStatus[data.status] || 0) + 1;
    });
    return { byRole, byStatus };
  },

  /** Get all teams */
  async getTeams(): Promise<Team[]> {
    const snap = await getDocs(query(collection(getDb(), 'teams'), orderBy('name')));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Team));
  },

  /** Create a team */
  async createTeam(name: string): Promise<Team> {
    const { addDoc } = await import('firebase/firestore');
    const code = generateAccessCode();
    const now = new Date().toISOString();
    const ref = await addDoc(collection(getDb(), 'teams'), {
      name,
      teamCode: code,
      createdAt: now,
    });
    return { id: ref.id, name, teamCode: code, createdAt: now };
  },

  /** Update a team */
  async updateTeam(id: string, data: { name?: string }): Promise<Team> {
    await updateDoc(doc(getDb(), 'teams', id), data as Record<string, unknown>);
    const snap = await getDoc(doc(getDb(), 'teams', id));
    return { id: snap.id, ...snap.data() } as Team;
  },

  /** Delete a team */
  async deleteTeam(id: string): Promise<void> {
    const membersSnap = await getDocs(collection(getDb(), 'teams', id, 'members'));
    if (!membersSnap.empty) {
      const batch = writeBatch(getDb());
      membersSnap.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(getDb(), 'teams', id));
  },

  /** Get team members */
  async getTeamMembers(teamId: string): Promise<{ team: Team; members: Array<{ id: string; name: string; email: string; role: string }> }> {
    const team = await getDoc(doc(getDb(), 'teams', teamId));
    if (!team.exists()) throw new Error('Team not found');

    const membersSnap = await getDocs(collection(getDb(), 'teams', teamId, 'members'));
    const members: Array<{ id: string; name: string; email: string; role: string }> = [];

    for (const m of membersSnap.docs) {
      const mData = m.data();
      const userDoc = await getDoc(doc(getDb(), 'users', mData.userId));
      if (userDoc.exists()) {
        const u = userDoc.data();
        members.push({ id: mData.userId, name: u.name, email: u.email, role: u.role });
      }
    }

    return {
      team: { id: team.id, ...team.data() } as Team,
      members,
    };
  },

  /** Add a member to a team */
  async addMemberToTeam(teamId: string, userId: string, role: UserRole): Promise<void> {
    const memberRef = doc(getDb(), 'teams', teamId, 'members', userId);
    await setDoc(memberRef, {
      userId,
      role,
      joinedAt: new Date().toISOString(),
    });
  },

  /** Remove a member from a team */
  async removeMemberFromTeam(teamId: string, userId: string): Promise<void> {
    await deleteDoc(doc(getDb(), 'teams', teamId, 'members', userId));
  },
};
