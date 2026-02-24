import {
  collection, getDocs,
  query, orderBy, limit,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type { UserWithAccessCode, Match } from './types';

interface DashboardStats {
  totalUsers: number;
  activeUsers: number;
  pendingApprovals: number;
  totalMatches: number;
  totalPlayers: number;
  totalTeams: number;
  totalVideos: number;
  recentUsers: UserWithAccessCode[];
  recentMatches: Match[];
}

interface DailyCount {
  date: string;
  count: number;
}

function toDateString(isoString: string | null): string | null {
  if (!isoString) return null;
  return isoString.substring(0, 10);
}

function getDaysAgoDate(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(0, 0, 0, 0);
  return d;
}

export const analyticsService = {
  async getDashboardStats(): Promise<DashboardStats> {
    // Fetch all collections in parallel
    const [usersSnap, matchesSnap, playersSnap, teamsSnap, videosSnap] = await Promise.all([
      getDocs(collection(getDb(), 'users')),
      getDocs(query(collection(getDb(), 'matches'), orderBy('date', 'desc'))),
      getDocs(collection(getDb(), 'players')),
      getDocs(collection(getDb(), 'teams')),
      getDocs(collection(getDb(), 'match_videos')),
    ]);

    const thirtyDaysAgo = getDaysAgoDate(30);

    // Process users
    const users = usersSnap.docs.map(d => ({ id: d.id, ...d.data() } as UserWithAccessCode));
    const totalUsers = users.length;
    const activeUsers = users.filter(u => {
      if (!u.lastLogin) return false;
      return new Date(u.lastLogin) >= thirtyDaysAgo;
    }).length;
    const pendingApprovals = users.filter(u => u.status === 'pending').length;

    // Sort users by createdAt desc and take 5
    const recentUsers = [...users]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);

    // Process matches
    const matches = matchesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Match));
    const recentMatches = matches.slice(0, 5);

    return {
      totalUsers,
      activeUsers,
      pendingApprovals,
      totalMatches: matchesSnap.size,
      totalPlayers: playersSnap.size,
      totalTeams: teamsSnap.size,
      totalVideos: videosSnap.size,
      recentUsers,
      recentMatches,
    };
  },

  async getUserActivity(days: number): Promise<DailyCount[]> {
    const usersSnap = await getDocs(collection(getDb(), 'users'));
    const cutoff = getDaysAgoDate(days);
    const countsByDate: Record<string, number> = {};

    usersSnap.docs.forEach(d => {
      const data = d.data();
      if (!data.lastLogin) return;
      const loginDate = new Date(data.lastLogin);
      if (loginDate < cutoff) return;
      const dateStr = toDateString(data.lastLogin);
      if (!dateStr) return;
      countsByDate[dateStr] = (countsByDate[dateStr] || 0) + 1;
    });

    return Object.entries(countsByDate)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
  },

  async getRegistrationTrend(days: number): Promise<DailyCount[]> {
    const usersSnap = await getDocs(collection(getDb(), 'users'));
    const cutoff = getDaysAgoDate(days);
    const countsByDate: Record<string, number> = {};

    usersSnap.docs.forEach(d => {
      const data = d.data();
      if (!data.createdAt) return;
      const createdDate = new Date(data.createdAt);
      if (createdDate < cutoff) return;
      const dateStr = toDateString(data.createdAt);
      if (!dateStr) return;
      countsByDate[dateStr] = (countsByDate[dateStr] || 0) + 1;
    });

    return Object.entries(countsByDate)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
  },
};
